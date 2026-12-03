# ACCESS360 — Common Master Prompt & Project Architecture Reference

> **Purpose:** Load this document alongside `AGENTS.md` into your Antigravity workspace before starting your individual module work. ACCESS360 is **one single integrated repository** shared by Atharva, Vedant, and Heet. Do not rebuild or create a separate application.

---

## 1. Project Identity
- **Name:** ACCESS360
- **Tagline:** Know Before You Go. Move With Confidence.
- **Category:** Accessibility Intelligence & Journey Planning Platform for public transportation.
- **Mission:** Build an accessibility intelligence layer for public transport that evaluates whether a complete station journey (`Street entrance → ticketing → gates → corridors → lifts/ramps/stairs → platform → exit`) is physically accessible, explains the reliability and freshness of infrastructure information, and responds safely to verified disruptions.

## 2. Problem Statement
Wheelchair users, elderly commuters, people with low vision, caregivers, and stroller commuters cannot rely on conventional shortest-path navigation because a map route may fail in physical reality when:
- Lifts are out of service or unverified.
- Pathways are undocumented or fail clear-width / gradient limits.
- Stairs block step-free travel.
- Facility information is stale or lacks inspection timestamps.
- No verified accessible alternative exists.

ACCESS360 models indoor station infrastructure as a multi-level directed pathway graph and performs **constraint-first, explainable journey planning** backed by evidence, verification, and transactional incident governance.

---

## 3. Core Technical Modules (22 Capabilities)
1. **Station Infrastructure Mapping:** Multi-level station graph with indoor layout coordinates `(indoor_x, indoor_y)` (not GPS).
2. **Multi-Floor Pathway Graphs:** `StationFloor` levels connected via vertical Lift, Ramp, and Stairs edges.
3. **Station Surveying & Evidence:** 10-point field survey checklist, surveyor/timestamp provenance, and validated image uploads (`data/uploads/` or Firebase Storage).
4. **Mobility-Specific Routing:** Preset & custom configs (`WHEELCHAIR`, `ELDERLY`, `LOW_VISION`, `STROLLER`, `CUSTOM`).
5. **Hard Accessibility Constraints:** Enforced via NetworkX filtering **before** Dijkstra ranking.
6. **Dijkstra Pathfinding:** Deterministic shortest-path over non-negative explainable composite weights.
7. **Alternative Route Generation:** Compliant `k`-shortest simple paths with explicit tradeoff summaries.
8. **Infrastructure Verification:** Independent `VERIFIED` / `UNVERIFIED` / `REJECTED` state with `VerificationRecord` history.
9. **Asset-Specific Freshness / TTL:** UTC-aware `FRESH` / `STALE` / `EXPIRED_UNKNOWN` derivation from `last_observed_at` + `ttl_hours`.
10. **Citizen Incident Reporting:** Validated issue submission (`LIFT_NOT_FUNCTIONING`, `RAMP_BLOCKED`, etc.) with optional evidence photos.
11. **Duplicate Detection & Corroboration:** Time-window + similarity duplicate linking; independent reporter tracking (same reporter cannot self-corroborate); conflict flagging.
12. **Administrative Approval:** Role-gated (`ADMIN` / `VERIFIER`) transactional approval, rejection, resolution, and overdue expiry with `AuditLog` and `StatusTransition`.
13. **Disruption-Aware Rerouting:** Approved status updates increment `station.graph_version`, flag affected `RouteSession`s, and emit Server-Sent Events (`/api/v1/stations/{id}/events`) with polling fallback.
14. **Explicit No-Accessible-Route Handling:** Returns `NO_VERIFIED_ACCESSIBLE_ROUTE` with blocking asset IDs, failed constraints, unknown data, and configurable staff-assistance guidance.
15. **Gemini Assistive AI:** Official `google-genai` SDK with strict Pydantic `response_schema` and graceful `503` unavailable fallback.
16. **English, Hindi & Marathi Assistance:** Static `en`/`hi`/`mr` UI dictionaries (`frontend/src/i18n/translations.ts`) plus multilingual AI route explanations.
17. **Voice-Based Incident Reporting:** Browser Web Speech API (`en-IN`/`hi-IN`/`mr-IN`) with manual text fallback and optional AI transcript parsing.
18. **Signage Interpretation:** Uploaded photo analysis via backend Gemini endpoint returning structured interpretation requiring explicit user confirmation; never mutates verified graph data.
19. **Caregiver Journey Cards:** Cryptographic share tokens (`POST /api/v1/caregiver-cards`) with expiry and revocation.
20. **Live QR Journey Updates:** Opening `/caregiver/:token` always revalidates live against the latest `station.graph_version` on the backend.
21. **Authority Analytics:** Aggregated incident counts, real timestamp-based review/resolution averages, asset reliability, verification coverage, and survey coverage with explicit `SIMULATED DATA` disclosures.
22. **Offline Caching:** `localStorage` cache (`offlineCache.ts`) for last route & graph with explicit `"POTENTIALLY STALE — LIVE FACILITY STATUS CANNOT BE VERIFIED"` disclosures when offline.

---

## 4. Non-Negotiable Accessibility & Safety Rules
- Hard accessibility constraints must be applied **before** route ranking.
- Soft preferences must **never** override hard constraints.
- A wheelchair route must **never** use prohibited stairs.
- Unknown critical infrastructure attributes must **never** silently be treated as compliant.
- A single citizen report must **never** automatically modify confirmed status (`CONFIRMED_UNAVAILABLE` or `verification_status`).
- An unverified report must **never** automatically cause rerouting or increment `graph_version`.
- Verification and freshness are separate dimensions (missing timestamps = `EXPIRED_UNKNOWN`, never fresh).
- Gemini **cannot** approve infrastructure status or override routing constraints.
- An unavailable Gemini service must **never** disable core routing or manual reporting.
- A journey with no verified accessible alternative must be explicitly returned as `NO_VERIFIED_ACCESSIBLE_ROUTE`.

---

## 5. Infrastructure States & Mobility Profiles

### Tri-Dimensional Asset Status
- **Verification:** `UNVERIFIED`, `VERIFIED`, `REJECTED`
- **Freshness:** `FRESH`, `STALE`, `EXPIRED_UNKNOWN`
- **Operational:** `OPERATIONAL`, `REPORTED_DOWN`, `CONFIRMED_UNAVAILABLE`, `UNKNOWN`
- **Derived Combined Display Status:** `VERIFIED`, `STALE`, `UNVERIFIED`, `REPORTED_DOWN`, `CONFIRMED_UNAVAILABLE`

### Mobility Profiles (`backend/app/routing/profiles.py`)
- **Wheelchair (`WHEELCHAIR`):** Step-free required (`max_stairs_allowed=0`), `min_clear_width_m=0.90`, `max_slope_percent=8.5`, `min_door_width_m=0.85`, excludes poor/hazardous surfaces, rejects unknown critical attributes.
- **Elderly (`ELDERLY`):** Prioritizes resting points (`prefer_resting_points=True`), handrails, fewer transfers, well-lit paths, lower distance/slope effort; heavily penalizes stairs.
- **Low Vision (`LOW_VISION`):** Prioritizes tactile guidance, handrails, well-lit paths, and penalizes uncertain/poorly documented transitions.
- **Stroller (`STROLLER`):** Step-free required (`max_stairs_allowed=0`), `min_clear_width_m=0.85`, `max_slope_percent=10.0`, `min_door_width_m=0.80`.

---

## 6. Technical Architecture & Actual Data Model
- **Frontend (`frontend/`):** React 18, TypeScript, Vite, Tailwind CSS, Radix UI (`@radix-ui/react-tabs`, `@radix-ui/react-switch`), TanStack Query, React Router, Recharts, `qrcode.react`, Vitest, React Testing Library, Playwright.
- **Backend (`backend/`):** Python 3.11, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, NetworkX, `google-genai`, `firebase-admin`, Pytest, Ruff.
- **Persistence Adapters (`backend/app/repositories/`):**
  - `sqlite_repo.py`: Default local SQLite + SQLAlchemy 2 adapter (`PERSISTENCE_BACKEND=sqlite`).
  - `firestore_repo.py`: Cloud Firestore + Firebase Storage adapter (`PERSISTENCE_BACKEND=firestore`).
- **Actual Domain Entities (`backend/app/domain/models/entities.py`):**
  `Station`, `StationFloor`, `InfrastructureNode`, `PathwayEdge`, `FacilityAsset`, `SurveyRecord`, `EvidenceFile`, `User` (`UserRole` enum), `MobilityProfileConfig`, `IncidentReport`, `IncidentCorroboration`, `VerificationRecord`, `StatusTransition`, `AuditLog`, `RouteSession`, `JourneyCard`.
  *(Note: Incident evidence attachments link via `evidence_file_id` on `IncidentReport` and `IncidentCorroboration` referencing `EvidenceFile` rather than a separate `IncidentEvidence` table.)*

---

## 7. Main Synthetic Demonstration Scenario
1. Generate a wheelchair route (`node-ent-east` → `node-platform-1`) → uses **Lift A** (`96.3m`).
2. Submit a simulated citizen Lift A outage report (`SUBMITTED`).
3. Confirm Lift A verification remains `VERIFIED` (displays `REPORTED_DOWN` warning only; `graph_version` unchanged; no reroute).
4. Admin signs in and approves Lift A outage (`CONFIRMED_UNAVAILABLE`).
5. `station.graph_version` increments and SSE notifies active session.
6. Route recalculates to **Accessible Ramp B** (`168m`).
7. Admin approves simulated Ramp B outage.
8. Engine returns `NO_VERIFIED_ACCESSIBLE_ROUTE` identifying Lift A & Ramp B as blockers and providing staff-assistance guidance.
9. Shorter Stairway C (`is_step_free=False`) is strictly excluded.
10. Opening `/caregiver/:token` revalidates live and displays the latest `NO_VERIFIED_ACCESSIBLE_ROUTE` state.

---

## 8. Data Integrity & AI Boundaries
- **Synthetic Data Disclosure:** `synthetic-demo-station` (`data/demo/synthetic_demo_station.json`) is explicitly tagged `SYNTHETIC_DEMO` with `"SYNTHETIC DEMONSTRATION DATA — NOT A PHYSICALLY SURVEYED PUNE METRO STATION."` Real station data must come only from validated field surveys or verified authority sources.
- **AI Limitations:** Gemini is strictly advisory. It must never write verified graph data or override deterministic NetworkX constraints.

---

## 9. Current Repository Baseline Status
- **Implemented & Verified:**
  - Core FastAPI backend, SQLite persistence + Alembic migrations (`0001_initial`), deterministic NetworkX routing engine, verification/freshness service, incident governance & SSE rerouting, station survey authoring & JSON/CSV/GTFS-Pathways import/export, caregiver cards, analytics, offline caching, and React frontend (`37/37` backend Pytest, `5/5` frontend Vitest, `2/2` Playwright Chromium E2E, `ruff`, `eslint`, `tsc --noEmit`, `vite build` passing).
- **Implemented with Local/Stub Verification Only (Requires External Credentials):**
  - **Gemini AI (`google-genai`):** Schema validation, user confirmation enforcement, signage non-mutation, and `503` unavailable fallback tested with mocked SDK client; live Gemini API execution requires `GEMINI_API_KEY`.
  - **Cloud Firestore, Firebase Auth & Firebase Storage:** Adapter implemented (`firestore_repo.py`, `storage.py`, `authentication/service.py`) and verified with an in-memory stub; live Firebase Emulator / GCP project verification requires Firebase credentials (`FIREBASE_PROJECT_ID`, `FIREBASE_CREDENTIALS_PATH`, `FIREBASE_STORAGE_BUCKET`, or `FIRESTORE_EMULATOR_HOST`).
- **Dependent on Physical Input:**
  - Real physically surveyed Pune Metro station datasets (`physically_surveyed_assets` is `0` on the synthetic fixture).

---

## 10. Development Philosophy
All three developers work inside **this single ACCESS360 repository** against the shared `/api/v1` contracts documented in `docs/api_documentation.md`. Do not create separate standalone apps or incompatible schemas.

