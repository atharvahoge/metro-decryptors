# Merge Request Proposal — Shared File Coordination (Heet → Atharva / Vedant)

This proposal documents optional shared-file improvements identified during Heet's AI & Cloud integration audit. **None of these shared files were modified on `feature/heet-ai-cloud`**, keeping Atharva's and Vedant's modules untouched.

---

## 1. Optional Shared Backend Improvements (For Atharva)

### A. `backend/app/dependencies.py` — Shared Firebase Admin Initializer
- **Observation:** `_get_firestore_clients()` initializes `firebase_admin` only when `PERSISTENCE_BACKEND=firestore`. To support `AUTH_MODE=firebase` alongside `PERSISTENCE_BACKEND=sqlite`, `AuthService._ensure_firebase_app()` now initializes `firebase_admin` lazily if `not firebase_admin._apps`.
- **Optional Cleanup:** Extract a single `_ensure_firebase_app(settings)` helper in `dependencies.py` if desired; current lazy initialization in `AuthService` is already idempotent and safe with `_get_firestore_clients()`.

### B. `backend/app/config.py` & `.env.example` — Optional AI Timeout & Auth Emulator Keys
- **Observation:** `GeminiAssistiveService` defaults to `DEFAULT_GEMINI_TIMEOUT_MS = 20_000` (readable via `getattr(settings, "gemini_timeout_ms", 20_000)`), and `firebase_admin` reads `FIREBASE_AUTH_EMULATOR_HOST` natively from the environment.
- **Optional Addition:** Add `GEMINI_TIMEOUT_MS=20000` and `FIREBASE_AUTH_EMULATOR_HOST=` to `Settings` and `.env.example` if configurable via `.env` is desired.

### C. `Makefile` — Cross-Platform Windows Note
- **Observation:** `Makefile` uses `/opt/homebrew/bin/python3.11` and `backend/.venv/bin/...`, whereas Windows contributors use `backend/.venv/Scripts/...`. No edit made to `Makefile`.

---

## 2. Optional Frontend Type Updates (For Vedant)

### `frontend/src/services/api.ts` — Optional New Advisory Fields
All existing `/api/v1/ai/*` response fields remain 100% backward-compatible. Two additive optional fields are now returned by the backend:
- `POST /api/v1/ai/interpret-signage`: adds `referenced_platform: string | null` (defaults to `null` when not explicitly visible on sign).
- `POST /api/v1/ai/parse-voice-report`: adds `original_transcript: string` (verbatim trimmed input transcript preserved alongside `cleaned_description`).

No breaking changes exist for existing frontend code.
