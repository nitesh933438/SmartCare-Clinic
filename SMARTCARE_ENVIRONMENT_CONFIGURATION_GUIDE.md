# SmartCare Clinic — Environment Configuration Guide (`SMARTCARE_ENVIRONMENT_CONFIGURATION_GUIDE.md`)

**Phase:** Phase A — Complete Technical Finalization  
**Last Updated:** December 13, 2026  
**Rule:** Zero secrets, private keys, or live patient records may ever be committed to source control or embedded in Vite client bundles (`VITE_*` variables are public to the browser).

---

## 1. Four-Environment Separation Matrix

| Environment | Purpose | Firebase Project / Emulator Target | Demo Sandbox (`VITE_DISABLE_DEMO_SANDBOX`) | Data Allowed |
| :--- | :--- | :--- | :---: | :--- |
| **1. Local Development / UI Preview** | Feature verification and offline UI inspection | Local preview / dev Firebase project (`smartcare-clinic-eabc0`) | `false` *(Optional)* | Fictional records only |
| **2. Automated Security & Concurrency Tests** | CI / Windows JDK 17/21 rules & transaction verification | Local Firestore Emulator (`127.0.0.1:8080`, project `demo-smartcare-clinic`) | N/A (Node Vitest) | Ephemeral `@smartcare.test` identities |
| **3. Controlled Supervised Pilot** | Multi-role human sign-off & Scenarios `SCN-01`–`SCN-11` | **Dedicated Pilot Firebase project recommended** *(see Section 4 — requires explicit owner approval before provisioning)* | **`true` (REQUIRED)** | Strictly fictional patient & staff test records |
| **4. Production Clinical Deployment** | Live clinic operations *(blocked until Pilot Approved)* | Dedicated Production Firebase project | **`true` (REQUIRED)** | Live clinic operations only after formal pilot exit |

---

## 2. Environment Variables (`.env.example` / Build Time)

| Variable | Where Used | Recommended Value by Environment | Security Notes |
| :--- | :--- | :--- | :--- |
| `FIREBASE_API_KEY` | CLI / server tooling if needed | Empty in `.env.example` | Do not commit real private service tokens |
| `VITE_R2_PRESIGN_ENDPOINT` | `src/lib/patientDocuments.ts` | Empty (`""`) for metadata-only fail-closed mode; set to `https://<worker-domain>` once worker is deployed | **NEVER** put `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, or R2 tokens in `VITE_*` |
| `VITE_DISABLE_DEMO_SANDBOX` | `src/context/AuthContext.tsx`, `AuthScreen.tsx`, `AccessPendingScreen.tsx` | `false` for local dev; **`true`** for Pilot and Production builds | Hides Demo Sandbox UI cards and blocks `loginAsDemo` / `loginAsDemoPatient` |

### Creating `.env.local` for Pilot or Staging Builds
```env
VITE_DISABLE_DEMO_SANDBOX=true
VITE_R2_PRESIGN_ENDPOINT=
```

---

## 3. Private Document Storage Worker Requirements (Cloudflare R2 — `ISS-003`)

SmartCare Clinic stores only private object keys (`clinics/{clinicId}/patients/{patientId}/documents/{docId}_{filename}`) and SHA-256 checksums in Firestore. If binary file uploads/downloads are enabled via R2:
1. Deploy a separate Cloudflare Worker / backend signer outside the Vite app holding R2 S3 credentials in Worker Secrets (not in this repository).
2. Require and cryptographically verify the caller's Firebase Auth ID Token (`Authorization: Bearer <idToken>`) against `smartcare-clinic` user status (`Active` staff in matching branch, or linked `Active` patient for shared portal documents).
3. Issue short-lived (`<= 300s`) presigned `PUT` / `GET` URLs only under `clinics/{clinicId}/patients/{patientId}/documents/`.
4. Set `VITE_R2_PRESIGN_ENDPOINT` to that Worker HTTPS URL at build time.
5. While `VITE_R2_PRESIGN_ENDPOINT` is empty, SmartCare stays safely in **fail-closed `live_unconfigured` mode** (no unauthenticated public URLs or local secret fallbacks).

---

## 4. Separate Firebase Pilot Project Governance

- The current repository references `smartcare-clinic-eabc0` / Firestore database `ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f` in `firebase-applet-config.json`.
- **Recommendation:** Before executing live multi-staff pilot testing (`SCN-01`–`SCN-11`), establish a separate Firebase Pilot Project (or verify that `smartcare-clinic-eabc0` is designated strictly as the non-production pilot project with zero real patient PHI) so test data never mixes with live clinical operations.
- **Approval Gate:** Per operational policy, no new Firebase project is created automatically here; Clinic Admin / Project Owner approval is required before creating or switching `firebase-applet-config.json`.
- **Critical SDK Requirement:** Whenever updating `firebase-applet-config.json`, preserve the exact `firestoreDatabaseId` string required by `getFirestore(app, firebaseConfig.firestoreDatabaseId)` in `src/lib/firebase.ts`.

---

## 5. Offline PWA & Service Worker Cache Boundaries (`vite.config.ts`)

- `registerType: 'prompt'` ensures staff explicitly apply updated clinic builds rather than silently running mixed-version bundles.
- `NetworkOnly` runtime caching is enforced for:
  - `https://firestore.googleapis.com/*`
  - `https://*.firebaseapp.com/*`
  - `https://identitytoolkit.googleapis.com/*`
  - `https://securetoken.googleapis.com/*`
  - `https://*.cloudfunctions.net/*`
  - `/api/*`
- Patient health records and auth tokens are never stored in browser service-worker caches.

---

*End of SmartCare Clinic Environment Configuration Guide.*
