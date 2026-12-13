# PHASE E — EXTERNAL VERIFICATION PREPARATION REPORT

**Application:** SmartCare Clinic (`applet_id: 37bbef72-970c-4e26-a5be-fbc4eb582a4f`)  
**Phase:** Phase E — Final External Verification Preparation  
**Date:** December 13, 2026  
**Overall Phase E Classification:** **`PREPARATION COMPLETE — EXTERNAL VERIFICATION AND HUMAN APPROVAL REQUIRED.`**  
**Production Deployment / Pilot Status:** **NOT DEPLOYED — ZERO PRODUCTION MUTATIONS PERFORMED**

---

## 1. Executive Summary

Phase E inspected the actual Firebase Emulator test configuration, all **52** defined Firestore security/concurrency tests, `package.json`, `vitest.config.ts`, `firebase.json`, `firebase-applet-config.json`, `.env.example`, and the Phase A–D verification registers. Without adding business modules or altering production data, Phase E prepared one consolidated, fail-fast Windows verification package ready for external execution:

1. **Automated Windows Verification Script:** `SMARTCARE_WINDOWS_FINAL_VERIFICATION.ps1`
2. **Consolidated 11-Scenario Browser & 5-Role Human Approval Record:** `SMARTCARE_FINAL_APPROVAL_RECORD.md`
3. **Updated Consolidated Checklist & Blocker Register:** `SMARTCARE_FINAL_EXTERNAL_VERIFICATION_CHECKLIST.md` & `SMARTCARE_REMAINING_BLOCKERS.md`
4. **This Preparation Report:** `PHASE_E_EXTERNAL_VERIFICATION_PREPARATION_REPORT.md`

Container baseline results from Phase D remain unchanged (`86` unit test files / `702` tests passed, `typecheck` & `typecheck:firestore` exit `0`, `vite build` exit `0` with PWA `dist/sw.js`). Because `java` is unavailable inside the AI Studio Linux container (`0 / 52` real Emulator tests executed), **external Windows execution and human sign-off remain mandatory before any rule deployment or supervised pilot activation**.

---

## 2. Inspection of Firebase Emulator Configuration & Isolation Guarantees

### 2.1 Configuration Files Inspected
- **`/firebase.json`:**
  - `firestore.rules`: `"firestore.rules"`
  - `firestore.indexes`: `"firestore.indexes.json"`
  - `emulators.firestore.host`: `"127.0.0.1"`
  - `emulators.firestore.port`: `8080`
  - `emulators.singleProjectMode`: `true`
- **`/firebase-applet-config.json`:**
  - `projectId`: `"smartcare-clinic-eabc0"` (remote project — NEVER targeted by tests)
  - `firestoreDatabaseId`: `"ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f"`
  - `authDomain`: `"smartcare-clinic-eabc0.firebaseapp.com"`
- **`/.firebaserc`:** Not present in workspace root. Therefore, passing `--project demo-smartcare-clinic` explicitly on all Emulator CLI commands is enforced to guarantee the CLI never resolves to a remote project.
- **`/tests/firestore/emulatorHelpers.ts`:**
  - Hardcodes `TEST_PROJECT_ID = 'demo-smartcare-clinic'`.
  - Resolves emulator host/port from `FIRESTORE_EMULATOR_HOST` or defaults to `127.0.0.1:8080`.
  - Requires exact `"Ok"` HTTP 200 response from `GET http://127.0.0.1:8080/` before establishing test contexts.
  - Loads local `firestore.rules` into `@firebase/rules-unit-testing`'s `initializeTestEnvironment`.
- **`/tests/firestore/appointmentTxService.ts`:**
  - Executes the exact multi-document Firestore transaction logic (`appointments`, `appointmentSlots`, `doctorDaySchedules`, `queueCounters`) used by `DataContext.tsx` against the local Emulator instance.
- **`/vitest.config.ts`:**
  - Node test environment (`globals: false`, `testTimeout: 20000`, `hookTimeout: 20000`, `fileParallelism: false`) ensuring sequential execution against the shared local Emulator state.

### 2.2 Complete Inventory of All 52 Real Firestore Emulator Tests (`tests/firestore/`)

| File | Defined Tests | Verified Breakdown |
| :--- | :---: | :--- |
| `tests/firestore/securityRules.test.ts` | **41** | Authentication gates, appointments, slot hijack/release protection, queue counter integrity, doctor-day schedule bounds, status transition locks, communication consent/preferences (Phase 29), private document & audit events (Phase 30), 37-category admin backups (Phase 31), lab ordering/processing/QC/critical result guards (Phases 34–35), radiology orders/appointments/reports (Phase 36), clinical referrals (Section L), vaccinations (Section M), complaints/quality notes (Phase 42), medical certificates (Phase 43), clinical risk/safety (Section Q / Phase 47), clinical QA audits (Section R / Phase 48), Zero-PII waiting room display (Phase 54), visit closure & immutable discharge summaries (Phase 55), guardian/correction workflows (Phase 56), wellness & occupational health split-collection confidentiality (Phase 88), clinical docs & portal isolation (Phase 89), financial assistance (Phase 90), insurance/TPA/cashless claims (Phase 91), patient transport/ambulance (Phase 92), satisfaction surveys/loyalty/outreach (Phase 93), default-deny unmatched collections & unverified primary admin email token rejection (Phase A regression). |
| `tests/firestore/concurrency.test.ts` | **6** | Concurrent exact-slot race (1 winner), concurrent overlapping-duration race (`10:00–10:30` vs `10:15–10:45`), unique sequential queue tokens under concurrent booking, `idempotencyKey` retry without duplicate token increment, reschedule racing with destination booking, cancellation racing with new booking. |
| `tests/firestore/medicalRecordsSecurity.test.ts` | **3** | Least-privilege reads across consultations/visits/prescriptions, Doctor-only Rx approval & clinical revision enforcement, Archived patient encounter block + immutable `patientId` + zero clinical hard-deletes. |
| `tests/firestore/persistenceIntegration.test.ts` | **2** | Staff & patient profile creation without role/approval self-escalation; end-to-end clinical, pharmacy, billing, audit, and pilot governance record persistence with immutability rules. |
| **TOTAL (`tests/firestore`)** | **52** | **4 files / 52 tests — currently `0 / 52` executed in container; requires Windows + OpenJDK 17/21 LTS.** |

---

## 3. Verification of Windows Commands, Prerequisites & Scripts Against `package.json`

| Check / Command | Actual `package.json` / Workspace Reality | Windows Preparation Action |
| :--- | :--- | :--- |
| **Dependency install** | `package-lock.json` is absent in workspace root (`npm ci` fails without lockfile). | Script uses `npm install` (and warns clearly that `package-lock.json` is absent). |
| **Java prerequisite** | Firebase Firestore Emulator requires Java JDK (`java` + `javac`). OpenJDK **17 LTS** or **21 LTS** recommended; JDK 22+ may warn/fail on older emulator JARs. | Stage 1 checks `java -version` and `javac -version`, blocks `< 17`, warns `> 21`. |
| **Node.js & Firebase CLI** | `package.json` uses Vite 8, Vitest 5, `@types/node` ^22.14.0, `@firebase/rules-unit-testing` ^6.0.0. | Stage 1 requires `node >= 20`, `npm`, and `firebase --version` (`firebase-tools`). |
| **Unit vs Mocked Suites** | `npm run test:unit` runs `vitest run tests/unit`: **86 files / 702 tests** (**82 pure unit files / 684 tests** + **4 mocked-Firebase files / 18 tests**: `authFirestoreGate.test.ts`, `phaseARegression.test.ts`, `phaseBMockPersistenceIntegration.test.ts`, `stage7_1FirestoreContract.test.ts`). | Stage 4 parses Vitest JSON output, asserts `0` failed and `0` skipped, and prints pure vs mocked counts separately. |
| **TypeScript & Lint** | `npm run typecheck` and `npm run lint` both execute `tsc --noEmit`; ESLint is not configured. `npm run typecheck:firestore` validates `tests/firestore/*.test.ts`. | Stage 5 executes both `npm run typecheck` and `npm run typecheck:firestore` with explicit ESLint-unconfigured disclosure. |
| **Production Build** | `npm run build` runs `vite build` with `vite-plugin-pwa`, emitting `dist/index.html`, `dist/manifest.webmanifest`, and `dist/sw.js`. | Stage 6 runs `npm run build` and verifies all three PWA output artifacts exist. |
| **Isolated Emulator Suite** | `npm run test:emulator` runs `firebase emulators:exec --only firestore --project demo-smartcare-clinic "vitest run tests/firestore"`. | Stage 7 runs `firebase emulators:exec --only firestore --project demo-smartcare-clinic` invoking Vitest with JSON output, verifying `4` files and all `52 / 52` assertions passed with `0` skipped. |

---

## 4. `SMARTCARE_WINDOWS_FINAL_VERIFICATION.ps1` Safeguards Summary

- **Strict Stop-on-Failure:** Uses `$ErrorActionPreference = 'Stop'` and explicit `$LASTEXITCODE` checking for every native command (`node`, `npm`, `java`, `javac`, `firebase`), while capturing `java -version` stderr safely without PowerShell 5.1 false positives.
- **Zero-Skip Enforcement:** Both Stage 4 (`tests/unit`) and Stage 7 (`tests/firestore`) emit temporary JSON reports via `--reporter=json`, verify `success -eq $true`, `numTotalTests > 0`, `numFailedTests -eq 0`, `numPendingTests -eq 0`, `numTodoTests -eq 0`, and check every individual `assertionResults` entry equals `'passed'`. Any skipped, pending, todo, or zero-executed run fails the script immediately. Temp JSON files are deleted in `finally {}`.
- **Production Protection:** Verifies `firebase.json` binds to `127.0.0.1:8080`, verifies port `8080` is free before launch, confirms `tests/firestore/emulatorHelpers.ts` pins `demo-smartcare-clinic` (never `smartcare-clinic-eabc0`), validates `.env.local` for leaked `VITE_*SECRET/KEY/TOKEN/PASSWORD` strings, and executes **zero** `firebase deploy` or remote database operations.

---

## 5. Separate External Setup Instructions

### 5.1 Optional Cloudflare R2 Presigned Worker (`ISS-003` — Conditional)
SmartCare Clinic runs in fail-closed **metadata-only mode** (`live_unconfigured`) when `VITE_R2_PRESIGN_ENDPOINT` is empty, allowing zero-cost Spark-tier operation without binary object uploads. Enable R2 only if live PDF/image attachments are required during supervised testing:

1. **Create a Private R2 Bucket:** Ensure public `*.r2.dev` development URLs and public bucket ACLs remain **disabled**.
2. **Deploy the Authenticated Cloudflare Worker Presigner:**
   - The Worker must hold R2 S3 credentials strictly inside **Cloudflare Worker Secrets** (never in `.env.local` or `VITE_*` client variables).
   - Every presign request (`upload` / `download`) must verify `Authorization: Bearer <Firebase ID Token>`, validate staff approval status, enforce role boundaries (denying Accountant/unlinked Patient reads), enforce same-branch access, and restrict Patient Portal downloads to `Doctor`-approved documents (`portalVisibility === 'Approved'`).
3. **Configure `.env.local` on the Windows Test Build:**
   ```env
   VITE_APP_ENV=pilot
   VITE_DISABLE_DEMO_SANDBOX=true
   VITE_R2_PRESIGN_ENDPOINT=https://<your-verified-worker-domain>
   ```
   *(If keeping metadata-only mode, leave `VITE_R2_PRESIGN_ENDPOINT=` empty.)*
4. **Verify Live Upload/Download (`SCN-10`):**
   - Upload a fictional PDF under Main Branch as `Doctor`, confirm SHA-256 checksum persistence and append-only `patientDocumentEvents` audit entry, verify Patient Portal stays blocked until explicit Doctor approval, and confirm a cross-branch staff user is denied download.

### 5.2 Staged Backup Export & Recovery Verification Drill (`ISS-004` — Required Before Pilot)
Execute strictly against the **supervised test database using fictional data only**:

1. Sign in as Primary Clinic Admin (`nitesh933438@gmail.com`, verified email) with `VITE_DISABLE_DEMO_SANDBOX=true`.
2. Open **Settings > Backup & Recovery**.
3. Click **Export Full Clinic Backup**, save the JSON bundle locally, and confirm the generated `manifest` (37 categories) and `checksumSha256`.
4. Run the built-in **Recovery Verification Suite** (`runRecoveryVerificationSuite()`) and verify all **5 checks** report `PASS`:
   - Manifest & checksum honesty check
   - Credential & secret field redaction check
   - Partial/selective restore preview count accuracy
   - Single-character payload tamper rejection
   - Orphaned foreign-key / cross-collection reference detection
5. Upload the unmodified backup file into **Staged Restore**, inspect the dry-run preview confirming protected collections (`users`, `rolePermissions`, `auditLogs`) remain shielded from destructive overwrite, type `RESTORE`, execute staged restore, reconcile category record counts, and verify a new append-only entry in `backupHistory`.

---

## 6. Browser Verification & Human Sign-Off Package (`SMARTCARE_FINAL_APPROVAL_RECORD.md`)

`SMARTCARE_FINAL_APPROVAL_RECORD.md` consolidates:
- **11-Scenario Browser Verification Record (`SCN-01` through `SCN-11`)** matching `src/lib/pilotApproval.ts` (all currently `NOT EXECUTED` with fictional inputs, expected outcomes, evidence fields, and Pass/Fail columns).
- **Five-Role Human Approval Record** (`Doctor`, `Pharmacist`, `Receptionist`, `Accountant`, `Admin` — all currently `NOT REVIEWED` / `PENDING`).
- **Separate External Infrastructure Sign-Offs** (Firestore Emulator 52-test verification, Optional R2 Worker verification, Staged Backup & Restore drill, Admin Rules Diff & Deployment gate).

---

## 7. Final Phase E Classification

**`PREPARATION COMPLETE — EXTERNAL VERIFICATION AND HUMAN APPROVAL REQUIRED.`**
