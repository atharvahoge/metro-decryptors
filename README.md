# WayScout — Accessibility Intelligence & Journey Planning Platform

**Know Before You Go. Move With Confidence.**  
*Built by Team Metro Decryptors*

WayScout is a full-stack public transit accessibility intelligence and journey planning platform that maps indoor station pathways (street entrance → ticketing → gates → corridors → lifts/ramps/stairs → platform → exit), tracks verification and freshness separately, enforces hard mobility constraints before soft preferences, and handles approved infrastructure disruptions with live journey revalidation.

> **Important Data Disclosure:** The built-in demonstration dataset (`synthetic-demo-station`) is explicitly labelled:
> **SYNTHETIC DEMONSTRATION DATA — NOT A PHYSICALLY SURVEYED PUNE METRO STATION.**

## Stack
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Radix UI, TanStack Query, React Router, Zod, Recharts, `qrcode.react`, Vitest, Playwright.
- **Backend:** Python 3.11, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, NetworkX, Google Gen AI SDK (`google-genai`), Firebase Admin SDK (`firebase-admin`), Pytest, Ruff.
- **Persistence:** Repository abstraction supporting local **SQLite** (default, works offline without Firebase) and **Cloud Firestore + Firebase Auth + Firebase Storage** (via `PERSISTENCE_BACKEND=firestore`).

## Ports
- **Backend API & OpenAPI Docs:** `http://localhost:8000` (`/docs` for Swagger UI, `/api/v1` base path)
- **Frontend Web App:** `http://localhost:5173`

## Quick Start (Local SQLite + Demo Auth)
1. Copy environment config:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies, run migrations, and seed the synthetic demo station:
   ```bash
   make install
   make migrate
   make seed
   ```
   *(Or run `bash scripts/setup.sh`)*
3. Start both backend and frontend:
   ```bash
   make dev
   ```
   Or start separately:
   ```bash
   make dev-backend
   make dev-frontend
   ```

## Testing, Linting & Building
```bash
make test          # Runs backend pytest + frontend vitest
make lint          # Runs ruff + eslint + tsc --noEmit
make build         # Builds production frontend bundle
make e2e           # Runs Playwright browser E2E tests
```

## Optional Production Integrations
### Firebase / Firestore
1. Set `PERSISTENCE_BACKEND=firestore` and `AUTH_MODE=firebase`.
2. Configure `FIREBASE_PROJECT_ID`, `FIREBASE_CREDENTIALS_PATH` (or `FIRESTORE_EMULATOR_HOST` for local emulator testing), and `FIREBASE_STORAGE_BUCKET` in `.env`.
3. `APP_ENV=production` refuses to start if `AUTH_MODE=demo`.

### Gemini Assistive AI
1. Set `GEMINI_API_KEY` in `.env` (backend-only; never expose in `VITE_*`).
2. Core routing, station exploration, and manual incident reporting continue working normally when `GEMINI_API_KEY` is omitted or unavailable.

## Documentation
- [Architecture](docs/architecture.md)
- [Data Dictionary](docs/data_dictionary.md)
- [API Documentation](docs/api_documentation.md)
- [Station Survey Methodology](docs/station_survey_methodology.md)
- [Testing Strategy](docs/testing_strategy.md)
- [Demonstration Script](docs/demo_script.md)
- [Cloud Run Deployment Guide](docs/deployment_cloud_run.md)

