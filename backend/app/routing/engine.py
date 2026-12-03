"""Deterministic NetworkX + Dijkstra accessibility routing engine."""

from __future__ import annotations

import itertools
import time
from datetime import UTC, datetime

import networkx as nx
from pydantic import BaseModel, Field

from app.domain.enums import (
    CombinedAssetStatus,
    FreshnessStatus,
    NodeType,
    OperationalStatus,
    RouteOutcomeType,
    SurfaceCondition,
    VerificationStatus,
)
from app.domain.exceptions import NotFoundError, ValidationError
from app.domain.models import (
    FacilityAsset,
    InfrastructureNode,
    MobilityProfileConfig,
    PathwayEdge,
    Station,
    StationFloor,
)
from app.verification.service import refresh_asset_dimensions


class CostBreakdown(BaseModel):
    distance_cost: float
    slope_penalty: float
    surface_penalty: float
    stair_penalty: float
    transfer_penalty: float
    uncertainty_penalty: float
    guidance_penalty: float
    resting_bonus_applied: float
    total_cost: float


class RouteStep(BaseModel):
    edge_id: str
    from_node_id: str
    from_node_name: str
    from_floor_id: str
    to_node_id: str
    to_node_name: str
    to_floor_id: str
    node_type_to: NodeType
    distance_m: float | None
    clear_width_m: float | None
    slope_percent: float | None
    is_step_free: bool | None
    stairs_count: int | None
    has_tactile_guidance: bool | None
    has_handrail: bool | None
    has_audible_guidance: bool | None
    is_well_lit: bool | None
    landmark_instructions: str | None
    facility_asset_id: str | None
    facility_name: str | None
    asset_combined_status: CombinedAssetStatus | None
    step_warnings: list[str] = Field(default_factory=list)


class ExcludedEdgeReason(BaseModel):
    edge_id: str
    source_node_id: str
    target_node_id: str
    facility_asset_id: str | None
    reasons: list[str]


class RouteAlternative(BaseModel):
    rank: int
    node_ids: list[str]
    steps: list[RouteStep]
    total_distance_m: float | None
    estimated_effort_minutes: float | None
    outcome: RouteOutcomeType
    cost_breakdown: CostBreakdown
    verified_infrastructure_count: int
    stale_infrastructure_count: int
    unknown_infrastructure_count: int
    reported_disruption_count: int
    tradeoff_summary: str
    warnings: list[str] = Field(default_factory=list)


class BlockingDiagnostic(BaseModel):
    blocking_assets: list[dict] = Field(default_factory=list)
    failed_constraints: list[str] = Field(default_factory=list)
    unknown_information: list[str] = Field(default_factory=list)
    assistance_guidance: str | None = None


class RouteResponse(BaseModel):
    station_id: str
    station_name: str
    is_synthetic_demo: bool
    disclaimer_text: str | None
    origin_node_id: str
    destination_node_id: str
    graph_version: int
    calculated_at: datetime
    latency_ms: float
    outcome: RouteOutcomeType
    profile_applied: MobilityProfileConfig
    constraints_applied: list[str]
    primary_route: RouteAlternative | None = None
    alternatives: list[RouteAlternative] = Field(default_factory=list)
    facilities_used: list[str] = Field(default_factory=list)
    verified_infrastructure_count: int = 0
    stale_infrastructure_count: int = 0
    unknown_infrastructure_count: int = 0
    reported_disruptions: list[str] = Field(default_factory=list)
    why_selected: str
    limitations: list[str] = Field(default_factory=list)
    excluded_edges: list[ExcludedEdgeReason] = Field(default_factory=list)
    blocking_diagnostic: BlockingDiagnostic | None = None


def _evaluate_edge_hard_constraints(
    edge: PathwayEdge,
    asset: FacilityAsset | None,
    profile: MobilityProfileConfig,
) -> list[str]:
    """Return list of hard constraint violation reasons (empty = compliant)."""
    reasons: list[str] = []

    if edge.source_node_id == edge.target_node_id:
        reasons.append("Self-loop edge.")

    if asset is not None:
        if asset.operational_status == OperationalStatus.CONFIRMED_UNAVAILABLE:
            reasons.append(
                f"Facility '{asset.name}' ({asset.id}) is CONFIRMED_UNAVAILABLE."
            )
        if not profile.allow_stale_assets and asset.freshness_status != FreshnessStatus.FRESH:
            reasons.append(
                f"Facility '{asset.name}' freshness is {asset.freshness_status.value} "
                "(strict fresh-only mode)."
            )

    if edge.distance_m is None or edge.distance_m <= 0:
        if not profile.allow_unknown_critical:
            reasons.append("Distance measurement is unknown.")

    if profile.require_step_free:
        if edge.is_step_free is False:
            reasons.append(
                f"Not step-free (stairs_count={edge.stairs_count or 'unknown'})."
            )
        elif edge.is_step_free is None and not profile.allow_unknown_critical:
            reasons.append("Step-free status is unknown (cannot assume accessible).")

    if profile.max_stairs_allowed is not None and edge.stairs_count is not None:
        if edge.stairs_count > profile.max_stairs_allowed:
            reasons.append(
                f"Stair count {edge.stairs_count} exceeds maximum {profile.max_stairs_allowed}."
            )

    if edge.clear_width_m is None:
        if not profile.allow_unknown_critical:
            reasons.append("Clear pathway width is unknown.")
    elif edge.clear_width_m < profile.min_clear_width_m:
        reasons.append(
            f"Clear width {edge.clear_width_m:.2f}m is below minimum {profile.min_clear_width_m:.2f}m."
        )

    if edge.slope_percent is None:
        if not profile.allow_unknown_critical:
            reasons.append("Slope/gradient is unknown.")
    elif edge.slope_percent > profile.max_slope_percent:
        reasons.append(
            f"Gradient {edge.slope_percent:.1f}% exceeds maximum {profile.max_slope_percent:.1f}%."
        )

    if (
        profile.min_door_width_m is not None
        and edge.door_clear_width_m is not None
        and edge.door_clear_width_m < profile.min_door_width_m
    ):
        reasons.append(
            f"Door clear width {edge.door_clear_width_m:.2f}m is below minimum "
            f"{profile.min_door_width_m:.2f}m."
        )

    if edge.surface_condition == SurfaceCondition.HAZARDOUS:
        reasons.append("Surface condition is HAZARDOUS.")
    elif profile.exclude_poor_surface and edge.surface_condition == SurfaceCondition.POOR:
        reasons.append("Surface condition is POOR.")

    return reasons


def _compute_edge_cost(
    edge: PathwayEdge,
    src_node: InfrastructureNode,
    dst_node: InfrastructureNode,
    asset: FacilityAsset | None,
    profile: MobilityProfileConfig,
) -> tuple[float, CostBreakdown]:
    dist = edge.distance_m if edge.distance_m is not None else 15.0
    distance_cost = dist * profile.weight_distance

    slope = edge.slope_percent if edge.slope_percent is not None else 0.0
    slope_penalty = slope * profile.weight_slope

    surface_map = {
        SurfaceCondition.GOOD: 0.0,
        SurfaceCondition.FAIR: 2.0,
        SurfaceCondition.POOR: 8.0,
        SurfaceCondition.HAZARDOUS: 25.0,
        SurfaceCondition.UNKNOWN: 6.0,
    }
    surface_penalty = surface_map.get(edge.surface_condition, 4.0) * profile.weight_surface

    stairs = edge.stairs_count or 0
    stair_penalty = float(stairs) * profile.weight_stairs

    floor_change = 1.0 if src_node.floor_id != dst_node.floor_id else 0.0
    transfer_penalty = floor_change * profile.weight_transfer

    uncertainty_penalty = 0.0
    if edge.verification_status != VerificationStatus.VERIFIED:
        uncertainty_penalty += profile.weight_uncertainty
    if asset is not None:
        if asset.verification_status != VerificationStatus.VERIFIED:
            uncertainty_penalty += profile.weight_uncertainty
        if asset.freshness_status != FreshnessStatus.FRESH:
            uncertainty_penalty += profile.weight_uncertainty * 0.75
        if asset.operational_status == OperationalStatus.REPORTED_DOWN:
            # Unverified citizen report adds caution cost + warning, NEVER overrides availability
            uncertainty_penalty += profile.weight_uncertainty * 0.5

    guidance_penalty = 0.0
    if profile.prefer_tactile_guidance and edge.has_tactile_guidance is not True:
        guidance_penalty += 6.0 if edge.has_tactile_guidance is False else 4.0
    if profile.prefer_handrails and edge.has_handrail is not True:
        guidance_penalty += 5.0 if edge.has_handrail is False else 3.0
    if profile.prefer_well_lit and edge.is_well_lit is not True:
        guidance_penalty += 4.0

    resting_bonus = 0.0
    if profile.prefer_resting_points and (
        edge.has_resting_seating is True
        or dst_node.node_type in (NodeType.RESTING_POINT, NodeType.WAITING_AREA)
    ):
        resting_bonus = min(profile.resting_point_bonus, max(0.0, distance_cost * 0.5))

    raw_total = (
        distance_cost
        + slope_penalty
        + surface_penalty
        + stair_penalty
        + transfer_penalty
        + uncertainty_penalty
        + guidance_penalty
        - resting_bonus
    )
    total = round(max(0.5, raw_total), 3)

    breakdown = CostBreakdown(
        distance_cost=round(distance_cost, 2),
        slope_penalty=round(slope_penalty, 2),
        surface_penalty=round(surface_penalty, 2),
        stair_penalty=round(stair_penalty, 2),
        transfer_penalty=round(transfer_penalty, 2),
        uncertainty_penalty=round(uncertainty_penalty, 2),
        guidance_penalty=round(guidance_penalty, 2),
        resting_bonus_applied=round(resting_bonus, 2),
        total_cost=total,
    )
    return total, breakdown


def _describe_constraints(profile: MobilityProfileConfig) -> list[str]:
    items = [
        f"Profile: {profile.profile_type.value}",
        f"Step-free required: {'Yes' if profile.require_step_free else 'No (stairs limited/penalized)'}",
        f"Minimum clear width: {profile.min_clear_width_m:.2f} m",
        f"Maximum gradient: {profile.max_slope_percent:.1f}%",
        f"Unknown critical attributes permitted: {'Yes' if profile.allow_unknown_critical else 'No'}",
    ]
    if profile.min_door_width_m is not None:
        items.append(f"Minimum door clear width: {profile.min_door_width_m:.2f} m")
    if profile.max_stairs_allowed is not None:
        items.append(f"Maximum stairs allowed: {profile.max_stairs_allowed}")
    if profile.prefer_tactile_guidance:
        items.append("Preference: Tactile guidance")
    if profile.prefer_handrails:
        items.append("Preference: Handrails")
    if profile.prefer_resting_points:
        items.append("Preference: Resting points")
    return items


class AccessibilityRoutingEngine:
    """Computes explainable, constraint-first accessible routes using NetworkX."""

    def compute_route(
        self,
        *,
        station: Station,
        floors: list[StationFloor],
        nodes: list[InfrastructureNode],
        edges: list[PathwayEdge],
        assets: list[FacilityAsset],
        origin_node_id: str,
        destination_node_id: str,
        profile: MobilityProfileConfig,
        max_alternatives: int = 3,
        reference_time: datetime | None = None,
    ) -> RouteResponse:
        t0 = time.perf_counter()
        now = reference_time or datetime.now(UTC)

        node_map = {n.id: n for n in nodes}
        if origin_node_id not in node_map:
            raise NotFoundError(f"Origin node '{origin_node_id}' not found in station.")
        if destination_node_id not in node_map:
            raise NotFoundError(
                f"Destination node '{destination_node_id}' not found in station."
            )
        if origin_node_id == destination_node_id:
            raise ValidationError("Origin and destination nodes must be different.")

        # Validate edge references against nodes
        for edge in edges:
            if edge.source_node_id not in node_map or edge.target_node_id not in node_map:
                raise ValidationError(
                    f"Malformed graph: edge '{edge.id}' references non-existent node."
                )

        asset_map = {a.id: refresh_asset_dimensions(a, now) for a in assets}

        # Build both the unconstrained physical graph (for blocker diagnostics)
        # and the constraint-filtered graph (for accessible routing).
        full_graph = nx.DiGraph()
        eligible_graph = nx.DiGraph()
        for n in nodes:
            full_graph.add_node(n.id)
            eligible_graph.add_node(n.id)

        excluded_reasons: list[ExcludedEdgeReason] = []

        for edge in edges:
            asset = asset_map.get(edge.facility_asset_id) if edge.facility_asset_id else None
            full_graph.add_edge(edge.source_node_id, edge.target_node_id, edge=edge, asset=asset)
            if edge.bidirectional:
                full_graph.add_edge(
                    edge.target_node_id, edge.source_node_id, edge=edge, asset=asset
                )

            violations = _evaluate_edge_hard_constraints(edge, asset, profile)
            if violations:
                excluded_reasons.append(
                    ExcludedEdgeReason(
                        edge_id=edge.id,
                        source_node_id=edge.source_node_id,
                        target_node_id=edge.target_node_id,
                        facility_asset_id=edge.facility_asset_id,
                        reasons=violations,
                    )
                )
                continue

            directions = [(edge.source_node_id, edge.target_node_id)]
            if edge.bidirectional:
                directions.append((edge.target_node_id, edge.source_node_id))

            for u_id, v_id in directions:
                weight, breakdown = _compute_edge_cost(
                    edge, node_map[u_id], node_map[v_id], asset, profile
                )
                existing = eligible_graph.get_edge_data(u_id, v_id)
                if existing is None or weight < existing["weight"]:
                    eligible_graph.add_edge(
                        u_id,
                        v_id,
                        weight=weight,
                        edge=edge,
                        asset=asset,
                        breakdown=breakdown,
                    )

        constraints_applied = _describe_constraints(profile)

        # Find k shortest compliant simple paths via Dijkstra/Yen
        candidate_paths: list[list[str]] = []
        try:
            gen = nx.shortest_simple_paths(
                eligible_graph, origin_node_id, destination_node_id, weight="weight"
            )
            candidate_paths = list(itertools.islice(gen, max_alternatives + 1))
        except (nx.NetworkXNoPath, nx.NodeNotFound):
            candidate_paths = []

        if not candidate_paths:
            diagnostic = self._diagnose_no_route(
                full_graph=full_graph,
                origin_id=origin_node_id,
                dest_id=destination_node_id,
                excluded_reasons=excluded_reasons,
                asset_map=asset_map,
                station=station,
            )
            latency_ms = round((time.perf_counter() - t0) * 1000, 2)
            return RouteResponse(
                station_id=station.id,
                station_name=station.name,
                is_synthetic_demo=station.is_synthetic_demo,
                disclaimer_text=station.disclaimer_text,
                origin_node_id=origin_node_id,
                destination_node_id=destination_node_id,
                graph_version=station.graph_version,
                calculated_at=now,
                latency_ms=latency_ms,
                outcome=RouteOutcomeType.NO_VERIFIED_ACCESSIBLE_ROUTE,
                profile_applied=profile,
                constraints_applied=constraints_applied,
                primary_route=None,
                alternatives=[],
                why_selected=(
                    "No verified accessible route satisfies all hard mobility constraints "
                    f"for profile {profile.profile_type.value}."
                ),
                limitations=diagnostic.failed_constraints + diagnostic.unknown_information,
                excluded_edges=excluded_reasons,
                blocking_diagnostic=diagnostic,
            )

        evaluated_routes = [
            self._build_route_alternative(
                rank=idx + 1,
                path=path,
                eligible_graph=eligible_graph,
                node_map=node_map,
                profile=profile,
            )
            for idx, path in enumerate(candidate_paths)
        ]

        primary = evaluated_routes[0]
        alternatives = evaluated_routes[1:]
        for alt in alternatives:
            alt.tradeoff_summary = self._describe_tradeoff(primary, alt)

        facilities_used: list[str] = []
        for s in primary.steps:
            if s.facility_name and s.facility_name not in facilities_used:
                facilities_used.append(s.facility_name)

        reported_disruptions = [
            w for w in primary.warnings if "REPORTED_DOWN" in w or "pending" in w.lower()
        ]
        limitations: list[str] = []
        if primary.stale_infrastructure_count > 0:
            limitations.append(
                f"{primary.stale_infrastructure_count} facility/pathway segment(s) have STALE freshness."
            )
        if primary.unknown_infrastructure_count > 0:
            limitations.append(
                f"{primary.unknown_infrastructure_count} segment(s) are UNVERIFIED or have unknown attributes."
            )
        if reported_disruptions:
            limitations.append(
                "One or more unverified citizen disruption reports exist on this route; "
                "confirmed status remains unchanged pending admin review."
            )

        why_selected = (
            f"Lowest explainable accessibility cost ({primary.cost_breakdown.total_cost}) "
            f"among {len(evaluated_routes)} constraint-compliant route(s) for "
            f"{profile.profile_type.value}; "
            f"{len(excluded_reasons)} non-compliant or unavailable pathway(s) excluded."
        )

        latency_ms = round((time.perf_counter() - t0) * 1000, 2)
        return RouteResponse(
            station_id=station.id,
            station_name=station.name,
            is_synthetic_demo=station.is_synthetic_demo,
            disclaimer_text=station.disclaimer_text,
            origin_node_id=origin_node_id,
            destination_node_id=destination_node_id,
            graph_version=station.graph_version,
            calculated_at=now,
            latency_ms=latency_ms,
            outcome=primary.outcome,
            profile_applied=profile,
            constraints_applied=constraints_applied,
            primary_route=primary,
            alternatives=alternatives,
            facilities_used=facilities_used,
            verified_infrastructure_count=primary.verified_infrastructure_count,
            stale_infrastructure_count=primary.stale_infrastructure_count,
            unknown_infrastructure_count=primary.unknown_infrastructure_count,
            reported_disruptions=reported_disruptions,
            why_selected=why_selected,
            limitations=limitations,
            excluded_edges=excluded_reasons,
            blocking_diagnostic=None,
        )

    def _build_route_alternative(
        self,
        *,
        rank: int,
        path: list[str],
        eligible_graph: nx.DiGraph,
        node_map: dict[str, InfrastructureNode],
        profile: MobilityProfileConfig,
    ) -> RouteAlternative:
        steps: list[RouteStep] = []
        total_dist = 0.0
        dist_known = True
        sum_breakdown = CostBreakdown(
            distance_cost=0.0,
            slope_penalty=0.0,
            surface_penalty=0.0,
            stair_penalty=0.0,
            transfer_penalty=0.0,
            uncertainty_penalty=0.0,
            guidance_penalty=0.0,
            resting_bonus_applied=0.0,
            total_cost=0.0,
        )
        verified_assets: set[str] = set()
        stale_assets: set[str] = set()
        unknown_items: set[str] = set()
        reported_down_count = 0
        warnings: list[str] = []

        for u_id, v_id in zip(path[:-1], path[1:], strict=True):
            data = eligible_graph[u_id][v_id]
            edge: PathwayEdge = data["edge"]
            asset: FacilityAsset | None = data["asset"]
            bd: CostBreakdown = data["breakdown"]
            src = node_map[u_id]
            dst = node_map[v_id]

            sum_breakdown.distance_cost = round(sum_breakdown.distance_cost + bd.distance_cost, 2)
            sum_breakdown.slope_penalty = round(sum_breakdown.slope_penalty + bd.slope_penalty, 2)
            sum_breakdown.surface_penalty = round(
                sum_breakdown.surface_penalty + bd.surface_penalty, 2
            )
            sum_breakdown.stair_penalty = round(sum_breakdown.stair_penalty + bd.stair_penalty, 2)
            sum_breakdown.transfer_penalty = round(
                sum_breakdown.transfer_penalty + bd.transfer_penalty, 2
            )
            sum_breakdown.uncertainty_penalty = round(
                sum_breakdown.uncertainty_penalty + bd.uncertainty_penalty, 2
            )
            sum_breakdown.guidance_penalty = round(
                sum_breakdown.guidance_penalty + bd.guidance_penalty, 2
            )
            sum_breakdown.resting_bonus_applied = round(
                sum_breakdown.resting_bonus_applied + bd.resting_bonus_applied, 2
            )
            sum_breakdown.total_cost = round(sum_breakdown.total_cost + bd.total_cost, 2)

            if edge.distance_m is None:
                dist_known = False
            else:
                total_dist += edge.distance_m

            step_warnings: list[str] = []
            if asset is not None:
                if asset.combined_status == CombinedAssetStatus.VERIFIED:
                    verified_assets.add(asset.id)
                elif asset.combined_status == CombinedAssetStatus.STALE:
                    stale_assets.add(asset.id)
                    msg = f"{asset.name} verification is STALE (needs re-check)."
                    step_warnings.append(msg)
                    if msg not in warnings:
                        warnings.append(msg)
                elif asset.combined_status == CombinedAssetStatus.UNVERIFIED:
                    unknown_items.add(asset.id)
                    msg = f"{asset.name} is UNVERIFIED."
                    step_warnings.append(msg)
                    if msg not in warnings:
                        warnings.append(msg)
                elif asset.combined_status == CombinedAssetStatus.REPORTED_DOWN:
                    reported_down_count += 1
                    msg = (
                        f"{asset.name} has an unverified REPORTED_DOWN report "
                        "(pending admin review)."
                    )
                    step_warnings.append(msg)
                    if msg not in warnings:
                        warnings.append(msg)
            else:
                if edge.verification_status == VerificationStatus.VERIFIED:
                    verified_assets.add(edge.id)
                else:
                    unknown_items.add(edge.id)
                    msg = f"Pathway segment {edge.id} is unverified."
                    step_warnings.append(msg)
                    if msg not in warnings:
                        warnings.append(msg)

            steps.append(
                RouteStep(
                    edge_id=edge.id,
                    from_node_id=src.id,
                    from_node_name=src.display_name,
                    from_floor_id=src.floor_id,
                    to_node_id=dst.id,
                    to_node_name=dst.display_name,
                    to_floor_id=dst.floor_id,
                    node_type_to=dst.node_type,
                    distance_m=edge.distance_m,
                    clear_width_m=edge.clear_width_m,
                    slope_percent=edge.slope_percent,
                    is_step_free=edge.is_step_free,
                    stairs_count=edge.stairs_count,
                    has_tactile_guidance=edge.has_tactile_guidance,
                    has_handrail=edge.has_handrail,
                    has_audible_guidance=edge.has_audible_guidance,
                    is_well_lit=edge.is_well_lit,
                    landmark_instructions=dst.landmark_instructions,
                    facility_asset_id=asset.id if asset else None,
                    facility_name=asset.name if asset else None,
                    asset_combined_status=asset.combined_status if asset else None,
                    step_warnings=step_warnings,
                )
            )

        has_uncertainty = (
            len(stale_assets) > 0 or len(unknown_items) > 0 or reported_down_count > 0
        )
        outcome = (
            RouteOutcomeType.ACCESSIBLE_WITH_UNCERTAINTY
            if has_uncertainty
            else RouteOutcomeType.VERIFIED_ACCESSIBLE_FOUND
        )

        # Conservative walking/rolling speed estimate only when all distances are documented
        est_minutes = None
        if dist_known:
            speed_m_per_min = 48.0 if profile.require_step_free else 54.0
            est_minutes = round(total_dist / speed_m_per_min, 1)

        return RouteAlternative(
            rank=rank,
            node_ids=path,
            steps=steps,
            total_distance_m=round(total_dist, 1) if dist_known else None,
            estimated_effort_minutes=est_minutes,
            outcome=outcome,
            cost_breakdown=sum_breakdown,
            verified_infrastructure_count=len(verified_assets),
            stale_infrastructure_count=len(stale_assets),
            unknown_infrastructure_count=len(unknown_items),
            reported_disruption_count=reported_down_count,
            tradeoff_summary="Primary recommended accessible route",
            warnings=warnings,
        )

    def _describe_tradeoff(
        self, primary: RouteAlternative, alt: RouteAlternative
    ) -> str:
        parts: list[str] = []
        if primary.total_distance_m is not None and alt.total_distance_m is not None:
            diff = round(alt.total_distance_m - primary.total_distance_m, 1)
            if diff > 0:
                parts.append(f"+{diff}m longer than primary")
            elif diff < 0:
                parts.append(f"{abs(diff)}m shorter than primary")
        if alt.cost_breakdown.slope_penalty > primary.cost_breakdown.slope_penalty:
            parts.append("steeper ramp gradient")
        if alt.stale_infrastructure_count > primary.stale_infrastructure_count:
            parts.append("contains stale asset verification")
        if alt.unknown_infrastructure_count > primary.unknown_infrastructure_count:
            parts.append("contains unverified/uncertain segment")
        if alt.cost_breakdown.resting_bonus_applied > primary.cost_breakdown.resting_bonus_applied:
            parts.append("passes resting seating")
        return "; ".join(parts) if parts else "Alternative compliant path"

    def _diagnose_no_route(
        self,
        *,
        full_graph: nx.DiGraph,
        origin_id: str,
        dest_id: str,
        excluded_reasons: list[ExcludedEdgeReason],
        asset_map: dict[str, FacilityAsset],
        station: Station,
    ) -> BlockingDiagnostic:
        excluded_by_edge = {e.edge_id: e for e in excluded_reasons}
        blocking_assets: list[dict] = []
        seen_asset_ids: set[str] = set()
        failed_constraints: list[str] = []
        unknown_info: list[str] = []

        physical_paths: list[list[str]] = []
        try:
            physical_paths = list(
                itertools.islice(nx.all_simple_paths(full_graph, origin_id, dest_id), 12)
            )
        except (nx.NetworkXNoPath, nx.NodeNotFound):
            physical_paths = []

        if not physical_paths:
            failed_constraints.append(
                "Origin and destination are disconnected in the station pathway graph."
            )
        else:
            for path in physical_paths:
                for u, v in zip(path[:-1], path[1:], strict=True):
                    edge: PathwayEdge = full_graph[u][v]["edge"]
                    excl = excluded_by_edge.get(edge.id)
                    if not excl:
                        continue
                    for r in excl.reasons:
                        msg = f"{edge.id}: {r}"
                        if "unknown" in r.lower():
                            if msg not in unknown_info:
                                unknown_info.append(msg)
                        elif msg not in failed_constraints:
                            failed_constraints.append(msg)
                    if excl.facility_asset_id and excl.facility_asset_id not in seen_asset_ids:
                        asset = asset_map.get(excl.facility_asset_id)
                        if asset and asset.operational_status == OperationalStatus.CONFIRMED_UNAVAILABLE:
                            seen_asset_ids.add(asset.id)
                            blocking_assets.append(
                                {
                                    "asset_id": asset.id,
                                    "name": asset.name,
                                    "facility_type": asset.facility_type.value,
                                    "operational_status": asset.operational_status.value,
                                }
                            )

        return BlockingDiagnostic(
            blocking_assets=blocking_assets,
            failed_constraints=failed_constraints,
            unknown_information=unknown_info,
            assistance_guidance=station.assistance_guidance,
        )

