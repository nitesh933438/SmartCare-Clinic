# PHASE 29 — Patient Communication, Consent & Notification Preferences Report

## 1. Exact Files Changed

### Created
- `src/lib/communicationConsent.ts` — Core Phase 29 communication preference normalization (`accountSecurity` always locked `true`, `generalAnnouncements` defaults `false`), unbundled `CONSENT_PURPOSE_CATALOG`, explicit consent validation (`prepareConsentChange` blocking staff from silently granting consent while allowing patient-requested withdrawal), category/preference/consent eligibility gating (`evaluatePatientCommunicationEligibility`, `doesPatientPreferenceAllowNotification`), clinical PHI announcement sanitizer (`validateSanitizedAnnouncement`, `containsClinicalPhiInAnnouncement`), communication log record builder (`buildCommunicationHistoryRecord`), Admin-only audited metadata correction (`applyCommunicationMetadataCorrection`), and role-scoped log visibility (`filterCommunicationHistoryForRole`).
- `tests/unit/communicationConsent.test.ts` — Phase 29 unit test suite (14 unit tests covering all 8 required verification domains).
- `PHASE_29_REPORT.md` — This verification report.

### Modified
- `src/types/clinic.ts` — Extended `AppNotification` with `dedupKey?: string` and `isEssentialSecurity?: boolean`; added `PatientNotificationCategoryKey`, `PatientCommunicationPreferences`, `ConsentPurpose`, `ConsentChannel`, `ConsentStatus`, `PatientConsentRecord`, `PatientConsentHistoryEntry`, `CommunicationHistoryCategory`, `CommunicationDeliveryStatus`, `CommunicationMetadataCorrection`, and `CommunicationHistoryRecord`.
- `src/data/mockData.ts` — Added demo fixtures `INITIAL_PATIENT_COMM_PREFERENCES`, `INITIAL_PATIENT_CONSENTS`, `INITIAL_PATIENT_CONSENT_HISTORY`, and `INITIAL_COMMUNICATION_HISTORY` aligned to demo patient UID `demo-patient-pat-1` (`pat-1`), with `generalAnnouncements: false` and zero preselected marketing/announcement consent.
- `src/lib/notifications.ts` — Added `buildNotificationDedupKey`, `shouldSuppressDuplicateNotification`, and extended `createSafeNotification` to support `recipientPatientId`, `dedupKey`, and `isEssentialSecurity`.
- `src/lib/firestore.ts` — Extended `loadPatientScopedWorkspaceFromFirestore` to fetch `patientCommunicationPreferences/{uid}`, `patientConsents`, and `patientConsentHistory` scoped to the signed-in patient UID; added `savePatientCommPreferencesInFirestore`, `listPatientCommPreferencesForStaffFromFirestore`, atomic `runTransaction` `savePatientConsentChangeInFirestore`, `listPatientConsentsForStaffFromFirestore`, `listPatientConsentHistoryForStaffFromFirestore`, `createCommunicationHistoryInFirestore`, `listCommunicationHistoryFromFirestore`, `markCommunicationHistoryStatusInFirestore`, and `correctCommunicationMetadataInFirestore`.
- `src/context/DataContext.tsx` — Added Phase 29 state (`patientCommPreferencesList`, `myPatientCommPreferences`, `patientConsents`, `patientConsentHistory`, `communicationHistory`, `visibleCommunicationHistory`), demo & live hydration, logout cleanup, duplicate suppression + preference/consent enforcement + honest `CommunicationHistoryRecord` recording in `createNotification`, marked `approvePatientLinkRequest` alert `isEssentialSecurity: true`, transitioned `communicationHistory` status to `'Read by Recipient'` in `markPatientNotificationRead` / `markAllPatientNotificationsRead`, and implemented `updatePatientCommunicationPreferences`, `recordPatientConsentChange`, `sendPatientAnnouncement`, and `correctCommunicationHistoryMetadata`.
- `src/components/patientPortal/PatientPortalShell.tsx` — Enhanced the Patient Portal `Notifications` tab with 3 sub-tabs: `Notifications` (All/Unread filter, essential security tag, preference/consent-filtered notifications), `Preferences & Consent` (toggleable category rows, locked `Account & Verification Security` row, unbundled per-purpose consent cards with channel selector & one-click Grant/Withdraw buttons), and `Consent History` (chronological append-only audit list).
- `src/components/notifications/NotificationCenterModal.tsx` — Enhanced `NotificationCenterPanel` (shared across the header modal and Settings -> Notifications tab) with 4 role-scoped sub-tabs: `Staff Alerts`, `Patient Announcements` (Admin & Receptionist sanitized consent-gated composer with eligible/suppressed counts), `Communication History` (role-filtered log with honest in-app delivery statuses and Admin-only audited metadata correction), and `Patient Consents` (consent status visibility + staff patient-requested withdrawal workflow with zero silent grant button).
- `firebase-blueprint.json` — Registered optional `recipientPatientId`, `dedupKey`, `isEssentialSecurity` on `Notification`, and added `PatientCommunicationPreferences`, `PatientConsentRecord`, `PatientConsentHistoryEntry`, `CommunicationHistoryRecord` entities and paths.
- `firestore.rules` — Extended `isValidNotification`, added `canViewConsentStaff()`, `isValidPatientCommPreferences()`, `isValidPatientConsent()`, `isValidPatientConsentHistoryEntry()`, `isValidCommunicationHistory()`, updated `/notifications` create guard (`patient_announcement` limited to Admin/Receptionist), and added rules for `/patientCommunicationPreferences/{uid}`, `/patientConsents/{consentId}`, `/patientConsentHistory/{historyId}`, and `/communicationHistory/{commId}`.
- `tests/firestore/securityRules.test.ts` — Added Section `F. Phase 29: Communication Preferences, Consent & Communication History` covering patient ownership, locked `accountSecurity`, staff silent-grant prevention, append-only consent history, and staff withdrawal recording.

---

## 2. Actual Code Implementation Summary

- **Preferences (`src/lib/communicationConsent.ts` & `DataContext.tsx`)**:
  - `createDefaultPatientCommunicationPreferences` initializes `generalAnnouncements: false` and `accountSecurity: true`.
  - `normalizePatientCommunicationPreferences` and `updatePatientCommunicationPreferences` unconditionally enforce `accountSecurity: true` so essential portal verification/security alerts can never be disabled.
- **Unbundled Consent Engine (`prepareConsentChange`, `savePatientConsentChangeInFirestore`)**:
  - Four distinct single-purpose scopes (`appointment_followup_reminders`, `prescription_billing_notices`, `general_clinic_announcements`, `recall_outreach_calls`) across explicit channels (`In-App Portal`, `Phone Outreach`, `In-Person Desk`).
  - `prepareConsentChange` throws `Access denied: clinic staff cannot silently grant communication consent on behalf of a patient.` whenever `actorType === 'Staff'` and `action === 'Granted'`.
  - `savePatientConsentChangeInFirestore` uses Firestore `runTransaction` to atomically update `/patientConsents/{consentId}` and append an immutable entry in `/patientConsentHistory/{historyId}`.
- **Deduplication, Gating & Honest Delivery Tracking (`createNotification`, `sendPatientAnnouncement`)**:
  - Before persisting a notification, `createNotification` checks `shouldSuppressDuplicateNotification` using deterministic `dedupKey` values and a 60-minute window.
  - For patient recipients, `evaluatePatientCommunicationEligibility` verifies category preferences and consent status: `general_clinic_announcements` requires **both** `consent.status === 'Granted'` **and** `prefs.generalAnnouncements === true`. Essential security alerts always bypass optional opt-outs (`Essential (Consent Not Required)`).
  - Every patient communication attempt records an honest `CommunicationHistoryRecord` with `channel: 'In-App Portal'` and exact status (`'In-App Created'`, `'Read by Recipient'`, `'Suppressed (No Consent)'`, `'Suppressed (Preference Disabled)'`, or `'Pending Provider Integration'`), never claiming `'Delivered'` from an unintegrated external gateway.

---

## 3. Firestore Schema & Security Changes (`firestore.rules` & `firebase-blueprint.json`)

- **`/patientCommunicationPreferences/{uid}`**:
  - Read: `canViewConsentStaff()` (`Admin`, `Doctor`, `Receptionist`) or `isVerifiedActivePatient() && request.auth.uid == uid`.
  - Write (`create`/`update`): verified active patient owner only, enforcing `incoming().patientUid == uid`, `incoming().updatedByUid == request.auth.uid`, `incoming().updatedByRole == 'Patient'`, and `incoming().accountSecurity == true`. `allow delete: if false`.
- **`/patientConsents/{consentId}`**:
  - Read: `canViewConsentStaff()` or `isVerifiedActivePatient() && resource.data.patientUid == request.auth.uid`.
  - Write (`create`/`update`): verified patient managing own consent (`responsibleActorType == 'Patient'`), OR authorized staff (`canViewConsentStaff()`) **strictly when `incoming().status == 'Withdrawn'`** (`responsibleActorType == 'Staff'`). Staff attempts to write `status == 'Granted'` are rejected by security rules. Immutable keys (`id`, `patientUid`, `patientDocId`, `purpose`) protected on update. `allow delete: if false`.
- **`/patientConsentHistory/{historyId}`**:
  - Read: `canViewConsentStaff()` or own verified patient.
  - Create: own verified patient OR authorized staff strictly for `action == 'Withdrawn' && newStatus == 'Withdrawn'`.
  - `allow update, delete: if false` (strictly append-only).
- **`/communicationHistory/{commId}`**:
  - Read scoped by role: `Admin` (all), `Doctor` (appointment, follow-up, prescription-ready, general announcements), `Receptionist` (appointment, follow-up, billing/payment, announcements, account security), `Accountant` (`billing_payment` only). `Pharmacist` and `Patient` read access denied.
  - Update: recipient patient can update ONLY `['deliveryStatus', 'updatedAt']` to `'Read by Recipient'`; `Admin` can update ONLY `['deliveryStatus', 'notes', 'metadataCorrections', 'updatedAt']` while strictly growing `metadataCorrections`. `allow delete: if false`.

---

## 4. Consent & Notification Workflow Verification

1. **No Preselected / No Bundled Consent**: New patient communication preferences default `generalAnnouncements: false`; consent map has `'Not Recorded'` until the patient explicitly grants an individual purpose. Booking an appointment never mutates any consent record.
2. **One-Click Easy Withdrawal**: Both the Patient Portal (`Preferences & Consent` sub-tab) and Staff Consent Panel (`Record Withdrawal` for patient desk/phone requests) record `withdrawnAt`, update status immediately, append an immutable history record, and cause subsequent `patient_announcement` dispatches to log `'Suppressed (No Consent)'` without creating notifications.
3. **Privacy-Safe Notification Previews**: `createSafeNotification` and `validateSanitizedAnnouncement` strip clinical field labels and reject diagnoses, medications (`Telmisartan`, `Metformin`, `Insulin`), dosage units, and symptoms from announcements.

---

## 5. Actual Verification Commands & Results

| Check | Command / Tool | Status | Exact Output / Summary |
| :--- | :--- | :--- | :--- |
| Phase 29 Unit Tests + Full Unit Suite | `npm run test:unit` (`vitest run tests/unit`) | **PASS** | **10/10 test files passed, 72/72 tests passed** (`4.11s`), including **14/14** tests in `tests/unit/communicationConsent.test.ts`. |
| TypeScript Check (`lint_applet`) | `tsc --noEmit` (`npm run lint`) | **PASS** | Completed with exit code **0** (`0` type errors). |
| Production Bundle (`compile_applet`) | `vite build` (`npm run build`) | **PASS** | `Build succeeded - the applet is compiled`. |
| Firestore Emulator Rules Suite | `which java; npm run test:emulator` | **NOT EXECUTED** | Exited with code 1 (`Error: Could not spawn 'java -version'. Please make sure Java is installed and on your system PATH.`). Java JDK is absent in this runtime container, so `tests/firestore/securityRules.test.ts` could not execute against a live local emulator. |
| Firebase Rules Deployment | `firebase deploy --only firestore:rules` | **NOT EXECUTED** | Excluded per workspace policy (local changes only; Spark free tier preserved). |

---

## 6. Unit Test Count & Results Breakdown

`vitest run tests/unit` summary (**10 files, 72 tests passed**):
- `tests/unit/communicationConsent.test.ts`: **14 passed** (Phase 29)
- `tests/unit/followUpCare.test.ts`: **13 passed**
- `tests/unit/medicalRecords.test.ts`: **9 passed**
- `tests/unit/staffOperations.test.ts`: **8 passed**
- `tests/unit/reschedulePlanner.test.ts`: **6 passed**
- `tests/unit/pharmacyIntegrity.test.ts`: **5 passed**
- `tests/unit/inventorySafety.test.ts`: **5 passed**
- `tests/unit/purchasesInventory.test.ts`: **5 passed**
- `tests/unit/clinicalSafety.test.ts`: **4 passed**
- `tests/unit/financeMath.test.ts`: **3 passed**

---

## 7. Known Limitations

- **External Channel Integrations Disabled**: Real SMS, WhatsApp, and Email delivery requires paid backend messaging providers and Blaze/Cloud Functions, which are intentionally excluded to stay within the Firebase Spark free tier. All clinic communications operate exclusively over Firestore-backed in-app notifications (`In-App Portal`), with truthful delivery statuses recorded in `communicationHistory`.
- **Emulator Execution Pending Java JDK**: Although Section F security-rule assertions were written and type-checked inside `tests/firestore/securityRules.test.ts`, running the live local Firestore Emulator (`npm run test:emulator`) requires a host/CI environment with Java JDK 17+ or 21+ installed.
- **Rules Deployment Pending**: `firestore.rules` updates remain local and must be deployed explicitly by an authorized project administrator when ready.
