"""Infrastructure verification and freshness lifecycle service."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from app.domain.enums import (
    CombinedAssetStatus,
    DataProvenance,
    FreshnessStatus,
    OperationalStatus,
    UserRole,
    VerificationStatus,
)
from app.domain.exceptions import NotFoundError, ValidationError
from app.domain.models import (
    AuditLog,
    FacilityAsset,
    StatusTransition,
    User,
    VerificationRecord,
)
from app.repositories.interfaces import RepositoryBundle


def compute_freshness(
    last_observed_at: datetime | None,
    ttl_hours: int,
    reference_time: datetime | None = None,
) -> FreshnessStatus:
    """Compute freshness strictly from last_observed_at and ttl_hours.

    Missing timestamps are never treated as fresh.
    """
    if last_observed_at is None or ttl_hours <= 0:
        return FreshnessStatus.EXPIRED_UNKNOWN
    now = reference_time or datetime.now(UTC)
    obs = (
        last_observed_at.replace(tzinfo=UTC)
        if last_observed_at.tzinfo is None
        else last_observed_at.astimezone(UTC)
    )
    age = now - obs
    if age <= timedelta(hours=ttl_hours):
        return FreshnessStatus.FRESH
    if age <= timedelta(hours=ttl_hours * 2):
        return FreshnessStatus.STALE
    return FreshnessStatus.EXPIRED_UNKNOWN


def derive_combined_status(
    verification_status: VerificationStatus,
    freshness_status: FreshnessStatus,
    operational_status: OperationalStatus,
) -> CombinedAssetStatus:
    """Derive user-facing status without erasing underlying dimensions."""
    if operational_status == OperationalStatus.CONFIRMED_UNAVAILABLE:
        return CombinedAssetStatus.CONFIRMED_UNAVAILABLE
    if operational_status == OperationalStatus.REPORTED_DOWN:
        return CombinedAssetStatus.REPORTED_DOWN
    if verification_status != VerificationStatus.VERIFIED:
        return CombinedAssetStatus.UNVERIFIED
    if freshness_status in (FreshnessStatus.STALE, FreshnessStatus.EXPIRED_UNKNOWN):
        return CombinedAssetStatus.STALE
    if operational_status == OperationalStatus.UNKNOWN:
        return CombinedAssetStatus.UNVERIFIED
    return CombinedAssetStatus.VERIFIED


def refresh_asset_dimensions(
    asset: FacilityAsset,
    reference_time: datetime | None = None,
) -> FacilityAsset:
    """Return a copy of the asset with recomputed freshness and combined status."""
    freshness = compute_freshness(asset.last_observed_at, asset.ttl_hours, reference_time)
    combined = derive_combined_status(
        asset.verification_status, freshness, asset.operational_status
    )
    return asset.model_copy(
        update={
            "freshness_status": freshness,
            "combined_status": combined,
        }
    )


class VerificationService:
    """Manages asset verification, freshness recalculation, and TTL configuration."""

    def __init__(self, repos: RepositoryBundle) -> None:
        self.repos = repos

    def list_station_assets(
        self, station_id: str, reference_time: datetime | None = None
    ) -> list[FacilityAsset]:
        assets = self.repos.assets.list_assets(station_id)
        return [refresh_asset_dimensions(a, reference_time) for a in assets]

    def get_asset(
        self, asset_id: str, reference_time: datetime | None = None
    ) -> FacilityAsset:
        asset = self.repos.assets.get_asset(asset_id)
        if asset is None:
            raise NotFoundError(f"Asset '{asset_id}' not found.")
        return refresh_asset_dimensions(asset, reference_time)

    def get_asset_history(self, asset_id: str) -> dict:
        asset = self.get_asset(asset_id)
        transitions = self.repos.assets.list_transitions(asset_id)
        verifications = self.repos.assets.list_verifications(asset_id)
        return {
            "asset": asset,
            "transitions": transitions,
            "verifications": verifications,
        }

    def verify_asset(
        self,
        *,
        asset_id: str,
        actor: User,
        verification_status: VerificationStatus,
        operational_status: OperationalStatus,
        source_type: DataProvenance,
        source_reference: str | None = None,
        evidence_file_id: str | None = None,
        notes: str = "",
        observed_at: datetime | None = None,
    ) -> tuple[FacilityAsset, int]:
        """Verify or update an asset's confirmed state inside a transaction."""
        now = self.repos.now_utc()
        effective_observed = observed_at or now

        def _tx() -> tuple[FacilityAsset, int]:
            existing = self.repos.assets.get_asset(asset_id)
            if existing is None:
                raise NotFoundError(f"Asset '{asset_id}' not found.")

            before = refresh_asset_dimensions(existing, now)
            freshness = compute_freshness(effective_observed, existing.ttl_hours, now)
            combined = derive_combined_status(
                verification_status, freshness, operational_status
            )

            updated = existing.model_copy(
                update={
                    "verification_status": verification_status,
                    "operational_status": operational_status,
                    "freshness_status": freshness,
                    "combined_status": combined,
                    "verified_by": actor.id,
                    "verified_at": now,
                    "last_observed_at": effective_observed,
                    "source_type": source_type,
                    "source_reference": source_reference or existing.source_reference,
                    "evidence_file_id": evidence_file_id or existing.evidence_file_id,
                    "is_simulated_status": source_type == DataProvenance.SYNTHETIC_DEMO,
                    "updated_at": now,
                }
            )
            saved = self.repos.assets.upsert_asset(updated)

            self.repos.assets.add_verification(
                VerificationRecord(
                    id=f"ver-{uuid.uuid4().hex[:12]}",
                    asset_id=saved.id,
                    station_id=saved.station_id,
                    verification_status=verification_status,
                    operational_status=operational_status,
                    verified_by=actor.id,
                    source_type=source_type,
                    source_reference=source_reference,
                    evidence_file_id=evidence_file_id,
                    notes=notes,
                    verified_at=now,
                )
            )

            self.repos.assets.add_transition(
                StatusTransition(
                    id=f"trn-{uuid.uuid4().hex[:12]}",
                    asset_id=saved.id,
                    station_id=saved.station_id,
                    from_verification=before.verification_status,
                    to_verification=saved.verification_status,
                    from_operational=before.operational_status,
                    to_operational=saved.operational_status,
                    from_freshness=before.freshness_status,
                    to_freshness=saved.freshness_status,
                    reason=notes or f"Manual verification update by {actor.id}",
                    actor_id=actor.id,
                    is_simulated=saved.is_simulated_status,
                    created_at=now,
                )
            )

            new_version = self.repos.stations.increment_graph_version(saved.station_id)
            self.repos.journeys.mark_sessions_for_revalidation(saved.station_id, new_version)

            self.repos.audit.add_audit_log(
                AuditLog(
                    id=f"aud-{uuid.uuid4().hex[:12]}",
                    actor_id=actor.id,
                    actor_role=actor.role,
                    action="ASSET_VERIFIED",
                    entity_type="FacilityAsset",
                    entity_id=saved.id,
                    station_id=saved.station_id,
                    details={
                        "verification_status": verification_status.value,
                        "operational_status": operational_status.value,
                        "new_graph_version": new_version,
                    },
                    created_at=now,
                )
            )
            return saved, new_version

        return self.repos.run_in_transaction(_tx)

    def update_ttl(
        self, *, asset_id: str, ttl_hours: int, actor: User
    ) -> FacilityAsset:
        if ttl_hours < 1 or ttl_hours > 8760:
            raise ValidationError("ttl_hours must be between 1 and 8760 hours.")
        now = self.repos.now_utc()

        def _tx() -> FacilityAsset:
            existing = self.repos.assets.get_asset(asset_id)
            if existing is None:
                raise NotFoundError(f"Asset '{asset_id}' not found.")
            before = refresh_asset_dimensions(existing, now)
            freshness = compute_freshness(existing.last_observed_at, ttl_hours, now)
            combined = derive_combined_status(
                existing.verification_status, freshness, existing.operational_status
            )
            updated = existing.model_copy(
                update={
                    "ttl_hours": ttl_hours,
                    "freshness_status": freshness,
                    "combined_status": combined,
                    "updated_at": now,
                }
            )
            saved = self.repos.assets.upsert_asset(updated)
            if before.freshness_status != saved.freshness_status:
                self.repos.assets.add_transition(
                    StatusTransition(
                        id=f"trn-{uuid.uuid4().hex[:12]}",
                        asset_id=saved.id,
                        station_id=saved.station_id,
                        from_verification=saved.verification_status,
                        to_verification=saved.verification_status,
                        from_operational=saved.operational_status,
                        to_operational=saved.operational_status,
                        from_freshness=before.freshness_status,
                        to_freshness=saved.freshness_status,
                        reason=f"TTL policy changed to {ttl_hours}h",
                        actor_id=actor.id,
                        is_simulated=saved.is_simulated_status,
                        created_at=now,
                    )
                )
            self.repos.audit.add_audit_log(
                AuditLog(
                    id=f"aud-{uuid.uuid4().hex[:12]}",
                    actor_id=actor.id,
                    actor_role=actor.role,
                    action="ASSET_TTL_UPDATED",
                    entity_type="FacilityAsset",
                    entity_id=saved.id,
                    station_id=saved.station_id,
                    details={"ttl_hours": ttl_hours},
                    created_at=now,
                )
            )
            return saved

        return self.repos.run_in_transaction(_tx)

    def recalculate_station_freshness(
        self, station_id: str, actor_id: str = "system-freshness", reference_time: datetime | None = None
    ) -> list[FacilityAsset]:
        """Recompute and persist freshness transitions for all assets in a station."""
        now = reference_time or self.repos.now_utc()

        def _tx() -> list[FacilityAsset]:
            assets = self.repos.assets.list_assets(station_id)
            updated_list: list[FacilityAsset] = []
            for asset in assets:
                recomputed = refresh_asset_dimensions(asset, now)
                if (
                    recomputed.freshness_status != asset.freshness_status
                    or recomputed.combined_status != asset.combined_status
                ):
                    saved = self.repos.assets.upsert_asset(recomputed)
                    self.repos.assets.add_transition(
                        StatusTransition(
                            id=f"trn-{uuid.uuid4().hex[:12]}",
                            asset_id=saved.id,
                            station_id=station_id,
                            from_verification=asset.verification_status,
                            to_verification=saved.verification_status,
                            from_operational=asset.operational_status,
                            to_operational=saved.operational_status,
                            from_freshness=asset.freshness_status,
                            to_freshness=saved.freshness_status,
                            reason="Scheduled/on-demand freshness recalculation",
                            actor_id=actor_id,
                            is_simulated=saved.is_simulated_status,
                            created_at=now,
                        )
                    )
                    updated_list.append(saved)
                else:
                    updated_list.append(recomputed)
            return updated_list

        return self.repos.run_in_transaction(_tx)

    def summarize_station_verification(self, station_id: str) -> dict:
        assets = self.list_station_assets(station_id)
        counts = {
            "total_assets": len(assets),
            "verified": 0,
            "stale": 0,
            "unverified": 0,
            "reported_down": 0,
            "confirmed_unavailable": 0,
            "fresh": 0,
            "expired_unknown": 0,
            "simulated_assets": 0,
        }
        for asset in assets:
            if asset.combined_status == CombinedAssetStatus.VERIFIED:
                counts["verified"] += 1
            elif asset.combined_status == CombinedAssetStatus.STALE:
                counts["stale"] += 1
            elif asset.combined_status == CombinedAssetStatus.UNVERIFIED:
                counts["unverified"] += 1
            elif asset.combined_status == CombinedAssetStatus.REPORTED_DOWN:
                counts["reported_down"] += 1
            elif asset.combined_status == CombinedAssetStatus.CONFIRMED_UNAVAILABLE:
                counts["confirmed_unavailable"] += 1

            if asset.freshness_status == FreshnessStatus.FRESH:
                counts["fresh"] += 1
            elif asset.freshness_status == FreshnessStatus.EXPIRED_UNKNOWN:
                counts["expired_unknown"] += 1
            if asset.is_simulated_status or asset.source_type == DataProvenance.SYNTHETIC_DEMO:
                counts["simulated_assets"] += 1
        return counts


def system_actor() -> User:
    return User(
        id="system",
        email="system@access360.local",
        display_name="ACCESS360 System",
        role=UserRole.ADMIN,
    )

