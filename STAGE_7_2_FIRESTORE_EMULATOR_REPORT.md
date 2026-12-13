# Stage 7.2 — Firestore Emulator Rules Verification Report

**Application:** SmartCare Clinic  
**Stage:** Stage 7.2 — Firestore Emulator Rules Verification  
**Verification Date:** December 13, 2026  
**Firebase Project ID:** `smartcare-clinic-eabc0`  
**Firestore Database ID (Target App):** `ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f`  
**Emulator Test Project ID:** `demo-smartcare-clinic` (local-only; zero production writes/deploys performed)  
**Pilot Status:** **`NOT APPROVED — PILOT BLOCKED`** (`ISS-001`, `ISS-004`, `ISS-006` remain `Open`)

---

## Final Stage 7.2 Classification

> **`NOT VERIFIED — CRITICAL ISSUES FOUND`**

**Reason:** Despite the expectation of Java JDK 26.0.2 in the runtime, **no Java JDK or JRE binary exists anywhere on `PATH` or in system directories inside this container** (`java: not found`, `javac: not found`, `JAVA_HOME=<unset>`). Because the Firebase CLI Firestore Emulator (`firebase-tools` `15.38.1`) requires a local JVM to spawn the Firestore Emulator JAR, emulator startup fails immediately before any rule or persistence test can execute. **All 50 Firestore Emulator tests across 4 suites were skipped (0 executed, 0 passed).**

---

## 1. Environment & Compatibility Inspection

| Check | Command / File | Observed Result | Status |
| :--- | :--- | :--- | :--- |
| **Java Runtime** | `java -version` | `/usr/bin/sh: 1: java: not found` (Exit `127`) | **Missing (Critical Blocker)** |
| **Java Compiler** | `javac -version` | `/usr/bin/sh: 1: javac: not found` (Exit `127`) | **Missing (Critical Blocker)** |
| **`JAVA_HOME`** | `echo "JAVA_HOME=${JAVA_HOME:-<unset>}"` | `<unset>` | **Unset** |
| **Firebase CLI** | `firebase --version` | `15.38.1` (Exit `0`) | **Installed** |
| **Node.js Runtime** | `node -v` | `v22.23.5` | **Installed** |
| **Emulator JAR Cache** | `/root/.cache/firebase/emulators` | `No such file or directory` | **Not Cached** |
| **Emulator Config** | `firebase.json` | Rules: `firestore.rules`; Firestore Emulator `127.0.0.1:8080`; `singleProjectMode: true` | **Configured** |
| **Rules Test Helpers** | `tests/firestore/emulatorHelpers.ts` | `@firebase/rules-unit-testing@^6.0.0`, `TEST_PROJECT_ID = 'demo-smartcare-clinic'`, health probe `http://127.0.0.1:8080/` | **Configured** |
| **Package Scripts** | `package.json` | `test:rules`, `test:concurrency`, `test:emulator`, `test:unit` | **Configured** |
| **Firestore Rules** | `firestore.rules` | 2,080 lines; role, branch, patient-record isolation & final `match /{document=**} { allow read, write: if false; }` | **Present (Local Only — Not Deployed)** |

### Java Compatibility Analysis & Recommendation
- **Discrepancy Observed:** System inspection confirmed no `jdk`, `jre`, or `openjdk` packages or binaries are installed in `/usr/lib/jvm`, `/opt`, or `PATH` (system Java settings were **not** modified).
- **JDK Compatibility Note:** Even if JDK 26.0.2 were present on another host, JDK 26 is a non-LTS release and older `cloud-firestore-emulator` Java builds can fail under newer non-LTS JVMs due to strict module/reflection boundaries or security-manager removals.
- **Recommended JDK:** Install **Eclipse Temurin / OpenJDK 21 LTS** (or **JDK 17 LTS**) on a verification workstation or CI runner, export `JAVA_HOME`, add `$JAVA_HOME/bin` to `PATH`, verify `java -version`, and run `npm run test:emulator`.

---

## 2. Executed Commands, Startup Output & Test Counts

All commands below were executed locally against the workspace without touching production Firestore or deploying any rules.

### A. `npm run test:emulator`
- **Command:** `firebase emulators:exec --only firestore "vitest run tests/firestore"`
- **Exit Code:** `1`
- **Emulator Startup / Shutdown Output:**
  ```text
  i  emulators: Shutting down emulators.
  Error: Could not spawn `java -version`. Please make sure Java is installed and on your system PATH.
  ```
- **Result:** Emulator failed to launch; Vitest inside `emulators:exec` never started.

### B. `npm run test:rules`
- **Command:** `vitest run tests/firestore/securityRules.test.ts`
- **Exit Code:** `1`
- **Suite Result:** `1 failed (1)` suite (`beforeAll` hook failed in `createClinicTestEnvironment` at `tests/firestore/emulatorHelpers.ts:56`)
- **Test Counts:** **`0 passed` | `0 failed assertions` | `39 skipped (39)`**
- **Error Output:**
  ```text
  Error: Firestore Emulator is not reachable at 127.0.0.1:8080. Start the emulator with "npm run test:emulator" (requires Java JDK 17+ or 21+).
  ```

### C. `npm run test:concurrency`
- **Command:** `vitest run tests/firestore/concurrency.test.ts`
- **Exit Code:** `1`
- **Suite Result:** `1 failed (1)` suite (`beforeAll` hook failed in `createClinicTestEnvironment`)
- **Test Counts:** **`0 passed` | `0 failed assertions` | `6 skipped (6)`**
- **Error Output:** Same unreachable emulator error at `127.0.0.1:8080`.

### D. `npx vitest run tests/firestore` (All 4 Emulator Suites)
- **Command:** `npx vitest run tests/firestore`
- **Exit Code:** `1`
- **Suite Summary:** **`4 failed suites (4)`** (`beforeAll` unreachable at `127.0.0.1:8080`)
- **Aggregate Emulator Test Counts:** **`0 passed` | `50 skipped (50)`**

| Test File | Suite Description | Suite Status | Executed | Passed | Skipped |
| :--- | :--- | :--- | :---: | :---: | :---: |
| `tests/firestore/securityRules.test.ts` | Firestore Security Rules Suite (Emulator) | `FAIL (beforeAll)` | `0` | `0` | `39` |
| `tests/firestore/concurrency.test.ts` | Firestore Transaction & Concurrency Suite (Emulator) | `FAIL (beforeAll)` | `0` | `0` | `6` |
| `tests/firestore/medicalRecordsSecurity.test.ts` | Phase 21 Medical Records & Clinical Privacy Rules (Emulator) | `FAIL (beforeAll)` | `0` | `0` | `3` |
| `tests/firestore/persistenceIntegration.test.ts` | Stage 7.1 Persistence & Security Rules Integration Suite (Emulator) | `FAIL (beforeAll)` | `0` | `0` | `2` |
| **Total Emulator Suites (`tests/firestore`)** | **All 4 Suites** | **`4 Failed Setup`** | **`0`** | **`0`** | **`50`** |

### E. Non-Emulator Unit & Static Checks (Context Only — Not Rules Verification)
- **`npm run test:unit`** (`vitest run tests/unit`): **Exit Code `0`** — `82 passed (82)` test files, `680 passed (680)` unit tests (includes static rules text assertions in `tests/unit/stage7_1FirestoreContract.test.ts` and `tests/unit/authFirestoreGate.test.ts`, which do **not** evaluate rules against the Firestore Emulator runtime).

---

## 3. Security Rules & Persistence Verification Matrix (Skipped / Unexecuted)

Every item below reflects existing test coverage written in `tests/firestore/*.test.ts` mapped against `firestore.rules`. **Because the emulator could not start, none of these rules evaluations executed at runtime.**

| Requirement | Mapped Emulator Test Coverage | Emulator Execution Status | Notes / Coverage Observations |
| :--- | :--- | :--- | :--- |
| **Unauthenticated user denied** | `securityRules.test.ts` (Sections A, Phase 54), `medicalRecordsSecurity.test.ts` (`unauthCtx`) | **NOT EXECUTED (SKIPPED)** | Tests assert unauthenticated read/write denials; only `/test/connection` `allow get: if true;` exists as a read-only probe. |
| **Authorized Admin access & unauthorized Admin limits** | `persistenceIntegration.test.ts`, `medicalRecordsSecurity.test.ts`, `securityRules.test.ts` (Phase 31, 42, 43) | **NOT EXECUTED (SKIPPED)** | Admin allowed for `users` approval, `pilotControls`, `backupHistory` create; Admin blocked from clinical Rx approval/forging (`medicalRecordsSecurity.test.ts`), clinical deletes, and `auditLogs` mutation. |
| **Doctor permissions** | `medicalRecordsSecurity.test.ts`, `persistenceIntegration.test.ts`, `securityRules.test.ts` (I, J, K, L, M, O, Q, R, Phase 55) | **NOT EXECUTED (SKIPPED)** | Doctor consultation/Rx draft, approval, revision history, diagnostic orders/verification, certificates, and `pilotApprovals` (`Doctor` role). |
| **Pharmacist permissions** | `medicalRecordsSecurity.test.ts`, `persistenceIntegration.test.ts`, `securityRules.test.ts` (G, Phase 89, 93) | **NOT EXECUTED (SKIPPED)** | Pharmacist `medicines` persistence, `Approved`-only Rx reads, blocked from patient creation/updates, consultations, and patient document uploads. |
| **Receptionist permissions** | `persistenceIntegration.test.ts`, `medicalRecordsSecurity.test.ts`, `securityRules.test.ts` (A, Phase 54, 56, 89) | **NOT EXECUTED (SKIPPED)** | Receptionist patient registration/archiving, queue/appointments, blocked from clinical consultations, Rx approval, and cross-role `pilotApprovals`. |
| **Accountant permissions** | `persistenceIntegration.test.ts`, `medicalRecordsSecurity.test.ts`, `securityRules.test.ts` (I, J, K, Phase 55, 90, 91, 92, 93) | **NOT EXECUTED (SKIPPED)** | Accountant allowed for `invoices` / `payments` create, billing/insurance scope; denied clinical consultations, prescriptions, diagnostics, and transport non-billing fields. |
| **Patient isolation** | `medicalRecordsSecurity.test.ts`, `persistenceIntegration.test.ts`, `securityRules.test.ts` (A, F, G, K, N, Phase 56, 89, 91, 92) | **NOT EXECUTED (SKIPPED)** | Patient 1 vs Patient 2 isolation; Draft/unapproved consultation, prescription, lab/imaging report, and unapproved `patientDocuments` denial. |
| **Privilege escalation blocked** | `persistenceIntegration.test.ts`, `securityRules.test.ts` (I, J, R) | **NOT EXECUTED (SKIPPED)** | Self-signup forced to `status: 'pending'` and non-Admin role; blocked self-approval, `linkedPatientDocId` tampering, `labAuthorized` / `clinicalAuditorAuthorized` self-grant. |
| **Branch isolation** | `securityRules.test.ts` (Section R `qa-r-crossbranch` in `branch-south`, Phase 54 `apt-north-branch-1` in `branch-north`, Phase 92) | **NOT EXECUTED (SKIPPED)** | Staff cross-branch writes/updates tested in emulator suite (`canStaffAccessBranch` in `firestore.rules`). |
| **Audit logs append-only & immutable** | `persistenceIntegration.test.ts` (`auditLogs` create/read/tamper/delete), `securityRules.test.ts` (`patientDocumentEvents`, `patientConsentHistory`, Phase 92 audits) | **NOT EXECUTED (SKIPPED)** | `allow update, delete: if false;` on `auditLogs/{logId}` and `audit_logs/{logId}` awaits live emulator assertion. |
| **Pilot approvals & pilot controls protection** | `persistenceIntegration.test.ts` (`pilotApprovals` matching `reviewerRole`, `pilotControls` Admin-only) | **NOT EXECUTED (SKIPPED)** | Cross-role `pilotApprovals` write and Doctor `pilotControls` activation attempt tested in `persistenceIntegration.test.ts`. |
| **Unmatched catch-all path denial** | Static in `firestore.rules` lines 2075–2077 (`match /{document=**} { allow read, write: if false; }`) | **NOT EXECUTED (NO DEDICATED EMULATOR CASE)** | Confirmed statically in `firestore.rules` and `stage7_1FirestoreContract.test.ts`, but no explicit unmatched collection path `assertFails` case exists in `tests/firestore/securityRules.test.ts` yet; recommended to add when running on JDK 21 LTS. |

---

## 4. Safety, Production Isolation & Issue Register Impact

- **Production Firestore Untouched:** No rules were deployed, no production collections were read or written, no project settings were modified, and only fictional test identities (`@smartcare.test`, `demo-smartcare-clinic`) exist in `tests/firestore/*`.
- **Issue Register Status (`SMARTCARE_PILOT_ISSUE_LOG.md`):**
  - **`ISS-001` (Critical — Blocks Pilot):** Remains **`Open`** because live Firestore Emulator rules execution (`npm run test:rules` / `npm run test:emulator`) could not run without Java in the container.
  - **`ISS-004` (High — Blocks Pilot):** Remains **`Open`**.
  - **`ISS-006` (Critical — Blocks Pilot):** Remains **`Open`**.
- **Pilot Governance Gate:** Pilot remains strictly **`NOT APPROVED — PILOT BLOCKED`**.

---

## 5. Required Next Steps to Achieve `FIRESTORE EMULATOR SECURITY VERIFIED`

1. **Provision Compatible JDK on Verification Host / CI:** Install **OpenJDK / Eclipse Temurin 21 LTS** (or 17 LTS), ensure `java -version` and `javac -version` succeed on `PATH`, and avoid non-LTS JDK 26 if emulator JAR compatibility issues occur.
2. **Execute All Emulator Suites:** Run `npm run test:emulator` (`firebase emulators:exec --only firestore "vitest run tests/firestore"`) and confirm **4/4 test files and 50/50 tests pass** (plus add an explicit unmatched-path catch-all `assertFails` test in `tests/firestore/securityRules.test.ts`).
3. **Human Review & Deployment:** Re-run Stage 7.2 verification with captured emulator pass logs before requesting Admin sign-off to deploy `firestore.rules` (`ISS-001`).

---

*End of Stage 7.2 Firestore Emulator Rules Verification Report.*
