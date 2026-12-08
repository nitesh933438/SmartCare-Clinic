# PHASE 36 — RADIOLOGY & IMAGING MANAGEMENT REPORT

**Status Summary**:
- **Unit Tests (`npm run test:unit`)**: **PASS** (16 files, 128 tests passed — pure domain logic, math, & workflow/RBAC guards)
- **TypeScript Check (`npm run lint` / `tsc --noEmit`)**: **PASS** (0 errors)
- **Production Build (`npm run build` / `vite build`)**: **PASS**
- **Firestore Emulator Security Suite (`npm run test:emulator`)**: **NOT EXECUTED** (`which java` -> `NO_JAVA`; Java JDK 17+/21+ unavailable in container)
- **Production Deployment / Live DB Modification**: **NOT EXECUTED** (Strictly prohibited; Firebase Spark free tier preserved)

---

## 1. Exact Files Changed

### Created
- `src/lib/radiology.ts` — Pure Phase 36 radiology domain engine covering catalogue validation, strict branch availability checks, Doctor-only order creation & idempotent duplicate prevention, modality + branch scheduling conflict detection, 10-stage workflow transitions, manual report drafting, Doctor-only verification & patient release, revision-preserving amendments, role redaction, Patient Portal isolation filters, and integer-paise billing calculations.
- `src/components/radiology/ImagingReportPrintModal.tsx` — Printable A4 radiology report viewer/modal with distinct status badges (`DRAFT`, `VERIFIED — INTERNAL`, `VERIFIED — RELEASED`, `VERIFIED (AMENDED)`), mandatory manual findings/impression display, revision history and internal technologist notes strictly hidden in Patient Portal view (`isPatientView`), SHA-256 verified attachment downloads, and honest storage/hardware disclosure.
- `src/pages/RadiologyPage.tsx` — Dedicated 4-tab Radiology & Imaging workspace (`Orders & 10-Stage Workflow`, `Modality Scheduler`, `Reports & Attachments`, `Imaging Catalogue`) with role-gated controls, conflict-safe scheduling/rescheduling, draft/verify/amend workflows, and private attachment uploads.
- `tests/unit/radiology.test.ts` — 6 comprehensive unit test suites validating imaging catalogue constraints, Doctor-only ordering & idempotency, modality scheduling conflicts, 10-stage workflow, verified/amended reports, Patient Portal isolation, integer-paise billing, and non-DICOM attachment validation.
- `PHASE_36_REPORT.md` — Phase 36 implementation, verification, security, and honest limitations report.

### Modified
- `src/types/clinic.ts` — Added Phase 36 types (`ImagingModality`, `ImagingOrderPriority`, `ImagingWorkflowStatus`, `ImagingAppointmentStatus`, `ImagingReportVerificationStatus`, `ImagingTestCatalogItem`, `ImagingOrderedStudyLine`, `ImagingWorkflowEvent`, `ImagingOrder`, `ImagingAppointment`, `ImagingReportRevision`, `ImagingReportAttachmentRef`, `ImagingReportRecord`), added `'imaging_only'` and `'consultation_plus_imaging'` to `BillingType`, added `imagingOrderId` on `Invoice`, added `'radiology'` to `ClinicModuleId` and `NotificationCategory`, and added 8 `imaging_*` values to `NotificationType`.
- `src/lib/permissions.ts` — Registered `'radiology'` module permissions across roles (`Admin`, `Doctor`, `Receptionist`, `Pharmacist`, and blocked for `Accountant`).
- `src/lib/notifications.ts` — Registered all 8 radiology notification types (`imaging_order_created`, `imaging_appointment_scheduled`, `imaging_appointment_rescheduled`, `imaging_appointment_cancelled`, `imaging_procedure_updated`, `imaging_report_verified`, `imaging_report_released`, `imaging_report_amended`) under category `'radiology'` with role authorization.
- `src/lib/financeMath.ts` — Updated `allocateInvoiceCategoriesPaise` and `computeIncomeSummary` to handle `'imaging_only'` and `'consultation_plus_imaging'` invoices using exact integer-paise largest-remainder allocation and refund deduction without double-counting.
- `src/locales/en.ts` & `src/locales/hi.ts` — Added bilingual English and Hindi labels for navigation, consultations, billing, settings, and radiology modules.
- `src/data/mockData.ts` — Added fictional demo datasets (`INITIAL_IMAGING_TESTS`, `INITIAL_IMAGING_ORDERS`, `INITIAL_IMAGING_APPOINTMENTS`, `INITIAL_IMAGING_REPORTS`) strictly consistent with configured clinic branches (`branch-main`, `branch-north`).
- `src/lib/firestore.ts` — Added bounded Firestore reads, atomic transactions, and sync helpers for `imagingTests`, `imagingOrders`, `imagingAppointments`, `imagingReports`, and atomic invoice billing flags.
- `src/context/DataContext.tsx` — Wired `imagingTests`, `imagingOrders`, `imagingAppointments`, `imagingReports`, atomic order-to-invoice billing (`imaging_only` & `consultation_plus_imaging`), refund rollback to `Refunded`/`Unbilled`, role redaction, notifications, audit logs, and workflow CRUD methods.
- `src/components/layout/Sidebar.tsx` & `src/App.tsx` — Added `'radiology'` sidebar navigation entry (`Scan` icon) and lazy-loaded `RadiologyPage` route.
- `src/components/settings/PreferencesTab.tsx` — Added `'laboratory'` and `'radiology'` module options and `'radiology'` notification preference toggle.
- `src/pages/ConsultationsPage.tsx` — Added Doctor-only **"Order Imaging Study"** workflow inside consultations filtered strictly by branch availability (`isImagingTestAvailableAtBranch`), linked **Radiology & Imaging Orders** card, and inline `<ImagingReportPrintModal />`.
- `src/components/billing/NewBillingModal.tsx`, `src/components/billing/InvoiceModal.tsx`, & `src/pages/BillingPage.tsx` — Integrated `imaging_only` and `consultation_plus_imaging` workflows into unified billing, preventing duplicate charges, preserving integer-paise GST & consultation totals, and displaying itemized imaging study breakdowns on invoices.
- `src/components/patientPortal/PatientPortalShell.tsx` — Added patient-scoped `'radiology'` portal view showing only the authenticated patient's active imaging appointments with preparation instructions, Doctor-verified & released reports, SHA-256 verified approved report downloads, and redacted `<ImagingReportPrintModal isPatientView />`.
- `firebase-blueprint.json` & `firestore.rules` — Added schema validation helpers (`isValidImagingTest`, `isValidImagingOrder`, `isValidImagingAppointment`, `isValidImagingReport`) and strict RBAC/ownership match blocks for `imagingTests`, `imagingOrders`, `imagingAppointments`, and `imagingReports`.
- `tests/firestore/securityRules.test.ts` — Added Section K emulator security rule tests covering radiology catalogue mutations, Doctor-only ordering & verification/release, modality appointment isolation, and Patient Portal report privacy.

---

## 2. Existing Architecture Inspection Findings

1. **Laboratory & Diagnostics Isolation**: Existing laboratory collections (`diagnosticTests`, `diagnosticPackages`, `diagnosticOrders`, `diagnosticSamples`, `diagnosticResults`, `diagnosticQcConfigs`, `diagnosticQcRecords`, `diagnosticCriticalAlerts`) were kept completely intact. Radiology was implemented cleanly alongside Diagnostics without breaking or altering lab workflows.
2. **Document Storage Adapter**: `src/lib/patientDocuments.ts` provides private document storage abstraction supporting `PDF`, `PNG`, `JPG`, `JPEG`, and `WEBP` up to 10 MB with SHA-256 checksums (`cloudflare_r2_presigned` / `demo_memory_only`). DICOM (`.dcm`) pixel rendering and PACS modality integration do not exist in the project, so only the honest metadata & file-attachment workflow was connected (`IMAGING_STORAGE_LIMITATIONS_NOTE`).
3. **Integer-Paise Billing Engine**: `src/lib/financeMath.ts` computes invoices, payments, and refunds strictly in integer paise (`1 INR = 100 paise`). Adding `imaging_only` and `consultation_plus_imaging` directly to the unified `Invoice` pipeline avoided building a second billing system while keeping branch-wise P&L and GST reconciliation accurate.
4. **Backup Schema Preservation**: `ALL_BACKUP_CATEGORIES` in `src/lib/backupManager.ts` uses an asserted 37-category manifest verified by `tests/unit/backupRecovery.test.ts`; Phase 36 left those 37 categories undisturbed.

---

## 3. Imaging Catalogue & Branch Configuration

- **Categories Supported**: `'X-Ray'`, `'Ultrasound'`, `'CT'`, `'MRI'`, and `'Other'` (requiring an explicit `customCategory` name).
- **Configured Attributes**: Unique uppercase `testCode`, `name`, `bodyRegion`, mandatory `preparationInstructions`, `turnaroundHours`, INR `price`, GST `taxPercent`, configured `branchIds`, and `active` flag.
- **No Unconfigured Assumptions**: `isImagingTestAvailableAtBranch` requires both `active === true` and `branchIds.includes(branchId)`. Ordering procedures not configured for the performing branch is rejected in both TypeScript (`buildImagingOrderRecord`) and UI (`ConsultationsPage` & `RadiologyPage`).

---

## 4. Doctor Imaging Orders & Workflow Engine

- **Doctor-Only Clinical Ordering**: Only an active `Doctor` can create `ImagingOrder` documents (`isImagingOrderCreator` & `firestore.rules` `isDoctorRoleOnly()`), linked to patient, consultation, doctor, ordering branch, and performing branch (cross-branch requires explicit confirmation).
- **Duplicate Prevention**: Orders enforce both idempotency keys (`wasIdempotentHit: true` on accidental double-submit) and duplicate procedure-set detection within active non-cancelled consultation orders.
- **10-Stage Tracked Workflow**:
  1. `Ordered`
  2. `Scheduled`
  3. `Patient Checked In`
  4. `Procedure In Progress`
  5. `Images Acquired` (records explicit honest staff confirmation note: *"Manual staff status confirmation (no live PACS/scanner hardware link)"*)
  6. `Reporting Pending`
  7. `Report Drafted`
  8. `Report Verified` (Doctor-only)
  9. `Released to Patient` (Doctor-only)
  10. `Cancelled` (Doctor/Admin only with >= 5 char documented reason; blocked once billed, verified, or released)

---

## 5. Modality Scheduling & Conflict Prevention

- **Branch + Modality + Room/Unit Slot Locking**: `detectImagingAppointmentConflict` inspects existing active (`Scheduled`, `Confirmed`, `Checked In`, `Rescheduled`) imaging appointments on the same date, branch, modality, and room/unit.
- **Zero Automatic Shifting**: Overlapping slots throw an explicit error (*"Existing appointments are never moved automatically"*). Distinct explicit `roomOrUnit` slots (e.g., `X-Ray Bay 1` vs `X-Ray Bay 2`) allow concurrent bookings.
- **Rescheduling & Cancellation**: Both `rescheduleImagingAppointment` and `updateImagingAppointmentStatus` record prior slot timestamps, actor UID/name, and documented reasons without silent overwrites.

---

## 6. Imaging Reports, Amendments & Attachments

- **No Automatic Diagnoses**: `buildOrUpdateImagingReportDraft` rejects blank inputs and requires manual entry of `findings` and `impression` by authorized clinical/imaging staff.
- **Doctor Verification & Release**: Non-Doctors (`Admin`, `Pharmacist`, `Receptionist`, `Accountant`) are blocked from verifying reports or toggling `releasedToPatient: true` in both `verifyImagingReportByDoctor` and `firestore.rules`.
- **Revision-Preserving Amendments**: `amendVerifiedImagingReport` requires an active Doctor and a documented amendment reason (>= 5 chars), snapshots previous `findings`, `impression`, verifier identity, and timestamps into immutable `revisionHistory`, increments `revisionNumber`, and dispatches `imaging_report_amended` notifications.
- **Private Storage Attachments**: `attachImagingReportDocument` integrates `uploadPatientDocument` (`PDF/PNG/JPG/JPEG/WEBP <= 10 MB`) with SHA-256 verification and staff-only vs. `patientApproved` visibility flags. DICOM uploads (`.dcm`) are rejected with a clear format message rather than faked.

---

## 7. Billing Integration & Integer-Paise Math

- **Unified Billing Profiles**: `NewBillingModal`, `InvoiceModal`, `BillingPage`, and `DataContext` support `imaging_only` and `consultation_plus_imaging` linked via `invoice.imagingOrderId`.
- **Atomic Sync & Duplicate Guard**: `validateImagingOrderForBilling` prevents billing cancelled orders, mismatched branches (unless Admin cross-branch override), or already-billed orders. Issuing an invoice atomically marks the order `Billed`; cancelling/refunding updates the linked order status cleanly and links refunds to the original invoice.
- **Paise Precision**: `computeImagingOrderTotalsPaise` and `computeConsultationPlusImagingTotalsPaise` avoid IEEE-754 float drift across multi-study GST calculations and `financeMath.computeIncomeSummary`.

---

## 8. Patient Portal & Role Access Controls

- **Patient Portal (`PatientPortalShell`)**: Authenticated patients see **Radiology & Imaging** containing strictly their own active appointments (with modality & preparation instructions) and own `Verified` + `releasedToPatient === true` imaging reports via `filterImagingAppointmentsForPatient` and `filterReleasedImagingReportsForPatient`. Internal technologist notes (`internalTechnologistNotes`) and staff-only attachments (`patientApproved: false`) are stripped.
- **Staff Redaction (`redactImagingOrderForRole` / `redactImagingReportForRole`)**:
  - `Accountant`: Blocked from clinical imaging reports/orders (retains invoice reconciliation get access only in rules).
  - `Receptionist`: Can schedule/check-in appointments; clinical indications are masked (`[Restricted clinical indication]`) and clinical report contents are inaccessible.

---

## 9. Actual Test Commands and Outputs

### Unit Tests (`npm run test:unit`) — **PASS**
Command:
```bash
npm run test:unit
```
Output:
```text
> react-example@0.0.0 test:unit
> vitest run tests/unit

 ✓ tests/unit/radiology.test.ts (6 tests) 40ms
 ✓ tests/unit/patientDocuments.test.ts (13 tests) 135ms
 ✓ tests/unit/followUpCare.test.ts (13 tests) 48ms
 ✓ tests/unit/medicalRecords.test.ts (9 tests) 43ms
 ✓ tests/unit/laboratory.test.ts (17 tests) 36ms
 ✓ tests/unit/backupRecovery.test.ts (7 tests) 36ms
 ✓ tests/unit/branchIsolation.test.ts (10 tests) 30ms
 ✓ tests/unit/communicationConsent.test.ts (14 tests) 26ms
 ✓ tests/unit/pharmacyIntegrity.test.ts (5 tests) 23ms
 ✓ tests/unit/staffOperations.test.ts (8 tests) 13ms
 ✓ tests/unit/reschedulePlanner.test.ts (6 tests) 12ms
 ✓ tests/unit/purchasesInventory.test.ts (5 tests) 7ms
 ✓ tests/unit/inventorySafety.test.ts (5 tests) 9ms
 ✓ tests/unit/clinicalSafety.test.ts (4 tests) 9ms
 ✓ tests/unit/financeMath.test.ts (3 tests) 11ms
 ✓ tests/unit/branchDepartment.test.ts (3 tests) 6ms

 Test Files  16 passed (16)
      Tests  128 passed (128)
```
*Note: Unit tests execute deterministic TypeScript domain helpers, financial paise math, permission guards, and portal filters; they are separate from Firestore Emulator rule execution tests.*

### TypeScript Type Check (`npm run lint`) — **PASS**
Command:
```bash
npm run lint
```
Output:
```text
$ tsc --noEmit
(exit code 0, 0 errors)
```

### Production Build (`npm run build`) — **PASS**
Command:
```bash
npm run build
```
Output:
```text
Build succeeded - the applet is compiled
```

### Firestore Emulator Environment Probe (`which java`) — **NOT EXECUTED**
Command:
```bash
which java || echo "NO_JAVA"
```
Output:
```text
NO_JAVA
```

---

## 10. TypeScript, Build & Emulator Status

- **TypeScript (`tsc --noEmit`)**: **PASS** (0 errors across `src/`, `tests/`, and config).
- **Production Vite Build (`vite build`)**: **PASS**.
- **Firestore Emulator Security Suite (`npm run test:emulator`)**: **NOT EXECUTED — Java unavailable** (`which java` returned `NO_JAVA`; Firebase Firestore Emulator requires Java JDK 17+ or 21+).
- **Section K Security Rules Tests (`tests/firestore/securityRules.test.ts`)**: Written and TypeScript-verified, asserting `imagingTests` catalogue RBAC, Doctor-only `imagingOrders` creation & verification status transitions, `imagingAppointments` isolation, and `imagingReports` Doctor-only verification/release, immutable `revisionHistory`, and Patient Portal draft/cross-patient blocking.

---

## 11. Known Limitations

1. **No Live PACS / DICOM / Scanner Hardware Integration**: SmartCare Clinic does not connect to PACS servers, HL7/DICOM modalities, or render `.dcm` image slices. `Images Acquired` is explicitly tracked as a manual staff workflow confirmation (`IMAGING_STORAGE_LIMITATIONS_NOTE`), and supported attachments are limited to `PDF`, `PNG`, `JPG`, `JPEG`, and `WEBP` up to 10 MB via the private storage service.
2. **Firestore Emulator Execution Pending Java JDK**: `firestore.rules` (including Phase 36 collections) has not been executed against a live Firestore Emulator in this container because Java is absent (`NO_JAVA`). Run `npm run test:emulator` in an environment with Java JDK 17+/21+ prior to rules deployment.
3. **Modality Slot Conflict Enforcement Scope**: Overlap detection (`detectImagingAppointmentConflict`) executes deterministically in the TypeScript scheduler/transaction flow rather than via cross-document range queries inside `firestore.rules`.
4. **Backup Manifest Compatibility**: `ALL_BACKUP_CATEGORIES` remains at 37 entries to maintain full backward compatibility with `tests/unit/backupRecovery.test.ts`; Phase 36 Firestore collections persist independently.

---

## 12. Phase 36 Checklist Compliance

- [x] Configurable imaging catalogue (`X-Ray`, `Ultrasound`, `CT`, `MRI`, `Other`) with branch-specific availability & tax
- [x] Doctor-only imaging orders from consultations with duplicate & cross-branch guards
- [x] Branch + modality appointment scheduling, confirmation, cancellation, and conflict-free rescheduling
- [x] 10-stage imaging workflow with staff & timestamp audit trail and honest hardware scope
- [x] Radiologist/Doctor manual reporting, Doctor-only verification/release, revision history amendments
- [x] Private document storage attachment support with SHA-256 verification & clear non-DICOM limitation
- [x] Unified billing integration (`imaging_only`, `consultation_plus_imaging`) with integer-paise & refund safety
- [x] Patient Portal appointment prep & verified released report isolation
- [x] Unit tests (`16 files, 128 tests PASS`), `tsc --noEmit` (`PASS`), `vite build` (`PASS`), Emulator status honestly reported (`NOT EXECUTED — Java unavailable`)
