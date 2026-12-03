"""Verification, freshness, and citizen/admin incident endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request

from app.config import Settings, get_settings
from app.dependencies import get_optional_user, get_repos, require_roles
from app.domain.enums import UserRole
from app.domain.models import FacilityAsset, IncidentReport, User
from app.events.bus import event_bus
from app.incidents.service import IncidentService
from app.repositories.interfaces import RepositoryBundle
from app.schemas.api import (
    AssetHistoryResponse,
    IncidentActionResponse,
    PublicIncidentResponse,
    ResolveIncidentRequest,
    ReviewIncidentRequest,
    SubmitIncidentRequest,
    UpdateTTLRequest,
    VerifyAssetRequest,
    VerifyAssetResponse,
)
from app.services.rate_limit import rate_limiter
from app.verification.service import VerificationService

router = APIRouter(tags=["verification-and-incidents"])


@router.get("/stations/{station_id}/assets", response_model=list[FacilityAsset])
def list_station_assets(
    station_id: str, repos: RepositoryBundle = Depends(get_repos)
) -> list[FacilityAsset]:
    return VerificationService(repos).list_station_assets(station_id)


@router.get("/assets/{asset_id}", response_model=FacilityAsset)
def get_asset(
    asset_id: str, repos: RepositoryBundle = Depends(get_repos)
) -> FacilityAsset:
    return VerificationService(repos).get_asset(asset_id)


@router.get("/assets/{asset_id}/history", response_model=AssetHistoryResponse)
def get_asset_history(
    asset_id: str, repos: RepositoryBundle = Depends(get_repos)
) -> dict:
    return VerificationService(repos).get_asset_history(asset_id)


@router.post("/assets/{asset_id}/verify", response_model=VerifyAssetResponse)
def verify_asset(
    asset_id: str,
    body: VerifyAssetRequest,
    actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.VERIFIER)),
    repos: RepositoryBundle = Depends(get_repos),
) -> dict:
    asset, new_version = VerificationService(repos).verify_asset(
        asset_id=asset_id,
        actor=actor,
        verification_status=body.verification_status,
        operational_status=body.operational_status,
        source_type=body.source_type,
        source_reference=body.source_reference,
        evidence_file_id=body.evidence_file_id,
        notes=body.notes,
        observed_at=body.observed_at,
    )
    event_bus.publish(
        asset.station_id,
        event_type="graph_updated",
        graph_version=new_version,
        reason=f"Verification update on {asset.name}",
        is_simulated=asset.is_simulated_status,
    )
    return {"asset": asset, "new_graph_version": new_version}


@router.put("/assets/{asset_id}/ttl", response_model=FacilityAsset)
def update_asset_ttl(
    asset_id: str,
    body: UpdateTTLRequest,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    repos: RepositoryBundle = Depends(get_repos),
) -> FacilityAsset:
    return VerificationService(repos).update_ttl(
        asset_id=asset_id, ttl_hours=body.ttl_hours, actor=actor
    )


@router.post("/stations/{station_id}/recalculate-freshness", response_model=list[FacilityAsset])
def recalculate_freshness(
    station_id: str,
    actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.VERIFIER)),
    repos: RepositoryBundle = Depends(get_repos),
) -> list[FacilityAsset]:
    return VerificationService(repos).recalculate_station_freshness(
        station_id, actor_id=actor.id
    )


@router.get("/stations/{station_id}/verification-stats")
def get_verification_stats(
    station_id: str, repos: RepositoryBundle = Depends(get_repos)
) -> dict:
    return VerificationService(repos).summarize_station_verification(station_id)


@router.post("/incidents", response_model=IncidentReport)
def submit_incident(
    body: SubmitIncidentRequest,
    request: Request,
    user: User | None = Depends(get_optional_user),
    repos: RepositoryBundle = Depends(get_repos),
    settings: Settings = Depends(get_settings),
) -> IncidentReport:
    client_key = f"incident:{request.client.host if request.client else 'unknown'}"
    rate_limiter.check(client_key, settings.rate_limit_incident_per_minute)

    reporter_id = (
        user.id
        if user is not None
        else (body.reporter_id or f"anon-{uuid.uuid4().hex[:8]}")
    )
    reporter_role = user.role if user is not None else UserRole.PUBLIC
    return IncidentService(repos, settings).submit_report(
        station_id=body.station_id,
        asset_id=body.asset_id,
        issue_type=body.issue_type,
        description=body.description,
        reporter_id=reporter_id,
        reporter_role=reporter_role,
        observed_at=body.observed_at,
        evidence_file_id=body.evidence_file_id,
        is_simulated=body.is_simulated,
    )


@router.get("/incidents/public", response_model=list[PublicIncidentResponse])
def list_public_incidents(
    station_id: str,
    repos: RepositoryBundle = Depends(get_repos),
    settings: Settings = Depends(get_settings),
) -> list[PublicIncidentResponse]:
    items = IncidentService(repos, settings).list_public_incidents(station_id)
    return [
        PublicIncidentResponse(
            id=i.id,
            station_id=i.station_id,
            asset_id=i.asset_id,
            issue_type=i.issue_type,
            description=i.description,
            is_simulated=i.is_simulated,
            observed_at=i.observed_at,
            created_at=i.created_at,
            status=i.status,
            corroboration_count=i.corroboration_count,
            conflict_with_report_id=i.conflict_with_report_id,
        )
        for i in items
    ]


@router.post("/incidents/expire-overdue", response_model=list[IncidentActionResponse])
def expire_overdue_incidents(
    station_id: str | None = None,
    actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.VERIFIER)),
    repos: RepositoryBundle = Depends(get_repos),
    settings: Settings = Depends(get_settings),
) -> list[dict]:
    return IncidentService(repos, settings).expire_overdue_incidents(
        station_id=station_id, actor=actor
    )


@router.get("/incidents/queue", response_model=list[IncidentReport])
def list_admin_incident_queue(
    station_id: str | None = None,
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.VERIFIER)),
    repos: RepositoryBundle = Depends(get_repos),
    settings: Settings = Depends(get_settings),
) -> list[IncidentReport]:
    return IncidentService(repos, settings).list_admin_queue(station_id)


@router.get("/incidents/{incident_id}", response_model=IncidentReport)
def get_incident(
    incident_id: str,
    repos: RepositoryBundle = Depends(get_repos),
    settings: Settings = Depends(get_settings),
) -> IncidentReport:
    return IncidentService(repos, settings).get_incident(incident_id)


@router.post("/incidents/{incident_id}/review", response_model=IncidentActionResponse)
def review_incident(
    incident_id: str,
    body: ReviewIncidentRequest,
    actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.VERIFIER)),
    repos: RepositoryBundle = Depends(get_repos),
    settings: Settings = Depends(get_settings),
) -> dict:
    return IncidentService(repos, settings).review_incident(
        incident_id=incident_id,
        decision=body.decision,
        actor=actor,
        notes=body.notes,
        expires_in_hours=body.expires_in_hours,
    )


@router.post("/incidents/{incident_id}/resolve", response_model=IncidentActionResponse)
def resolve_incident(
    incident_id: str,
    body: ResolveIncidentRequest,
    actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.VERIFIER)),
    repos: RepositoryBundle = Depends(get_repos),
    settings: Settings = Depends(get_settings),
) -> dict:
    return IncidentService(repos, settings).resolve_or_expire_incident(
        incident_id=incident_id,
        actor=actor,
        expired=body.expired,
        notes=body.notes,
    )

