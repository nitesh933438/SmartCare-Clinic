# PHASE 34 — LABORATORY & DIAGNOSTIC TEST MANAGEMENT

**Status Summary**: Domain engine, role/RBAC enforcement, Firestore persistence, consultation ordering, specimen collection tracking, bench processing, Doctor-only verification & amendments, integer-paise diagnostic billing, Patient Portal released report viewing, printable A4 reports, Firestore rules & blueprint updates, and unit tests are **COMPLETED & VERIFIED** (`compile_applet`: **PASS**, `lint_applet` (`tsc --noEmit`): **PASS**, `npm run test:unit`: **PASS** — **15 test files, 110/110 tests passed**, including `tests/unit/laboratory.test.ts`: **5/5 passed**). Live Firestore Emulator execution (`npm run test:emulator`) remains **NOT EXECUTED** in this container environment because no `java` runtime is installed (`which java` exited non-zero), and live Firestore rules deployment (`deploy_firebase`) was **NOT EXECUTED** per workspace constraints.

---

## 1. Diagnostic Test Catalogue & Strict Non-Invention of Reference Ranges
- **Typed Catalogue & Parameter Config (`src/types/clinic.ts`, `src/lib/laboratory.ts`)**:
  - Added `DiagnosticTestCatalogItem`, `DiagnosticParameterConfig`, and `DiagnosticTestPackage` with test code uniqueness, category, sample type (`Blood`, `Urine`, `Swab`, `Stool`, `Sputum`, `Imaging / Non-Specimen`, `Other`), preparation instructions, turnaround hours, price, tax percentage (`0–28%`), active/inactive status, and branch availability (`branchIds`).
  - `normalizeParameterConfig` and `LaboratoryPage.tsx` enforce `referenceRangeConfigured: false` by default. No pre-populated or hardcoded clinical normal ranges exist anywhere in the codebase or seed data. When a clinic explicitly sets `referenceRangeConfigured: true`, non-empty `refMin`, `refMax`, or `refText` (and `refMin <= refMax`) are required and stamped with configuring staff attribution.

## 2. Doctor-Only Clinical Orders & Cancellation Governance
- **Clinical Order Creation (`canActorCreateClinicalDiagnosticOrder`, `buildDiagnosticOrderRecord`, `ConsultationsPage.tsx`)**:
  - Only an active `Doctor` can create `DiagnosticOrder` records directly from a consultation (`ConsultationsPage.tsx` -> `"Order Diagnostic Tests"` modal), selecting individual tests and/or packages, clinical reason, priority (`Routine | Urgent | STAT`), and ordering/performing branches (`crossBranchAuthorized` required when routing cross-branch).
  - Receptionists, Pharmacists/lab staff, Accountants, and Patients are rejected both in `DataContext.tsx` (`createDiagnosticOrder`) and in `firestore.rules` (`/diagnosticOrders/{orderId}`).
- **Controlled Cancellation (`cancelDiagnosticOrder`)**: Only an active `Doctor` or `Admin` may cancel unbilled orders with a documented reason (`>= 3` characters); billed orders must first cancel or refund the linked invoice.

## 3. Sample Collection Queue, Barcodes & Duplicate Protection
- **Specimen Collection (`buildSampleCollectionRecord`, `LaboratoryPage.tsx`)**:
  - Generates sequential `sampleId` (`SMP-26-XXXX`) and deterministic barcode values (`SC-LAB-...`) via `generateSampleBarcode`.
  - Records collection timestamp, collecting staff UID/name, `collectionStatus` (`Pending Collection | Collected | Rejected | Recollection Required`), rejection reason, and append-only `trackingHistory[]`.
  - Blocks duplicate active `(orderId, sampleType)` samples while `Pending Collection` or `Collected`; permits fresh recollection once a prior sample is marked `Rejected` or `Recollection Required`.

## 4. Laboratory Bench Processing & Safe Flagging
- **Result Entry (`buildOrUpdateDiagnosticResultRecord`, `computeAbnormalFlag`)**:
  - Permitted for `Admin`, `Pharmacist`, or `labAuthorized === true` / `Diagnostics & Lab` staff (`canActorProcessLabResults`) for `Collected` samples only, enforcing performing-branch access checks.
  - Numeric flags (`Low | High | Normal | Unspecified`) are evaluated strictly against explicitly clinic-configured numeric bounds (`referenceRangeConfigured === true`). Unconfigured parameters always resolve to `Unspecified` without diagnostic claims or clinical interpretations.
  - Lab staff saves always keep `verificationStatus: 'Unverified'` and `releasedToPatient: false`, with verified results locked from non-Doctor edits.

## 5. Doctor Verification, Patient Portal Release & Revision Amendments
- **Doctor-Only Sign-Off (`canActorVerifyDiagnosticResult`, `verifyDiagnosticResultByDoctor`)**:
  - Only an active `Doctor` can verify `Completed` reports (`verificationStatus: 'Verified'`, `verifiedByUid`, `verifiedByName`, `verifiedAt`) and release or withhold reports for the Patient Portal (`releaseDiagnosticResultToPatient`). Lab staff cannot self-approve results.
- **Revision-Preserving Amendments (`amendVerifiedDiagnosticResult`)**:
  - Verified results cannot be silently overwritten. Doctor amendments increment `revisionNumber`, append full prior parameter snapshots and verification metadata to `revisionHistory[]`, require a documented amendment reason (`>= 5` characters), and write `LAB_RESULT_AMENDED` audit logs.

## 6. Printable A4 Reports & Redaction
- **A4 Diagnostic Report Modal (`src/components/laboratory/DiagnosticReportPrintModal.tsx`)**:
  - Clearly distinguishes `DOCTOR VERIFIED LABORATORY REPORT` from `UNVERIFIED — PRELIMINARY` banners, prints clinic/branch letterhead, sample ID & barcode, parameters, configured-only reference ranges, threshold flags, and revision history.
  - Suppresses `internalLabNotes` completely in Patient Portal (`hideInternalNotes`) and for non-lab staff (`redactDiagnosticResultForRole`).

## 7. Patient Portal Privacy & Report Access
- **Patient Portal Integration (`PatientPortalShell.tsx`, `src/lib/firestore.ts`, `src/lib/laboratory.ts`)**:
  - Added `"Lab Reports"` (`lab_reports`) tab powered by `filterReleasedLabResultsForPatient` and bounded Firestore query constraints (`patientId == linkedPatientDocId`, `processingStatus == 'Completed'`, `verificationStatus == 'Verified'`, `releasedToPatient == true`).
  - Strips `internalLabNotes`, `assignedLabStaffUid`, and `enteredByUid` before rendering to patients. Unverified, incomplete, unreleased, or cross-patient reports remain strictly hidden and blocked by Firestore rules.

## 8. Billing Integration & Anti-Duplicate Accounting
- **Diagnostic Invoice Mode (`diagnostic_only`) (`NewBillingModal.tsx`, `BillingPage.tsx`, `InvoiceModal.tsx`, `DataContext.tsx`)**:
  - Added `diagnostic_only` invoice profile linking `diagnosticOrderId`, computing exact integer-paise subtotal + tax (`computeDiagnosticOrderTotalsPaise`), and recording itemized test lines on `InvoiceModal`.
  - `validateDiagnosticOrderForBilling` and Firestore transactions block cancelled orders, prevent duplicate billing, enforce branch consistency (with Admin cross-branch override option), revert order `billingStatus` to `'Unbilled'` on invoice cancellation, and update `billingStatus` to `'Refunded'` on full approved refund.

## 9. In-App Notifications Only (No Auto External Messaging)
- Added `'laboratory'` notification category (`src/types/clinic.ts`, `src/lib/notifications.ts`, `firestore.rules`, `firebase-blueprint.json`).
- Triggers strictly in-app `notifications` documents for new orders, recollection alerts, results awaiting Doctor verification, and released Patient Portal reports. Zero automatic SMS, WhatsApp, or external emails are sent.

## 10. RBAC, Branch Isolation & Security Rules / Blueprint Sync
- **Staff Lab Authorization (`AuthContext.tsx`, `StaffFormModal.tsx`, `firestore.ts`, `permissions.ts`)**: Added `labAuthorized` boolean configurable only by Admin; blocked self-signup privilege escalation in `firestore.rules`. Accountants are denied clinical laboratory access (`diagnosticResults` read/write and `LaboratoryPage` access).
- **Firestore Rules & Blueprint (`firestore.rules`, `firebase-blueprint.json` — Not Deployed)**:
  - Added schema validation functions and rules for `/diagnosticTests/{testId}`, `/diagnosticPackages/{packageId}`, `/diagnosticOrders/{orderId}`, `/diagnosticSamples/{sampleId}`, and `/diagnosticResults/{resultId}`.
  - Added `'diagnostic_only'` + `diagnosticOrderId` to `isValidInvoice`, `'laboratory'` to `isValidNotification` + Patient notification reads, and `labAuthorized` to `isValidUserProfile` / `isValidStaffMember`.

## 11. Verification & Test Matrix

| Check / Suite | Command / Method | Outcome | Notes |
| :--- | :--- | :--- | :--- |
| TypeScript Typecheck | `lint_applet` (`tsc --noEmit`) | **PASS** | Zero TypeScript errors across all modified and new modules |
| Production Build | `compile_applet` (`vite build`) | **PASS** | Clean production Vite bundle |
| Full Unit Test Suite | `npm run test:unit` | **PASS** | **15 test files, 110/110 tests passed** |
| Phase 34 Lab Unit Tests | `tests/unit/laboratory.test.ts` | **PASS** | **5/5 tests passed** (no invented ranges, Doctor-only ordering/verification, sample barcodes & duplicate/recollection guards, abnormal flag thresholds, Patient Portal filtering, role redaction, revision amendments, integer-paise billing & duplicate prevention) |
| Firestore Rules Emulator Suite | `which java` / `npm run test:emulator` | **NOT EXECUTED** | Phase 34 emulator tests added to `tests/firestore/securityRules.test.ts` (Section I), but `java` runtime is absent in container environment (`NO_JAVA`) |
| Live Rules Deployment | `deploy_firebase` | **NOT EXECUTED** | Withheld per workspace instructions; rules verified structurally |

## 12. Known Limitations & Backup Scope Disclosure
- **Backup Manifest Scope**: `ALL_BACKUP_CATEGORIES` in `src/lib/backupRecovery.ts` remains fixed at the 37 categories verified by `tests/unit/backupRecovery.test.ts`. Phase 34 collections (`diagnosticTests`, `diagnosticPackages`, `diagnosticOrders`, `diagnosticSamples`, `diagnosticResults`) are persisted in Firestore and accessed live via `LaboratoryPage.tsx`, `ConsultationsPage.tsx`, `BillingPage.tsx`, and `PatientPortalShell.tsx`, and are not currently bundled into the 37-category JSON/CSV backup export manifest.
- **Emulator Execution**: Live Firestore security rules execution against `@firebase/rules-unit-testing` requires Java JDK 17+ / 21+ to start the local Firebase Firestore Emulator (`npm run test:emulator`).
