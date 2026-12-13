# SMARTCARE CLINIC — FINAL DEVELOPMENT & GO-LIVE ROADMAP

**Date:** December 13, 2026  
**Codebase Status:** Phase F Feature Finalization **`COMPLETE`** (`87 / 87` unit/contract test files passing, `708 / 708` tests, `tsc --noEmit` Exit 0, `vite build` Exit 0)  
**Pilot / Live Status:** **`BLOCKED`** — External Windows Emulator verification, backup drill, and 5-role sign-off required prior to deployment

---

## Stage 1 — Phase F Application Finalization (`COMPLETE`)
- **Completed:** Audited all `67` staff modules and `5` entry/portal shells; closed Telemedicine and CRM Firestore persistence gaps; unified live startup hydration across `initFirestore` and `refreshFromFirestore`; eliminated all native browser `alert`/`confirm`/`prompt`/`window.open` calls; added empty states, async busy guards, mobile scroll wrappers, and full Dark Mode on `CrmEngagementPage` and `ExternalRecordsPage`; added `phaseFWorkflowCompletion.test.ts` (`6/6` passing).
- **Evidence:** `PHASE_F_DEVELOPMENT_COMPLETION_REPORT.md`, `SMARTCARE_FINAL_FEATURE_COMPLETION_MATRIX.md`.

---

## Stage 2 — Optional Hygiene & Cross-Device Scenario Sync (`INCOMPLETE` — Non-Blocking / Low Risk)
- **Scope:**
  1. Persist `scenarios` (`SCN-01`–`SCN-11`) in a dedicated `pilotScenarios` Firestore collection if multi-device scenario tracking inside `PilotApprovalPage.tsx` is desired alongside `SMARTCARE_FINAL_APPROVAL_RECORD.md` (`WF-02`).
  2. Generate and commit `package-lock.json` and optionally add ESLint alongside `tsc --noEmit` (`WF-08`).
- **Owner:** Engineering (only if Clinic Admin requests cross-device live checklist sync before Stage 3).

---

## Stage 3 — Consolidated Windows External Verification (`BLOCKED` — Critical Gate `ISS-001`)
- **Prerequisites:** Windows workstation with Node.js LTS, Firebase CLI, and OpenJDK 17/21 LTS (`java` required).
- **Execution Sequence:**
  1. Inspect local `firestore.rules` diff (covering zero-trust core rules plus newly added Phase F rules for `telemedicineConsents`, `telemedicineSessions`, `crmTemplates`, `crmCampaigns`, and `crmEngagementTasks`).
  2. Execute `.\SMARTCARE_WINDOWS_FINAL_VERIFICATION.ps1` against isolated demo project `demo-smartcare-clinic`:
     - Verify `npm run typecheck`, `npm run typecheck:firestore`, `npm run test:unit` (`87` files / `708` tests), `npm run build`, and `npm run test:emulator` (`4` files / `52` security & concurrency tests, **0 skipped**).
- **Exit Criteria:** `52 / 52` Firestore Emulator tests pass without mocks or skips against isolated demo emulator.

---

## Stage 4 — External Infrastructure Decisions & Staged Backup Drill (`REQUIRES EXTERNAL CONFIGURATION` & `BLOCKED`)
- **Storage Decision (`ISS-003` / `WF-03` — `REQUIRES EXTERNAL CONFIGURATION`):**
  - **Option A:** Deploy Cloudflare R2 private presigned URL Worker and configure `VITE_R2_PRESIGN_ENDPOINT` in `.env.local` for binary document storage testing (`SCN-10`).
  - **Option B:** Confirm metadata-only / Firebase Storage mode for the supervised pilot in `SMARTCARE_FINAL_APPROVAL_RECORD.md` Part B.
- **Rules Deployment Gate (`ISS-001` — `BLOCKED` until Stage 3 passes):**
  - Only after Stage 3 passes (`52/52`) and Primary Clinic Admin approves the `firestore.rules` diff, deploy rules (`firebase deploy --only firestore:rules`).
- **Backup & Staged Restore Drill (`ISS-004` / `SCN-11` — `BLOCKED`):**
  - Clinic Admin runs a supervised fictional data backup export -> SHA-256 integrity validation -> `runRecoveryVerificationSuite()` -> staged restore drill and archives evidence.

---

## Stage 5 — Fictional E2E Walkthroughs & 5-Role Supervised Pilot Sign-Off (`BLOCKED` — `ISS-006`)
- **Execution:** Run browser scenarios `SCN-01` through `SCN-11` strictly with **fictional patient and transaction data**.
- **Required Sign-Offs (`PilotApprovalPage.tsx` + `SMARTCARE_FINAL_APPROVAL_RECORD.md`):**
  - `Doctor`, `Pharmacist`, `Receptionist`, `Accountant`, and `Admin` must each review scope checklists, record staff training completion, verify `0` critical unresolved issues, and submit explicit `APPROVED`.
- **Exit Criteria:** `computePilotOverallReadiness()` transitions from `BLOCKED` to `READY FOR SUPERVISED PILOT`.

---

## Stage 6 — Post-Pilot Optional Integrations (`REQUIRES EXTERNAL CONFIGURATION`)
Only after a successful supervised pilot, and only if funded/approved by clinic leadership:
1. External transactional SMS / WhatsApp / Email notification gateway integration for CRM reminders (`WF-06`).
2. External HIPAA/telehealth-compliant live video / WebRTC provider integration for Telemedicine (`WF-07`).
