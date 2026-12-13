# SMARTCARE CLINIC — POST-DEPLOYMENT SMOKE TEST CHECKLIST

Perform the following smoke tests immediately after deploying to production:

- [ ] **1. Authentication & Role Routing:** Sign in with Doctor, Receptionist, Pharmacist, Accountant, and Admin credentials. Verify correct module landing and permission isolation.
- [ ] **2. Patient Registration:** Register a new test patient and verify permanent Patient ID generation.
- [ ] **3. Appointment Booking:** Schedule an OPD appointment and verify calendar and queue update.
- [ ] **4. Prescription Approval:** Draft a consultation prescription as a Doctor, sign & approve, and verify Pharmacist dispensing visibility.
- [ ] **5. Counter Billing:** Create a combined consultation + pharmacy invoice, record payment, and print the tax invoice.
- [ ] **6. Patient Portal Access:** Sign in to the Patient Portal with a linked patient account and verify approved prescription and invoice visibility.
- [ ] **7. PWA & Offline Status:** Verify PWA service worker registration and network status indicator behavior.
