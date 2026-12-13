# SmartCare Clinic — Pilot Risk Register (`SMARTCARE_PILOT_RISK_REGISTER.md`)

**Purpose:** Comprehensive risk assessment, mitigation strategies, and recovery verification protocols for the SmartCare Clinic controlled pilot.

---

## 1. Risk Matrix & Mitigation Strategies

| Risk ID | Risk Description | Severity | Likelihood | Mitigation Strategy | Recovery / Verification Protocol |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **RSK-01** | Internet Outage during active OPD consultation | Medium | High | Local browser caching and PWA service worker resilience. | Switch to offline emergency paper logs; sync records upon reconnection. |
| **RSK-02** | Firebase Connection Failure / Firestore Quota Exceeded | High | Low | Graceful error boundary messages; fallback retry logic. | Verify Firebase console status; do not attempt unverified client writes. |
| **RSK-03** | Unauthorized cross-branch data access | High | Low | Enforced Firestore rules and server-side branch validation (`canStaffAccessBranch`). | Run security regression unit test suite (`tests/unit/stage5FinalRegression.test.ts`). |
| **RSK-04** | Expired medication dispensed in Pharmacy POS | High | Medium | FEFO (First-Expired, First-Out) batch sorting and hard expiry validation blocks. | System locks expired stock selection; requires pharmacist override with admin log. |
| **RSK-05** | Unauthorized modification of immutable audit logs | Critical | Low | Append-only security rules (`allow update, delete: if false;`). | Automated rule verification via unit tests. |
| **RSK-06** | Accidental staff session timeout / data loss | Low | Medium | Form state persistence and auto-save indicators. | Re-authenticate securely via Firebase Auth; resume from audit trail. |

---

## 2. Failure & Recovery Verification Log

- **Internet Outage Simulation:** Verified that PWA service worker caches core UI assets.
- **Unauthorized Access Attempt:** Verified that unauthenticated queries and cross-branch requests are rejected with permission errors.
- **Audit Immutability Test:** Verified via security rules that audit logs cannot be modified or deleted by staff roles.

*End of Pilot Risk Register.*
