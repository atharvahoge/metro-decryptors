import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';

const MOCK_GRAPH = {
  station: {
    id: 'synthetic-demo-station',
    code: 'SYN-01',
    name: 'WayScout Synthetic Demo Station',
    city: 'Synthetic Metro Demo',
    provenance: 'SYNTHETIC_DEMO',
    is_synthetic_demo: true,
    disclaimer_text:
      'SYNTHETIC DEMONSTRATION DATA — NOT A PHYSICALLY SURVEYED PUNE METRO STATION.',
    graph_version: 1,
    assistance_guidance: 'Contact L1 Assistance Desk.',
    created_at: '2026-12-03T10:00:00Z',
    updated_at: '2026-12-03T10:00:00Z',
  },
  floors: [
    {
      id: 'floor-l0',
      station_id: 'synthetic-demo-station',
      level_order: 0,
      name: 'Street Level (L0)',
      elevation_m: 0,
      description: null,
    },
    {
      id: 'floor-l2',
      station_id: 'synthetic-demo-station',
      level_order: 2,
      name: 'Platform Level (L2)',
      elevation_m: 8.8,
      description: null,
    },
  ],
  nodes: [
    {
      id: 'node-ent-east',
      station_id: 'synthetic-demo-station',
      floor_id: 'floor-l0',
      node_type: 'ENTRANCE',
      display_name: 'Main East Street Entrance (L0)',
      indoor_x: 100,
      indoor_y: 200,
      description: 'Flush entrance',
      landmark_instructions: 'Tactile tile starts here',
      accessibility_attributes: {},
      facility_asset_id: 'asset-lift-a',
      provenance: 'SYNTHETIC_DEMO',
      verified: true,
      surveyed_at: '2026-12-03T10:00:00Z',
    },
    {
      id: 'node-platform-1',
      station_id: 'synthetic-demo-station',
      floor_id: 'floor-l2',
      node_type: 'PLATFORM',
      display_name: 'Platform 1 (L2)',
      indoor_x: 400,
      indoor_y: 200,
      description: 'Platform',
      landmark_instructions: null,
      accessibility_attributes: {},
      facility_asset_id: 'asset-lift-a',
      provenance: 'SYNTHETIC_DEMO',
      verified: true,
      surveyed_at: '2026-12-03T10:00:00Z',
    },
  ],
  edges: [
    {
      id: 'edge-1',
      station_id: 'synthetic-demo-station',
      source_node_id: 'node-ent-east',
      target_node_id: 'node-platform-1',
      bidirectional: true,
      distance_m: 35,
      clear_width_m: 1.6,
      slope_percent: 0,
      is_step_free: true,
      surface_type: 'granite',
      surface_condition: 'GOOD',
      stairs_count: 0,
      step_count: 0,
      has_handrail: true,
      has_tactile_guidance: true,
      has_audible_guidance: true,
      is_well_lit: true,
      door_clear_width_m: 1.1,
      obstacle_notes: null,
      has_resting_seating: false,
      facility_asset_id: 'asset-lift-a',
      provenance: 'SYNTHETIC_DEMO',
      verification_status: 'VERIFIED',
      surveyed_at: '2026-12-03T10:00:00Z',
    },
  ],
  assets: [
    {
      id: 'asset-lift-a',
      station_id: 'synthetic-demo-station',
      floor_id: 'floor-l0',
      name: 'Lift A',
      facility_type: 'LIFT',
      attributes: {},
      source_type: 'SYNTHETIC_DEMO',
      source_reference: 'SYN',
      verification_status: 'VERIFIED',
      verified_by: 'demo-verifier',
      verified_at: '2026-12-03T10:00:00Z',
      last_observed_at: '2026-12-03T10:00:00Z',
      ttl_hours: 24,
      freshness_status: 'FRESH',
      operational_status: 'OPERATIONAL',
      combined_status: 'VERIFIED',
      evidence_file_id: null,
      is_simulated_status: true,
    },
  ],
  coverage: {
    nodes_mapped: 2,
    pathways_mapped: 1,
    measured_pathways: 1,
    total_assets: 1,
    physically_surveyed_assets: 0,
    physically_surveyed_edges: 0,
    verified_assets: 1,
    unverified_assets: 0,
    synthetic_assets: 1,
    last_actual_field_survey_at: null,
  },
  validation: {
    station_id: 'synthetic-demo-station',
    is_valid: true,
    errors: [],
    warnings: [],
    disconnected_node_ids: [],
    missing_attribute_edges: [],
    entrance_to_platform_reachable: true,
    step_free_reachable: true,
  },
  checklist_template: [],
};

describe('WayScout Frontend Unit Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, '', '/');

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/stations')) {
          return new Response(JSON.stringify([MOCK_GRAPH.station]), { status: 200 });
        }
        if (url.includes('/stations/synthetic-demo-station/graph')) {
          return new Response(JSON.stringify(MOCK_GRAPH), { status: 200 });
        }
        if (url.includes('/incidents/public')) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (url.includes('/journeys/recent')) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (url.endsWith('/journeys/route') && init?.method === 'POST') {
          return new Response(
            JSON.stringify({
              session_id: 'rs-test-1',
              graph_version: 1,
              needs_revalidation: false,
              revalidated: false,
              route: {
                station_id: 'synthetic-demo-station',
                station_name: 'WayScout Synthetic Demo Station',
                is_synthetic_demo: true,
                disclaimer_text: MOCK_GRAPH.station.disclaimer_text,
                origin_node_id: 'node-ent-east',
                destination_node_id: 'node-platform-1',
                graph_version: 1,
                calculated_at: '2026-12-03T10:05:00Z',
                latency_ms: 1.5,
                outcome: 'VERIFIED_ACCESSIBLE_FOUND',
                profile_applied: {
                  profile_type: 'WHEELCHAIR',
                  require_step_free: true,
                  min_clear_width_m: 0.9,
                  max_slope_percent: 8.5,
                  min_door_width_m: 0.85,
                  allow_unknown_critical: false,
                  allow_stale_assets: true,
                  exclude_poor_surface: true,
                  prefer_resting_points: false,
                  prefer_tactile_guidance: false,
                  prefer_handrails: false,
                  prefer_well_lit: false,
                  prefer_fewer_transfers: true,
                  max_stairs_allowed: 0,
                },
                constraints_applied: ['Step-free required: Yes'],
                primary_route: {
                  rank: 1,
                  node_ids: ['node-ent-east', 'node-platform-1'],
                  steps: [
                    {
                      edge_id: 'edge-1',
                      from_node_id: 'node-ent-east',
                      from_node_name: 'Main East Street Entrance (L0)',
                      from_floor_id: 'floor-l0',
                      to_node_id: 'node-platform-1',
                      to_node_name: 'Platform 1 (L2)',
                      to_floor_id: 'floor-l2',
                      node_type_to: 'PLATFORM',
                      distance_m: 35,
                      clear_width_m: 1.6,
                      slope_percent: 0,
                      is_step_free: true,
                      stairs_count: 0,
                      has_tactile_guidance: true,
                      has_handrail: true,
                      has_audible_guidance: true,
                      is_well_lit: true,
                      landmark_instructions: null,
                      facility_asset_id: 'asset-lift-a',
                      facility_name: 'Lift A',
                      asset_combined_status: 'VERIFIED',
                      step_warnings: [],
                    },
                  ],
                  total_distance_m: 35,
                  estimated_effort_minutes: 0.7,
                  outcome: 'VERIFIED_ACCESSIBLE_FOUND',
                  cost_breakdown: {
                    distance_cost: 35,
                    slope_penalty: 0,
                    surface_penalty: 0,
                    stair_penalty: 0,
                    transfer_penalty: 4,
                    uncertainty_penalty: 0,
                    guidance_penalty: 0,
                    resting_bonus_applied: 0,
                    total_cost: 39,
                  },
                  verified_infrastructure_count: 1,
                  stale_infrastructure_count: 0,
                  unknown_infrastructure_count: 0,
                  reported_disruption_count: 0,
                  tradeoff_summary: 'Primary route',
                  warnings: [],
                },
                alternatives: [],
                facilities_used: ['Lift A'],
                verified_infrastructure_count: 1,
                stale_infrastructure_count: 0,
                unknown_infrastructure_count: 0,
                reported_disruptions: [],
                why_selected: 'Lowest explainable accessibility cost (39).',
                limitations: [],
                excluded_edges: [],
                blocking_diagnostic: null,
              },
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('40. renders dashboard with synthetic data disclosure and infrastructure summary', async () => {
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: /WayScout Synthetic Demo Station/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/SYNTHETIC DEMONSTRATION DATA/i)).toBeInTheDocument();
    expect(screen.getByText(/SIMULATED DATA/i)).toBeInTheDocument();
  });

  it('41 & 42. plans a wheelchair route in Journey Planner via backend API', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /WayScout Synthetic Demo Station/i });

    await user.click(screen.getAllByRole('link', { name: /Journey Planner/i })[0]);
    const planBtn = await screen.findByRole('button', { name: /Plan Accessible Route/i });
    await user.click(planBtn);

    await waitFor(() => {
      expect(screen.getByText(/Verified Accessible Route Found/i)).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Main East Street Entrance \(L0\) → Platform 1 \(L2\)/i)
    ).toBeInTheDocument();
  });

  it('supports multilingual UI switching (EN / HI / MR)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /WayScout Synthetic Demo Station/i });

    await user.click(screen.getByRole('button', { name: 'हिं' }));
    expect(screen.getAllByText(/सुगम मार्ग खोजें/i).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'मर' }));
    expect(screen.getAllByText(/सुलभ मार्ग शोधा/i).length).toBeGreaterThan(0);
  });

  it('43. renders explicit no-route blocker diagnostics and assistance guidance', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/stations')) {
          return new Response(JSON.stringify([MOCK_GRAPH.station]), { status: 200 });
        }
        if (url.includes('/stations/synthetic-demo-station/graph')) {
          return new Response(JSON.stringify(MOCK_GRAPH), { status: 200 });
        }
        if (url.endsWith('/journeys/route') && init?.method === 'POST') {
          return new Response(
            JSON.stringify({
              session_id: 'rs-no-route',
              graph_version: 3,
              needs_revalidation: false,
              revalidated: false,
              route: {
                station_id: 'synthetic-demo-station',
                station_name: 'WayScout Synthetic Demo Station',
                is_synthetic_demo: true,
                disclaimer_text: MOCK_GRAPH.station.disclaimer_text,
                origin_node_id: 'node-ent-east',
                destination_node_id: 'node-platform-1',
                graph_version: 3,
                calculated_at: '2026-12-03T10:10:00Z',
                latency_ms: 1.2,
                outcome: 'NO_VERIFIED_ACCESSIBLE_ROUTE',
                profile_applied: {
                  profile_type: 'WHEELCHAIR',
                  require_step_free: true,
                  min_clear_width_m: 0.9,
                  max_slope_percent: 8.5,
                  min_door_width_m: 0.85,
                  allow_unknown_critical: false,
                  allow_stale_assets: true,
                  exclude_poor_surface: true,
                  prefer_resting_points: false,
                  prefer_tactile_guidance: false,
                  prefer_handrails: false,
                  prefer_well_lit: false,
                  prefer_fewer_transfers: true,
                  max_stairs_allowed: 0,
                },
                constraints_applied: ['Step-free required: Yes'],
                primary_route: null,
                alternatives: [],
                facilities_used: [],
                verified_infrastructure_count: 0,
                stale_infrastructure_count: 0,
                unknown_infrastructure_count: 0,
                reported_disruptions: [],
                why_selected: 'No verified accessible route satisfies all hard constraints.',
                limitations: ['edge-lift-a-l0-l1: CONFIRMED_UNAVAILABLE'],
                excluded_edges: [],
                blocking_diagnostic: {
                  blocking_assets: [
                    {
                      asset_id: 'asset-lift-a',
                      name: 'Lift A',
                      facility_type: 'LIFT',
                      operational_status: 'CONFIRMED_UNAVAILABLE',
                    },
                  ],
                  failed_constraints: ['edge-lift-a-l0-l1: CONFIRMED_UNAVAILABLE'],
                  unknown_information: [],
                  assistance_guidance: 'Contact L1 Assistance Desk.',
                },
              },
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify([]), { status: 200 });
      })
    );

    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { name: /WayScout Synthetic Demo Station/i });
    await user.click(screen.getAllByRole('link', { name: /Journey Planner/i })[0]);
    await user.click(await screen.findByRole('button', { name: /Plan Accessible Route/i }));

    expect(await screen.findByText(/No Verified Accessible Alternative Found/i)).toBeInTheDocument();
    expect(screen.getByText(/Station Staff Assistance Guidance:/i)).toBeInTheDocument();
    expect(screen.getAllByText(/CONFIRMED_UNAVAILABLE/i).length).toBeGreaterThan(0);
  });

  it('discloses offline stale cache when navigator is offline', async () => {
    localStorage.setItem(
      'access360_last_route_cache_v1',
      JSON.stringify({
        cachedAt: '2026-12-03T10:00:00Z',
        session: {
          session_id: 'rs-cached',
          graph_version: 1,
          needs_revalidation: false,
          revalidated: false,
          route: {
            station_id: 'synthetic-demo-station',
            station_name: 'WayScout Synthetic Demo Station',
            is_synthetic_demo: true,
            disclaimer_text: MOCK_GRAPH.station.disclaimer_text,
            origin_node_id: 'node-ent-east',
            destination_node_id: 'node-platform-1',
            graph_version: 1,
            calculated_at: '2026-12-03T10:00:00Z',
            latency_ms: 1.1,
            outcome: 'VERIFIED_ACCESSIBLE_FOUND',
            profile_applied: {
              profile_type: 'WHEELCHAIR',
              require_step_free: true,
              min_clear_width_m: 0.9,
              max_slope_percent: 8.5,
              min_door_width_m: 0.85,
              allow_unknown_critical: false,
              allow_stale_assets: true,
              exclude_poor_surface: true,
              prefer_resting_points: false,
              prefer_tactile_guidance: false,
              prefer_handrails: false,
              prefer_well_lit: false,
              prefer_fewer_transfers: true,
              max_stairs_allowed: 0,
            },
            constraints_applied: [],
            primary_route: null,
            alternatives: [],
            facilities_used: [],
            verified_infrastructure_count: 0,
            stale_infrastructure_count: 0,
            unknown_infrastructure_count: 0,
            reported_disruptions: [],
            why_selected: 'Cached test route',
            limitations: [],
            excluded_edges: [],
            blocking_diagnostic: null,
          },
        },
      })
    );
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    window.history.pushState({}, '', '/plan');
    render(<App />);
    expect(
      await screen.findByText(/Offline Mode — Showing Cached Last Route/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Offline Cached Route — Potentially Stale/i)
    ).toBeInTheDocument();

    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });
});
