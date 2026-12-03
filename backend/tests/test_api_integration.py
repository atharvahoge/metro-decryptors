"""Acceptance tests 27-34 & security/Firestore adapter tests."""

from __future__ import annotations

import pytest
from pydantic import ValidationError as PydanticValidationError

from app.config import Settings
from app.repositories.firestore_repo import FirestoreRepositoryBundle


def _demo_admin_headers(client) -> dict[str, str]:
    login = client.post(
        "/api/v1/auth/demo-login",
        json={
            "email": "admin@access360.local",
            "password": "demo-admin-change-me",
        },
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_27_28_30_disruption_rerouting_and_caregiver_card_live_revalidation(client):
    # 1. Plan wheelchair route -> uses Lift A
    route_res = client.post(
        "/api/v1/journeys/route",
        json={
            "station_id": "synthetic-demo-station",
            "origin_node_id": "node-ent-east",
            "destination_node_id": "node-platform-1",
            "profile_type": "WHEELCHAIR",
        },
    )
    assert route_res.status_code == 200
    session_id = route_res.json()["session_id"]
    assert route_res.json()["graph_version"] == 1
    assert "node-l1-lift-lobby" in route_res.json()["route"]["primary_route"]["node_ids"]

    # Create caregiver card linked to session
    card_res = client.post(
        "/api/v1/caregiver-cards",
        json={"route_session_id": session_id, "label": "Mom Metro Trip"},
    )
    assert card_res.status_code == 200
    token = card_res.json()["token"]

    # 2. Submit citizen report on Lift A -> pending only, does NOT invalidate session
    rep = client.post(
        "/api/v1/incidents",
        json={
            "station_id": "synthetic-demo-station",
            "asset_id": "asset-lift-a",
            "issue_type": "LIFT_NOT_FUNCTIONING",
            "description": "Simulated Lift A outage",
            "is_simulated": True,
        },
    )
    assert rep.status_code == 200
    incident_id = rep.json()["id"]

    status_before = client.get(f"/api/v1/journeys/{session_id}/status").json()
    assert status_before["needs_revalidation"] is False

    # 3. Admin approves Lift A outage -> increments graph_version & invalidates session
    headers = _demo_admin_headers(client)
    approve = client.post(
        f"/api/v1/incidents/{incident_id}/review",
        headers=headers,
        json={"decision": "approve", "notes": "Simulated Lift A outage approved"},
    )
    assert approve.status_code == 200
    assert approve.json()["new_graph_version"] == 2
    assert session_id in approve.json()["affected_session_ids"]

    status_after = client.get(f"/api/v1/journeys/{session_id}/status").json()
    assert status_after["needs_revalidation"] is True
    assert status_after["current_graph_version"] == 2

    # 4. Revalidate session -> switches to Accessible Ramp B
    reval = client.post(f"/api/v1/journeys/{session_id}/revalidate")
    assert reval.status_code == 200
    assert reval.json()["graph_version"] == 2
    assert "node-l1-ramp-mid" in reval.json()["route"]["primary_route"]["node_ids"]

    # 5. Approve simulated Ramp B outage -> caregiver card live refresh returns NO ROUTE!
    rep2 = client.post(
        "/api/v1/incidents",
        json={
            "station_id": "synthetic-demo-station",
            "asset_id": "asset-ramp-b",
            "issue_type": "RAMP_BLOCKED",
            "description": "Simulated Ramp B blockage",
            "is_simulated": True,
        },
    )
    inc2_id = rep2.json()["id"]
    approve2 = client.post(
        f"/api/v1/incidents/{inc2_id}/review",
        headers=headers,
        json={"decision": "approve", "notes": "Simulated Ramp B blocked"},
    )
    assert approve2.status_code == 200

    card_live = client.get(f"/api/v1/caregiver-cards/{token}")
    assert card_live.status_code == 200
    assert card_live.json()["graph_version"] == 3
    assert (
        card_live.json()["latest_route"]["outcome"] == "NO_VERIFIED_ACCESSIBLE_ROUTE"
    )

    # Revoke caregiver card -> subsequent fetches rejected
    rev = client.delete(f"/api/v1/caregiver-cards/{token}")
    assert rev.status_code == 200
    assert client.get(f"/api/v1/caregiver-cards/{token}").status_code == 422


def test_32_unauthorized_admin_requests_rejected_and_prod_refuses_demo_auth(client):
    # Unauthenticated review rejected
    res = client.post(
        "/api/v1/incidents/fake-id/review",
        json={"decision": "approve"},
    )
    assert res.status_code == 403

    # Production refuses to start with AUTH_MODE=demo
    with pytest.raises(PydanticValidationError, match="production"):
        Settings(app_env="production", auth_mode="demo")


def test_33_and_34_synthetic_data_explicitly_labeled_in_station_and_analytics(client):
    graph = client.get("/api/v1/stations/synthetic-demo-station/graph")
    assert graph.status_code == 200
    data = graph.json()
    assert data["station"]["is_synthetic_demo"] is True
    assert "SYNTHETIC DEMONSTRATION DATA" in data["station"]["disclaimer_text"]
    # Coverage must not misclassify synthetic records as physically surveyed
    assert data["coverage"]["physically_surveyed_assets"] == 0
    assert data["coverage"]["total_assets"] == 12
    assert data["coverage"]["synthetic_assets"] == 11
    assert data["coverage"]["unverified_assets"] == 1

    analytics = client.get("/api/v1/analytics/summary?station_id=synthetic-demo-station")
    assert analytics.status_code == 200
    adata = analytics.json()
    assert adata["contains_synthetic_demo_data"] is True
    assert "SIMULATED DATA" in adata["data_disclosure"]


def test_export_and_gtfs_pathways_and_validation(client):
    val = client.post("/api/v1/stations/synthetic-demo-station/validate")
    assert val.status_code == 200
    assert val.json()["is_valid"] is True
    assert val.json()["step_free_reachable"] is True

    gtfs = client.get("/api/v1/stations/synthetic-demo-station/export?format=gtfs_pathways")
    assert gtfs.status_code == 200
    assert "pathway_id,from_stop_id,to_stop_id" in gtfs.json()["pathways_txt"]
    assert "does not natively represent" in gtfs.json()["gtfs_limitations"]


def test_firestore_repository_adapter_with_in_memory_stub(tmp_path):
    """Verify FirestoreRepositoryBundle maps domain entities accurately."""

    class _FakeSnap:
        def __init__(self, data):
            self._data = data
            self.exists = data is not None

        def to_dict(self):
            return self._data

    class _FakeDocRef:
        def __init__(self, store, path):
            self._store = store
            self._path = path

        def set(self, data):
            self._store[self._path] = data

        def update(self, patch):
            self._store[self._path].update(patch)

        def get(self):
            return _FakeSnap(self._store.get(self._path))

        def delete(self):
            self._store.pop(self._path, None)

        def collection(self, name):
            return _FakeCol(self._store, f"{self._path}/{name}")

    class _FakeQuery:
        def __init__(self, docs):
            self._docs = docs

        def where(self, field, op, val):
            assert op == "=="
            return _FakeQuery([d for d in self._docs if d.to_dict().get(field) == val])

        def order_by(self, field):
            return _FakeQuery(sorted(self._docs, key=lambda d: d.to_dict().get(field, 0)))

        def stream(self):
            return list(self._docs)

    class _FakeCol(_FakeQuery):
        def __init__(self, store, prefix):
            self._store = store
            self._prefix = prefix
            docs = [
                _FakeSnap(v)
                for k, v in store.items()
                if k.startswith(prefix + "/") and "/" not in k[len(prefix) + 1 :]
            ]
            super().__init__(docs)

        def document(self, doc_id):
            return _FakeDocRef(self._store, f"{self._prefix}/{doc_id}")

    class _FakeClient:
        def __init__(self):
            self.store = {}

        def collection(self, name):
            return _FakeCol(self.store, name)

        def collection_group(self, name):
            docs = [_FakeSnap(v) for k, v in self.store.items() if f"/{name}/" in k]
            return _FakeQuery(docs)

    from app.station.demo_fixture import build_synthetic_demo_bundle

    fs_client = _FakeClient()
    repos = FirestoreRepositoryBundle(fs_client, fallback_upload_dir=tmp_path)
    bundle = build_synthetic_demo_bundle()
    repos.stations.upsert_station(bundle["station"])
    assert repos.stations.get_station("synthetic-demo-station") is not None
    new_ver = repos.stations.increment_graph_version("synthetic-demo-station")
    assert new_ver == 2


def test_security_negative_route_override_rejected_and_upload_magic_bytes_enforced(client):
    # Negative routing weight override must be rejected (422)
    bad_route = client.post(
        "/api/v1/journeys/route",
        json={
            "station_id": "synthetic-demo-station",
            "origin_node_id": "node-ent-east",
            "destination_node_id": "node-platform-1",
            "profile_type": "WHEELCHAIR",
            "custom_overrides": {"weight_distance": -5.0},
        },
    )
    assert bad_route.status_code == 422

    # Spoofed MIME header with non-PNG payload must be rejected (422)
    bad_upload = client.post(
        "/api/v1/evidence/upload",
        files={"file": ("evil.png", b"<script>alert(1)</script>", "image/png")},
    )
    assert bad_upload.status_code == 422

    # Valid PNG magic header succeeds, and retrieval requires staff auth
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    good_upload = client.post(
        "/api/v1/evidence/upload",
        files={"file": ("sign.png", png_bytes, "image/png")},
    )
    assert good_upload.status_code == 200
    evd_id = good_upload.json()["id"]

    assert client.get(f"/api/v1/evidence/{evd_id}").status_code == 403
    headers = _demo_admin_headers(client)
    assert client.get(f"/api/v1/evidence/{evd_id}", headers=headers).status_code == 200

    # Public incidents endpoint must redact reporter_id
    client.post(
        "/api/v1/incidents",
        json={
            "station_id": "synthetic-demo-station",
            "asset_id": "asset-lift-a",
            "issue_type": "LIFT_NOT_FUNCTIONING",
            "description": "Public privacy check report",
            "reporter_id": "sensitive-user-email@example.com",
        },
    )
    pub = client.get("/api/v1/incidents/public?station_id=synthetic-demo-station")
    assert pub.status_code == 200
    row = pub.json()[0]
    assert "reporter_id" not in row
    assert "independent_reporter_ids" not in row


def test_station_survey_authoring_and_gtfs_pathways_import_roundtrip(client):
    headers = _demo_admin_headers(client)
    assert (
        client.post(
            "/api/v1/stations",
            headers=headers,
            json={
                "id": "survey-test-station",
                "code": "SURV-1",
                "name": "Surveyed Test Station",
                "city": "Test City",
                "provenance": "MANUAL_UNVERIFIED",
                "is_synthetic_demo": False,
            },
        ).status_code
        == 200
    )
    assert (
        client.post(
            "/api/v1/stations/survey-test-station/floors",
            headers=headers,
            json={"id": "f0", "station_id": "survey-test-station", "level_order": 0, "name": "Ground"},
        ).status_code
        == 200
    )
    for nid, ntype in [("n1", "ENTRANCE"), ("n2", "PLATFORM")]:
        assert (
            client.post(
                "/api/v1/stations/survey-test-station/nodes",
                headers=headers,
                json={
                    "id": nid,
                    "station_id": "survey-test-station",
                    "floor_id": "f0",
                    "node_type": ntype,
                    "display_name": f"Node {nid}",
                    "provenance": "EXTERNAL_IMPORT",
                },
            ).status_code
            == 200
        )

    gtfs_csv = (
        "pathway_id,from_stop_id,to_stop_id,pathway_mode,is_bidirectional,length,stair_count,max_slope,min_width\n"
        "p-gtfs-1,n1,n2,1,1,24.0,0,2.0,1.6\n"
    )
    imp = client.post(
        "/api/v1/stations/survey-test-station/import",
        headers=headers,
        json={"format": "gtfs_pathways", "payload": gtfs_csv},
    )
    assert imp.status_code == 200
    assert imp.json()["is_valid"] is True
    assert imp.json()["step_free_reachable"] is True

    graph = client.get("/api/v1/stations/survey-test-station/graph").json()
    assert graph["edges"][0]["provenance"] == "EXTERNAL_IMPORT"
    assert graph["edges"][0]["verification_status"] == "UNVERIFIED"
    assert graph["coverage"]["physically_surveyed_assets"] == 0


def test_recent_journeys_returns_persisted_route_sessions(client):
    profiles = client.get("/api/v1/profiles")
    assert profiles.status_code == 200
    assert "GENERAL" in profiles.json()["presets"]

    res = client.post(
        "/api/v1/journeys/route",
        json={
            "station_id": "synthetic-demo-station",
            "origin_node_id": "node-ent-east",
            "destination_node_id": "node-platform-1",
            "profile_type": "GENERAL",
        },
    )
    assert res.status_code == 200
    recent = client.get("/api/v1/journeys/recent?station_id=synthetic-demo-station")
    assert recent.status_code == 200
    items = recent.json()
    assert len(items) >= 1
    assert items[0]["session_id"] == res.json()["session_id"]
    assert items[0]["profile_type"] == "GENERAL"
    assert items[0]["outcome"] == "VERIFIED_ACCESSIBLE_FOUND"
    assert items[0]["total_distance_m"] == pytest.approx(90.0)


def test_settings_port_prefers_cloud_run_port():
    from app.config import Settings

    assert Settings(app_port=8000, port=None).resolved_port == 8000
    assert Settings(app_port=8000, port=8080).resolved_port == 8080
