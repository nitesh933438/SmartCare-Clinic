# SmartCare Clinic — Remaining Blockers Tracker (`SMARTCARE_REMAINING_BLOCKERS.md`)

**Phase:** Phase A — Complete Technical Finalization  
**Date:** December 13, 2026  
**Overall Readiness Status:** **`PARTIALLY COMPLETE — REMAINING BLOCKERS DOCUMENTED.`**  
**Live Deployment / Pilot Activation:** **`BLOCKED`** *(until `ISS-001`, `ISS-004`, `ISS-006` close in the consolidated verification pass)*

---

## 1. Open Blockers Requiring Action Outside Container

| Issue ID | Severity | Blocks Pilot? | Category | Current Technical State | Required Action to Close |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **ISS-001** | **Critical** | **Yes** | Security & Rules Verification | Local `firestore.rules` is hardened to zero-trust default-deny, requires `email_verified == true` for Primary Admin, and matches all 67 modules. **52 tests across 4 files** in `tests/firestore/` compile cleanly (`tsc` exit `0`), **but 0 emulator tests executed here** because Java is absent (`java: not found`). Live rules are **NOT deployed**. | 1. Run `npm run test:emulator` once on Windows with **OpenJDK 21 LTS / 17 LTS** (`52/52` pass required).<br>2. Review `firestore.rules` diff and deploy rules to the designated Pilot Firebase project under Admin authorization. |
| **ISS-003** | **High** | **No** *(if metadata-only)* / **Yes** *(if R2 binary storage required)* | Private Document Storage | Private object-key generator, SHA-256 verification, branch/confidential access rules, and unconfigured fail-closed adapter are verified (`stage4StoragePrivateSecurity.test.ts`, `stage7_1FirestoreContract.test.ts`). `VITE_R2_PRESIGN_ENDPOINT` is empty. | Either confirm pilot scope stays metadata-only initially, OR deploy the authenticated Cloudflare R2 presigned-URL Worker and set `VITE_R2_PRESIGN_ENDPOINT` in the Pilot build `.env`. |
| **ISS-004** | **High** | **Yes** | Backup & Disaster Recovery | `BackupRecoveryTab` (`src/lib/backupManager.ts`) supports full paginated JSON/CSV export, SHA-256 manifest verification, and staged restore, **but no live Admin export/restore drill has been run on Pilot Firestore data**. | Clinic Admin executes **Scenario `SCN-11`** (full export -> checksum manifest verification -> staged restore check) and attaches audit evidence. |
| **ISS-006** | **Critical** | **Yes** | Human Approvals & Pilot Scenarios | `PilotApprovalPage.tsx`, `SMARTCARE_HUMAN_APPROVAL_REGISTER.md`, and `SMARTCARE_STAFF_TRAINING_CHECKLIST.md` are ready and unfabricated (`NOT REVIEWED` / `PENDING`). | Complete staff training signatures, execute fictional Scenarios **`SCN-01`–`SCN-11`**, and record genuine human approvals across all 5 roles (`Doctor`, `Pharmacist`, `Receptionist`, `Accountant`, `Admin`). |

---

## 2. Resolved Technical Blockers (Verified Closed in Stage 7.1 & Phase A)

| Issue ID / Phase Item | Category | Resolution Verified | Verification Evidence |
| :--- | :--- | :--- | :--- |
| **ISS-002** | Firestore Persistence | Removed all generic stubs, `Proxy` fallbacks, and fake success returns in `src/lib/firestore.ts`; implemented real bounded queries, transactions, and fail-loudly structured errors. | `tests/unit/stage7_1FirestoreContract.test.ts`, `tests/unit/authFirestoreGate.test.ts` |
| **ISS-005** | Type Safety & Unit Tests | Restored all missing types in `src/types/clinic.ts` (including `DoctorDayScheduleRecord` & `QueueCounterRecord` in Phase A) so `tsc --noEmit` and `tests/firestore/*.ts` type-check cleanly. | `npm run lint` (`0` errors), `npm run test:unit` (`83/83` suites, `685/685` tests) |
| **PH-A1 – PH-A3** | Sidebar Routing Parity | Built `src/pages/ReferralsPage.tsx`; wired `referrals`, `itInfrastructure`, and `patientPortal` routes cleanly in `src/App.tsx` and `PatientsPage.tsx`. | `tests/unit/phaseARegression.test.ts` (`67/67` modules routed) |
| **PH-A4** | RBAC Permission Matrix | Registered `patientPortal`, `medicalGas`, `medicalElectricalSafety`, and `waterSafety` in `CLINIC_MODULES` and all 5 role permission sets in `src/lib/permissions.ts`. | `tests/unit/phaseARegression.test.ts` |
| **PH-A5** | Desktop Layout Overlap | Aligned `App.tsx` workspace padding (`lg:pl-20` / `lg:pl-72`) with `Sidebar.tsx` (`w-20` / `w-72`). | `tests/unit/phaseARegression.test.ts` |
| **PH-A6** | Primary Admin Verification | Enforced `emailVerified === true` in `isVerifiedPrimaryAdminUser` (`firestore.ts` / `AuthContext.tsx`) and `email_verified == true` in `firestore.rules`. | `tests/unit/phaseARegression.test.ts` + `securityRules.test.ts` (`Z`) |
| **PH-A7** | Demo Sandbox Isolation | Added `VITE_DISABLE_DEMO_SANDBOX` toggle across `AuthContext.tsx`, `AuthScreen.tsx`, `AccessPendingScreen.tsx`, and `.env.example`. | `tests/unit/phaseARegression.test.ts` |

---

*End of SmartCare Clinic Remaining Blockers Tracker.*
