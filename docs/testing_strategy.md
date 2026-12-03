# ACCESS360 — Testing Strategy

## Test Pyramid
1. **Backend Unit & Domain Tests (`backend/tests/`):**
   - **Routing (`test_routing.py`):** Hard constraint enforcement (wheelchair never takes stairs, width/gradient limits, unknown critical attributes rejected), confirmed vs unverified lift exclusions, ramp failover, no-route diagnostic output, elderly/low-vision/stroller profiles, k-shortest alternatives, disconnected/malformed graph rejection.
   - **Verification & Freshness (`test_verification.py`):** Independent verification vs freshness dimensions, asset-specific TTL expiry, missing timestamps -> `EXPIRED_UNKNOWN`, transition audit log preservation.
   - **Incidents (`test_incidents.py`):** Single citizen report never changes confirmed status, duplicate window checks, same-reporter non-corroboration, conflict detection, transactional approval + audit log, rejection safety, expiry/resolution history retention.
   - **Integration & Security (`test_api_integration.py`):** Approved outage increments `graph_version`, invalidates `RouteSession`, revalidates route, refreshes caregiver cards, enforces RBAC, rejects `APP_ENV=production` + `AUTH_MODE=demo`, verifies Firestore adapter unit/mock behavior, and asserts synthetic data tagging.
   - **AI (`test_ai.py`):** Validated Pydantic schema outputs, invalid AI output rejection, user confirmation gating, signage non-mutation rule, full routing/reporting availability when Gemini is disabled.
2. **Frontend Unit & Component Tests (`frontend/tests/`):**
   - Vitest + React Testing Library for Dashboard, Journey Planner, Station Explorer, Incident Reporting, Admin review, Caregiver Card, and Offline Cache disclosure.
3. **End-to-End Browser Tests (`frontend/tests/e2e/`):**
   - Playwright suite exercising the complete user & admin flows across desktop and mobile viewports with zero console errors.

