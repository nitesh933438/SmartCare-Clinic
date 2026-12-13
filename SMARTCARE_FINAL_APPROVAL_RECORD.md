# SMARTCARE CLINIC — CONSOLIDATED BROWSER VERIFICATION & 5-ROLE HUMAN APPROVAL RECORD

**Document ID:** `SMARTCARE_FINAL_APPROVAL_RECORD.md`  
**Firebase Project ID:** `smartcare-clinic-eabc0`  
**Firestore Database:** `ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f`  
**Primary Clinic Admin:** `nitesh933438@gmail.com`  
**Environment Mandate:** Fictional patients, fictional transactions, and isolated test accounts ONLY. No real patient PII/PHI permitted.  
**Current Gate Status:** **`NOT APPROVED — EXTERNAL VERIFICATION & 5-ROLE APPROVAL PENDING`**

---

## Part A — Automated Windows Verification Run Record (`SMARTCARE_WINDOWS_FINAL_VERIFICATION.ps1`)

Execute once on the target Windows workstation:
```powershell
powershell -ExecutionPolicy Bypass -File .\SMARTCARE_WINDOWS_FINAL_VERIFICATION.ps1
```

| Stage | Verification Check | Expected Criterion | Windows Execution Status | Date / Operator | Notes / Output Summary |
| :---: | :--- | :--- | :---: | :--- | :--- |
| **1** | Prerequisites (`node`, `npm`, `java`, `javac`, `firebase`) | Node 20/22 LTS, OpenJDK 17/21 LTS, Firebase CLI installed | `PENDING` | | |
| **2** | Dependencies (`npm install`) | Exit `0` (zero errors) | `PENDING` | | |
| **3** | Config & Isolation (`firebase.json`, `.env.local`, helpers) | `demo-smartcare-clinic` @ `127.0.0.1:8080`, zero `VITE_*` secrets | `PENDING` | | |
| **4** | Unit & Mocked Tests (`tests/unit`) | `86` files, `702` passed (`684` pure + `18` mocked), `0` skipped | `PENDING` | | *(Container Phase D baseline passed `702 / 702`)* |
| **5** | TypeScript (`typecheck` + `typecheck:firestore`) | Exit `0` on both commands | `PENDING` | | *(Container Phase D baseline passed)* |
| **6** | Vite + PWA Build (`npm run build`) | `dist/index.html`, `dist/sw.js`, `dist/manifest.webmanifest` present | `PENDING` | | *(Container Phase D baseline passed)* |
| **7** | **Real Isolated Firestore Emulator (`tests/firestore`)** | **`4` files, `52 / 52` passed (`41` + `6` + `3` + `2`), `0` skipped** | **`NOT EXECUTED (0 / 52)`** | | *Blocks pilot & rules deploy (`ISS-001`)* |

---

## Part B — External Infrastructure Verification Sign-Offs

| Gate ID | Infrastructure Verification | Required Evidence / Outcome | Status | Verified By | Date |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **ISS-001** | **Firestore Emulator 52-Test Run + Rules Inspection** | `52 / 52` tests pass against `demo-smartcare-clinic`; Admin inspects `firestore.rules` diff before any `firebase deploy --only firestore:rules`. | **`PENDING`** | | |
| **ISS-003** | **Private Document Storage Mode (R2 Worker OR Metadata-Only)** | Mark active mode: `[ ] Metadata-only (VITE_R2_PRESIGN_ENDPOINT empty)` OR `[ ] Live R2 Worker verified (HTTPS presign + Firebase token + cross-branch denial)`. | **`PENDING (CONDITIONAL)`** | | |
| **ISS-004** | **Staged Backup Export & Recovery Drill** | Full JSON backup exported, SHA-256 manifest verified, `runRecoveryVerificationSuite()` `5 / 5` checks pass, `RESTORE` staged drill reconciles counts, `backupHistory` logged. | **`PENDING`** | | |

---

## Part C — Consolidated 11-Scenario Browser Verification Record (`SCN-01` – `SCN-11`)

Run against the pilot-configured build (`VITE_APP_ENV=pilot`, `VITE_DISABLE_DEMO_SANDBOX=true`) using **fictional data only** (`Demo Sandbox` buttons must remain hidden). Record exact fictional IDs/invoice numbers and mirror final outcomes into **Settings / Pilot Approval (`PilotApprovalPage`)**.

| ID | Scenario Title | Owner Role | Fictional Test Inputs | Expected Pass Outcome | Executed By | Date | Fictional Record Ref | Result (`PASS`/`FAIL`/`NOT EXECUTED`) | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| **SCN-01** | Patient registration and repeat visits | `Receptionist` | Fictional patient `Aarav Mehta` (`+91-90000-1041`), Main Branch, repeat OPD visit. | Unique patient ID created; duplicate phone check prevents duplicate profile; repeat visit updates queue. | | | | `NOT EXECUTED` | |
| **SCN-02** | Consultation-only | `Doctor` | Fictional OPD visit with chief complaint, vitals, clinical assessment, and zero pharmacy items. | Consultation saved under active branch; consultation-only fee invoice generated cleanly. | | | | `NOT EXECUTED` | |
| **SCN-03** | Medicine-only sale | `Pharmacist` | Walk-in fictional OTC medicine sale via Pharmacy POS with batch/FEFO selection. | Stock batch decremented; invoice & payment recorded; `stockMovements` and audit log appended. | | | | `NOT EXECUTED` | |
| **SCN-04** | Consultation plus medicines | `Doctor` | Combined Doctor OPD consultation + prescribed medicine dispensed by Pharmacist. | Combined invoice reconciles consultation fee and dispensed batch line items accurately. | | | | `NOT EXECUTED` | |
| **SCN-05** | Prescription approval | `Doctor` | Draft prescription created then explicitly approved by Doctor before portal release. | `Draft` Rx stays hidden from Patient Portal; `Approved` Rx becomes read-only visible. | | | | `NOT EXECUTED` | |
| **SCN-06** | Pharmacy stock and expiry | `Pharmacist` | Attempt to dispense an expired fictional batch vs nearest non-expired FEFO batch. | Expired/quarantined batch hard-blocked; non-expired FEFO batch succeeds cleanly. | | | | `NOT EXECUTED` | |
| **SCN-07** | Billing and refunds | `Accountant` | Partial/full split payment followed by supervised refund request & approval. | Net ledger reconciles accurately in paise; immutable audit event recorded; Accountant blocked from clinical edits. | | | | `NOT EXECUTED` | |
| **SCN-08** | Appointments and queue | `Receptionist` | Book 2 fictional appointments, test slot collision rejection, check-in, in-consultation, completed. | Sequential token ordering holds; overlapping booking blocked; live queue transitions accurately. | | | | `NOT EXECUTED` | |
| **SCN-09** | Patient portal isolation | `Patient` | Fictional Patient A attempts to read Patient B records, draft Rx, or staff collections. | Patient A sees only own approved linked records; cross-patient, draft Rx, and staff reads denied. | | | | `NOT EXECUTED` | |
| **SCN-10** | Private document upload/download | `Admin` | Fictional lab PDF uploaded with Main Branch & clinical tag; cross-branch North staff read attempted. | Same-branch staff download succeeds with SHA-256 check (or fail-closed disclosure if metadata-only); cross-branch & unauth denied. | | | | `NOT EXECUTED` | |
| **SCN-11** | Backup and recovery | `Admin` | Clinic Admin exports fictional pilot backup JSON, runs 5-check verification suite, executes staged `RESTORE`. | SHA-256 manifest validates; `users`/`rolePermissions`/`auditLogs` stay protected; counts reconcile & `backupHistory` logged. | | | | `NOT EXECUTED` | |

### Browser Resilience & Cross-Cutting Spot Checks (Verify Alongside `SCN-01`–`SCN-11`)
- `[ ]` **`VITE_DISABLE_DEMO_SANDBOX=true` Verification:** Login page hides offline Demo Sandbox buttons cleanly.
- `[ ]` **Branch Isolation Spot Check:** Non-Admin North Branch staff cannot read Main Branch patients, invoices, or documents.
- `[ ]` **PWA / Offline / UI Checks:** App shell loads via service worker, `offline.html` fallback works cleanly, mobile drawer & desktop sidebar work at 390px and 1440px, Dark/Light theme and EN/HI switcher operate without layout overlap or crash.

---

## Part D — Mandatory Five-Role Human Approval Record (`ISS-006`)

All **five** mandatory human roles must review live fictional workflows and provide explicit `APPROVED` status both below and inside `PilotApprovalPage.tsx`. No automated, pre-filled, or delegated signatures are valid.

### Summary Sign-Off Matrix

| Role | Scope Reviewed | Reviewer Full Name | Checklist Status | Explicit Approval | Review Date | Outstanding Issues |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **Doctor** | OPD consultations, vitals, diagnosis, allergy/ADR alerts, Draft vs Approved Rx gate, zero AI autonomy | | `NOT REVIEWED` | **`PENDING`** | | `ISS-006` |
| **Pharmacist** | Medicine catalogue, batch/FEFO dispensing, expired batch hard-block, returns & stock audit logs | | `NOT REVIEWED` | **`PENDING`** | | `ISS-006` |
| **Receptionist** | Patient registration, duplicate-phone guard, appointment scheduling, queue check-in, clinical note restriction | | `NOT REVIEWED` | **`PENDING`** | | `ISS-006` |
| **Accountant** | Consultation/medicine/combined GST bills, split payments, supervised refunds, ledger reconciliation, clinical edit block | | `NOT REVIEWED` | **`PENDING`** | | `ISS-006` |
| **Admin** | `firestore.rules` 52/52 Emulator pass & deployment, pending signup security, branch/patient isolation, R2/metadata mode, backup & staged restore | `nitesh933438@gmail.com` *(Assigned — pending review)* | `NOT REVIEWED` | **`PENDING`** | | `ISS-001`, `ISS-003`, `ISS-004`, `ISS-006` |

### Role-by-Role Detailed Sign-Off Attestations

1. **Doctor (`approval-doctor`):**
   - `[ ]` OPD consultation records history, vitals, and diagnosis cleanly (`doc-1`)
   - `[ ]` Draft vs Approved prescription boundary prevents premature Patient Portal visibility (`doc-2`)
   - `[ ]` Allergies & ADR warnings surface before prescription approval (`doc-3`)
   - `[ ]` Zero autonomous AI diagnosis or prescribing (`doc-4`)
   - **Comments / Blockers:** `____________________________________________________________________`
   - **Signature & Date:** `_______________________________________________________________________`

2. **Pharmacist (`approval-pharmacist`):**
   - `[ ]` Medicine catalogue & batch stock counts reconcile with dispensed quantities (`pharm-1`)
   - `[ ]` Expired medicine batches strictly blocked from POS dispensing (`pharm-2`)
   - `[ ]` FEFO order & prescription-linked dispensing reconcile accurately (`pharm-3`)
   - `[ ]` Medicine return & inventory adjustment workflow appends audit logs (`pharm-4`)
   - **Comments / Blockers:** `____________________________________________________________________`
   - **Signature & Date:** `_______________________________________________________________________`

3. **Receptionist (`approval-receptionist`):**
   - `[ ]` Patient registration assigns unique clinic ID & flags duplicate entries (`rec-1`)
   - `[ ]` Repeat visit lookup & appointment booking update live OPD queue (`rec-2`)
   - `[ ]` Receptionist blocked from clinical prescribing and audit-log deletion (`rec-3`)
   - **Comments / Blockers:** `____________________________________________________________________`
   - **Signature & Date:** `_______________________________________________________________________`

4. **Accountant (`approval-accountant`):**
   - `[ ]` Consultation-only, medicine-only & combined bills compute GST & totals accurately (`acc-1`)
   - `[ ]` Billing refunds require approval & reconcile net revenue/cash (`acc-2`)
   - `[ ]` Accountant blocked from modifying Doctor clinical notes or prescriptions (`acc-3`)
   - **Comments / Blockers:** `____________________________________________________________________`
   - **Signature & Date:** `_______________________________________________________________________`

5. **Admin (`approval-admin`):**
   - `[ ]` Default-deny `firestore.rules` passed `52 / 52` Emulator tests (`ISS-001`) and deployed with Admin approval (`adm-1`)
   - `[ ]` Public staff signup defaults to `pending` and prevents Admin/Accountant escalation (`adm-2`)
   - `[ ]` Branch isolation & patient-to-patient Firestore isolation verified live (`adm-3`)
   - `[ ]` Live backup export and staged restore drill passed (`ISS-004`) (`adm-4`)
   - `[ ]` Staff training completion verified across pilot operators
   - **Comments / Blockers:** `____________________________________________________________________`
   - **Signature & Date:** `_______________________________________________________________________`

---

## Part E — Final Controlled Pilot Activation Gate

| Gate Condition | Required State | Current State |
| :--- | :--- | :---: |
| Windows Automated Script (`SMARTCARE_WINDOWS_FINAL_VERIFICATION.ps1`) | All 7 stages `PASS` (`0` skipped, `52 / 52` Emulator) | **`PENDING`** |
| External Infra (`ISS-001` Rules Deploy, `ISS-003` R2/Metadata decision, `ISS-004` Staged Restore) | All resolved & evidenced | **`PENDING`** |
| 11 Browser Fictional Scenarios (`SCN-01` – `SCN-11`) | `11 / 11 PASS` | **`0 / 11 EXECUTED`** |
| 5 Mandatory Role Human Approvals | `5 / 5 APPROVED` | **`0 / 5 APPROVED`** |
| **OVERALL CONTROLLED PILOT STATUS** | **`APPROVED FOR SUPERVISED PILOT`** | **`BLOCKED — DO NOT ACTIVATE`** |
