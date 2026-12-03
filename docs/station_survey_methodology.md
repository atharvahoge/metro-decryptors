# ACCESS360 — Station Survey Methodology

## Principles
1. **Never Invent Measurements:** Any unmeasured width, gradient, door opening, or lighting attribute must remain `null` (`UNKNOWN`).
2. **Indoor Coordinates Only:** Record floor-plan coordinates `(x, y)` relative to the floor layout rather than claiming indoor GPS precision.
3. **Evidence & Provenance:** Every `PHYSICALLY_SURVEYED` record must reference the surveyor identity, timestamp, and optional photographic evidence.

## 10-Point Field Survey Checklist
1. **Entrance Accessibility:** Step-free threshold height, curb ramp availability, clear entrance width, entrance signage.
2. **Ticketing & Gate Accessibility:** Accessible counter height, TVM reachability, wide accessible fare gate clear width (`>= 0.90 m` / wheelchair target).
3. **Corridor Dimensions:** Minimum clear width along the narrowest pinch point, overhead obstacles, surface material & condition.
4. **Path Width & Gradient:** Longitudinal slope (`%` or `1:N`) and cross-fall on ramps and sloped corridors.
5. **Stairs & Ramps:** Step count, riser consistency, bilateral handrails, landing depth, ramp edge protection.
6. **Lift Location & Dimensions:** Door clear width, cab depth/width, floor buttons & tactile/braille markings, current operational state.
7. **Platform Access:** Step-free path to platform, tactile warning strip along platform edge, waiting/resting seating.
8. **Exits:** Accessible egress routes and emergency/staffed exit gates.
9. **Resting & Assistance Facilities:** Benches/resting points interval, accessible restroom, staffed assistance desk location.
10. **Evidence, Survey Date & Verification:** Date-stamped photos, provenance tag, and verifier sign-off.

## GTFS-Pathways Mapping Note
ACCESS360 supports importing/exporting GTFS `pathways.txt` (`pathway_mode`, `is_bidirectional`, `length`, `stair_count`, `max_slope`, `min_width`). Fields such as `surface_condition`, `has_tactile_guidance`, `verification_status`, and `freshness_status` extend beyond standard GTFS-Pathways and are preserved in ACCESS360 JSON exports.

