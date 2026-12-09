# Phase 46 — Chronic Disease Registry & Longitudinal Patient Monitoring Report

## Overview
Phase 46 implements a doctor-authoritative Chronic Disease Registry, zero-duplicate Longitudinal Patient Monitoring, Doctor-Defined Monitoring Plans, Follow-Up & Review Scheduling, Trend Visualization, Patient Portal Chronic Care & Home Vitals reporting, and privacy-safe reminders inside **SmartCare Clinic**.

---

## Key Modules Implemented

### 1. Chronic Condition Registry (`src/lib/chronicDisease.ts`, `src/pages/ChronicDiseasePage.tsx`)
- Linked directly to permanent Patient IDs (`patientId` + `patientCode`) with standardized references (`CHR-YYYY-NNNN`).
- Supports doctor-recorded chronic conditions across Diabetes, Hypertension, Asthma & Respiratory, Thyroid Disorder, Cardiovascular, and other doctor-defined categories.
- **Clinical Governance Guardrail**: Only active **Doctors** can confirm (`Confirmed`, `Active Monitoring`, `Controlled`), modify diagnoses/notes/portal release, or close (`Inactive / Closed`) chronic condition records while preserving immutable `history`. Non-doctor clinical intake (`Receptionist` / `Pharmacist`) enters as `Pending Doctor Confirmation` and cannot release to the Patient Portal; `Accountant` access is denied.
- **Zero Auto-Diagnosis**: No vitals reading, laboratory result, or patient-reported measurement can automatically create or confirm a chronic diagnosis.

### 2. Zero-Duplicate Longitudinal Monitoring & Safe BMI
- Integrates existing clinical records without duplicating vitals, laboratory, consultation, or appointment storage:
  - **Clinic Consultations (`consultations`)**: Blood pressure (`systolic`/`diastolic`), pulse, temperature, weight, SpO₂, and optional positive `heightCm`.
  - **Verified / Amended Laboratory Reports (`diagnosticResults`)**: Extracts numeric values such as HbA1c, TSH, and Blood Glucose with explicit laboratory provenance (`Laboratory Generated`). Draft/`Unverified` and unreleased lab reports are excluded from Patient Portal observations.
  - **Patient Self-Reported Home Measurements (`patientSelfMeasurements`)**: Strictly tagged `provenance: 'Patient Reported'` (`MSR-YYYY-NNNN`), starting as `Unverified Patient Report`. Even after a doctor adds an acknowledgment note (`Reviewed by Doctor (Patient Reported)`), provenance permanently remains `Patient Reported` and raw numeric measurements remain immutable.
- **BMI Safety**: `computeBmiFromPositiveMeasurements` calculates BMI strictly when both positive finite `weight > 0` and `heightCm > 0` exist, returning `null` otherwise and never fabricating or zero-filling missing data.

### 3. Doctor-Defined Monitoring Plans & Reviews (`MON-YYYY-NNNN`, `REV-YYYY-NNNN`)
- **Monitoring Plans (`DoctorMonitoringPlanRecord`)**: Exclusively created and amended by Doctors with explicit objectives, selected tracking parameters, frequency, planned follow-up date, doctor-authored instructions, optional link to existing `ClinicalCarePlanRecord`, and versioned `versionHistory`. Zero hardcoded clinical thresholds, diagnostic protocols, or automated medication changes.
- **Follow-Up & Review Workflow (`ChronicReviewRecord`)**: Integrates optionally with OPD `appointments` and `followUps`, blocks duplicate `Scheduled`/`Rescheduled` reviews on the same `conditionId + scheduledDate`, and supports `Scheduled`, `Completed` (Doctor-only findings, objective progress, plan summary, next review), `Missed`, `Rescheduled`, and `Cancelled` transitions preserving `history`.

### 4. Trend Visualization & UI Integration
- **`src/components/patients/ChronicTrendChart.tsx`**: Responsive SVG longitudinal trend chart splitting contiguous polylines around `null` missing-date gaps (never zero-filling or interpolating fabricated values across gaps), supporting dual Systolic/Diastolic series, explicit provenance inspection, single/sparse-reading notices, and mandatory clinical-review-only disclaimer.
- **`src/pages/ChronicDiseasePage.tsx`**: 4-tab clinical workspace (`Condition Registry`, `Longitudinal Monitoring & Trends`, `Monitoring Plans`, `Reviews & Follow-ups`).
- **`src/components/patients/PatientProfileModal.tsx`**: Added `Chronic Conditions & Trends` tab integrating structured conditions, monitoring plans, reviews, and `<ChronicTrendChart compact />`.
- **`src/components/patientPortal/PatientPortalShell.tsx`**: Added `Chronic Care & Vitals` tab showing only Doctor-confirmed & portal-released conditions (excluding internal `clinicalNotes`), released monitoring instructions, reviews, longitudinal trend chart, and home measurement submission form (`Patient Reported · Unverified`).

### 5. Privacy-Safe Notifications & Security Rules
- **Notifications (`src/lib/notifications.ts`, `src/lib/chronicDisease.ts`, `src/context/DataContext.tsx`)**: Added `chronic_care` category and deduped notifications honoring `followUpReminders`, `appointmentReminders`, and unbundled `patientConsents` (`appointment_followup_reminders` !== `'Withdrawn'`), sanitized of sensitive diagnostic phrasing.
- **Security Schema & Rules (`firebase-blueprint.json`, `firestore.rules`)**: Added schema definitions and local Firestore rules for `/chronicConditions`, `/monitoringPlans`, `/chronicReviews`, and `/patientSelfMeasurements` enforcing non-Accountant branch-scoped reads, Doctor-only condition confirmation/plans/review completion, portal release gates, immutable patient self-measurement raw values, and `allow delete: if false`. **Firestore rules were updated locally and NOT deployed.**

---

## Verification Results
- **TypeScript (`npx tsc --noEmit`)**: Passed with 0 errors.
- **Unit Tests (`npm run test:unit`)**: Passed all 26 test files (207 tests), including 9 new test suites in `tests/unit/chronicDisease.test.ts` covering doctor-authoritative condition lifecycle, monitoring plan versioning, duplicate review prevention, zero-duplicate observation aggregation, positive-only BMI calculation, null-gap trend series, permanent `Patient Reported` provenance, Patient Portal sanitization, branch isolation, and notification hygiene.
- **Applet Build & Lint (`compile_applet`, `lint_applet`)**: Verified clean production bundle and TypeScript lint check.
- **Firestore Security Rules Emulator Tests (`tests/firestore/securityRules.test.ts`)**: **NOT EXECUTED** (`java: not found` in current container runtime; Firestore emulator requires Java).
- **Firestore Rules Deployment**: Staged locally in `/firestore.rules` only — **NOT deployed**.
