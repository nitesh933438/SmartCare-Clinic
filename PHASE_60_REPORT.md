# Phase 60 — Clinic Maintenance Requests, Work Orders & Service Vendor Management

## Executive Summary
Phase 60 implements an integrated **Clinic Maintenance Requests, Work Orders & Service Vendor Management** module in the SmartCare Clinic OPD application, extending Phase 52 (Resource Management) and Phase 59 (Asset & Equipment Lifecycle Management) without duplicating existing patient, supplier, expense, staff, branch, notification, or audit architectures.

All financial figures use strict non-negative integer paise arithmetic, private document attachments forbid public URLs and path traversal, work-order completion never automatically certifies or restores an asset to clinical use (requiring explicit Doctor/Admin safety verification), and service vendor records expose zero patient PII.

---

## Implemented Capabilities

### 1. Maintenance Request Management
- **Structured Requests**: Supports clinic assets, rooms, equipment, and facility maintenance requests with unique generated IDs (`MR-YYYY-NNNN`), category (`Medical Equipment`, `Facility & Infrastructure`, `IT & Systems`, `HVAC & Utilities`, `Biomedical Calibration`, `General Maintenance`), priority (`Low`, `Medium`, `High`, `Critical`), branch, department, location, requester, and creation timestamp.
- **9-Status Controlled Lifecycle**: `Submitted` → `Under Review` → `Approved` / `Rejected` → `Assigned` → `In Progress` → `On Hold` → `Completed` / `Cancelled`.
- **Append-Only Status History**: Every transition records actor UID, actor name, timestamp, prior/target status, and mandatory reasons for rejections, cancellations, and holds.
- **Secure Attachments**: Validates private document storage keys via `validateSecureMaintenanceAttachments` — blocks public `http://`/`https://` URLs, `data:` URLs, and path-traversal (`..`) segments.
- **Idempotency & Duplicate Protection**: Prevents duplicate active open requests for the same asset/location via duplicate checks and `idempotencyKey`.

### 2. Work Order Management
- **Approved-Request Gating**: Work orders (`WO-YYYY-NNNN`) can only be generated from `Approved` maintenance requests (with duplicate work-order prevention unless explicitly Admin-authorized with an audited `authorizedDuplicateReason`).
- **Assignment & Scheduling**: Assigns eligible internal staff/technicians or active branch-compatible service vendors; tracks `plannedStartDate`, `expectedCompletionDate`, `actualCompletionDate`, work description, findings, and completion notes.
- **Integer Paise Cost Accounting**: Tracks itemized parts/material usage (`WorkOrderPartItem[]` with integer unit cost and line totals), service charges, estimated cost, and actual total cost strictly in non-negative integer paise.
- **Complete History**: Append-only work order `statusHistory` across `Open`, `Assigned`, `In Progress`, `On Hold`, `Completed`, and `Cancelled`.

### 3. Service Vendor Management
- **Vendor Directory (`VND-NNN`)**: Manages vendor name, service categories, contact details, branch coverage (`branchIds`), active/inactive status, and contract notes.
- **Admin-Only Governance**: Only authorized `Admin` users can create or modify service vendors. Inactive or cross-branch vendors are blocked from work order assignment.
- **Zero Patient PII Exposure**: Vendor records and vendor work-order summaries contain strictly equipment/facility service data with zero patient identifiers or clinical PII.

### 4. Asset Lifecycle & Clinical Safety Integration (Phase 59)
- **Automated Downtime Transitions**: Linking an asset to a maintenance work order transitions the asset to `Under Maintenance` or `Under Repair` while preserving existing calibration and warranty history.
- **Clinical Use Safety Gate**: Non-active assets (`Under Maintenance`, `Under Repair`, `Decommissioned`) and assets with failed/unverified calibration remain blocked from clinical use (`canUseAssetClinically`).
- **No Auto-Certification on Completion**: Completing a work order **never** automatically returns an asset to `Active` status or clears calibration safety gates. An authorized `Doctor` or `Admin` must explicitly run `verifyAndRestoreClinicAsset` (`restoreAssetToClinicalUse`) with safety inspection notes and calibration verification.

### 5. Dashboard, Reports & UI (`src/pages/MaintenancePage.tsx`)
- **5-Tab Interface**:
  1. **Dashboard & Reports**: Branch-filtered metrics (open requests, pending approvals, active work orders, overdue work orders, completed work orders, total maintenance cost in formatted ₹ from integer paise, category breakdown, vendor activity summary, and asset history summary — zero patient PII).
  2. **Maintenance Requests**: Search, status/priority/branch filters, request submission modal (with private attachment keys), review/approve/reject/cancel transitions, and status history drawer.
  3. **Work Orders**: Search, status/overdue filters, work-order creation from approved requests, assignment, parts/cost recording, findings/completion modal, and Admin duplicate-override auditing.
  4. **Asset Safety & Lifecycle**: Live view of clinic assets, safety readiness badge, calibration/warranty preservation, and explicit Doctor/Admin safety verification & restoration modal.
  5. **Service Vendors**: Admin-managed vendor registry with branch coverage and active/inactive controls (read-only view for non-Admins).
- **Navigation & i18n**: Integrated into `Sidebar.tsx`, lazy-loaded in `src/App.tsx`, with English (`src/locales/en.ts`) and Hindi (`src/locales/hi.ts`) labels.

### 6. Role & Branch Security, Audit Logs, Notifications & Firestore Layer
- **RBAC & Branch Isolation**:
  - `Admin`: Full maintenance, work-order, vendor, and cross-branch governance.
  - `Doctor`: Submit/review requests (including medical equipment) and perform clinical safety verification on assets within assigned branches.
  - `Receptionist` / `Nurse` / `Lab Technician` / `Pharmacist`: Submit non-restricted facility/branch requests within assigned branches; blocked from medical-equipment restricted actions and Admin approvals.
  - `Accountant`: Strictly read-only access for financial review (blocked from creating/modifying requests, work orders, vendors, or restoring assets).
- **Audit Logging & Notifications**: Every create, approval, rejection, work-order creation/completion, asset restoration, vendor update, and access denial invokes `logAction` / `logAccessDenied` and role-scoped `createNotification` (`category: 'maintenance'`).
- **Firestore Persistence & Local Rules**:
  - `src/lib/firestore.ts`: Added clinic asset, maintenance request, work order, and service vendor readers/writers plus transactional `createWorkOrderAtomicInFirestore` and `completeWorkOrderAtomicInFirestore` using `runTransaction`.
  - `firestore.rules` (local only — **NOT deployed**): Hardened `/clinicAssets/{assetId}`, `/maintenanceRequests/{reqId}`, `/workOrders/{woId}`, and `/serviceVendors/{vendorId}` with branch isolation (`staffCanAccessRecordBranch`), role checks, integer paise validation (`is int`), append-only history enforcement, immutable code fields, and `allow delete: if false`.
  - `firebase-blueprint.json`: Updated with `ClinicAssetRecord` entity/collection and synced Phase 60 fields on `MaintenanceRequestRecord` and `WorkOrderRecord`.

---

## Files Created & Modified

### Created
- `src/lib/maintenanceWorkOrders.ts` — Core Phase 60 domain logic, state machines, integer paise math, attachment security, clinical safety verification gate, vendor zero-PII summaries, and dashboard analytics.
- `src/pages/MaintenancePage.tsx` — Complete 5-tab Maintenance, Work Orders, Asset Safety, Vendors, and Dashboard UI.
- `tests/unit/maintenanceWorkOrders.test.ts` — 13 unit tests covering all Phase 60 requirements.
- `PHASE_60_REPORT.md` — This verification and completion report.

### Modified
- `src/types/clinic.ts` — Added `attachmentStorageKeys`, `cancellationReason`, `idempotencyKey` on `MaintenanceRequestRecord`, and `plannedStartDate`, `authorizedDuplicateReason`, `idempotencyKey` on `WorkOrderRecord`.
- `src/lib/firestore.ts` — Added Phase 59/60 Firestore collection helpers and transactional `runTransaction` work order creation/completion helpers.
- `src/context/DataContext.tsx` — Added state, demo/live hydration, and 13 Phase 60 workflow actions with audit logging and notifications.
- `src/data/mockData.ts` — Seeded realistic Phase 59/60 demo assets, service vendors, maintenance requests, and work orders aligned with `ClinicAssetCategory` and `StaffMember` types.
- `src/lib/notifications.ts` — Added `maintenance` category default authorized roles mapping.
- `src/lib/staffCommunication.ts` — Fixed strict `branchId` TypeScript narrowing guard.
- `src/components/layout/Sidebar.tsx` — Added `maintenance` navigation item (`Wrench` icon).
- `src/App.tsx` — Lazy-loaded and routed `MaintenancePage`.
- `src/locales/en.ts` & `src/locales/hi.ts` — Added `nav.maintenance` translations.
- `firestore.rules` — Hardened local security rules for `clinicAssets`, `maintenanceRequests`, `workOrders`, and `serviceVendors` (**updated locally only; not deployed**).
- `firebase-blueprint.json` — Added `ClinicAssetRecord` schema/collection and Phase 60 field definitions.
- `tests/unit/portalAppointments.test.ts` — Aligned pre-existing test fixture fields with `DoctorSetting` and `ClinicSettings` types.

---

## Verification Results

### 1. TypeScript Typecheck, Lint & Production Build
**Command:**
```bash
npx tsc --noEmit && npm run lint && npm run build
```
**Actual Output:**
- Exit code: `0`
- `npx tsc --noEmit`: Passed with 0 errors
- `npm run lint` (`tsc --noEmit`): Passed with 0 errors
- `npm run build` (`vite build`):
  - `✓ 1819 modules transformed.`
  - `dist/assets/MaintenancePage-DUc89wfL.js 107.16 kB │ gzip: 15.49 kB`
  - `✓ built in 1.62s`
  - `PWA v2.0.0 — precache 80 entries (5378.30 KiB)`

### 2. Vitest Unit Test Suite
**Command:**
```bash
npx vitest run tests/unit
```
**Actual Output:**
- Exit code: `0`
- **Test Files:** `39 passed (39)`
- **Tests:** `297 passed (297)`
- **Phase 60 Suite (`tests/unit/maintenanceWorkOrders.test.ts`):** `13 passed (13)` covering:
  1. Maintenance request creation, ID generation, and secure attachment validation (blocking public URLs and `..` path traversal)
  2. Controlled 9-status transitions, mandatory rejection/cancellation reasons, and append-only status history
  3. Duplicate open request prevention and idempotency checks
  4. Approved-request gating and duplicate work-order prevention (plus Admin-authorized override with audited reason)
  5. Technician and branch-eligible active service vendor assignment (blocking inactive/out-of-branch vendors)
  6. Integer paise parts and service cost accounting (rejecting negative or floating-point values)
  7. Asset lifecycle transition to `Under Maintenance` / `Under Repair` while preserving calibration & warranty history
  8. Clinical safety gate blocking non-active/unverified assets and confirming work-order completion does **not** auto-restore assets
  9. Explicit Doctor/Admin clinical safety verification restoring assets to `Active` status
  10. Role-based access control & branch isolation (including Accountant read-only enforcement and Receptionist restriction on Medical Equipment)
  11. Zero patient PII exposure in service vendor summaries and branch-filtered maintenance dashboard metrics

### 3. Firestore Rules Emulator Tests
- **Status:** `NOT EXECUTED`
- **Reason:** Java JDK is not installed in this container environment (`which java` returned no Java binary), so the Firebase Firestore Emulator cannot be launched locally here.
- **Deployment Status:** `firestore.rules` and `firebase-blueprint.json` were updated **locally only** and were **NOT deployed** to any Firebase project or live database.

---

## Known Limitations & Follow-Up Notes
- **Firestore Emulator Verification**: Run the Firestore security rules emulator suite in an environment with Java 17+ installed before deploying `firestore.rules` to production.
- **Live Storage Upload**: Attachment keys enforce the existing private document-storage abstraction (`clinic-docs/...` keys only); live binary upload/download continues to rely on the clinic's existing private storage backend rather than public URLs.
- **Expense Ledger Posting**: Maintenance work order costs are tracked strictly in integer paise within Phase 60 reports and remain decoupled from automatic modification of finalized financial ledgers unless explicitly reconciled by accounting workflows.
