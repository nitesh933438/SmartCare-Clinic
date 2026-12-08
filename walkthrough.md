# Security Summary

During the Phase 15 security and functional review of SmartCare Clinic, several authorization, data-integrity, and operational-consistency gaps were identified across Firestore security rules, client-side data mutations, and UI components. All identified issues were remediated without removing existing functionality, rebuilding the application, or weakening access controls:

1. **Firestore Rules Hardening (`/firestore.rules`)**:
   - **Suspended / Rejected Staff Self-Update Lock**: Restricted staff self-profile updates on `users/{userId}` so `existing().status in ['active', 'pending']` is enforced; suspended or rejected staff accounts can no longer modify their own profile fields.
   - **Patient Link Request Abuse Prevention**: Restricted creation on `patientLinkRequests/{reqId}` so users with an existing staff profile or an already active/pending patient account cannot spam new link requests.
   - **Optional Field Safety on Patient Contact Updates**: Guarded optional `bloodGroup` and `registrationDate` checks when an active verified patient updates permitted contact fields (`phone`, `address`, `emergencyContact`) so documents lacking those optional fields do not fail rule evaluation.
   - **Prescription Approval Authority**: Enforced clinician (`Doctor` or `Admin`) authorization on both `create` and `update` for `/visits/{visitId}`, `/patients/{patientId}/visits/{visitId}`, and `/consultations/{consultationId}` so non-clinician staff can only create `'Draft'` notes and cannot mark prescriptions `'Approved'`.
   - **Invoice Tampering & Cancellation Protection**: Locked updates to already cancelled invoices, blocked reducing `paidAmount` on updates, and restricted `refundedAmount`, `status`, and `'Cancelled'` state transitions strictly to `Accountant` or `Admin`.
   - **Audit Log Attribution Enforcement**: Enforced `'actorUid' in incoming() && incoming().actorUid == request.auth.uid` on both `/auditLogs` and `/audit_logs` to prevent forged audit log attribution.
   - **Clinic Settings Deletion Protection**: Replaced `allow write` on `/clinicSettings/{settingId}` with `allow create, update: if isAdmin() && isValidId(settingId); allow delete: if false;` to keep clinic configuration non-deletable.

2. **Clinical, Pharmacy, Billing, and Backup Integrity (`/src/context/DataContext.tsx` & UI Modules)**:
   - **Prescription Approval Guard**: `addPatientVisit` and `addConsultation` force `prescriptionStatus: 'Draft'` whenever the signed-in operator is neither `Doctor` nor `Admin`.
   - **Pharmacy Stock & Expiry Enforcement**: `adjustMedicineStock` now rejects requests that would drive stock below zero (instead of clamping silently) and deducts quantities across active batches using Earliest-Expiry-First (FEFO) order. `NewBillingModal` and `addInvoice` validate medicine existence, block expired batches, and enforce `quantity <= available stock` before billing or deducting stock, with double-submit locking.
   - **Invoice Cancellation & KPI Accuracy**: Added `cancelInvoice` (Accountant/Admin only, blocked if unrefunded payments exist, restores billed pharmacy stock, and writes an audit event) and excluded cancelled invoices from `BillingPage` gross billing and balance-due totals.
   - **Procurement & Supplier Persistence**: `receiveGoods`, `addSupplierPayment`, and `addPurchaseReturn` persist updated purchase orders, medicine stock, batch records, and supplier payables directly to Firestore.
   - **Backup Restore Validation & Persistence**: `applyValidatedRestore` requires online connectivity, skips duplicate IDs safely without overwriting existing records or audit logs, and persists newly added restore records to Firestore in live mode.
   - **Dynamic Clinic Time & Rosters**: Replaced stale hardcoded 2026 dates and static doctor/operator names across `DataContext`, `PharmacyPage`, `PurchasesPage`, `AppointmentsPage`, `DashboardPage`, `NewVisitModal`, and `AddMedicineModal` with timezone-aware clinic dates (`getClinicToday()`), live `doctors` roster entries, and the authenticated `currentUser`.

---

## PoC Verification

The security invariants and business calculations were verified after applying all fixes using static invariant checks and an automated TypeScript verification suite executed via `bun`:

- **Firestore Security Rules Invariant Checks**: Confirmed global default-deny fallback (`match /{document=**} { allow read, write: if false; }`), authenticated-only `get` on `test/connection` (`list, write: if false`), clinician-only `'Approved'` prescription gating, non-negative/non-cancelled invoice transition constraints, and mandatory `actorUid == request.auth.uid` on audit log writes.
- **Financial & Billing Engine Tests (`financeMath.ts`)**: Verified integer-paise precision across consultation-only, pharmacy-only, and combined invoices, partial payment allocation, approved refund subtraction, cancelled invoice exclusion from gross and receivable totals, and supplier payable calculations.
- **Patient Portal Isolation & Booking Tests (`patientPortal.ts`)**: Verified ownership matching (`linkedPatientDocId` / `linkedPatientId`), draft prescription hiding (patients only see `'Approved'` prescriptions), permitted contact-field validation (rejecting medical/identity tampering and unsafe logo URLs), appointment slot double-booking prevention, and past/same-day self-cancellation restrictions.
- **Staff Privilege & Guard Tests (`staffGuards.ts`, `permissions.ts`)**: Verified anti-escalation rules, self-lockout prevention, last-admin protection, and primary-admin protection.
- **Backup Security Tests (`backupManager.ts`)**: Verified Admin-only export/restore enforcement, secret stripping, SHA-256 integrity verification with tamper rejection, and duplicate record skipping.
- **Build & Type Verification**: Verified zero TypeScript errors (`tsc --noEmit`), clean Vite production build (`npm run build`), zero runtime client secrets, and Service Worker `NetworkOnly` exclusion for Firebase Auth and Firestore endpoints.
