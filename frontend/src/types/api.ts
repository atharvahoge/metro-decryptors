export type DataProvenance =
  | 'PHYSICALLY_SURVEYED'
  | 'AUTHORITY_PROVIDED'
  | 'EXTERNAL_IMPORT'
  | 'MANUAL_UNVERIFIED'
  | 'SYNTHETIC_DEMO';

export type VerificationStatus = 'UNVERIFIED' | 'VERIFIED' | 'REJECTED';
export type FreshnessStatus = 'FRESH' | 'STALE' | 'EXPIRED_UNKNOWN';
export type OperationalStatus =
  | 'OPERATIONAL'
  | 'REPORTED_DOWN'
  | 'CONFIRMED_UNAVAILABLE'
  | 'UNKNOWN';
export type CombinedAssetStatus =
  | 'VERIFIED'
  | 'STALE'
  | 'UNVERIFIED'
  | 'REPORTED_DOWN'
  | 'CONFIRMED_UNAVAILABLE';

export type MobilityProfileType =
  | 'WHEELCHAIR'
  | 'ELDERLY'
  | 'LOW_VISION'
  | 'STROLLER'
  | 'GENERAL'
  | 'CUSTOM';

export interface RecentJourneySummary {
  session_id: string;
  station_id: string;
  origin_node_id: string;
  destination_node_id: string;
  profile_type: MobilityProfileType;
  outcome: string;
  total_distance_m: number | null;
  graph_version: number;
  needs_revalidation: boolean;
  calculated_at: string;
}

export type RouteOutcomeType =
  | 'VERIFIED_ACCESSIBLE_FOUND'
  | 'ACCESSIBLE_WITH_UNCERTAINTY'
  | 'NO_VERIFIED_ACCESSIBLE_ROUTE';

export type IncidentIssueType =
  | 'LIFT_NOT_FUNCTIONING'
  | 'LIFT_OPERATIONAL'
  | 'RAMP_BLOCKED'
  | 'PATHWAY_OBSTRUCTION'
  | 'BROKEN_SURFACE'
  | 'ACCESS_GATE_OBSTRUCTION'
  | 'SIGNAGE_ISSUE'
  | 'OTHER_ACCESSIBILITY_ISSUE';

export type SupportedLanguage = 'en' | 'hi' | 'mr';

export interface Station {
  id: string;
  code: string;
  name: string;
  city: string;
  provenance: DataProvenance;
  is_synthetic_demo: boolean;
  disclaimer_text: string | null;
  graph_version: number;
  assistance_guidance: string;
  created_at: string;
  updated_at: string;
}

export interface StationFloor {
  id: string;
  station_id: string;
  level_order: number;
  name: string;
  elevation_m: number | null;
  description: string | null;
}

export interface InfrastructureNode {
  id: string;
  station_id: string;
  floor_id: string;
  node_type: string;
  display_name: string;
  indoor_x: number | null;
  indoor_y: number | null;
  description: string;
  landmark_instructions: string | null;
  accessibility_attributes: Record<string, unknown>;
  facility_asset_id: string | null;
  provenance: DataProvenance;
  verified: boolean;
  surveyed_at: string | null;
}

export interface PathwayEdge {
  id: string;
  station_id: string;
  source_node_id: string;
  target_node_id: string;
  bidirectional: boolean;
  distance_m: number | null;
  clear_width_m: number | null;
  slope_percent: number | null;
  is_step_free: boolean | null;
  surface_type: string | null;
  surface_condition: string;
  stairs_count: number | null;
  step_count: number | null;
  has_handrail: boolean | null;
  has_tactile_guidance: boolean | null;
  has_audible_guidance: boolean | null;
  is_well_lit: boolean | null;
  door_clear_width_m: number | null;
  obstacle_notes: string | null;
  has_resting_seating: boolean | null;
  facility_asset_id: string | null;
  provenance: DataProvenance;
  verification_status: VerificationStatus;
  surveyed_at: string | null;
}

export interface FacilityAsset {
  id: string;
  station_id: string;
  floor_id: string | null;
  name: string;
  facility_type: string;
  attributes: Record<string, unknown>;
  source_type: DataProvenance;
  source_reference: string | null;
  verification_status: VerificationStatus;
  verified_by: string | null;
  verified_at: string | null;
  last_observed_at: string | null;
  ttl_hours: number;
  freshness_status: FreshnessStatus;
  operational_status: OperationalStatus;
  combined_status: CombinedAssetStatus;
  evidence_file_id: string | null;
  is_simulated_status: boolean;
}

export interface GraphValidationReport {
  station_id: string;
  is_valid: boolean;
  errors: string[];
  warnings: string[];
  disconnected_node_ids: string[];
  missing_attribute_edges: string[];
  entrance_to_platform_reachable: boolean;
  step_free_reachable: boolean;
}

export interface StationGraphResponse {
  station: Station;
  floors: StationFloor[];
  nodes: InfrastructureNode[];
  edges: PathwayEdge[];
  assets: FacilityAsset[];
  coverage: {
    nodes_mapped: number;
    pathways_mapped: number;
    measured_pathways: number;
    total_assets: number;
    physically_surveyed_assets: number;
    physically_surveyed_edges: number;
    verified_assets: number;
    unverified_assets: number;
    synthetic_assets: number;
    last_actual_field_survey_at: string | null;
  };
  validation: GraphValidationReport;
  checklist_template: Array<{ key: string; label: string }>;
}

export interface MobilityProfileConfig {
  profile_type: MobilityProfileType;
  require_step_free: boolean;
  min_clear_width_m: number;
  max_slope_percent: number;
  min_door_width_m: number | null;
  allow_unknown_critical: boolean;
  allow_stale_assets: boolean;
  exclude_poor_surface: boolean;
  prefer_resting_points: boolean;
  prefer_tactile_guidance: boolean;
  prefer_handrails: boolean;
  prefer_well_lit: boolean;
  prefer_fewer_transfers: boolean;
  max_stairs_allowed: number | null;
}

export interface CostBreakdown {
  distance_cost: number;
  slope_penalty: number;
  surface_penalty: number;
  stair_penalty: number;
  transfer_penalty: number;
  uncertainty_penalty: number;
  guidance_penalty: number;
  resting_bonus_applied: number;
  total_cost: number;
}

export interface RouteStep {
  edge_id: string;
  from_node_id: string;
  from_node_name: string;
  from_floor_id: string;
  to_node_id: string;
  to_node_name: string;
  to_floor_id: string;
  node_type_to: string;
  distance_m: number | null;
  clear_width_m: number | null;
  slope_percent: number | null;
  is_step_free: boolean | null;
  stairs_count: number | null;
  has_tactile_guidance: boolean | null;
  has_handrail: boolean | null;
  has_audible_guidance: boolean | null;
  is_well_lit: boolean | null;
  landmark_instructions: string | null;
  facility_asset_id: string | null;
  facility_name: string | null;
  asset_combined_status: CombinedAssetStatus | null;
  step_warnings: string[];
}

export interface RouteAlternative {
  rank: number;
  node_ids: string[];
  steps: RouteStep[];
  total_distance_m: number | null;
  estimated_effort_minutes: number | null;
  outcome: RouteOutcomeType;
  cost_breakdown: CostBreakdown;
  verified_infrastructure_count: number;
  stale_infrastructure_count: number;
  unknown_infrastructure_count: number;
  reported_disruption_count: number;
  tradeoff_summary: string;
  warnings: string[];
}

export interface RouteResponse {
  station_id: string;
  station_name: string;
  is_synthetic_demo: boolean;
  disclaimer_text: string | null;
  origin_node_id: string;
  destination_node_id: string;
  graph_version: number;
  calculated_at: string;
  latency_ms: number;
  outcome: RouteOutcomeType;
  profile_applied: MobilityProfileConfig;
  constraints_applied: string[];
  primary_route: RouteAlternative | null;
  alternatives: RouteAlternative[];
  facilities_used: string[];
  verified_infrastructure_count: number;
  stale_infrastructure_count: number;
  unknown_infrastructure_count: number;
  reported_disruptions: string[];
  why_selected: string;
  limitations: string[];
  excluded_edges: Array<{
    edge_id: string;
    source_node_id: string;
    target_node_id: string;
    facility_asset_id: string | null;
    reasons: string[];
  }>;
  blocking_diagnostic: {
    blocking_assets: Array<{
      asset_id: string;
      name: string;
      facility_type: string;
      operational_status: string;
    }>;
    failed_constraints: string[];
    unknown_information: string[];
    assistance_guidance: string | null;
  } | null;
}

export interface JourneySessionResponse {
  session_id: string;
  graph_version: number;
  needs_revalidation: boolean;
  revalidated: boolean;
  route: RouteResponse;
}

export interface IncidentReport {
  id: string;
  station_id: string;
  asset_id: string;
  issue_type: IncidentIssueType;
  description: string;
  reporter_id: string;
  reporter_role: string;
  is_simulated: boolean;
  observed_at: string;
  created_at: string;
  updated_at: string;
  status: string;
  duplicate_of_id: string | null;
  corroboration_count: number;
  independent_reporter_ids: string[];
  conflict_with_report_id: string | null;
  evidence_file_id: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  expires_at: string | null;
}

export interface EvidenceFile {
  id: string;
  station_id: string | null;
  original_filename: string;
  stored_filename: string;
  content_type: string;
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
}

export interface User {
  id: string;
  email: string;
  display_name: string;
  role: 'PUBLIC' | 'SURVEYOR' | 'VERIFIER' | 'ADMIN';
  is_demo_user: boolean;
}

export interface JourneyCard {
  token: string;
  route_session_id: string;
  station_id: string;
  label: string;
  revoked: boolean;
  expires_at: string | null;
  created_at: string;
}

export interface ResolvedJourneyCardResponse {
  card: JourneyCard;
  station_name: string;
  is_synthetic_demo: boolean;
  disclaimer_text: string | null;
  assistance_guidance: string | null;
  latest_route: RouteResponse;
  graph_version: number;
  resolved_at: string;
}
