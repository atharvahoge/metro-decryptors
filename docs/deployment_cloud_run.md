# WayScout — Google Cloud Run Deployment Guide (`asia-south1`)

**Product:** WayScout — Accessibility Intelligence & Journey Planning Platform (*Metro Decryptors*)  
**Target Region:** `asia-south1`

---

## 1. Prerequisites & Required Secrets

Do **not** deploy production with `PERSISTENCE_BACKEND=sqlite` or `AUTH_MODE=demo`:
- `backend/app/config.py` enforces `APP_ENV=production` refuses to start if `AUTH_MODE=demo`.
- Ephemeral Cloud Run containers lose local SQLite files across restarts/revisions.

Required Google Cloud resources & Secret Manager secrets:
1. **Google Cloud Project** with Billing enabled and these APIs enabled:
   - `run.googleapis.com`
   - `cloudbuild.googleapis.com`
   - `artifactregistry.googleapis.com`
   - `firestore.googleapis.com`
   - `secretmanager.googleapis.com`
2. **Firebase / Firestore & Storage:**
   - Cloud Firestore database created in `asia-south1`
   - Firebase Authentication enabled (admin/verifier/surveyor custom role claims configured)
   - Firebase Storage bucket (`FIREBASE_STORAGE_BUCKET`)
   - Dedicated Cloud Run runtime service account with Firestore + Storage IAM roles (avoid baking key JSON into images)
3. **Secret Manager Secret (Backend-only):**
   - `GEMINI_API_KEY` (optional; core routing & manual reporting still operate if omitted)

---

## 2. Deploy Backend First (`wayscout-backend`)

```bash
gcloud config set project YOUR_GCP_PROJECT_ID
gcloud config set run/region asia-south1

# Build & deploy backend from repo root or ./backend
gcloud run deploy wayscout-backend \
  --source ./backend \
  --region asia-south1 \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars "APP_ENV=production,PERSISTENCE_BACKEND=firestore,AUTH_MODE=firebase,FIREBASE_PROJECT_ID=YOUR_GCP_PROJECT_ID,FIREBASE_STORAGE_BUCKET=YOUR_BUCKET.appspot.com,GEMINI_MODEL=gemini-2.5-flash" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"
```

Capture the deployed URL:
```bash
BACKEND_URL=$(gcloud run services describe wayscout-backend --region asia-south1 --format='value(status.url)')
curl -f "$BACKEND_URL/api/v1/health"
```

---

## 3. Deploy Frontend (`wayscout-frontend`) Using Live Backend URL

`frontend/Dockerfile` builds a production Vite bundle (`VITE_API_BASE_URL`) and serves it via Nginx on `$PORT` (`8080`) with SPA fallback (`try_files $uri $uri/ /index.html`).

Because Vite embeds `VITE_API_BASE_URL` at build time, pass `--build-arg` via Cloud Build before `gcloud run deploy`:

```bash
gcloud builds submit ./frontend \
  --region asia-south1 \
  --tag asia-south1-docker.pkg.dev/YOUR_GCP_PROJECT_ID/wayscout/frontend:latest \
  --build-arg "VITE_API_BASE_URL=${BACKEND_URL}/api/v1" \
  --build-arg "VITE_APP_ENV=production"
```
*(Or use a small `cloudbuild.yaml` substitution if submitting from Cloud Build.)*

Deploy the built image to Cloud Run:
```bash
gcloud run deploy wayscout-frontend \
  --image asia-south1-docker.pkg.dev/YOUR_GCP_PROJECT_ID/wayscout/frontend:latest \
  --region asia-south1 \
  --allow-unauthenticated \
  --port 8080
```

---

## 4. Wire Backend CORS to Live Frontend Origin

```bash
FRONTEND_URL=$(gcloud run services describe wayscout-frontend --region asia-south1 --format='value(status.url)')
gcloud run services update wayscout-backend \
  --region asia-south1 \
  --update-env-vars "CORS_ORIGINS=${FRONTEND_URL}"
```

Verify both live services:
- `GET ${BACKEND_URL}/api/v1/health` → `200 OK`
- `GET ${BACKEND_URL}/api/v1/stations` → seeded stations
- Open `${FRONTEND_URL}` in a browser and confirm routes load without CORS or console errors.
