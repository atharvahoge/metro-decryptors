# WayScout — Architecture

## 1. System Overview
WayScout (by *Metro Decryptors*) is an Accessibility Intelligence & Journey Planning Platform for public transit stations. Unlike general shortest-path navigation tools, WayScout models connected indoor station infrastructure as a versioned multi-level graph and prioritizes physical accessibility compliance, verification provenance, data freshness, and disruption-aware revalidation.

```
[ React + TypeScript + Vite Frontend ]
   |  REST JSON (/api/v1/*) + SSE (/api/v1/stations/{id}/events)
   v
[ FastAPI Application Layer ]
   |-- Auth & RBAC (Firebase ID Tokens in prod | Dev Demo Auth in dev only)
   |-- Station & Survey Service (Graph CRUD, JSON/CSV/GTFS-Pathways, Validation)
   |-- Accessibility Routing Engine (NetworkX + Dijkstra, Hard Constraints First)
   |-- Verification & Freshness Service (Separate Verification/Freshness/Operational)
   |-- Incident Management Pipeline (Duplicate, Corroboration, Conflict, Admin Review)
   |-- Journey & Caregiver Service (RouteSessions, Live SSE, Tokenized Cards)
   |-- Assistive AI Service (google-genai structured schemas, strict user confirmation)
   |-- Authority Analytics Service (Real DB timestamps + explicit SYNTHETIC_DEMO labels)
   v
[ Repository Interfaces (app/repositories/interfaces.py) ]
   |--- PERSISTENCE_BACKEND=sqlite ----> SQLAlchemy 2 + Alembic + Local Evidence Storage
   |--- PERSISTENCE_BACKEND=firestore -> Cloud Firestore + Firebase Storage
```

## 2. Core Architectural Guarantees
- **Offline/AI-Independent Core Routing:** `app/routing/` executes deterministically in-process with NetworkX and repository data. Gemini is never on the critical routing path.
- **Hard Constraints Before Soft Preferences:** Every candidate edge is checked against mobility profile hard constraints (`require_step_free`, `min_clear_width_m`, `max_slope_percent`, `min_door_width_m`, `allow_unknown_critical`, `CONFIRMED_UNAVAILABLE`) before Dijkstra edge weighting.
- **Tri-Dimensional Asset Status:** Verification (`UNVERIFIED`/`VERIFIED`/`REJECTED`), Freshness (`FRESH`/`STALE`/`EXPIRED_UNKNOWN`), and Operational State (`OPERATIONAL`/`REPORTED_DOWN`/`CONFIRMED_UNAVAILABLE`/`UNKNOWN`) are stored independently and combined deterministically.
- **Transactional Governance:** Citizen reports enter `SUBMITTED` -> `DUPLICATE_FLAGGED`/`CORROBORATED`/`IN_REVIEW`. Only an authenticated `VERIFIER` or `ADMIN` can approve an operational status change inside a transaction, writing `StatusTransition`, `AuditLog`, incrementing `station.graph_version`, marking affected `RouteSession` rows for revalidation, and publishing an SSE event.

