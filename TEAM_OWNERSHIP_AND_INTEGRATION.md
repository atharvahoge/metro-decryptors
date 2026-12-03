# TEAM OWNERSHIP & INTEGRATION PLAN

ACCESS360 is developed collaboratively by **Atharva**, **Vedant**, and **Heet** in one shared GitHub repository.

---

## 1. Developer Ownership Matrix

### Atharva — Project Owner & Core Backend / Integration Lead
- **Authority:** Owner of shared backend contracts (`/api/v1` schemas, database models, migrations) and final `integration` / `main` merge approvals.
- **Primary Modules:**
  - `backend/app/domain/`, `backend/app/database/`, `backend/alembic/`
  - `backend/app/station/`, `backend/app/routing/`, `backend/app/verification/`
  - `backend/app/incidents/`, `backend/app/journeys/`, `backend/app/analytics/`
  - `backend/app/events/`, `backend/app/schemas/api.py`, `backend/app/repositories/sqlite_repo.py`
  - Core backend tests (`test_routing.py`, `test_verification.py`, `test_incidents.py`, `test_api_integration.py`)
  - Repository baseline, release integration, and documentation governance.

### Vedant — Frontend Owner
- **Primary Modules:**
  - `frontend/src/` (all pages, components, hooks, services, types, `i18n/translations.ts`, `offlineCache.ts`)
  - Dashboard, Journey Planner, Floor-Aware Indoor SVG Station Explorer, Infrastructure Inspector
  - Citizen Incident Reporting UI (voice + fallback), Admin Console UI, Authority Analytics UI, Gemini Assistive UI, Caregiver Card UI
  - Responsive desktop/tablet/mobile layouts, WCAG 2.2 AA accessibility refinement
  - Frontend tests (`frontend/tests/*.test.tsx` and `frontend/tests/e2e/*.spec.ts`).

### Heet — AI & Cloud Integrations Owner
- **Primary Modules:**
  - `backend/app/ai/` (`schemas.py`, `service.py`) and `data/ai_eval/` + `scripts/run_ai_eval.py`
  - `backend/app/authentication/service.py` (Firebase ID token verification & security hardening)
  - `backend/app/repositories/firestore_repo.py` and `backend/app/repositories/storage.py` (Cloud Firestore + Firebase Storage adapters)
  - `backend/tests/test_ai.py`, Firebase Emulator integration tests, and security/upload hardening reviews.

---

## 2. Shared Contract Coordination Rules
1. Any change to `backend/app/schemas/api.py`, `/api/v1` routes, `backend/app/domain/`, or `.env.example` **must be coordinated with Atharva** before merging to `integration`.
2. Every backend contract update must update `docs/api_documentation.md` and `frontend/src/types/api.ts` in sync.
3. No developer may push unreviewed or failing code directly to `main`.

---

## 3. Onboarding Instructions for Vedant and Heet

Follow these exact steps on your computer before starting your assigned feature work:

1. **Clone the shared repository and check out `integration`:**
   ```bash
   git clone https://github.com/atharvahoge/metro-decryptors.git
   cd metro-decryptors
   git checkout integration
   git pull origin integration
   ```
2. **Verify your baseline commit matches Atharva's latest `integration` SHA:**
   ```bash
   git log -1 --oneline
   ```
3. **Open the cloned repository folder in Antigravity.**
4. **Load the shared project instructions into your Antigravity workspace / conversation:**
   - Read [`AGENTS.md`](AGENTS.md)
   - Read [`ACCESS360_COMMON_MASTER_PROMPT.md`](ACCESS360_COMMON_MASTER_PROMPT.md)
   - Read [`docs/api_documentation.md`](docs/api_documentation.md) and [`GIT_WORKFLOW.md`](GIT_WORKFLOW.md)
5. **Configure your local environment (do not commit `.env`):**
   ```bash
   cp .env.example .env
   make install
   make migrate
   make seed
   make test
   ```
6. **Create your assigned feature branch from `integration` before making edits:**
   - Vedant: `git checkout -b feature/vedant-frontend`
   - Heet: `git checkout -b feature/heet-ai-cloud`
7. **Do not build a separate copy of ACCESS360** — develop strictly inside your assigned modules and submit Pull Requests into `integration`.

