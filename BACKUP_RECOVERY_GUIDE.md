# SmartCare Clinic — Data Backup & Recovery Verification Guide

This guide documents SmartCare Clinic's Admin-only backup export, SHA-256 tamper verification, external attachment boundaries, Spark free-tier constraints, and staged non-destructive recovery workflows.

---

## 1. Honest Security & Storage Architecture

- **Access Control**: Restricted strictly to active Clinic Administrators (`role == 'Admin'`) in both application UI guards (`assertBackupExportAuthorized`) and Firestore Security Rules (`/backupHistory`).
- **Encryption Status (Plaintext with SHA-256 Tamper Detection)**:
  - Exports are **UNENCRYPTED** structured `JSON` (`smartcare-backup-v2`) or `CSV` files.
  - Encryption at rest inside the downloaded file is **not implemented** (`encryptionImplemented: false` is declared in every manifest). Administrators must store downloaded backup files inside an encrypted vault, encrypted drive, or restricted offline archive.
  - Every export strips passwords, API keys, OAuth/JWT tokens, cookies, and private credentials via `sanitizeBackupValue()`.
- **SHA-256 Integrity Checksum**:
  - Every JSON bundle contains a deterministic `checksumSha256` computed over `{ backupId, schemaVersion, clinicId, categories, records }` using Web Crypto `SHA-256`.
  - Any single-character modification or truncation triggers immediate rejection during restore validation.
- **External Cloudflare R2 Files vs Firestore Metadata**:
  - Actual binary medical attachments (PDFs, diagnostic scans) reside in Cloudflare R2 (when `VITE_R2_PRESIGN_ENDPOINT` is configured) or temporary Demo Session memory—never inside Firestore documents.
  - Firestore backups export `patientDocuments` metadata (`id`, `patientId`, `category`, `storageObjectKey`, `sha256Checksum`, `status`) and `patientDocumentEvents`, while raw binary objects must be backed up independently at the Cloudflare R2 bucket level.
- **Firebase Spark Free Tier Constraint**:
  - Automated background scheduled backups (Cloud Functions / Cloud Scheduler) require the Blaze plan and are **not active**. Backups are triggered manually by an active Clinic Admin.

---

## 2. Complete Paginated Export (`smartcare-backup-v2`)

Live Firestore exports read via cursor-paginated queries (`orderBy(documentId())`, `startAfter`, `limit(200)`, bounded up to 20 pages / 4,000 docs per collection) rather than reading truncated UI hydration arrays.

Supported backup domains (37 categories):
1. **Clinical & Continuity**: `patients`, `visits` (both root `/visits` and `/patients/{id}/visits` subcollections), `appointments`, `queueRecords` (`appointmentSlots`, `queueCounters`, `doctorDaySchedules`), `consultations`, `prescriptions`, `followUps`, `followUpRecalls`.
2. **Pharmacy & Procurement**: `medicines`, `medicineBatches`, `stockMovements`, `dispensings`, `suppliers`, `purchases`, `purchaseReceipts`, `purchaseInvoices`, `supplierPayments`, `purchaseReturns`.
3. **Finance & Payroll**: `invoices`, `payments`, `refunds`, `expenses`, `expenseApprovals`, `salaryPayments`.
4. **Staff Operations**: `staff` (`/staff`, sanitized `/users`, `/staffInvitations`, `/rolePermissions`), `dutySchedules`, `staffAttendance`, `staffLeaves`.
5. **Consent, Documents & Audit**: `notifications`, `patientCommunicationPreferences`, `patientConsents`, `patientConsentHistory`, `communicationHistory`, `patientDocuments` (metadata only), `patientDocumentEvents`, `auditLogs` (`/auditLogs`, `/reportExports`, `/backupHistory`).
6. **Clinic Settings**: `settings` (`/clinicSettings/{general,clinicalConfig,preferences}` + exporting Admin's `/userPreferences/{adminUid}`).

---

## 3. Staged Non-Destructive Restore Workflow

1. Upload a SmartCare JSON backup bundle (`smartcare-backup-v2` or legacy `smartcare-backup-v1`).
2. Recompute and verify `SHA-256` checksum and `manifest.recordCounts`.
3. Validate required fields per entity and block any `patientDocuments` record containing embedded binary payloads.
4. Verify cross-domain referential links (`patientId`, `invoiceId`, `medicineId`, `followUpId`, `patientId` uniqueness).
5. Review category-by-category preview: `createCount`, `updateCount` (settings only when backup timestamp is strictly newer), and `skipCount`.
6. Confirm clinical, financial, and immutable audit protections (`auditLogs`, `patientDocumentEvents`, `patientConsentHistory`, `communicationHistory`, `expenseApprovals`, and existing clinical/financial records are never deleted or silently overwritten).
7. Require Admin checkbox + exact typed `RESTORE` confirmation.
8. Execute bounded Firestore `writeBatch` chunks (`<= 100` writes per batch) in dependency order (`patients` -> `staff` -> `inventory` -> `appointments` -> `consultations`/`visits` -> `invoices`/`payments`).
9. Record per-batch progress and surface any zero-trust Firestore Rule rejections cleanly without rolling back or deleting existing clinic records.
10. Append a `Restore Applied` audit entry in `backupHistory` and `auditLogs`.

---

## 4. Safe Recovery Verification Mode

Administrators can click **Run Safe Recovery Verification** in **Settings -> Backup & Recovery** at any time. This runs an in-memory test pipeline on a strictly fictional dataset verifying manifest completeness, secret redaction, clean restore preview counts, single-character tamper rejection, and missing-reference rejection—without writing to or modifying any production patient, inventory, or billing collection.
