"""Cloud Firestore & Firebase Storage repository adapter."""

from __future__ import annotations

from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from app.domain.exceptions import NotFoundError
from app.domain.models import (
    AuditLog,
    EvidenceFile,
    FacilityAsset,
    IncidentCorroboration,
    IncidentReport,
    InfrastructureNode,
    JourneyCard,
    PathwayEdge,
    RouteSession,
    Station,
    StationFloor,
    StatusTransition,
    SurveyRecord,
    VerificationRecord,
)
from app.repositories.storage import FirebaseEvidenceStorage, LocalEvidenceStorage

_DEFAULT_FALLBACK_UPLOAD_DIR = Path(__file__).resolve().parents[3] / "data" / "uploads"


def _serialize_model(model: Any) -> dict[str, Any]:
    return model.model_dump(mode="json")


def _snap_dict(snap: Any) -> dict[str, Any] | None:
    if not getattr(snap, "exists", False):
        return None
    data = snap.to_dict()
    return data if isinstance(data, dict) else None


def _snap_id(snap: Any, fallback_key: str = "id") -> str | None:
    doc_id = getattr(snap, "id", None)
    if isinstance(doc_id, str) and doc_id:
        return doc_id
    data = snap.to_dict()
    if isinstance(data, dict):
        val = data.get(fallback_key)
        return str(val) if val is not None else None
    return None


def _limit_one(query: Any) -> Any:
    return query.limit(1) if hasattr(query, "limit") else query


def _preserved_created_at(existing: dict[str, Any] | None) -> datetime | None:
    if not existing:
        return None
    raw = existing.get("created_at")
    if isinstance(raw, datetime):
        return raw.replace(tzinfo=UTC) if raw.tzinfo is None else raw.astimezone(UTC)
    if isinstance(raw, str) and raw.strip():
        return datetime.fromisoformat(raw.replace("Z", "+00:00"))
    return None


def _update_fields(existing: dict[str, Any] | None) -> dict[str, Any]:
    updates: dict[str, Any] = {"updated_at": datetime.now(UTC)}
    created = _preserved_created_at(existing)
    if created is not None:
        updates["created_at"] = created
    return updates


class FirestoreStationRepository:
    def __init__(self, client: Any) -> None:
        self.client = client

    def _stations(self) -> Any:
        return self.client.collection("stations")

    def list_stations(self) -> list[Station]:
        items = [
            Station.model_validate(data)
            for doc in self._stations().stream()
            if (data := _snap_dict(doc)) is not None
        ]
        return sorted(items, key=lambda s: s.name)

    def get_station(self, station_id: str) -> Station | None:
        snap = self._stations().document(station_id).get()
        data = _snap_dict(snap)
        return Station.model_validate(data) if data is not None else None

    def upsert_station(self, station: Station) -> Station:
        doc_ref = self._stations().document(station.id)
        existing = _snap_dict(doc_ref.get())
        updated = station.model_copy(update=_update_fields(existing))
        doc_ref.set(_serialize_model(updated))
        return updated

    def delete_station(self, station_id: str) -> None:
        station_ref = self._stations().document(station_id)

        # Delete subcollections under stations/{station_id}
        for sub_name in ("floors", "nodes", "edges", "surveys"):
            sub_col = station_ref.collection(sub_name)
            for doc in list(sub_col.stream()):
                doc_id = _snap_id(doc)
                if doc_id:
                    sub_col.document(doc_id).delete()

        # Delete incident corroborations before deleting incident_reports
        inc_col = self.client.collection("incident_reports")
        for inc_doc in list(inc_col.where("station_id", "==", station_id).stream()):
            inc_id = _snap_id(inc_doc)
            if not inc_id:
                continue
            corr_col = inc_col.document(inc_id).collection("corroborations")
            for corr_doc in list(corr_col.stream()):
                corr_id = _snap_id(corr_doc)
                if corr_id:
                    corr_col.document(corr_id).delete()
            inc_col.document(inc_id).delete()

        # Delete station-scoped top-level collections (audit_logs intentionally preserved like SQLite)
        cascade_collections = (
            ("facility_assets", "id"),
            ("route_sessions", "id"),
            ("journey_cards", "token"),
            ("status_transitions", "id"),
            ("verification_records", "id"),
        )
        for col_name, id_field in cascade_collections:
            col = self.client.collection(col_name)
            for doc in list(col.where("station_id", "==", station_id).stream()):
                doc_id = _snap_id(doc, fallback_key=id_field)
                if doc_id:
                    col.document(doc_id).delete()

        station_ref.delete()

    def increment_graph_version(self, station_id: str) -> int:
        doc_ref = self._stations().document(station_id)
        if hasattr(self.client, "transaction"):
            from google.cloud import firestore as gc_firestore

            transaction = self.client.transaction()

            @gc_firestore.transactional
            def _update_in_tx(tx: Any) -> int:
                snap = doc_ref.get(transaction=tx)
                data = _snap_dict(snap)
                if data is None:
                    raise NotFoundError(f"Station '{station_id}' not found.")
                station = Station.model_validate(data)
                new_version = station.graph_version + 1
                tx.update(
                    doc_ref,
                    {
                        "graph_version": new_version,
                        "updated_at": datetime.now(UTC).isoformat(),
                    },
                )
                return new_version

            return _update_in_tx(transaction)

        snap = doc_ref.get()
        data = _snap_dict(snap)
        if data is None:
            raise NotFoundError(f"Station '{station_id}' not found.")
        station = Station.model_validate(data)
        new_version = station.graph_version + 1
        doc_ref.update({"graph_version": new_version, "updated_at": datetime.now(UTC).isoformat()})
        return new_version

    def list_floors(self, station_id: str) -> list[StationFloor]:
        docs = (
            self._stations()
            .document(station_id)
            .collection("floors")
            .order_by("level_order")
            .stream()
        )
        items = [
            StationFloor.model_validate(data)
            for d in docs
            if (data := _snap_dict(d)) is not None
        ]
        return sorted(items, key=lambda f: f.level_order)

    def upsert_floor(self, floor: StationFloor) -> StationFloor:
        self._stations().document(floor.station_id).collection("floors").document(floor.id).set(
            _serialize_model(floor)
        )
        return floor

    def list_nodes(self, station_id: str) -> list[InfrastructureNode]:
        docs = self._stations().document(station_id).collection("nodes").stream()
        items = [
            InfrastructureNode.model_validate(data)
            for d in docs
            if (data := _snap_dict(d)) is not None
        ]
        return sorted(items, key=lambda n: n.display_name)

    def get_node(self, node_id: str) -> InfrastructureNode | None:
        docs = _limit_one(
            self.client.collection_group("nodes").where("id", "==", node_id)
        ).stream()
        for doc in docs:
            data = _snap_dict(doc)
            if data is not None:
                return InfrastructureNode.model_validate(data)
        return None

    def upsert_node(self, node: InfrastructureNode) -> InfrastructureNode:
        doc_ref = (
            self._stations()
            .document(node.station_id)
            .collection("nodes")
            .document(node.id)
        )
        existing = _snap_dict(doc_ref.get())
        updated = node.model_copy(update=_update_fields(existing))
        doc_ref.set(_serialize_model(updated))
        return updated

    def list_edges(self, station_id: str) -> list[PathwayEdge]:
        docs = self._stations().document(station_id).collection("edges").stream()
        items = [
            PathwayEdge.model_validate(data)
            for d in docs
            if (data := _snap_dict(d)) is not None
        ]
        return sorted(items, key=lambda e: e.id)

    def get_edge(self, edge_id: str) -> PathwayEdge | None:
        docs = _limit_one(
            self.client.collection_group("edges").where("id", "==", edge_id)
        ).stream()
        for doc in docs:
            data = _snap_dict(doc)
            if data is not None:
                return PathwayEdge.model_validate(data)
        return None

    def upsert_edge(self, edge: PathwayEdge) -> PathwayEdge:
        doc_ref = (
            self._stations()
            .document(edge.station_id)
            .collection("edges")
            .document(edge.id)
        )
        existing = _snap_dict(doc_ref.get())
        updated = edge.model_copy(update=_update_fields(existing))
        doc_ref.set(_serialize_model(updated))
        return updated

    def list_surveys(self, station_id: str) -> list[SurveyRecord]:
        docs = self._stations().document(station_id).collection("surveys").stream()
        items = [
            SurveyRecord.model_validate(data)
            for d in docs
            if (data := _snap_dict(d)) is not None
        ]
        return sorted(items, key=lambda s: s.surveyed_at, reverse=True)

    def add_survey(self, survey: SurveyRecord) -> SurveyRecord:
        self._stations().document(survey.station_id).collection("surveys").document(survey.id).set(
            _serialize_model(survey)
        )
        return survey


class FirestoreAssetRepository:
    def __init__(self, client: Any) -> None:
        self.client = client

    def _assets(self) -> Any:
        return self.client.collection("facility_assets")

    def list_assets(self, station_id: str) -> list[FacilityAsset]:
        docs = self._assets().where("station_id", "==", station_id).stream()
        items = [
            FacilityAsset.model_validate(data)
            for d in docs
            if (data := _snap_dict(d)) is not None
        ]
        return sorted(items, key=lambda a: a.name)

    def get_asset(self, asset_id: str) -> FacilityAsset | None:
        snap = self._assets().document(asset_id).get()
        data = _snap_dict(snap)
        return FacilityAsset.model_validate(data) if data is not None else None

    def upsert_asset(self, asset: FacilityAsset) -> FacilityAsset:
        doc_ref = self._assets().document(asset.id)
        existing = _snap_dict(doc_ref.get())
        updated = asset.model_copy(update=_update_fields(existing))
        doc_ref.set(_serialize_model(updated))
        return updated

    def list_transitions(self, asset_id: str) -> list[StatusTransition]:
        docs = self.client.collection("status_transitions").where("asset_id", "==", asset_id).stream()
        items = [
            StatusTransition.model_validate(data)
            for d in docs
            if (data := _snap_dict(d)) is not None
        ]
        return sorted(items, key=lambda t: t.created_at, reverse=True)

    def list_station_transitions(self, station_id: str) -> list[StatusTransition]:
        docs = (
            self.client.collection("status_transitions")
            .where("station_id", "==", station_id)
            .stream()
        )
        items = [
            StatusTransition.model_validate(data)
            for d in docs
            if (data := _snap_dict(d)) is not None
        ]
        return sorted(items, key=lambda t: t.created_at, reverse=True)

    def add_transition(self, transition: StatusTransition) -> StatusTransition:
        self.client.collection("status_transitions").document(transition.id).set(
            _serialize_model(transition)
        )
        return transition

    def list_verifications(self, asset_id: str) -> list[VerificationRecord]:
        docs = (
            self.client.collection("verification_records")
            .where("asset_id", "==", asset_id)
            .stream()
        )
        items = [
            VerificationRecord.model_validate(data)
            for d in docs
            if (data := _snap_dict(d)) is not None
        ]
        return sorted(items, key=lambda v: v.verified_at, reverse=True)

    def add_verification(self, record: VerificationRecord) -> VerificationRecord:
        self.client.collection("verification_records").document(record.id).set(
            _serialize_model(record)
        )
        return record


class FirestoreIncidentRepository:
    def __init__(self, client: Any) -> None:
        self.client = client

    def _incidents(self) -> Any:
        return self.client.collection("incident_reports")

    def list_incidents(
        self,
        station_id: str | None = None,
        asset_id: str | None = None,
        status: str | None = None,
    ) -> list[IncidentReport]:
        query: Any = self._incidents()
        if station_id is not None:
            query = query.where("station_id", "==", station_id)
        if asset_id is not None:
            query = query.where("asset_id", "==", asset_id)
        if status is not None:
            query = query.where("status", "==", status)
        items = [
            IncidentReport.model_validate(data)
            for d in query.stream()
            if (data := _snap_dict(d)) is not None
        ]
        return sorted(items, key=lambda i: i.created_at, reverse=True)

    def get_incident(self, incident_id: str) -> IncidentReport | None:
        snap = self._incidents().document(incident_id).get()
        data = _snap_dict(snap)
        return IncidentReport.model_validate(data) if data is not None else None

    def upsert_incident(self, incident: IncidentReport) -> IncidentReport:
        doc_ref = self._incidents().document(incident.id)
        existing = _snap_dict(doc_ref.get())
        updated = incident.model_copy(update=_update_fields(existing))
        doc_ref.set(_serialize_model(updated))
        return updated

    def list_corroborations(self, incident_id: str) -> list[IncidentCorroboration]:
        docs = (
            self._incidents()
            .document(incident_id)
            .collection("corroborations")
            .stream()
        )
        items = [
            IncidentCorroboration.model_validate(data)
            for d in docs
            if (data := _snap_dict(d)) is not None
        ]
        return sorted(items, key=lambda c: c.created_at)

    def add_corroboration(
        self, corroboration: IncidentCorroboration
    ) -> IncidentCorroboration:
        (
            self._incidents()
            .document(corroboration.incident_id)
            .collection("corroborations")
            .document(corroboration.id)
            .set(_serialize_model(corroboration))
        )
        return corroboration


class FirestoreJourneyRepository:
    def __init__(self, client: Any) -> None:
        self.client = client

    def save_route_session(self, session: RouteSession) -> RouteSession:
        updated = session.model_copy(update={"updated_at": datetime.now(UTC)})
        self.client.collection("route_sessions").document(session.id).set(
            _serialize_model(updated)
        )
        return updated

    def get_route_session(self, session_id: str) -> RouteSession | None:
        snap = self.client.collection("route_sessions").document(session_id).get()
        data = _snap_dict(snap)
        return RouteSession.model_validate(data) if data is not None else None

    def list_route_sessions(self, station_id: str) -> list[RouteSession]:
        docs = (
            self.client.collection("route_sessions")
            .where("station_id", "==", station_id)
            .stream()
        )
        items = [
            RouteSession.model_validate(data)
            for d in docs
            if (data := _snap_dict(d)) is not None
        ]
        return sorted(items, key=lambda s: s.updated_at, reverse=True)

    def mark_sessions_for_revalidation(
        self, station_id: str, new_graph_version: int
    ) -> list[str]:
        sessions = self.list_route_sessions(station_id)
        affected: list[str] = []
        now = datetime.now(UTC).isoformat()
        targets = [s for s in sessions if s.graph_version < new_graph_version]
        if not targets:
            return []

        if hasattr(self.client, "batch"):
            for i in range(0, len(targets), 450):
                batch = self.client.batch()
                for session in targets[i : i + 450]:
                    ref = self.client.collection("route_sessions").document(session.id)
                    batch.update(ref, {"needs_revalidation": True, "updated_at": now})
                    affected.append(session.id)
                batch.commit()
            return affected

        for session in targets:
            self.client.collection("route_sessions").document(session.id).update(
                {"needs_revalidation": True, "updated_at": now}
            )
            affected.append(session.id)
        return affected

    def save_journey_card(self, card: JourneyCard) -> JourneyCard:
        self.client.collection("journey_cards").document(card.token).set(_serialize_model(card))
        return card

    def get_journey_card(self, token: str) -> JourneyCard | None:
        snap = self.client.collection("journey_cards").document(token).get()
        data = _snap_dict(snap)
        return JourneyCard.model_validate(data) if data is not None else None

    def list_journey_cards(self, station_id: str | None = None) -> list[JourneyCard]:
        query: Any = self.client.collection("journey_cards")
        if station_id is not None:
            query = query.where("station_id", "==", station_id)
        items = [
            JourneyCard.model_validate(data)
            for d in query.stream()
            if (data := _snap_dict(d)) is not None
        ]
        return sorted(items, key=lambda c: c.created_at, reverse=True)


class FirestoreAuditRepository:
    def __init__(self, client: Any) -> None:
        self.client = client

    def add_audit_log(self, log: AuditLog) -> AuditLog:
        self.client.collection("audit_logs").document(log.id).set(_serialize_model(log))
        return log

    def list_audit_logs(
        self, station_id: str | None = None, limit: int = 100
    ) -> list[AuditLog]:
        if limit <= 0:
            return []
        query: Any = self.client.collection("audit_logs")
        if station_id is not None:
            query = query.where("station_id", "==", station_id)
        items = [
            AuditLog.model_validate(data)
            for d in query.stream()
            if (data := _snap_dict(d)) is not None
        ]
        items.sort(key=lambda a: a.created_at, reverse=True)
        return items[:limit]


class FirestoreEvidenceRepository:
    def __init__(self, client: Any) -> None:
        self.client = client

    def save_evidence_meta(self, meta: EvidenceFile) -> EvidenceFile:
        self.client.collection("evidence_files").document(meta.id).set(_serialize_model(meta))
        return meta

    def get_evidence_meta(self, file_id: str) -> EvidenceFile | None:
        snap = self.client.collection("evidence_files").document(file_id).get()
        data = _snap_dict(snap)
        return EvidenceFile.model_validate(data) if data is not None else None


class FirestoreRepositoryBundle:
    """Cloud Firestore implementation of RepositoryBundle."""

    def __init__(
        self,
        client: Any,
        storage_bucket: Any | None = None,
        fallback_upload_dir: Path | None = None,
    ) -> None:
        self.client = client
        self.stations = FirestoreStationRepository(client)
        self.assets = FirestoreAssetRepository(client)
        self.incidents = FirestoreIncidentRepository(client)
        self.journeys = FirestoreJourneyRepository(client)
        self.audit = FirestoreAuditRepository(client)
        self.evidence = FirestoreEvidenceRepository(client)
        if storage_bucket is not None:
            self.storage = FirebaseEvidenceStorage(storage_bucket)
        else:
            self.storage = LocalEvidenceStorage(
                fallback_upload_dir or _DEFAULT_FALLBACK_UPLOAD_DIR
            )

    def run_in_transaction(self, fn: Callable[[], Any]) -> Any:
        """Execute service callback; graph_version increments use Firestore transactions."""
        # Core domain services perform reads/queries after writes inside callbacks
        # (e.g., StationService.import_station_data validates after upserts), which
        # Firestore's read-before-write transaction model disallows globally. Atomic
        # graph_version updates use @firestore.transactional directly.
        return fn()

    def now_utc(self) -> datetime:
        return datetime.now(UTC)
