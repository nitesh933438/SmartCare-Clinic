# SmartCare Clinic — Human Approval Register (`SMARTCARE_HUMAN_APPROVAL_REGISTER.md`)

**Stage:** Stage 7 — Human Approval, Staff Sign-Off & Supervised Pilot Review  
**Firebase Project ID:** `smartcare-clinic-eabc0`  
**Firestore Database:** `ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f`  
**Overall Pilot Approval:** `BLOCKED`  
**Policy:** No automated sign-offs, backdated entries, or invented reviewer names are permitted. Every mandatory role must inspect live workflows using fictional data and submit explicit sign-off inside the Pilot Approval Dashboard (`pilotApproval`) or this register.

---

## 1. Approval Summary Matrix

| Reviewer Role | Review Scope | Checklist Status | Explicit Approval | Reviewer Name | Review Date | Outstanding Issues |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Doctor** | Clinical workflows, consultation, diagnosis, prescription approval | `NOT REVIEWED` | `PENDING` | `[Pending Human Assignment]` | `NOT REVIEWED` | `ISS-006` |
| **Pharmacist** | Medicine catalogue, batch, expiry, dispensing, returns | `NOT REVIEWED` | `PENDING` | `[Pending Human Assignment]` | `NOT REVIEWED` | `ISS-006` |
| **Receptionist** | Patient registration, appointments, queue | `NOT REVIEWED` | `PENDING` | `[Pending Human Assignment]` | `NOT REVIEWED` | `ISS-006` |
| **Accountant** | Invoices, payments, refunds, financial reports | `NOT REVIEWED` | `PENDING` | `[Pending Human Assignment]` | `NOT REVIEWED` | `ISS-006` |
| **Admin** | User permissions, security, branch access, backup & recovery | `NOT REVIEWED` | `PENDING` | `nitesh933438@gmail.com` *(Assigned Primary Admin — review pending)* | `NOT REVIEWED` | `ISS-001`, `ISS-003`, `ISS-004`, `ISS-006` |

---

## 2. Detailed Role Review Records

### Record 1: Doctor Review (`approval-doctor`)
- **Reviewer role:** `Doctor`
- **Review date:** `NOT REVIEWED`
- **Status:** `NOT REVIEWED` (`Explicit Approval: PENDING`)
- **Checklist items reviewed:**
  - `[NOT REVIEWED]` OPD consultation workflow records history, vitals, and diagnosis cleanly.
  - `[NOT REVIEWED]` Draft vs Approved prescription boundary prevents premature Patient Portal visibility.
  - `[NOT REVIEWED]` Allergies & Adverse Drug Reaction (ADR) alerts surface prior to prescription approval.
  - `[NOT REVIEWED]` Automated/AI tools do not autonomously diagnose or prescribe.
- **Reviewer comments:** `[Pending human clinical reviewer inspection]`
- **Outstanding issues:** `ISS-006` (human clinical review pending; technical persistence `ISS-002` resolved in Stage 7.1).

### Record 2: Pharmacist Review (`approval-pharmacist`)
- **Reviewer role:** `Pharmacist`
- **Review date:** `NOT REVIEWED`
- **Status:** `NOT REVIEWED` (`Explicit Approval: PENDING`)
- **Checklist items reviewed:**
  - `[NOT REVIEWED]` Medicine catalogue and stock batch counts reconcile accurately after dispensing.
  - `[NOT REVIEWED]` Expired medicine batches are strictly blocked from POS dispensing.
  - `[NOT REVIEWED]` FEFO (First-Expired, First-Out) ordering and prescription-linked dispensing behave accurately.
  - `[NOT REVIEWED]` Medicine return & inventory adjustment workflow enforces audit logging.
- **Reviewer comments:** `[Pending human pharmacist reviewer inspection]`
- **Outstanding issues:** `ISS-006`.

### Record 3: Receptionist Review (`approval-receptionist`)
- **Reviewer role:** `Receptionist`
- **Review date:** `NOT REVIEWED`
- **Status:** `NOT REVIEWED` (`Explicit Approval: PENDING`)
- **Checklist items reviewed:**
  - `[NOT REVIEWED]` Patient registration assigns unique clinic ID and flags duplicate phone/name entries.
  - `[NOT REVIEWED]` Repeat visit lookup & appointment booking reflect accurately in OPD queue.
  - `[NOT REVIEWED]` Receptionist role cannot access restricted clinical prescribing or audit-log modification.
- **Reviewer comments:** `[Pending human front-desk reviewer inspection]`
- **Outstanding issues:** `ISS-006`.

### Record 4: Accountant Review (`approval-accountant`)
- **Reviewer role:** `Accountant`
- **Review date:** `NOT REVIEWED`
- **Status:** `NOT REVIEWED` (`Explicit Approval: PENDING`)
- **Checklist items reviewed:**
  - `[NOT REVIEWED]` Consultation-only, medicine-only, and combined invoices compute taxes/discounts accurately.
  - `[NOT REVIEWED]` Billing refunds require approval and update net cash reconciliation.
  - `[NOT REVIEWED]` Accountant role cannot modify Doctor clinical notes or prescriptions.
- **Reviewer comments:** `[Pending human finance reviewer inspection]`
- **Outstanding issues:** `ISS-006`.

### Record 5: Admin Security & Operations Review (`approval-admin`)
- **Reviewer role:** `Admin`
- **Review date:** `NOT REVIEWED`
- **Status:** `NOT REVIEWED` (`Explicit Approval: PENDING`)
- **Checklist items reviewed:**
  - `[NOT REVIEWED]` Hardened default-deny `firestore.rules` verified in Firebase Emulator (`npm run test:rules`) and deployed by Admin.
  - `[NOT REVIEWED]` Public staff registration defaults to `pending` and blocks Admin/Accountant role escalation.
  - `[NOT REVIEWED]` Branch isolation and Patient-to-Patient Firestore isolation verified on live database.
  - `[NOT REVIEWED]` Live clinic backup export and staged restore drill executed with verified counts.
- **Reviewer comments:** `[Pending Primary Clinic Admin live security & recovery review]`
- **Outstanding issues:** `ISS-001`, `ISS-003`, `ISS-004`, `ISS-006`.

---

*End of Human Approval Register (`SMARTCARE_HUMAN_APPROVAL_REGISTER.md`).*
