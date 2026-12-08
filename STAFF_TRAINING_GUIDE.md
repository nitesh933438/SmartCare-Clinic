# SmartCare Clinic — Staff Training & User Manuals

Beginner-friendly operational manuals for each clinic role.

---

## 1. Administrator Manual
- **Staff Management**: Invite new staff via email, review pending registrations, assign roles (`Admin`, `Doctor`, `Receptionist`, `Pharmacist`, `Accountant`), and manage account status (`active`, `pending`, `suspended`).
- **Permissions**: Audit and customize module permissions in **Staff & Permissions**.
- **Clinic Settings**: Maintain facility profile, doctor rosters, and operational preferences.
- **Reports**: Review BI analytics, revenue ledgers, tax reports, and inventory turnover.
- **Backup & Recovery**: Export encrypted backup bundles (JSON/CSV) and perform SHA-256 integrity verifications.
- **Audit Logs**: Monitor immutable compliance logs for security oversight.

---

## 2. Doctor Manual
- **Patient History**: Review registered patient profiles, past visits, vitals trends, and electronic health records.
- **Consultations**: Record chief complaints, preliminary diagnosis, examinations, and clinical notes.
- **Prescriptions**: Author validated electronic prescriptions (`Rx`) with drug formulations, dosages, timings, duration, and instructions. Mark prescriptions as `Approved` to release them to the pharmacy and patient portal.
- **Follow-ups**: Schedule follow-up intervals and review appointment queues.

---

## 3. Receptionist Manual
- **Patient Registration**: Register walk-in patients with demographic details, phone numbers, age, gender, and emergency contacts.
- **Repeat Visits**: Record repeat OPD visit vitals (BP, pulse, temp, weight, SpO₂).
- **Appointments & Queue**: Book appointment slots, manage token numbers, and update live queue status (`Scheduled` -> `In Consultation` -> `Completed`).
- **Billing Basics**: Generate OPD consultation invoices, collect cash/UPI/card payments, and issue printed tax receipts.

---

## 4. Pharmacist Manual
- **Medicine Catalogue**: Maintain drug inventory SKUs, generic names, categories, and rack locations.
- **Batch Management**: Track batch numbers, manufacturing dates, expiry dates, MRP, selling price, and purchase cost.
- **Purchases (GRN)**: Receive goods against purchase orders, inward new stock batches, and record supplier invoices.
- **Dispensing**: Dispense prescribed medications using FEFO (First-Expired, First-Out) batch stock deduction and generate retail bills.
- **Expiry Management**: Filter stock for expiring items (<90 days) and expired batches.

---

## 5. Accountant Manual
- **Payments & Receipts**: Record and verify multi-mode payment receipts.
- **Refunds & Credit Notes**: Review and process customer refund requests and credit notes.
- **Expenses**: Record clinic operating expenses, vendor bills, and submit for approval.
- **Supplier Dues**: Track accounts payable, supplier outstanding balances, and settlement payments.
- **Financial Reports**: Export income ledgers, payroll summaries, and reconciliation reports.
