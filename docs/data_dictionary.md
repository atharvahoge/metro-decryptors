# ACCESS360 — Data Dictionary

## Core Entities

### `Station`
| Field | Type | Description |
|---|---|---|
| `id` | `str` (PK) | Stable station identifier (e.g. `synthetic-demo-station`) |
| `code` | `str` | Short station code |
| `name` | `str` | Display name |
| `city` | `str` | City / transit network label |
| `provenance` | `DataProvenance` | `PHYSICALLY_SURVEYED`, `AUTHORITY_PROVIDED`, `EXTERNAL_IMPORT`, `MANUAL_UNVERIFIED`, `SYNTHETIC_DEMO` |
| `is_synthetic_demo` | `bool` | Explicit flag distinguishing demonstration fixtures from real stations |
| `disclaimer_text` | `str \| null` | Mandatory disclosure banner (e.g. synthetic demo label) |
| `graph_version` | `int` | Monotonic version incremented on every approved graph/status mutation |
| `assistance_guidance` | `str` | Configurable staff-assistance guidance (never fabricated phone numbers) |

### `StationFloor`
| Field | Type | Description |
|---|---|---|
| `id` | `str` (PK) | Floor identifier |
| `station_id` | `str` (FK) | Parent station |
| `level_order` | `int` | Vertical ordering (`0` = street, `1` = concourse, `2` = platform) |
| `name` | `str` | Floor label |
| `elevation_m` | `float \| null` | Relative elevation in meters if surveyed |

### `InfrastructureNode`
Indoor coordinates `(indoor_x, indoor_y)` represent a floor-plan coordinate system, **not** GPS coordinates.
- `node_type`: `ENTRANCE`, `EXIT`, `TICKETING_COUNTER`, `TICKET_VENDING_MACHINE`, `AUTOMATIC_GATE`, `CORRIDOR`, `LIFT`, `LIFT_LOBBY`, `RAMP`, `STAIRS`, `LANDING`, `PLATFORM`, `WAITING_AREA`, `RESTING_POINT`, `ACCESSIBLE_RESTROOM`, `ASSISTANCE_DESK`, `TRAIN_BOARDING_POINT`.
- Includes `landmark_instructions`, `accessibility_attributes` (JSON), `facility_asset_id`, `provenance`, and timestamps.

### `PathwayEdge`
Directed or bidirectional edge between two `InfrastructureNode`s.
- Measurements (`null` = `UNKNOWN`, never fabricated): `distance_m`, `clear_width_m`, `slope_percent`, `door_clear_width_m`, `stairs_count`, `step_count`.
- Booleans (`null` = `UNKNOWN`): `is_step_free`, `has_handrail`, `has_tactile_guidance`, `has_audible_guidance`, `is_well_lit`, `has_resting_seating`.
- `surface_type`, `surface_condition` (`GOOD`, `FAIR`, `POOR`, `HAZARDOUS`, `UNKNOWN`), `obstacle_notes`.
- `facility_asset_id` (links to lift/ramp/gate/corridor asset status), `provenance`, `surveyed_at`.

### `FacilityAsset` (Verification + Freshness + Operational State)
- `verification_status`: `UNVERIFIED`, `VERIFIED`, `REJECTED`
- `freshness_status`: `FRESH`, `STALE`, `EXPIRED_UNKNOWN` (computed from `last_observed_at` + `ttl_hours`)
- `operational_status`: `OPERATIONAL`, `REPORTED_DOWN`, `CONFIRMED_UNAVAILABLE`, `UNKNOWN`
- `combined_status`: Derived enum (`VERIFIED`, `STALE`, `UNVERIFIED`, `REPORTED_DOWN`, `CONFIRMED_UNAVAILABLE`)
- Provenance: `source_type`, `source_reference`, `verified_by`, `verified_at`, `last_observed_at`, `ttl_hours`, `evidence_file_id`.

### `IncidentReport`
- `status`: `SUBMITTED`, `DUPLICATE_FLAGGED`, `CORROBORATED`, `IN_REVIEW`, `APPROVED`, `REJECTED`, `RESOLVED`, `EXPIRED`
- Tracks `duplicate_of_id`, `corroboration_count`, `independent_reporter_ids`, `conflict_with_report_id`, `evidence_file_id`, `observed_at`, `reviewed_by`, `reviewed_at`, `resolved_at`, `expires_at`.

