# PHASE 28 — Patient Follow-up, Recall & Continuity of Care Management Report

## 1. Exact Files Modified / Created

### Created
- `src/lib/followUpCare.ts` — Pure domain validation, role-based access helpers, deterministic ID builders, dynamic overdue calculation, dashboard summary/filtering/pagination, recall queue prioritization, non-compliance label ban, patient portal view projection, and privacy-safe notification builders.
- `src/components/appointments/FollowUpCareTab.tsx` — Staff Follow-up Dashboard and Patient Recall Management workspace (summary KPIs, filters, pagination, Create Follow-up modal, Slot-picker Appointment Scheduling modal, Record Recall Attempt modal, Recall History drawer, Cancellation modal, and RBAC view guards).
- `tests/unit/followUpCare.test.ts` — Phase 28 unit test suite (13 tests across 9 verification areas).
- `PHASE_28_REPORT.md` — This verification report.

### Modified
- `src/types/clinic.ts` — Added `followUpId?: string` on `Appointment`, plus `FollowUpStatus`, `FollowUpRecommendation`, `RecallMethod`, `RecallOutcome`, and `FollowUpRecallAttempt`.
- `src/data/mockData.ts` — Added `INITIAL_FOLLOW_UPS` (approved and unapproved draft fixtures) and `INITIAL_FOLLOW_UP_RECALLS`.
- `src/lib/firestore.ts` — Updated `loadPatientScopedWorkspaceFromFirestore` to fetch `/followUps` strictly scoped to `where('patientId', '==', linkedPatientDocId)`, `where('doctorApproved', '==', true)`, `limit(100)`.
- `src/context/DataContext.tsx` — Added `followUps`, `followUpRecalls`, and `patientScopedFollowUps` state, RBAC-gated live hydration, logout cleanup, privacy-safe `follow_up_reminder` notifications, and atomic Firestore `runTransaction` workflows (`createFollowUpRecommendation`, `scheduleAppointmentFromFollowUp`, `updateFollowUpStatus`, `recordFollowUpRecallAttempt`, `bookFollowUpFromPatientPortal`).
- `src/pages/AppointmentsPage.tsx` — Added `Follow-ups` and `Patient Recalls` tabs gated by `canRoleAccessFollowUpModule`.
- `src/pages/ConsultationsPage.tsx` — Added `Record Follow-up` modal and linked follow-up care plan summary on consultation records (Doctor/Admin only).
- `src/components/patientPortal/PatientPortalShell.tsx` — Added patient-scoped follow-up care plan display (`patientScopedFollowUps`) and atomic portal slot booking (`bookFollowUpFromPatientPortal`), hiding unapproved drafts and internal recall notes.
- `firebase-blueprint.json` — Added `FollowUpRecommendation` and `FollowUpRecallAttempt` entity schemas and `/followUps/{followUpId}`, `/followUpRecalls/{recallId}` collection mappings.
- `firestore.rules` — Added `isFollowUpStaffUser()`, `isValidFollowUp()`, `isValidFollowUpRecall()`, and locked-down rules for `/followUps/{followUpId}` and `/followUpRecalls/{recallId}`.

---

## 2. Follow-up & Recall Data Model

- **`FollowUpRecommendation` (`/followUps/{followUpId}`)**:
  - Links `patientId`, optional `patientCode`, `patientName`, `patientPhone`, `consultationId`, optional `appointmentId`, `doctorId`, `doctorName`, and `department`.
  - Stores doctor-entered `recommendedDate` (`YYYY-MM-DD`) and `reason` (3–280 chars; never auto-generated).
  - Status lifecycle: `'Pending' | 'Scheduled' | 'Completed' | 'Cancelled'`, with `'Overdue'` computed dynamically (`getEffectiveFollowUpStatus`) whenever `status === 'Pending' && recommendedDate < todayIso` without mutating historical records.
  - Explicit `doctorApproved: boolean` portal release flag, bidirectional `scheduledAppointmentId` / `scheduledDate` / `scheduledTime`, optional `idempotencyKey`, and immutable `createdByUid`/`createdAt` audit metadata.
- **`FollowUpRecallAttempt` (`/followUpRecalls/{recallId}`)**:
  - Append-only staff outreach records linked via `followUpId` and `patientId`.
  - Records `attemptDate`, `attemptTimestamp`, `method` (`'Phone' | 'In-Person' | 'Portal Notice' | 'Other'`), neutral `outcome` (`'Reached - Confirmed' | 'Reached - Reschedule Requested' | 'No Answer' | 'Callback Requested' | 'Declined Follow-up' | 'Contact Number Issue'`), `staffUid`, `staffName`, `staffRole`, and optional staff-only `internalNotes`.
  - Rejects pejorative labels (`non-compliant`, `defaulter`, `uncooperative`, `irresponsible`) via `containsProhibitedComplianceLabel`.

---

## 3. Continuity Workflow Summary

1. **Creation (`createFollowUpRecommendation`)**: Doctor or Admin creates a follow-up from Consultations or Appointments (`FollowUpCareTab`). Validates active patient, consultation ownership, `recommendedDate >= consultation.date`, non-empty doctor reason, and doctor ownership of consultation. Deterministic doc ID (`buildFollowUpId`) prevents duplicate follow-ups on repeated submissions.
2. **Dashboard & Recall Queue (`FollowUpCareTab`)**: Computes `Due Today`, `Upcoming`, `Overdue`, `Scheduled`, `Completed`, and `Cancelled` metrics; supports filtering by date, doctor, department, status, and search plus pagination (`paginateFollowUps`). Unbooked `Overdue`/`Pending` entries populate the prioritized recall queue (`buildRecallQueue`), sorted by `daysOverdue` descending.
3. **Appointment Booking (`scheduleAppointmentFromFollowUp`)**: Atomic Firestore `runTransaction` reads the follow-up, deterministic slot lock, doctor day schedule, and queue counter before writing the new `Appointment` (with `followUpId`), updating slot locks/counters/schedule intervals, and updating the follow-up to `Scheduled` with `scheduledAppointmentId`.
4. **Completion & Cancellation (`updateFollowUpStatus`)**: Enforces `assertCanTransitionFollowUpStatus` inside a Firestore `runTransaction`. Only Doctor or Admin can mark a follow-up clinically `Completed`; `Completed` records are strictly immutable, and `Cancelled` records cannot be reopened.
5. **In-App Notifications**: Uses existing `follow_up_reminder` (`category: 'appointments'`) via `createSafeNotification` and `sanitizeNotificationText`, stripping sensitive medical terms and excluding `Accountant` and `Pharmacist`. No external SMS/WhatsApp/email APIs are used.

---

## 4. Patient Portal Integration Summary

- `loadPatientScopedWorkspaceFromFirestore` and `getPatientVisibleFollowUps` restrict Patient Portal visibility strictly to records where `doctorApproved === true` and ownership matches the verified linked patient (`matchesOwnPatient` / `isRecordOwnedByPatient`).
- Unapproved draft follow-ups (`doctorApproved: false`), other patients' records, and all `/followUpRecalls` (including `internalNotes`) are completely excluded from portal queries and views.
- Clinical follow-up recommendations and recommended dates are read-only in `PatientPortalShell.tsx`; patients can book an available doctor slot for `Pending`/`Overdue` approved follow-ups via `bookFollowUpFromPatientPortal`, which atomically creates the appointment and updates `followUps/{followUpId}` to `Scheduled`.

---

## 5. Security Rules & Permission Controls Summary

- **UI & Context RBAC**:
  - `Accountant` and `Pharmacist` are blocked from accessing follow-up/recall tabs, Firestore subscriptions, and actions (`canRoleAccessFollowUpModule`).
  - `Receptionist` can schedule appointments, cancel uncompleted follow-ups, and record recall attempts, while clinical `reason` strings are masked in `FollowUpCareTab` and excluded from search matching (`sanitizeFollowUpReasonForRole`, `filterFollowUps`).
  - Only `Doctor` (for own consultations) and `Admin` can create/approve follow-ups or mark them `Completed`.
- **`firestore.rules` Enforcement**:
  - `/followUps/{followUpId}`: Read allowed only for `isFollowUpStaffUser()` (`Admin`, `Doctor`, `Receptionist` — denying `Accountant`/`Pharmacist`) or linked active verified patient when `resource.data.doctorApproved == true`. Create restricted to Doctor/Admin with active patient and existing consultation checks. Updates enforce `existing().status != 'Completed'`, prevent reopening `Cancelled`, protect immutable identifiers (`id`, `patientId`, `consultationId`, `createdAt`, `createdByUid`), restrict Receptionist to scheduling/cancellation keys, and allow linked verified patients only to transition `Pending` + `doctorApproved == true` to `Scheduled` with a verified `appointments/{scheduledAppointmentId}` write via `existsAfter`/`getAfter`. `allow delete: if false`.
  - `/followUpRecalls/{recallId}`: Staff-only (`isFollowUpStaffUser()`), append-only (`allow update, delete: if false`), verified `staffUid == request.auth.uid`, and requires existing parent `/followUps/{followUpId}`.

---

## 6. Automated Verification Results

| Check | Command / Tool | Status | Result Details |
| :--- | :--- | :--- | :--- |
| Phase 28 Unit Tests + Full Unit Suite | `npm run test:unit` (`vitest run tests/unit`) | **PASS** | **9/9 test files passed, 58/58 tests passed**, including **13/13** in `tests/unit/followUpCare.test.ts` covering validation, overdue detection, duplicate prevention, transition immutability, recall queue & neutral wording, sanitized notifications, portal isolation, role masking, and filtering/pagination. |
| TypeScript Type Check | `npm run lint` (`tsc --noEmit`) | **PASS** | Exited with code 0 (0 TypeScript errors). |
| Vite Production Bundle | `npm run build` (`vite build`) | **PASS** | Compiled successfully with 0 build errors. |
| Live Firestore Security Rules & Concurrency Emulator Suite | `npm run test:emulator` (`vitest run tests/firestore`) | **NOT EXECUTED** | `java` runtime is absent in this container (`which java` empty; `/usr/local/bin/firebase` present), so the local Firebase Firestore Emulator cannot start here. |
| Firebase Hosting / Rules Deployment | `firebase deploy` | **NOT EXECUTED** | No deployment was performed per workspace constraints; `firestore.rules` changes remain local until deployed. |

---

## 7. Remaining Limitations

1. **Firestore Rules Emulator Verification Pending**: Although `firestore.rules` follow-up and recall rules were carefully authored and cross-checked against `DataContext.tsx` payloads, live rules evaluation under `@firebase/rules-unit-testing` was **NOT EXECUTED** because Java JDK is unavailable in this environment.
2. **Client-Clock / Clinic-Timezone Overdue Derivation**: Dynamic `'Overdue'` classification compares `recommendedDate` against `getClinicToday()`, assuming accurate clinic timezone settings and device clock.
3. **In-App Reminder Scope**: Follow-up notifications remain in-app (`AppNotification`) only; automated outbound SMS, email, or WhatsApp dispatch is intentionally not implemented under Spark / no-paid-API constraints.
4. **No Multi-Page Live Headless Browser E2E Run**: Interactive UI verification was grounded in TypeScript strict type-checking, Vite bundling, and unit testing rather than a running Playwright browser session.

---

## 8. Go / No-Go Verdict

**CONDITIONAL GO (Pending Emulator Verification & Rules Deployment)**

- **Application Code & Logic (`GO`)**: All Phase 28 domain logic, role boundaries, atomic Firestore transactions, Patient Portal isolation, TypeScript types (`tsc --noEmit`), Vite production build (`npm run build`), and all **58/58** unit tests (`13/13` Phase 28 tests) pass cleanly.
- **Production Rollout Condition (`REQUIRED BEFORE LIVE`)**: Before going live against production Firebase, run `npm run test:emulator` in an environment with Java JDK installed (adding Phase 28 emulator assertions if desired) and deploy the updated `firestore.rules` to the Firebase project (`firebase deploy --only firestore:rules`).
