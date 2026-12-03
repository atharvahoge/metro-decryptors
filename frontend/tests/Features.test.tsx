import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';

const STATION = {
  id: 'synthetic-demo-station',
  code: 'SYN-01',
  name: 'ACCESS360 Synthetic Demo Station',
  city: 'Synthetic Metro Demo',
  provenance: 'SYNTHETIC_DEMO',
  is_synthetic_demo: true,
  disclaimer_text:
    'SYNTHETIC DEMONSTRATION DATA — NOT A PHYSICALLY SURVEYED PUNE METRO STATION.',
  graph_version: 2,
  assistance_guidance: 'Contact L1 Assistance Desk.',
  created_at: '2026-12-03T10:00:00Z',
  updated_at: '2026-12-03T10:00:00Z',
};

const GRAPH_FIXTURE = {
  station: STATION,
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
      id: 'node-corridor-l0',
      station_id: 'synthetic-demo-station',
      floor_id: 'floor-l0',
      node_type: 'CORRIDOR',
      display_name: 'East Corridor (L0)',
      indoor_x: 260,
      indoor_y: 200,
      description: 'Wide accessible corridor',
      landmark_instructions: null,
      accessibility_attributes: {},
      facility_asset_id: 'asset-ramp-b',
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
      indoor_x: 420,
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
      id: 'edge-corr-1',
      station_id: 'synthetic-demo-station',
      source_node_id: 'node-ent-east',
      target_node_id: 'node-corridor-l0',
      bidirectional: true,
      distance_m: 18,
      clear_width_m: 1.8,
      slope_percent: 1.0,
      is_step_free: true,
      surface_type: 'granite',
      surface_condition: 'GOOD',
      stairs_count: 0,
      step_count: 0,
      has_handrail: true,
      has_tactile_guidance: true,
      has_audible_guidance: true,
      is_well_lit: true,
      door_clear_width_m: 1.2,
      obstacle_notes: null,
      has_resting_seating: false,
      facility_asset_id: 'asset-ramp-b',
      provenance: 'SYNTHETIC_DEMO',
      verification_status: 'VERIFIED',
      surveyed_at: '2026-12-03T10:00:00Z',
    },
    {
      id: 'edge-lift-1',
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
      attributes: { cab_width_m: 1.6 },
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
    {
      id: 'asset-ramp-b',
      station_id: 'synthetic-demo-station',
      floor_id: 'floor-l0',
      name: 'Accessible Ramp B',
      facility_type: 'RAMP',
      attributes: { max_slope_percent: 7.5 },
      source_type: 'SYNTHETIC_DEMO',
      source_reference: 'SYN',
      verification_status: 'VERIFIED',
      verified_by: 'demo-verifier',
      verified_at: '2026-12-03T10:00:00Z',
      last_observed_at: '2026-12-03T10:00:00Z',
      ttl_hours: 720,
      freshness_status: 'STALE',
      operational_status: 'OPERATIONAL',
      combined_status: 'STALE',
      evidence_file_id: null,
      is_simulated_status: true,
    },
  ],
  coverage: {
    nodes_mapped: 3,
    pathways_mapped: 2,
    measured_pathways: 2,
    total_assets: 2,
    physically_surveyed_assets: 0,
    physically_surveyed_edges: 0,
    verified_assets: 2,
    unverified_assets: 0,
    synthetic_assets: 2,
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

const PROFILE_PRESETS = {
  presets: {
    WHEELCHAIR: {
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
  },
};

describe('ACCESS360 Extended Frontend Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, '', '/');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('supports floor switching, edge selection, pan/zoom, and inspector details in Station Explorer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/stations')) {
          return new Response(JSON.stringify([STATION]), { status: 200 });
        }
        if (url.includes('/stations/synthetic-demo-station/graph')) {
          return new Response(JSON.stringify(GRAPH_FIXTURE), { status: 200 });
        }
        if (url.includes('/incidents/public')) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (url.includes('/assets/') && url.endsWith('/history')) {
          return new Response(
            JSON.stringify({
              asset: GRAPH_FIXTURE.assets[1],
              transitions: [],
              verifications: [],
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      })
    );

    const user = userEvent.setup();
    window.history.pushState({}, '', '/explorer');
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: /Floor-Aware Station Pathway Explorer/i })
    ).toBeInTheDocument();

    // Floor switching (wait for async graph load)
    const l0Tab = await screen.findByRole('tab', { name: /L0: Street Level/i });
    await user.click(l0Tab);
    expect(l0Tab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/Vertical Connectors to Other Floors:/i)).toBeInTheDocument();

    // Select an edge directly via its accessible button
    const edgeBtn = screen.getByRole('button', {
      name: /Pathway edge-corr-1/i,
    });
    await user.click(edgeBtn);
    const inspector = screen.getByLabelText('Infrastructure Inspector');
    expect(inspector).toHaveTextContent(/Pathway Edge • edge-corr-1/i);
    expect(inspector).toHaveTextContent(/Width: 1.8m/i);
    expect(inspector).toHaveTextContent(/STALE \/ UNCERTAIN/i);

    // Zoom control updates percentage display
    await user.click(screen.getByRole('button', { name: /Zoom in station graph/i }));
    expect(screen.getByText('115%')).toBeInTheDocument();
  });

  it('displays alternative route switching, tradeoffs, and Why This Route transparency in Journey Planner', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/stations')) {
          return new Response(JSON.stringify([STATION]), { status: 200 });
        }
        if (url.includes('/stations/synthetic-demo-station/graph')) {
          return new Response(JSON.stringify(GRAPH_FIXTURE), { status: 200 });
        }
        if (url.endsWith('/profiles')) {
          return new Response(JSON.stringify(PROFILE_PRESETS), { status: 200 });
        }
        if (url.endsWith('/journeys/route') && init?.method === 'POST') {
          return new Response(
            JSON.stringify({
              session_id: 'rs-alt-test',
              graph_version: 2,
              needs_revalidation: false,
              revalidated: false,
              route: {
                station_id: 'synthetic-demo-station',
                station_name: 'ACCESS360 Synthetic Demo Station',
                is_synthetic_demo: true,
                disclaimer_text: STATION.disclaimer_text,
                origin_node_id: 'node-ent-east',
                destination_node_id: 'node-platform-1',
                graph_version: 2,
                calculated_at: '2026-12-03T10:05:00Z',
                latency_ms: 2.1,
                outcome: 'VERIFIED_ACCESSIBLE_FOUND',
                profile_applied: PROFILE_PRESETS.presets.WHEELCHAIR,
                constraints_applied: ['Step-free required: Yes', 'Min width: 0.9m'],
                primary_route: {
                  rank: 1,
                  node_ids: ['node-ent-east', 'node-platform-1'],
                  steps: [
                    {
                      edge_id: 'edge-lift-1',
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
                  tradeoff_summary: 'Shortest lift path',
                  warnings: [],
                },
                alternatives: [
                  {
                    rank: 2,
                    node_ids: ['node-ent-east', 'node-corridor-l0', 'node-platform-1'],
                    steps: [
                      {
                        edge_id: 'edge-corr-1',
                        from_node_id: 'node-ent-east',
                        from_node_name: 'Main East Street Entrance (L0)',
                        from_floor_id: 'floor-l0',
                        to_node_id: 'node-corridor-l0',
                        to_node_name: 'East Corridor (L0)',
                        to_floor_id: 'floor-l0',
                        node_type_to: 'CORRIDOR',
                        distance_m: 68,
                        clear_width_m: 1.8,
                        slope_percent: 6.5,
                        is_step_free: true,
                        stairs_count: 0,
                        has_tactile_guidance: true,
                        has_handrail: true,
                        has_audible_guidance: false,
                        is_well_lit: true,
                        landmark_instructions: null,
                        facility_asset_id: 'asset-ramp-b',
                        facility_name: 'Accessible Ramp B',
                        asset_combined_status: 'VERIFIED',
                        step_warnings: [],
                      },
                    ],
                    total_distance_m: 68,
                    estimated_effort_minutes: 1.5,
                    outcome: 'VERIFIED_ACCESSIBLE_FOUND',
                    cost_breakdown: {
                      distance_cost: 68,
                      slope_penalty: 5,
                      surface_penalty: 0,
                      stair_penalty: 0,
                      transfer_penalty: 0,
                      uncertainty_penalty: 0,
                      guidance_penalty: 0,
                      resting_bonus_applied: 0,
                      total_cost: 73,
                    },
                    verified_infrastructure_count: 1,
                    stale_infrastructure_count: 0,
                    unknown_infrastructure_count: 0,
                    reported_disruption_count: 0,
                    tradeoff_summary: 'Longer continuous ramp avoiding lift dependency.',
                    warnings: [],
                  },
                ],
                facilities_used: ['Lift A'],
                verified_infrastructure_count: 1,
                stale_infrastructure_count: 0,
                unknown_infrastructure_count: 0,
                reported_disruptions: [],
                why_selected: 'Selected Lift A with lowest composite cost (39).',
                limitations: [],
                excluded_edges: [
                  {
                    edge_id: 'edge-stairs-c',
                    source_node_id: 'node-ent-east',
                    target_node_id: 'node-platform-1',
                    facility_asset_id: 'asset-stairs-c',
                    reasons: ['Not step-free (stairs_count=18)'],
                  },
                ],
                blocking_diagnostic: null,
              },
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      })
    );

    const user = userEvent.setup();
    window.history.pushState({}, '', '/plan');
    render(<App />);

    await user.click(await screen.findByRole('button', { name: /Plan Accessible Route/i }));
    expect(await screen.findByRole('heading', { name: /Why This Route\?/i })).toBeInTheDocument();
    expect(screen.getByText(/edge-stairs-c/i)).toBeInTheDocument();

    // Switch to Alternative #1
    await user.click(screen.getByRole('button', { name: /Alternative #1 \(68m\)/i }));
    expect(screen.getByText(/Longer continuous ramp avoiding lift dependency\./i)).toBeInTheDocument();
  });

  it('handles incident submission, admin login + approval, AI unavailable + voice parsing, and caregiver live/revoked states', async () => {
    let resolvedCardRevoked = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/stations')) {
          return new Response(JSON.stringify([STATION]), { status: 200 });
        }
        if (url.includes('/stations/synthetic-demo-station/graph')) {
          return new Response(JSON.stringify(GRAPH_FIXTURE), { status: 200 });
        }
        if (url.endsWith('/ai/status')) {
          return new Response(
            JSON.stringify({
              ai_available: false,
              model: 'gemini-2.5-flash',
              mode: 'unavailable-no-api-key',
              note: 'GEMINI_API_KEY is not configured.',
            }),
            { status: 200 }
          );
        }
        if (url.endsWith('/incidents') && init?.method === 'POST') {
          return new Response(
            JSON.stringify({
              id: 'inc-new-1',
              station_id: 'synthetic-demo-station',
              asset_id: 'asset-lift-a',
              issue_type: 'LIFT_NOT_FUNCTIONING',
              description: 'Lift A stuck at L0',
              reporter_id: 'commuter-demo',
              reporter_role: 'PUBLIC',
              is_simulated: true,
              observed_at: '2026-12-03T10:00:00Z',
              created_at: '2026-12-03T10:00:00Z',
              updated_at: '2026-12-03T10:00:00Z',
              status: 'SUBMITTED',
              duplicate_of_id: null,
              corroboration_count: 1,
              independent_reporter_ids: ['commuter-demo'],
              conflict_with_report_id: null,
              evidence_file_id: null,
              reviewed_by: null,
              reviewed_at: null,
              review_notes: null,
              resolved_by: null,
              resolved_at: null,
              expires_at: null,
            }),
            { status: 200 }
          );
        }
        if (url.includes('/incidents/public')) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (url.endsWith('/auth/demo-login')) {
          return new Response(
            JSON.stringify({
              access_token: 'demo.token.sig',
              token_type: 'bearer',
              user: {
                id: 'demo-admin',
                email: 'admin@access360.local',
                display_name: 'Demo Station Admin',
                role: 'ADMIN',
                is_demo_user: true,
              },
            }),
            { status: 200 }
          );
        }
        if (url.includes('/incidents/queue')) {
          return new Response(
            JSON.stringify([
              {
                id: 'inc-new-1',
                station_id: 'synthetic-demo-station',
                asset_id: 'asset-lift-a',
                issue_type: 'LIFT_NOT_FUNCTIONING',
                description: 'Lift A stuck at L0',
                reporter_id: 'commuter-demo',
                reporter_role: 'PUBLIC',
                is_simulated: true,
                observed_at: '2026-12-03T10:00:00Z',
                created_at: '2026-12-03T10:00:00Z',
                updated_at: '2026-12-03T10:00:00Z',
                status: 'SUBMITTED',
                duplicate_of_id: null,
                corroboration_count: 1,
                independent_reporter_ids: ['commuter-demo'],
                conflict_with_report_id: null,
                evidence_file_id: null,
                reviewed_by: null,
                reviewed_at: null,
                review_notes: null,
                resolved_by: null,
                resolved_at: null,
                expires_at: null,
              },
            ]),
            { status: 200 }
          );
        }
        if (url.includes('/incidents/inc-new-1/review')) {
          return new Response(
            JSON.stringify({
              incident: {
                id: 'inc-new-1',
                station_id: 'synthetic-demo-station',
                asset_id: 'asset-lift-a',
                issue_type: 'LIFT_NOT_FUNCTIONING',
                description: 'Lift A stuck at L0',
                reporter_id: 'commuter-demo',
                reporter_role: 'PUBLIC',
                is_simulated: true,
                observed_at: '2026-12-03T10:00:00Z',
                created_at: '2026-12-03T10:00:00Z',
                updated_at: '2026-12-03T10:05:00Z',
                status: 'APPROVED',
                duplicate_of_id: null,
                corroboration_count: 1,
                independent_reporter_ids: ['commuter-demo'],
                conflict_with_report_id: null,
                evidence_file_id: null,
                reviewed_by: 'demo-admin',
                reviewed_at: '2026-12-03T10:05:00Z',
                review_notes: 'Confirmed',
                resolved_by: null,
                resolved_at: null,
                expires_at: null,
              },
              asset: GRAPH_FIXTURE.assets[0],
              new_graph_version: 3,
              affected_session_ids: [],
            }),
            { status: 200 }
          );
        }
        if (url.includes('/audit-logs') || url.includes('/surveys')) {
          return new Response(JSON.stringify(url.includes('/audit-logs') ? { logs: [] } : []), {
            status: 200,
          });
        }
        if (url.endsWith('/caregiver-cards/tok-1') && init?.method === 'DELETE') {
          resolvedCardRevoked = true;
          return new Response(
            JSON.stringify({
              token: 'tok-1',
              route_session_id: 'rs-1',
              station_id: 'synthetic-demo-station',
              label: 'Commute Card',
              revoked: true,
              expires_at: null,
              created_at: '2026-12-03T10:00:00Z',
            }),
            { status: 200 }
          );
        }
        if (url.endsWith('/caregiver-cards/tok-1')) {
          return new Response(
            JSON.stringify({
              card: {
                token: 'tok-1',
                route_session_id: 'rs-1',
                station_id: 'synthetic-demo-station',
                label: 'Commute Card',
                revoked: resolvedCardRevoked,
                expires_at: null,
                created_at: '2026-12-03T10:00:00Z',
              },
              station_name: 'ACCESS360 Synthetic Demo Station',
              is_synthetic_demo: true,
              disclaimer_text: STATION.disclaimer_text,
              assistance_guidance: 'Speak to L1 desk.',
              graph_version: 3,
              resolved_at: '2026-12-03T10:10:00Z',
              latest_route: {
                station_id: 'synthetic-demo-station',
                station_name: 'ACCESS360 Synthetic Demo Station',
                is_synthetic_demo: true,
                disclaimer_text: STATION.disclaimer_text,
                origin_node_id: 'node-ent-east',
                destination_node_id: 'node-platform-1',
                graph_version: 3,
                calculated_at: '2026-12-03T10:10:00Z',
                latency_ms: 1.0,
                outcome: 'VERIFIED_ACCESSIBLE_FOUND',
                profile_applied: PROFILE_PRESETS.presets.WHEELCHAIR,
                constraints_applied: [],
                primary_route: null,
                alternatives: [],
                facilities_used: [],
                verified_infrastructure_count: 1,
                stale_infrastructure_count: 0,
                unknown_infrastructure_count: 0,
                reported_disruptions: [],
                why_selected: 'Live state verified.',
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

    const user = userEvent.setup();
    window.history.pushState({}, '', '/report');
    render(<App />);

    // Incident reporting + observation timestamp + voice fallback
    expect(await screen.findByLabelText(/Observed Timestamp/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Voice Input/i }));
    expect(
      screen.getByText(/Browser speech recognition is unavailable/i)
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Description/i), 'Lift A stuck at L0');
    await user.click(screen.getByRole('button', { name: /Submit Accessibility Report/i }));
    expect(await screen.findByText(/Report Recorded \(inc-new-1\)/i)).toBeInTheDocument();

    // Admin console login + approve
    await user.click(screen.getAllByRole('link', { name: /Admin Console/i })[0]);
    await user.click(await screen.findByRole('button', { name: /Sign In \(Dev Demo Auth\)/i }));
    await user.click(await screen.findByRole('button', { name: /Approve Outage/i }));
    await waitFor(() => {
      expect(screen.getByText(/Incident inc-new-1 updated to APPROVED\. Graph v3\./i)).toBeInTheDocument();
    });

    // AI Assistant unavailable state + language html lang sync
    await user.click(screen.getAllByRole('link', { name: /AI Assist/i })[0]);
    expect(await screen.findByText(/AI Service Unavailable/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'हिं' }));
    expect(document.documentElement.lang).toBe('hi');
    await user.click(screen.getByRole('button', { name: 'EN' }));

    // Caregiver live card + revoke
    window.history.pushState({}, '', '/caregiver/tok-1');
    render(<App />);
    expect(await screen.findByText(/Commute Card/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Revoke Link/i }));
    expect(
      await screen.findByText(/This caregiver journey link has been revoked/i)
    ).toBeInTheDocument();
  });

  it('handles dashboard error retry and analytics disclosure rendering', async () => {
    let graphAttempts = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/stations')) {
          return new Response(JSON.stringify([STATION]), { status: 200 });
        }
        if (url.includes('/stations/synthetic-demo-station/graph')) {
          graphAttempts += 1;
          if (graphAttempts <= 2) {
            return new Response(JSON.stringify({ detail: 'Temporary backend error' }), {
              status: 500,
            });
          }
          return new Response(JSON.stringify(GRAPH_FIXTURE), { status: 200 });
        }
        if (url.includes('/incidents/public')) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (url.includes('/analytics/summary')) {
          return new Response(
            JSON.stringify({
              station_filter: 'synthetic-demo-station',
              contains_synthetic_demo_data: true,
              data_disclosure:
                'SIMULATED DATA: Metrics include synthetic demonstration records.',
              incidents: {
                total: 0,
                real_recorded_count: 0,
                simulated_count: 0,
                by_issue_type: {},
                by_status: {},
                frequently_failing_assets: [],
                avg_time_to_review_minutes: null,
                avg_time_to_resolution_minutes: null,
                metric_note: 'No incidents yet',
              },
              verification_coverage: {
                verified: 1,
                stale: 1,
                unverified: 0,
                reported_down: 0,
                confirmed_unavailable: 0,
              },
              survey_coverage: {
                measured_pathways: 2,
                pathways_mapped: 2,
                physically_surveyed_assets: 0,
              },
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      })
    );

    const user = userEvent.setup();
    render(<App />);
    const retryButtons = await screen.findAllByRole(
      'button',
      { name: /Retry/i },
      { timeout: 4000 }
    );
    await user.click(retryButtons[0]);
    expect(await screen.findByText(/Data Freshness & Field Survey Status/i)).toBeInTheDocument();

    await user.click(screen.getAllByRole('link', { name: /Analytics/i })[0]);
    expect(
      await screen.findByText(/SIMULATED DATA: Metrics include synthetic demonstration records\./i)
    ).toBeInTheDocument();
  });
});
