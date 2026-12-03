# ACCESS360 — Heet Delivery Summary (`feature/heet-ai-cloud`)

## 1. Branch & Baseline
- **Branch:** `feature/heet-ai-cloud` (branched from `integration` at `2c2e6bd`).
- **Scope:** Completed, hardened, and verified Gemini AI, Firebase Auth, Cloud Firestore adapter, Firebase Storage, security posture, evaluation harness, and documentation without modifying Atharva's core routing/domain/contract files or Vedant's frontend.

---

## 2. Files Added / Modified
- `backend/app/ai/schemas.py` — Enforced `ConfigDict(extra="forbid")`, added `to_profile_overrides()`, `SignageInterpretation.referenced_platform`, and `ParsedVoiceReport.original_transcript`.
- `backend/app/ai/service.py` — Added `HttpOptions` timeout (`20_000 ms`), bounded transient retries (`5xx`/timeout, 1 retry; zero retries on `400`/`401`/`403`/`404`/`429`/schema errors), sanitized error mapping, `<untrusted_input>` prompt-injection delimiters, and server-side safety invariants.
- `backend/app/authentication/service.py` — Added lazy `_ensure_firebase_app()`, `verify_id_token(..., check_revoked=True)`, explicit Firebase error handling (expired, revoked, disabled, invalid, cert fetch), `aud` verification, multi-claim role resolution (`role` / `roles`), and malformed demo token hardening.
- `backend/app/repositories/firestore_repo.py` — Added atomic `@firestore.transactional` `increment_graph_version`, full station cascade delete (preserving `audit_logs`), SQLite parity sorting, safe `created_at` datetime preservation, batched `mark_sessions_for_revalidation`, `limit <= 0` handling, and safe fallback upload path.
- `backend/app/repositories/storage.py` — Hardened `validate_upload_filename`, empty-file rejection, and `FirebaseEvidenceStorage` error handling (`ExternalServiceUnavailableError` / `NotFoundError`).
- `data/ai_eval/eval_cases.json` & `scripts/run_ai_eval.py` — Expanded to 33 structured evaluation cases (preference extraction, voice reports, signage guidance, multilingual explanations) with `--validate-fixtures` offline mode and explicit `SKIPPED_NO_GEMINI_API_KEY` handling.
- `backend/tests/test_ai.py` & `backend/tests/test_cloud_integrations.py` — Added comprehensive Gemini safety/retry/error/rate-limit tests and Firebase Auth / Firestore parity / Storage / gated Emulator tests.
- Docs: `docs/ai_integration.md`, `docs/firebase_integration.md`, `docs/cloud_security_review.md`, `docs/merge-requests/heet-shared-coordination.md`, `docs/heet_delivery.md`.

---

## 3. Verification Matrix & Distinction of Test Modes
| Category | Environment / Mode | Result | Notes |
|---|---|---|---|
| Backend Lint (`ruff check app tests ..\scripts\run_ai_eval.py`) | Local Windows Python 3.14 `.venv` | Passed | Verified after final edit |
| Full Backend Suite (`pytest -v`) | Mocked AI + SQLite + In-memory Firestore/Storage doubles | **53 passed, 1 skipped** (54 collected) | Zero weakened assertions |
| Live Firebase Emulator (`test_live_firestore_emulator_roundtrip`) | Requires `FIRESTORE_EMULATOR_HOST` + `firebase-tools` | **Skipped** | `firebase` CLI & emulator host not present |
| Live Gemini API & `run_ai_eval.py` | Requires `GEMINI_API_KEY` | **Skipped** (`SKIPPED_NO_GEMINI_API_KEY`) | `--validate-fixtures` verified 33 cases offline |
| Production GCP Firebase | Requires GCP project & service account | **Not Run** | No live credentials in workspace |
