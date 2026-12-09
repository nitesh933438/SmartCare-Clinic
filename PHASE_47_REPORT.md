# Phase 47 — Clinical Risk Assessment & Patient Safety Monitoring Report

## Overview
Phase 47 implements a doctor-authoritative Clinical Risk Assessment & Patient Safety Monitoring module inside **SmartCare Clinic**, integrated across existing patient profiles, consultations, prescriptions, vitals, laboratory reports, radiology studies, allergies/ADRs, chronic disease monitoring, care plans, appointments, follow-ups, notifications, audit logs, branch isolation, and Patient Portal privacy controls.

---

## Key Modules Implemented

### 1. Reused Existing Clinical Modules (Zero Duplicate Records)
- Clinical safety records (`ClinicalSafetyObservationRecord`, reference format `SAF-YYYY-NNNN`) link directly to permanent patient documents (`patientId` + `patientCode`) and optionally reference existing clinic records without duplicating clinical data:
  - Consultations & Vitals (`consultations`)
  - Prescriptions (`prescriptions`)
  - Laboratory Reports (`diagnosticResults`)
  - Radiology Reports (`imagingReports`)
  - Allergies & Adverse Drug Reactions (`patientAllergies`, `adverseDrugReactions`)
  - Chronic Disease Registry & Care Plans (`chronicConditions`, `carePlans`)
  - Appointments & Follow-Ups (`appointments`, `followUps`)

### 2. Clinical Safety Observations & Concern-vs-Finding Separation (`src/lib/clinicalSafety.ts`)
- Authorized active staff (`Admin`, `Doctor`, `Receptionist`, `Pharmacist`) within the record's branch can log patient safety observations across configurable categories (`Allergy Safety Concern`, `Medication Safety Concern`, `Abnormal Observation Requiring Review`, `Follow-Up Concern`, `Clinical Documentation Concern`, `Other Clinical Safety Concern`) and structured information sources.
- **Zero Auto-Risk Scoring / Zero AI Diagnosis**: Observations never compute automatic risk levels or clinical diagnoses from vitals or laboratory values.
- Every newly reported staff concern starts strictly with:
  - `status: 'Pending Review'`
  - `concernOnly: true`
  - `doctorConfirmed: false`
  - `releasedToPatient: false` and `patientInstructionsApproved: false`
  - `doctorAssessment: undefined` and `assessmentHistory: []`
- Observation creation is rejected for archived patient profiles (`status === 'Archived'`) or descriptions shorter than 5 characters.

### 3. Doctor-Only Clinical Risk Assessment (`src/lib/clinicalSafety.ts`, `src/pages/ClinicalSafetyPage.tsx`)
- Only an active `Doctor` assigned to the record's branch (`canPerformDoctorSafetyAssessment`) can evaluate safety concerns, convert an unconfirmed staff observation into a Doctor-confirmed clinical record (`concernOnly: false`, `doctorConfirmed: true`), and manually select a `DoctorRiskCategory` (`Low`, `Moderate`, `High`, `Urgent Review`).
- Records narrative `clinicalAssessment`, `assessmentReason`, `requiredReviewAction`, optional `urgentClinicalGuidanceNotice`, `reviewDate`, and optional `nextReviewDate` (`nextReviewDate >= reviewDate`).
- Every Doctor evaluation appends an immutable entry to `assessmentHistory[]` alongside `statusHistory[]`.
- `Admin`, `Receptionist`, `Pharmacist`, and `Accountant` are strictly blocked from recording clinical risk assessments in both domain logic and Firestore security rules.

### 4. Lifecycle State Machine & Escalation Governance
- Enforced transitions across `Reported`, `Pending Review`, `Under Clinical Review`, `Action Required`, `Monitoring`, `Resolved`, `Closed`, and `Reopened`.
- **Mandatory Reopen Reason**: Reopening a `Resolved` or `Closed` safety case requires a documented reason of at least 5 characters (`reopenSafetyObservation`), increments `reopenCount`, and appends to `statusHistory[]`.
- **Assignment, Overdue Detection & Escalation**:
  - `assignSafetyConcernToDoctor` assigns active branch-authorized Doctors and rejects cross-branch or inactive assignees.
  - `isSafetyReviewOverdue` checks open records with `dueReviewAt < todayIso`.
  - `escalateSafetyObservation` records branch-verified Doctor escalation targets, overdue status detection, and escalation reason in append-only `escalationHistory[]`.
  - `acknowledgeSafetyObservation` enforces Doctor-only clinician acknowledgement with optional action notes.

### 5. Operational Summary, UI Views & Patient Portal Privacy Isolation
- **Clinical Safety Workspace (`src/pages/ClinicalSafetyPage.tsx`)**: Added `/clinicalSafety` navigation item (`src/components/layout/Sidebar.tsx`, `src/App.tsx`, `src/components/layout/SearchModal.tsx`, `src/locales/en.ts`, `src/locales/hi.ts`) with branch/status/category/overdue filters, explicit visual separation between unverified staff concerns and Doctor-confirmed assessments, and immutable audit/escalation history panels.
- **Patient Profile Integration (`src/components/patients/PatientProfileModal.tsx`)**: Added a `Clinical Safety` tab displaying branch-authorized patient safety cases, overdue indicators, Doctor risk assessments, and linked Allergy/ADR/Chronic registry references.
- **Dashboard Operational Summary (`src/pages/DashboardPage.tsx`)**: Added a branch-scoped `Clinical Safety Operational Summary` card computed via `aggregateClinicalSafetyOperationalSummary` reporting aggregate counts (`totalOpen`, `pendingClinicalReview`, `overdueSafetyReviews`, `actionRequiredCount`, `monitoringCount`, `escalatedUnacknowledged`, `resolvedOrClosedCount`, and per-branch counts) with **zero patient PII** and **zero ranking of doctors or staff**. Completely hidden and unauthorized for `Accountant`.
- **Patient Portal Redaction (`src/lib/clinicalSafety.ts`, `src/lib/firestore.ts`, `src/components/patientPortal/PatientPortalShell.tsx`)**:
  - Unconfirmed staff observations, staff reporter UIDs, raw staff concern text, clinician risk categories (`Low`/`Moderate`/`High`/`Urgent Review`), internal clinical reasoning, and escalation trails are never exposed to patients.
  - Only when an active Doctor explicitly calls `releaseSafetyInstructionsToPatient` (`doctorConfirmed && patientInstructionsApproved && releasedToPatient`) does `sanitizeSafetyRecordForPatientPortal` emit a `PatientPortalSafetyNotice` shown in the Patient Portal `Safety Notices` tab.
- **Privacy-Safe Notifications (`src/lib/notifications.ts`, `src/context/DataContext.tsx`)**: Added 7 `clinical_safety` notification types via `buildClinicalSafetyNotification` referencing `safetyReference` (`SAF-YYYY-NNNN`) without leaking patient PII or raw clinical descriptions, and honoring patient communication preferences and consent when releasing patient-facing safety guidance.

### 6. Security Schema, Local Proposed Rules & Permission Matrix
- **Permissions (`src/lib/permissions.ts`)**: Added `clinicalSafety` module (`Admin`: view/create/edit/export/manage; `Doctor`: full clinical CRUD/approve/manage; `Receptionist` & `Pharmacist`: view/create; `Accountant`: all `false`).
- **Firestore Blueprint & Rules (`firebase-blueprint.json`, `firestore.rules`)**:
  - Updated `Notification.category` enum and patient notification read rules to allow `'clinical_safety'` (and `'chronic_care'`).
  - Added `/clinicalSafetyObservations/{safetyId}` schema and security rules enforcing branch-scoped non-Accountant staff read/create, unconfirmed-only initial creation (`concernOnly == true`, `doctorConfirmed == false`, no `doctorAssessment`), Doctor-only clinical confirmation/risk assessment/patient-instruction release, Admin operational closure/reopen without altering risk or clinical fields, patient portal read strictly gated by `doctorConfirmed == true && releasedToPatient == true && patientInstructionsApproved == true` + `matchesOwnPatient`, and `allow delete: if false`.
  - **Deployment Status**: `/firestore.rules` was updated locally only and **NOT deployed** to production Firestore.

---

## Verification Results
- **TypeScript (`npx tsc --noEmit` / `lint_applet`)**: **PASSED** — 0 errors.
- **Production Bundle (`vite build` / `compile_applet`)**: **PASSED** — clean build (`Build succeeded - the applet is compiled`).
- **Unit Tests (`npm run test:unit`)**: **PASSED** — all **27 test files (216 tests)** passed, including all 9 tests in `tests/unit/clinicalSafetyPhase47.test.ts` covering unconfirmed observation creation, archived/short-input rejection, Doctor-only risk assessment enforcement, zero auto-scoring, immutable `assessmentHistory`, lifecycle transitions & mandatory reopen reasons, Doctor assignment/overdue/escalation/acknowledgement, Patient Portal PII/risk redaction, branch isolation, Accountant exclusion, zero-PII operational summaries, and privacy-safe `clinical_safety` notifications.
- **Firestore Security Rules Emulator Tests (`tests/firestore/securityRules.test.ts`, Section Q)**: **NOT EXECUTED** (`NO_JAVA` / `java: not found` in current container runtime; Firestore emulator requires Java).
- **Firestore Rules Deployment**: Local proposed changes staged in `/firestore.rules` only — **NOT deployed**.
