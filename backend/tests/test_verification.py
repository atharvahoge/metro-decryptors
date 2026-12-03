"""Acceptance tests 14-18: Verification & Freshness lifecycle."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.domain.enums import (
    CombinedAssetStatus,
    DataProvenance,
    FreshnessStatus,
    OperationalStatus,
    UserRole,
    VerificationStatus,
)
from app.domain.models import User
from app.verification.service import (
    VerificationService,
    compute_freshness,
    derive_combined_status,
)


def test_14_and_15_asset_ttl_expiry_and_stale_transitions(sqlite_repos):
    svc = VerificationService(sqlite_repos)
    now = datetime.now(UTC)

    # Lift A has ttl_hours = 24; 30 hours later it becomes STALE, 60 hours later EXPIRED_UNKNOWN
    lift = svc.get_asset("asset-lift-a", reference_time=now)
    assert lift.freshness_status == FreshnessStatus.FRESH
    assert lift.combined_status == CombinedAssetStatus.VERIFIED

    stale_lift = svc.get_asset("asset-lift-a", reference_time=now + timedelta(hours=30))
    assert stale_lift.freshness_status == FreshnessStatus.STALE
    assert stale_lift.combined_status == CombinedAssetStatus.STALE
    # Ramp B has ttl_hours = 720, so at +30h it is still FRESH
    fresh_ramp = svc.get_asset("asset-ramp-b", reference_time=now + timedelta(hours=30))
    assert fresh_ramp.freshness_status == FreshnessStatus.FRESH

    expired_lift = svc.get_asset("asset-lift-a", reference_time=now + timedelta(hours=60))
    assert expired_lift.freshness_status == FreshnessStatus.EXPIRED_UNKNOWN


def test_16_verified_and_fresh_are_maintained_separately():
    # Verified + Stale -> combined STALE, but verification_status stays VERIFIED
    combined = derive_combined_status(
        VerificationStatus.VERIFIED,
        FreshnessStatus.STALE,
        OperationalStatus.OPERATIONAL,
    )
    assert combined == CombinedAssetStatus.STALE

    # Unverified + Fresh -> combined UNVERIFIED (recent observation doesn't equal verified!)
    combined2 = derive_combined_status(
        VerificationStatus.UNVERIFIED,
        FreshnessStatus.FRESH,
        OperationalStatus.OPERATIONAL,
    )
    assert combined2 == CombinedAssetStatus.UNVERIFIED


def test_17_missing_verification_timestamp_never_treated_as_fresh():
    assert compute_freshness(None, 24) == FreshnessStatus.EXPIRED_UNKNOWN


def test_18_status_history_preserved_across_verifications_and_ttl_changes(sqlite_repos):
    svc = VerificationService(sqlite_repos)
    admin = User(id="adm-1", email="a@local", display_name="Admin", role=UserRole.ADMIN)

    svc.verify_asset(
        asset_id="asset-north-unverified",
        actor=admin,
        verification_status=VerificationStatus.VERIFIED,
        operational_status=OperationalStatus.OPERATIONAL,
        source_type=DataProvenance.PHYSICALLY_SURVEYED,
        notes="Physical field check completed",
    )
    svc.update_ttl(asset_id="asset-north-unverified", ttl_hours=12, actor=admin)

    history = svc.get_asset_history("asset-north-unverified")
    assert len(history["verifications"]) >= 1
    assert len(history["transitions"]) >= 1
    assert history["asset"].ttl_hours == 12

