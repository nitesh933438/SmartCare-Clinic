# PHASE 86 REPORT — Clinic Staff Scheduling, Workforce Planning & Duty Roster Optimization

## 1. Overview & Implementation Scope
Phase 86 implements a centralized **Staff Scheduling, Workforce Planning & Duty Roster Optimization** (`staffScheduling`) module inside SmartCare Clinic while preserving all Phases 1–85 modules, Firebase configuration, role permissions, branch isolation, themes, and bilingual (English/Hindi) support.

---

## 2. Files Created & Modified

### Created
- `src/lib/staffScheduling.ts` — Core workforce scheduling domain engine covering overnight shift duration & interval math (`date` + `date + 1`), PII/secret validators, department/branch/operating-hours/holiday/leave/attendance/verified-credential eligibility checks, optimistic concurrency lock (`assignmentLockVersion`) guards, recurring shift generation, schedule copying, immutable roster snapshot publishing, formal published-shift amendment, shift swap/replacement workflow, clinic-defined coverage analytics, and deduplicated alert generation.
- `src/pages/StaffSchedulingPage.tsx` — 4-tab Workforce Scheduling workspace (`Duty Roster & Shifts` with Daily/Weekly/Monthly views, `Availability & Leave`, `Coverage & Analytics` with immutable published roster snapshot inspection, and `Shift Swaps`) featuring live pre-assignment eligibility/conflict preview, shift creation/recurring/copy modals, assignment/reassignment/removal modals, coverage target editor, and swap approval modals.
- `tests/unit/staffScheduling.test.ts` — Unit test suite verifying all 15 workforce scheduling scenarios across 13 comprehensive test blocks.
- `PHASE_86_REPORT.md` — This implementation and verification report.

### Modified
- `src/types/clinic.ts` — Added `'staffScheduling'` to `ClinicModuleId`, 7 scheduling notification types to `NotificationType`, `'staff_scheduling'` to `NotificationCategory`, and Phase 86 interfaces (`WorkforceShiftCategory`, `WorkforceShiftRecord`, `WorkforceRosterVersionRecord`, `WorkforceCoverageRequirement`, `WorkforceCoverageGapIndicator`, `ShiftSwapRequestRecord`, `WorkforceAnalyticsSummary`, etc.).
- `src/lib/permissions.ts` — Added `'staffScheduling'` module metadata and `DEFAULT_ROLE_PERMISSIONS` (`Admin`, `Doctor`, `Pharmacist`, `Receptionist`, `Accountant`).
- `src/lib/notifications.ts` — Registered 7 scheduling notification types, added `'staff_scheduling'` to `ROLE_ALLOWED_CATEGORIES`, and implemented `createStaffSchedulingNotification(...)` with deterministic `dedupKey`.
- `firebase-blueprint.json` — Added schemas and paths for `workforceShifts`, `workforceRosters`, `workforceCoverageTargets`, and `shiftSwapRequests`.
- `firestore.rules` — Added hardened Firestore security rules for `workforceShifts`, `workforceRosters` (immutable `allow update, delete: if false`), `workforceCoverageTargets` (Admin write only), and `shiftSwapRequests`.
- `src/lib/firestore.ts` — Added Phase 86 Firestore read adapters and transactional writers (`saveWorkforceShiftInFirestore` checking `expectedLockVersion`, `saveWorkforceRosterInFirestore` preventing snapshot overwrites, `saveWorkforceCoverageTargetInFirestore`, `saveShiftSwapRequestInFirestore`).
- `src/data/mockData.ts` — Added non-PII fictional seed data (`INITIAL_WORKFORCE_SHIFTS`, `INITIAL_WORKFORCE_ROSTERS`, `INITIAL_WORKFORCE_COVERAGE_TARGETS`, `INITIAL_SHIFT_SWAP_REQUESTS`), including Morning, Afternoon, Pharmacy, Front Desk, and Unfilled Overnight (`22:00`–`06:00 +1d`) shifts.
- `src/context/DataContext.tsx` — Wired Phase 86 state, branch- and role-isolated `useMemo` selectors, Firestore hydration in `refreshFromFirestore`, and all Phase 86 action methods with audit logs and notifications.
- `src/locales/en.ts` & `src/locales/hi.ts` — Added `nav.staffScheduling` translations.
- `src/components/layout/Sidebar.tsx` — Added `staffScheduling` navigation item with `CalendarClock` icon.
- `src/App.tsx` — Lazy-loaded `StaffSchedulingPage` and added `case 'staffScheduling'`.

---

## 3. Firestore Collections, Schemas & Rules Summary
- **Collections**:
  - `workforceShifts/{shiftId}`: Stores `shiftCode`, `shiftCategory` (`Morning`, `Afternoon`, `Evening`, `Night`, `Flexible`, `Custom`), `branchId`, `department`, `date`, `startTime`, `endTime`, `isOvernight`, `requiredStaffCount`, `requiredCredentialTypes[]`, `assignments[]`, `approvalStatus`, `publicationStatus`, `rosterVersion`, `assignmentLockVersion`, and `amendments[]`.
  - `workforceRosters/{rosterId}`: Immutable published schedule snapshots (`versionNumber`, `periodStart`, `periodEnd`, `immutable: true`, `shiftsSnapshot[]`).
  - `workforceCoverageTargets/{targetId}`: Clinic-defined operational staffing targets (`targetBasis: 'Clinic-Defined Operational Target'`).
  - `shiftSwapRequests/{swapId}`: Shift swap / replacement requests (`requestType`, `sourceShiftId`, `targetShiftId`, `status`, `counterpartAccepted`, `history[]`).
- **Rules Highlights**:
  - Zero access for Patient Portal accounts and unauthenticated callers.
  - `workforceRosters` enforces `allow update, delete: if false;` to guarantee snapshot immutability.
  - `workforceCoverageTargets` limits creation and updates strictly to `Admin`.
  - `firestore.rules` was modified locally only and **was NOT deployed** to live Firebase.

---

## 4. Shift Planning, Overnight Support & Assignment Validation
- **Configurable Shifts**: Supports `Morning`, `Afternoon`, `Evening`, `Night`, `Flexible`, and `Custom` shifts. Shifts where `endTime <= startTime` (e.g., `22:00` to `06:00`) are marked `isOvernight: true` and checked across both `date` and `date + 1` via `getShiftAbsoluteInterval`.
- **Pre-Assignment & Write-Time Eligibility Checks (`validateStaffAssignmentEligibility`)**:
  - Enforces branch authorization (`canStaffAccessBranch`) and department compatibility.
  - Detects overlapping shifts across both `WorkforceShiftRecord` and legacy `StaffDutySchedule` records (including midnight spillover).
  - Blocks assignment against `Approved` `StaffLeaveRequest` dates (including overnight spillover onto a leave day) and surfaces warnings for `Absent` / `On Leave` attendance flags without mutating leave or attendance records.
  - Checks branch operating hours and active `ClinicHolidayClosure` closures (`allowHolidayOverride` option supported for authorized overrides).
  - Strictly enforces verified, non-expired credentials (`hasVerifiedCredentialForTypes`) whenever `requiredCredentialTypes` is specified — rejecting `Draft`, `Submitted`, `Under Verification`, `Rejected`, `Expired`, and `Suspended` records.
- **Recurring Shifts & Schedule Copy**: `createRecurringWorkforceShifts` supports multi-day generation with automatic skipping of active clinic holidays (`skipClinicHolidays`). `copyPreviousWorkforceSchedule` shifts prior schedules forward to a new date range while re-running full eligibility checks if `preserveStaffAssignments` is enabled.

---

## 5. Transaction Safety, Roster Immutability & Shift Swaps
- **Optimistic Lock Protection**: Every assignment, removal, reassignment, or swap execution increments `assignmentLockVersion` and verifies `expectedLockVersion` in `saveWorkforceShiftInFirestore` inside `runTransaction` to reject stale concurrent writes.
- **Roster Publication & Amendments**: `publishWorkforceRoster` verifies shift approvals (or explicitly authorizes drafts with `autoApproveDrafts`), transitions shifts to `Published`, and creates an immutable `WorkforceRosterVersionRecord` (`v1`, `v2`, ...). Post-publication edits via `amendPublishedWorkforceShift` require an authorized manager and mandatory reason, incrementing `rosterVersion` without mutating prior snapshots.
- **Shift Swaps & Replacements**: Supports `Shift Swap`, `Open Replacement`, and `Self-Coverage Request` workflows (`Pending Counterpart` -> `Pending Manager Approval` -> `Approved` / `Rejected` / `Cancelled`) with full conflict and credential re-validation at approval time.

---

## 6. Role-Based Access & Branch Isolation Matrix
| Role | View Roster | Create / Assign Shifts | Approve / Publish Roster | Shift Swap Actions | Coverage Targets |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Admin** | All branches | Full | Full | Approve / Reject all | Configure & edit |
| **Doctor** | Authorized branches | Medical/clinical depts in branch | Medical/clinical depts in branch | Initiate, accept counterpart, review dept swaps | View |
| **Pharmacist** | Authorized branches | Pharmacy dept in branch | Pharmacy dept in branch | Initiate, accept counterpart, review Pharmacy swaps | View |
| **Receptionist** | Own branch | View only | Blocked | Initiate & respond as counterpart | View |
| **Accountant** | Denied (`[]`) | Denied | Denied | Denied | Denied |
| **Patient** | Zero access (`[]`) | Denied | Denied | Denied | Denied |

---

## 7. Operational Safeguards & Boundary Disclosures
1. **Clinic-Defined Operational Targets**: Coverage gap metrics (`Well Covered`, `Moderate Gap`, `Critical Gap`) reflect administrator-defined clinic benchmarks (`targetBasis: 'Clinic-Defined Operational Target'`) and **do NOT represent or replace statutory or regulatory staffing ratios**.
2. **Scheduled Hours vs. Attendance & Payroll**: Rostered shift hours track planned workforce allocation only. Actual attendance, late arrivals, and payroll hours continue to be governed independently by `StaffAttendanceRecord` and HR Payroll.
3. **Credential Enforcement**: Only active, non-expired `StaffCredentialRecord` entries with `verificationStatus === 'Verified'` satisfy shift credential requirements.
4. **Scheduling Notifications**: `buildWorkforceSchedulingAlerts` dispatches deduplicated in-app alerts (`shift_assigned`, `roster_published`, `schedule_changed`, `shift_swap_requested`, `shift_swap_decided`, `upcoming_shift_reminder`, `unfilled_shift_alert`) on authorized user actions; unattended background reminders require an external cron or Cloud Function.

---

## 8. Verification Commands & Test Results
- **Phase 86 Unit Tests**: `npx vitest run tests/unit/staffScheduling.test.ts` -> **1 test file passed, 13/13 tests passed** (83ms test run).
- **Full Unit Regression Suite**: `npm run test:unit` -> **64 test files passed, 564/564 tests passed** (29.29s total).
- **TypeScript Typecheck (`npm run lint`)**: `tsc --noEmit` -> **Passed (exit code 0, zero errors)**.
- **Applet Compile & Production Build**: `compile_applet` succeeded (`vite build --minify false`) and `npm run build` completed cleanly in `2.25s` (PWA `generateSW` precached 105 entries; `dist/assets/StaffSchedulingPage-DGtCzrv5.js` emitted at `108.76 kB` / `15.47 kB` gzip).
- **Firebase Emulator Suite**: **NOT EXECUTED** (verified via Vitest domain suite, TypeScript compiler, and Vite production build; live Firestore rules were not deployed).
