"""Preset and customizable mobility profile definitions."""

from __future__ import annotations

from app.domain.enums import MobilityProfileType
from app.domain.models import MobilityProfileConfig

PRESET_PROFILES: dict[MobilityProfileType, MobilityProfileConfig] = {
    MobilityProfileType.WHEELCHAIR: MobilityProfileConfig(
        profile_type=MobilityProfileType.WHEELCHAIR,
        require_step_free=True,
        min_clear_width_m=0.90,
        max_slope_percent=8.5,
        min_door_width_m=0.85,
        allow_unknown_critical=False,
        allow_stale_assets=True,
        exclude_poor_surface=True,
        prefer_resting_points=False,
        prefer_tactile_guidance=False,
        prefer_handrails=False,
        prefer_well_lit=False,
        prefer_fewer_transfers=True,
        max_stairs_allowed=0,
        weight_distance=1.0,
        weight_slope=3.0,
        weight_surface=1.5,
        weight_transfer=4.0,
        weight_stairs=100.0,
        weight_uncertainty=10.0,
        resting_point_bonus=1.0,
    ),
    MobilityProfileType.ELDERLY: MobilityProfileConfig(
        profile_type=MobilityProfileType.ELDERLY,
        require_step_free=False,
        min_clear_width_m=0.75,
        max_slope_percent=12.0,
        min_door_width_m=None,
        allow_unknown_critical=False,
        allow_stale_assets=True,
        exclude_poor_surface=True,
        prefer_resting_points=True,
        prefer_tactile_guidance=False,
        prefer_handrails=True,
        prefer_well_lit=True,
        prefer_fewer_transfers=True,
        max_stairs_allowed=25,
        weight_distance=1.8,
        weight_slope=3.0,
        weight_surface=2.0,
        weight_transfer=12.0,
        weight_stairs=25.0,
        weight_uncertainty=8.0,
        resting_point_bonus=8.0,
    ),
    MobilityProfileType.LOW_VISION: MobilityProfileConfig(
        profile_type=MobilityProfileType.LOW_VISION,
        require_step_free=False,
        min_clear_width_m=0.80,
        max_slope_percent=12.0,
        min_door_width_m=None,
        allow_unknown_critical=False,
        allow_stale_assets=True,
        exclude_poor_surface=True,
        prefer_resting_points=False,
        prefer_tactile_guidance=True,
        prefer_handrails=True,
        prefer_well_lit=True,
        prefer_fewer_transfers=True,
        max_stairs_allowed=30,
        weight_distance=1.0,
        weight_slope=1.5,
        weight_surface=1.5,
        weight_transfer=8.0,
        weight_stairs=6.0,
        weight_uncertainty=14.0,
        resting_point_bonus=1.0,
    ),
    MobilityProfileType.STROLLER: MobilityProfileConfig(
        profile_type=MobilityProfileType.STROLLER,
        require_step_free=True,
        min_clear_width_m=0.85,
        max_slope_percent=10.0,
        min_door_width_m=0.80,
        allow_unknown_critical=False,
        allow_stale_assets=True,
        exclude_poor_surface=False,
        prefer_resting_points=False,
        prefer_tactile_guidance=False,
        prefer_handrails=False,
        prefer_well_lit=False,
        prefer_fewer_transfers=True,
        max_stairs_allowed=0,
        weight_distance=1.0,
        weight_slope=2.0,
        weight_surface=1.2,
        weight_transfer=5.0,
        weight_stairs=100.0,
        weight_uncertainty=8.0,
        resting_point_bonus=1.0,
    ),
}


def get_profile_config(profile_type: MobilityProfileType) -> MobilityProfileConfig:
    if profile_type in PRESET_PROFILES:
        return PRESET_PROFILES[profile_type].model_copy(deep=True)
    return PRESET_PROFILES[MobilityProfileType.WHEELCHAIR].model_copy(
        update={"profile_type": MobilityProfileType.CUSTOM}
    )

