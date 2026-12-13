# SmartCare Clinic — Consolidated Final Verification & Pilot Test Plan (`SMARTCARE_CONSOLIDATED_TEST_PLAN.md`)

**Objective:** Single consolidated testing cycle combining automated code/build verification, Windows Firestore Emulator rules + transaction testing (`ISS-001`), and live supervised 5-role pilot acceptance (`SCN-01`–`SCN-11`, `ISS-004`, `ISS-006`) so only **one** download-and-test pass is required prior to controlled pilot activation.

**Zero-Risk Rule:** Never connect automated tests to production Firestore, never import real patient records during pilot testing, and never deploy live until **Part A** and **Part B** both pass cleanly.

---

## Part A — Automated Build & Local Windows Firestore Emulator Verification (`ISS-001`)

### 1. Prerequisites on Windows Machine
- **Node.js `20+` / `22+`** and `npm`
- **Java OpenJDK `21 LTS` or `17 LTS`** (e.g., Eclipse Temurin) on `PATH` with `JAVA_HOME` configured *(required by Firebase Firestore Emulator; non-LTS JDK 26+ is not recommended)*
- **Firebase CLI** (`npm install -g firebase-tools` if not already installed globally, since `firebase-tools` is not in `package.json`)

> **Important Repo Facts:** `package-lock.json` and `.firebaserc` are not present; always run `npm install` (not `npm ci`), and pass `--project demo-smartcare-clinic` so the emulator always runs strictly offline on `127.0.0.1:8080`.

### 2. Single-Pass Commands (Run in Project Root)

#### Windows Command Prompt (`CMD`)
```bat
java -version
javac -version
node -v
npm -v
firebase --version

npm install
npm run lint
npm run build
npm run test:unit
npm run test:emulator
```

#### Windows PowerShell
```powershell
java -version
javac -version
node -v
npm -v
firebase --version

npm install
npm run lint
npm run build
npm run test:unit
npm run test:emulator
```

### 3. Expected Automated Pass Criteria
| Command | Scope | Expected Result |
| :--- | :--- | :--- |
| `npm run lint` | TypeScript (`tsc --noEmit`) | Exit code `0` |
| `npm run build` | Production Vite SPA + PWA manifest (`vite build`) | Build succeeds cleanly with zero secrets bundled |
| `npm run test:unit` | All 83 unit suites (`tests/unit/*.test.ts`) | **`83 passed (83)`, `685 passed (685)`** |
| `npm run test:emulator` | `firebase emulators:exec --only firestore --project demo-smartcare-clinic "vitest run tests/firestore"` | Emulator starts on `127.0.0.1:8080`, **`4 passed (4)` suites, `52 passed (52)` tests** (`securityRules`: `41`, `concurrency`: `6`, `medicalRecordsSecurity`: `3`, `persistenceIntegration`: `2`), and shuts down cleanly |

---

## Part B — Pilot Environment Prep (Only After Part A Passes `100%`)

1. **Pilot Build Configuration:** Set `.env.local` (or hosting build environment) to:
   ```env
   VITE_DISABLE_DEMO_SANDBOX=true
   VITE_R2_PRESIGN_ENDPOINT=
   ```
   *(Set `VITE_R2_PRESIGN_ENDPOINT` only if the authenticated Cloudflare R2 signer Worker for `ISS-003` is deployed and verified.)*
2. **Firebase Rules Deployment (`ISS-001`):** After explicit Clinic Admin approval of the target Pilot Firebase project (`smartcare-clinic-eabc0` or a separately approved pilot project), deploy rules strictly with:
   ```bash
   firebase deploy --only firestore:rules
   ```
3. **Bootstrap Admin & Fictional Identities:** Sign in with Primary Admin (`nitesh933438@gmail.com` with verified email), create/approve fictional test staff accounts for `Doctor`, `Pharmacist`, `Receptionist`, `Accountant`, and assign branches (`branch-main`, `branch-north`).

---

## Part C — Supervised Fictional Pilot Scenarios (`SCN-01`–`SCN-11`, `ISS-004`, `ISS-006`)

All scenarios below mirror `PilotApprovalPage.tsx` (`src/lib/pilotApproval.ts`) using **fictional records only** (`Aarav Mehta`, `SC-2026-1041`, etc.):

| Scenario | Owner Role | Test Actions & Negative Checks | Pass Criterion |
| :---: | :--- | :--- | :--- |
| **SCN-01** | `Receptionist` | Register fictional patient (`Aarav Mehta`, `+91-90000-1041`, Main Branch); test duplicate phone lookup; book repeat visit. | Unique ID assigned; duplicate prevented; visit enters Main Branch queue. |
| **SCN-02** | `Doctor` | Record OPD consultation (complaint, vitals, diagnosis) with zero medicines; generate consultation invoice. | Consultation persists under Main Branch; invoice matches fee. |
| **SCN-03** | `Pharmacist` | Walk-in OTC medicine sale in Pharmacy POS using FEFO batch selection. | Nearest-expiry batch selected; stock decremented; cash ledger & audit log written. |
| **SCN-04** | `Doctor` + `Pharmacist` | Combined OPD consultation + prescribed medicine dispensed against stock batch. | Combined bill reconciles consultation fee + batch quantity accurately. |
| **SCN-05** | `Doctor` | Create Draft prescription (check Patient Portal -> hidden); toggle Doctor Approval (check Patient Portal -> visible read-only). | Draft stays hidden from patient; patient cannot edit approved Rx. |
| **SCN-06** | `Pharmacist` | Attempt to dispense an expired fictional batch vs valid FEFO batch. | Hard validation blocks expired batch; FEFO batch completes cleanly. |
| **SCN-07** | `Accountant` | Collect full/partial invoice payment; execute supervised refund with approval reason. | Net ledger adjusts accurately; immutable audit log appended; Accountant blocked from clinical notes. |
| **SCN-08** | `Receptionist` | Book 2 fictional appointments; check in to queue; progress through `In Consultation` -> `Completed`; check double-book slot. | Sequential token numbers assigned; slot collision rejected atomically. |
| **SCN-09** | `Patient` | Sign into Patient Portal as Patient A (`patient1`); attempt cross-patient read (`patient2`) or staff collection query; test Referrals (`referrals`), `patientPortal`, `itInfrastructure`, and `medicalGas` route RBAC. | Patient A sees only own approved linked records; cross-patient & staff queries return permission denied. |
| **SCN-10** | `Admin` / `Doctor` | Upload/inspect private lab PDF metadata (`Clinical Staff Only`) under Main Branch; attempt download from North Branch staff account. | Main Branch authorized download logs audit event + checksum; North Branch blocked. |
| **SCN-11** | `Admin` | Open `Settings -> Backup & Recovery`; export full pilot bundle; verify manifest SHA-256; run staged restore test (`ISS-004`). | Checksum validates; staged restore reconciles counts and writes audit record. |

---

## Part D — Final 5-Role Human Sign-Off (`ISS-006`)

Once Parts A–C complete with **zero Critical/High failures**:
1. Collect staff training acknowledgements in `SMARTCARE_STAFF_TRAINING_CHECKLIST.md`.
2. Each designated reviewer (`Doctor`, `Pharmacist`, `Receptionist`, `Accountant`, `Admin`) logs into `Pilot Approval` (`pilotApproval` module), records genuine observations, marks `SCN-01`–`SCN-11` outcomes, and submits explicit **`APPROVED`** status.
3. Only after all 5 roles show `APPROVED` and `ISS-001`, `ISS-004`, `ISS-006` (and `ISS-003` if R2 active) are closed may the Clinic Admin flip `pilotControls` to active supervised pilot.

---

*End of SmartCare Clinic Consolidated Final Verification & Pilot Test Plan.*
