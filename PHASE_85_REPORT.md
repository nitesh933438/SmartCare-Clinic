# PHASE 85 REPORT — Clinic Staff Credential, License & Professional Registration Management

## 1. Overview & Implementation Scope
Phase 85 implements a centralized **Staff Credential, License & Professional Registration Management** (`staffCredentials`) module inside SmartCare Clinic while preserving all Phases 1–84 modules, Firebase configuration, role-based access control, branch isolation, themes, and bilingual (English/Hindi) support.

---

## 2. Files Created & Modified

### Created
- `src/lib/staffCredentials.ts` — Domain logic, PII/secret validators, separation-of-duties verification guards, private attachment key checks, expiry status & renewal workflows, dashboard aggregation, staff profile summary helper, and deduplicated expiry notification builder.
- `src/pages/StaffCredentialsPage.tsx` — 4-tab governance interface (`Governance Dashboard`, `Credential Registry`, `Council Registrations & Licenses`, `Renewals & Expiry Tracking`) with safeguards disclosures, verification/rejection/suspension modals, audit history viewer, and renewal submission/review flows.
- `tests/unit/staffCredentials.test.ts` — Unit test suite covering 12 core credential, security, RBAC, branch isolation, renewal, and audit integrity scenarios.
- `PHASE_85_REPORT.md` — This implementation and verification report.

### Modified
- `src/types/clinic.ts` — Added `StaffCredentialType`, `StaffCredentialVerificationStatus`, `StaffCredentialVerificationMethod`, `StaffCredentialHistoryEntry`, `StaffCredentialRenewalStatus`, `StaffCredentialRenewalRecord`, `StaffCredentialRecord`, `StaffCredentialDashboardSummary`, plus `'staffCredentials'` in `ClinicModuleId`, 7 `'credential_*'` notification types in `NotificationType`, and `'staff_credentials'` in `NotificationCategory`.
- `firebase-blueprint.json` — Added `/staffCredentials/{credentialId}` and `/staffCredentialRenewals/{renewalId}` entities and collection paths.
- `firestore.rules` — Added Firestore security rules for `staffCredentials` and `staffCredentialRenewals` enforcing authentication, staff-only access, self-verification prevention (`staffUid != request.auth.uid` on verification transitions), role restrictions, and `allow delete: if false;`.
- `src/lib/firestore.ts` — Added `fetchStaffCredentialsFromFirestore`, `saveStaffCredentialInFirestore`, `fetchStaffCredentialRenewalsFromFirestore`, and `saveStaffCredentialRenewalInFirestore`.
- `src/lib/notifications.ts` — Registered 7 `credential_*` notification types, added `'staff_credentials'` to `ROLE_ALLOWED_CATEGORIES` (Admin, Doctor, Pharmacist), and implemented `createStaffCredentialNotification` with `dedupKey`.
- `src/lib/permissions.ts` — Added `staffCredentials` module definition and default role permissions.
- `src/data/mockData.ts` — Added fictional non-PII seed records (`INITIAL_STAFF_CREDENTIAL_RECORDS`, `INITIAL_STAFF_CREDENTIAL_RENEWALS`).
- `src/context/DataContext.tsx` — Added Phase 85 state, least-privilege `useMemo` selectors, CRUD/lifecycle/renewal/notification-dispatch handlers, and audit log integration.
- `src/locales/en.ts` & `src/locales/hi.ts` — Added `nav.staffCredentials` translations.
- `src/components/layout/Sidebar.tsx` — Added `staffCredentials` route entry with `BadgeCheck` icon.
- `src/App.tsx` — Lazy-loaded `StaffCredentialsPage` and wired `case 'staffCredentials'`.
- `src/pages/StaffPage.tsx` & `src/components/staff/StaffDetailModal.tsx` — Integrated staff credential governance summaries (verified, pending, upcoming renewals, expired, restricted/suspended) and masked confidential license numbers for unauthorized roles.

---

## 3. Firestore Schema & Security Rules Summary
- **Collections**:
  - `staffCredentials/{credentialId}`: Stores `credentialCode` (`CRD-YYYY-XXXX`), staff identity metadata, `credentialType`, `title`, `issuingAuthority`, `registrationOrCertificateNumber`, `stateOrJurisdiction`, issue/expiry dates, `verificationStatus`, verification/rejection/suspension details, private `supportingDocumentRef`, and append-only `history[]`.
  - `staffCredentialRenewals/{renewalId}`: Stores `renewalCode` (`RNW-YYYY-XXXX`), `credentialId`, `renewalApplicationRef`, `submissionDate`, `requestedExpiryDate`, `status`, and reviewer metadata.
- **Rules Highlights**:
  - Zero access for Patient Portal accounts or unauthenticated requests.
  - `allow delete: if false;` on both collections to preserve historical credential and audit trails.
  - Firestore rules were updated locally in `firestore.rules` only and **were NOT deployed** to live Firebase.

---

## 4. Core Workflows & Safeguards
- **Supported Credential Types**: `Educational Qualification`, `Professional Degree`, `Professional Registration`, `Practice License`, `Professional Certification`, `Specialized Training Credential`, `Other Professional Document`.
- **Verification Lifecycle**: `Draft` -> `Submitted` -> `Under Verification` -> `Verified` / `Rejected` -> `Expired` / `Suspended` / `Archived`.
- **Separation of Duties**: `assertCanVerifyStaffCredential` enforces `actor.uid !== credential.staffUid` so staff members cannot verify their own credentials or approve their own license renewals.
- **Core Field Edits Re-Trigger Verification**: Modifying `registrationOrCertificateNumber` or `issuingAuthority` on a `Verified` credential automatically transitions it back to `Submitted` while preserving all prior history entries.
- **No Auto-Verification or Auto-Extension**: Credentials never default to `Verified` on creation, and `reviewCredentialRenewal` throws an error if an approval lacks an explicit authoritative `newExpiryDate`.
- **Audit Integrity Guard**: `assertCannotDeleteVerifiedCredential` blocks deletion of any credential currently or historically marked `Verified`.

---

## 5. Role-Based Access & Least-Privilege Matrix
| Role | Credential Registry Access | Verification / Renewal Review | Confidential Numbers & Docs |
| :--- | :--- | :--- | :--- |
| **Admin** | Full governance across branches | Can verify/reject/review any other staff credential; can suspend/expire/archive | Full access |
| **Doctor** | Own credentials + branch-scoped Doctor credentials | Can verify Doctor credentials (excluding own) | Own + verified/peer Doctor records |
| **Pharmacist** | Own credentials + branch-scoped Pharmacist credentials | Can verify Pharmacist credentials (excluding own) | Own + verified/peer Pharmacist records |
| **Receptionist** | Denied by default (`emptySet()`) | Denied | Masked (`***REDACTED***`) / Attachment refs stripped; hidden in Staff Directory & Detail Modal |
| **Accountant** | Denied by default (`emptySet()`) | Denied | Masked (`***REDACTED***`) / Attachment refs stripped; hidden in Staff Directory & Detail Modal |
| **Patient** | Zero access (`[]` / throws access denied) | Denied | Zero access |

---

## 6. Branch Isolation & Staff Profile Integration
- Branch-scoped Doctors and Pharmacists only see peer credentials within authorized branches via `canStaffAccessBranch(currentUser, resolveRecordBranchId(c.branchId))`, while Admins retain multi-branch visibility and `selectedBranchId` filtering.
- `StaffPage.tsx` directory cards and `StaffDetailModal.tsx` display credential governance summaries (`summarizeStaffProfileCredentials`) for authorized roles while hiding `member.licenseNumber` and confidential credential attachments from Receptionists and Accountants.

---

## 7. Private Document Handling & Storage Runtime Status
- `validatePrivateCredentialAttachmentRef` rejects public `http://`, `https://`, `data:`, `javascript:`, `blob:`, path traversal (`..`), and keys outside `private/...` or `doc_cred_...`.
- Reuses `getDocumentStorageRuntimeStatus` from `src/lib/patientDocuments.ts`.
- **Current Runtime Status**: `VITE_R2_PRESIGN_ENDPOINT` is **not configured** in this environment (`live_unconfigured` / `demo_memory` metadata-only mode). Private storage object keys are validated and recorded cleanly without exposing public URLs; live presigned binary uploads/downloads require configuring `VITE_R2_PRESIGN_ENDPOINT` with a private Cloudflare R2 worker.

---

## 8. Notifications, Deduplication & Scheduling Disclosure
- Default configurable reminder intervals: `DEFAULT_CREDENTIAL_REMINDER_INTERVALS_DAYS = [90, 60, 30, 15, 0]`.
- `buildCredentialExpiryAlertNotifications` generates `credential_expiring_soon` and `credential_expired` alerts deduplicated via `shouldSuppressDuplicateNotification` and deterministic `dedupKey` tags.
- **Scheduling Disclosure**: Because SmartCare Clinic runs on free-tier SPA infrastructure without a live Cloud Functions cron scheduler, expiry alert scanning runs on-demand when triggered in the UI. Unattended background alerting requires an external scheduler or Cloud Function.

---

## 9. Verification Commands & Test Results
- **Phase 85 Unit Tests**: `npx vitest run tests/unit/staffCredentials.test.ts` -> **1 file passed, 12/12 tests passed** (51ms test duration).
- **Full Unit Suite**: `npm run test:unit` -> **63 test files passed, 551/551 tests passed** (29.91s duration).
- **TypeScript Lint**: `npm run lint` (`tsc --noEmit`) -> **Passed (exit code 0, zero TypeScript errors)**.
- **Applet Compile & Production Build**: `compile_applet` succeeded and `npm run build` completed in `2.15s` (PWA `generateSW` precached 104 entries, `StaffCredentialsPage` chunk generated cleanly).
- **Firebase Emulator Suite**: **NOT EXECUTED** (verification performed via Vitest unit suite, TypeScript compiler, and Vite production build; live Firestore rules were not deployed).

---

## 10. Non-Claims & Known Limitations
1. Recording a registration or license number in SmartCare Clinic does **not** perform external state medical/pharmacy council API lookup or assert statutory compliance on its own.
2. Live file binary encryption/storage via Cloudflare R2 is inactive until `VITE_R2_PRESIGN_ENDPOINT` is provisioned.
3. No production Firebase data was modified and `firestore.rules` were not deployed.
