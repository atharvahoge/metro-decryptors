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


def _serialize_model(model: Any) -> dict[str, Any]:
    return model.model_dump(mode="json")


class FirestoreStationRepository:
    def __init__(self, client: Any) -> None:
        self.client = client

    def _stations(self):
        return self.client.collection("stations")

    def list_stations(self) -> list[Station]:
        return [Station.model_validate(doc.to_dict()) for doc in self._stations().stream()]

    def get_station(self, station_id: str) -> Station | None:
        snap = self._stations().document(station_id).get()
        return Station.model_validate(snap.to_dict()) if snap.exists else None

    def upsert_station(self, station: Station) -> Station:
        updated = station.model_copy(update={"updated_at": datetime.now(UTC)})
        self._stations().document(updated.id).set(_serialize_model(updated))
        return updated

    def delete_station(self, station_id: str) -> None:
        self._stations().document(station_id).delete()

    def increment_graph_version(self, station_id: str) -> int:
        doc_ref = self._stations().document(station_id)
        snap = doc_ref.get()
        if not snap.exists:
            raise NotFoundError(f"Station '{station_id}' not found.")
        station = Station.model_validate(snap.to_dict())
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
        return [StationFloor.model_validate(d.to_dict()) for d in docs]

    def upsert_floor(self, floor: StationFloor) -> StationFloor:
        self._stations().document(floor.station_id).collection("floors").document(floor.id).set(
            _serialize_model(floor)
        )
        return floor

    def list_nodes(self, station_id: str) -> list[InfrastructureNode]:
        docs = self._stations().document(station_id).collection("nodes").stream()
        return [InfrastructureNode.model_validate(d.to_dict()) for d in docs]

    def get_node(self, node_id: str) -> InfrastructureNode | None:
        docs = self.client.collection_group("nodes").where("id", "==", node_id).limit(1).stream()
        for doc in docs:
            return InfrastructureNode.model_validate(doc.to_dict())
        return None

    def upsert_node(self, node: InfrastructureNode) -> InfrastructureNode:
        updated = node.model_copy(update={"updated_at": datetime.now(UTC)})
        self._stations().document(node.station_id).collection("nodes").document(node.id).set(
            _serialize_model(updated)
        )
        return updated

    def list_edges(self, station_id: str) -> list[PathwayEdge]:
        docs = self._stations().document(station_id).collection("edges").stream()
        return [PathwayEdge.model_validate(d.to_dict()) for d in docs]

    def get_edge(self, edge_id: str) -> PathwayEdge | None:
        docs = self.client.collection_group("edges").where("id", "==", edge_id).limit(1).stream()
        for doc in docs:
            return PathwayEdge.model_validate(doc.to_dict())
        return None

    def upsert_edge(self, edge: PathwayEdge) -> PathwayEdge:
        updated = edge.model_copy(update={"updated_at": datetime.now(UTC)})
        self._stations().document(edge.station_id).collection("edges").document(edge.id).set(
            _serialize_model(updated)
        )
        return updated

    def list_surveys(self, station_id: str) -> list[SurveyRecord]:
        docs = self._stations().document(station_id).collection("surveys").stream()
        items = [SurveyRecord.model_validate(d.to_dict()) for d in docs]
        return sorted(items, key=lambda s: s.surveyed_at, reverse=True)

    def add_survey(self, survey: SurveyRecord) -> SurveyRecord:
        self._stations().document(survey.station_id).collection("surveys").document(survey.id).set(
            _serialize_model(survey)
        )
        return survey


class FirestoreAssetRepository:
    def __init__(self, client: Any) -> None:
        self.client = client

    def _assets(self):
        return self.client.collection("facility_assets")

    def list_assets(self, station_id: str) -> list[FacilityAsset]:
        docs = self._assets().where("station_id", "==", station_id).stream()
        items = [FacilityAsset.model_validate(d.to_dict()) for d in docs]
        return sorted(items, key=lambda a: a.name)

    def get_asset(self, asset_id: str) -> FacilityAsset | None:
        snap = self._assets().document(asset_id).get()
        return FacilityAsset.model_validate(snap.to_dict()) if snap.exists else None

    def upsert_asset(self, asset: FacilityAsset) -> FacilityAsset:
        updated = asset.model_copy(update={"updated_at": datetime.now(UTC)})
        self._assets().document(asset.id).set(_serialize_model(updated))
        return updated

    def list_transitions(self, asset_id: str) -> list[StatusTransition]:
        docs = self.client.collection("status_transitions").where("asset_id", "==", asset_id).stream()
        items = [StatusTransition.model_validate(d.to_dict()) for d in docs]
        return sorted(items, key=lambda t: t.created_at, reverse=True)

    def list_station_transitions(self, station_id: str) -> list[StatusTransition]:
        docs = (
            self.client.collection("status_transitions")
            .where("station_id", "==", station_id)
            .stream()
        )
        items = [StatusTransition.model_validate(d.to_dict()) for d in docs]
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
        items = [VerificationRecord.model_validate(d.to_dict()) for d in docs]
        return sorted(items, key=lambda v: v.verified_at, reverse=True)

    def add_verification(self, record: VerificationRecord) -> VerificationRecord:
        self.client.collection("verification_records").document(record.id).set(
            _serialize_model(record)
        )
        return record


class FirestoreIncidentRepository:
    def __init__(self, client: Any) -> None:
        self.client = client

    def _incidents(self):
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
        items = [IncidentReport.model_validate(d.to_dict()) for d in query.stream()]
        return sorted(items, key=lambda i: i.created_at, reverse=True)

    def get_incident(self, incident_id: str) -> IncidentReport | None:
        snap = self._incidents().document(incident_id).get()
        return IncidentReport.model_validate(snap.to_dict()) if snap.exists else None

    def upsert_incident(self, incident: IncidentReport) -> IncidentReport:
        updated = incident.model_copy(update={"updated_at": datetime.now(UTC)})
        self._incidents().document(incident.id).set(_serialize_model(updated))
        return updated

    def list_corroborations(self, incident_id: str) -> list[IncidentCorroboration]:
        docs = (
            self._incidents()
            .document(incident_id)
            .collection("corroborations")
            .stream()
        )
        items = [IncidentCorroboration.model_validate(d.to_dict()) for d in docs]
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
        return RouteSession.model_validate(snap.to_dict()) if snap.exists else None

    def list_route_sessions(self, station_id: str) -> list[RouteSession]:
        docs = (
            self.client.collection("route_sessions")
            .where("station_id", "==", station_id)
            .stream()
        )
        items = [RouteSession.model_validate(d.to_dict()) for d in docs]
        return sorted(items, key=lambda s: s.updated_at, reverse=True)

    def mark_sessions_for_revalidation(
        self, station_id: str, new_graph_version: int
    ) -> list[str]:
        sessions = self.list_route_sessions(station_id)
        affected: list[str] = []
        now = datetime.now(UTC).isoformat()
        for session in sessions:
            if session.graph_version < new_graph_version:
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
        return JourneyCard.model_validate(snap.to_dict()) if snap.exists else None

    def list_journey_cards(self, station_id: str | None = None) -> list[JourneyCard]:
        query: Any = self.client.collection("journey_cards")
        if station_id is not None:
            query = query.where("station_id", "==", station_id)
        items = [JourneyCard.model_validate(d.to_dict()) for d in query.stream()]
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
        query: Any = self.client.collection("audit_logs")
        if station_id is not None:
            query = query.where("station_id", "==", station_id)
        items = [AuditLog.model_validate(d.to_dict()) for d in query.stream()]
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
        return EvidenceFile.model_validate(snap.to_dict()) if snap.exists else None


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
            self.storage = LocalEvidenceStorage(fallback_upload_dir or Path("../data/uploads"))

    def run_in_transaction(self, fn: Callable[[], Any]) -> Any:
        # Firestore single-op writes in this adapter execute immediately;
        # multi-document atomicity is handled in service order or Firestore transactions.
        return fn()

    def now_utc(self) -> datetime:
        return datetime.now(UTC)

