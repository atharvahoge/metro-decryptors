"""JSON, CSV, and GTFS-Pathways import/export helpers with strict validation."""

from __future__ import annotations

import csv
import io
import json
from typing import Any

from pydantic import BaseModel, Field
from pydantic import ValidationError as PydanticValidationError

from app.domain.enums import (
    DataProvenance,
    NodeType,
    SurfaceCondition,
    VerificationStatus,
)
from app.domain.exceptions import ValidationError
from app.domain.models import (
    FacilityAsset,
    InfrastructureNode,
    PathwayEdge,
    Station,
    StationFloor,
)


class StationGraphBundleSchema(BaseModel):
    station: Station
    floors: list[StationFloor] = Field(default_factory=list)
    assets: list[FacilityAsset] = Field(default_factory=list)
    nodes: list[InfrastructureNode] = Field(default_factory=list)
    edges: list[PathwayEdge] = Field(default_factory=list)


def export_station_json(
    *,
    station: Station,
    floors: list[StationFloor],
    assets: list[FacilityAsset],
    nodes: list[InfrastructureNode],
    edges: list[PathwayEdge],
) -> str:
    bundle = StationGraphBundleSchema(
        station=station,
        floors=floors,
        assets=assets,
        nodes=nodes,
        edges=edges,
    )
    return bundle.model_dump_json(indent=2)


def export_edges_csv(edges: list[PathwayEdge]) -> str:
    output = io.StringIO()
    fieldnames = [
        "id",
        "station_id",
        "source_node_id",
        "target_node_id",
        "bidirectional",
        "distance_m",
        "clear_width_m",
        "slope_percent",
        "is_step_free",
        "stairs_count",
        "has_handrail",
        "has_tactile_guidance",
        "has_audible_guidance",
        "is_well_lit",
        "door_clear_width_m",
        "has_resting_seating",
        "surface_type",
        "surface_condition",
        "facility_asset_id",
        "provenance",
        "verification_status",
    ]
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()
    for e in edges:
        writer.writerow(
            {
                "id": e.id,
                "station_id": e.station_id,
                "source_node_id": e.source_node_id,
                "target_node_id": e.target_node_id,
                "bidirectional": e.bidirectional,
                "distance_m": e.distance_m if e.distance_m is not None else "",
                "clear_width_m": e.clear_width_m if e.clear_width_m is not None else "",
                "slope_percent": e.slope_percent if e.slope_percent is not None else "",
                "is_step_free": "" if e.is_step_free is None else str(e.is_step_free).lower(),
                "stairs_count": e.stairs_count if e.stairs_count is not None else "",
                "has_handrail": "" if e.has_handrail is None else str(e.has_handrail).lower(),
                "has_tactile_guidance": (
                    "" if e.has_tactile_guidance is None else str(e.has_tactile_guidance).lower()
                ),
                "has_audible_guidance": (
                    "" if e.has_audible_guidance is None else str(e.has_audible_guidance).lower()
                ),
                "is_well_lit": "" if e.is_well_lit is None else str(e.is_well_lit).lower(),
                "door_clear_width_m": (
                    e.door_clear_width_m if e.door_clear_width_m is not None else ""
                ),
                "has_resting_seating": (
                    "" if e.has_resting_seating is None else str(e.has_resting_seating).lower()
                ),
                "surface_type": e.surface_type or "",
                "surface_condition": e.surface_condition.value,
                "facility_asset_id": e.facility_asset_id or "",
                "provenance": e.provenance.value,
                "verification_status": e.verification_status.value,
            }
        )
    return output.getvalue()


def _gtfs_pathway_mode(edge: PathwayEdge, node_map: dict[str, InfrastructureNode]) -> int:
    """Map ACCESS360 edge/nodes to GTFS pathway_mode integers."""
    src = node_map.get(edge.source_node_id)
    dst = node_map.get(edge.target_node_id)
    types = {src.node_type if src else None, dst.node_type if dst else None}
    if NodeType.LIFT in types:
        return 5  # elevator
    if NodeType.AUTOMATIC_GATE in types:
        return 6  # fare gate
    if NodeType.EXIT in types:
        return 7  # exit gate
    if edge.stairs_count and edge.stairs_count > 0:
        return 2  # stairs
    return 1  # walkway / ramp


def export_gtfs_pathways(
    *,
    nodes: list[InfrastructureNode],
    edges: list[PathwayEdge],
) -> dict[str, Any]:
    """Export GTFS-Pathways-compatible pathways.txt CSV plus explicit limitation notes."""
    node_map = {n.id: n for n in nodes}
    output = io.StringIO()
    fieldnames = [
        "pathway_id",
        "from_stop_id",
        "to_stop_id",
        "pathway_mode",
        "is_bidirectional",
        "length",
        "stair_count",
        "max_slope",
        "min_width",
    ]
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()
    for e in edges:
        writer.writerow(
            {
                "pathway_id": e.id,
                "from_stop_id": e.source_node_id,
                "to_stop_id": e.target_node_id,
                "pathway_mode": _gtfs_pathway_mode(e, node_map),
                "is_bidirectional": 1 if e.bidirectional else 0,
                "length": e.distance_m if e.distance_m is not None else "",
                "stair_count": e.stairs_count if e.stairs_count is not None else "",
                "max_slope": e.slope_percent if e.slope_percent is not None else "",
                "min_width": e.clear_width_m if e.clear_width_m is not None else "",
            }
        )
    return {
        "pathways_txt": output.getvalue(),
        "gtfs_limitations": (
            "GTFS-Pathways does not natively represent surface condition, tactile guidance, "
            "audible guidance, verification state, freshness TTL, or incident status. "
            "Use ACCESS360 JSON export for lossless archival."
        ),
    }


def parse_station_json_import(raw_json: str) -> StationGraphBundleSchema:
    try:
        data = json.loads(raw_json)
        return StationGraphBundleSchema.model_validate(data)
    except (json.JSONDecodeError, PydanticValidationError) as exc:
        raise ValidationError(f"Invalid station JSON payload: {exc}") from exc


def _parse_opt_float(raw: str | None) -> float | None:
    if raw is None or raw.strip() == "":
        return None
    return float(raw)


def _parse_opt_int(raw: str | None) -> int | None:
    if raw is None or raw.strip() == "":
        return None
    return int(raw)


def _parse_opt_bool(raw: str | None) -> bool | None:
    if raw is None or raw.strip() == "":
        return None
    val = raw.strip().lower()
    if val in ("true", "1", "yes"):
        return True
    if val in ("false", "0", "no"):
        return False
    raise ValidationError(f"Invalid boolean value '{raw}' in CSV import.")


def parse_edges_csv_import(raw_csv: str, station_id: str) -> list[PathwayEdge]:
    reader = csv.DictReader(io.StringIO(raw_csv))
    required_cols = {"id", "source_node_id", "target_node_id"}
    if not reader.fieldnames or not required_cols.issubset(set(reader.fieldnames)):
        raise ValidationError(
            "CSV must include headers: id, source_node_id, target_node_id."
        )

    edges: list[PathwayEdge] = []
    for idx, row in enumerate(reader, start=2):
        try:
            edge = PathwayEdge(
                id=row["id"].strip(),
                station_id=station_id,
                source_node_id=row["source_node_id"].strip(),
                target_node_id=row["target_node_id"].strip(),
                bidirectional=(
                    True
                    if row.get("bidirectional", "").strip() == ""
                    else bool(_parse_opt_bool(row.get("bidirectional")))
                ),
                distance_m=_parse_opt_float(row.get("distance_m")),
                clear_width_m=_parse_opt_float(row.get("clear_width_m")),
                slope_percent=_parse_opt_float(row.get("slope_percent")),
                is_step_free=_parse_opt_bool(row.get("is_step_free")),
                stairs_count=_parse_opt_int(row.get("stairs_count")),
                has_handrail=_parse_opt_bool(row.get("has_handrail")),
                has_tactile_guidance=_parse_opt_bool(row.get("has_tactile_guidance")),
                has_audible_guidance=_parse_opt_bool(row.get("has_audible_guidance")),
                is_well_lit=_parse_opt_bool(row.get("is_well_lit")),
                door_clear_width_m=_parse_opt_float(row.get("door_clear_width_m")),
                has_resting_seating=_parse_opt_bool(row.get("has_resting_seating")),
                surface_type=row.get("surface_type") or None,
                surface_condition=SurfaceCondition(
                    (row.get("surface_condition") or "UNKNOWN").strip()
                ),
                facility_asset_id=(row.get("facility_asset_id") or "").strip() or None,
                provenance=DataProvenance(
                    (row.get("provenance") or DataProvenance.EXTERNAL_IMPORT.value).strip()
                ),
                verification_status=VerificationStatus(
                    (row.get("verification_status") or VerificationStatus.UNVERIFIED.value).strip()
                ),
            )
            edges.append(edge)
        except Exception as exc:
            raise ValidationError(f"CSV row {idx} invalid: {exc}") from exc
    return edges


def parse_gtfs_pathways_import(raw_csv: str, station_id: str) -> list[PathwayEdge]:
    """Parse GTFS pathways.txt CSV into unverified EXTERNAL_IMPORT PathwayEdges.

    Unmapped accessibility measurements (surface, tactile, verification) stay UNKNOWN/UNVERIFIED.
    """
    reader = csv.DictReader(io.StringIO(raw_csv))
    required_cols = {"pathway_id", "from_stop_id", "to_stop_id", "pathway_mode"}
    if not reader.fieldnames or not required_cols.issubset(set(reader.fieldnames)):
        raise ValidationError(
            "GTFS pathways.txt must include headers: "
            "pathway_id, from_stop_id, to_stop_id, pathway_mode."
        )

    edges: list[PathwayEdge] = []
    for idx, row in enumerate(reader, start=2):
        try:
            mode = int(row["pathway_mode"].strip())
            stairs_count = _parse_opt_int(row.get("stair_count"))
            # GTFS pathway_mode: 1=walkway, 2=stairs, 3=moving sidewalk, 4=escalator,
            # 5=elevator, 6=fare gate, 7=exit gate
            if mode in (2, 4):
                is_step_free: bool | None = False
            elif mode in (1, 3, 5, 6, 7) and (stairs_count is None or stairs_count == 0):
                is_step_free = True
            else:
                is_step_free = None

            edges.append(
                PathwayEdge(
                    id=row["pathway_id"].strip(),
                    station_id=station_id,
                    source_node_id=row["from_stop_id"].strip(),
                    target_node_id=row["to_stop_id"].strip(),
                    bidirectional=(
                        True
                        if (row.get("is_bidirectional") or "").strip() == ""
                        else row["is_bidirectional"].strip() == "1"
                    ),
                    distance_m=_parse_opt_float(row.get("length")),
                    clear_width_m=_parse_opt_float(row.get("min_width")),
                    slope_percent=_parse_opt_float(row.get("max_slope")),
                    is_step_free=is_step_free,
                    stairs_count=stairs_count,
                    surface_condition=SurfaceCondition.UNKNOWN,
                    provenance=DataProvenance.EXTERNAL_IMPORT,
                    verification_status=VerificationStatus.UNVERIFIED,
                    source_reference="GTFS-Pathways import",
                )
            )
        except Exception as exc:
            raise ValidationError(f"GTFS pathways row {idx} invalid: {exc}") from exc
    return edges
