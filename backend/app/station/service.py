"""Station infrastructure and survey management service."""

from __future__ import annotations

import uuid
from typing import Any

from app.domain.enums import DataProvenance, VerificationStatus
from app.domain.exceptions import NotFoundError, ValidationError
from app.domain.models import (
    AuditLog,
    FacilityAsset,
    InfrastructureNode,
    PathwayEdge,
    Station,
    StationFloor,
    SurveyRecord,
    User,
)
from app.repositories.interfaces import RepositoryBundle
from app.station.importer_exporter import (
    StationGraphBundleSchema,
    export_edges_csv,
    export_gtfs_pathways,
    export_station_json,
    parse_edges_csv_import,
    parse_gtfs_pathways_import,
    parse_station_json_import,
)
from app.station.validator import (
    GraphValidationReport,
    compute_coverage_metrics,
    validate_station_graph,
)
from app.verification.service import refresh_asset_dimensions

FIELD_SURVEY_CHECKLIST: list[dict[str, str]] = [
    {"key": "entrance_accessibility", "label": "1. Entrance accessibility & step-free threshold"},
    {"key": "ticketing_and_gates", "label": "2. Ticketing counter & wide accessible gate"},
    {"key": "corridor_dimensions", "label": "3. Corridor clear widths & pinch points"},
    {"key": "width_and_gradient", "label": "4. Path width & longitudinal gradient"},
    {"key": "stairs_and_ramps", "label": "5. Stairs count, handrails, and ramp edge protection"},
    {"key": "lift_location_dimensions", "label": "6. Lift location, door width & cab size"},
    {"key": "platform_access", "label": "7. Platform step-free access & tactile warning strip"},
    {"key": "exits", "label": "8. Accessible exits & emergency egress"},
    {"key": "resting_assistance", "label": "9. Resting points, accessible restroom & assistance desk"},
    {"key": "evidence_verification", "label": "10. Evidence photos, survey date & verification sign-off"},
]


class StationService:
    """Manages stations, multi-level pathway graphs, surveys, and import/export."""

    def __init__(self, repos: RepositoryBundle) -> None:
        self.repos = repos

    def list_stations(self) -> list[Station]:
        return self.repos.stations.list_stations()

    def get_station(self, station_id: str) -> Station:
        station = self.repos.stations.get_station(station_id)
        if station is None:
            raise NotFoundError(f"Station '{station_id}' not found.")
        return station

    def get_station_graph(self, station_id: str) -> dict[str, Any]:
        station = self.get_station(station_id)
        now = self.repos.now_utc()
        floors = self.repos.stations.list_floors(station_id)
        nodes = self.repos.stations.list_nodes(station_id)
        edges = self.repos.stations.list_edges(station_id)
        assets = [
            refresh_asset_dimensions(a, now) for a in self.repos.assets.list_assets(station_id)
        ]
        surveys = self.repos.stations.list_surveys(station_id)
        physical_surveys = [
            s for s in surveys if s.provenance == DataProvenance.PHYSICALLY_SURVEYED
        ]
        latest_physical = physical_surveys[0].surveyed_at if physical_surveys else None
        coverage = compute_coverage_metrics(nodes, edges, assets, latest_physical)
        validation = validate_station_graph(
            station_id=station_id,
            floors=floors,
            nodes=nodes,
            edges=edges,
            assets=assets,
        )
        return {
            "station": station,
            "floors": floors,
            "nodes": nodes,
            "edges": edges,
            "assets": assets,
            "coverage": coverage,
            "validation": validation,
            "checklist_template": FIELD_SURVEY_CHECKLIST,
        }

    def create_or_update_station(self, station: Station, actor: User) -> Station:
        now = self.repos.now_utc()

        def _tx() -> Station:
            saved = self.repos.stations.upsert_station(station)
            self.repos.audit.add_audit_log(
                AuditLog(
                    id=f"aud-{uuid.uuid4().hex[:12]}",
                    actor_id=actor.id,
                    actor_role=actor.role,
                    action="STATION_UPSERTED",
                    entity_type="Station",
                    entity_id=saved.id,
                    station_id=saved.id,
                    details={"provenance": saved.provenance.value},
                    created_at=now,
                )
            )
            return saved

        return self.repos.run_in_transaction(_tx)

    def upsert_floor(self, floor: StationFloor, actor: User) -> StationFloor:
        self.get_station(floor.station_id)

        def _tx() -> StationFloor:
            saved = self.repos.stations.upsert_floor(floor)
            self.repos.stations.increment_graph_version(floor.station_id)
            return saved

        return self.repos.run_in_transaction(_tx)

    def upsert_node(self, node: InfrastructureNode, actor: User) -> InfrastructureNode:
        self.get_station(node.station_id)
        now = self.repos.now_utc()

        def _tx() -> InfrastructureNode:
            saved = self.repos.stations.upsert_node(node)
            new_ver = self.repos.stations.increment_graph_version(node.station_id)
            self.repos.journeys.mark_sessions_for_revalidation(node.station_id, new_ver)
            self.repos.audit.add_audit_log(
                AuditLog(
                    id=f"aud-{uuid.uuid4().hex[:12]}",
                    actor_id=actor.id,
                    actor_role=actor.role,
                    action="NODE_UPSERTED",
                    entity_type="InfrastructureNode",
                    entity_id=saved.id,
                    station_id=node.station_id,
                    details={"node_type": saved.node_type.value, "graph_version": new_ver},
                    created_at=now,
                )
            )
            return saved

        return self.repos.run_in_transaction(_tx)

    def upsert_edge(self, edge: PathwayEdge, actor: User) -> PathwayEdge:
        self.get_station(edge.station_id)
        if self.repos.stations.get_node(edge.source_node_id) is None:
            raise ValidationError(f"Source node '{edge.source_node_id}' does not exist.")
        if self.repos.stations.get_node(edge.target_node_id) is None:
            raise ValidationError(f"Target node '{edge.target_node_id}' does not exist.")
        now = self.repos.now_utc()

        def _tx() -> PathwayEdge:
            saved = self.repos.stations.upsert_edge(edge)
            new_ver = self.repos.stations.increment_graph_version(edge.station_id)
            self.repos.journeys.mark_sessions_for_revalidation(edge.station_id, new_ver)
            self.repos.audit.add_audit_log(
                AuditLog(
                    id=f"aud-{uuid.uuid4().hex[:12]}",
                    actor_id=actor.id,
                    actor_role=actor.role,
                    action="EDGE_UPSERTED",
                    entity_type="PathwayEdge",
                    entity_id=saved.id,
                    station_id=edge.station_id,
                    details={
                        "is_step_free": saved.is_step_free,
                        "clear_width_m": saved.clear_width_m,
                        "graph_version": new_ver,
                    },
                    created_at=now,
                )
            )
            return saved

        return self.repos.run_in_transaction(_tx)

    def record_survey(self, survey: SurveyRecord, actor: User) -> SurveyRecord:
        self.get_station(survey.station_id)
        now = self.repos.now_utc()

        def _tx() -> SurveyRecord:
            saved = self.repos.stations.add_survey(survey)
            self.repos.audit.add_audit_log(
                AuditLog(
                    id=f"aud-{uuid.uuid4().hex[:12]}",
                    actor_id=actor.id,
                    actor_role=actor.role,
                    action="SURVEY_RECORDED",
                    entity_type="SurveyRecord",
                    entity_id=saved.id,
                    station_id=survey.station_id,
                    details={"provenance": saved.provenance.value},
                    created_at=now,
                )
            )
            return saved

        return self.repos.run_in_transaction(_tx)

    def validate_station(self, station_id: str) -> GraphValidationReport:
        self.get_station(station_id)
        return validate_station_graph(
            station_id=station_id,
            floors=self.repos.stations.list_floors(station_id),
            nodes=self.repos.stations.list_nodes(station_id),
            edges=self.repos.stations.list_edges(station_id),
            assets=self.repos.assets.list_assets(station_id),
        )

    def export_station(self, station_id: str, fmt: str) -> dict[str, Any]:
        station = self.get_station(station_id)
        floors = self.repos.stations.list_floors(station_id)
        assets = self.repos.assets.list_assets(station_id)
        nodes = self.repos.stations.list_nodes(station_id)
        edges = self.repos.stations.list_edges(station_id)

        if fmt == "json":
            return {
                "format": "json",
                "content": export_station_json(
                    station=station, floors=floors, assets=assets, nodes=nodes, edges=edges
                ),
            }
        if fmt == "csv":
            return {"format": "csv", "content": export_edges_csv(edges)}
        if fmt == "gtfs_pathways":
            return {
                "format": "gtfs_pathways",
                **export_gtfs_pathways(nodes=nodes, edges=edges),
            }
        raise ValidationError("Unsupported export format. Use json, csv, or gtfs_pathways.")

    def import_station_data(
        self, station_id: str, fmt: str, payload: str, actor: User
    ) -> GraphValidationReport:
        now = self.repos.now_utc()
        if fmt == "json":
            bundle: StationGraphBundleSchema = parse_station_json_import(payload)

            def _tx_json() -> GraphValidationReport:
                self.repos.stations.upsert_station(bundle.station)
                for floor in bundle.floors:
                    self.repos.stations.upsert_floor(floor)
                for asset in bundle.assets:
                    self.repos.assets.upsert_asset(refresh_asset_dimensions(asset, now))
                for node in bundle.nodes:
                    self.repos.stations.upsert_node(node)
                for edge in bundle.edges:
                    self.repos.stations.upsert_edge(edge)
                self.repos.stations.increment_graph_version(bundle.station.id)
                self.repos.audit.add_audit_log(
                    AuditLog(
                        id=f"aud-{uuid.uuid4().hex[:12]}",
                        actor_id=actor.id,
                        actor_role=actor.role,
                        action="STATION_JSON_IMPORTED",
                        entity_type="Station",
                        entity_id=bundle.station.id,
                        station_id=bundle.station.id,
                        details={"nodes": len(bundle.nodes), "edges": len(bundle.edges)},
                        created_at=now,
                    )
                )
                return self.validate_station(bundle.station.id)

            return self.repos.run_in_transaction(_tx_json)

        if fmt in ("csv", "gtfs_pathways"):
            self.get_station(station_id)
            edges = (
                parse_gtfs_pathways_import(payload, station_id)
                if fmt == "gtfs_pathways"
                else parse_edges_csv_import(payload, station_id)
            )

            def _tx_csv() -> GraphValidationReport:
                for edge in edges:
                    if self.repos.stations.get_node(edge.source_node_id) is None:
                        raise ValidationError(
                            f"Unknown source_node_id '{edge.source_node_id}' in {fmt}."
                        )
                    if self.repos.stations.get_node(edge.target_node_id) is None:
                        raise ValidationError(
                            f"Unknown target_node_id '{edge.target_node_id}' in {fmt}."
                        )
                    self.repos.stations.upsert_edge(edge)
                self.repos.stations.increment_graph_version(station_id)
                return self.validate_station(station_id)

            return self.repos.run_in_transaction(_tx_csv)

        raise ValidationError("Unsupported import format. Use json, csv, or gtfs_pathways.")

    def seed_bundle(self, bundle: dict[str, Any]) -> Station:
        """Idempotently seed a full station bundle (used by demo seed/reset)."""
        station: Station = bundle["station"]
        floors: list[StationFloor] = bundle["floors"]
        assets: list[FacilityAsset] = bundle["assets"]
        nodes: list[InfrastructureNode] = bundle["nodes"]
        edges: list[PathwayEdge] = bundle["edges"]

        def _tx() -> Station:
            self.repos.stations.delete_station(station.id)
            saved = self.repos.stations.upsert_station(station)
            for floor in floors:
                self.repos.stations.upsert_floor(floor)
            for asset in assets:
                self.repos.assets.upsert_asset(asset)
            for node in nodes:
                self.repos.stations.upsert_node(node)
            for edge in edges:
                self.repos.stations.upsert_edge(edge)
            return saved

        return self.repos.run_in_transaction(_tx)

    def count_unverified_and_stale(self, station_id: str) -> dict[str, int]:
        assets = self.repos.assets.list_assets(station_id)
        now = self.repos.now_utc()
        refreshed = [refresh_asset_dimensions(a, now) for a in assets]
        return {
            "unverified": sum(
                1 for a in refreshed if a.verification_status != VerificationStatus.VERIFIED
            ),
            "stale": sum(1 for a in refreshed if a.freshness_status.value != "FRESH"),
        }

