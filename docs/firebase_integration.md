# ACCESS360 — Firebase, Firestore & Cloud Storage Integration

ACCESS360 defaults to local **SQLite + Demo Auth** (`PERSISTENCE_BACKEND=sqlite`, `AUTH_MODE=demo`) so local development and core routing work offline with zero cloud credentials. Production cloud deployments switch cleanly via configuration to **Firebase Auth + Cloud Firestore + Firebase Storage**.

---

## 1. Environment Variables

Configure in `.env` (never commit `.env` or service-account JSON files):

```ini
PERSISTENCE_BACKEND=firestore
AUTH_MODE=firebase

FIREBASE_PROJECT_ID=your-gcp-project-id
FIREBASE_CREDENTIALS_PATH=./secrets/firebase-adminsdk.json
FIREBASE_STORAGE_BUCKET=your-gcp-project-id.appspot.com

# Optional local emulator hosts (omit in production)
FIRESTORE_EMULATOR_HOST=localhost:8080
FIREBASE_AUTH_EMULATOR_HOST=localhost:9099
```

`APP_ENV=production` refuses to start if `AUTH_MODE=demo`.

---

## 2. Firebase Authentication (`backend/app/authentication/service.py`)

- Verifies Bearer ID tokens server-side using `firebase_admin.auth.verify_id_token(token, check_revoked=True)`.
- Lazily initializes the default `firebase_admin` app in `_ensure_firebase_app()` when `not firebase_admin._apps`, supporting `AUTH_MODE=firebase` even with `PERSISTENCE_BACKEND=sqlite`.
- Validates:
  - Token signature, expiry (`ExpiredIdTokenError`), revocation (`RevokedIdTokenError`), disabled account (`UserDisabledError`), certificate fetch errors, non-empty `uid`/`sub`, and `aud == FIREBASE_PROJECT_ID` (when configured).
- **Authoritative RBAC Claims:** Roles (`PUBLIC`, `SURVEYOR`, `VERIFIER`, `ADMIN`) are read solely from verified Firebase custom claims (`role` or `roles`), never from client request bodies or headers. Unknown claims safely downgrade to `PUBLIC`.
- Assign custom claims via Firebase Admin SDK in an administrative script:
  ```python
  from firebase_admin import auth
  auth.set_custom_user_claims(uid, {"role": "ADMIN"})
  ```

---

## 3. Cloud Firestore Persistence (`backend/app/repositories/firestore_repo.py`)

`FirestoreRepositoryBundle` implements `RepositoryBundle` (`backend/app/repositories/interfaces.py`) with behavior aligned to `SQLiteRepositoryBundle`:

- **Collection Layout:**
  - `stations/{station_id}`
    - subcollections: `floors/{floor_id}`, `nodes/{node_id}`, `edges/{edge_id}`, `surveys/{survey_id}`
  - Top-level collections:
    - `facility_assets/{asset_id}`
    - `incident_reports/{incident_id}` (subcollection: `corroborations/{corroboration_id}`)
    - `route_sessions/{session_id}`
    - `journey_cards/{token}`
    - `status_transitions/{transition_id}`
    - `verification_records/{record_id}`
    - `audit_logs/{log_id}`
    - `evidence_files/{file_id}`
- **Atomic Graph Versioning:** `increment_graph_version` executes inside `@firestore.transactional` when connected to Firestore/Emulator.
- **Cascade Station Deletion:** `delete_station` deletes station subcollections (`floors`, `nodes`, `edges`, `surveys`), incident `corroborations`, and station-scoped collections while preserving `audit_logs` (matching SQLite).
- **Batched Revalidation:** `mark_sessions_for_revalidation` chunks updates via Firestore `WriteBatch` (450 ops per batch).
- **Required Firestore Indexes (Production):**
  `get_node` and `get_edge` use `collection_group("nodes")` and `collection_group("edges")` filtered by `id == ...`. In live Cloud Firestore, enable single-field collection-group `ASC` index overrides for `nodes.id` and `edges.id` in `firestore.indexes.json`.
- **Transaction Scope Note:** Core domain services (`StationService.import_station_data`, `IncidentService.review_incident`) perform reads/queries after writes inside `run_in_transaction` callbacks. Because Firestore transactions forbid reads after writes, `FirestoreRepositoryBundle.run_in_transaction` executes the callback directly while protecting `increment_graph_version` with a dedicated Firestore transaction.

---

## 4. Firebase Cloud Storage (`backend/app/repositories/storage.py`)

- `FirebaseEvidenceStorage` stores validated evidence images under `evidence/{file_id}.{ext}` and returns `gs://<bucket>/evidence/{file_id}.{ext}`.
- Enforces flat safe filenames (`validate_upload_filename`), `image/jpeg | image/png | image/webp` allowlist, magic-byte header verification, and `MAX_UPLOAD_BYTES` limit (at API upload boundary).
- Evidence retrieval (`GET /api/v1/evidence/{file_id}`) is strictly role-gated (`ADMIN`, `VERIFIER`, `SURVEYOR`).
- Storage SDK failures raise `ExternalServiceUnavailableError` (`503`); missing blobs raise `NotFoundError` (`404`).

---

## 5. Recommended Firebase Security Rules

Because ACCESS360 clients talk to the FastAPI backend rather than writing directly to Firestore or Storage, lock down direct client access:

**Firestore (`firestore.rules`):**
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false; // Backend Admin SDK only
    }
  }
}
```

**Cloud Storage (`storage.rules`):**
```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /evidence/{allPaths=**} {
      allow read, write: if false; // Served through RBAC-protected FastAPI /api/v1/evidence/{id}
    }
  }
}
```

---

## 6. Firebase Emulator Testing & Troubleshooting

1. Install Firebase CLI (`npm install -g firebase-tools`) and ensure Java 11+ is on `PATH`.
2. Start emulators:
   ```bash
   firebase emulators:start --only firestore,auth,storage --project access360-emulator
   ```
3. Run emulator integration test:
   ```bash
   FIRESTORE_EMULATOR_HOST=localhost:8080 FIREBASE_PROJECT_ID=access360-emulator \
     backend/.venv/Scripts/pytest.exe backend/tests/test_cloud_integrations.py -v
   ```
- **Common Issues:**
  - *`FAILED_PRECONDITION: collection_group index required`*: Deploy collection-group index overrides for `nodes.id` and `edges.id`.
  - *`Configuration unavailable`*: Verify `FIREBASE_CREDENTIALS_PATH` points to an existing readable service-account JSON (or omit when using emulators / GCP ADC).
  - *`Production refuses AUTH_MODE=demo`*: Set `AUTH_MODE=firebase` whenever `APP_ENV=production`.
