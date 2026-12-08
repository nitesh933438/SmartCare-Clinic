# SmartCare Clinic — Data Backup & Emergency Recovery Guide

This guide details administrator backup creation, SHA-256 integrity verification, safe restoration workflows, and audit logging.

---

## 1. Creating Encrypted Backups
- **Access**: Restricted to active Clinic Administrators (**Settings -> Backup & Recovery**).
- **Categories**: Select data domains to export (Patients, Visits, Appointments, Consultations, Prescriptions, Medicines, Batches, Invoices, Payments, Refunds, Suppliers, Purchases, Expenses, Staff, Audit Logs, Settings).
- **Format**: JSON bundle (complete hierarchical record export) or CSV report export.
- **Privacy Safeguards**: Passwords, tokens, API keys, and sensitive secrets are automatically stripped by `sanitizeBackupValue()`.

---

## 2. Backup Integrity Verification
- Every JSON backup bundle includes a computed `checksumSha256` hash representing the canonical export body.
- When importing or restoring a backup file, the system recomputes the SHA-256 hash and compares it against the bundle checksum. Any tampered or corrupted file is immediately rejected.

---

## 3. Safe Restoration Workflow
- **Non-Destructive Import**: Restoring a backup scans incoming records against existing Firestore collection IDs. Existing records are preserved, and only non-duplicate new records are added, protecting active operational data from accidental overwrite.
- **Test Environment**: Always test backup restore procedures in a staging or test Firestore database instance before applying to production.

---

## 4. Incident Response & Accidental Deletion
- In the event of data corruption or accidental deletion:
  1. Isolate the affected collection and notify the primary administrator.
  2. Locate the most recent verified daily backup JSON file.
  3. Run backup validation to confirm checksum integrity.
  4. Perform a controlled restore through the secure backup management interface.
  5. Review immutable audit logs (`auditLogs`) to trace the incident.
