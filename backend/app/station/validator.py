"""Station graph integrity, connectivity, and completeness validator."""

from __future__ import annotations

import networkx as nx
from pydantic import BaseModel, Field

from app.domain.enums import DataProvenance, NodeType, VerificationStatus
from app.domain.models import (
    FacilityAsset,
    InfrastructureNode,
    PathwayEdge,
    StationFloor,
)


class GraphValidationReport(BaseModel):
    station_id: str
    is_valid: bool
    errors: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    disconnected_node_ids: list[str] = Field(default_factory=list)
    missing_attribute_edges: list[str] = Field(default_factory=list)
    entrance_to_platform_reachable: bool = False
    step_free_reachable: bool = False


def validate_station_graph(
    *,
    station_id: str,
    floors: list[StationFloor],
    nodes: list[InfrastructureNode],
    edges: list[PathwayEdge],
    assets: list[FacilityAsset],
) -> GraphValidationReport:
    errors: list[str] = []
    warnings: list[str] = []
    disconnected: list[str] = []
    missing_attr_edges: list[str] = []

    floor_ids = {f.id for f in floors}
    node_map = {n.id: n for n in nodes}
    asset_ids = {a.id for a in assets}

    if not floors:
        errors.append("Station has no floors defined.")
    if not nodes:
        errors.append("Station has no infrastructure nodes defined.")
    if not edges:
        errors.append("Station has no pathway edges defined.")

    for node in nodes:
        if node.floor_id not in floor_ids:
            errors.append(f"Node '{node.id}' references unknown floor '{node.floor_id}'.")
        if node.facility_asset_id and node.facility_asset_id not in asset_ids:
            errors.append(
                f"Node '{node.id}' references unknown asset '{node.facility_asset_id}'."
            )

    graph = nx.DiGraph()
    step_free_graph = nx.DiGraph()
    for node in nodes:
        graph.add_node(node.id)
        step_free_graph.add_node(node.id)

    for edge in edges:
        if edge.source_node_id not in node_map:
            errors.append(
                f"Edge '{edge.id}' references missing source node '{edge.source_node_id}'."
            )
            continue
        if edge.target_node_id not in node_map:
            errors.append(
                f"Edge '{edge.id}' references missing target node '{edge.target_node_id}'."
            )
            continue
        if edge.source_node_id == edge.target_node_id:
            warnings.append(f"Edge '{edge.id}' is a self-loop on node '{edge.source_node_id}'.")
        if edge.facility_asset_id and edge.facility_asset_id not in asset_ids:
            errors.append(
                f"Edge '{edge.id}' references unknown asset '{edge.facility_asset_id}'."
            )

        missing_fields: list[str] = []
        if edge.distance_m is None or edge.distance_m <= 0:
            missing_fields.append("distance_m")
        if edge.clear_width_m is None:
            missing_fields.append("clear_width_m")
        if edge.is_step_free is None:
            missing_fields.append("is_step_free")
        if edge.slope_percent is None:
            missing_fields.append("slope_percent")
        if missing_fields:
            missing_attr_edges.append(edge.id)
            warnings.append(
                f"Edge '{edge.id}' has unknown measurements: {', '.join(missing_fields)}."
            )

        graph.add_edge(edge.source_node_id, edge.target_node_id)
        if edge.bidirectional:
            graph.add_edge(edge.target_node_id, edge.source_node_id)

        if edge.is_step_free is True:
            step_free_graph.add_edge(edge.source_node_id, edge.target_node_id)
            if edge.bidirectional:
                step_free_graph.add_edge(edge.target_node_id, edge.source_node_id)

    if nodes:
        undirected = graph.to_undirected()
        components = list(nx.connected_components(undirected))
        if len(components) > 1:
            largest = max(components, key=len)
            for comp in components:
                if comp is not largest:
                    disconnected.extend(sorted(comp))
            warnings.append(
                f"Graph has {len(components)} disconnected components; "
                f"isolated nodes: {', '.join(disconnected)}."
            )

    entrances = [n.id for n in nodes if n.node_type == NodeType.ENTRANCE]
    platforms = [n.id for n in nodes if n.node_type == NodeType.PLATFORM]

    ent_to_plat = False
    step_free_plat = False
    if not entrances:
        warnings.append("Station has no ENTRANCE node.")
    if not platforms:
        warnings.append("Station has no PLATFORM node.")

    for ent in entrances:
        for plat in platforms:
            if nx.has_path(graph, ent, plat):
                ent_to_plat = True
            if nx.has_path(step_free_graph, ent, plat):
                step_free_plat = True

    if entrances and platforms and not ent_to_plat:
        errors.append("No connected path exists between any ENTRANCE and PLATFORM node.")

    return GraphValidationReport(
        station_id=station_id,
        is_valid=len(errors) == 0,
        errors=errors,
        warnings=warnings,
        disconnected_node_ids=disconnected,
        missing_attribute_edges=missing_attr_edges,
        entrance_to_platform_reachable=ent_to_plat,
        step_free_reachable=step_free_plat,
    )


def compute_coverage_metrics(
    nodes: list[InfrastructureNode],
    edges: list[PathwayEdge],
    assets: list[FacilityAsset],
    surveys_latest_at=None,
) -> dict:
    """Compute honest provenance & coverage counts.

    Never counts populated synthetic/manual records as physically surveyed.
    """
    measured_edges = sum(
        1
        for e in edges
        if e.distance_m is not None
        and e.clear_width_m is not None
        and e.is_step_free is not None
    )
    physically_surveyed_assets = sum(
        1 for a in assets if a.source_type == DataProvenance.PHYSICALLY_SURVEYED
    )
    physically_surveyed_edges = sum(
        1 for e in edges if e.provenance == DataProvenance.PHYSICALLY_SURVEYED
    )
    verified_assets = sum(
        1 for a in assets if a.verification_status == VerificationStatus.VERIFIED
    )
    unverified_assets = sum(
        1 for a in assets if a.verification_status == VerificationStatus.UNVERIFIED
    )
    synthetic_assets = sum(
        1 for a in assets if a.source_type == DataProvenance.SYNTHETIC_DEMO
    )
    return {
        "nodes_mapped": len(nodes),
        "pathways_mapped": len(edges),
        "measured_pathways": measured_edges,
        "total_assets": len(assets),
        "physically_surveyed_assets": physically_surveyed_assets,
        "physically_surveyed_edges": physically_surveyed_edges,
        "verified_assets": verified_assets,
        "unverified_assets": unverified_assets,
        "synthetic_assets": synthetic_assets,
        "last_actual_field_survey_at": (
            surveys_latest_at.isoformat() if surveys_latest_at else None
        ),
    }

