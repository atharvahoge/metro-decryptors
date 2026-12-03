"""Pure domain models for ACCESS360."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel, Field

from app.domain.enums import (
    CombinedAssetStatus,
    DataProvenance,
    FacilityType,
    FreshnessStatus,
    IncidentIssueType,
    IncidentStatus,
    MobilityProfileType,
    NodeType,
    OperationalStatus,
    SurfaceCondition,
    UserRole,
    VerificationStatus,
)


def utc_now() -> datetime:
    return datetime.now(UTC)


class Station(BaseModel):
    id: str
    code: str
    name: str
    city: str
    provenance: DataProvenance = DataProvenance.SYNTHETIC_DEMO
    is_synthetic_demo: bool = False
    disclaimer_text: str | None = None
    graph_version: int = 1
    assistance_guidance: str = (
        "Contact on-duty station accessibility staff at the Assistance Desk near the main concourse."
    )
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)


class StationFloor(BaseModel):
    id: str
    station_id: str
    level_order: int
    name: str
    elevation_m: float | None = None
    description: str | None = None


class InfrastructureNode(BaseModel):
    id: str
    station_id: str
    floor_id: str
    node_type: NodeType
    display_name: str
    indoor_x: float | None = None
    indoor_y: float | None = None
    description: str = ""
    landmark_instructions: str | None = None
    accessibility_attributes: dict[str, Any] = Field(default_factory=dict)
    facility_asset_id: str | None = None
    provenance: DataProvenance = DataProvenance.MANUAL_UNVERIFIED
    verified: bool = False
    surveyed_at: datetime | None = None
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)


class PathwayEdge(BaseModel):
    id: str
    station_id: str
    source_node_id: str
    target_node_id: str
    bidirectional: bool = True
    distance_m: float | None = None
    clear_width_m: float | None = None
    slope_percent: float | None = None
    is_step_free: bool | None = None
    surface_type: str | None = None
    surface_condition: SurfaceCondition = SurfaceCondition.UNKNOWN
    stairs_count: int | None = None
    step_count: int | None = None
    has_handrail: bool | None = None
    has_tactile_guidance: bool | None = None
    has_audible_guidance: bool | None = None
    is_well_lit: bool | None = None
    door_clear_width_m: float | None = None
    obstacle_notes: str | None = None
    has_resting_seating: bool | None = None
    facility_asset_id: str | None = None
    provenance: DataProvenance = DataProvenance.MANUAL_UNVERIFIED
    verification_status: VerificationStatus = VerificationStatus.UNVERIFIED
    source_reference: str | None = None
    evidence_file_id: str | None = None
    surveyed_at: datetime | None = None
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)


class FacilityAsset(BaseModel):
    id: str
    station_id: str
    floor_id: str | None = None
    name: str
    facility_type: FacilityType
    attributes: dict[str, Any] = Field(default_factory=dict)
    source_type: DataProvenance = DataProvenance.MANUAL_UNVERIFIED
    source_reference: str | None = None
    verification_status: VerificationStatus = VerificationStatus.UNVERIFIED
    verified_by: str | None = None
    verified_at: datetime | None = None
    last_observed_at: datetime | None = None
    ttl_hours: int = 24
    freshness_status: FreshnessStatus = FreshnessStatus.EXPIRED_UNKNOWN
    operational_status: OperationalStatus = OperationalStatus.UNKNOWN
    combined_status: CombinedAssetStatus = CombinedAssetStatus.UNVERIFIED
    evidence_file_id: str | None = None
    is_simulated_status: bool = False
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)


class SurveyRecord(BaseModel):
    id: str
    station_id: str
    surveyor_id: str
    surveyor_name: str
    provenance: DataProvenance
    checklist: dict[str, Any] = Field(default_factory=dict)
    notes: str = ""
    evidence_file_id: str | None = None
    surveyed_at: datetime = Field(default_factory=utc_now)


class EvidenceFile(BaseModel):
    id: str
    station_id: str | None = None
    original_filename: str
    stored_filename: str
    content_type: str
    size_bytes: int
    uploaded_by: str
    created_at: datetime = Field(default_factory=utc_now)


class User(BaseModel):
    id: str
    email: str
    display_name: str
    role: UserRole = UserRole.PUBLIC
    is_demo_user: bool = False


class MobilityProfileConfig(BaseModel):
    profile_type: MobilityProfileType = MobilityProfileType.WHEELCHAIR
    require_step_free: bool = True
    min_clear_width_m: float = Field(default=0.90, ge=0.4, le=5.0)
    max_slope_percent: float = Field(default=8.5, ge=0.0, le=50.0)
    min_door_width_m: float | None = Field(default=0.85, ge=0.4, le=5.0)
    allow_unknown_critical: bool = False
    allow_stale_assets: bool = True
    exclude_poor_surface: bool = False
    prefer_resting_points: bool = False
    prefer_tactile_guidance: bool = False
    prefer_handrails: bool = False
    prefer_well_lit: bool = False
    prefer_fewer_transfers: bool = False
    max_stairs_allowed: int | None = Field(default=0, ge=0, le=500)
    weight_distance: float = Field(default=1.0, ge=0.0, le=100.0)
    weight_slope: float = Field(default=1.5, ge=0.0, le=100.0)
    weight_surface: float = Field(default=1.2, ge=0.0, le=100.0)
    weight_transfer: float = Field(default=8.0, ge=0.0, le=100.0)
    weight_stairs: float = Field(default=15.0, ge=0.0, le=200.0)
    weight_uncertainty: float = Field(default=6.0, ge=0.0, le=100.0)
    resting_point_bonus: float = Field(default=4.0, ge=0.0, le=50.0)


class IncidentReport(BaseModel):
    id: str
    station_id: str
    asset_id: str
    issue_type: IncidentIssueType
    description: str
    reporter_id: str
    reporter_role: UserRole = UserRole.PUBLIC
    is_simulated: bool = False
    observed_at: datetime
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)
    status: IncidentStatus = IncidentStatus.SUBMITTED
    duplicate_of_id: str | None = None
    corroboration_count: int = 1
    independent_reporter_ids: list[str] = Field(default_factory=list)
    conflict_with_report_id: str | None = None
    evidence_file_id: str | None = None
    reviewed_by: str | None = None
    reviewed_at: datetime | None = None
    review_notes: str | None = None
    resolved_by: str | None = None
    resolved_at: datetime | None = None
    expires_at: datetime | None = None


class IncidentCorroboration(BaseModel):
    id: str
    incident_id: str
    reporter_id: str
    evidence_file_id: str | None = None
    notes: str = ""
    created_at: datetime = Field(default_factory=utc_now)


class VerificationRecord(BaseModel):
    id: str
    asset_id: str
    station_id: str
    verification_status: VerificationStatus
    operational_status: OperationalStatus
    verified_by: str
    source_type: DataProvenance
    source_reference: str | None = None
    evidence_file_id: str | None = None
    notes: str = ""
    verified_at: datetime = Field(default_factory=utc_now)


class StatusTransition(BaseModel):
    id: str
    asset_id: str
    station_id: str
    from_verification: VerificationStatus
    to_verification: VerificationStatus
    from_operational: OperationalStatus
    to_operational: OperationalStatus
    from_freshness: FreshnessStatus
    to_freshness: FreshnessStatus
    reason: str
    actor_id: str
    incident_id: str | None = None
    is_simulated: bool = False
    created_at: datetime = Field(default_factory=utc_now)


class AuditLog(BaseModel):
    id: str
    actor_id: str
    actor_role: UserRole
    action: str
    entity_type: str
    entity_id: str
    station_id: str | None = None
    details: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime = Field(default_factory=utc_now)


class RouteSession(BaseModel):
    id: str
    station_id: str
    origin_node_id: str
    destination_node_id: str
    profile: MobilityProfileConfig
    graph_version: int
    needs_revalidation: bool = False
    route_payload: dict[str, Any] = Field(default_factory=dict)
    calculated_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)


class JourneyCard(BaseModel):
    token: str
    route_session_id: str
    station_id: str
    label: str = "Accessible Metro Journey"
    revoked: bool = False
    expires_at: datetime | None = None
    created_at: datetime = Field(default_factory=utc_now)

