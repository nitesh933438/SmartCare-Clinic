# Phase 65 — Clinic Legal Documents, Licenses, Permits & Regulatory Renewal Tracking Report

## 1. Summary
Implemented **Phase 65 (`legalDocuments`)** in the SmartCare Clinic OPD application, adding a centralized, branch-scoped Clinic Legal Documents, Licenses, Permits, Renewal Workflow, and Regulatory Requirement Checklist module integrated with existing private document storage (`src/lib/patientDocuments.ts`), branch isolation, assets/equipment (Phase 59), maintenance vendors (Phase 60), biomedical waste references (Phase 61), expenses, notifications, and audit logging.

No duplicate storage, authentication, notification, or audit systems were created. **Phase 66 was not started.**

---

## 2. Files Created & Modified

### Created
- `src/lib/legalDocuments.ts` — Pure domain engine implementing:
  - Private document key & upload validation reusing `patientDocuments.ts` (`validateLegalDocumentUploadFile`, `buildSafeLegalDocumentStorageKey`, `isPrivateLegalStorageKeyValid`, `computeLegalDocumentSha256`, `verifyLegalDocumentDownloadedBytes`, `getLegalStorageSecurityStatement`).
  - Explicit operational governance constants (`LEGAL_NON_COMPLIANCE_DISCLAIMER`, `LEGAL_NO_AUTO_GOV_SUBMISSION_NOTICE`, `LEGAL_STATE_DISTINCTION_NOTE`) and zero-PII enforcement (`hasPotentialPatientPii`).
  - RBAC, visibility scope, and branch isolation enforcement (`canRoleConfigureLegalCategories`, `canRoleManageRequirements`, `canRoleVerifyLegalDocuments`, `canRoleCreateOrUploadLegalDocuments`, `canRoleManageRenewalTasks`, `canRoleViewLegalExpenses`, `canRoleViewLegalAuditHistory`, `canStaffViewLegalDocument`, `canStaffUpdateRenewalTask`).
  - Configurable category management, document registration, re-upload versioning (which always resets `verified: false` to `Pending Verification`), Admin-only verification gate (`Verified` / `Rejected` / `Needs Correction`), lifecycle transitions, renewal task creation and progress tracking, version-preserving renewal issuance (`issueRenewedLegalDocumentVersion` creates a new version while leaving expired predecessor documents intact), regulatory requirement checklists, configurable expiry/overdue alert candidate scanning (`[90, 60, 30, 7]` defaults & custom intervals), and financially masked dashboard analytics.
- `src/pages/LegalDocumentsPage.tsx` — Bilingual (EN/HI) 5-tab workspace (`Overview & Alerts`, `Document Register`, `Renewals & Reminders`, `Requirement Checklists`, `Categories & Storage`) with modals for registering/uploading scans, Admin verification, file re-upload & checksum download verification, renewal workflow creation/updates, version-preserving renewal issuance, requirement checklist editing, category configuration, and full version/verification/access audit history drawer.
- `tests/unit/legalDocuments.test.ts` — 9 comprehensive Vitest unit tests using strictly fictional, non-PII fixtures covering storage security, SHA-256 tamper detection, `Uploaded != Verified != Active != Compliant`, Admin verification gates, reminder windows, version-preserving renewals, RBAC/branch/financial masking, notifications, permissions, `firestore.rules`, and `firebase-blueprint.json`.
- `PHASE_65_REPORT.md` — Phase 65 verification and handoff summary.

### Modified
- `src/types/clinic.ts` — Registered `legalDocuments` module ID, `legal_documents` notification category, 10 Phase 65 notification types, and all Phase 65 domain interfaces (`LegalDocumentCategoryConfig`, `LegalDocumentRecord`, `LegalRenewalTaskRecord`, `RegulatoryRequirementChecklistRecord`, `LegalDocumentDashboardMetrics`, and supporting types).
- `src/lib/permissions.ts` — Added `legalDocuments` to `CLINIC_MODULES` and `DEFAULT_ROLE_PERMISSIONS` across `Admin`, `Doctor`, `Receptionist`, `Pharmacist`, and `Accountant`.
- `src/lib/notifications.ts` — Added the 10 Phase 65 entries to `ALL_NOTIFICATION_TYPES`, registered `'legal_documents'` in `ROLE_ALLOWED_CATEGORIES` and `getAuthorizedRolesForNotification`, and implemented `buildLegalDocumentNotification`.
- `src/lib/firestore.ts` — Added list, save, and atomic transactional Firestore helpers (`createLegalDocumentAtomicInFirestore`, `verifyLegalDocumentAtomicInFirestore`, `issueRenewedLegalDocumentAtomicInFirestore`, `createLegalRenewalAtomicInFirestore`, plus list/save helpers for categories, documents, renewal tasks, and regulatory requirements).
- `src/data/mockData.ts` — Added zero-PII seed arrays (`INITIAL_LEGAL_DOCUMENT_CATEGORIES`, `INITIAL_LEGAL_DOCUMENTS` with genuine SHA-256 digests matching `buildDemoSamplePdfBytes`, `INITIAL_LEGAL_RENEWAL_TASKS`, and `INITIAL_REGULATORY_REQUIREMENTS`).
- `src/context/DataContext.tsx` — Wired Phase 65 state, demo private storage pre-seeding, role+branch filtered projections, live Firestore hydration & resets, action handlers integrated with `logAction`, `createNotification`, and `getDocumentStorageAdapter()`, and context provider exports.
- `src/locales/en.ts` & `src/locales/hi.ts` — Added `nav.legalDocuments` translation keys.
- `src/components/layout/Sidebar.tsx` — Added `Legal & Licenses` navigation item with `Scale` icon.
- `src/App.tsx` — Lazy-loaded `LegalDocumentsPage` and added `case 'legalDocuments':`.
- `firebase-blueprint.json` — Added schemas and collection mappings for `legalDocumentCategories`, `legalDocuments`, `legalRenewalTasks`, and `regulatoryRequirements` (local only).
- `firestore.rules` — Added field-level validators (`isValidLegalVisibilityScope`, `canReadLegalDocumentScope`, `isValidLegalCategoryConfig`, `isValidLegalDocumentRecord`, `isValidLegalRenewalTask`, `isValidRegulatoryRequirement`) and rules enforcing private storage paths, SHA-256 hex digests, `verified == false` on document creation, Admin-only verification transitions, expired-record immutability, and `allow delete: if false;` (local only).

---

## 3. Clinical Governance & Security Safeguards
- **Uploaded != Verified != Active != Compliant**: Uploaded scans enter `Pending Verification` (`verified: false`); re-uploading resets `verified` to `false` until an Admin explicitly verifies them; operational status never claims statutory compliance (`nonLegalComplianceNotice: true`, `LEGAL_NON_COMPLIANCE_DISCLAIMER`).
- **Private Storage & SHA-256 Integrity**: Public URLs (`http(s)://`, `data:`, `blob:`), path traversals (`..`), executables, and MIME/extension mismatches are rejected. Raw files stay outside Firestore under `clinics/{clinicId}/legal-documents/...` keys, with Web Crypto SHA-256 checksums recorded at upload and verified on download.
- **No Auto-Government Submission**: Renewal workflows track manual external portal filings (`externalSubmissionRef`, `submissionDate`, `noAutoGovSubmissionNotice: true`) and never auto-renew or submit to government systems.
- **Historical Preservation on Renewal**: `issueRenewedLegalDocumentVersion` creates a new document record (`versionNumber + 1`, `Pending Verification`, `verified: false`) while preserving the expired/previous record's original status, dates, reference number, and SHA-256 checksum intact.
- **Strict RBAC, Scope & Financial Masking**: Records are filtered by both branch access (`canStaffAccessBranch`) and `visibilityScope` (`All Staff`, `Admin & Clinical`, `Pharmacy & Admin`, `Finance & Insurance`, `Administrative & Front Desk`, `Admin Only`). Renewal expenses (`totalRenewalExpensePaise`) are exposed strictly to `Admin` and `Accountant`.

---

## 4. Verification Outputs

### Environment Check (`which java || echo NO_JAVA`)
```text
NO_JAVA
```

### TypeScript & Lint (`npx tsc --noEmit` & `npm run lint`)
```text
> react-example@0.0.0 lint
> tsc --noEmit
(exit code 0)
```

### Unit Tests (`npx vitest run tests/unit`)
```text
 ✓ tests/unit/legalDocuments.test.ts (9 tests) 39ms
...
 Test Files  44 passed (44)
      Tests  346 passed (346)
   Start at  19:39:53
   Duration  10.66s
```

### Production Build (`npm run build`)
```text
> react-example@0.0.0 build
> vite build
vite v8.4.2 building client environment for production...
transforming...
✓ 1829 modules transformed.
...
dist/assets/LegalDocumentsPage-DYJVe_ES.js           114.81 kB │ gzip:  17.07 kB
...
✓ built in 1.48s
PWA v2.0.0
mode      generateSW
precache  85 entries (6441.43 KiB)
files generated
  dist/sw.js
  dist/workbox-02894ca7.js
```

### Firebase Emulator Suite
- **Status**: `NOT EXECUTED` (Java runtime is unavailable in container: `which java` output `NO_JAVA`).
- **Firestore Deployment**: `firestore.rules` and `firebase-blueprint.json` were updated locally only and were **not** deployed to a live Firebase project.

---

## 5. Limitations & Operational Notes
1. **Firestore Rules Execution**: Firestore Security Rules could not be executed against the Firebase Emulator in this container because Java is not installed (`NO_JAVA`). Static rule structure and blueprint alignment were verified by unit test assertions.
2. **Object Storage Mode & Encryption Claim**: In Demo Mode or when `VITE_R2_PRESIGN_ENDPOINT` is unset, file attachments use the session-local `DemoMemoryDocumentStorageAdapter` with SHA-256 verification; live deployments require configuring `VITE_R2_PRESIGN_ENDPOINT` pointing to a private R2 presigning worker. Browser code computes SHA-256 integrity digests and does not claim browser-side key encryption at rest.
3. **Operational Tracking Scope**: Category applicability, requirement checklists, and document verification track internal clinic operations only and do not constitute legal advice, statutory certification, or automated government filing.
