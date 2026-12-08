# SmartCare Clinic — Daily Standard Operating Procedures (SOPs)

Standardized operating procedures for clinic opening, active hours, and closing routines.

---

## 1. Opening Procedures (Pre-Clinic Hours)
1. **Staff Login**: Authorized staff log in using secure credentials.
2. **Appointment Schedule Review**: Receptionist reviews the day's booked appointments and doctor rosters.
3. **Doctor Availability**: Confirm attending physicians are checked in and consultation rooms are prepared.
4. **Queue Readiness**: Initialize the daily OPD token queue.
5. **Medicine Stock Alerts**: Pharmacist checks the dashboard for low-stock or expiring medicine warnings and prepares restock requests.

---

## 2. During Clinic Hours (Operational Flow)
1. **Patient Registration / Check-In**: Register new patients or check in scheduled appointments, recording initial vitals (BP, pulse, temp, weight, SpO₂).
2. **Consultation**: Doctor examines the patient, records clinical notes, diagnosis, and issues an approved electronic prescription.
3. **Pharmacy Dispensing**: Pharmacist dispenses prescribed medicines, verifies batch expiry, deducts inventory atomically via FEFO, and generates invoice items.
4. **Billing & Payment**: Cashier collects payment via UPI, Cash, Card, or Bank Transfer, issues the tax invoice receipt, and updates accounts.

---

## 3. Closing Procedures (Post-Clinic Hours)
1. **Pending Appointments**: Review unfinished appointments and reschedule or close as needed.
2. **Outstanding Payments**: Check unpaid or partial invoice balances and follow up on receivables.
3. **Cash & Payment Reconciliation**: Reconcile physical cash drawer against recorded cash receipts and digital transaction summaries in the **Reconciliation** module.
4. **Stock Review**: Audit daily pharmacy dispense logs and verify low-stock items.
5. **Expense Entries**: Record any incidental daily clinic expenses incurred.
6. **Backup Verification**: Administrator exports and verifies the daily encrypted backup bundle.
