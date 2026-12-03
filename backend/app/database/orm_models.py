"""SQLAlchemy 2 ORM models mapping ACCESS360 domain entities."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


def utc_now() -> datetime:
    return datetime.now(UTC)


class StationORM(Base):
    __tablename__ = "stations"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    code: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    city: Mapped[str] = mapped_column(String(128), nullable=False)
    provenance: Mapped[str] = mapped_column(String(64), nullable=False)
    is_synthetic_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    disclaimer_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    graph_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    assistance_guidance: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class StationFloorORM(Base):
    __tablename__ = "station_floors"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    station_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("stations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    level_order: Mapped[int] = mapped_column(Integer, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    elevation_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)


class FacilityAssetORM(Base):
    __tablename__ = "facility_assets"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    station_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("stations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    floor_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    facility_type: Mapped[str] = mapped_column(String(64), nullable=False)
    attributes: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    source_type: Mapped[str] = mapped_column(String(64), nullable=False)
    source_reference: Mapped[str | None] = mapped_column(String(255), nullable=True)
    verification_status: Mapped[str] = mapped_column(String(32), nullable=False)
    verified_by: Mapped[str | None] = mapped_column(String(128), nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_observed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    ttl_hours: Mapped[int] = mapped_column(Integer, default=24, nullable=False)
    freshness_status: Mapped[str] = mapped_column(String(32), nullable=False)
    operational_status: Mapped[str] = mapped_column(String(32), nullable=False)
    combined_status: Mapped[str] = mapped_column(String(32), nullable=False)
    evidence_file_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    is_simulated_status: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class InfrastructureNodeORM(Base):
    __tablename__ = "infrastructure_nodes"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    station_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("stations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    floor_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("station_floors.id", ondelete="CASCADE"), nullable=False
    )
    node_type: Mapped[str] = mapped_column(String(64), nullable=False)
    display_name: Mapped[str] = mapped_column(String(255), nullable=False)
    indoor_x: Mapped[float | None] = mapped_column(Float, nullable=True)
    indoor_y: Mapped[float | None] = mapped_column(Float, nullable=True)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    landmark_instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    accessibility_attributes: Mapped[dict[str, Any]] = mapped_column(
        JSON, default=dict, nullable=False
    )
    facility_asset_id: Mapped[str | None] = mapped_column(
        String(128), ForeignKey("facility_assets.id", ondelete="SET NULL"), nullable=True
    )
    provenance: Mapped[str] = mapped_column(String(64), nullable=False)
    verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    surveyed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class PathwayEdgeORM(Base):
    __tablename__ = "pathway_edges"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    station_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("stations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    source_node_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("infrastructure_nodes.id", ondelete="CASCADE"), nullable=False
    )
    target_node_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("infrastructure_nodes.id", ondelete="CASCADE"), nullable=False
    )
    bidirectional: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    distance_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    clear_width_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    slope_percent: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_step_free: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    surface_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    surface_condition: Mapped[str] = mapped_column(String(32), default="UNKNOWN", nullable=False)
    stairs_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    step_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    has_handrail: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    has_tactile_guidance: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    has_audible_guidance: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    is_well_lit: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    door_clear_width_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    obstacle_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    has_resting_seating: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    facility_asset_id: Mapped[str | None] = mapped_column(
        String(128), ForeignKey("facility_assets.id", ondelete="SET NULL"), nullable=True
    )
    provenance: Mapped[str] = mapped_column(String(64), nullable=False)
    verification_status: Mapped[str] = mapped_column(String(32), nullable=False)
    source_reference: Mapped[str | None] = mapped_column(String(255), nullable=True)
    evidence_file_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    surveyed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class SurveyRecordORM(Base):
    __tablename__ = "survey_records"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    station_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("stations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    surveyor_id: Mapped[str] = mapped_column(String(128), nullable=False)
    surveyor_name: Mapped[str] = mapped_column(String(255), nullable=False)
    provenance: Mapped[str] = mapped_column(String(64), nullable=False)
    checklist: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    evidence_file_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    surveyed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class EvidenceFileORM(Base):
    __tablename__ = "evidence_files"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    station_id: Mapped[str | None] = mapped_column(String(128), index=True, nullable=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_filename: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    content_type: Mapped[str] = mapped_column(String(128), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    uploaded_by: Mapped[str] = mapped_column(String(128), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class IncidentReportORM(Base):
    __tablename__ = "incident_reports"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    station_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("stations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    asset_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("facility_assets.id", ondelete="CASCADE"), index=True, nullable=False
    )
    issue_type: Mapped[str] = mapped_column(String(64), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    reporter_id: Mapped[str] = mapped_column(String(128), nullable=False)
    reporter_role: Mapped[str] = mapped_column(String(32), nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )
    status: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    duplicate_of_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    corroboration_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    independent_reporter_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    conflict_with_report_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    evidence_file_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    reviewed_by: Mapped[str | None] = mapped_column(String(128), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    review_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    resolved_by: Mapped[str | None] = mapped_column(String(128), nullable=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class IncidentCorroborationORM(Base):
    __tablename__ = "incident_corroborations"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    incident_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("incident_reports.id", ondelete="CASCADE"), index=True, nullable=False
    )
    reporter_id: Mapped[str] = mapped_column(String(128), nullable=False)
    evidence_file_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class VerificationRecordORM(Base):
    __tablename__ = "verification_records"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    asset_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("facility_assets.id", ondelete="CASCADE"), index=True, nullable=False
    )
    station_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    verification_status: Mapped[str] = mapped_column(String(32), nullable=False)
    operational_status: Mapped[str] = mapped_column(String(32), nullable=False)
    verified_by: Mapped[str] = mapped_column(String(128), nullable=False)
    source_type: Mapped[str] = mapped_column(String(64), nullable=False)
    source_reference: Mapped[str | None] = mapped_column(String(255), nullable=True)
    evidence_file_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    verified_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class StatusTransitionORM(Base):
    __tablename__ = "status_transitions"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    asset_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("facility_assets.id", ondelete="CASCADE"), index=True, nullable=False
    )
    station_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    from_verification: Mapped[str] = mapped_column(String(32), nullable=False)
    to_verification: Mapped[str] = mapped_column(String(32), nullable=False)
    from_operational: Mapped[str] = mapped_column(String(32), nullable=False)
    to_operational: Mapped[str] = mapped_column(String(32), nullable=False)
    from_freshness: Mapped[str] = mapped_column(String(32), nullable=False)
    to_freshness: Mapped[str] = mapped_column(String(32), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    actor_id: Mapped[str] = mapped_column(String(128), nullable=False)
    incident_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class AuditLogORM(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    actor_id: Mapped[str] = mapped_column(String(128), nullable=False)
    actor_role: Mapped[str] = mapped_column(String(32), nullable=False)
    action: Mapped[str] = mapped_column(String(128), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(64), nullable=False)
    entity_id: Mapped[str] = mapped_column(String(128), nullable=False)
    station_id: Mapped[str | None] = mapped_column(String(128), index=True, nullable=True)
    details: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class RouteSessionORM(Base):
    __tablename__ = "route_sessions"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    station_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("stations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    origin_node_id: Mapped[str] = mapped_column(String(128), nullable=False)
    destination_node_id: Mapped[str] = mapped_column(String(128), nullable=False)
    profile_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    graph_version: Mapped[int] = mapped_column(Integer, nullable=False)
    needs_revalidation: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    route_payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    calculated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class JourneyCardORM(Base):
    __tablename__ = "journey_cards"

    token: Mapped[str] = mapped_column(String(128), primary_key=True)
    route_session_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("route_sessions.id", ondelete="CASCADE"), nullable=False
    )
    station_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("stations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    label: Mapped[str] = mapped_column(String(255), nullable=False)
    revoked: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )

