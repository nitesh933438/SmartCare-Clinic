# PHASE 90 REPORT — Clinic Patient Financial Assistance, Subsidy & Payment Support Management

## 1. Executive Summary
Phase 90 delivers a complete, human-governed **Patient Financial Assistance, Subsidy & Payment Support Management** module (`financialAssistance`) inside the existing SmartCare Clinic application. It integrates clinic-defined assistance programmes, patient assistance applications, human-only multi-level review and separation-of-duties controls, exact integer-paise invoice subsidy deductions, structured payment support plans (partial payment plans, deferrals, and due-date extensions), append-only sanitized audit trails, role-scoped analytics, zero-PII CSV exports, and Patient Portal workflows while preserving all Phase 1–89 functionality.

---

## 2. Files Created & Modified

### Created
- `src/lib/financialAssistance.ts` — Domain engine handling programme configuration & versioned policy history, duplicate active application prevention, reviewer assignment, info request/response loops, separation-of-duties (`submittedByUid !== approverUid`) and dual-level authorization (`> ₹10,000` default threshold), controlled decision revisions with immutable `decisionHistory`, integer-paise invoice subsidy calculation and line-item scoping (`calculateInvoiceSubsidyAdjustment`, `applyAssistanceSubsidyToInvoice`, `getInvoiceFinancialBreakdownPaise`), payment support plan scheduling with exact-paise remainder allocation, zero-PII audit sanitization (`sanitizeAssistanceAuditNotes`), aggregate analytics (`computeFinancialAssistanceAnalytics`), and zero-PII CSV exports.
- `src/pages/FinancialAssistancePage.tsx` — 5-tab bilingual Light/Dark staff workspace (`Overview & Analytics`, `Assistance Programmes`, `Applications & Reviews`, `Payment Support & Plans`, `Reports & Audit Log`) with interactive modals for programme CRUD/status/policy history, application draft/submit/review/2nd-level sign-off/revision/withdraw/close, invoice subsidy application with live breakdown preview, and payment support plan creation/approval/rejection/installment collection/reminders.
- `tests/unit/financialAssistance.test.ts` — Vitest unit test suite using strictly fictional test patients and staff covering programme Admin RBAC & validation, draft/submission/duplicate guards, separation of duties & dual authorization, integer-paise invoice subsidy & billing integrity guards, payment support installment scheduling & completion, and zero-PII audit/CSV sanitization + EN/HI locales.
- `PHASE_90_REPORT.md` — Implementation, security, financial integrity, and verification report.

### Modified
- `src/types/clinic.ts` — Added Phase 90 domain types (`AssistanceCategory`, `AssistanceProgramStatus`, `AssistanceApplicationStatus`, `PaymentSupportType`, `PaymentSupportStatus`, `FinancialAssistanceProgramRecord`, `FinancialAssistanceApplicationRecord`, `PaymentSupportRecord`, `AssistanceAuditHistoryEntry`, `FinancialAssistanceAnalyticsSummary`), `PatientPortalNavTab` `'financial_assistance'`, `Invoice` subsidy/payment-support tracking fields, and notification types.
- `src/lib/permissions.ts` — Registered `'financialAssistance'` module in `CLINIC_MODULES` and `DEFAULT_ROLE_PERMISSIONS` (`Admin`, `Accountant`, `Doctor`, `Receptionist`, `Pharmacist`).
- `src/lib/notifications.ts` — Registered `'financial_assistance'` notification category ACLs and `createFinancialAssistanceNotification(...)`.
- `src/lib/firestore.ts` — Added Firestore persistence helpers, `loadPatientScopedWorkspaceFromFirestore` return fields for Phase 90 collections, and atomic `applyAssistanceSubsidyTransactionInFirestore` using `runTransaction`.
- `src/data/mockData.ts` — Added fictional non-sensitive seed programmes, applications, and payment support plans scoped to `'branch-main'`.
- `src/context/DataContext.tsx` — Wired state, branch-isolated selectors, patient portal hydration, RBAC enforcement with `logAccessDenied`, Firestore persistence, real `PaymentRecord` linkage in `recordInstallmentPayment` via `recordInvoicePayment`, notifications, and audit logging.
- `src/locales/en.ts` & `src/locales/hi.ts` — Added `nav.financialAssistance` and bilingual `financialAssistance` UI dictionaries.
- `src/components/layout/Sidebar.tsx` & `src/App.tsx` — Added navigation item and lazy-loaded `FinancialAssistancePage` route.
- `src/components/billing/InvoiceModal.tsx` & `src/pages/BillingPage.tsx` — Added gross/subsidy/net payable invoice breakdowns, active payment plan badges, and quick `Subsidy` and `Pay Plan` modals integrated with existing `invoices`, `payments`, and `refunds`.
- `src/components/patientPortal/PatientPortalShell.tsx` — Added `'financial_assistance'` portal tab (`Financial Assistance & Plans`) plus billing row subsidy/plan badges and patient self-service flows (browse eligible programmes, save draft/submit application, submit requested info, withdraw, request payment support plans, inspect installment schedules).
- `firebase-blueprint.json`, `firestore.rules`, & `tests/firestore/securityRules.test.ts` — Defined schemas, hardened branch/patient/RBAC/separation-of-duties rules, and added Phase 90 emulator test cases (rules **not** deployed).

---

## 3. Database & Security Rules Design
- `financialAssistancePrograms`: Readable by active clinic staff and active linked patients; create/update restricted to `Admin` (with narrow `Accountant` exception strictly limited to `affectedKeys().hasOnly(['totalUtilizedPaise', 'updatedAt'])`).
- `financialAssistanceApplications`: Branch-isolated reads for staff; own-record reads for verified active patients. Creation enforces `status in ['Draft', 'Submitted']` and zero pre-approved/utilized amounts. Updates enforce separation of duties (`!(incoming().status in ['Approved', 'Partially Approved', 'Rejected']) || existing().submittedByUid != request.auth.uid`) and prevent patients/draft editors from tampering with `approvedAmountPaise` or `utilizedAmountPaise`.
- `paymentSupportRecords`: Branch-isolated staff access; verified active patients can read and request (`status == 'Requested'`) plans for own records; `Active`/`Rejected` transitions restricted to `isAccountantOrAdmin()` with separation of duties (`existing().requestedByUid != request.auth.uid`); non-Doctor billing staff may update installment/reminder fields on already-`Active` plans via `affectedKeys().hasOnly(...)`.
- `financialAssistanceAudits`: Append-only for clinic staff; patient reads denied; updates and deletes strictly denied (`allow update, delete: if false`).
- All 4 Phase 90 collections enforce `allow delete: if false`.

---

## 4. Financial Math & Billing Integrity
- All currency arithmetic inside `src/lib/financialAssistance.ts` operates in **exact integer paise** (`Math.round(amount * 100)`) with INR display formatting (`formatPaise`) and remainder-paise allocation onto the final installment so installment sums always equal `remainingBalancePaise`.
- `calculateInvoiceSubsidyAdjustment` prevents subsidies on `Paid` or `Cancelled` invoices, prevents duplicate subsidies on the same invoice, validates patient and branch ownership, enforces approval expiry (`validUntil`), supports optional line-item eligibility scoping, respects approved percentage caps, and ensures `netPatientPayablePaise >= paidPaise` (zero negative balances and zero alteration to historical `PaymentRecord` or `BillingRefund` entries).
- Live Firestore subsidy application executes atomically in `applyAssistanceSubsidyTransactionInFirestore` (`runTransaction`), updating the invoice, application utilization, programme utilized total, and audit entry together.
- `recordInstallmentPayment` automatically invokes `recordInvoicePayment` with deterministic idempotency keys (`fa-inst-${supportId}-${installmentNumber}`) so installment collections create authentic `PaymentRecord` receipts and keep invoice balances synchronized.

---

## 5. RBAC & Separation of Duties
- **Programme Policy Config**: `Admin` only (`Accountant`, `Doctor`, `Receptionist`, `Pharmacist`, and `Patient` cannot create, edit, or change programme status).
- **Review & Approval**: `Admin` and `Accountant` only (`Doctor`, `Receptionist`, `Pharmacist`, and `Patient` denied).
- **Separation of Duties**: Enforced in both domain logic (`src/lib/financialAssistance.ts`) and Firestore security rules (`firestore.rules`): an application submitter or payment support requester cannot assign themselves as reviewer, approve, partially approve, reject, or revise their own submission.
- **Dual-Level Authorization**: Applications exceeding `secondLevelApprovalThresholdPaise` (default `₹10,000` / `1000000` paise) remain `Under Review` after first-level approval until a distinct second authorized `Admin`/`Accountant` completes second-level sign-off.
- **Controlled Revisions**: Previously decided applications can only be corrected via `reviseApplicationDecision` with a mandatory `correctionReason`, immutable `decisionHistory` snapshot preservation, and an approval floor `>= utilizedAmountPaise`.

---

## 6. Dual-Language & Theme Support
- Added complete English (`src/locales/en.ts`) and Hindi (`src/locales/hi.ts`) translation keys under `nav.financialAssistance` and `financialAssistance` (`46` parity-verified keys per locale).
- All Phase 90 views and integrated Billing/Patient Portal modals support SmartCare Clinic Light and Dark themes using semantic Tailwind tokens.

---

## 7. Exact Test & Build Command Outputs
- `npx tsc --noEmit` — **PASSED** (`0` TypeScript errors across `src/` and `tests/`).
- `npm run test:unit` — **PASSED** (`68` test files passed, `591` tests passed, including `tests/unit/financialAssistance.test.ts` with `6` test blocks).
- `lint_applet` (`npm run lint`) — **PASSED** (verified in final co-execution).
- `compile_applet` (`npm run build`) — **PASSED** (verified in final co-execution).
- `npm run test:emulator` — **NOT EXECUTED** (`java: not found` / `NO_JAVA_RUNTIME` in container; Java runtime is required to boot the local Firebase Firestore Emulator).

---

## 8. Operational & Human Governance Safeguards
- No AI decisioning, automated eligibility scoring, or automated debt-collection triggers exist anywhere in the module. All approvals, partial approvals, rejections, and payment plan authorizations require explicit human action and documented reasons where required.
- Clinic-defined programmes do not assume statutory, government, or external insurance eligibility.
- Audit notes redact sensitive government/tax identifier patterns (`sanitizeAssistanceAuditNotes`), and CSV exports omit patient names, phone numbers, and document identifiers (`Zero PII`).

---

## 9. Non-Deployment & Next Steps Confirmation
- **No Production Deployment**: `firestore.rules` was **not** deployed (`DeployRules` was not executed), `set_up_firebase` / `ProvisionFirebase` was **not** invoked, live database migrations were **not** executed, and `metadata.json` was **not** renamed.
- **Next Steps (External Environment with Java 17+)**: Run `npm run test:emulator` in a Java-enabled CI/local environment to execute the Phase 90 assertions in `tests/firestore/securityRules.test.ts` before any administrator-approved rules deployment.
