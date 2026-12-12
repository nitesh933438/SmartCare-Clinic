# PHASE 91 REPORT — Clinic Patient Insurance, TPA & Cashless Claims Management

## 1. Executive Summary
Phase 91 delivers a complete **Patient Insurance, TPA & Cashless Claims Management** module (`insuranceClaims`) inside the existing SmartCare Clinic application, preserving all Phase 1–90 workflows, branch isolation, role permissions, theme, and EN/HI localization. It provides a clinic-maintained Insurer & TPA directory, masked restricted Patient Insurance Profiles with clinic document verification, end-to-end Pre-Authorization and Cashless/Reimbursement Claim workflows, Doctor clinical justification notes, private document storage integration, insurer query/appeal handling, strictly separated Insurer Bank Settlement Reconciliation, analytics without double counting, Zero-PII CSV exports, and Patient Portal self-service tracking.

---

## 2. Files Created & Modified

### Created
- `src/lib/insuranceClaims.ts` — Pure TypeScript Phase 91 domain engine: Admin-controlled directory creation and versioned updates (`configHistory`), policy reference masking (`maskPolicyNumber`), expiry/expiring-soon detection, clinic document verification guards, all 9 pre-authorization statuses with Doctor clinical note separation, insurer query & response tracking, cashless/reimbursement claim lifecycle with duplicate active-claim prevention, appeal/resubmission workflows, strictly separated Accountant/Admin settlement reconciliation (blocking duplicate UTR references and over-settlement), analytics deduplicated by claim ID, Zero-PII CSV builder, and sanitized Zero-PII audit text helpers.
- `src/pages/InsuranceClaimsPage.tsx` — Bilingual Light/Dark 6-tab management workspace (`Overview`, `Insurer & TPA Directory`, `Insurance Profiles`, `Pre-Authorizations`, `Claims & Settlements`, `Audit Trail`) with explicit Pharmacist access denial, Doctor clinical justification editor, private encrypted document upload/download, Accountant/Admin profile verification, insurer claim decision recording, bank remittance reconciliation modals, and Zero-PII CSV export.
- `tests/unit/insuranceClaims.test.ts` — Vitest test suite using strictly fictional patients, policies, and transactions covering all 7 test groups (directory versioning & Admin RBAC, policy masking & verification, Pharmacist zero-access & Accountant/Patient document scope, 9-status pre-auth lifecycle & queries, claim accounting separation & duplicate/over-settlement blocks, appeals, and analytics/Zero-PII CSV/notifications/EN-HI parity).
- `PHASE_91_REPORT.md` — Phase 91 architecture, RBAC, accounting separation, security rules, and verification report.

### Modified
- `src/types/clinic.ts` — Added `'insuranceClaims'` module ID, `'insurance_claims'` notification category + 16 notification types, `'insurance'` Patient Portal tab, 7 insurance document categories, `PatientDocumentRecord.uploadedByRole: StaffRole | 'Patient'`, and all Phase 91 records (`InsuranceProviderDirectoryRecord`, `PatientInsuranceProfileRecord`, `InsurancePreAuthRecord`, `InsuranceClaimRecord`, `InsuranceSettlementRecord`, `InsuranceAuditRecord`, `InsuranceAnalyticsSummary`).
- `src/lib/permissions.ts` — Registered `insuranceClaims` in `CLINIC_MODULES` and `DEFAULT_ROLE_PERMISSIONS` (`Admin`: full; `Accountant`: view/create/edit/approve/export/manage; `Doctor` & `Receptionist`: view/create/edit; `Pharmacist`: empty permission set).
- `src/lib/patientDocuments.ts` — Added `INSURANCE_DOCUMENT_CATEGORIES`, `INSURANCE_PATIENT_UPLOADABLE_CATEGORIES`, `ACCOUNTANT_ALLOWED_DOC_CATEGORIES`; allowed Receptionist/Accountant/Patient permitted insurance document operations while keeping Pharmacist blocked and keeping Accountant blocked from clinical/lab documents.
- `src/lib/notifications.ts` — Added 16 privacy-safe insurance notification types and `createInsuranceNotification(...)` omitting raw policy numbers, clinical diagnoses, and Pharmacist recipients.
- `src/lib/firestore.ts` — Added Phase 91 fetch/save APIs, patient-scoped hydration inside `loadPatientScopedWorkspaceFromFirestore`, and atomic `recordInsuranceSettlementTransactionInFirestore` (`runTransaction` with duplicate `settlementReference` check).
- `src/data/mockData.ts` — Added non-sensitive fictional Phase 91 seed data (`INITIAL_INSURANCE_PROVIDERS`, `INITIAL_PATIENT_INSURANCE_PROFILES`, `INITIAL_INSURANCE_PRE_AUTHS`, `INITIAL_INSURANCE_CLAIMS`, `INITIAL_INSURANCE_SETTLEMENTS`, `INITIAL_INSURANCE_AUDITS`) linked to fictional patients in `branch-main`.
- `firebase-blueprint.json`, `firestore.rules`, & `tests/firestore/securityRules.test.ts` — Added Phase 91 schemas, strict branch/patient/RBAC Firestore rules (including `patientDocuments` insurance scoping and separate claim decision vs settlement authorization), and security rules unit test cases (rules **not** deployed).
- `src/context/DataContext.tsx` — Wired Phase 91 state arrays, patient-scoped state, branch-isolated & non-Pharmacist selectors, Firestore refresh/hydration, `uploadInsurancePrivateDocument` (staff & patient permitted categories), notifications, and audit logging.
- `src/locales/en.ts` & `src/locales/hi.ts` — Added `nav.insuranceClaims` and complete `insuranceClaims` English & Hindi translation objects.
- `src/components/layout/Sidebar.tsx` & `src/App.tsx` — Added navigation link (`ShieldCheck`) and lazy-loaded `InsuranceClaimsPage` route.
- `src/components/patientPortal/PatientPortalShell.tsx` — Added `'insurance'` tab for policy registration, permitted private document upload/download (`Insurance Policy Document`, `Insurance Member Card`, `Insurer Query Document`), pre-auth & claim tracking, open insurer query response submission, settled remittance history, and explicit disclosures.
- `src/components/billing/InvoiceModal.tsx` & `src/pages/BillingPage.tsx` — Added read-only linked insurance claim badges and claim/settlement balance summary cards for authorized non-Pharmacist roles without altering finalized `Invoice` or `PaymentRecord` entries.
- `src/pages/FinancialOperationsPage.tsx` — Added a strictly separated **Insurer & TPA Settlement Reconciliation (Separated Ledger)** view inside the Reconciliation & Reports tabs for Accountant and Admin, separating insurer bank remittances and pending insurer receivables from counter Cash/UPI/Card totals.
- `src/components/patients/PatientProfileModal.tsx` — Added a role-restricted Insurance, TPA & Claims summary section (hidden from `Pharmacist`) displaying masked policy profiles, verification statuses, and recent pre-auth/claim tracking.

---

## 3. RBAC & Data Privacy Guarantees
- **Pharmacist Zero Access**: Enforced across `DEFAULT_ROLE_PERMISSIONS`, `DataContext` selectors/handlers, `Sidebar`, `InsuranceClaimsPage`, `BillingPage`, `InvoiceModal`, `PatientProfileModal`, `patientDocuments.ts`, `notifications.ts`, and `firestore.rules`.
- **Admin**: Configures Insurer/TPA directory entries & versioning, reviews/verifies profiles, manages pre-auth/claim decisions, reconciles settlements, exports Zero-PII CSVs, and reviews audit trails.
- **Accountant**: Verifies patient insurance profiles against uploaded private documents, records insurer pre-auth & claim decisions, and executes atomic bank settlement reconciliation; restricted to Active insurance document categories only (blocked from clinical/lab documents).
- **Doctor**: Updates clinical justification notes on pre-authorizations and accesses/uploads clinical & insurance supporting documents; cannot approve financial settlements.
- **Receptionist**: Registers insurance profiles, creates draft/submitted pre-auths & claims, coordinates insurer queries, and uploads administrative insurance documents; cannot verify profiles, record financial decisions, or reconcile bank settlements.
- **Patient**: Views own insurance profiles, pre-auths, and claims; uploads permitted self-service insurance documents (`Insurance Policy Document`, `Insurance Member Card`, `Insurer Query Document`); replies to open insurer queries.
- **Zero Public Storage URLs & Zero-PII Controls**: All insurance documents store private object keys + SHA-256 checksums inside `patientDocuments`; policy numbers are masked (`****XXXX`) in summaries/audits; notifications, audit logs, and CSV exports omit PII and clinical diagnoses.

---

## 4. Accounting Separation & Billing Integrity
- Finalized `Invoice` totals (`grandTotal`) and historical patient counter `PaymentRecord` entries are **never overwritten** by insurance submissions, approvals, or settlements.
- Recording an insurer approval (`Approved` or `Partially Approved`) calculates admissible coverage (`approvedAmountPaise`), deductions (`deductedAmountPaise`), and estimated patient balance (`patientPayablePaise`) while keeping `settledAmountPaise = 0` and `settlementReconciled = false`.
- Actual bank remittance receipt (`InsuranceSettlementRecord`) is strictly a separate reconciliation step restricted to `Accountant` or `Admin`, guarded against duplicate UTR/settlement references and over-settlement exceeding `approvedAmountPaise`, and executed atomically in Firestore via `runTransaction`.

---

## 5. Exact Test & Build Command Outputs
- `npx tsc --noEmit` — **PASSED** (`0` TypeScript errors across `src/` and `tests/`).
- `npm run test:unit` — **PASSED** (`69` test files passed, `598` tests passed, including `tests/unit/insuranceClaims.test.ts` with `7` test blocks).
- `compile_applet` (`npm run build`) — **PASSED** (`Build succeeded - the applet is compiled`).
- `lint_applet` (`npm run lint`) — **PASSED** (`$ tsc --noEmit`, `Linting completed successfully`).
- `java -version` — `/usr/bin/sh: 1: java: not found`.
- `npm run test:emulator` — **NOT EXECUTED** (`java: not found` in container; Java runtime is required to start the local Firestore Emulator to execute `tests/firestore/securityRules.test.ts`).

---

## 6. Non-Deployment & Governance Confirmation
- **No Production Deployment**: `firestore.rules` was **not** deployed (`DeployRules` was not executed), `set_up_firebase` / `ProvisionFirebase` was **not** called, no live database migration was run, and `metadata.json` was **not** renamed.
- **Explicit Disclosures**: UI and domain records explicitly disclose that Insurer/TPA directory entries are manually maintained by Clinic Administrators, no external insurer APIs or live policy checks exist, and insurer decisions belong solely to the insurer/TPA.
- **Next Steps (Java-Enabled Environment)**: Run `npm run test:emulator` in an environment with Java 17+ installed to execute the Phase 91 assertions in `tests/firestore/securityRules.test.ts` prior to any administrator-approved rules deployment.
