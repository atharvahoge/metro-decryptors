"""Cloud integration, Firebase Auth, Firestore parity, and storage security tests."""

from __future__ import annotations

import copy
import os
from datetime import UTC, datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from firebase_admin import auth as fb_auth

from app.analytics.service import AnalyticsService
from app.authentication.service import AuthService
from app.config import Settings, get_settings
from app.dependencies import get_auth_service, get_repos
from app.domain.enums import (
    DataProvenance,
    IncidentIssueType,
    OperationalStatus,
    UserRole,
    VerificationStatus,
)
from app.domain.exceptions import (
    AuthorizationError,
    ExternalServiceUnavailableError,
    NotFoundError,
    ValidationError,
)
from app.domain.models import EvidenceFile, SurveyRecord, User
from app.incidents.service import IncidentService
from app.journeys.service import JourneyService
from app.main import create_app
from app.repositories.firestore_repo import FirestoreRepositoryBundle
from app.repositories.storage import (
    FirebaseEvidenceStorage,
    LocalEvidenceStorage,
    validate_image_magic_bytes,
    validate_upload_filename,
)
from app.routing.profiles import get_profile_config
from app.services.rate_limit import rate_limiter
from app.station.demo_fixture import build_synthetic_demo_bundle
from app.station.service import StationService
from app.verification.service import VerificationService


class _MemorySnap:
    def __init__(self, doc_id: str, data: dict | None) -> None:
        self.id = doc_id
        self._data = copy.deepcopy(data) if data is not None else None
        self.exists = data is not None

    def to_dict(self) -> dict | None:
        return copy.deepcopy(self._data)


class _MemoryTransaction:
    def __init__(self, store: dict[str, dict]) -> None:
        self._store = store
        self._read_only = False
        self._in_progress = True
        self._max_attempts = 5
        self._id = b"mem-tx"

    def get(self, doc_ref: _MemoryDocRef) -> _MemorySnap:
        return doc_ref.get()

    def update(self, doc_ref: _MemoryDocRef, patch: dict) -> None:
        doc_ref.update(patch)

    def _begin(self, retry_id=None) -> None:
        self._in_progress = True

    def _commit(self) -> list:
        self._in_progress = False
        return []

    def _rollback(self) -> None:
        self._in_progress = False

    def _clean_up(self) -> None:
        self._in_progress = False


class _MemoryBatch:
    def __init__(self) -> None:
        self._ops: list[tuple] = []

    def update(self, doc_ref: _MemoryDocRef, patch: dict) -> None:
        self._ops.append((doc_ref, patch))

    def commit(self) -> None:
        for doc_ref, patch in self._ops:
            doc_ref.update(patch)
        self._ops.clear()


class _MemoryDocRef:
    def __init__(self, store: dict[str, dict], path: str) -> None:
        self._store = store
        self._path = path
        self.id = path.rsplit("/", 1)[-1]

    def set(self, data: dict) -> None:
        self._store[self._path] = copy.deepcopy(data)

    def update(self, patch: dict) -> None:
        if self._path not in self._store:
            raise KeyError(self._path)
        self._store[self._path].update(copy.deepcopy(patch))

    def get(self, transaction: _MemoryTransaction | None = None) -> _MemorySnap:
        _ = transaction
        return _MemorySnap(self.id, self._store.get(self._path))

    def delete(self) -> None:
        self._store.pop(self._path, None)

    def collection(self, name: str) -> _MemoryCollection:
        return _MemoryCollection(self._store, f"{self._path}/{name}")


class _MemoryQuery:
    def __init__(self, snaps: list[_MemorySnap]) -> None:
        self._snaps = snaps

    def where(self, field: str, op: str, val) -> _MemoryQuery:
        assert op == "=="
        return _MemoryQuery(
            [s for s in self._snaps if (s.to_dict() or {}).get(field) == val]
        )

    def order_by(self, field: str) -> _MemoryQuery:
        return _MemoryQuery(
            sorted(self._snaps, key=lambda s: (s.to_dict() or {}).get(field, 0))
        )

    def limit(self, count: int) -> _MemoryQuery:
        return _MemoryQuery(self._snaps[:count])

    def stream(self) -> list[_MemorySnap]:
        return list(self._snaps)


class _MemoryCollection(_MemoryQuery):
    def __init__(self, store: dict[str, dict], prefix: str) -> None:
        self._store = store
        self._prefix = prefix
        snaps = [
            _MemorySnap(k.rsplit("/", 1)[-1], v)
            for k, v in store.items()
            if k.startswith(prefix + "/") and "/" not in k[len(prefix) + 1 :]
        ]
        super().__init__(snaps)

    def document(self, doc_id: str) -> _MemoryDocRef:
        return _MemoryDocRef(self._store, f"{self._prefix}/{doc_id}")


class _MemoryFirestoreClient:
    """In-memory Firestore test double implementing transactions, batches, and subcollections."""

    def __init__(self) -> None:
        self.store: dict[str, dict] = {}
        self.transaction_calls = 0

    def collection(self, name: str) -> _MemoryCollection:
        return _MemoryCollection(self.store, name)

    def collection_group(self, name: str) -> _MemoryQuery:
        snaps = [
            _MemorySnap(k.rsplit("/", 1)[-1], v)
            for k, v in self.store.items()
            if f"/{name}/" in k
        ]
        return _MemoryQuery(snaps)

    def transaction(self) -> _MemoryTransaction:
        self.transaction_calls += 1
        return _MemoryTransaction(self.store)

    def batch(self) -> _MemoryBatch:
        return _MemoryBatch()


class _FakeBlob:
    def __init__(self, bucket_store: dict[str, tuple[bytes, str]], path: str) -> None:
        self._store = bucket_store
        self._path = path

    def upload_from_string(self, content: bytes, content_type: str = "") -> None:
        self._store[self._path] = (content, content_type)

    def exists(self) -> bool:
        return self._path in self._store

    def download_as_bytes(self) -> bytes:
        return self._store[self._path][0]


class _FakeBucket:
    def __init__(self, name: str = "access360-test-bucket", fail_ops: bool = False) -> None:
        self.name = name
        self.fail_ops = fail_ops
        self.objects: dict[str, tuple[bytes, str]] = {}

    def blob(self, path: str) -> _FakeBlob:
        if self.fail_ops:
            raise RuntimeError("GCS connection error")
        return _FakeBlob(self.objects, path)


# ---------------------------------------------------------------------------
# Firebase Authentication & RBAC Hardening Tests
# ---------------------------------------------------------------------------


def test_firebase_auth_valid_token_roles_and_audience(test_settings: Settings) -> None:
    fb_settings = test_settings.model_copy(
        update={
            "auth_mode": "firebase",
            "firebase_project_id": "access360-prod",
        }
    )

    def _fake_verify(token: str) -> dict:
        if token == "admin-tok":
            return {
                "uid": "fb-admin-1",
                "email": "admin@metro.org",
                "name": "Station Admin",
                "aud": "access360-prod",
                "role": "ADMIN",
            }
        if token == "list-role-tok":
            return {
                "uid": "fb-ver-1",
                "email": "verifier@metro.org",
                "aud": "access360-prod",
                "roles": ["PUBLIC", "VERIFIER"],
            }
        if token == "unknown-role-tok":
            return {
                "uid": "fb-pub-1",
                "email": "citizen@metro.org",
                "aud": "access360-prod",
                "role": "SUPER_HACKER",
            }
        if token == "wrong-aud-tok":
            return {
                "uid": "fb-other-1",
                "email": "other@metro.org",
                "aud": "another-project",
                "role": "ADMIN",
            }
        raise ValueError("bad token")

    auth = AuthService(fb_settings, firebase_verifier=_fake_verify)

    admin = auth.verify_bearer_token("admin-tok")
    assert admin.id == "fb-admin-1"
    assert admin.role == UserRole.ADMIN
    assert admin.is_demo_user is False

    verifier = auth.verify_bearer_token("list-role-tok")
    assert verifier.role == UserRole.VERIFIER

    # Unknown role claims must downgrade safely to PUBLIC
    public_user = auth.verify_bearer_token("unknown-role-tok")
    assert public_user.role == UserRole.PUBLIC

    with pytest.raises(AuthorizationError, match="audience mismatch"):
        auth.verify_bearer_token("wrong-aud-tok")


def test_firebase_auth_sdk_error_mappings(monkeypatch, test_settings: Settings) -> None:
    fb_settings = test_settings.model_copy(
        update={"auth_mode": "firebase", "firebase_project_id": "access360-test"}
    )
    auth = AuthService(fb_settings)
    monkeypatch.setattr(auth, "_ensure_firebase_app", lambda: None)

    for exc_factory, expected_msg in (
        (lambda: fb_auth.ExpiredIdTokenError("expired", None), "expired"),
        (lambda: fb_auth.RevokedIdTokenError("revoked"), "revoked"),
        (lambda: fb_auth.UserDisabledError("disabled"), "disabled"),
        (lambda: fb_auth.InvalidIdTokenError("invalid"), "Invalid Firebase ID token"),
        (lambda: fb_auth.CertificateFetchError("cert err", None), "public keys"),
    ):
        monkeypatch.setattr(
            fb_auth,
            "verify_id_token",
            lambda _tok, check_revoked=True, _f=exc_factory: (_ for _ in ()).throw(_f()),
        )
        with pytest.raises(AuthorizationError, match=expected_msg):
            auth.verify_bearer_token("some-token")


def test_firebase_auth_blocks_unauthorized_admin_and_allows_admin_via_api(
    test_settings: Settings, sqlite_repos
) -> None:
    fb_settings = test_settings.model_copy(
        update={"auth_mode": "firebase", "firebase_project_id": "access360-test"}
    )

    def _verifier(token: str) -> dict:
        if token == "tok-public":
            return {"uid": "u-pub", "email": "u@example.com", "aud": "access360-test"}
        if token == "tok-admin":
            return {
                "uid": "u-adm",
                "email": "adm@example.com",
                "aud": "access360-test",
                "role": "ADMIN",
            }
        raise AuthorizationError("Invalid Firebase ID token.")

    rate_limiter.reset()
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: fb_settings
    app.dependency_overrides[get_repos] = lambda: sqlite_repos
    app.dependency_overrides[get_auth_service] = lambda: AuthService(
        fb_settings, firebase_verifier=_verifier
    )

    with TestClient(app) as tc:
        # Missing token -> 403
        assert tc.get("/api/v1/auth/me").status_code == 403
        assert tc.get("/api/v1/incidents/queue").status_code == 403

        # Public Firebase user cannot access admin queue or demo-login
        assert (
            tc.get("/api/v1/incidents/queue", headers={"Authorization": "Bearer tok-public"}).status_code
            == 403
        )
        assert (
            tc.post(
                "/api/v1/auth/demo-login",
                json={"email": fb_settings.demo_admin_email, "password": fb_settings.demo_admin_password},
            ).status_code
            == 403
        )

        # Valid Firebase ADMIN token succeeds
        me = tc.get("/api/v1/auth/me", headers={"Authorization": "Bearer tok-admin"})
        assert me.status_code == 200
        assert me.json()["role"] == "ADMIN"
        assert me.json()["is_demo_user"] is False
        assert (
            tc.get("/api/v1/incidents/queue", headers={"Authorization": "Bearer tok-admin"}).status_code
            == 200
        )

    app.dependency_overrides.clear()


def test_malformed_demo_token_and_missing_credentials_path(test_settings: Settings) -> None:
    auth = AuthService(test_settings)
    with pytest.raises(AuthorizationError):
        auth.verify_bearer_token("   ")
    with pytest.raises(AuthorizationError):
        auth.verify_bearer_token("demo.not-base64.bad")

    bad_cred_settings = test_settings.model_copy(
        update={
            "auth_mode": "firebase",
            "firebase_project_id": "access360-test",
            "firebase_credentials_path": "nonexistent-service-account.json",
        }
    )
    import firebase_admin

    if not firebase_admin._apps:
        with pytest.raises(AuthorizationError, match="configuration unavailable"):
            AuthService(bad_cred_settings).verify_bearer_token("tok")


# ---------------------------------------------------------------------------
# Firestore Repository Parity & Transactional Behaviour Tests
# ---------------------------------------------------------------------------


def test_firestore_and_sqlite_repository_parity(tmp_path: Path, sqlite_repos, test_settings: Settings) -> None:
    fs_client = _MemoryFirestoreClient()
    bucket = _FakeBucket()
    fs_repos = FirestoreRepositoryBundle(
        fs_client, storage_bucket=bucket, fallback_upload_dir=tmp_path
    )

    bundle = build_synthetic_demo_bundle()
    StationService(fs_repos).seed_bundle(bundle)

    # Missing document checks return None cleanly
    assert fs_repos.stations.get_station("missing-station") is None
    assert fs_repos.assets.get_asset("missing-asset") is None
    assert fs_repos.incidents.get_incident("missing-inc") is None
    assert fs_repos.journeys.get_route_session("missing-rs") is None
    assert fs_repos.journeys.get_journey_card("missing-card") is None
    assert fs_repos.evidence.get_evidence_meta("missing-evd") is None

    # Compare station graph & routing parity
    sq_graph = StationService(sqlite_repos).get_station_graph("synthetic-demo-station")
    fs_graph = StationService(fs_repos).get_station_graph("synthetic-demo-station")
    assert [f.id for f in fs_graph["floors"]] == [f.id for f in sq_graph["floors"]]
    assert [n.id for n in fs_graph["nodes"]] == [n.id for n in sq_graph["nodes"]]
    assert [e.id for e in fs_graph["edges"]] == [e.id for e in sq_graph["edges"]]
    assert [a.id for a in fs_graph["assets"]] == [a.id for a in sq_graph["assets"]]
    assert fs_repos.stations.get_node(fs_graph["nodes"][0].id) is not None
    assert fs_repos.stations.get_edge(fs_graph["edges"][0].id) is not None

    # Survey & evidence metadata parity
    admin = User(id="adm-1", email="a@test", display_name="Admin", role=UserRole.ADMIN)
    survey = SurveyRecord(
        id="srv-1",
        station_id="synthetic-demo-station",
        surveyor_id=admin.id,
        surveyor_name=admin.display_name,
        provenance=DataProvenance.SYNTHETIC_DEMO,
        checklist={"entrance_accessibility": True},
        notes="Parity check",
    )
    StationService(fs_repos).record_survey(survey, admin)
    assert len(fs_repos.stations.list_surveys("synthetic-demo-station")) == 1

    evd = EvidenceFile(
        id="evd-1",
        station_id="synthetic-demo-station",
        original_filename="lift.png",
        stored_filename="evd-1.png",
        content_type="image/png",
        size_bytes=12,
        uploaded_by="adm-1",
    )
    fs_repos.evidence.save_evidence_meta(evd)
    assert fs_repos.evidence.get_evidence_meta("evd-1") is not None

    # Run identical incident -> corroboration -> admin review -> caregiver revalidation flow on both
    for repos in (sqlite_repos, fs_repos):
        j_svc = JourneyService(repos)
        planned = j_svc.plan_journey(
            station_id="synthetic-demo-station",
            origin_node_id="node-ent-east",
            destination_node_id="node-platform-1",
            profile=get_profile_config(get_profile_config_type()),
        )
        assert planned["route"].outcome.value == "VERIFIED_ACCESSIBLE_FOUND"
        card = j_svc.create_caregiver_card(route_session_id=planned["session_id"], label="Trip")

        inc_svc = IncidentService(repos, test_settings)
        rep1 = inc_svc.submit_report(
            station_id="synthetic-demo-station",
            asset_id="asset-lift-a",
            issue_type=IncidentIssueType.LIFT_NOT_FUNCTIONING,
            description="Lift A unresponsive at concourse.",
            reporter_id="cit-1",
            is_simulated=True,
        )
        rep2 = inc_svc.submit_report(
            station_id="synthetic-demo-station",
            asset_id="asset-lift-a",
            issue_type=IncidentIssueType.LIFT_NOT_FUNCTIONING,
            description="Lift A doors stuck shut.",
            reporter_id="cit-2",
            is_simulated=True,
        )
        assert rep2.duplicate_of_id == rep1.id

        review = inc_svc.review_incident(
            incident_id=rep1.id, decision="approve", actor=admin, notes="Confirmed outage"
        )
        assert review["new_graph_version"] == 2
        assert planned["session_id"] in review["affected_session_ids"]

        resolved = j_svc.resolve_caregiver_card(card.token)
        assert resolved["graph_version"] == 2
        assert any(
            s.facility_asset_id == "asset-ramp-b"
            for s in resolved["latest_route"].primary_route.steps
        )

    assert fs_client.transaction_calls >= 1
    assert fs_repos.audit.list_audit_logs("synthetic-demo-station", limit=0) == []

    sq_summary = AnalyticsService(sqlite_repos).get_summary("synthetic-demo-station")
    fs_summary = AnalyticsService(fs_repos).get_summary("synthetic-demo-station")
    assert fs_summary["incidents"]["total"] == sq_summary["incidents"]["total"]
    assert fs_summary["verification_coverage"] == sq_summary["verification_coverage"]

    # Cascade delete clears subcollections & station-scoped docs, preserving audit_logs (like SQLite)
    fs_repos.stations.delete_station("synthetic-demo-station")
    assert fs_repos.stations.get_station("synthetic-demo-station") is None
    assert fs_repos.stations.list_floors("synthetic-demo-station") == []
    assert fs_repos.stations.list_nodes("synthetic-demo-station") == []
    assert fs_repos.stations.list_edges("synthetic-demo-station") == []
    assert fs_repos.assets.list_assets("synthetic-demo-station") == []
    assert fs_repos.incidents.list_incidents(station_id="synthetic-demo-station") == []
    assert fs_repos.journeys.list_route_sessions("synthetic-demo-station") == []
    assert fs_repos.journeys.list_journey_cards("synthetic-demo-station") == []
    assert len(fs_repos.audit.list_audit_logs("synthetic-demo-station")) > 0


def get_profile_config_type():
    from app.domain.enums import MobilityProfileType

    return MobilityProfileType.WHEELCHAIR


def test_firestore_verification_history_preserved(tmp_path: Path) -> None:
    fs_client = _MemoryFirestoreClient()
    fs_repos = FirestoreRepositoryBundle(fs_client, fallback_upload_dir=tmp_path)
    StationService(fs_repos).seed_bundle(build_synthetic_demo_bundle())
    verifier = User(id="ver-1", email="v@test", display_name="Verifier", role=UserRole.VERIFIER)

    v_svc = VerificationService(fs_repos)
    updated, ver = v_svc.verify_asset(
        asset_id="asset-lift-a",
        actor=verifier,
        verification_status=VerificationStatus.VERIFIED,
        operational_status=OperationalStatus.OPERATIONAL,
        source_type=DataProvenance.SYNTHETIC_DEMO,
        notes="Checked lift operational",
        observed_at=datetime.now(UTC),
    )
    assert ver == 2
    assert updated.verification_status == VerificationStatus.VERIFIED
    history = v_svc.get_asset_history("asset-lift-a")
    assert len(history["verifications"]) == 1
    assert len(history["transitions"]) == 1


# ---------------------------------------------------------------------------
# Firebase Storage & Evidence Upload Hardening Tests
# ---------------------------------------------------------------------------


def test_storage_validation_and_firebase_storage_adapter(tmp_path: Path) -> None:
    for unsafe_name in ("", "../evil.png", "sub/evil.png", "sub\\evil.png", ".hidden", "a\x00b.png"):
        with pytest.raises(ValidationError):
            validate_upload_filename(unsafe_name)

    # Magic bytes checks
    validate_image_magic_bytes(b"\xff\xd8\xff\xe0" + b"\x00" * 8, "image/jpeg")
    validate_image_magic_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 8, "image/png")
    validate_image_magic_bytes(b"RIFF\x00\x00\x00\x00WEBP", "image/webp")
    with pytest.raises(ValidationError):
        validate_image_magic_bytes(b"", "image/png")
    with pytest.raises(ValidationError):
        validate_image_magic_bytes(b"GIF89a", "image/jpeg")

    # Local storage path safety & read/write
    local = LocalEvidenceStorage(tmp_path)
    png_data = b"\x89PNG\r\n\x1a\n" + b"\x01" * 10
    local.store_bytes(
        file_id="evd-1", stored_filename="evd-1.png", content=png_data, content_type="image/png"
    )
    assert local.read_bytes("evd-1.png") == png_data
    with pytest.raises(NotFoundError):
        local.read_bytes("missing.png")

    # Firebase Storage adapter
    bucket = _FakeBucket()
    fb_storage = FirebaseEvidenceStorage(bucket)
    uri = fb_storage.store_bytes(
        file_id="evd-2", stored_filename="evd-2.png", content=png_data, content_type="image/png"
    )
    assert uri == "gs://access360-test-bucket/evidence/evd-2.png"
    assert fb_storage.read_bytes("evd-2.png") == png_data
    with pytest.raises(NotFoundError):
        fb_storage.read_bytes("missing.png")

    broken_storage = FirebaseEvidenceStorage(_FakeBucket(fail_ops=True))
    with pytest.raises(ExternalServiceUnavailableError):
        broken_storage.store_bytes(
            file_id="evd-3", stored_filename="evd-3.png", content=png_data, content_type="image/png"
        )
    with pytest.raises(ExternalServiceUnavailableError):
        broken_storage.read_bytes("evd-3.png")


# ---------------------------------------------------------------------------
# Live Firebase Emulator Tests (Skipped unless FIRESTORE_EMULATOR_HOST is set)
# ---------------------------------------------------------------------------


@pytest.mark.skipif(
    not os.getenv("FIRESTORE_EMULATOR_HOST"),
    reason="FIRESTORE_EMULATOR_HOST not set; skipping live Firebase Emulator integration test.",
)
def test_live_firestore_emulator_roundtrip(tmp_path: Path) -> None:
    from google.cloud import firestore

    client = firestore.Client(project=os.getenv("FIREBASE_PROJECT_ID", "access360-emulator"))
    repos = FirestoreRepositoryBundle(client, fallback_upload_dir=tmp_path)
    StationService(repos).seed_bundle(build_synthetic_demo_bundle())
    assert repos.stations.get_station("synthetic-demo-station") is not None
    new_ver = repos.stations.increment_graph_version("synthetic-demo-station")
    assert new_ver == 2
    repos.stations.delete_station("synthetic-demo-station")
    assert repos.stations.get_station("synthetic-demo-station") is None
