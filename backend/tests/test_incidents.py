"""Acceptance tests 19-26: Incident Pipeline, Corroboration, Conflicts, and Governance."""

from __future__ import annotations

from app.domain.enums import (
    IncidentIssueType,
    IncidentStatus,
    MobilityProfileType,
    OperationalStatus,
    UserRole,
    VerificationStatus,
)
from app.domain.models import User
from app.incidents.service import IncidentService
from app.journeys.service import JourneyService
from app.routing.profiles import get_profile_config


def test_19_and_26_single_citizen_report_does_not_confirm_outage_or_reroute(
    sqlite_repos, test_settings
):
    inc_svc = IncidentService(sqlite_repos, test_settings)
    j_svc = JourneyService(sqlite_repos)

    session_res = j_svc.plan_journey(
        station_id="synthetic-demo-station",
        origin_node_id="node-ent-east",
        destination_node_id="node-platform-1",
        profile=get_profile_config(MobilityProfileType.WHEELCHAIR),
    )
    initial_version = session_res["graph_version"]

    report = inc_svc.submit_report(
        station_id="synthetic-demo-station",
        asset_id="asset-lift-a",
        issue_type=IncidentIssueType.LIFT_NOT_FUNCTIONING,
        description="Lift A appears stuck on concourse level.",
        reporter_id="citizen-1",
    )
    assert report.status == IncidentStatus.SUBMITTED

    lift = sqlite_repos.assets.get_asset("asset-lift-a")
    assert lift is not None
    # Confirmed verification remains VERIFIED and operational is NOT CONFIRMED_UNAVAILABLE
    assert lift.verification_status == VerificationStatus.VERIFIED
    assert lift.operational_status == OperationalStatus.REPORTED_DOWN
    assert lift.operational_status != OperationalStatus.CONFIRMED_UNAVAILABLE

    station = sqlite_repos.stations.get_station("synthetic-demo-station")
    assert station is not None
    assert station.graph_version == initial_version

    # Active session is NOT marked for revalidation from unverified report
    status = j_svc.get_session_status(session_res["session_id"])
    assert status["needs_revalidation"] is False


def test_20_and_21_duplicate_detection_and_same_reporter_cannot_corroborate(
    sqlite_repos, test_settings
):
    inc_svc = IncidentService(sqlite_repos, test_settings)

    r1 = inc_svc.submit_report(
        station_id="synthetic-demo-station",
        asset_id="asset-lift-a",
        issue_type=IncidentIssueType.LIFT_NOT_FUNCTIONING,
        description="Lift A doors not opening",
        reporter_id="citizen-1",
    )
    # Same user submits again -> duplicate flagged, does NOT corroborate
    r2 = inc_svc.submit_report(
        station_id="synthetic-demo-station",
        asset_id="asset-lift-a",
        issue_type=IncidentIssueType.LIFT_NOT_FUNCTIONING,
        description="Lift A doors still not opening",
        reporter_id="citizen-1",
    )
    assert r2.status == IncidentStatus.DUPLICATE_FLAGGED
    assert r2.duplicate_of_id == r1.id
    r1_after_same = inc_svc.get_incident(r1.id)
    assert r1_after_same.corroboration_count == 1
    assert r1_after_same.status == IncidentStatus.SUBMITTED

    # Different independent reporter submits -> corroborates primary!
    r3 = inc_svc.submit_report(
        station_id="synthetic-demo-station",
        asset_id="asset-lift-a",
        issue_type=IncidentIssueType.LIFT_NOT_FUNCTIONING,
        description="Confirmed Lift A unresponsive at L0",
        reporter_id="citizen-2",
    )
    assert r3.status == IncidentStatus.DUPLICATE_FLAGGED
    r1_after_indep = inc_svc.get_incident(r1.id)
    assert r1_after_indep.corroboration_count == 2
    assert r1_after_indep.status == IncidentStatus.CORROBORATED


def test_22_conflicting_reports_are_flagged_and_preserved(sqlite_repos, test_settings):
    inc_svc = IncidentService(sqlite_repos, test_settings)
    r_down = inc_svc.submit_report(
        station_id="synthetic-demo-station",
        asset_id="asset-lift-a",
        issue_type=IncidentIssueType.LIFT_NOT_FUNCTIONING,
        description="Lift A is out of order",
        reporter_id="citizen-1",
    )
    r_up = inc_svc.submit_report(
        station_id="synthetic-demo-station",
        asset_id="asset-lift-a",
        issue_type=IncidentIssueType.LIFT_OPERATIONAL,
        description="Lift A is working fine right now",
        reporter_id="citizen-2",
    )
    assert r_up.conflict_with_report_id == r_down.id
    assert inc_svc.get_incident(r_down.id).conflict_with_report_id == r_up.id


def test_23_24_25_approval_updates_asset_rejection_does_not_and_resolve_keeps_history(
    sqlite_repos, test_settings
):
    inc_svc = IncidentService(sqlite_repos, test_settings)
    admin = User(id="admin-1", email="a@local", display_name="Admin", role=UserRole.ADMIN)

    r_reject = inc_svc.submit_report(
        station_id="synthetic-demo-station",
        asset_id="asset-ramp-b",
        issue_type=IncidentIssueType.RAMP_BLOCKED,
        description="False alarm on ramp B",
        reporter_id="citizen-9",
    )
    rej = inc_svc.review_incident(
        incident_id=r_reject.id, decision="reject", actor=admin, notes="Verified clear"
    )
    assert rej["incident"].status == IncidentStatus.REJECTED
    assert rej["asset"].operational_status == OperationalStatus.OPERATIONAL
    assert rej["new_graph_version"] is None

    r_approve = inc_svc.submit_report(
        station_id="synthetic-demo-station",
        asset_id="asset-lift-a",
        issue_type=IncidentIssueType.LIFT_NOT_FUNCTIONING,
        description="Lift A confirmed stopped for maintenance",
        reporter_id="citizen-10",
    )
    app_res = inc_svc.review_incident(
        incident_id=r_approve.id,
        decision="approve",
        actor=admin,
        notes="Technician confirmed outage",
    )
    assert app_res["incident"].status == IncidentStatus.APPROVED
    assert app_res["asset"].operational_status == OperationalStatus.CONFIRMED_UNAVAILABLE
    assert app_res["new_graph_version"] == 2

    audits = sqlite_repos.audit.list_audit_logs("synthetic-demo-station")
    assert any(a.action == "INCIDENT_APPROVED" and a.entity_id == r_approve.id for a in audits)

    # Resolve does not erase history
    res_out = inc_svc.resolve_or_expire_incident(
        incident_id=r_approve.id, actor=admin, notes="Lift restored"
    )
    assert res_out["incident"].status == IncidentStatus.RESOLVED
    assert res_out["asset"].operational_status == OperationalStatus.OPERATIONAL
    assert len(sqlite_repos.assets.list_transitions("asset-lift-a")) >= 3


def test_incident_expiry_never_blindly_restores_unknown_or_unverified_asset_to_operational(
    sqlite_repos, test_settings
):
    from datetime import UTC, datetime, timedelta

    inc_svc = IncidentService(sqlite_repos, test_settings)
    admin = User(id="admin-1", email="a@local", display_name="Admin", role=UserRole.ADMIN)

    # asset-north-unverified starts as UNVERIFIED + UNKNOWN
    rep = inc_svc.submit_report(
        station_id="synthetic-demo-station",
        asset_id="asset-north-unverified",
        issue_type=IncidentIssueType.PATHWAY_OBSTRUCTION,
        description="Barricades placed in north passage",
        reporter_id="citizen-21",
    )
    inc_svc.review_incident(
        incident_id=rep.id,
        decision="approve",
        actor=admin,
        notes="Confirmed blocked",
        expires_in_hours=1,
    )
    assert (
        sqlite_repos.assets.get_asset("asset-north-unverified").operational_status
        == OperationalStatus.CONFIRMED_UNAVAILABLE
    )

    # Force expires_at into the past and run automatic expiry
    saved = inc_svc.get_incident(rep.id)
    sqlite_repos.incidents.upsert_incident(
        saved.model_copy(update={"expires_at": datetime.now(UTC) - timedelta(minutes=5)})
    )
    expired_results = inc_svc.expire_overdue_incidents(
        station_id="synthetic-demo-station", actor=admin
    )
    assert len(expired_results) == 1
    assert expired_results[0]["incident"].status == IncidentStatus.EXPIRED
    # Must revert to UNKNOWN, NEVER silently claim OPERATIONAL!
    assert expired_results[0]["asset"].operational_status == OperationalStatus.UNKNOWN


def test_expiry_does_not_overwrite_newer_approved_outage(sqlite_repos, test_settings):
    inc_svc = IncidentService(sqlite_repos, test_settings)
    admin = User(id="admin-1", email="a@local", display_name="Admin", role=UserRole.ADMIN)

    r1 = inc_svc.submit_report(
        station_id="synthetic-demo-station",
        asset_id="asset-lift-a",
        issue_type=IncidentIssueType.LIFT_NOT_FUNCTIONING,
        description="First outage report on Lift A",
        reporter_id="citizen-31",
    )
    r2 = inc_svc.submit_report(
        station_id="synthetic-demo-station",
        asset_id="asset-lift-a",
        issue_type=IncidentIssueType.RAMP_BLOCKED,
        description="Door sensor failure keeps Lift A unavailable",
        reporter_id="citizen-32",
    )
    inc_svc.review_incident(incident_id=r1.id, decision="approve", actor=admin)
    inc_svc.review_incident(incident_id=r2.id, decision="approve", actor=admin)

    res = inc_svc.resolve_or_expire_incident(
        incident_id=r1.id, actor=admin, expired=True, notes="First window ended"
    )
    assert res["asset"].operational_status == OperationalStatus.CONFIRMED_UNAVAILABLE

