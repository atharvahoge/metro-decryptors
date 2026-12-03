"""Journey session management, revalidation, and live caregiver journey cards."""

from __future__ import annotations

import secrets
import uuid
from datetime import timedelta

from app.domain.exceptions import NotFoundError, ValidationError
from app.domain.models import JourneyCard, MobilityProfileConfig, RouteSession
from app.repositories.interfaces import RepositoryBundle
from app.routing.engine import AccessibilityRoutingEngine, RouteResponse
from app.verification.service import refresh_asset_dimensions


class JourneyService:
    """Orchestrates deterministic route sessions and live-resolving caregiver cards."""

    def __init__(self, repos: RepositoryBundle) -> None:
        self.repos = repos
        self.engine = AccessibilityRoutingEngine()

    def plan_journey(
        self,
        *,
        station_id: str,
        origin_node_id: str,
        destination_node_id: str,
        profile: MobilityProfileConfig,
    ) -> dict:
        station = self.repos.stations.get_station(station_id)
        if station is None:
            raise NotFoundError(f"Station '{station_id}' not found.")

        now = self.repos.now_utc()
        floors = self.repos.stations.list_floors(station_id)
        nodes = self.repos.stations.list_nodes(station_id)
        edges = self.repos.stations.list_edges(station_id)
        assets = [
            refresh_asset_dimensions(a, now) for a in self.repos.assets.list_assets(station_id)
        ]

        route: RouteResponse = self.engine.compute_route(
            station=station,
            floors=floors,
            nodes=nodes,
            edges=edges,
            assets=assets,
            origin_node_id=origin_node_id,
            destination_node_id=destination_node_id,
            profile=profile,
            reference_time=now,
        )

        session = RouteSession(
            id=f"rs-{uuid.uuid4().hex[:14]}",
            station_id=station_id,
            origin_node_id=origin_node_id,
            destination_node_id=destination_node_id,
            profile=profile,
            graph_version=station.graph_version,
            needs_revalidation=False,
            route_payload=route.model_dump(mode="json"),
            calculated_at=now,
            updated_at=now,
        )
        saved = self.repos.run_in_transaction(
            lambda: self.repos.journeys.save_route_session(session)
        )
        return {
            "session_id": saved.id,
            "graph_version": saved.graph_version,
            "needs_revalidation": saved.needs_revalidation,
            "route": route,
        }

    def get_session(self, session_id: str) -> RouteSession:
        session = self.repos.journeys.get_route_session(session_id)
        if session is None:
            raise NotFoundError(f"Route session '{session_id}' not found.")
        return session

    def get_session_status(self, session_id: str) -> dict:
        session = self.get_session(session_id)
        station = self.repos.stations.get_station(session.station_id)
        current_version = station.graph_version if station else session.graph_version
        stale_version = session.graph_version < current_version or session.needs_revalidation
        return {
            "session_id": session.id,
            "station_id": session.station_id,
            "session_graph_version": session.graph_version,
            "current_graph_version": current_version,
            "needs_revalidation": stale_version,
            "calculated_at": session.calculated_at,
        }

    def revalidate_session(self, session_id: str) -> dict:
        session = self.get_session(session_id)
        station = self.repos.stations.get_station(session.station_id)
        if station is None:
            raise NotFoundError(f"Station '{session.station_id}' not found.")

        now = self.repos.now_utc()
        floors = self.repos.stations.list_floors(station.id)
        nodes = self.repos.stations.list_nodes(station.id)
        edges = self.repos.stations.list_edges(station.id)
        assets = [
            refresh_asset_dimensions(a, now) for a in self.repos.assets.list_assets(station.id)
        ]

        route = self.engine.compute_route(
            station=station,
            floors=floors,
            nodes=nodes,
            edges=edges,
            assets=assets,
            origin_node_id=session.origin_node_id,
            destination_node_id=session.destination_node_id,
            profile=session.profile,
            reference_time=now,
        )

        updated = session.model_copy(
            update={
                "graph_version": station.graph_version,
                "needs_revalidation": False,
                "route_payload": route.model_dump(mode="json"),
                "calculated_at": now,
                "updated_at": now,
            }
        )
        saved = self.repos.run_in_transaction(
            lambda: self.repos.journeys.save_route_session(updated)
        )
        return {
            "session_id": saved.id,
            "graph_version": saved.graph_version,
            "needs_revalidation": False,
            "revalidated": True,
            "route": route,
        }

    def create_caregiver_card(
        self,
        *,
        route_session_id: str,
        label: str = "Accessible Transit Journey",
        expires_in_hours: int = 24,
    ) -> JourneyCard:
        if expires_in_hours < 1 or expires_in_hours > 168:
            raise ValidationError("expires_in_hours must be between 1 and 168.")
        session = self.get_session(route_session_id)
        now = self.repos.now_utc()
        card = JourneyCard(
            token=secrets.token_urlsafe(24),
            route_session_id=session.id,
            station_id=session.station_id,
            label=label.strip() or "Accessible Transit Journey",
            revoked=False,
            expires_at=now + timedelta(hours=expires_in_hours),
            created_at=now,
        )
        return self.repos.run_in_transaction(
            lambda: self.repos.journeys.save_journey_card(card)
        )

    def resolve_caregiver_card(self, token: str) -> dict:
        card = self.repos.journeys.get_journey_card(token)
        if card is None:
            raise NotFoundError("Caregiver journey card not found.")
        now = self.repos.now_utc()
        if card.revoked:
            raise ValidationError("This caregiver journey link has been revoked.")
        if card.expires_at is not None and card.expires_at < now:
            raise ValidationError("This caregiver journey link has expired.")

        # Always revalidate against the latest station graph so caregiver cards
        # never silently show stale pre-disruption instructions.
        revalidated = self.revalidate_session(card.route_session_id)
        station = self.repos.stations.get_station(card.station_id)
        return {
            "card": card,
            "station_name": station.name if station else card.station_id,
            "is_synthetic_demo": station.is_synthetic_demo if station else False,
            "disclaimer_text": station.disclaimer_text if station else None,
            "assistance_guidance": station.assistance_guidance if station else None,
            "latest_route": revalidated["route"],
            "graph_version": revalidated["graph_version"],
            "resolved_at": now,
        }

    def revoke_caregiver_card(self, token: str) -> JourneyCard:
        card = self.repos.journeys.get_journey_card(token)
        if card is None:
            raise NotFoundError("Caregiver journey card not found.")
        updated = card.model_copy(update={"revoked": True})
        return self.repos.run_in_transaction(
            lambda: self.repos.journeys.save_journey_card(updated)
        )

