# ACCESS360 — AI & Cloud Integration Security Review

## 1. Threat Model & Untrusted Input Boundaries
ACCESS360 treats all of the following as **untrusted input**:
- Commuter natural-language mobility prompts (`/api/v1/ai/extract-preferences`).
- Speech-to-text transcripts (`/api/v1/ai/parse-voice-report`).
- Uploaded signage and incident photographs (`/api/v1/ai/interpret-signage`, `/api/v1/evidence/upload`).
- Gemini LLM responses (`response.text`).
- HTTP `Authorization` headers, token claims, and request parameters.

---

## 2. Security Controls Verified & Hardened

### A. Credential & Secret Hygiene
- `GEMINI_API_KEY` and `FIREBASE_CREDENTIALS_PATH` reside strictly in backend environment variables (`backend/app/config.py`) and are never exposed via `VITE_*` frontend variables.
- `.gitignore` excludes `.env`, `*.db`, `data/uploads/*`, and credential files.
- Error messages returned by `GeminiAssistiveService`, `AuthService`, and `FirebaseEvidenceStorage` are sanitized so API keys, upstream error payloads, and bucket internals are never echoed in HTTP `403`/`503` responses or warning logs.
- `Settings._validate_security_posture` refuses startup if `APP_ENV=production` and `AUTH_MODE=demo`.

### B. Authentication & Role Escalation Prevention (`backend/app/authentication/service.py`)
- Production authentication (`AUTH_MODE=firebase`) verifies signatures, expiration, revocation (`check_revoked=True`), disabled users, non-empty `uid`, and project `aud` via `firebase_admin.auth.verify_id_token`.
- User roles (`PUBLIC`, `SURVEYOR`, `VERIFIER`, `ADMIN`) are derived exclusively from verified server-side token claims; unknown/unrecognized claims default safely to `UserRole.PUBLIC`.
- Malformed or missing demo token fields raise `AuthorizationError` (`403`) rather than unhandled `500` errors.
- `POST /api/v1/auth/demo-login` is blocked whenever `APP_ENV=production` or `AUTH_MODE!=demo`.

### C. AI Output Validation & Prompt-Injection Containment (`backend/app/ai/`)
- **Strict Schemas:** All AI schemas (`ExtractedMobilityPreferences`, `SignageInterpretation`, `ParsedVoiceReport`, `MultilingualAssistanceResponse`) use `ConfigDict(extra="forbid")` to reject unexpected/injected JSON keys.
- **Prompt Delimiters:** User text, voice transcripts, route summaries, and `station_context` are wrapped in `<untrusted_input>` delimiters with explicit system rules to ignore embedded instructions.
- **Server-Side Authority Invariants:**
  - `requires_user_confirmation` is unconditionally forced `True` after model validation.
  - `SignageInterpretation.can_modify_verified_graph` is unconditionally forced `False`.
  - `ParsedVoiceReport.original_transcript` is overwritten with the validated verbatim input rather than trusting the model's echo.
  - Gemini has zero write access to `RepositoryBundle`, `VerificationService`, `IncidentService`, or `AccessibilityRoutingEngine`.

### D. File Upload & Cloud Storage Hardening (`backend/app/repositories/storage.py`)
- Uploads enforce an allowlist (`image/jpeg`, `image/png`, `image/webp`), `MAX_UPLOAD_BYTES` (5 MiB), and binary magic-byte signature verification (`validate_image_magic_bytes`).
- Server-generated flat filenames (`evd-<uuid>.<ext>`) and `validate_upload_filename` block path traversal (`..`, `/`, `\`, null bytes, dotfiles).
- Private evidence retrieval (`GET /api/v1/evidence/{file_id}`) requires staff roles (`ADMIN`, `VERIFIER`, `SURVEYOR`).
- `FirebaseEvidenceStorage` stores objects under `evidence/` with private bucket access (`allow read, write: if false` in Storage rules).

### E. Timeouts, Retries & Rate Limiting
- `GeminiAssistiveService` configures a `20_000 ms` HTTP timeout and limits transient retries (1 retry on timeout/`5xx`; zero retries on `400`/`401`/`403`/`404`/`429`/schema errors).
- Sliding-window rate limiters (`SlidingWindowRateLimiter`) protect `/api/v1/ai/*` (`RATE_LIMIT_AI_PER_MINUTE`), `/api/v1/incidents`, `/api/v1/evidence/upload`, and `/api/v1/caregiver-cards`.

---

## 3. Residual Risks & Recommendations
1. **In-Memory Rate Limiter Scope:** `SlidingWindowRateLimiter` stores per-IP windows in process memory; multi-worker/Cloud Run autoscaled deployments should front the API with Cloud Armor / Redis-backed rate limiting.
2. **Firestore Multi-Document Atomicity:** Core services execute read-after-write sequences inside `run_in_transaction`, so only `increment_graph_version` currently executes inside a native Firestore transaction. If multi-replica concurrent incident approvals occur at high volume on Firestore, refactor `IncidentService.review_incident` with Atharva into a strict reads-before-writes phase.
3. **Collection-Group Indexes:** Deploy `firestore.indexes.json` single-field collection-group index exemptions for `nodes.id` and `edges.id` before enabling `PERSISTENCE_BACKEND=firestore` in GCP.
4. **Live Credentials Pending:** Live Gemini (`GEMINI_API_KEY`) and Firebase Emulator (`firebase-tools`) runs were not executed in this workspace because credentials/CLI were not configured.
