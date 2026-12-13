# Stage 7.3 — Local Firestore Emulator Security Verification Report

**Application:** SmartCare Clinic  
**Stage:** Stage 7.3 — Local Firestore Emulator Security Verification  
**Report Date:** December 13, 2026  
**Target Firebase App Project (Untouched):** `smartcare-clinic-eabc0` / Database `ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f`  
**Isolated Emulator Test Project ID:** `demo-smartcare-clinic`  
**Windows Execution Status:** **`PENDING USER ACTION`**  
**Final Stage 7.3 Classification:** **`NOT VERIFIED — CRITICAL ISSUES FOUND`**

> **Verification Honesty Statement:** This AI Studio container cannot run local Windows commands and has no Java JDK/JRE installed (`java: not found`). Consequently, **0 of 50** Firestore Emulator tests executed here (all 50 were skipped because the emulator could not start). **No claim is made that the 50 tests passed.** Full commands for Windows CMD and PowerShell are provided below for execution on the user's Windows development machine (`PENDING USER ACTION`).

---

## 1. Inspected Project Configuration & Missing Components

Every configuration file and rules test artifact was inspected directly without inventing scripts or configuration:

| Component | Status | Observed Details |
| :--- | :--- | :--- |
| **`package.json`** | Present | Defines `test:unit` (`vitest run tests/unit`), `test:rules` (`vitest run tests/firestore/securityRules.test.ts`), `test:concurrency` (`vitest run tests/firestore/concurrency.test.ts`), and `test:emulator` (`firebase emulators:exec --only firestore "vitest run tests/firestore"`). Uses `@firebase/rules-unit-testing@^6.0.0`, `firebase@^13.4.0`, `vitest@^5.1.2`. |
| **`firebase-tools` in `package.json`** | **MISSING from `devDependencies`** | `firebase` CLI (`15.38.1`) is installed globally at `/usr/local/bin/firebase` in this container, **not** declared in `package.json`. On a Windows machine without global `firebase-tools`, `npm run test:emulator` will fail unless `firebase-tools` is installed globally (`npm install -g firebase-tools`) or invoked via `npx`. |
| **`package-lock.json`** | **MISSING** | Only `bun.lock` is present in the project root. On Windows using `npm`, `npm ci` cannot run; use `npm install`. |
| **`.firebaserc`** | **MISSING** | No `.firebaserc` project alias file exists in the repository root. Because `firebase.json` enables `"singleProjectMode": true` and `tests/firestore/emulatorHelpers.ts` uses `TEST_PROJECT_ID = 'demo-smartcare-clinic'`, Windows commands should explicitly pass `--project demo-smartcare-clinic` to guarantee offline single-project emulator isolation without touching `smartcare-clinic-eabc0`. |
| **`firebase.json`** | Present | Configures `"firestore": { "rules": "firestore.rules" }` and `"emulators": { "firestore": { "host": "127.0.0.1", "port": 8080 }, "singleProjectMode": true }`. |
| **`firestore.rules`** | Present (Local Only) | 2,080 lines enforcing auth checks, role-based access, branch isolation, patient ownership, immutable audit logs, pilot governance restrictions, and final default-deny (`match /{document=**} { allow read, write: if false; }`). Not deployed to production. |
| **Rules Test Suites (`tests/firestore/`)** | Present (4 suites, 50 tests) | `securityRules.test.ts` (39 tests), `concurrency.test.ts` (6 tests), `medicalRecordsSecurity.test.ts` (3 tests), `persistenceIntegration.test.ts` (2 tests), plus `emulatorHelpers.ts` and `appointmentTxService.ts`. |
| **`vitest.config.ts`** | Present | Node test environment, `testTimeout: 20000`, `hookTimeout: 20000`, `fileParallelism: false` (prevents multi-worker Firestore emulator races), `include: ['tests/**/*.test.ts']`. |
| **Java JDK / JRE (AI Studio Container)** | **MISSING** | `java -version` and `javac -version` both return `not found` (Exit `127`); `JAVA_HOME` is unset. System Java settings were **not** modified. |

---

## 2. Safe Emulator Isolation Guarantees

Before running on Windows, verify these built-in safety boundaries:
1. **Local Host & Port Only:** `firebase.json` binds Firestore Emulator strictly to `127.0.0.1:8080`, and `tests/firestore/emulatorHelpers.ts` checks `http://127.0.0.1:8080/` returns `"Ok"` before running tests.
2. **Isolated Demo Project ID (Never Production):** `tests/firestore/emulatorHelpers.ts` hardcodes `TEST_PROJECT_ID = 'demo-smartcare-clinic'`. Passing `--project demo-smartcare-clinic` to `firebase emulators:exec` triggers Firebase CLI's offline `demo-*` mode, guaranteeing zero requests to `smartcare-clinic-eabc0` (`ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f`).
3. **Ephemeral, Fictional Data & Clean Shutdown:** All suites seed fictional `@smartcare.test` identities, clear state via `testEnv.clearFirestore()` before every test, call `testEnv.cleanup()` in `afterAll`, and `firebase emulators:exec` starts and shuts down the emulator automatically on exit.

---

## 3. Windows Local Execution Commands (`PENDING USER ACTION`)

> **Prerequisite on Windows:** Install **OpenJDK 21 LTS** or **OpenJDK 17 LTS** (e.g., Eclipse Temurin) if not already installed, ensure `JAVA_HOME` points to that JDK, and confirm `%JAVA_HOME%\bin` is on `PATH`. Do not use non-LTS JDK 26 if emulator JAR startup errors occur.

### Option A — Windows Command Prompt (`CMD`)

```bat
REM 1. Check Java (expect OpenJDK 21 LTS or 17 LTS)
java -version
javac -version
where java
echo %JAVA_HOME%

REM 2. Check Node.js and npm
node -v
npm -v

REM 3. Check or install Firebase CLI (not listed in package.json devDependencies)
firebase --version
REM If firebase is missing, install globally:
npm install -g firebase-tools
firebase --version

REM 4. Install project dependencies (package-lock.json is absent, so use npm install)
npm install

REM 5. Run all 4 Firestore Emulator test suites (50 tests) with isolated demo project and auto-shutdown
firebase emulators:exec --only firestore --project demo-smartcare-clinic "npx vitest run tests/firestore"
```

*Optional individual suite runs inside a separate CMD emulator session:*
```bat
REM Terminal 1: Start Firestore Emulator locally (stop later with Ctrl+C)
firebase emulators:start --only firestore --project demo-smartcare-clinic

REM Terminal 2: Verify emulator endpoint and run individual suites
set FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
npm run test:rules
npm run test:concurrency
npx vitest run tests/firestore/medicalRecordsSecurity.test.ts
npx vitest run tests/firestore/persistenceIntegration.test.ts
npx vitest run tests/firestore
```

---

### Option B — Windows PowerShell

```powershell
# 1. Check Java (expect OpenJDK 21 LTS or 17 LTS)
java -version
javac -version
Get-Command java | Select-Object Source
$env:JAVA_HOME

# 2. Check Node.js and npm
node -v
npm -v

# 3. Check or install Firebase CLI (not listed in package.json devDependencies)
firebase --version
# If firebase is missing, install globally:
npm install -g firebase-tools
firebase --version

# 4. Install project dependencies (package-lock.json is absent, so use npm install)
npm install

# 5. Run all 4 Firestore Emulator test suites (50 tests) with isolated demo project and auto-shutdown
firebase emulators:exec --only firestore --project demo-smartcare-clinic "npx vitest run tests/firestore"
```

*Optional individual suite runs inside a separate PowerShell emulator session:*
```powershell
# Terminal 1: Start Firestore Emulator locally (stop later with Ctrl+C)
firebase emulators:start --only firestore --project demo-smartcare-clinic

# Terminal 2: Run individual suites against 127.0.0.1:8080
$env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080"
npm run test:rules
npm run test:concurrency
npx vitest run tests/firestore/medicalRecordsSecurity.test.ts
npx vitest run tests/firestore/persistenceIntegration.test.ts
npx vitest run tests/firestore
```

---

## 4. Recorded Evidence in Current Execution Environment

| Metric / Command | Exact Observed Output / Version | Exit Code |
| :--- | :--- | :---: |
| `java -version` | `/usr/bin/sh: 1: java: not found` | `127` |
| `javac -version` | `/usr/bin/sh: 1: javac: not found` | `127` |
| `node -v` | `v22.23.5` | `0` |
| `npm -v` | `10.9.9` | `0` |
| `firebase --version` | `15.38.1` (`/usr/local/bin/firebase`) | `0` |
| `npm run test:emulator` | `i  emulators: Shutting down emulators.` / `Error: Could not spawn \`java -version\`. Please make sure Java is installed and on your system PATH.` | `1` |
| `firebase emulators:exec --only firestore --project demo-smartcare-clinic "vitest run tests/firestore"` | `i  emulators: Shutting down emulators.` / `Error: Could not spawn \`java -version\`. Please make sure Java is installed and on your system PATH.` | `1` |
| `npm run test:rules` | `1 failed` suite (`tests/firestore/securityRules.test.ts`), `0 passed`, `39 skipped (39)` — `Firestore Emulator is not reachable at 127.0.0.1:8080` | `1` |
| `npm run test:concurrency` | `1 failed` suite (`tests/firestore/concurrency.test.ts`), `0 passed`, `6 skipped (6)` — `Firestore Emulator is not reachable at 127.0.0.1:8080` | `1` |
| `npx vitest run tests/firestore` | `4 failed suites (4)`, `0 passed`, `50 skipped (50)` across all 4 suites (`39 + 6 + 3 + 2 = 50`) | `1` |
| Emulator Shutdown Result | Did not start; aborted immediately (`i  emulators: Shutting down emulators.`) due to missing `java` binary | `1` |

---

## 5. Expected 50-Test Verification Matrix (`PENDING USER ACTION`)

Once executed on Windows with OpenJDK 21 LTS / 17 LTS, record the actual pass/fail/skip counts for these 4 suites and security objectives:

| Suite File | Expected Tests | Security & Persistence Scope Covered | Current Status |
| :--- | :---: | :--- | :--- |
| `tests/firestore/securityRules.test.ts` | `39` | Unauthenticated denial; Receptionist/Doctor/Pharmacist/Accountant/Admin RBAC; cross-branch isolation (`qa-r-crossbranch`, `apt-north-branch-1`); patient record isolation & approved-only reads; `labAuthorized` / `clinicalAuditorAuthorized` escalation prevention; private `patientDocuments` & append-only events; Admin-only `backupHistory` | `PENDING USER ACTION` (0 run, 39 skipped here) |
| `tests/firestore/concurrency.test.ts` | `6` | Real emulator Firestore transactions across `appointments`, `appointmentSlots`, `queueCounters`, `doctorDaySchedules` (race conflicts, overlap rejection, sequential token allocation, idempotency, reschedule/cancel atomicity) | `PENDING USER ACTION` (0 run, 6 skipped here) |
| `tests/firestore/medicalRecordsSecurity.test.ts` | `3` | Least-privilege consultation/visit/prescription reads; Doctor-only Rx approval & revision history; Archived patient block & zero hard deletes | `PENDING USER ACTION` (0 run, 3 skipped here) |
| `tests/firestore/persistenceIntegration.test.ts` | `2` | Staff/patient signup profile persistence (`pending` lock, self-escalation prevention); clinical/pharmacy/billing persistence; immutable `auditLogs` (`update`/`delete` denied); `pilotApprovals` matching `reviewerRole` & Admin-only `pilotControls` | `PENDING USER ACTION` (0 run, 2 skipped here) |
| **Total** | **`50`** | **All 4 Emulator Suites** | **`PENDING USER ACTION` (`0 passed`, `50 skipped` here)** |

*Note on Default-Deny Catch-All Test Coverage:* `firestore.rules` explicitly terminates with `match /{document=**} { allow read, write: if false; }` (lines 2075–2077, verified statically by `tests/unit/stage7_1FirestoreContract.test.ts`), though an explicit unmatched-collection `assertFails` case has not yet been added to `tests/firestore/securityRules.test.ts` to keep the 50-test baseline unaltered until Windows execution completes.

---

## 6. Next Steps to Complete Stage 7.3

1. Run the Windows **CMD** or **PowerShell** commands in Section 3 on the Windows development machine with **OpenJDK 21 LTS** (or JDK 17 LTS).
2. Capture and share the complete terminal output showing:
   - `java -version`, `node -v`, `npm -v`, `firebase --version`
   - Emulator startup (`127.0.0.1:8080`)
   - Vitest summary showing `4 passed (4)` suites and `50 passed (50)` tests (or any failures if encountered, so they can be fixed safely without weakening rules)
   - Clean emulator shutdown output and exit code `0`.
3. Keep `ISS-001` **`Open`** and pilot status **`NOT APPROVED — PILOT BLOCKED`** until those 50 emulator results are verified and recorded.

---

*End of Stage 7.3 Local Firestore Emulator Security Verification Report.*
