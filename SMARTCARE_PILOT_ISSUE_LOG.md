# SmartCare Clinic — Pilot Issue Log (`SMARTCARE_PILOT_ISSUE_LOG.md`)

**Stage:** Stage 7.1 — Critical Firestore Persistence, Security & Test Blocker Resolution  
**Last Audited:** December 12, 2026  
**Open Critical / Blocking Issues:** `3` (`ISS-001`, `ISS-004`, `ISS-006`)  
**Pilot Impact:** Overall pilot approval remains **`BLOCKED`** while any Critical or `Blocks Pilot = Yes` issue is Open.

---

## 1. Active Issue Register

| Issue ID | Severity | Status | Blocks Pilot | Category | Summary & Evidence | Required Action to Close |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ISS-001** | **Critical** | `Open` | **Yes** | Security | Local `firestore.rules` has been audited and hardened to zero-trust default-deny across all Phase 1–100 collections with role, branch, and patient-record isolation (verified statically by `stage7PilotApproval.test.ts` and `stage7_1FirestoreContract.test.ts`), **but live Firebase rules are NOT deployed** and `npm run test:rules` cannot run in this container because Java JDK 17+ (`java: not found`) is missing for Firebase Emulator (`127.0.0.1:8080`). | Run `npm run test:rules` in a JDK 17+ workstation/CI environment with Firebase Emulator, verify all allow/deny assertions, then obtain Admin sign-off and deploy rules. |
| **ISS-002** | **Critical** | **`Resolved`** *(Stage 7.1)* | No | Persistence | All generic stubs, no-ops, and Proxies in `src/lib/firestore.ts` have been replaced with real Firebase Firestore SDK queries, bounded reads, `writeBatch` / `runTransaction` writes, fail-loudly `handleFirestoreError` JSON exceptions, and role/UID-scoped occupational health readers. Verified via `stage7_1FirestoreContract.test.ts`. | Closed technically; live multi-device exercise pending human Scenario 01–11 sign-offs. |
| **ISS-003** | **High** | `Open` | No *(unless R2 chosen)* | Storage | Private document storage keys and metadata boundaries verified with zero public URLs or secrets in built assets, but `VITE_R2_PRESIGN_ENDPOINT` remains empty in `.env.example` / runtime config until a signed worker endpoint is deployed. | Confirm Firebase Storage rules or deploy private R2 presigned URL worker and set `VITE_R2_PRESIGN_ENDPOINT`. |
| **ISS-004** | **High** | `Open` | **Yes** | Backup | `BackupRecoveryTab` supports client JSON/CSV export and synthetic validation, but an end-to-end live export + staged restore verification on pilot Firestore data has not yet been performed. | Clinic Admin must execute Scenario 11 (export + manifest check + staged restore) and record audit evidence. |
| **ISS-005** | **Medium** | **`Resolved`** *(Stage 7.1)* | No | TypeSafety | Restored missing domain exports in `src/types/clinic.ts`, wired remaining Phase 95 crash-cart handlers in `src/context/DataContext.tsx`, and eliminated `mockData` dependency in unit tests so `npm run lint` (`tsc --noEmit`) exits `0` and all 81 Vitest unit suites pass. | Closed. |
| **ISS-006** | **Critical** | `Open` | **Yes** | Governance | All 5 mandatory human role reviews (`Doctor`, `Pharmacist`, `Receptionist`, `Accountant`, `Admin`), staff training signatures (`SMARTCARE_STAFF_TRAINING_CHECKLIST.md`), and all 11 fictional workflow test scenarios remain `PENDING` / `NOT EXECUTED`. | Complete staff onboarding signatures, execute Scenarios 01–11 using fictional data, and record real human approvals in the Pilot Approval Dashboard. |

---

## 2. Resolved / Repaired During Stage 7 & Stage 7.1

| Item | Resolution Evidence |
| :--- | :--- |
| **Real Firestore Domain Persistence (`src/lib/firestore.ts` — `ISS-002`)** | Removed every `genericStub` and `Proxy` fallback; implemented real Firestore SDK collection readers/writers, transactional atomic operations, `stripUndefinedFields`, fail-closed `handleFirestoreError` JSON throwing when uninitialized/denied, and role/UID-scoped occupational health queries matching `firestore.rules`. |
| **TypeScript & Unit Suite Integrity (`ISS-005`)** | Restored ~460 missing domain exports and updated interfaces in `src/types/clinic.ts`, fixed `NotificationType` inference and Phase 95 handlers in `DataContext.tsx`, isolated test fixtures inside unit tests without polluting `src/data/mockData.ts`, and verified `tsc --noEmit` exits `0` alongside 100% Vitest unit pass. |
| **Public Staff Role Escalation Bug (`src/lib/firestore.ts`)** | `sanitizePublicRequestedRole()` strictly accepts `'Receptionist' | 'Doctor' | 'Pharmacist'`, defaulting to `'Receptionist'`, and public signup creates `status: 'pending'` profiles in `users/{uid}` via real Firestore SDK calls. |
| **Catch-All Rules in Local `firestore.rules`** | Removed catch-all authenticated/public rules; enforced explicit role/branch/patient-isolated rules and final `match /{document=**} { allow read, write: if false; }` default-deny block (local file only — not deployed to live project). |
| **Fabricated Pre-Filled Training Dates (`SMARTCARE_STAFF_TRAINING_CHECKLIST.md`)** | Removed pre-filled `2026-12-12` training dates and role sign-offs; replaced with honest `PENDING HUMAN SIGN-OFF` placeholders. |

*End of Pilot Issue Log.*
