"""Journey routing, session revalidation, SSE events, and caregiver card endpoints."""

from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse

from app.config import Settings, get_settings
from app.dependencies import get_repos
from app.domain.models import JourneyCard, MobilityProfileConfig
from app.events.bus import event_bus
from app.journeys.service import JourneyService
from app.repositories.interfaces import RepositoryBundle
from app.routing.profiles import PRESET_PROFILES, get_profile_config
from app.schemas.api import (
    CreateJourneyCardRequest,
    JourneySessionResponse,
    JourneyStatusResponse,
    ProfilePresetResponse,
    RecentJourneySummary,
    ResolvedJourneyCardResponse,
    RouteRequest,
)
from app.services.rate_limit import rate_limiter

router = APIRouter(tags=["journeys"])


@router.get("/profiles", response_model=ProfilePresetResponse)
def list_profile_presets() -> ProfilePresetResponse:
    return ProfilePresetResponse(
        presets={k.value: v for k, v in PRESET_PROFILES.items()}
    )


@router.post("/journeys/route", response_model=JourneySessionResponse)
def plan_journey(
    req: RouteRequest,
    repos: RepositoryBundle = Depends(get_repos),
) -> dict:
    profile = get_profile_config(req.profile_type)
    if req.custom_overrides:
        patch = req.custom_overrides.model_dump(exclude_none=True)
        merged = {**profile.model_dump(), **patch}
        profile = MobilityProfileConfig.model_validate(merged)
    return JourneyService(repos).plan_journey(
        station_id=req.station_id,
        origin_node_id=req.origin_node_id,
        destination_node_id=req.destination_node_id,
        profile=profile,
    )


@router.get("/journeys/recent", response_model=list[RecentJourneySummary])
def list_recent_journeys(
    station_id: str = "synthetic-demo-station",
    limit: int = 10,
    repos: RepositoryBundle = Depends(get_repos),
) -> list[RecentJourneySummary]:
    sessions = repos.journeys.list_route_sessions(station_id)[: min(max(limit, 1), 50)]
    results: list[RecentJourneySummary] = []
    for s in sessions:
        primary = s.route_payload.get("primary_route") or {}
        results.append(
            RecentJourneySummary(
                session_id=s.id,
                station_id=s.station_id,
                origin_node_id=s.origin_node_id,
                destination_node_id=s.destination_node_id,
                profile_type=s.profile.profile_type,
                outcome=str(s.route_payload.get("outcome", "UNKNOWN")),
                total_distance_m=primary.get("total_distance_m"),
                graph_version=s.graph_version,
                needs_revalidation=s.needs_revalidation,
                calculated_at=s.calculated_at,
            )
        )
    return results


@router.get("/journeys/{session_id}/status", response_model=JourneyStatusResponse)
def get_journey_status(
    session_id: str, repos: RepositoryBundle = Depends(get_repos)
) -> dict:
    return JourneyService(repos).get_session_status(session_id)


@router.post("/journeys/{session_id}/revalidate", response_model=JourneySessionResponse)
def revalidate_journey(
    session_id: str, repos: RepositoryBundle = Depends(get_repos)
) -> dict:
    return JourneyService(repos).revalidate_session(session_id)


@router.get("/stations/{station_id}/events")
async def stream_station_events(
    station_id: str,
    request: Request,
    repos: RepositoryBundle = Depends(get_repos),
) -> StreamingResponse:
    station = repos.stations.get_station(station_id)
    initial_version = station.graph_version if station else 1

    async def event_stream():
        queue = event_bus.subscribe(station_id)
        try:
            hello = {
                "event_type": "connected",
                "station_id": station_id,
                "graph_version": initial_version,
            }
            yield f"event: connected\ndata: {json.dumps(hello)}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield event_bus.format_sse(event)
                except TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            event_bus.unsubscribe(station_id, queue)

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/caregiver-cards", response_model=JourneyCard)
def create_caregiver_card(
    req: CreateJourneyCardRequest,
    request: Request,
    repos: RepositoryBundle = Depends(get_repos),
    settings: Settings = Depends(get_settings),
) -> JourneyCard:
    rate_limiter.check(
        f"caregiver:{request.client.host if request.client else 'unknown'}",
        settings.rate_limit_incident_per_minute,
    )
    return JourneyService(repos).create_caregiver_card(
        route_session_id=req.route_session_id,
        label=req.label,
        expires_in_hours=req.expires_in_hours,
    )


@router.get("/caregiver-cards/{token}", response_model=ResolvedJourneyCardResponse)
def resolve_caregiver_card(
    token: str, repos: RepositoryBundle = Depends(get_repos)
) -> dict:
    return JourneyService(repos).resolve_caregiver_card(token)


@router.post("/caregiver-cards/{token}/revalidate", response_model=ResolvedJourneyCardResponse)
def revalidate_caregiver_card(
    token: str, repos: RepositoryBundle = Depends(get_repos)
) -> dict:
    return JourneyService(repos).resolve_caregiver_card(token)


@router.delete("/caregiver-cards/{token}", response_model=JourneyCard)
def revoke_caregiver_card(
    token: str, repos: RepositoryBundle = Depends(get_repos)
) -> JourneyCard:
    return JourneyService(repos).revoke_caregiver_card(token)

