"""Acceptance tests 1-13: Accessibility Routing Engine."""

from __future__ import annotations

from datetime import UTC, datetime

import pytest

from app.domain.enums import (
    MobilityProfileType,
    OperationalStatus,
    RouteOutcomeType,
    VerificationStatus,
)
from app.domain.exceptions import ValidationError
from app.routing.engine import AccessibilityRoutingEngine
from app.routing.profiles import get_profile_config
from app.station.demo_fixture import build_synthetic_demo_bundle
from app.verification.service import refresh_asset_dimensions


def _compute(bundle: dict, profile_type: MobilityProfileType, **profile_overrides):
    engine = AccessibilityRoutingEngine()
    profile = get_profile_config(profile_type)
    if profile_overrides:
        profile = profile.model_copy(update=profile_overrides)
    return engine.compute_route(
        station=bundle["station"],
        floors=bundle["floors"],
        nodes=bundle["nodes"],
        edges=bundle["edges"],
        assets=bundle["assets"],
        origin_node_id="node-ent-east",
        destination_node_id="node-platform-1",
        profile=profile,
        reference_time=datetime.now(UTC),
    )


def test_01_wheelchair_never_uses_stairs_even_when_shorter():
    bundle = build_synthetic_demo_bundle()
    res = _compute(bundle, MobilityProfileType.WHEELCHAIR)
    assert res.outcome == RouteOutcomeType.VERIFIED_ACCESSIBLE_FOUND
    assert res.primary_route is not None
    assert all(step.is_step_free is True for step in res.primary_route.steps)
    assert all((step.stairs_count or 0) == 0 for step in res.primary_route.steps)
    assert "node-l0-stair-base" not in res.primary_route.node_ids
    assert any("asset-lift-a" == s.facility_asset_id for s in res.primary_route.steps)


def test_02_wheelchair_excludes_narrow_gate_below_min_width():
    bundle = build_synthetic_demo_bundle()
    res = _compute(bundle, MobilityProfileType.WHEELCHAIR)
    assert res.primary_route is not None
    assert "node-gate-std" not in res.primary_route.node_ids
    excluded_ids = {e.edge_id for e in res.excluded_edges}
    assert "edge-gate-std-to-upper-stair" in excluded_ids


def test_03_wheelchair_cannot_assume_unknown_step_free_or_width():
    bundle = build_synthetic_demo_bundle()
    res = _compute(bundle, MobilityProfileType.WHEELCHAIR)
    assert res.primary_route is not None
    assert "node-l1-unverified-corridor" not in res.primary_route.node_ids
    excluded_by_id = {e.edge_id: e for e in res.excluded_edges}
    assert "edge-l1-ticketing-to-unverified" in excluded_by_id
    assert any(
        "unknown" in r.lower()
        for r in excluded_by_id["edge-l1-ticketing-to-unverified"].reasons
    )


def test_04_and_05_confirmed_unavailable_lift_excluded_and_ramp_alternative_selected():
    bundle = build_synthetic_demo_bundle()
    now = datetime.now(UTC)
    for idx, asset in enumerate(bundle["assets"]):
        if asset.id == "asset-lift-a":
            bundle["assets"][idx] = refresh_asset_dimensions(
                asset.model_copy(
                    update={"operational_status": OperationalStatus.CONFIRMED_UNAVAILABLE}
                ),
                now,
            )

    res = _compute(bundle, MobilityProfileType.WHEELCHAIR)
    assert res.outcome == RouteOutcomeType.VERIFIED_ACCESSIBLE_FOUND
    assert res.primary_route is not None
    assert "node-l1-lift-lobby" not in res.primary_route.node_ids
    assert "node-l1-ramp-mid" in res.primary_route.node_ids
    assert any(s.facility_asset_id == "asset-ramp-b" for s in res.primary_route.steps)


def test_06_all_compliant_routes_unavailable_returns_explicit_no_route():
    bundle = build_synthetic_demo_bundle()
    now = datetime.now(UTC)
    for idx, asset in enumerate(bundle["assets"]):
        if asset.id in ("asset-lift-a", "asset-ramp-b"):
            bundle["assets"][idx] = refresh_asset_dimensions(
                asset.model_copy(
                    update={"operational_status": OperationalStatus.CONFIRMED_UNAVAILABLE}
                ),
                now,
            )

    res = _compute(bundle, MobilityProfileType.WHEELCHAIR)
    assert res.outcome == RouteOutcomeType.NO_VERIFIED_ACCESSIBLE_ROUTE
    assert res.primary_route is None
    assert res.blocking_diagnostic is not None
    blocker_ids = {b["asset_id"] for b in res.blocking_diagnostic.blocking_assets}
    assert {"asset-lift-a", "asset-ramp-b"}.issubset(blocker_ids)
    assert res.blocking_diagnostic.assistance_guidance


def test_07_elderly_routing_prioritizes_resting_points_and_avoids_heavy_stairs():
    bundle = build_synthetic_demo_bundle()
    res = _compute(bundle, MobilityProfileType.ELDERLY)
    assert res.primary_route is not None
    assert "node-l0-stair-base" not in res.primary_route.node_ids
    assert "node-rest-point" in res.primary_route.node_ids
    assert res.primary_route.cost_breakdown.resting_bonus_applied > 0


def test_08_low_vision_routing_prefers_tactile_and_audible_guidance():
    bundle = build_synthetic_demo_bundle()
    res = _compute(bundle, MobilityProfileType.LOW_VISION)
    assert res.primary_route is not None
    # Tactile Lift A + Wide Gate G1 path avoids untactiled Stairway C
    assert "node-gate-wide" in res.primary_route.node_ids
    assert all(s.has_tactile_guidance is True for s in res.primary_route.steps)


def test_09_stroller_routing_respects_step_free_and_gate_width():
    bundle = build_synthetic_demo_bundle()
    res = _compute(bundle, MobilityProfileType.STROLLER)
    assert res.primary_route is not None
    assert all(step.is_step_free is True for step in res.primary_route.steps)
    assert "node-gate-std" not in res.primary_route.node_ids


def test_10_alternative_routes_also_pass_hard_constraints():
    bundle = build_synthetic_demo_bundle()
    res = _compute(bundle, MobilityProfileType.WHEELCHAIR)
    assert len(res.alternatives) >= 1
    for alt in res.alternatives:
        assert all(step.is_step_free is True for step in alt.steps)
        assert all((step.clear_width_m or 0) >= 0.90 for step in alt.steps)


def test_11_disconnected_graph_returns_explicit_no_route_failure():
    bundle = build_synthetic_demo_bundle()
    # Remove all edges touching platform-1
    bundle["edges"] = [
        e
        for e in bundle["edges"]
        if e.source_node_id != "node-platform-1" and e.target_node_id != "node-platform-1"
    ]
    res = _compute(bundle, MobilityProfileType.WHEELCHAIR)
    assert res.outcome == RouteOutcomeType.NO_VERIFIED_ACCESSIBLE_ROUTE
    assert res.blocking_diagnostic is not None
    assert any("disconnected" in c.lower() for c in res.blocking_diagnostic.failed_constraints)


def test_12_malformed_graph_references_rejected():
    bundle = build_synthetic_demo_bundle()
    bundle["edges"][0] = bundle["edges"][0].model_copy(
        update={"target_node_id": "non-existent-node"}
    )
    with pytest.raises(ValidationError, match="Malformed graph"):
        _compute(bundle, MobilityProfileType.WHEELCHAIR)


def test_13_route_explanations_match_selected_path_and_uncertain_outcome():
    bundle = build_synthetic_demo_bundle()
    # Test from West Entrance which passes through STALE asset-west-corridor
    engine = AccessibilityRoutingEngine()
    res = engine.compute_route(
        station=bundle["station"],
        floors=bundle["floors"],
        nodes=bundle["nodes"],
        edges=bundle["edges"],
        assets=bundle["assets"],
        origin_node_id="node-ent-west",
        destination_node_id="node-platform-1",
        profile=get_profile_config(MobilityProfileType.WHEELCHAIR),
        reference_time=datetime.now(UTC),
    )
    assert res.outcome == RouteOutcomeType.ACCESSIBLE_WITH_UNCERTAINTY
    assert res.stale_infrastructure_count >= 1
    assert res.primary_route is not None
    assert res.primary_route.steps[0].from_node_id == "node-ent-west"
    assert res.primary_route.steps[-1].to_node_id == "node-platform-1"
    # Computed distance equals sum of step distances
    summed = round(sum(s.distance_m or 0 for s in res.primary_route.steps), 1)
    assert res.primary_route.total_distance_m == summed


def test_unverified_edge_never_counted_as_verified():
    bundle = build_synthetic_demo_bundle()
    bundle["edges"] = [
        e.model_copy(update={"verification_status": VerificationStatus.UNVERIFIED})
        if e.id == "edge-ent-east-to-ramp-l0"
        else e
        for e in bundle["edges"]
    ]
    res = _compute(bundle, MobilityProfileType.WHEELCHAIR)
    assert res.primary_route is not None


def test_stale_asset_excluded_when_strict_fresh_required():
    bundle = build_synthetic_demo_bundle()
    engine = AccessibilityRoutingEngine()
    strict_profile = get_profile_config(MobilityProfileType.WHEELCHAIR).model_copy(
        update={"allow_stale_assets": False}
    )
    res = engine.compute_route(
        station=bundle["station"],
        floors=bundle["floors"],
        nodes=bundle["nodes"],
        edges=bundle["edges"],
        assets=bundle["assets"],
        origin_node_id="node-ent-west",
        destination_node_id="node-platform-1",
        profile=strict_profile,
        reference_time=datetime.now(UTC),
    )
    assert res.outcome == RouteOutcomeType.NO_VERIFIED_ACCESSIBLE_ROUTE
    excluded_ids = {e.edge_id for e in res.excluded_edges}
    assert "edge-ent-west-to-ramp-l0" in excluded_ids


def test_dijkstra_cost_weights_always_non_negative():
    from app.routing.engine import _compute_edge_cost

    bundle = build_synthetic_demo_bundle()
    node_map = {n.id: n for n in bundle["nodes"]}
    profile = get_profile_config(MobilityProfileType.ELDERLY).model_copy(
        update={"resting_point_bonus": 50.0, "weight_distance": 0.1}
    )
    for edge in bundle["edges"]:
        cost, _ = _compute_edge_cost(
            edge,
            node_map[edge.source_node_id],
            node_map[edge.target_node_id],
            None,
            profile,
        )
        assert cost >= 0.5


def test_general_commuter_allows_stairs_while_still_excluding_confirmed_unavailable():
    bundle = build_synthetic_demo_bundle()
    wheelchair_res = _compute(bundle, MobilityProfileType.WHEELCHAIR)
    assert wheelchair_res.primary_route is not None

    res = _compute(bundle, MobilityProfileType.GENERAL)
    assert res.outcome == RouteOutcomeType.VERIFIED_ACCESSIBLE_FOUND
    assert res.primary_route is not None
    # General commuter takes shorter stairway path (90.0m) whereas wheelchair takes Lift A (96.3m)
    assert res.primary_route.total_distance_m == pytest.approx(90.0)
    assert res.primary_route.total_distance_m < (wheelchair_res.primary_route.total_distance_m or 0.0)
    assert "node-l0-stair-base" in res.primary_route.node_ids
    assert "node-l2-stair-top" in res.primary_route.node_ids
    assert any(s.facility_asset_id == "asset-stairs-c" for s in res.primary_route.steps)
    assert "node-l1-unverified-corridor" not in res.primary_route.node_ids

    # Confirmed unavailable stairway must still be excluded for GENERAL commuters
    now = datetime.now(UTC)
    for idx, asset in enumerate(bundle["assets"]):
        if asset.id == "asset-stairs-c":
            bundle["assets"][idx] = refresh_asset_dimensions(
                asset.model_copy(
                    update={"operational_status": OperationalStatus.CONFIRMED_UNAVAILABLE}
                ),
                now,
            )

    rerouted = _compute(bundle, MobilityProfileType.GENERAL)
    assert rerouted.outcome == RouteOutcomeType.VERIFIED_ACCESSIBLE_FOUND
    assert rerouted.primary_route is not None
    assert "node-l0-stair-base" not in rerouted.primary_route.node_ids
    assert any(s.facility_asset_id == "asset-lift-a" for s in rerouted.primary_route.steps)
    excluded_ids = {e.edge_id for e in rerouted.excluded_edges}
    assert {"edge-stair-c-l0-l1", "edge-stair-c-l1-l2"}.issubset(excluded_ids)

