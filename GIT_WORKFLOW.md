# ACCESS360 — Git Collaboration Workflow

## 1. Repository & Branch Structure
- **Repository Name:** `ACCESS360` (Private by default)
- **Protected / Integration Branches:**
  - `main`: Stable, verified baseline and release-ready snapshots only. **Direct pushes of unfinished or unverified work to `main` are prohibited.**
  - `integration`: Shared team integration branch where Atharva, Vedant, and Heet merge reviewed feature branches before promotion to `main`.
- **Developer Feature Branches:**
  - `feature/atharva-core` — Core backend, routing, verification, incidents, migrations, shared contracts
  - `feature/vedant-frontend` — React UI, SVG explorer, WCAG accessibility, i18n, frontend/E2E tests
  - `feature/heet-ai-cloud` — Gemini AI, evaluation harness, Firebase Auth/Firestore/Storage adapters, emulator/security tests

*(Create your feature branch from `integration` only when starting work on your assigned tasks.)*

---

## 2. Commit Conventions
Use concise, descriptive Conventional Commits:
- `feat(routing): ...`
- `fix(incidents): ...`
- `feat(frontend): ...`
- `feat(ai): ...`
- `test(backend): ...`
- `docs(api): ...`
- `chore(git): ...`

---

## 3. Daily Sync & Conflict Resolution
1. Sync your feature branch with `integration` regularly:
   ```bash
   git fetch origin
   git rebase origin/integration
   ```
2. If conflicts touch shared contracts (`backend/app/schemas/api.py`, `backend/app/domain/`, `frontend/src/types/api.ts`, `docs/api_documentation.md`), coordinate with **Atharva** before resolving.
3. Never commit `.env`, credential JSONs, `.venv/`, `node_modules/`, `*.db`, or `data/uploads/*`. Always check `git status` and `git diff --staged` before committing.

---

## 4. Mandatory Pre-Merge Checks & PR Process
Before opening a Pull Request into `integration`, run:
```bash
make lint
make test
make build
```
If frontend flows or API contracts changed, also verify `make e2e` against `make dev`.

### Pull Request Rules
1. Target `integration` (never push directly to `main`).
2. List changed modules, API contract impacts, and exact test results observed.
3. Atharva reviews shared contract impacts and performs final merge into `integration` and promotion to `main`.

