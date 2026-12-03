import type {
  EvidenceFile,
  FacilityAsset,
  GraphValidationReport,
  IncidentIssueType,
  IncidentReport,
  JourneyCard,
  JourneySessionResponse,
  MobilityProfileConfig,
  MobilityProfileType,
  RecentJourneySummary,
  ResolvedJourneyCardResponse,
  Station,
  StationGraphResponse,
  SupportedLanguage,
  User,
} from '../types/api';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

const AUTH_STORAGE_KEY = 'access360_auth_session';

export interface StoredAuthSession {
  access_token: string;
  user: User;
}

export function getStoredAuth(): StoredAuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredAuthSession) : null;
  } catch {
    return null;
  }
}

export function setStoredAuth(session: StoredAuthSession | null): void {
  if (!session) {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  } else {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const auth = getStoredAuth();
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (auth?.access_token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${auth.access_token}`);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      detail = data.detail || detail;
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(res.status, detail);
  }
  return (await res.json()) as T;
}

export const api = {
  health: () =>
    request<{
      status: string;
      app_env: string;
      persistence_backend: string;
      auth_mode: string;
      ai_available: boolean;
    }>('/health'),

  demoLogin: (email: string, password: string) =>
    request<{ access_token: string; token_type: string; user: User }>('/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  listStations: () => request<Station[]>('/stations'),

  getStationGraph: (stationId: string) =>
    request<StationGraphResponse>(`/stations/${encodeURIComponent(stationId)}/graph`),

  validateStation: (stationId: string) =>
    request<GraphValidationReport>(`/stations/${encodeURIComponent(stationId)}/validate`, {
      method: 'POST',
    }),

  exportStation: (stationId: string, format: 'json' | 'csv' | 'gtfs_pathways') =>
    request<Record<string, string>>(
      `/stations/${encodeURIComponent(stationId)}/export?format=${format}`
    ),

  importStation: (
    stationId: string,
    format: 'json' | 'csv' | 'gtfs_pathways',
    payload: string
  ) =>
    request<GraphValidationReport>(`/stations/${encodeURIComponent(stationId)}/import`, {
      method: 'POST',
      body: JSON.stringify({ format, payload }),
    }),

  upsertStation: (station: Record<string, unknown>) =>
    request<Station>('/stations', {
      method: 'POST',
      body: JSON.stringify(station),
    }),

  upsertFloor: (stationId: string, floor: Record<string, unknown>) =>
    request(`/stations/${encodeURIComponent(stationId)}/floors`, {
      method: 'POST',
      body: JSON.stringify(floor),
    }),

  upsertNode: (stationId: string, node: Record<string, unknown>) =>
    request(`/stations/${encodeURIComponent(stationId)}/nodes`, {
      method: 'POST',
      body: JSON.stringify(node),
    }),

  upsertEdge: (stationId: string, edge: Record<string, unknown>) =>
    request(`/stations/${encodeURIComponent(stationId)}/edges`, {
      method: 'POST',
      body: JSON.stringify(edge),
    }),

  createSurvey: (stationId: string, survey: Record<string, unknown>) =>
    request(`/stations/${encodeURIComponent(stationId)}/surveys`, {
      method: 'POST',
      body: JSON.stringify(survey),
    }),

  listSurveys: (stationId: string) =>
    request<Array<Record<string, unknown>>>(`/stations/${encodeURIComponent(stationId)}/surveys`),

  listProfiles: () =>
    request<{ presets: Record<string, MobilityProfileConfig> }>('/profiles'),

  planJourney: (body: {
    station_id: string;
    origin_node_id: string;
    destination_node_id: string;
    profile_type: MobilityProfileType;
    custom_overrides?: Partial<MobilityProfileConfig>;
  }) =>
    request<JourneySessionResponse>('/journeys/route', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getJourneyStatus: (sessionId: string) =>
    request<{
      session_id: string;
      station_id: string;
      session_graph_version: number;
      current_graph_version: number;
      needs_revalidation: boolean;
      calculated_at: string;
    }>(`/journeys/${encodeURIComponent(sessionId)}/status`),

  getRecentJourneys: (stationId = 'synthetic-demo-station', limit = 10) =>
    request<RecentJourneySummary[]>(
      `/journeys/recent?station_id=${encodeURIComponent(stationId)}&limit=${encodeURIComponent(String(limit))}`
    ),

  revalidateJourney: (sessionId: string) =>
    request<JourneySessionResponse>(`/journeys/${encodeURIComponent(sessionId)}/revalidate`, {
      method: 'POST',
    }),

  getAsset: (assetId: string) =>
    request<FacilityAsset>(`/assets/${encodeURIComponent(assetId)}`),

  getAssetHistory: (assetId: string) =>
    request<{
      asset: FacilityAsset;
      transitions: Array<{
        id: string;
        from_operational: string;
        to_operational: string;
        from_verification: string;
        to_verification: string;
        from_freshness: string;
        to_freshness: string;
        reason: string;
        actor_id: string;
        is_simulated: boolean;
        created_at: string;
      }>;
      verifications: Array<{
        id: string;
        verified_by: string;
        verification_status: string;
        operational_status: string;
        notes: string;
        verified_at: string;
      }>;
    }>(`/assets/${encodeURIComponent(assetId)}/history`),

  verifyAsset: (
    assetId: string,
    body: {
      verification_status: string;
      operational_status: string;
      source_type: string;
      notes: string;
    }
  ) =>
    request<{ asset: FacilityAsset; new_graph_version: number }>(
      `/assets/${encodeURIComponent(assetId)}/verify`,
      { method: 'POST', body: JSON.stringify(body) }
    ),

  updateAssetTtl: (assetId: string, ttl_hours: number) =>
    request<FacilityAsset>(`/assets/${encodeURIComponent(assetId)}/ttl`, {
      method: 'PUT',
      body: JSON.stringify({ ttl_hours }),
    }),

  recalculateFreshness: (stationId: string) =>
    request<FacilityAsset[]>(
      `/stations/${encodeURIComponent(stationId)}/recalculate-freshness`,
      { method: 'POST' }
    ),

  uploadEvidence: (file: File, stationId?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    if (stationId) fd.append('station_id', stationId);
    return request<EvidenceFile>('/evidence/upload', { method: 'POST', body: fd });
  },

  fetchEvidenceBlobUrl: async (fileId: string): Promise<string> => {
    const auth = getStoredAuth();
    const headers = new Headers();
    if (auth?.access_token) {
      headers.set('Authorization', `Bearer ${auth.access_token}`);
    }
    const res = await fetch(`${API_BASE_URL}/evidence/${encodeURIComponent(fileId)}`, {
      headers,
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const data = await res.json();
        detail = data.detail || detail;
      } catch {
        // ignore non-json
      }
      throw new ApiError(res.status, detail);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  submitIncident: (body: {
    station_id: string;
    asset_id: string;
    issue_type: IncidentIssueType;
    description: string;
    reporter_id?: string;
    observed_at?: string;
    evidence_file_id?: string;
    is_simulated?: boolean;
  }) =>
    request<IncidentReport>('/incidents', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listPublicIncidents: (stationId: string) =>
    request<IncidentReport[]>(`/incidents/public?station_id=${encodeURIComponent(stationId)}`),

  listAdminQueue: (stationId?: string) =>
    request<IncidentReport[]>(
      `/incidents/queue${stationId ? `?station_id=${encodeURIComponent(stationId)}` : ''}`
    ),

  reviewIncident: (
    incidentId: string,
    decision: 'approve' | 'reject',
    notes: string,
    expires_in_hours?: number
  ) =>
    request<{
      incident: IncidentReport;
      asset: FacilityAsset;
      new_graph_version: number | null;
      affected_session_ids: string[];
    }>(`/incidents/${encodeURIComponent(incidentId)}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, notes, expires_in_hours }),
    }),

  resolveIncident: (incidentId: string, notes: string) =>
    request<{
      incident: IncidentReport;
      asset: FacilityAsset;
      new_graph_version: number | null;
    }>(`/incidents/${encodeURIComponent(incidentId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ expired: false, notes }),
    }),

  expireOverdueIncidents: (stationId?: string) =>
    request<Array<{ incident: IncidentReport; asset: FacilityAsset }>>(
      `/incidents/expire-overdue${stationId ? `?station_id=${encodeURIComponent(stationId)}` : ''}`,
      { method: 'POST' }
    ),

  listAuditLogs: (stationId?: string) =>
    request<{
      logs: Array<{
        id: string;
        actor_id: string;
        actor_role: string;
        action: string;
        entity_type: string;
        entity_id: string;
        station_id: string | null;
        details: Record<string, unknown>;
        created_at: string;
      }>;
    }>(`/audit-logs${stationId ? `?station_id=${encodeURIComponent(stationId)}` : ''}`),

  createCaregiverCard: (route_session_id: string, label: string) =>
    request<JourneyCard>('/caregiver-cards', {
      method: 'POST',
      body: JSON.stringify({ route_session_id, label, expires_in_hours: 24 }),
    }),

  resolveCaregiverCard: (token: string) =>
    request<ResolvedJourneyCardResponse>(`/caregiver-cards/${encodeURIComponent(token)}`),

  revokeCaregiverCard: (token: string) =>
    request<JourneyCard>(`/caregiver-cards/${encodeURIComponent(token)}`, {
      method: 'DELETE',
    }),

  getAnalyticsSummary: (stationId?: string) =>
    request<{
      station_filter: string | null;
      contains_synthetic_demo_data: boolean;
      data_disclosure: string;
      incidents: {
        total: number;
        real_recorded_count: number;
        simulated_count: number;
        by_issue_type: Record<string, number>;
        by_status: Record<string, number>;
        frequently_failing_assets: Array<{
          asset_id: string;
          asset_name: string;
          incident_count: number;
        }>;
        avg_time_to_review_minutes: number | null;
        avg_time_to_resolution_minutes: number | null;
        metric_note: string;
      };
      verification_coverage: Record<string, number>;
      survey_coverage: Record<string, number>;
    }>(`/analytics/summary${stationId ? `?station_id=${encodeURIComponent(stationId)}` : ''}`),

  aiStatus: () =>
    request<{ ai_available: boolean; model: string; mode: string; note: string }>('/ai/status'),

  aiExtractPreferences: (text: string, language: SupportedLanguage) =>
    request<{
      mobility_profile: MobilityProfileType;
      require_step_free: boolean;
      min_clear_width_m: number | null;
      max_slope_percent: number | null;
      prefer_resting_points: boolean;
      prefer_tactile_guidance: boolean;
      prefer_handrails: boolean;
      prefer_well_lit: boolean;
      prefer_fewer_transfers: boolean;
      language: SupportedLanguage;
      clarification_requests: string[];
      interpretation_summary: string;
      requires_user_confirmation: boolean;
    }>('/ai/extract-preferences', {
      method: 'POST',
      body: JSON.stringify({ text, language }),
    }),

  aiInterpretSignage: (file: File, language: SupportedLanguage, stationContext: string) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('language', language);
    fd.append('station_context', stationContext);
    return request<{
      recognized_text: string;
      possible_meaning: string;
      direction_instruction: string;
      referenced_facility: string | null;
      referenced_platform?: string | null;
      confidence_level: 'HIGH' | 'MEDIUM' | 'LOW';
      ambiguity_warnings: string[];
      confirmation_prompt: string;
      requires_user_confirmation: boolean;
      can_modify_verified_graph: boolean;
    }>('/ai/interpret-signage', { method: 'POST', body: fd });
  },

  aiParseVoiceReport: (transcript: string, language: SupportedLanguage) =>
    request<{
      suggested_issue_type: IncidentIssueType;
      suggested_asset_hint: string | null;
      cleaned_description: string;
      original_transcript?: string;
      language_detected: SupportedLanguage;
      ambiguity_warnings: string[];
      requires_user_confirmation: boolean;
    }>('/ai/parse-voice-report', {
      method: 'POST',
      body: JSON.stringify({ transcript, language }),
    }),

  aiAssist: (summary_context: string, language: SupportedLanguage) =>
    request<{ language: SupportedLanguage; guidance_text: string; safety_note: string }>(
      '/ai/assist',
      { method: 'POST', body: JSON.stringify({ summary_context, language }) }
    ),
};

