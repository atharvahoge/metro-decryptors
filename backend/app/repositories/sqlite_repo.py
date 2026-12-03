"""SQLAlchemy / SQLite repository adapter implementing RepositoryBundle."""

from __future__ import annotations

from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.orm_models import (
    AuditLogORM,
    EvidenceFileORM,
    FacilityAssetORM,
    IncidentCorroborationORM,
    IncidentReportORM,
    InfrastructureNodeORM,
    JourneyCardORM,
    PathwayEdgeORM,
    RouteSessionORM,
    StationFloorORM,
    StationORM,
    StatusTransitionORM,
    SurveyRecordORM,
    VerificationRecordORM,
)
from app.domain.enums import (
    CombinedAssetStatus,
    DataProvenance,
    FacilityType,
    FreshnessStatus,
    IncidentIssueType,
    IncidentStatus,
    NodeType,
    OperationalStatus,
    SurfaceCondition,
    UserRole,
    VerificationStatus,
)
from app.domain.exceptions import NotFoundError
from app.domain.models import (
    AuditLog,
    EvidenceFile,
    FacilityAsset,
    IncidentCorroboration,
    IncidentReport,
    InfrastructureNode,
    JourneyCard,
    MobilityProfileConfig,
    PathwayEdge,
    RouteSession,
    Station,
    StationFloor,
    StatusTransition,
    SurveyRecord,
    VerificationRecord,
)
from app.repositories.storage import LocalEvidenceStorage


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _req_utc(dt: datetime | None) -> datetime:
    resolved = _as_utc(dt)
    if resolved is None:
        return datetime.now(UTC)
    return resolved


class SQLiteStationRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def _to_station(self, row: StationORM) -> Station:
        return Station(
            id=row.id,
            code=row.code,
            name=row.name,
            city=row.city,
            provenance=DataProvenance(row.provenance),
            is_synthetic_demo=row.is_synthetic_demo,
            disclaimer_text=row.disclaimer_text,
            graph_version=row.graph_version,
            assistance_guidance=row.assistance_guidance,
            created_at=_req_utc(row.created_at),
            updated_at=_req_utc(row.updated_at),
        )

    def _to_floor(self, row: StationFloorORM) -> StationFloor:
        return StationFloor(
            id=row.id,
            station_id=row.station_id,
            level_order=row.level_order,
            name=row.name,
            elevation_m=row.elevation_m,
            description=row.description,
        )

    def _to_node(self, row: InfrastructureNodeORM) -> InfrastructureNode:
        return InfrastructureNode(
            id=row.id,
            station_id=row.station_id,
            floor_id=row.floor_id,
            node_type=NodeType(row.node_type),
            display_name=row.display_name,
            indoor_x=row.indoor_x,
            indoor_y=row.indoor_y,
            description=row.description,
            landmark_instructions=row.landmark_instructions,
            accessibility_attributes=dict(row.accessibility_attributes or {}),
            facility_asset_id=row.facility_asset_id,
            provenance=DataProvenance(row.provenance),
            verified=row.verified,
            surveyed_at=_as_utc(row.surveyed_at),
            created_at=_req_utc(row.created_at),
            updated_at=_req_utc(row.updated_at),
        )

    def _to_edge(self, row: PathwayEdgeORM) -> PathwayEdge:
        return PathwayEdge(
            id=row.id,
            station_id=row.station_id,
            source_node_id=row.source_node_id,
            target_node_id=row.target_node_id,
            bidirectional=row.bidirectional,
            distance_m=row.distance_m,
            clear_width_m=row.clear_width_m,
            slope_percent=row.slope_percent,
            is_step_free=row.is_step_free,
            surface_type=row.surface_type,
            surface_condition=SurfaceCondition(row.surface_condition),
            stairs_count=row.stairs_count,
            step_count=row.step_count,
            has_handrail=row.has_handrail,
            has_tactile_guidance=row.has_tactile_guidance,
            has_audible_guidance=row.has_audible_guidance,
            is_well_lit=row.is_well_lit,
            door_clear_width_m=row.door_clear_width_m,
            obstacle_notes=row.obstacle_notes,
            has_resting_seating=row.has_resting_seating,
            facility_asset_id=row.facility_asset_id,
            provenance=DataProvenance(row.provenance),
            verification_status=VerificationStatus(row.verification_status),
            source_reference=row.source_reference,
            evidence_file_id=row.evidence_file_id,
            surveyed_at=_as_utc(row.surveyed_at),
            created_at=_req_utc(row.created_at),
            updated_at=_req_utc(row.updated_at),
        )

    def list_stations(self) -> list[Station]:
        rows = self.db.scalars(select(StationORM).order_by(StationORM.name)).all()
        return [self._to_station(r) for r in rows]

    def get_station(self, station_id: str) -> Station | None:
        row = self.db.get(StationORM, station_id)
        return self._to_station(row) if row else None

    def upsert_station(self, station: Station) -> Station:
        row = self.db.get(StationORM, station.id)
        now = datetime.now(UTC)
        if row is None:
            row = StationORM(
                id=station.id,
                code=station.code,
                name=station.name,
                city=station.city,
                provenance=station.provenance.value,
                is_synthetic_demo=station.is_synthetic_demo,
                disclaimer_text=station.disclaimer_text,
                graph_version=station.graph_version,
                assistance_guidance=station.assistance_guidance,
                created_at=station.created_at,
                updated_at=now,
            )
            self.db.add(row)
        else:
            row.code = station.code
            row.name = station.name
            row.city = station.city
            row.provenance = station.provenance.value
            row.is_synthetic_demo = station.is_synthetic_demo
            row.disclaimer_text = station.disclaimer_text
            row.graph_version = station.graph_version
            row.assistance_guidance = station.assistance_guidance
            row.updated_at = now
        self.db.flush()
        return self._to_station(row)

    def delete_station(self, station_id: str) -> None:
        row = self.db.get(StationORM, station_id)
        if row is not None:
            self.db.delete(row)
            self.db.flush()

    def increment_graph_version(self, station_id: str) -> int:
        row = self.db.get(StationORM, station_id)
        if row is None:
            raise NotFoundError(f"Station '{station_id}' not found.")
        row.graph_version += 1
        row.updated_at = datetime.now(UTC)
        self.db.flush()
        return row.graph_version

    def list_floors(self, station_id: str) -> list[StationFloor]:
        rows = self.db.scalars(
            select(StationFloorORM)
            .where(StationFloorORM.station_id == station_id)
            .order_by(StationFloorORM.level_order)
        ).all()
        return [self._to_floor(r) for r in rows]

    def upsert_floor(self, floor: StationFloor) -> StationFloor:
        row = self.db.get(StationFloorORM, floor.id)
        if row is None:
            row = StationFloorORM(
                id=floor.id,
                station_id=floor.station_id,
                level_order=floor.level_order,
                name=floor.name,
                elevation_m=floor.elevation_m,
                description=floor.description,
            )
            self.db.add(row)
        else:
            row.level_order = floor.level_order
            row.name = floor.name
            row.elevation_m = floor.elevation_m
            row.description = floor.description
        self.db.flush()
        return self._to_floor(row)

    def list_nodes(self, station_id: str) -> list[InfrastructureNode]:
        rows = self.db.scalars(
            select(InfrastructureNodeORM)
            .where(InfrastructureNodeORM.station_id == station_id)
            .order_by(InfrastructureNodeORM.display_name)
        ).all()
        return [self._to_node(r) for r in rows]

    def get_node(self, node_id: str) -> InfrastructureNode | None:
        row = self.db.get(InfrastructureNodeORM, node_id)
        return self._to_node(row) if row else None

    def upsert_node(self, node: InfrastructureNode) -> InfrastructureNode:
        row = self.db.get(InfrastructureNodeORM, node.id)
        now = datetime.now(UTC)
        if row is None:
            row = InfrastructureNodeORM(
                id=node.id,
                station_id=node.station_id,
                floor_id=node.floor_id,
                node_type=node.node_type.value,
                display_name=node.display_name,
                indoor_x=node.indoor_x,
                indoor_y=node.indoor_y,
                description=node.description,
                landmark_instructions=node.landmark_instructions,
                accessibility_attributes=node.accessibility_attributes,
                facility_asset_id=node.facility_asset_id,
                provenance=node.provenance.value,
                verified=node.verified,
                surveyed_at=node.surveyed_at,
                created_at=node.created_at,
                updated_at=now,
            )
            self.db.add(row)
        else:
            row.floor_id = node.floor_id
            row.node_type = node.node_type.value
            row.display_name = node.display_name
            row.indoor_x = node.indoor_x
            row.indoor_y = node.indoor_y
            row.description = node.description
            row.landmark_instructions = node.landmark_instructions
            row.accessibility_attributes = node.accessibility_attributes
            row.facility_asset_id = node.facility_asset_id
            row.provenance = node.provenance.value
            row.verified = node.verified
            row.surveyed_at = node.surveyed_at
            row.updated_at = now
        self.db.flush()
        return self._to_node(row)

    def list_edges(self, station_id: str) -> list[PathwayEdge]:
        rows = self.db.scalars(
            select(PathwayEdgeORM)
            .where(PathwayEdgeORM.station_id == station_id)
            .order_by(PathwayEdgeORM.id)
        ).all()
        return [self._to_edge(r) for r in rows]

    def get_edge(self, edge_id: str) -> PathwayEdge | None:
        row = self.db.get(PathwayEdgeORM, edge_id)
        return self._to_edge(row) if row else None

    def upsert_edge(self, edge: PathwayEdge) -> PathwayEdge:
        row = self.db.get(PathwayEdgeORM, edge.id)
        now = datetime.now(UTC)
        if row is None:
            row = PathwayEdgeORM(
                id=edge.id,
                station_id=edge.station_id,
                source_node_id=edge.source_node_id,
                target_node_id=edge.target_node_id,
                bidirectional=edge.bidirectional,
                distance_m=edge.distance_m,
                clear_width_m=edge.clear_width_m,
                slope_percent=edge.slope_percent,
                is_step_free=edge.is_step_free,
                surface_type=edge.surface_type,
                surface_condition=edge.surface_condition.value,
                stairs_count=edge.stairs_count,
                step_count=edge.step_count,
                has_handrail=edge.has_handrail,
                has_tactile_guidance=edge.has_tactile_guidance,
                has_audible_guidance=edge.has_audible_guidance,
                is_well_lit=edge.is_well_lit,
                door_clear_width_m=edge.door_clear_width_m,
                obstacle_notes=edge.obstacle_notes,
                has_resting_seating=edge.has_resting_seating,
                facility_asset_id=edge.facility_asset_id,
                provenance=edge.provenance.value,
                verification_status=edge.verification_status.value,
                source_reference=edge.source_reference,
                evidence_file_id=edge.evidence_file_id,
                surveyed_at=edge.surveyed_at,
                created_at=edge.created_at,
                updated_at=now,
            )
            self.db.add(row)
        else:
            row.source_node_id = edge.source_node_id
            row.target_node_id = edge.target_node_id
            row.bidirectional = edge.bidirectional
            row.distance_m = edge.distance_m
            row.clear_width_m = edge.clear_width_m
            row.slope_percent = edge.slope_percent
            row.is_step_free = edge.is_step_free
            row.surface_type = edge.surface_type
            row.surface_condition = edge.surface_condition.value
            row.stairs_count = edge.stairs_count
            row.step_count = edge.step_count
            row.has_handrail = edge.has_handrail
            row.has_tactile_guidance = edge.has_tactile_guidance
            row.has_audible_guidance = edge.has_audible_guidance
            row.is_well_lit = edge.is_well_lit
            row.door_clear_width_m = edge.door_clear_width_m
            row.obstacle_notes = edge.obstacle_notes
            row.has_resting_seating = edge.has_resting_seating
            row.facility_asset_id = edge.facility_asset_id
            row.provenance = edge.provenance.value
            row.verification_status = edge.verification_status.value
            row.source_reference = edge.source_reference
            row.evidence_file_id = edge.evidence_file_id
            row.surveyed_at = edge.surveyed_at
            row.updated_at = now
        self.db.flush()
        return self._to_edge(row)

    def list_surveys(self, station_id: str) -> list[SurveyRecord]:
        rows = self.db.scalars(
            select(SurveyRecordORM)
            .where(SurveyRecordORM.station_id == station_id)
            .order_by(SurveyRecordORM.surveyed_at.desc())
        ).all()
        return [
            SurveyRecord(
                id=r.id,
                station_id=r.station_id,
                surveyor_id=r.surveyor_id,
                surveyor_name=r.surveyor_name,
                provenance=DataProvenance(r.provenance),
                checklist=dict(r.checklist or {}),
                notes=r.notes,
                evidence_file_id=r.evidence_file_id,
                surveyed_at=_req_utc(r.surveyed_at),
            )
            for r in rows
        ]

    def add_survey(self, survey: SurveyRecord) -> SurveyRecord:
        row = SurveyRecordORM(
            id=survey.id,
            station_id=survey.station_id,
            surveyor_id=survey.surveyor_id,
            surveyor_name=survey.surveyor_name,
            provenance=survey.provenance.value,
            checklist=survey.checklist,
            notes=survey.notes,
            evidence_file_id=survey.evidence_file_id,
            surveyed_at=survey.surveyed_at,
        )
        self.db.add(row)
        self.db.flush()
        return survey


class SQLiteAssetRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def _to_asset(self, row: FacilityAssetORM) -> FacilityAsset:
        return FacilityAsset(
            id=row.id,
            station_id=row.station_id,
            floor_id=row.floor_id,
            name=row.name,
            facility_type=FacilityType(row.facility_type),
            attributes=dict(row.attributes or {}),
            source_type=DataProvenance(row.source_type),
            source_reference=row.source_reference,
            verification_status=VerificationStatus(row.verification_status),
            verified_by=row.verified_by,
            verified_at=_as_utc(row.verified_at),
            last_observed_at=_as_utc(row.last_observed_at),
            ttl_hours=row.ttl_hours,
            freshness_status=FreshnessStatus(row.freshness_status),
            operational_status=OperationalStatus(row.operational_status),
            combined_status=CombinedAssetStatus(row.combined_status),
            evidence_file_id=row.evidence_file_id,
            is_simulated_status=row.is_simulated_status,
            created_at=_req_utc(row.created_at),
            updated_at=_req_utc(row.updated_at),
        )

    def list_assets(self, station_id: str) -> list[FacilityAsset]:
        rows = self.db.scalars(
            select(FacilityAssetORM)
            .where(FacilityAssetORM.station_id == station_id)
            .order_by(FacilityAssetORM.name)
        ).all()
        return [self._to_asset(r) for r in rows]

    def get_asset(self, asset_id: str) -> FacilityAsset | None:
        row = self.db.get(FacilityAssetORM, asset_id)
        return self._to_asset(row) if row else None

    def upsert_asset(self, asset: FacilityAsset) -> FacilityAsset:
        row = self.db.get(FacilityAssetORM, asset.id)
        now = datetime.now(UTC)
        if row is None:
            row = FacilityAssetORM(
                id=asset.id,
                station_id=asset.station_id,
                floor_id=asset.floor_id,
                name=asset.name,
                facility_type=asset.facility_type.value,
                attributes=asset.attributes,
                source_type=asset.source_type.value,
                source_reference=asset.source_reference,
                verification_status=asset.verification_status.value,
                verified_by=asset.verified_by,
                verified_at=asset.verified_at,
                last_observed_at=asset.last_observed_at,
                ttl_hours=asset.ttl_hours,
                freshness_status=asset.freshness_status.value,
                operational_status=asset.operational_status.value,
                combined_status=asset.combined_status.value,
                evidence_file_id=asset.evidence_file_id,
                is_simulated_status=asset.is_simulated_status,
                created_at=asset.created_at,
                updated_at=now,
            )
            self.db.add(row)
        else:
            row.floor_id = asset.floor_id
            row.name = asset.name
            row.facility_type = asset.facility_type.value
            row.attributes = asset.attributes
            row.source_type = asset.source_type.value
            row.source_reference = asset.source_reference
            row.verification_status = asset.verification_status.value
            row.verified_by = asset.verified_by
            row.verified_at = asset.verified_at
            row.last_observed_at = asset.last_observed_at
            row.ttl_hours = asset.ttl_hours
            row.freshness_status = asset.freshness_status.value
            row.operational_status = asset.operational_status.value
            row.combined_status = asset.combined_status.value
            row.evidence_file_id = asset.evidence_file_id
            row.is_simulated_status = asset.is_simulated_status
            row.updated_at = now
        self.db.flush()
        return self._to_asset(row)

    def _to_transition(self, r: StatusTransitionORM) -> StatusTransition:
        return StatusTransition(
            id=r.id,
            asset_id=r.asset_id,
            station_id=r.station_id,
            from_verification=VerificationStatus(r.from_verification),
            to_verification=VerificationStatus(r.to_verification),
            from_operational=OperationalStatus(r.from_operational),
            to_operational=OperationalStatus(r.to_operational),
            from_freshness=FreshnessStatus(r.from_freshness),
            to_freshness=FreshnessStatus(r.to_freshness),
            reason=r.reason,
            actor_id=r.actor_id,
            incident_id=r.incident_id,
            is_simulated=r.is_simulated,
            created_at=_req_utc(r.created_at),
        )

    def list_transitions(self, asset_id: str) -> list[StatusTransition]:
        rows = self.db.scalars(
            select(StatusTransitionORM)
            .where(StatusTransitionORM.asset_id == asset_id)
            .order_by(StatusTransitionORM.created_at.desc())
        ).all()
        return [self._to_transition(r) for r in rows]

    def list_station_transitions(self, station_id: str) -> list[StatusTransition]:
        rows = self.db.scalars(
            select(StatusTransitionORM)
            .where(StatusTransitionORM.station_id == station_id)
            .order_by(StatusTransitionORM.created_at.desc())
        ).all()
        return [self._to_transition(r) for r in rows]

    def add_transition(self, transition: StatusTransition) -> StatusTransition:
        row = StatusTransitionORM(
            id=transition.id,
            asset_id=transition.asset_id,
            station_id=transition.station_id,
            from_verification=transition.from_verification.value,
            to_verification=transition.to_verification.value,
            from_operational=transition.from_operational.value,
            to_operational=transition.to_operational.value,
            from_freshness=transition.from_freshness.value,
            to_freshness=transition.to_freshness.value,
            reason=transition.reason,
            actor_id=transition.actor_id,
            incident_id=transition.incident_id,
            is_simulated=transition.is_simulated,
            created_at=transition.created_at,
        )
        self.db.add(row)
        self.db.flush()
        return transition

    def list_verifications(self, asset_id: str) -> list[VerificationRecord]:
        rows = self.db.scalars(
            select(VerificationRecordORM)
            .where(VerificationRecordORM.asset_id == asset_id)
            .order_by(VerificationRecordORM.verified_at.desc())
        ).all()
        return [
            VerificationRecord(
                id=r.id,
                asset_id=r.asset_id,
                station_id=r.station_id,
                verification_status=VerificationStatus(r.verification_status),
                operational_status=OperationalStatus(r.operational_status),
                verified_by=r.verified_by,
                source_type=DataProvenance(r.source_type),
                source_reference=r.source_reference,
                evidence_file_id=r.evidence_file_id,
                notes=r.notes,
                verified_at=_req_utc(r.verified_at),
            )
            for r in rows
        ]

    def add_verification(self, record: VerificationRecord) -> VerificationRecord:
        row = VerificationRecordORM(
            id=record.id,
            asset_id=record.asset_id,
            station_id=record.station_id,
            verification_status=record.verification_status.value,
            operational_status=record.operational_status.value,
            verified_by=record.verified_by,
            source_type=record.source_type.value,
            source_reference=record.source_reference,
            evidence_file_id=record.evidence_file_id,
            notes=record.notes,
            verified_at=record.verified_at,
        )
        self.db.add(row)
        self.db.flush()
        return record


class SQLiteIncidentRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def _to_incident(self, r: IncidentReportORM) -> IncidentReport:
        return IncidentReport(
            id=r.id,
            station_id=r.station_id,
            asset_id=r.asset_id,
            issue_type=IncidentIssueType(r.issue_type),
            description=r.description,
            reporter_id=r.reporter_id,
            reporter_role=UserRole(r.reporter_role),
            is_simulated=r.is_simulated,
            observed_at=_req_utc(r.observed_at),
            created_at=_req_utc(r.created_at),
            updated_at=_req_utc(r.updated_at),
            status=IncidentStatus(r.status),
            duplicate_of_id=r.duplicate_of_id,
            corroboration_count=r.corroboration_count,
            independent_reporter_ids=list(r.independent_reporter_ids or []),
            conflict_with_report_id=r.conflict_with_report_id,
            evidence_file_id=r.evidence_file_id,
            reviewed_by=r.reviewed_by,
            reviewed_at=_as_utc(r.reviewed_at),
            review_notes=r.review_notes,
            resolved_by=r.resolved_by,
            resolved_at=_as_utc(r.resolved_at),
            expires_at=_as_utc(r.expires_at),
        )

    def list_incidents(
        self,
        station_id: str | None = None,
        asset_id: str | None = None,
        status: str | None = None,
    ) -> list[IncidentReport]:
        stmt = select(IncidentReportORM).order_by(IncidentReportORM.created_at.desc())
        if station_id is not None:
            stmt = stmt.where(IncidentReportORM.station_id == station_id)
        if asset_id is not None:
            stmt = stmt.where(IncidentReportORM.asset_id == asset_id)
        if status is not None:
            stmt = stmt.where(IncidentReportORM.status == status)
        rows = self.db.scalars(stmt).all()
        return [self._to_incident(r) for r in rows]

    def get_incident(self, incident_id: str) -> IncidentReport | None:
        row = self.db.get(IncidentReportORM, incident_id)
        return self._to_incident(row) if row else None

    def upsert_incident(self, incident: IncidentReport) -> IncidentReport:
        row = self.db.get(IncidentReportORM, incident.id)
        now = datetime.now(UTC)
        if row is None:
            row = IncidentReportORM(
                id=incident.id,
                station_id=incident.station_id,
                asset_id=incident.asset_id,
                issue_type=incident.issue_type.value,
                description=incident.description,
                reporter_id=incident.reporter_id,
                reporter_role=incident.reporter_role.value,
                is_simulated=incident.is_simulated,
                observed_at=incident.observed_at,
                created_at=incident.created_at,
                updated_at=now,
                status=incident.status.value,
                duplicate_of_id=incident.duplicate_of_id,
                corroboration_count=incident.corroboration_count,
                independent_reporter_ids=incident.independent_reporter_ids,
                conflict_with_report_id=incident.conflict_with_report_id,
                evidence_file_id=incident.evidence_file_id,
                reviewed_by=incident.reviewed_by,
                reviewed_at=incident.reviewed_at,
                review_notes=incident.review_notes,
                resolved_by=incident.resolved_by,
                resolved_at=incident.resolved_at,
                expires_at=incident.expires_at,
            )
            self.db.add(row)
        else:
            row.status = incident.status.value
            row.duplicate_of_id = incident.duplicate_of_id
            row.corroboration_count = incident.corroboration_count
            row.independent_reporter_ids = incident.independent_reporter_ids
            row.conflict_with_report_id = incident.conflict_with_report_id
            row.evidence_file_id = incident.evidence_file_id
            row.reviewed_by = incident.reviewed_by
            row.reviewed_at = incident.reviewed_at
            row.review_notes = incident.review_notes
            row.resolved_by = incident.resolved_by
            row.resolved_at = incident.resolved_at
            row.expires_at = incident.expires_at
            row.updated_at = now
        self.db.flush()
        return self._to_incident(row)

    def list_corroborations(self, incident_id: str) -> list[IncidentCorroboration]:
        rows = self.db.scalars(
            select(IncidentCorroborationORM)
            .where(IncidentCorroborationORM.incident_id == incident_id)
            .order_by(IncidentCorroborationORM.created_at.asc())
        ).all()
        return [
            IncidentCorroboration(
                id=r.id,
                incident_id=r.incident_id,
                reporter_id=r.reporter_id,
                evidence_file_id=r.evidence_file_id,
                notes=r.notes,
                created_at=_req_utc(r.created_at),
            )
            for r in rows
        ]

    def add_corroboration(
        self, corroboration: IncidentCorroboration
    ) -> IncidentCorroboration:
        row = IncidentCorroborationORM(
            id=corroboration.id,
            incident_id=corroboration.incident_id,
            reporter_id=corroboration.reporter_id,
            evidence_file_id=corroboration.evidence_file_id,
            notes=corroboration.notes,
            created_at=corroboration.created_at,
        )
        self.db.add(row)
        self.db.flush()
        return corroboration


class SQLiteJourneyRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def _to_session(self, r: RouteSessionORM) -> RouteSession:
        return RouteSession(
            id=r.id,
            station_id=r.station_id,
            origin_node_id=r.origin_node_id,
            destination_node_id=r.destination_node_id,
            profile=MobilityProfileConfig.model_validate(r.profile_json),
            graph_version=r.graph_version,
            needs_revalidation=r.needs_revalidation,
            route_payload=dict(r.route_payload or {}),
            calculated_at=_req_utc(r.calculated_at),
            updated_at=_req_utc(r.updated_at),
        )

    def save_route_session(self, session: RouteSession) -> RouteSession:
        row = self.db.get(RouteSessionORM, session.id)
        now = datetime.now(UTC)
        if row is None:
            row = RouteSessionORM(
                id=session.id,
                station_id=session.station_id,
                origin_node_id=session.origin_node_id,
                destination_node_id=session.destination_node_id,
                profile_json=session.profile.model_dump(mode="json"),
                graph_version=session.graph_version,
                needs_revalidation=session.needs_revalidation,
                route_payload=session.route_payload,
                calculated_at=session.calculated_at,
                updated_at=now,
            )
            self.db.add(row)
        else:
            row.profile_json = session.profile.model_dump(mode="json")
            row.graph_version = session.graph_version
            row.needs_revalidation = session.needs_revalidation
            row.route_payload = session.route_payload
            row.calculated_at = session.calculated_at
            row.updated_at = now
        self.db.flush()
        return self._to_session(row)

    def get_route_session(self, session_id: str) -> RouteSession | None:
        row = self.db.get(RouteSessionORM, session_id)
        return self._to_session(row) if row else None

    def list_route_sessions(self, station_id: str) -> list[RouteSession]:
        rows = self.db.scalars(
            select(RouteSessionORM)
            .where(RouteSessionORM.station_id == station_id)
            .order_by(RouteSessionORM.updated_at.desc())
        ).all()
        return [self._to_session(r) for r in rows]

    def mark_sessions_for_revalidation(
        self, station_id: str, new_graph_version: int
    ) -> list[str]:
        rows = self.db.scalars(
            select(RouteSessionORM).where(
                RouteSessionORM.station_id == station_id,
                RouteSessionORM.graph_version < new_graph_version,
            )
        ).all()
        affected: list[str] = []
        now = datetime.now(UTC)
        for row in rows:
            row.needs_revalidation = True
            row.updated_at = now
            affected.append(row.id)
        self.db.flush()
        return affected

    def _to_card(self, r: JourneyCardORM) -> JourneyCard:
        return JourneyCard(
            token=r.token,
            route_session_id=r.route_session_id,
            station_id=r.station_id,
            label=r.label,
            revoked=r.revoked,
            expires_at=_as_utc(r.expires_at),
            created_at=_req_utc(r.created_at),
        )

    def save_journey_card(self, card: JourneyCard) -> JourneyCard:
        row = self.db.get(JourneyCardORM, card.token)
        if row is None:
            row = JourneyCardORM(
                token=card.token,
                route_session_id=card.route_session_id,
                station_id=card.station_id,
                label=card.label,
                revoked=card.revoked,
                expires_at=card.expires_at,
                created_at=card.created_at,
            )
            self.db.add(row)
        else:
            row.revoked = card.revoked
            row.expires_at = card.expires_at
            row.label = card.label
        self.db.flush()
        return self._to_card(row)

    def get_journey_card(self, token: str) -> JourneyCard | None:
        row = self.db.get(JourneyCardORM, token)
        return self._to_card(row) if row else None

    def list_journey_cards(self, station_id: str | None = None) -> list[JourneyCard]:
        stmt = select(JourneyCardORM).order_by(JourneyCardORM.created_at.desc())
        if station_id is not None:
            stmt = stmt.where(JourneyCardORM.station_id == station_id)
        rows = self.db.scalars(stmt).all()
        return [self._to_card(r) for r in rows]


class SQLiteAuditRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def add_audit_log(self, log: AuditLog) -> AuditLog:
        row = AuditLogORM(
            id=log.id,
            actor_id=log.actor_id,
            actor_role=log.actor_role.value,
            action=log.action,
            entity_type=log.entity_type,
            entity_id=log.entity_id,
            station_id=log.station_id,
            details=log.details,
            created_at=log.created_at,
        )
        self.db.add(row)
        self.db.flush()
        return log

    def list_audit_logs(
        self, station_id: str | None = None, limit: int = 100
    ) -> list[AuditLog]:
        stmt = select(AuditLogORM).order_by(AuditLogORM.created_at.desc()).limit(limit)
        if station_id is not None:
            stmt = stmt.where(AuditLogORM.station_id == station_id)
        rows = self.db.scalars(stmt).all()
        return [
            AuditLog(
                id=r.id,
                actor_id=r.actor_id,
                actor_role=UserRole(r.actor_role),
                action=r.action,
                entity_type=r.entity_type,
                entity_id=r.entity_id,
                station_id=r.station_id,
                details=dict(r.details or {}),
                created_at=_req_utc(r.created_at),
            )
            for r in rows
        ]


class SQLiteEvidenceRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def save_evidence_meta(self, meta: EvidenceFile) -> EvidenceFile:
        row = EvidenceFileORM(
            id=meta.id,
            station_id=meta.station_id,
            original_filename=meta.original_filename,
            stored_filename=meta.stored_filename,
            content_type=meta.content_type,
            size_bytes=meta.size_bytes,
            uploaded_by=meta.uploaded_by,
            created_at=meta.created_at,
        )
        self.db.add(row)
        self.db.flush()
        return meta

    def get_evidence_meta(self, file_id: str) -> EvidenceFile | None:
        row = self.db.get(EvidenceFileORM, file_id)
        if not row:
            return None
        return EvidenceFile(
            id=row.id,
            station_id=row.station_id,
            original_filename=row.original_filename,
            stored_filename=row.stored_filename,
            content_type=row.content_type,
            size_bytes=row.size_bytes,
            uploaded_by=row.uploaded_by,
            created_at=_req_utc(row.created_at),
        )


class SQLiteRepositoryBundle:
    """SQLite/SQLAlchemy implementation of RepositoryBundle."""

    def __init__(self, db: Session, upload_dir: Path) -> None:
        self.db = db
        self.stations = SQLiteStationRepository(db)
        self.assets = SQLiteAssetRepository(db)
        self.incidents = SQLiteIncidentRepository(db)
        self.journeys = SQLiteJourneyRepository(db)
        self.audit = SQLiteAuditRepository(db)
        self.evidence = SQLiteEvidenceRepository(db)
        self.storage = LocalEvidenceStorage(upload_dir)

    def run_in_transaction(self, fn: Callable[[], Any]) -> Any:
        try:
            result = fn()
            self.db.commit()
            return result
        except Exception:
            self.db.rollback()
            raise

    def now_utc(self) -> datetime:
        return datetime.now(UTC)

