# PHASE 75 REPORT — Clinic Appointment Experience, Patient Journey & Digital Front Desk Enhancement

## 1. Executive Summary & Scope
Phase 75 enhances the end-to-end patient journey across the SmartCare Clinic OPD platform by integrating existing scheduling (Phase 53), reception check-in & waiting-room queue management (Phase 54), patient portal booking (Phase 17), visit closure (Phase 50), post-visit feedback (Phase 42), consent & privacy preferences (Phase 29 & Phase 71), in-app notifications, and zero-PII Business Intelligence (Phase 72) without introducing duplicate engines or paid external services.

All changes remain strictly local: no Firestore security rules were deployed, no live Firebase data was modified, and the application was not published.

---

## 2. Unified 10-Stage Patient Journey Timeline & RBAC Visibility Matrix
Implemented in `src/lib/patientJourney.ts` (`buildPatientJourneyTimeline`) and rendered via `src/components/appointments/PatientJourneyPanel.tsx` (`PatientJourneyTimelineModal`):

- **10 Operational Stages** (derived directly from existing source IDs without duplicating visit records):
  1. `appointment_booked` (Appointment booked)
  2. `appointment_confirmed` (Appointment confirmed)
  3. `patient_checked_in` (Patient checked in)
  4. `waiting_in_queue` (Waiting in queue / Paused state reflected accurately)
  5. `room_assigned` (OPD consultation room assigned)
  6. `consultation_started` (Consultation started)
  7. `consultation_completed` (Consultation completed)
  8. `billing_status` (Billing pending / partial / settled)
  9. `visit_closed` (Visit closure documented)
  10. `followup_scheduled` (Follow-up recommended / scheduled / completed)
- **Authentic Timestamps Only**: Every stage tracks `timestamp: string | null` and `timestampAvailable: boolean`. When source timestamps (e.g., `createdAt`, `confirmedAt`, `checkedInAt`, `calledAt`, `consultationStartedAt`, `completedAt`, `closedAtUtc`) are absent, stages preserve `null` and render an explicit "Timestamp unavailable" / "Pending" indicator rather than inventing values.
- **Role-Based Visibility & Isolation**:
  - `Doctor` / `Admin`: Clinical + financial stage details visible (`clinicalDetailsVisible: true`, `financialDetailsVisible: true`).
  - `Receptionist` / `Accountant`: Financial/billing stage status visible, clinical diagnosis & clinical notes strictly redacted (`clinicalDetailsVisible: false`, `financialDetailsVisible: true`).
  - `Pharmacist`: Operational stage progression without private clinical notes (`clinicalDetailsVisible: false`, `financialDetailsVisible: false`).
  - `Patient`: Strictly isolated to own records (`patientUid` / `patientId` ownership check — cross-patient lookups return `null`).

---

## 3. Patient Portal Appointment Experience
Extended `src/lib/portalAppointments.ts`, `src/lib/patientJourney.ts`, `src/context/DataContext.tsx`, and `src/components/patientPortal/PatientPortalShell.tsx`:

- **Confirmation Status**: New Patient Portal bookings default to `confirmationStatus: 'Pending Clinic Confirmation'` with `createdAt` recorded at submission time. Staff confirm or decline bookings from Reception/Appointments.
- **Controlled Reschedule Request Workflow** (`buildPortalRescheduleRequest`, `requestPatientAppointmentReschedule`, `reviewPortalRescheduleRequest`):
  - Verifies strict patient record ownership (`Access denied` on cross-patient attempts).
  - Validates the requested date/time slot against active doctor availability (`computeDoctorAvailableSlots`) and active overlapping appointments (`already reserved` prevention).
  - Records `rescheduleRequest` with status `'Pending Clinic Approval'` until reviewed by authorized Reception/Admin staff.
- **Cancellation, Follow-Up & Journey Tracker**:
  - Displays live confirmation and reschedule status badges on upcoming appointments.
  - Exposes a **View Journey Timeline** modal directly from each Patient Portal appointment card.
  - Surfaces clinic-published pre-visit instructions (`Published` status only) and post-visit feedback prompts when consent permits.

---

## 4. Digital Reception, Check-In Verification & Portal Request Triage
Extended `src/lib/receptionQueue.ts`, `src/components/appointments/ReceptionDeskSection.tsx`, and `src/pages/AppointmentsPage.tsx`:

- **Identity Verification Check-In**: `buildCheckedInAppointmentPayload` records `identityConfirmed: true`, `identityConfirmedAt`, `identityConfirmedByName`, arrival status (`Early` / `On Time` / `Late`), and duplicate check-in / token guardrails.
- **Digital Front Desk Triage Bar**: Surfaces Portal bookings awaiting clinic confirmation (`Pending Clinic Confirmation`), pending reschedule requests (`Pending Clinic Approval`), pending cancellation requests, and delayed appointments directly inside Reception Desk for one-click Confirm/Decline/Approve/Reject processing.
- **Role & Branch Isolation**: Branch-bound staff only view and triage records belonging to their authorized branch scope.

---

## 5. Privacy-Safe Waiting Room Display & Public Kiosk Boundary
Implemented `WaitingRoomDisplayConfig` and `buildPrivacySafeWaitingRoomDisplay` across `src/lib/patientJourney.ts`, `src/lib/receptionQueue.ts`, `src/components/appointments/QueueControlModals.tsx`, and `firestore.rules`:

- **Strict Zero-PII Default**: Branch waiting-room display config defaults to `displayMode: 'token_only'`, omitting patient names, phone numbers, patient codes, and clinical complaints.
- **Admin-Only Privacy Toggle**: Only `Admin` users can switch a branch between `token_only` and `token_and_masked_name` (`maskPatientDisplayLabel` masks names such as `Rohan Mehta` -> `R*** M***`; full names, contact info, and clinical details are never emitted).
- **Sanitized Clinic Announcements**: `addOrUpdateWaitingRoomAnnouncement` validates announcement title/message via `assertSafeWaitingRoomAnnouncement` to reject clinical or PII terms.
- **Paused Token Visibility**: Displays active `Waiting`, `Called`, `In Consultation`, and `Paused` tokens cleanly.
- **Firestore Kiosk Auth Boundary Disclosure**: Local `firestore.rules` restricts `/waitingRoomDisplays/{displayId}` reads to `isStaffUser() || isVerifiedActivePatient()` — unauthenticated public TV kiosks are **not** granted anonymous public read access, preventing unauthenticated enumeration of live waiting-room documents without adding a dedicated authenticated kiosk role.

---

## 6. Queue Progression, Pause/Resume, Audit Trail & In-App Notifications
Updated `src/types/clinic.ts`, `src/lib/receptionQueue.ts`, `src/lib/notifications.ts`, and `src/components/appointments/QueueControlModals.tsx`:

- **Extended Queue Lifecycle**: Added `'Paused'` to `AppointmentStatus` and `ALLOWED_QUEUE_TRANSITIONS` (`Checked In`, `Waiting`, `Called`, `In Consultation` <-> `Paused` -> `Waiting`/`Called`/`In Consultation`/`No Show`/`Cancelled`).
- **Mandatory Reason & Append-Only Audit Trail**: Pausing (`Paused`), returning to waiting, missed-token recall, or manual queue adjustments require a documented reason (`>= 3` chars) and append immutable `QueueCorrectionAuditEntry` items (`queueAuditTrail` capped cleanly for Firestore doc bounds) preserving token numbers.
- **Free-Tier In-App Notifications Only**: Uses existing Firestore in-app notification creation (`src/lib/notifications.ts`) for queue pauses, recalls, portal confirmations, and reschedule updates. No SMS, WhatsApp, or email gateways are claimed or configured (Firebase Spark free-tier compatible).

---

## 7. Visit Progress & Reception Coordination Board
Implemented `buildVisitCoordinationBoard` (`src/lib/patientJourney.ts`) and `VisitCoordinationAndInstructionsSection` (`src/components/appointments/PatientJourneyPanel.tsx`), wired into a new **Patient Journey & Prep** tab on `AppointmentsPage.tsx`:

- Aggregates branch- and date-scoped metrics (`checkedInCount`, `waitingCount`, `pausedCount`, `calledCount`, `inConsultationCount`, `delayedCount`, `billingPendingCount`, `visitClosedCount`) and per-visit progress rows without exposing restricted clinical details to Reception/Accountant roles.

---

## 8. Controlled Patient Visit Instructions Workflow
Implemented `PatientVisitInstruction` lifecycle in `src/lib/patientJourney.ts`, `src/context/DataContext.tsx`, and `PatientJourneyPanel.tsx`:

- **Governance Pipeline**: `Draft` -> `Published` (Doctor/Admin approval) -> `Archived`.
- **Permission Separation**: `Admin`, `Doctor`, and `Receptionist` can author drafts; **only** `Admin` or `Doctor` can approve & publish (`approveAndPublishPatientInstruction`) or archive (`archivePatientInstruction`).
- **Safety Filter**: `assertSafePatientInstructionContent` blocks autonomous diagnostic claims, prescription dosage directives, and PII leaks.
- **Portal Visibility**: `getVisibleInstructionsForAppointment` returns `Published` instructions matching branch/department/doctor/appointmentType only; drafts and archived items are excluded.

---

## 9. Post-Visit Feedback & Consent Enforcement
Implemented `evaluatePostVisitFeedbackEligibility` (`src/lib/patientJourney.ts`) integrating Phase 42 `PatientFeedbackRecord` with Phase 29 & Phase 71 consent/privacy registries:

- Only eligible when appointment status is `'Completed'` and no prior feedback exists for that visit.
- Respects `PatientPrivacyPreferences.portalFeatures.patientFeedbackEnabled === false`, `PatientCommunicationPreferences` opt-out (`!appointmentReminders && !followUpReminders && !generalAnnouncements`), and withdrawn `PatientConsentRecord` (`Withdrawn`).
- Integrated in `PatientPortalShell.tsx` with a post-visit **Give Feedback** trigger routing directly into the existing Patient Portal feedback workflow.

---

## 10. Zero-PII Patient Journey Analytics (Phase 72 BI Integration)
Implemented `computePatientJourneyAnalytics` in `src/lib/patientJourney.ts` and embedded it into `computeClinicalOpsBiAnalytics` & `buildControlledBiReport('operations')` in `src/lib/businessIntelligence.ts` plus `src/pages/BusinessIntelligencePage.tsx`:

- **Metrics Computed (Zero PII)**:
  - `totalAppointmentsCount`, `appointmentToCheckInConversionPct`
  - `averageWaitingMinutes` (strictly derived from pairs where both `checkedInAt` and `calledAt`/`consultationStartedAt` exist)
  - `averageVisitCompletionMinutes` (strictly derived from real `checkedInAt` and `completedAt`/`closedAtUtc`)
  - `cancellationRatePct`, `noShowRatePct`
  - `portalBookingCount`, `portalBookingUsagePct`
  - `followUpCompletionPct`, `feedbackResponseRatePct`
  - `missingDataSignals` explicitly reporting missing check-in, call, or completion timestamps when records omit them.

---

## 11. Local Security Rules & Blueprint Updates (NOT DEPLOYED)
Updated `/firestore.rules` and `/firebase-blueprint.json` locally only:

- **`/appointments/{appointmentId}`**: Updated `isValidAppointment` for optional `rescheduleRequest` and Phase 75 audit/status fields; added constrained Patient update path allowing `rescheduleRequest` creation (`status == 'Pending Clinic Approval'`, validated date format, time length, reason length `3..256`).
- **`/waitingRoomDisplays/{displayId}`**: Extended `isValidWaitingRoomDisplay` for `pausedTokens`, `displayMode`, and sanitized `announcements`.
- **`/waitingRoomDisplayConfigs/{branchId}`**: Admin-only write access (`isAdmin()`) with `isValidWaitingRoomDisplayConfig` validation; staff read access scoped to branch.
- **`/patientVisitInstructions/{instructionId}`**: Draft creation restricted to `Admin`/`Doctor`/`Receptionist`; publishing/archiving restricted to `Admin`/`Doctor`; patient reads allowed only when `status == 'Published'`.
- **`/firebase-blueprint.json`**: Registered schemas for `/waitingRoomDisplayConfigs/{branchId}` and `/patientVisitInstructions/{instructionId}` with category enums matching `PatientInstructionCategory`.
- **Deployment Status**: **NOT DEPLOYED** to live Firebase.

---

## 12. Files Created & Modified Inventory

### Created
- `src/lib/patientJourney.ts`
- `src/components/appointments/PatientJourneyPanel.tsx`
- `tests/unit/patientJourney.test.ts`
- `PHASE_75_REPORT.md`

### Modified
- `src/types/clinic.ts`
- `src/lib/notifications.ts`
- `src/lib/portalAppointments.ts`
- `src/lib/receptionQueue.ts`
- `src/lib/businessIntelligence.ts`
- `src/lib/firestore.ts`
- `src/context/DataContext.tsx`
- `src/locales/en.ts`
- `src/locales/hi.ts`
- `src/components/appointments/QueueControlModals.tsx`
- `src/components/appointments/ReceptionDeskSection.tsx`
- `src/pages/AppointmentsPage.tsx`
- `src/components/patientPortal/PatientPortalShell.tsx`
- `src/pages/BusinessIntelligencePage.tsx`
- `firestore.rules` (local only)
- `firebase-blueprint.json` (local only)

---

## 13. Verification & Test Execution Results
- **Unit Tests (`npx vitest run tests/unit`)**: **PASSED** — `54 passed (54)` test files, `457 passed (457)` individual tests (including all 8 Phase 75 tests in `tests/unit/patientJourney.test.ts` and all 13 Phase 72 tests in `tests/unit/businessIntelligence.test.ts`).
- **TypeScript Typecheck (`npm run lint` / `tsc --noEmit`)**: **PASSED** — 0 errors.
- **Production Applet Build (`compile_applet` / `vite build`)**: **PASSED** — build succeeded cleanly.
- **Firestore Emulator Tests (`npm run test:emulator`)**: **NOT EXECUTED** — Environment lacks a Java runtime (`Error: Could not spawn java -version. Please make sure Java is installed and on your system PATH.`). Rules syntax and schema updates should be verified with the Firebase Emulator Suite in an environment with Java installed prior to any future deployment.
