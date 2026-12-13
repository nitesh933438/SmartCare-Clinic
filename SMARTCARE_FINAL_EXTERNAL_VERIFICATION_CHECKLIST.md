# SMARTCARE CLINIC — FINAL EXTERNAL VERIFICATION CHECKLIST (PHASE E CONSOLIDATED)

**Purpose:** One consolidated Windows testing session & human sign-off checklist separating **Automated Tests**, **External Infrastructure Checks**, and **Human Approvals**.  
**Phase E Classification:** **`PREPARATION COMPLETE — EXTERNAL VERIFICATION AND HUMAN APPROVAL REQUIRED.`**  
**Zero-Risk Mandate:** Never run tests against live clinical patient records. Use fictional patients only and target `demo-smartcare-clinic` on `127.0.0.1:8080` for emulator tests. Never deploy rules or activate pilot until every gate passes.

---

## Status Legend
- **[AUTOMATED — VERIFIED IN CONTAINER]**: Verified inside AI Studio Linux container (`tests/unit` `702/702`, `typecheck`, `typecheck:firestore`, `vite build`).
- **[AUTOMATED — PENDING WINDOWS RUN]**: Re-run & executed in one pass by `SMARTCARE_WINDOWS_FINAL_VERIFICATION.ps1` (includes real **52-test** Firestore Emulator suite).
- **[EXTERNAL INFRA — PENDING]**: Requires workstation JDK/Firebase CLI, optional R2 Worker setup, or live staged backup/restore drill (`ISS-001`, `ISS-003`, `ISS-004`).
- **[HUMAN APPROVAL — PENDING]**: Requires fictional browser testing (`SCN-01`–`SCN-11`) and explicit 5-role sign-off (`ISS-006`) recorded in `SMARTCARE_FINAL_APPROVAL_RECORD.md` and `PilotApprovalPage.tsx`.

---

## Category A — Automated Tests (`SMARTCARE_WINDOWS_FINAL_VERIFICATION.ps1`)

### A.1 AI Studio Container Baseline **[AUTOMATED — VERIFIED IN CONTAINER]**
- `npm run typecheck` (`tsc --noEmit`) -> Exit `0`
- `npm run typecheck:firestore` -> Exit `0`
- `npm run test:unit` (`vitest run tests/unit`) -> **`86` files / `702` passed, `0` failed, `0` skipped** (`82` pure unit files / `684` tests + `4` mocked-Firebase files / `18` tests; mocked tests do NOT substitute for Emulator)
- `npm run build` (`vite build`) -> Exit `0` (`dist/index.html`, `dist/manifest.webmanifest`, `dist/sw.js` emitted)

### A.2 Consolidated Windows Automated Run **[AUTOMATED — PENDING WINDOWS RUN]**
Run one PowerShell command from the workspace root (`package-lock.json` is absent, so the script runs `npm install`, never `npm ci`, stops immediately on any critical failure, and fails if any test is skipped or unexecuted):
```powershell
powershell -ExecutionPolicy Bypass -File .\SMARTCARE_WINDOWS_FINAL_VERIFICATION.ps1
```
The script enforces 7 clearly separated automated stages:
1. **Prerequisites:** `node` (`>= 20`), `npm`, `java` + `javac` (`OpenJDK 17 LTS` or `21 LTS`; warns on `> 21`), `firebase` CLI.
2. **Dependencies:** `npm install`.
3. **Configuration & Isolation:** Validates `firebase.json` (`127.0.0.1:8080`, `singleProjectMode: true`), free port `8080`, `emulatorHelpers.ts` (`demo-smartcare-clinic`), and `.env.local` (blocks leaked `VITE_*` secrets or pilot mode with demo sandbox enabled).
4. **Unit & Mocked-Integration Tests (`tests/unit`):** Verifies `86` files / `702` tests passed with `0` skipped, reporting pure vs mocked totals separately.
5. **TypeScript Checks:** Verifies `npm run typecheck` and `npm run typecheck:firestore` exit `0` *(ESLint is not configured in `package.json`)*.
6. **Production Vite + PWA Build:** Verifies `npm run build` generates `dist/index.html`, `dist/manifest.webmanifest`, and `dist/sw.js`.
7. **Real Isolated Firestore Emulator Suite (`tests/firestore`):** Executes `firebase emulators:exec --only firestore --project demo-smartcare-clinic` and parses JSON results requiring **exact `52 / 52` pass (`0` skipped)**:
   - `tests/firestore/securityRules.test.ts`: **41 / 41 passed**
   - `tests/firestore/concurrency.test.ts`: **6 / 6 passed**
   - `tests/firestore/medicalRecordsSecurity.test.ts`: **3 / 3 passed**
   - `tests/firestore/persistenceIntegration.test.ts`: **2 / 2 passed**

---

## Category B — External Infrastructure Checks **[EXTERNAL INFRA — PENDING]**

### B.1 Windows Workstation Prerequisites
1. Install **OpenJDK 21 LTS** or **OpenJDK 17 LTS** (e.g., Eclipse Temurin) and set `JAVA_HOME` + `PATH`.
2. Install **Node.js 20 LTS or 22 LTS** and npm v10+.
3. Install Firebase CLI globally: `npm install -g firebase-tools`.

### B.2 Optional Private R2 Worker Configuration & Verification (`ISS-003` — Conditional)
1. Configure `.env.local` (never commit secrets or place R2 keys in `VITE_*` variables):
   ```env
   VITE_APP_ENV=pilot
   VITE_DISABLE_DEMO_SANDBOX=true
   VITE_R2_PRESIGN_ENDPOINT=
   ```
2. **If live binary attachments are required for pilot:**
   - Create a private Cloudflare R2 bucket (disable `*.r2.dev` public access) and deploy an authenticated Cloudflare Worker presigner verifying `Authorization: Bearer <Firebase ID Token>`, staff approval, role scope, same-branch access, and Doctor-approved Patient Portal visibility.
   - Set `VITE_R2_PRESIGN_ENDPOINT=https://<worker-domain>` in `.env.local`.
   - Test fictional PDF upload/download under `SCN-10` (SHA-256 checksum check, `patientDocumentEvents` audit log, Doctor approval gate, and cross-branch staff denial).
3. **If staying metadata-only on Spark tier:** Keep `VITE_R2_PRESIGN_ENDPOINT=` empty; verify client reports `live_unconfigured` fail-closed state.

### B.3 Staged Backup Export & Recovery Drill (`ISS-004` — Mandatory Before Pilot)
Using **fictional test data only** on the supervised test database:
1. Sign in as Clinic Admin (`nitesh933438@gmail.com`, verified email) -> **Settings > Backup & Recovery**.
2. Export full clinic backup JSON bundle and verify 37-category `manifest` + `checksumSha256`.
3. Run built-in **Recovery Verification Suite** (`runRecoveryVerificationSuite()`) and verify `5 / 5` checks pass (manifest honesty, secret redaction, partial preview counts, 1-char tamper rejection, orphan detection).
4. Upload the signed JSON into **Staged Restore**, confirm `users`, `rolePermissions`, and `auditLogs` remain protected in dry-run preview, type `RESTORE`, execute staged restore, reconcile category counts, and verify append-only `backupHistory` log entry.

### B.4 Admin Firestore Rules Diff & Deployment Gate (`ISS-001` Final Step)
Only **after** all `52 / 52` Emulator tests pass (`Category A.2` Stage 7) and Clinic Admin inspects `firestore.rules`:
```bat
firebase deploy --only firestore:rules
```

---

## Category C — Human Approvals & Browser E2E Record **[HUMAN APPROVAL — PENDING — `ISS-006`]**

Record all evidence in **`SMARTCARE_FINAL_APPROVAL_RECORD.md`** and mirror into **Pilot Approval (`PilotApprovalPage.tsx`)**:

1. **11-Scenario Fictional Browser Verification (`SCN-01` – `SCN-11`):**
   - `SCN-01`: Patient registration & repeat visits (`Receptionist`)
   - `SCN-02`: Consultation-only (`Doctor`)
   - `SCN-03`: Medicine-only sale via FEFO POS (`Pharmacist`)
   - `SCN-04`: Consultation plus medicines combined billing (`Doctor` / `Pharmacist`)
   - `SCN-05`: Draft vs Approved prescription boundary (`Doctor`)
   - `SCN-06`: Expired batch block vs non-expired FEFO batch (`Pharmacist`)
   - `SCN-07`: Partial/split payment & supervised refund reconciliation (`Accountant`)
   - `SCN-08`: Appointments, slot collision rejection & live OPD queue (`Receptionist`)
   - `SCN-09`: Patient Portal isolation & cross-patient/staff denial (`Patient`)
   - `SCN-10`: Private document upload/download & branch isolation (`Admin`)
   - `SCN-11`: Backup export, 5-check verification & staged `RESTORE` (`Admin`)
   - Plus cross-cutting checks: `VITE_DISABLE_DEMO_SANDBOX=true` hiding Demo Sandbox buttons, North vs Main branch denial, PWA offline fallback (`offline.html`), desktop/mobile layout, Dark/Light & EN/HI switching.
2. **Mandatory 5-Role Human Sign-Off:**
   - Explicit `APPROVED` review and checklist completion from all **5** roles: **`Doctor`**, **`Pharmacist`**, **`Receptionist`**, **`Accountant`**, and **`Admin`**.
3. **Final Gate:** Supervised Pilot remains **`BLOCKED`** until Categories A, B, and C are all completed and verified.
