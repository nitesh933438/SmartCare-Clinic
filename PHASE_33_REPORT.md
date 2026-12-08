# PHASE 33 — MULTI-BRANCH DATA ISOLATION & CROSS-BRANCH TRANSACTIONS

**Status Summary**: Hardening, branch isolation engine, atomic Firestore transaction updates, security rules/blueprint sync, multi-branch UI controls, consolidated branch reporting, and unit tests are **COMPLETED & VERIFIED** (`compile_applet`: **PASS**, `lint_applet` (`tsc --noEmit`): **PASS**, `npm run test:unit`: **PASS** — **14 test files, 105/105 tests passed**, including `tests/unit/branchIsolation.test.ts`: **10/10 passed**). Live Firestore Emulator execution (`npm run test:emulator`) remains **NOT EXECUTED** in this container environment due to missing `java` runtime (`which java` exited non-zero), and Firestore rules deployment was **NOT EXECUTED** per workspace constraints.

---

## 1. Branch-Aware Patient Visits & Cross-Branch Clinical Access
- **Single Global Patient Profile**: Patients remain unified across clinic branches (`patients` collection without `branchId` partitioning). `DataContext.addPatient` enforces duplicate detection via `detectDuplicatePatient` and prevents creating duplicate patient records across branches.
- **Visit & Consultation `branchId` Stamping**: `addConsultation` stamps `branchId` onto every new `PatientVisit` / `Consultation` record while legacy historical records without `branchId` resolve cleanly via `resolveRecordBranchId` (`branch-main`) without destructive mutation.
- **Staff Branch Isolation & Audited Cross-Branch Access**:
  - `filterPatientVisitsForStaff` (`src/lib/branchIsolation.ts`) restricts visible visits by staff `branchId`/`branchIds`, preserving full network access for `Admin`.
  - `canDoctorAccessPatientCrossBranch` authorizes only `Doctor` (and `Admin`) to unlock cross-branch patient history when clinically indicated; non-doctor staff (`Receptionist`, `Pharmacist`, `Accountant`) are blocked.
  - `PatientProfileModal.tsx` exposes `"Unlock Cross-Branch History (Audited)"`, invoking `requestCrossBranchClinicalAccess`, which writes a `CROSS_BRANCH_CLINICAL_ACCESS` audit entry.

## 2. Appointment Branch Isolation & Concurrent Slot Safety
- **Branch Validation Engine (`validateAppointmentBranch`)**: Validates active branch status (`branch.active`), active doctor status, `canDoctorServeBranch`, operating hours (`branch.openingHours` to `branch.closingHours`), doctor working days (`doctor.workingDays`), and conflicting approved leaves (`approvedLeaves`).
- **Atomic Booking & Cross-Branch Rescheduling**: `bookAppointment` and `rescheduleAppointment` include `branchId` (`newBranchId` for reschedules) and preserve historical appointment branch metadata while atomically updating doctor day schedules and slot locks.
- **UI Enforcement**: `AppointmentsPage.tsx` provides branch filtering, branch code badges, a booking branch selector filtering doctors via `canDoctorServeBranch`, and destination branch selection inside the reschedule modal.

## 3. Branch-Specific Pharmacy Inventory & Controlled Stock Transfers
- **Branch-Isolated Batch Tracking (`MedicineBatch.branchId`)**: `selectFefoBatchAllocationsForBranch` isolates FEFO deduction strictly to batches matching the target `branchId`, prohibiting cross-branch deduction and excluding expired, `recalled`, or `quarantined` lots.
- **Controlled Atomic Transfers (`transferBranchStock` / `validateAndPlanStockTransfer`)**:
  - Validates distinct active source and destination branches, positive integer quantities, batch-to-medicine ownership, batch-to-source-branch ownership, sufficient batch stock, and blocks expired, recalled, or quarantined batches.
  - Creates a deterministic/idempotent `BranchStockTransfer` record (`branchTransfers/{transferId}`), updates source and creates/increments destination `MedicineBatch`, and writes paired `BRANCH_TRANSFER_OUT` and `BRANCH_TRANSFER_IN` ledger entries in `stockMovements`.
- **UI Enforcement**: `PharmacyPage.tsx` shows active-branch usable stock vs. network stock; `InventoryPage.tsx` provides lot-level branch filtering, recalled/quarantined/expired indicators, the `"Branch Stock Transfer"` modal, and the inter-branch transfer history ledger.

## 4. Branch-Aware Billing, Expenses & Consistency Validation
- **Branch Linkage Across Revenue & Outflow Records**: `Invoice`, `PaymentRecord`, `BillingRefund`, and `Expense` store `branchId` (defaulting to `activeBranchId` / `branch-main`).
- **Encounter-to-Invoice Consistency (`validateBranchBillingConsistency`)**: `addInvoice` rejects mismatches between `invoice.branchId` and linked `consultation.branchId` or `dispensing.branchId` unless an explicit `allowCrossBranch` override is authorized by an `Admin`.
- **UI Integration**:
  - `NewBillingModal.tsx` provides a **Billing Branch** selector, branch-scoped medicine usable stock validation, optional consultation/dispensing link selectors, and an Admin-only cross-branch override checkbox on branch mismatch.
  - `BillingPage.tsx`, `ExpenseFormModal.tsx`, and `ExpensesPage.tsx` provide branch selectors, branch filters, and branch code badges.

## 5. Branch-Level & Consolidated Financial / Operational Reporting
- **Integer-Paise Network Aggregation (`src/lib/branchIsolation.ts`)**:
  - `computeBranchFinancialReport` and `computeBranchOperationalMetrics` compute per-branch and consolidated network totals in integer paise (`toPaise`).
  - Cancelled invoices, failed/reversed payments, reversed dispensings, and unapproved refunds/expenses are excluded.
  - Accrual **Invoiced Total** (`invoicedPaise`) and cash **Collected Total** (`collectedPaise`), **Approved Refunds** (`refundedPaise`), **Net Collected Revenue**, **Outstanding Receivables**, and **Approved Operating Expenses** remain strictly separated and are never summed together.
- **UI Integration**: Added `src/components/analytics/BranchNetworkReportSection.tsx` mounted under the `"Branch Network & Consolidated"` tab in `ReportsPage.tsx`, complete with branch scope selector, role-gated financial visibility, and audited CSV export.

## 6. RBAC & Privilege Escalation Prevention
- **Auth & Branch Scoping (`src/lib/branchIsolation.ts`, `src/context/DataContext.tsx`)**:
  - `canStaffAccessBranch` enforces branch scope on active branch switching (`setActiveBranchId` ignores unauthorized branches for non-Admin staff) and UI views (`Topbar.tsx` branch switcher).
  - Non-Admin users cannot approve cross-branch billing overrides or arbitrarily grant themselves branch access.

## 7. Firestore Security Rules & Blueprint Synchronization
- **`firestore.rules` (Not Deployed)**:
  - Added `isValidBranchId(val)` (`^[a-zA-Z0-9_-]+$`, `size <= 64`).
  - Extended validation helpers (`isValidUserProfile`, `isValidInvoice`, `isValidPayment`, `isValidBillingRefund`, `isValidExpense`, `isValidAppointment`, `isValidConsultationOrVisit`, `isValidMedicineBatch`, `isValidStaffMember`) to accept and validate `branchId`, `branchIds`, `departmentIds`, `recalled`, `quarantined`, and `recallReason`.
  - Restricted self-created `/users/{userId}` documents so pending sign-ups cannot assign arbitrary branches outside `branch-main`.
  - Added `isValidBranchStockTransfer` and append-only `/branchTransfers/{transferId}` rules (staff read, `Pharmacist`/`Admin` create with `initiatedByUid == request.auth.uid`, `update, delete: if false`).
- **`firebase-blueprint.json`**: Synced multi-branch fields across `UserProfile`, `PatientVisit`, `MedicineBatch`, `Invoice`, `Payment`, `BillingRefund`, `Appointment`, `Expense`, `StaffMember`, `StockMovement`, and `Dispensing`, and registered `BranchStockTransfer` under `/branchTransfers/{transferId}`.
- Note: `ALL_BACKUP_CATEGORIES.length === 37` was preserved so Phase 31 backup manifest invariants remain intact.

## 8. Safe Migration Preview & Legacy Compatibility
- **Read-Only Compatibility Preview (`generateBranchMigrationPreview`)**: Inspects visits, appointments, medicine batches, dispensings, stock movements, invoices, payments, refunds, and expenses to count records with vs. without explicit `branchId` without modifying any Firestore or local document.
- **UI Integration**: Displayed in `src/components/settings/BranchesTab.tsx` under **Branch Data Compatibility & Safe Migration Preview (Read-Only)** with zero automatic/batch production write operations.

## 9. Unit & Emulator Verification Matrix

| Check / Suite | Command / Method | Outcome | Notes |
| :--- | :--- | :--- | :--- |
| TypeScript Typecheck | `lint_applet` (`tsc --noEmit`) | **PASS** | Zero compiler errors across all source & UI files |
| Production Build | `compile_applet` (`vite build`) | **PASS** | Clean production Vite bundle |
| Unit Test Suite | `npm run test:unit` | **PASS** | **14 test files, 105/105 tests passed** |
| Phase 33 Unit Tests | `tests/unit/branchIsolation.test.ts` | **PASS** | **10/10 tests passed** (branch RBAC, cross-branch visit filter, appointment/leave checks, FEFO branch isolation, stock transfers, billing consistency, integer-paise reports, read-only migration preview) |
| Firestore Rules Emulator | `which java` / `npm run test:emulator` | **NOT EXECUTED** | `java` runtime is absent in container environment (`JAVA_MISSING`) |
| Live Rules Deployment | `deploy_firebase` | **NOT EXECUTED** | Withheld per workspace instructions; rules verified by static structure only |

## 10. Known Limitations & Spark-Tier Bounds
- App-level branch queries filter loaded bounded datasets in `DataContext.tsx`; server-side per-branch collection sharding or Cloud Functions for automatic background backfill are not used on the Spark free tier.
- Backup export schema categories remain fixed at the 37 categories validated by `tests/unit/backupRecovery.test.ts`; `branchTransfers` ledger records are stored separately in Firestore and viewable live in `InventoryPage.tsx`.
