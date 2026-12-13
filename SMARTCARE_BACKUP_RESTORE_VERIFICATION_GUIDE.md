# SMARTCARE CLINIC — BACKUP & RESTORE VERIFICATION GUIDE

**Module**: Clinic Data Backup, SHA-256 Tamper Detection & Staged Recovery  
**Compliance**: HIPAA/GDPR aligned unencrypted backup disclosure with cryptographic checksum verification.

---

## 1. Backup Export Integrity
- Every clinic backup export generates a deterministic JSON or CSV payload accompanied by a SHA-256 checksum (`checksumSha256`).
- System audit logs (`auditLogs`) are marked immutable and excluded from overwrite during restores.

---

## 2. Staged Restore Procedure
1. Navigate to **Settings > Backup & Recovery**.
2. Upload the signed backup JSON file.
3. The system performs dry-run validation (`validateRestoreBackupJson`):
   - Verifies backup schema version and SHA-256 checksum integrity.
   - Detects duplicates and protects system collections (`users`, `rolePermissions`, `auditLogs`).
4. Type **`RESTORE`** in the confirmation box to execute staged batch restoration into Firestore with real-time progress feedback.

---

## 3. Recovery Verification Suite
- Administrators can run `runSafeRecoveryVerification()` at any time to simulate synthetic restore bundles and verify end-to-end dataset integrity without modifying production records.
