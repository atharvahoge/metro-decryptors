# WayScout — API v1 Contract Reference

Platform: **WayScout** — Accessibility Intelligence & Journey Planning Platform (Metro Decryptors)  
Base URL: `http://localhost:8000/api/v1`  
Interactive Swagger UI: `http://localhost:8000/docs` | OpenAPI JSON: `http://localhost:8000/openapi.json`

---

## 1. Authentication & Error Format

### Authentication
- Public read, journey planning, caregiver resolution, and citizen reporting endpoints require no bearer token (rate-limited where applicable).
- Staff (`SURVEYOR`, `VERIFIER`, `ADMIN`) endpoints require `Authorization: Bearer <token>`.
- **Dev Demo Mode (`AUTH_MODE=demo`, `APP_ENV!=production`):** `POST /api/v1/auth/demo-login` returns an HMAC-signed development bearer token.
- **Production Mode (`AUTH_MODE=firebase`):** Server verifies Firebase ID tokens via `firebase_admin.auth.verify_id_token` and reads role claims server-side.

### Standard Error Shape
All domain errors return JSON `{"detail": "<message>"}`:
- `403 Forbidden`: Missing/invalid auth token or insufficient role.
- `404 Not Found`: Station, node, asset, incident, session, evidence, or caregiver card not found.
- `422 Unprocessable Entity`: Pydantic validation error, malformed graph, invalid upload magic bytes, negative route weight override, or revoked/expired caregiver card.
- `429 Too Many Requests`: Sliding-window rate limit exceeded (`RATE_LIMIT_INCIDENT_PER_MINUTE` / `RATE_LIMIT_AI_PER_MINUTE`).
- `503 Service Unavailable`: Optional external Gemini AI service unconfigured or unreachable (`ExternalServiceUnavailableError`).

---

## 2. System & Auth Endpoints
- `GET /api/v1/health` → `{"status":"ok","app_env":"development","persistence_backend":"sqlite","auth_mode":"demo","ai_available":false}`
- `POST /api/v1/auth/demo-login` (dev only) → `{"email":"admin@access360.local","password":"..."}` → `{"access_token":"demo...","token_type":"bearer","user":{...}}`
- `GET /api/v1/auth/me` (Bearer required) → `User`

---

## 3. Station, Survey & Evidence Endpoints
- `GET /api/v1/stations` → `Station[]`
- `GET /api/v1/stations/{station_id}` → `Station`
- `POST /api/v1/stations` (`ADMIN` | `SURVEYOR`) → upsert `Station`
- `GET /api/v1/stations/{station_id}/graph` → `StationGraphResponse` (`station`, `floors`, `nodes`, `edges`, `assets`, `coverage`, `validation`, `checklist_template`)
- `GET /api/v1/stations/{station_id}/floors` → `StationFloor[]`
- `POST /api/v1/stations/{station_id}/floors` (`ADMIN` | `SURVEYOR`) → upsert `StationFloor`
- `POST /api/v1/stations/{station_id}/nodes` (`ADMIN` | `SURVEYOR`) → upsert `InfrastructureNode`
- `POST /api/v1/stations/{station_id}/edges` (`ADMIN` | `SURVEYOR`) → upsert `PathwayEdge`
- `GET /api/v1/stations/{station_id}/surveys` → `SurveyRecord[]`
- `POST /api/v1/stations/{station_id}/surveys` (`ADMIN` | `SURVEYOR`) → record `SurveyRecord`
- `POST /api/v1/stations/{station_id}/validate` → `GraphValidationReport`
- `GET /api/v1/stations/{station_id}/export?format=json|csv|gtfs_pathways`
- `POST /api/v1/stations/{station_id}/import` (`ADMIN` | `SURVEYOR`) → `{"format":"json|csv|gtfs_pathways","payload":"..."}` → `GraphValidationReport`
- `POST /api/v1/evidence/upload` (multipart `file` + optional `station_id`; verifies MIME + JPEG/PNG/WebP magic bytes; rate-limited) → `EvidenceFile`
- `GET /api/v1/evidence/{file_id}` (`ADMIN` | `VERIFIER` | `SURVEYOR`) → raw image bytes

---

## 4. Routing, Journeys & SSE Live Events

### `GET /api/v1/profiles`
Returns preset `MobilityProfileConfig` definitions for `WHEELCHAIR`, `ELDERLY`, `LOW_VISION`, `STROLLER`, and `GENERAL`.

### `GET /api/v1/journeys/recent?station_id=synthetic-demo-station&limit=10`
Returns `RecentJourneySummary[]` for recently planned journey sessions persisted in the repository (`session_id`, `station_id`, `origin_node_id`, `destination_node_id`, `profile_type`, `outcome`, `total_distance_m`, `graph_version`, `needs_revalidation`, `calculated_at`).

### `POST /api/v1/journeys/route`
Example Request:
```json
{
  "station_id": "synthetic-demo-station",
  "origin_node_id": "node-ent-east",
  "destination_node_id": "node-platform-1",
  "profile_type": "WHEELCHAIR",
  "custom_overrides": {
    "require_step_free": true,
    "min_clear_width_m": 0.9,
    "max_slope_percent": 8.5,
    "allow_unknown_critical": false
  }
}
```
Response (`JourneySessionResponse`): includes `session_id`, `graph_version`, `needs_revalidation`, and `route` (`outcome`: `VERIFIED_ACCESSIBLE_FOUND` | `ACCESSIBLE_WITH_UNCERTAINTY` | `NO_VERIFIED_ACCESSIBLE_ROUTE`, `primary_route`, `alternatives`, `constraints_applied`, `excluded_edges`, `blocking_diagnostic`, `cost_breakdown`).

### Revalidation & SSE
- `GET /api/v1/journeys/{session_id}/status` → `{"session_id":"...","station_id":"...","session_graph_version":1,"current_graph_version":2,"needs_revalidation":true,"calculated_at":"..."}`
- `POST /api/v1/journeys/{session_id}/revalidate` → recalculates route against latest `graph_version`
- `GET /api/v1/stations/{station_id}/events` (`text/event-stream`) → emits `event: connected` and `event: graph_updated` with payload:
  ```json
  {
    "event_type": "graph_updated",
    "station_id": "synthetic-demo-station",
    "graph_version": 2,
    "affected_session_ids": ["rs-..."],
    "reason": "Approved status update on Lift A (Street - Concourse - Platform)",
    "is_simulated": true,
    "timestamp": "2026-12-03T10:30:00+00:00"
  }
  ```

---

## 5. Verification & Freshness Endpoints
- `GET /api/v1/stations/{station_id}/assets` → `FacilityAsset[]`
- `GET /api/v1/assets/{asset_id}` → `FacilityAsset`
- `GET /api/v1/assets/{asset_id}/history` → `{"asset":...,"transitions":[...],"verifications":[...]}`
- `POST /api/v1/assets/{asset_id}/verify` (`ADMIN` | `VERIFIER`) → updates verification & operational state, increments `graph_version`, emits SSE
- `PUT /api/v1/assets/{asset_id}/ttl` (`ADMIN`) → `{"ttl_hours": 24}`
- `POST /api/v1/stations/{station_id}/recalculate-freshness` (`ADMIN` | `VERIFIER`)
- `GET /api/v1/stations/{station_id}/verification-stats`

---

## 6. Citizen Reporting & Incident Governance Endpoints
- `POST /api/v1/incidents` (rate-limited):
  ```json
  {
    "station_id": "synthetic-demo-station",
    "asset_id": "asset-lift-a",
    "issue_type": "LIFT_NOT_FUNCTIONING",
    "description": "Lift A doors unresponsive at concourse level",
    "is_simulated": true
  }
  ```
- `GET /api/v1/incidents/public?station_id=...` → `PublicIncidentResponse[]` (redacts `reporter_id` and `independent_reporter_ids`)
- `GET /api/v1/incidents/queue?station_id=...` (`ADMIN` | `VERIFIER`) → `IncidentReport[]`
- `GET /api/v1/incidents/{incident_id}` → `IncidentReport`
- `POST /api/v1/incidents/{incident_id}/review` (`ADMIN` | `VERIFIER`) → `{"decision":"approve|reject","notes":"...","expires_in_hours":24}`
- `POST /api/v1/incidents/{incident_id}/resolve` (`ADMIN` | `VERIFIER`) → `{"expired":false,"notes":"..."}`
- `POST /api/v1/incidents/expire-overdue?station_id=...` (`ADMIN` | `VERIFIER`)

---

## 7. Caregiver Cards & Analytics Endpoints
- `POST /api/v1/caregiver-cards` (rate-limited) → `{"route_session_id":"rs-...","label":"Metro Trip","expires_in_hours":24}` → `JourneyCard`
- `GET /api/v1/caregiver-cards/{token}` → live revalidated `ResolvedJourneyCardResponse`
- `POST /api/v1/caregiver-cards/{token}/revalidate` → `ResolvedJourneyCardResponse`
- `DELETE /api/v1/caregiver-cards/{token}` → revokes card (`revoked=true`)
- `GET /api/v1/analytics/summary?station_id=...` → aggregated counts, real timestamp averages, `contains_synthetic_demo_data` disclosure
- `GET /api/v1/audit-logs?station_id=...&limit=100` (`ADMIN` | `VERIFIER`) → `{"logs":[...]}`

---

## 8. Gemini Assistive AI Endpoints (Advisory Only)
All `POST /api/v1/ai/*` endpoints are rate-limited and return `503` when `GEMINI_API_KEY` is unconfigured:
- `GET /api/v1/ai/status` → `{"ai_available":false,"model":"gemini-2.5-flash","mode":"unavailable-no-api-key","note":"..."}`
- `POST /api/v1/ai/extract-preferences` → `{"text":"...","language":"en|hi|mr"}` → `ExtractedMobilityPreferences` (`requires_user_confirmation=true`)
- `POST /api/v1/ai/interpret-signage` (multipart `file`, `language`, `station_context`) → `SignageInterpretation` (`requires_user_confirmation=true`, `can_modify_verified_graph=false`)
- `POST /api/v1/ai/parse-voice-report` → `{"transcript":"...","language":"en|hi|mr"}` → `ParsedVoiceReport`
- `POST /api/v1/ai/assist` → `{"summary_context":"...","language":"en|hi|mr"}` → `MultilingualAssistanceResponse`
