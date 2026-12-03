"""Initial ACCESS360 schema.

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-03
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "stations",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column("code", sa.String(32), nullable=False, unique=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("city", sa.String(128), nullable=False),
        sa.Column("provenance", sa.String(64), nullable=False),
        sa.Column("is_synthetic_demo", sa.Boolean(), nullable=False),
        sa.Column("disclaimer_text", sa.Text(), nullable=True),
        sa.Column("graph_version", sa.Integer(), nullable=False),
        sa.Column("assistance_guidance", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "station_floors",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column(
            "station_id",
            sa.String(128),
            sa.ForeignKey("stations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("level_order", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(128), nullable=False),
        sa.Column("elevation_m", sa.Float(), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
    )
    op.create_index("ix_station_floors_station_id", "station_floors", ["station_id"])

    op.create_table(
        "facility_assets",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column(
            "station_id",
            sa.String(128),
            sa.ForeignKey("stations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("floor_id", sa.String(128), nullable=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("facility_type", sa.String(64), nullable=False),
        sa.Column("attributes", sa.JSON(), nullable=False),
        sa.Column("source_type", sa.String(64), nullable=False),
        sa.Column("source_reference", sa.String(255), nullable=True),
        sa.Column("verification_status", sa.String(32), nullable=False),
        sa.Column("verified_by", sa.String(128), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_observed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ttl_hours", sa.Integer(), nullable=False),
        sa.Column("freshness_status", sa.String(32), nullable=False),
        sa.Column("operational_status", sa.String(32), nullable=False),
        sa.Column("combined_status", sa.String(32), nullable=False),
        sa.Column("evidence_file_id", sa.String(128), nullable=True),
        sa.Column("is_simulated_status", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_facility_assets_station_id", "facility_assets", ["station_id"])

    op.create_table(
        "infrastructure_nodes",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column(
            "station_id",
            sa.String(128),
            sa.ForeignKey("stations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "floor_id",
            sa.String(128),
            sa.ForeignKey("station_floors.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("node_type", sa.String(64), nullable=False),
        sa.Column("display_name", sa.String(255), nullable=False),
        sa.Column("indoor_x", sa.Float(), nullable=True),
        sa.Column("indoor_y", sa.Float(), nullable=True),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("landmark_instructions", sa.Text(), nullable=True),
        sa.Column("accessibility_attributes", sa.JSON(), nullable=False),
        sa.Column(
            "facility_asset_id",
            sa.String(128),
            sa.ForeignKey("facility_assets.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("provenance", sa.String(64), nullable=False),
        sa.Column("verified", sa.Boolean(), nullable=False),
        sa.Column("surveyed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_infrastructure_nodes_station_id", "infrastructure_nodes", ["station_id"])

    op.create_table(
        "pathway_edges",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column(
            "station_id",
            sa.String(128),
            sa.ForeignKey("stations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "source_node_id",
            sa.String(128),
            sa.ForeignKey("infrastructure_nodes.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "target_node_id",
            sa.String(128),
            sa.ForeignKey("infrastructure_nodes.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("bidirectional", sa.Boolean(), nullable=False),
        sa.Column("distance_m", sa.Float(), nullable=True),
        sa.Column("clear_width_m", sa.Float(), nullable=True),
        sa.Column("slope_percent", sa.Float(), nullable=True),
        sa.Column("is_step_free", sa.Boolean(), nullable=True),
        sa.Column("surface_type", sa.String(64), nullable=True),
        sa.Column("surface_condition", sa.String(32), nullable=False),
        sa.Column("stairs_count", sa.Integer(), nullable=True),
        sa.Column("step_count", sa.Integer(), nullable=True),
        sa.Column("has_handrail", sa.Boolean(), nullable=True),
        sa.Column("has_tactile_guidance", sa.Boolean(), nullable=True),
        sa.Column("has_audible_guidance", sa.Boolean(), nullable=True),
        sa.Column("is_well_lit", sa.Boolean(), nullable=True),
        sa.Column("door_clear_width_m", sa.Float(), nullable=True),
        sa.Column("obstacle_notes", sa.Text(), nullable=True),
        sa.Column("has_resting_seating", sa.Boolean(), nullable=True),
        sa.Column(
            "facility_asset_id",
            sa.String(128),
            sa.ForeignKey("facility_assets.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("provenance", sa.String(64), nullable=False),
        sa.Column("verification_status", sa.String(32), nullable=False),
        sa.Column("source_reference", sa.String(255), nullable=True),
        sa.Column("evidence_file_id", sa.String(128), nullable=True),
        sa.Column("surveyed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_pathway_edges_station_id", "pathway_edges", ["station_id"])

    op.create_table(
        "survey_records",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column(
            "station_id",
            sa.String(128),
            sa.ForeignKey("stations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("surveyor_id", sa.String(128), nullable=False),
        sa.Column("surveyor_name", sa.String(255), nullable=False),
        sa.Column("provenance", sa.String(64), nullable=False),
        sa.Column("checklist", sa.JSON(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("evidence_file_id", sa.String(128), nullable=True),
        sa.Column("surveyed_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_survey_records_station_id", "survey_records", ["station_id"])

    op.create_table(
        "evidence_files",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column("station_id", sa.String(128), nullable=True),
        sa.Column("original_filename", sa.String(255), nullable=False),
        sa.Column("stored_filename", sa.String(255), nullable=False, unique=True),
        sa.Column("content_type", sa.String(128), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("uploaded_by", sa.String(128), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_evidence_files_station_id", "evidence_files", ["station_id"])

    op.create_table(
        "incident_reports",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column(
            "station_id",
            sa.String(128),
            sa.ForeignKey("stations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "asset_id",
            sa.String(128),
            sa.ForeignKey("facility_assets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("issue_type", sa.String(64), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("reporter_id", sa.String(128), nullable=False),
        sa.Column("reporter_role", sa.String(32), nullable=False),
        sa.Column("is_simulated", sa.Boolean(), nullable=False),
        sa.Column("observed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(32), nullable=False),
        sa.Column("duplicate_of_id", sa.String(128), nullable=True),
        sa.Column("corroboration_count", sa.Integer(), nullable=False),
        sa.Column("independent_reporter_ids", sa.JSON(), nullable=False),
        sa.Column("conflict_with_report_id", sa.String(128), nullable=True),
        sa.Column("evidence_file_id", sa.String(128), nullable=True),
        sa.Column("reviewed_by", sa.String(128), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("review_notes", sa.Text(), nullable=True),
        sa.Column("resolved_by", sa.String(128), nullable=True),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_incident_reports_station_id", "incident_reports", ["station_id"])
    op.create_index("ix_incident_reports_asset_id", "incident_reports", ["asset_id"])
    op.create_index("ix_incident_reports_status", "incident_reports", ["status"])

    op.create_table(
        "incident_corroborations",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column(
            "incident_id",
            sa.String(128),
            sa.ForeignKey("incident_reports.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("reporter_id", sa.String(128), nullable=False),
        sa.Column("evidence_file_id", sa.String(128), nullable=True),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_incident_corroborations_incident_id", "incident_corroborations", ["incident_id"]
    )

    op.create_table(
        "verification_records",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column(
            "asset_id",
            sa.String(128),
            sa.ForeignKey("facility_assets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("station_id", sa.String(128), nullable=False),
        sa.Column("verification_status", sa.String(32), nullable=False),
        sa.Column("operational_status", sa.String(32), nullable=False),
        sa.Column("verified_by", sa.String(128), nullable=False),
        sa.Column("source_type", sa.String(64), nullable=False),
        sa.Column("source_reference", sa.String(255), nullable=True),
        sa.Column("evidence_file_id", sa.String(128), nullable=True),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_verification_records_asset_id", "verification_records", ["asset_id"])
    op.create_index("ix_verification_records_station_id", "verification_records", ["station_id"])

    op.create_table(
        "status_transitions",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column(
            "asset_id",
            sa.String(128),
            sa.ForeignKey("facility_assets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("station_id", sa.String(128), nullable=False),
        sa.Column("from_verification", sa.String(32), nullable=False),
        sa.Column("to_verification", sa.String(32), nullable=False),
        sa.Column("from_operational", sa.String(32), nullable=False),
        sa.Column("to_operational", sa.String(32), nullable=False),
        sa.Column("from_freshness", sa.String(32), nullable=False),
        sa.Column("to_freshness", sa.String(32), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("actor_id", sa.String(128), nullable=False),
        sa.Column("incident_id", sa.String(128), nullable=True),
        sa.Column("is_simulated", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_status_transitions_asset_id", "status_transitions", ["asset_id"])
    op.create_index("ix_status_transitions_station_id", "status_transitions", ["station_id"])

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column("actor_id", sa.String(128), nullable=False),
        sa.Column("actor_role", sa.String(32), nullable=False),
        sa.Column("action", sa.String(128), nullable=False),
        sa.Column("entity_type", sa.String(64), nullable=False),
        sa.Column("entity_id", sa.String(128), nullable=False),
        sa.Column("station_id", sa.String(128), nullable=True),
        sa.Column("details", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_audit_logs_station_id", "audit_logs", ["station_id"])

    op.create_table(
        "route_sessions",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column(
            "station_id",
            sa.String(128),
            sa.ForeignKey("stations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("origin_node_id", sa.String(128), nullable=False),
        sa.Column("destination_node_id", sa.String(128), nullable=False),
        sa.Column("profile_json", sa.JSON(), nullable=False),
        sa.Column("graph_version", sa.Integer(), nullable=False),
        sa.Column("needs_revalidation", sa.Boolean(), nullable=False),
        sa.Column("route_payload", sa.JSON(), nullable=False),
        sa.Column("calculated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_route_sessions_station_id", "route_sessions", ["station_id"])

    op.create_table(
        "journey_cards",
        sa.Column("token", sa.String(128), primary_key=True),
        sa.Column(
            "route_session_id",
            sa.String(128),
            sa.ForeignKey("route_sessions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "station_id",
            sa.String(128),
            sa.ForeignKey("stations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("label", sa.String(255), nullable=False),
        sa.Column("revoked", sa.Boolean(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_journey_cards_station_id", "journey_cards", ["station_id"])


def downgrade() -> None:
    for table in [
        "journey_cards",
        "route_sessions",
        "audit_logs",
        "status_transitions",
        "verification_records",
        "incident_corroborations",
        "incident_reports",
        "evidence_files",
        "survey_records",
        "pathway_edges",
        "infrastructure_nodes",
        "facility_assets",
        "station_floors",
        "stations",
    ]:
        op.drop_table(table)

