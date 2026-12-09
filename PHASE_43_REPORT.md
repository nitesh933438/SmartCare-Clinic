# PHASE 43 REPORT — Medical Certificates & Clinical Document Issuance Management

**Project**: SmartCare Clinic OPD & Pharmacy Management System  
**Applet ID**: `a9a7b4b2-5efd-46a2-a16b-600b1c9ca0ce`  
**Database**: Firestore `ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f`  
**Phase**: Phase 43 — Medical Certificates, Sick Leave & Clinical Document Issuance Governance  
**Status**: Completed & Verified  

---

## 1. Executive Summary

Phase 43 implements end-to-end medical certificate and clinical document issuance management for the SmartCare Clinic platform. The system enforces strict medical governance: only actively licensed physicians (`Doctor` role) may author clinical findings, approve, issue, replace, or revoke certificates. Clinic Administrators manage template structures, while Front-Desk Receptionists have read-only access to finalized `Issued` or `Revoked` certificates in their branch. Unrelated roles (`Pharmacist`, `Accountant`) are strictly blocked from certificate clinical data.

All certificates are anchored to permanent patient records and recorded consultation encounters. Issued certificates are immutable; any clinical corrections generate a versioned replacement certificate preserving prior audit history. The system generates deterministic `%PDF-1.4` binary documents with private storage uploads and SHA-256 checksum validation before metadata commit, and features an anti-enumeration, rate-limited, zero-PII certificate verification mechanism for public/employer authenticity checks.

---

## 2. Certificate Catalogue & Template Governance

The template catalogue allows Clinic Administrators (`Admin` role) to configure structured clinical letter blueprints without hardcoding or fabricating medical decisions.

- **Configured Types**:
  1. `Medical Certificate`: General outpatient medical examination and care advice.
  2. `Sick Leave Certificate`: Medically recommended rest periods requiring explicit `leaveFromDate` and `leaveToDate`.
  3. `Fitness Certificate`: Structured blank assessment framework for evaluation of fitness for duty/activity; prohibits auto-declaring fitness.
  4. `Consultation Certificate`: Confirms clinical attendance for a consultation on a specific date.
  5. `Treatment Attendance Certificate`: Documents attendance for clinical follow-up or therapy.
  6. `Other Clinical Document`: General clinic-approved medical letter format.
- **Fabricated Claims Filter**: `validateCertificateTemplateInput` enforces `TEMPLATE_PROHIBITED_CLAIM_PATTERNS`, rejecting phrases such as `automatically fit`, `auto-declare fit`, `declared medically fit by default`, `presumed healthy`, or `guaranteed cured`.
- **Administrative Control**: Only `Admin` may create or update templates (`/certificateTemplates/{templateId}`). Doctors and staff have read-only access.

---

## 3. Doctor-Authorized Issuance & Lifecycle Management

Certificates adhere to a strict linear medical governance lifecycle:
`Draft` ➔ `Pending Doctor Approval` ➔ `Approved` ➔ `Issued` ➔ (`Revoked` / `Superseded`)

- **Authoring & Approval**: Exclusively the attending doctor (`Doctor` role with active status) can create drafts, edit draft statements, approve, and finalize issuance. Attempts by Receptionists, Pharmacists, Accountants, or unauthenticated users fail with explicit access denial.
- **Mandatory Linkages**:
  - Registered, active, non-archived patient (`patientId` and permanent `patientCode`).
  - Recorded clinical consultation encounter (`consultationId`) belonging to the selected patient (`consultation.patientId === patient.id`).
  - Issuing doctor UID, name, medical qualification, and medical council registration number.
  - Branch ID matching the clinical consultation branch.
  - Doctor-authored clinical statement between 15 and 1,500 characters.
  - Validated dates (`issueDate`, optional `validFrom`/`validUntil`, and mandatory `leaveFromDate`/`leaveToDate` for sick leave).

---

## 4. Immutability, Versioned Replacement & Revocation Architecture

- **Immutability of Issued Certificates**: Once moved to `Issued`, a certificate document cannot be edited or modified in place.
- **Versioned Replacements**: When clinical details or dates require correction:
  - A replacement certificate is created with incremented `versionNumber` (`versionNumber + 1`).
  - The replacement links back to `supersedesCertificateId` and `supersedesReference`.
  - The original certificate retains all its original clinical statements and history, and is updated only to record `supersededByCertificateId` and `supersededByReference`.
  - The original verification entry status transitions to `'Superseded'`.
  - A mandatory `replacementReason` (5–300 characters) is logged in the immutable audit trail.
- **Revocation Safety**:
  - Doctors may revoke an issued certificate with a mandatory `revocationReason` (≥ 5 characters).
  - The certificate status updates to `Revoked`.
  - Linked private storage records in `patientDocuments` are atomically marked `Archived` (`patientApproved: false`), hiding them from normal document downloads.
  - The verification entry updates to `Revoked` with `revoked: true`.

---

## 5. Real %PDF-1.4 Generation & Private Storage Protection

- **Deterministic Binary Generator**: `generateCertificatePdfBytes` generates compliant `%PDF-1.4` binary streams containing font dictionaries, cross-reference tables (`xref`), trailer metadata, letterhead details, patient code, clinical statements, and doctor sign-off.
- **Legal Disclosure**: Every certificate displays the honest sign-off label:  
  `Visual Doctor Sign-Off Only (Not a Cryptographic PKI Signature)`.
- **Storage-First Atomic Commit**:
  - When issuing a certificate, the PDF binary is uploaded to private storage via `getDocumentStorageAdapter().uploadObject(...)` **before** committing Firestore records.
  - If private storage is unconfigured in live mode, the process aborts immediately, preventing orphaned metadata without a backing file.
  - Once storage succeeds, Firestore records (`patientDocuments`, `patientDocumentEvents`, `medicalCertificates`, `certificateVerifications`) are committed atomically via a Firestore `writeBatch`.

---

## 6. Certificate Verification: Minimum Disclosure, Zero Enumeration & Rate Limiting

- **Anti-Enumeration Design**:
  - The `/certificateVerifications/{referenceId}` collection enforces `allow list: if false;` in `firestore.rules`.
  - Only direct lookups by exact reference ID are permitted (`allow get: if isSignedIn();`).
  - Public verification requires both the exact `certificateReference` (`CERT-YYYY-XXXX`) and the 6-character `verificationCode`.
  - Verification codes are stored as salted SHA-256 hashes (`verificationCodeHash`), preventing brute-force database extraction.
- **Zero-PII Disclosure**:
  - The verification response returns strictly non-PII validity metadata: `validityStatus` (`Valid`, `Expired`, `Revoked`, `Superseded`), `certificateReference`, `certificateType`, `clinicName`, `branchName`, `issueDate`, `validFrom`/`validUntil`, `revokedAt`, and `supersededByReference`.
  - Patient names, patient IDs, medical diagnoses, and clinical statements are completely excluded from verification responses.
- **Sliding-Window Rate Limiter**:
  - `checkVerificationThrottle` enforces a sliding window of maximum 10 verification attempts per 60 seconds per actor key, mitigating dictionary attacks.

---

## 7. Patient Portal Integration

- **Dedicated Navigation**: Added `certificates` tab (`My Medical Certificates`) to `NAV_ITEMS` in `PatientPortalShell.tsx`.
- **Patient Isolation & Privacy**:
  - Patients can only view certificates where `patientId === ownPatientDocId`.
  - Preliminary drafts and unapproved certificates (`Draft`, `Pending Doctor Approval`, `Approved`) are strictly filtered out; only `Issued` and `Revoked` certificates are visible.
  - Patients can view a print-ready A4 preview via `CertificatePrintModal`, or download their verified SHA-256 PDF document via `downloadCertificatePdf`.
  - Includes an embedded in-portal Certificate Verification checker widget.

---

## 8. Role-Based Access Control (RBAC) Matrix

| Operation | Admin | Doctor | Receptionist | Pharmacist | Accountant | Patient (Portal) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| View Templates | Yes | Yes | Yes | No | No | No |
| Create/Edit Templates | **Yes** | No | No | No | No | No |
| Prepare Draft Certificate | No | **Yes** | No | No | No | No |
| Edit Certificate Draft | No | **Yes** | No | No | No | No |
| Approve Certificate | No | **Yes** | No | No | No | No |
| Finalize & Issue PDF | No | **Yes** | No | No | No | No |
| Replace Issued Certificate | No | **Yes** | No | No | No | No |
| Revoke Issued Certificate | No | **Yes** | No | No | No | No |
| View Certificate Records | Yes (All) | Yes (Branch) | Issued/Revoked Only | No | No | Own Issued/Revoked |
| Print A4 Certificate | Yes | Yes | Yes | No | No | Yes (Own) |
| Download Verified PDF | Yes | Yes | No (Print Only) | No | No | Yes (Own Issued) |
| Verify Certificate Code | Yes | Yes | Yes | No | No | Yes (Non-PII) |

---

## 9. Firestore Security Rules & Blueprint Compliance

- **`firebase-blueprint.json`**:
  - Registered entities: `CertificateTemplateConfig`, `MedicalCertificateRecord`, `CertificateVerificationRecord`.
  - Registered paths: `/certificateTemplates/{templateId}`, `/medicalCertificates/{certificateId}`, `/certificateVerifications/{referenceId}`.
- **`firestore.rules`**:
  - `isValidCertificateTemplate`: Validates template schema, title, description, and status.
  - `isValidMedicalCertificate`: Validates references, dates, doctor UID, clinical statement length (15–1,500 chars), and mandatory history array.
  - `isValidCertificateVerification`: Validates reference, SHA-256 code hash, and validity status.
  - `/certificateTemplates/{templateId}`: `allow read: if isStaffUser();`, `allow create, update: if isAdmin() && ...;`, `allow delete: if false;`.
  - `/medicalCertificates/{certificateId}`: Read allowed for authorized clinical staff and owning active patients for `Issued`/`Revoked`. Create and update restricted strictly to `isDoctorRoleOnly()`. Deletions permanently denied.
  - `/certificateVerifications/{referenceId}`: `allow get: if isSignedIn();`, `allow list: if false;` (anti-enumeration), `allow create, update: if isDoctorRoleOnly() && ...;`, `allow delete: if false;`.

---

## 10. Test Execution & Evidence

### 10.1 Unit Test Suite (`vitest run tests/unit`)
Executed on Node.js / Linux environment:
- **Test Suites**: 23 passed (23 total)
- **Tests**: 184 passed (184 total)
- **Duration**: ~7.34 seconds
- **Phase 43 Suite (`tests/unit/medicalCertificates.test.ts`)**:
  1. `Validates certificate templates and rejects prohibited fitness claims` — PASSED
  2. `Enforces doctor-only authorization for creating and approving certificate drafts` — PASSED
  3. `Finalizes certificate issuance with SHA-256 PDF binary integrity and private storage reference` — PASSED
  4. `Supports immutability, versioned replacement, and audit trail preservation` — PASSED
  5. `Performs zero-PII certificate reference verification and rate limiting` — PASSED

### 10.2 TypeScript & Linter Verification (`npm run lint` & `compile_applet`)
- `tsc --noEmit`: 0 errors
- `compile_applet`: Build succeeded cleanly
- `npm run build`: Vite production bundle generated in 1.20s with full PWA service worker precache

### 10.3 Firestore Rules Emulator Suite (`npm run test:rules`)
- **Status**: `NOT EXECUTED (Java JDK 17+ or 21+ not installed on container)`
- **Output**: `Error: Firestore Emulator is not reachable at 127.0.0.1:8080. Start the emulator with "npm run test:emulator" (requires Java JDK 17+ or 21+).`
- All Firestore security rules have been written and reviewed against production specification.

---

## 11. Spark / Free-Tier Compliance & Safety Assertions

1. **Spark Free Tier**: Uses client SDK and native Firestore reads/writes exclusively. No paid Cloud Functions, Cloud Run microservices, or paid Cloud Tasks were introduced.
2. **No Rules Deployment**: `deploy_firebase` was NOT called, preserving user deployment control.
3. **Fail-Closed Storage**: In live production, if private Cloudflare R2 presigned storage is unconfigured, file uploads fail closed before committing any Firestore metadata, preventing database corruption.
4. **Zero-PII Leakage**: Public certificate verification endpoints never reveal patient identity, diagnosis, or clinical statements.
