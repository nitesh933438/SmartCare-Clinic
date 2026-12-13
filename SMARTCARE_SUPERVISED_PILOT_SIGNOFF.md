# SmartCare Clinic — Supervised Pilot Sign-Off & Control Protocol (`SMARTCARE_SUPERVISED_PILOT_SIGNOFF.md`)

**Stage:** Stage 7 — Human Approval, Staff Sign-Off & Supervised Pilot Review  
**Overall Pilot Classification:** `NOT APPROVED — PILOT BLOCKED`  
**Pilot Activation Status:** `INACTIVE (BLOCKED)`  
**Data Mandate:** **FICTIONAL TEST DATA ONLY — ZERO REAL PATIENT DATA PERMITTED**

---

## 1. Controlled Pilot Parameters

| Parameter | Configuration |
| :--- | :--- |
| **Environment** | Development / Supervised Pilot Prep (`smartcare-clinic-eabc0` — no public production rollout) |
| **Approved Pilot Roles** | `Doctor`, `Pharmacist`, `Receptionist`, `Accountant`, `Admin` *(bounded test roster only)* |
| **Branch Scope** | `Main Clinic Branch (Fictional Test Dataset Only)` |
| **Test Period** | `TBD — 7-Day Supervised Window (begins only after all 5 approvals and Critical blocker fixes)` |
| **Doctor Supervisor** | `Medical Director / Senior Physician [Pending Assignment]` |
| **Pharmacist Supervisor** | `Chief Pharmacist [Pending Assignment]` |
| **Receptionist Supervisor** | `Front Desk Supervisor [Pending Assignment]` |
| **Accountant Supervisor** | `Senior Accountant / Finance Lead [Pending Assignment]` |
| **Admin Security Supervisor** | `Primary Clinic Admin (nitesh933438@gmail.com)` |

---

## 2. Mandatory Clinical Safety Restrictions

1. **Doctor Approval Mandatory:** Qualified Doctor review and explicit sign-off (`prescriptionStatus === 'Approved'`) are required for all diagnoses, clinical care plans, and prescriptions.
2. **No Autonomous AI Clinical Action:** No AI or automated module may independently diagnose a patient or prescribe medicines.
3. **Read-Only Patient Portal:** Patient Portal accounts may only view approved, linked self-records and cannot view unapproved prescription drafts or modify clinical records.
4. **Fictional Data Only:** Real patient names, phone numbers, medical charts, or billing PII must NEVER be entered during the supervised pilot.
5. **No Live Bypass or Production Deploy:** Development demo terminal switchers must stay disabled in live builds; production Firebase rules/hosting must not be activated while Overall Pilot Approval is `BLOCKED`.

---

## 3. Supervised Fictional-Data Test Scenarios (Scenarios 01–11)

All 11 scenarios must be executed using fictional patients/inventory and signed off in the Pilot Approval Dashboard (`pilotApproval`):

| # | Scenario | Owner Role | Fictional Test Scope | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Patient registration and repeat visits** | Receptionist | Register fictional patient (`Aarav Mehta`), check duplicate guard, book repeat OPD visit | `NOT EXECUTED` |
| 2 | **Consultation-only** | Doctor | Record OPD vitals, complaint, assessment with no medicines; generate consultation invoice | `NOT EXECUTED` |
| 3 | **Medicine-only sale** | Pharmacist | Walk-in OTC fictional sale via Pharmacy POS with batch decrement & receipt | `NOT EXECUTED` |
| 4 | **Consultation plus medicines** | Doctor / Pharmacist | Combined Doctor consultation + Pharmacist Rx dispensing + combined invoice | `NOT EXECUTED` |
| 5 | **Prescription approval** | Doctor | Verify draft Rx is hidden from Patient Portal until Doctor explicitly clicks Approve | `NOT EXECUTED` |
| 6 | **Pharmacy stock and expiry** | Pharmacist | Verify expired batch is blocked while nearest valid FEFO batch dispenses cleanly | `NOT EXECUTED` |
| 7 | **Billing and refunds** | Accountant | Record invoice payment, submit refund request, approve refund, reconcile cash ledger | `NOT EXECUTED` |
| 8 | **Appointments and queue** | Receptionist | Book appointments, check-in queue token, transition Waiting → In Consultation → Completed | `NOT EXECUTED` |
| 9 | **Patient portal isolation** | Patient | Confirm Patient A cannot read Patient B records or staff/admin collections | `NOT EXECUTED` |
| 10 | **Private document upload/download** | Admin | Upload fictional lab PDF under branch scope; verify cross-branch & unauth reads are blocked | `NOT EXECUTED` |
| 11 | **Backup and recovery** | Admin | Export pilot backup bundle, verify checksum manifest, execute staged restore drill | `NOT EXECUTED` |

---

## 4. Issue Escalation & Immediate Stop-Pilot Procedure

### Escalation Path
- **Level 1 (Clinical Safety / Prescription Issue):** Assigned Pilot Doctor Supervisor — pause OPD testing immediately.
- **Level 2 (Pharmacy / Expired Stock / Billing Mismatch):** Assigned Chief Pharmacist / Senior Accountant — halt POS/billing transaction flow.
- **Level 3 (Auth, Firestore Rules, Privacy, or Cross-Branch Leak):** Primary Clinic Admin (`nitesh933438@gmail.com`) — immediately activate Stop-Pilot Kill Switch.

### Immediate Stop-Pilot Procedure
1. Open **Pilot Approval & Sign-Off** -> **Controlled Pilot & Stop Switch** and click **Activate Stop-Pilot Pause** (or deactivate non-Admin staff sessions in **Staff & Roles**).
2. Instruct all staff immediately to halt digital entry and revert to manual paper fallback forms.
3. Export current `auditLogs` and clinic backup JSON manifest before altering any records.
4. Record the defect in `SMARTCARE_PILOT_ISSUE_LOG.md` as a Critical/High issue; pilot stays `BLOCKED` until Admin verifies fix and re-signs.

---

## 5. Final Human Sign-Off Block

| Mandatory Gate | Required Role / Authority | Signature / Identity | Date | Decision |
| :--- | :--- | :--- | :--- | :--- |
| Clinical & Prescription Safety | Doctor | `_______________________` | `________` | `PENDING` |
| Pharmacy Stock & Expiry Safety | Pharmacist | `_______________________` | `________` | `PENDING` |
| Registration & Queue Operations | Receptionist | `_______________________` | `________` | `PENDING` |
| Billing, Refunds & Cash Ledger | Accountant | `_______________________` | `________` | `PENDING` |
| Security, Rules & Backup Recovery | Admin (`nitesh933438@gmail.com`) | `_______________________` | `________` | `PENDING` |
| **Overall Supervised Pilot Release** | **Unanimous 5-Role Gate** | **STATUS: BLOCKED** | **N/A** | **`NOT APPROVED — PILOT BLOCKED`** |

*End of Supervised Pilot Sign-Off Protocol.*
