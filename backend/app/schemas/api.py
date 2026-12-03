"""Typed Pydantic v2 API request and response schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.domain.enums import (
    DataProvenance,
    IncidentIssueType,
    IncidentStatus,
    MobilityProfileType,
    OperationalStatus,
    SupportedLanguage,
    VerificationStatus,
)
from app.domain.models import (
    AuditLog,
    FacilityAsset,
    IncidentReport,
    InfrastructureNode,
    JourneyCard,
    MobilityProfileConfig,
    PathwayEdge,
    Station,
    StationFloor,
    StatusTransition,
    SurveyRecord,
    User,
    VerificationRecord,
)
from app.routing.engine import RouteResponse
from app.station.validator import GraphValidationReport


class HealthResponse(BaseModel):
    status: str
    app_env: str
    persistence_backend: str
    auth_mode: str
    ai_available: bool


class DemoLoginRequest(BaseModel):
    email: str
    password: str


class DemoLoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: User


class StationGraphResponse(BaseModel):
    station: Station
    floors: list[StationFloor]
    nodes: list[InfrastructureNode]
    edges: list[PathwayEdge]
    assets: list[FacilityAsset]
    coverage: dict[str, Any]
    validation: GraphValidationReport
    checklist_template: list[dict[str, str]]


class ImportStationRequest(BaseModel):
    format: str = Field(pattern="^(json|csv|gtfs_pathways)$")
    payload: str = Field(min_length=2)


class MobilityProfileOverrides(BaseModel):
    model_config = ConfigDict(extra="forbid")

    require_step_free: bool | None = None
    min_clear_width_m: float | None = Field(default=None, ge=0.4, le=5.0)
    max_slope_percent: float | None = Field(default=None, ge=0.0, le=50.0)
    min_door_width_m: float | None = Field(default=None, ge=0.4, le=5.0)
    allow_unknown_critical: bool | None = None
    allow_stale_assets: bool | None = None
    exclude_poor_surface: bool | None = None
    prefer_resting_points: bool | None = None
    prefer_tactile_guidance: bool | None = None
    prefer_handrails: bool | None = None
    prefer_well_lit: bool | None = None
    prefer_fewer_transfers: bool | None = None
    max_stairs_allowed: int | None = Field(default=None, ge=0, le=500)
    weight_distance: float | None = Field(default=None, ge=0.0, le=100.0)
    weight_slope: float | None = Field(default=None, ge=0.0, le=100.0)
    weight_surface: float | None = Field(default=None, ge=0.0, le=100.0)
    weight_transfer: float | None = Field(default=None, ge=0.0, le=100.0)
    weight_stairs: float | None = Field(default=None, ge=0.0, le=200.0)
    weight_uncertainty: float | None = Field(default=None, ge=0.0, le=100.0)
    resting_point_bonus: float | None = Field(default=None, ge=0.0, le=50.0)


class RouteRequest(BaseModel):
    station_id: str
    origin_node_id: str
    destination_node_id: str
    profile_type: MobilityProfileType = MobilityProfileType.WHEELCHAIR
    custom_overrides: MobilityProfileOverrides | None = None


class PublicIncidentResponse(BaseModel):
    id: str
    station_id: str
    asset_id: str
    issue_type: IncidentIssueType
    description: str
    is_simulated: bool
    observed_at: datetime
    created_at: datetime
    status: IncidentStatus
    corroboration_count: int
    conflict_with_report_id: str | None = None


class JourneySessionResponse(BaseModel):
    session_id: str
    graph_version: int
    needs_revalidation: bool
    revalidated: bool = False
    route: RouteResponse


class JourneyStatusResponse(BaseModel):
    session_id: str
    station_id: str
    session_graph_version: int
    current_graph_version: int
    needs_revalidation: bool
    calculated_at: datetime


class RecentJourneySummary(BaseModel):
    session_id: str
    station_id: str
    origin_node_id: str
    destination_node_id: str
    profile_type: MobilityProfileType
    outcome: str
    total_distance_m: float | None = None
    graph_version: int
    needs_revalidation: bool
    calculated_at: datetime


class VerifyAssetRequest(BaseModel):
    verification_status: VerificationStatus
    operational_status: OperationalStatus
    source_type: DataProvenance = DataProvenance.AUTHORITY_PROVIDED
    source_reference: str | None = None
    evidence_file_id: str | None = None
    notes: str = ""
    observed_at: datetime | None = None


class VerifyAssetResponse(BaseModel):
    asset: FacilityAsset
    new_graph_version: int


class UpdateTTLRequest(BaseModel):
    ttl_hours: int = Field(ge=1, le=8760)


class AssetHistoryResponse(BaseModel):
    asset: FacilityAsset
    transitions: list[StatusTransition]
    verifications: list[VerificationRecord]


class SubmitIncidentRequest(BaseModel):
    station_id: str
    asset_id: str
    issue_type: IncidentIssueType
    description: str = Field(min_length=5, max_length=2000)
    reporter_id: str | None = None
    observed_at: datetime | None = None
    evidence_file_id: str | None = None
    is_simulated: bool = False


class ReviewIncidentRequest(BaseModel):
    decision: str = Field(pattern="^(approve|reject)$")
    notes: str = ""
    expires_in_hours: int | None = Field(default=None, ge=1, le=720)


class ResolveIncidentRequest(BaseModel):
    expired: bool = False
    notes: str = ""


class IncidentActionResponse(BaseModel):
    incident: IncidentReport
    asset: FacilityAsset
    new_graph_version: int | None = None
    affected_session_ids: list[str] = Field(default_factory=list)


class ExtractPreferencesRequest(BaseModel):
    text: str = Field(min_length=3, max_length=1000)
    language: SupportedLanguage = SupportedLanguage.EN


class ParseVoiceReportRequest(BaseModel):
    transcript: str = Field(min_length=3, max_length=2000)
    language: SupportedLanguage = SupportedLanguage.EN


class AssistRequest(BaseModel):
    summary_context: str = Field(min_length=3, max_length=4000)
    language: SupportedLanguage = SupportedLanguage.EN


class CreateJourneyCardRequest(BaseModel):
    route_session_id: str
    label: str = "Accessible Metro Journey"
    expires_in_hours: int = Field(default=24, ge=1, le=168)


class ResolvedJourneyCardResponse(BaseModel):
    card: JourneyCard
    station_name: str
    is_synthetic_demo: bool
    disclaimer_text: str | None = None
    assistance_guidance: str | None = None
    latest_route: RouteResponse
    graph_version: int
    resolved_at: datetime


class ProfilePresetResponse(BaseModel):
    presets: dict[str, MobilityProfileConfig]


class AuditLogListResponse(BaseModel):
    logs: list[AuditLog]


class SurveyCreateRequest(SurveyRecord):
    pass

