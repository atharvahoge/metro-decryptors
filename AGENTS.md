# AGENTS.md — ACCESS360 Engineering, Integrity & Collaboration Constitution

## Core Mission
ACCESS360 is an Accessibility Intelligence & Journey Planning Platform for public transportation. **Trust and physical accuracy take priority over visual appearance or optimistic routing.**

This is **one shared ACCESS360 codebase** maintained across three developer machines (Atharva, Vedant, Heet). **Inspect before editing. Never recreate the project, never build a parallel application, and always preserve working functionality.**

## Non-Negotiable Engineering Rules
1. **No Frontend-Only Simulations:** Every interactive control must connect to a real backend endpoint or clearly documented local persistence/fallback.
2. **Never Fabricate Physical Data:** Never invent station layouts, lift locations, dimensions, gradients, distances, GPS coordinates, survey dates, or authority confirmations. Unknown data must remain `UNKNOWN`.
3. **Explicit Synthetic Labelling:** Synthetic demonstration fixtures must be tagged `SYNTHETIC_DEMO` and visibly display `"SYNTHETIC DEMONSTRATION DATA — NOT A PHYSICALLY SURVEYED PUNE METRO STATION."`
4. **Hard Constraints Before Soft Preferences:** Routing must filter hard mobility constraints and `CONFIRMED_UNAVAILABLE` assets via NetworkX before Dijkstra preference ranking. A wheelchair route must never use stairs or violate width/gradient constraints.
5. **Unknown Critical Attributes:** Routing must never silently assume an unknown critical step-free, width, or gradient attribute is compliant.
6. **Separation of Verification, Freshness, and Operational State:** Never conflate `verification_status`, `freshness_status`, and `operational_status`. Missing timestamps are `EXPIRED_UNKNOWN`, never fresh.
7. **Incident Governance:** A single unverified citizen report (`REPORTED_DOWN`) must NEVER modify confirmed asset status or trigger automatic rerouting. Only authorized admin/verifier approvals inside a database transaction may update confirmed status and increment `graph_version`.
8. **Assistive AI Boundaries:** Gemini is strictly assistive. It must never independently approve infrastructure status, write verified graph records, or override routing constraints. Core routing and manual incident reporting must function when Gemini is unconfigured or unavailable.
9. **Secrets & Auth Hygiene:** Never expose `GEMINI_API_KEY` or Firebase service-account credentials in frontend code. Production (`APP_ENV=production`) must refuse to start if `AUTH_MODE=demo`. Never commit `.env` or credential JSON files.
10. **Honest Reporting & Testing:** Never weaken or delete assertions to pass tests, never fabricate metrics or repair times, and never claim an integration works unless genuinely implemented and verified.

## Collaborative Ownership & Branch Discipline
- **Respect File Ownership:** See `TEAM_OWNERSHIP_AND_INTEGRATION.md`.
  - **Atharva (Project & Core Integration Owner):** Core backend (`station/`, `routing/`, `verification/`, `incidents/`, `journeys/`, `analytics/`, `database/`, `alembic/`, `schemas/`), shared API contracts, and final merges.
  - **Vedant (Frontend Owner):** `frontend/` React UI, accessibility/WCAG, i18n, visual explorer, and frontend unit/E2E tests.
  - **Heet (AI & Cloud Integrations Owner):** `backend/app/ai/`, `backend/app/authentication/`, `backend/app/repositories/firestore_repo.py`, `backend/app/repositories/storage.py` (Firebase Storage), emulator/security tests.
- **Coordinate Shared Contracts:** Never unilaterally change `/api/v1` schemas, database models, or `.env.example` keys without coordinating with Atharva and updating `docs/api_documentation.md`.
- **Git Branch Discipline:** Develop on assigned feature branches (`feature/atharva-core`, `feature/vedant-frontend`, `feature/heet-ai-cloud`), merge into `integration` via Pull Request after passing tests, and never push unfinished work directly to `main`. Document integration changes in PRs and docs.

## Architecture Boundaries
- `backend/app/domain/`: Pure domain enums, models, and exceptions (no framework coupling).
- `backend/app/repositories/`: Repository interfaces (`interfaces.py`) with interchangeable `sqlite_repo.py` and `firestore_repo.py` adapters. Domain services must depend only on repository interfaces.
- `backend/app/routing/`: Deterministic NetworkX + Dijkstra accessibility routing engine (zero AI/network dependency).
- `backend/app/verification/`: Freshness TTL calculation, status derivation, and audit history.
- `backend/app/incidents/`: Incident submission, duplicate detection, independent corroboration, conflict flagging, transactional admin review, and expiry/restoration.
- `backend/app/ai/`: Official `google-genai` SDK integration with Pydantic structured schemas and graceful fallback.
- `frontend/src/`: Accessible React + TypeScript + Vite + Tailwind + Radix UI application targeting WCAG 2.2 AA with `en`/`hi`/`mr` translation dictionaries and offline last-route caching.

## Verification Commands
- Lint & type checks: `make lint`
- All unit & integration tests: `make test` (`make test-backend`, `make test-frontend`)
- Production frontend build: `make build`
- E2E browser tests: `make e2e`
