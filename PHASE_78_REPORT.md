# PHASE 78 — Clinic Patient Safety, Medical Incident & Corrective Action Management

## 1. Summary of Implemented Scope
Phase 78 adds a full, role-scoped Patient Safety Incident, Near-Miss Reporting, Human-Led Root Cause Analysis (RCA), Corrective & Preventive Action (CAPA) Governance, and Safety Monitoring module inside the SmartCare Clinic web application while preserving all Phase 1–77 modules and Firestore/Firebase conventions.

## 2. Modified & Created Files
- **`src/types/clinic.ts`**: Added `'patientSafetyIncidents'` to `ClinicModuleId`, 10 `'psi_*'` values to `NotificationType`, `'patient_safety_incidents'` to `NotificationCategory`, and typed records (`PatientSafetyIncidentRecord`, `PatientSafetyCapaRecord`, `OriginalIncidentSubmissionSnapshot`, `IncidentInvestigationRevision`, `SafetyMonitoringDashboardSummary`, `SafetyIncidentAuditEntry`, etc.).
- **`src/lib/permissions.ts`**: Added `'patientSafetyIncidents'` to `CLINIC_MODULES` and configured `DEFAULT_ROLE_PERMISSIONS` (`Admin`: full; `Doctor`: view/create/edit/approve/export; `Pharmacist`: view/create/edit; `Receptionist`: view/create; `Accountant`: blocked).
- **`src/lib/patientSafetyIncidents.ts`** (created): Domain engine covering:
  - Validation of all 9 safety categories and safe supporting document reference sanitization (rejecting unsafe URI schemes).
  - Incident (`PSI-YYYY-NNNN`) vs Near-Miss (`PNM-YYYY-NNNN`, `patientHarmOccurred: false`) separation and verbatim `originalSubmission` snapshot preservation.
  - Non-punitive culture & human-led RCA notices (`SAFETY_INCIDENT_CULTURE_NOTICE`, `SAFETY_INVESTIGATION_BOUNDARY_NOTICE`).
  - Role projection, confidential reporter masking (`Confidential Reporter`), and branch isolation (`canActorAccessSafetyIncidentModule`, `sanitizeSafetyIncidentForViewer`, `filterSafetyIncidentsForActor`, `filterSafetyCapasForActor`).
  - Investigator assignment & append-only RCA revision history (`addInvestigationRcaRevision`, `reviewSafetyIncidentRca`) with Five Whys, 6 contributing factor categories, workflow/equipment/training/human-factor analysis, and Admin/Doctor review decisions (`Pending Review`, `Accepted`, `Revision Requested`).
  - CAPA lifecycle (`createSafetyCapaAction`, `updateSafetyCapaProgress`, `verifyOrRejectSafetyCapa`, `closeSafetyCapaAction`, `getEffectiveSafetyCapaStatus`, `isSafetyCapaOverdue`), mandatory CAPA resolution gate (`canResolveOrCloseIncident`), and `Closed` record immutability.
  - Dashboard trend calculation (`buildSafetyMonitoringDashboard` — strictly system-level branch/category metrics with zero staff rankings), scrubbed due/overdue reminder evaluation (`evaluateSafetyIncidentReminders`), and zero-PII governance CSV export (`exportSanitizedSafetySummaryCsv`).
- **`src/lib/notifications.ts`**: Added `'patient_safety_incidents'` category permissions, `psi_*` notification types, and `buildSafetyIncidentManagementNotification` with email/phone/PII redaction and `dedupKey` deduplication.
- **`src/lib/firestore.ts`**: Added bounded Firestore fetchers (`listPatientSafetyIncidentsFromFirestore`, `listPatientSafetyCapasFromFirestore`) and `runTransaction`-backed atomic writers (`savePatientSafetyIncidentInFirestore`, `createOrUpdateSafetyCapaAtomicInFirestore`) enforcing `Closed` locks and verifying all `linkedCapaIds` mandatory CAPAs are `Verified` or `Closed` before allowing `Resolved` or `Closed`.
- **`src/data/mockData.ts`**: Added fictional seed incidents (`INITIAL_PATIENT_SAFETY_INCIDENTS`) and CAPAs (`INITIAL_PATIENT_SAFETY_CAPAS`) spanning `branch-main` and `branch-west`.
- **`src/context/DataContext.tsx`**: Wired `patientSafetyIncidents`, `patientSafetyCapas`, `safetyMonitoringDashboard`, demo/live hydration (skipping `Accountant`), and all 11 mutation/reminder/CSV actions with `auditLogs` and deduplicated notifications.
- **`src/pages/PatientSafetyIncidentsPage.tsx`** (created): Built the Patient Safety Monitoring Dashboard, Incidents & Near Misses Register, CAPA Register, Report Incident/Near Miss Modal, and Incident Investigation/RCA/CAPA Workspace Drawer.
- **`src/components/layout/Sidebar.tsx`**, **`src/components/layout/SearchModal.tsx`**, **`src/App.tsx`**, **`src/locales/en.ts`**, **`src/locales/hi.ts`**: Wired navigation, quick search (role-sanitized), localized labels, and lazy route mounting.
- **`firebase-blueprint.json` & `firestore.rules`**: Added local schema definitions and rules for `/patientSafetyIncidents/{incidentId}` and `/patientSafetyCapas/{capaId}`. **Note: Live Firestore rules and Firebase configuration were NOT deployed or modified.**
- **`tests/unit/patientSafetyIncidents.test.ts`** (created): Added unit tests verifying validation, near-miss vs incident distinction, `originalSubmission` immutability, RBAC, branch isolation, confidential reporter masking, RCA revision history, CAPA due/overdue tracking, mandatory CAPA blocking, `Closed` immutability, dashboard trends, CSV scrubbing, and notification PII redaction.

## 3. Role-Based Access & Privacy Safeguards
- **Admin**: Full branch/governance visibility, investigator assignment, RCA review, CAPA verification/closure, resolution/closure, reminder refresh, and scrubbed CSV export.
- **Doctor**: Branch-scoped investigation, RCA authoring & review, CAPA creation/verification/closure, incident resolution/closure, and scrubbed CSV export.
- **Pharmacist**: Branch-scoped reporting, medication/dispensing & assigned investigation participation, CAPA creation/updates, cannot resolve/close incidents or verify CAPAs.
- **Receptionist**: Branch-scoped submission and viewing of permitted operational categories (`Patient falls and physical safety incidents`, `Equipment and infrastructure incidents`, `Other operational safety incidents`) plus own reports; clinical/patient identifiers, RCA details, and unauthorized confidential reporters are strictly masked.
- **Accountant & Patient Sessions**: Strictly blocked from accessing `patientSafetyIncidents` and `patientSafetyCapas` in permissions, UI, search, notifications, data context, and Firestore rules.

## 4. Non-Punitive & Clinical Safety Boundaries
- Incident & Near-Miss workflows explicitly reject automated staff fault scoring or rankings; dashboard metrics track only branch and category counts.
- All Root Cause Analysis and Corrective/Preventive Action determinations are human-authored and human-reviewed; no automated clinical, legal, or liability conclusions are issued.

## 5. Verification Results (Observed)
- **`npm run lint` (`tsc --noEmit`)**: Passed (exit code 0, zero TypeScript errors).
- **Production Build (`compile_applet` / Vite build)**: Passed cleanly.
- **Phase 78 Unit Tests (`npx vitest run tests/unit/patientSafetyIncidents.test.ts`)**: 1 file, **8/8 tests passed**.
- **Full Unit Test Suite (`npx vitest run tests/unit`)**: **57 test files, 486/486 tests passed**.
- **Firestore Emulator Suite (`npm run test:emulator`)**: Failed to spawn (exit code 1) in this container due to missing Java runtime (`Error: Could not spawn java -version`). Local `firestore.rules` updates remain undeployed as instructed.
