# SmartCare Clinic — Controlled Pilot Launch Checklist

A structured pilot testing plan using fictional test data before live patient onboarding.

---

## 1. Pilot Scope & Ground Rules
- **Data Policy**: Use fictional test patients only (e.g., *Test Patient Alpha*, *Demo Patient Beta*). Never enter real patient names, real phone numbers, or genuine personal health information during pilot testing.
- **Environment**: Staging preview deployment or test Firestore database instance.

---

## 2. Step-by-Step Pilot Test Flow
1. **Staff Onboarding**: Invite test staff accounts for Doctor, Receptionist, Pharmacist, and Accountant. Verify role permission restrictions.
2. **Patient Registration**: Register 3 fictional patients via the Receptionist dashboard.
3. **Appointment Booking**: Book OPD token appointments and check patients into the queue.
4. **Consultation & Prescription**: Record vitals, diagnosis, and issue an approved electronic prescription.
5. **Pharmacy Dispensing**: Dispense prescribed drugs, verifying stock deduction and FEFO batch selection.
6. **Billing & Collection**: Generate unified OPD + pharmacy invoices, record partial and full payments (UPI, Cash, Card), and test credit note refunds.
7. **Patient Portal**: Log in as a linked patient account, view approved prescriptions and invoices, and submit test appointment requests.
8. **Reports & Analytics**: Export daily sales ledgers, tax reports, and audit logs.
9. **Backup & Recovery**: Export a backup JSON bundle and test validation.

---

## 3. Acceptance & Rejection Criteria
- **Acceptance**: All modules function without console errors, Firestore security rules correctly block unauthorized role actions, calculations match integer-paise precision, and patient records remain strictly isolated.
- **Rejection**: Any permission bypass, unhandled runtime exception, cross-patient data leakage, or negative inventory stock error requires immediate remediation and a repeated pilot cycle.
