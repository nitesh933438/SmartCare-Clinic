# SmartCare Clinic — Pilot Test Checklist (`SMARTCARE_PILOT_TEST_CHECKLIST.md`)

**Purpose:** Operational validation scenarios for the supervised clinical pilot. All tests must be executed with fictional test data and signed off by designated role reviewers.

---

## 1. Role-Based Permission Matrix

| Role | Permitted Screens | Permitted Actions | Restricted Actions | Branch Restrictions | Approval Requirements |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Admin** | Dashboard, Staff, Billing, Audit Logs, Settings | Manage staff, configure clinic settings, view audit logs | Modifying immutable audit history, unauthorized role escalation | All branches (configurable) | Admin bootstrap key required |
| **Doctor** | OPD, Consultations, Prescriptions, Follow-ups, Knowledge Base | Create consultations, prescribe meds, approve patient portal docs | Accessing financial accounting, modifying sealed clinical logs | Assigned branch only | Doctor credential verification |
| **Receptionist** | Patients, Appointments, Queue, Reception Desk, Recall | Register patients, book appointments, record recall attempts | Prescribing meds, viewing confidential clinical notes | Assigned branch only | Supervisor approval for refunds |
| **Pharmacist** | Pharmacy POS, Stock Ledger, FEFO Batch Dispensing | Dispense medications, manage inventory batches, record sales | Creating consultation notes, viewing patient financial ledgers | Assigned branch only | FEFO batch expiry check |
| **Accountant** | Financial Accounts, Cash Register, Billing Reconciliation | Record cash receipts, generate daily financial reports | Modifying clinical records or prescriptions | Assigned branch only | Dual sign-off for adjustments |
| **Patient** | Patient Portal (Self Profile, Prescriptions, Follow-ups) | View approved prescriptions and scheduled follow-ups | Accessing other patient records or staff modules | Linked patient record only | OTP / Verified session code |

---

## 2. Supervised Fictional Test Scenarios

### Scenario 1: Patient Registration & Repeat Visit
- **Steps:** Register new fictional patient (`Aarav Mehta`, `SC-2026-1041`). Book repeat consultation appointment.
- **Expected Result:** Patient record created successfully with unique ID; appointment appears in queue.
- **Pass/Fail Criterion:** PASS if record persists and is correctly branch-scoped.

### Scenario 2: Consultation & Prescription Approval
- **Steps:** Doctor logs in, records consultation notes for `Aarav Mehta`, prescribes Telmisartan 40mg, and toggles "Patient Portal Approved".
- **Expected Result:** Prescription saved, flagged for portal visibility, and audit log updated.
- **Pass/Fail Criterion:** PASS if patient portal displays the prescription and unapproved drafts remain hidden.

### Scenario 3: Medicine-Only Sale (FEFO Dispensing)
- **Steps:** Pharmacist selects medicine, verifies nearest expiry batch (FEFO), processes cash sale, and prints receipt.
- **Expected Result:** Stock decremented correctly, transaction recorded in cash ledger.
- **Pass/Fail Criterion:** PASS if expired batches are blocked and inventory ledger matches sale quantity.

### Scenario 4: Private Document Upload & Download
- **Steps:** Doctor uploads lab report PDF (`cbc.pdf`) with `Clinical Staff Only` classification. Doctor downloads with SHA-256 integrity check. North branch doctor attempts download.
- **Expected Result:** Main branch doctor succeeds with audit log entry; North branch doctor is blocked.
- **Pass/Fail Criterion:** PASS if branch isolation and cryptographic hash checks succeed.

---

*End of Pilot Test Checklist.*
