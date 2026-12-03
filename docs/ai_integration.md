# ACCESS360 — Gemini Assistive AI Integration

> **Strict Boundary:** Gemini is advisory only. It **never** writes verified station graph records, approves citizen incidents, marks facilities operational, or overrides deterministic NetworkX routing constraints. All core routing, station exploration, and manual incident reporting continue working normally when `GEMINI_API_KEY` is absent or unavailable.

---

## 1. SDK & Model Configuration

- **Official SDK:** `google-genai` (`>=1.0.0,<2.0.0`, verified on `google-genai==1.75.0`).
- **Client Initialization (`backend/app/ai/service.py`):**
  - Uses `google.genai.Client(api_key=..., http_options=types.HttpOptions(timeout=20_000, retry_options=...))`.
  - Uses `client.models.generate_content(...)` with `types.GenerateContentConfig(response_mime_type="application/json", response_schema=schema_cls, temperature=0.1)`.
- **Environment Variables (backend-only, never expose via `VITE_*`):**
  - `GEMINI_API_KEY`: Google AI Studio / Gemini API key (leave blank in local dev to test graceful `503` unavailable mode).
  - `GEMINI_MODEL`: Default `gemini-2.5-flash`.
  - `RATE_LIMIT_AI_PER_MINUTE`: Sliding-window per-IP limit for `POST /api/v1/ai/*` (default `30`).
  - `MAX_UPLOAD_BYTES`: Maximum signage image payload bytes (default `5242880` / 5 MiB).

---

## 2. API Endpoints & Pydantic Schemas (`backend/app/ai/schemas.py`)

All response schemas enforce `ConfigDict(extra="forbid")` so arbitrary unvalidated model keys are rejected.

### `GET /api/v1/ai/status`
Returns `{"ai_available": bool, "model": str, "mode": "gemini-live" | "unavailable-no-api-key", "note": str}`.

### `POST /api/v1/ai/extract-preferences`
- **Request (`ExtractPreferencesRequest`):** `{"text": str (3..1000), "language": "en" | "hi" | "mr"}`
- **Response (`ExtractedMobilityPreferences`):**
  - `mobility_profile`: `WHEELCHAIR | ELDERLY | LOW_VISION | STROLLER | CUSTOM`
  - `require_step_free`: `bool`
  - `min_clear_width_m`: `float | None` (`0.4..3.0`)
  - `max_slope_percent`: `float | None` (`0.0..30.0`)
  - `prefer_resting_points`, `prefer_tactile_guidance`, `prefer_handrails`, `prefer_well_lit`, `prefer_fewer_transfers`: `bool`
  - `language`: `en | hi | mr`
  - `clarification_requests`: `list[str]`
  - `interpretation_summary`: `str`
  - `requires_user_confirmation`: always forced `true` server-side
- **Router Mapping:** `ExtractedMobilityPreferences.to_profile_overrides()` maps directly into `POST /api/v1/journeys/route` `custom_overrides` after user confirmation.

### `POST /api/v1/ai/interpret-signage`
- **Request:** `multipart/form-data` (`file`: JPEG/PNG/WebP checked via MIME + magic bytes + size limit, `language`: `en|hi|mr`, `station_context`: optional `str`, truncated to 300 chars).
- **Response (`SignageInterpretation`):**
  - `recognized_text`, `possible_meaning`, `direction_instruction`: `str`
  - `referenced_facility`: `str | None`
  - `referenced_platform`: `str | None` (populated only if explicitly visible)
  - `confidence_level`: `HIGH | MEDIUM | LOW`
  - `ambiguity_warnings`: `list[str]`
  - `confirmation_prompt`: `str`
  - `requires_user_confirmation`: always forced `true`
  - `can_modify_verified_graph`: always forced `false`

### `POST /api/v1/ai/parse-voice-report`
- **Request (`ParseVoiceReportRequest`):** `{"transcript": str (3..2000), "language": "en" | "hi" | "mr"}`
- **Response (`ParsedVoiceReport`):**
  - `original_transcript`: always preserved verbatim from input (`transcript.strip()`)
  - `suggested_issue_type`: `IncidentIssueType`
  - `suggested_asset_hint`: `str | None`
  - `cleaned_description`: `str`
  - `language_detected`: `en | hi | mr`
  - `ambiguity_warnings`: `list[str]`
  - `requires_user_confirmation`: always forced `true`

### `POST /api/v1/ai/assist`
- **Request (`AssistRequest`):** `{"summary_context": str (3..4000), "language": "en" | "hi" | "mr"}`
- **Response (`MultilingualAssistanceResponse`):** `{"language": "en" | "hi" | "mr", "guidance_text": str, "safety_note": str}`

---

## 3. Error Handling & Fallback Behaviour

| Failure Condition | Retry Policy | HTTP Status | Behaviour |
|---|---|---|---|
| `GEMINI_API_KEY` missing | None | `503` | `ExternalServiceUnavailableError`; core routing/reporting unaffected |
| Invalid API key (`401`/`403`) | None | `503` | Sanitized `ExternalServiceUnavailableError` (key never logged/echoed) |
| Model unavailable (`404`) | None | `503` | Sanitized `ExternalServiceUnavailableError` |
| Upstream quota / rate limit (`429`) | None | `503` | Sanitized `ExternalServiceUnavailableError` |
| Local endpoint rate limit exceeded | None | `429` | `RateLimitExceededError` from `SlidingWindowRateLimiter` |
| Timeout (`20s`) or `5xx` server error | Max 1 retry | `503` | `ExternalServiceUnavailableError` after retry exhaustion |
| Bad input (`400`) or invalid JSON/schema | None | `422` | `ValidationError`; never returns fabricated fallback JSON |

---

## 4. Reproducible Evaluation Harness (`scripts/run_ai_eval.py`)

Fixture dataset: `data/ai_eval/eval_cases.json` (33 cases: 15 preference extraction across `en`/`hi`/`mr`, 10 voice reports across `en`/`hi`/`mr`, 5 signage guidance cases, 3 multilingual explanation cases).

```bash
# Validate fixture counts & structure offline (never claims live accuracy)
backend/.venv/Scripts/python.exe scripts/run_ai_eval.py --validate-fixtures

# Run live Gemini evaluation (requires GEMINI_API_KEY in .env; outputs SKIPPED_NO_GEMINI_API_KEY otherwise)
backend/.venv/Scripts/python.exe scripts/run_ai_eval.py
```

On Windows/macOS, live runs write `data/ai_eval/last_eval_report.json` with model name, timestamp, schema validity, expected match, ambiguity handling, confirmation enforcement, and failure classification.
