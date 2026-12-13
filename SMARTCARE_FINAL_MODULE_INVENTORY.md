# SmartCare Clinic — Final Module Inventory (`SMARTCARE_FINAL_MODULE_INVENTORY.md`)

**Phase:** Phase A — Complete Technical Finalization  
**Last Verified Against Source:** December 13, 2026  
**Automated Route/Permission Parity Guard:** Verified by `tests/unit/phaseARegression.test.ts` (`67 / 67` sidebar `NavModule` routes registered in `CLINIC_MODULES`, all 5 `DEFAULT_ROLE_PERMISSIONS` maps, and `src/App.tsx`).

---

## 1. Entry, Authentication & Patient Portal Shells (`src/App.tsx`)

| Shell / Screen | Source Component | Trigger / Access Gate | Persistence / Security Integration |
| :--- | :--- | :--- | :--- |
| **Staff & Patient Sign-In Portal** | `src/components/auth/AuthScreen.tsx` | `!isAuthenticated` | Firebase Auth (Google + Email/Password), public role sanitization, `VITE_DISABLE_DEMO_SANDBOX` gating |
| **Pending / Suspended / Inactive Staff Gate** | `src/components/auth/AccessPendingScreen.tsx` | `isPending \|\| isSuspended \|\| isStaffDeactivated` | Blocks unapproved or deactivated staff from accessing any clinic data or module |
| **Patient Identity Verification & Link Gate** | `src/components/patientPortal/PatientAccessGateScreen.tsx` | `isPatientSession && !isPatientActiveLinked` | Blocks patient account from staff workspace; requires verified patient-link approval |
| **Patient Portal Shell** | `src/components/patientPortal/PatientPortalShell.tsx` | `isPatientSession && isPatientActiveLinked` | Self-appointments, approved prescriptions/visits, documents, loyalty/outreach (`patientPortal.ts`) |
| **Offline Safety Screen** | `src/components/layout/OfflineScreen.tsx` | Live mode offline before hydration | Prevents unsafe unhydrated writes; offers manual retry and sign-out |

---

## 2. All 67 Staff Modules (`Sidebar.tsx` `NavModule` -> `App.tsx` -> `permissions.ts`)

Every module below is verified present in `src/components/layout/Sidebar.tsx`, `src/App.tsx`, `src/lib/permissions.ts`, and `firestore.rules`:

| # | `NavModule` ID | Page Component (`src/pages/`) | Domain / Context Integration | Status |
| :---: | :--- | :--- | :--- | :---: |
| 1 | `dashboard` | `DashboardPage.tsx` | `DataContext` + role KPIs & branch switcher | **Operational** |
| 2 | `reports` | `ReportsPage.tsx` | `DataContext` + financial/clinical summaries | **Operational** |
| 3 | `patients` | `PatientsPage.tsx` (`initialTab="directory"`) | `DataContext` + `patients` / `patientDocuments` | **Operational** |
| 4 | `patientPortal` | `PatientsPage.tsx` (`initialTab="portalLinks"`) | `DataContext` + `patientAccounts` / `patientPortal.ts` | **Operational** *(Phase A Routed)* |
| 5 | `appointments` | `AppointmentsPage.tsx` | `DataContext` + transactional slots/queue (`patientPortal.ts`) | **Operational** |
| 6 | `consultations` | `ConsultationsPage.tsx` | `DataContext` + `doctorWorkspace.ts` + SOAP/vitals | **Operational** |
| 7 | `prescriptions` | `PrescriptionsPage.tsx` | `DataContext` + Doctor-approved portal release | **Operational** |
| 8 | `carePlans` | `CarePlansPage.tsx` | `DataContext` + `carePlans.ts` | **Operational** |
| 9 | `procedures` | `ProceduresPage.tsx` | `DataContext` + `procedures.ts` | **Operational** |
| 10 | `vaccinations` | `VaccinationsPage.tsx` | `DataContext` + atomic FEFO `vaccinations.ts` | **Operational** |
| 11 | `medicalCertificates` | `MedicalCertificatesPage.tsx` | `DataContext` + `medicalCertificates.ts` | **Operational** |
| 12 | `externalRecords` | `ExternalRecordsPage.tsx` | `DataContext` + `externalRecords.ts` | **Operational** |
| 13 | `allergiesAdr` | `AllergiesAdrPage.tsx` | `DataContext` + `allergiesAdr.ts` | **Operational** |
| 14 | `chronicDisease` | `ChronicDiseasePage.tsx` | `DataContext` + `chronicDisease.ts` | **Operational** |
| 15 | `tasks` | `TasksPage.tsx` | `DataContext` + `workflowSla.ts` | **Operational** |
| 16 | `crmEngagement` | `CrmEngagementPage.tsx` | `DataContext` + `crmEngagement.ts` | **Operational** |
| 17 | `patientEducation` | `PatientEducationPage.tsx` | `DataContext` + `patientEducation.ts` | **Operational** |
| 18 | `clinicalHandovers` | `ClinicalHandoversPage.tsx` | `DataContext` + `clinicalHandovers.ts` | **Operational** |
| 19 | `patientSafetyAlerts` | `PatientSafetyAlertsPage.tsx` | `DataContext` + `patientSafetyAlerts.ts` | **Operational** |
| 20 | `laboratory` | `LaboratoryPage.tsx` | `DataContext` + `laboratory.ts` (`labAuthorized`) | **Operational** |
| 21 | `radiology` | `RadiologyPage.tsx` | `DataContext` + `radiology.ts` | **Operational** |
| 22 | `telemedicine` | `TelemedicinePage.tsx` | `DataContext` + `telemedicine.ts` | **Operational** |
| 23 | `referrals` | `ReferralsPage.tsx` | `DataContext` + `referrals.ts` | **Operational** *(Phase A Built & Routed)* |
| 24 | `clinicalKnowledgeBase` | `ClinicalKnowledgeBasePage.tsx` | `DataContext` + `clinicalKnowledgeBase.ts` | **Operational** |
| 25 | `pharmacy` | `PharmacyPage.tsx` | `DataContext` + `pharmacyIntegrity.ts` (FEFO POS) | **Operational** |
| 26 | `medicineInventory` | `InventoryPage.tsx` | `DataContext` + `inventorySafety.ts` | **Operational** |
| 27 | `salesBilling` | `BillingPage.tsx` | `DataContext` + `financeMath.ts` | **Operational** |
| 28 | `purchases` | `PurchasesPage.tsx` | `DataContext` + `purchasesInventory.ts` | **Operational** |
| 29 | `suppliers` | `SuppliersPage.tsx` | `DataContext` + supplier ledgers | **Operational** |
| 30 | `expenses` | `ExpensesPage.tsx` | `DataContext` + clinic expense vouchers | **Operational** |
| 31 | `financialOperations` | `FinancialOperationsPage.tsx` | `DataContext` + `financialOperations.ts` | **Operational** |
| 32 | `financialAssistance` | `FinancialAssistancePage.tsx` | `DataContext` + `financialAssistance.ts` | **Operational** |
| 33 | `insuranceClaims` | `InsuranceClaimsPage.tsx` | `DataContext` + `insuranceClaims.ts` | **Operational** |
| 34 | `staffRoles` | `StaffPage.tsx` | `DataContext` + `identityManagement.ts` | **Operational** |
| 35 | `maintenance` | `MaintenancePage.tsx` | `DataContext` + `maintenanceWorkOrders.ts` | **Operational** |
| 36 | `procurement` | `ProcurementPage.tsx` | `DataContext` + `procurement.ts` | **Operational** |
| 37 | `staffTraining` | `StaffTrainingPage.tsx` | `DataContext` + `staffTraining.ts` | **Operational** |
| 38 | `staffCredentials` | `StaffCredentialsPage.tsx` | `DataContext` + `staffCredentials.ts` | **Operational** |
| 39 | `staffScheduling` | `StaffSchedulingPage.tsx` | `DataContext` + `staffScheduling.ts` | **Operational** |
| 40 | `staffPerformance` | `StaffPerformancePage.tsx` | `DataContext` + `staffPerformance.ts` | **Operational** |
| 41 | `staffWellness` | `StaffWellnessPage.tsx` | `DataContext` + `staffWellness.ts` (strict privacy scope) | **Operational** |
| 42 | `patientTransport` | `TransportCoordinationPage.tsx` | `DataContext` + `transportCoordination.ts` | **Operational** |
| 43 | `emergencySafety` | `EmergencySafetyPage.tsx` | `DataContext` + `emergencySafety.ts` | **Operational** |
| 44 | `emergencyCoordination` | `EmergencyCoordinationPage.tsx` | `EmergencyCoordinationContext` + `emergencyCoordination.ts` | **Operational** |
| 45 | `emergencyCarts` | `EmergencyCartsPage.tsx` | `DataContext` + `emergencyCarts.ts` | **Operational** |
| 46 | `medicalGas` | `MedicalGasPage.tsx` | `MedicalGasContext` + `medicalGas.ts` | **Operational** *(Phase A RBAC Fixed)* |
| 47 | `medicalElectricalSafety` | `ElectricalSafetyPage.tsx` | `MedicalElectricalSafetyContext` + `medicalElectricalSafety.ts` | **Operational** *(Phase A RBAC Fixed)* |
| 48 | `waterSafety` | `WaterSafetyPage.tsx` | `WaterSafetyContext` + `waterSafety.ts` | **Operational** *(Phase A RBAC Fixed)* |
| 49 | `infectionControl` | `InfectionControlPage.tsx` | `DataContext` + `infectionControl.ts` | **Operational** |
| 50 | `biomedicalWaste` | `BiomedicalWastePage.tsx` | `DataContext` + `biomedicalWaste.ts` | **Operational** |
| 51 | `patientSafetyIncidents` | `PatientSafetyIncidentsPage.tsx` | `DataContext` + `patientSafetyIncidents.ts` | **Operational** |
| 52 | `businessIntelligence` | `BusinessIntelligencePage.tsx` | `DataContext` + `businessIntelligence.ts` | **Operational** |
| 53 | `serviceQuality` | `ServiceQualityPage.tsx` | `DataContext` + `serviceQuality.ts` | **Operational** |
| 54 | `clinicalSafety` | `ClinicalSafetyPage.tsx` | `DataContext` + `clinicalSafety.ts` | **Operational** |
| 55 | `clinicalQa` | `ClinicalQaPage.tsx` | `DataContext` + `clinicalQa.ts` | **Operational** |
| 56 | `qualityManagement` | `QualityManagementPage.tsx` | `DataContext` + `qualityManagement.ts` | **Operational** |
| 57 | `legalDocuments` | `LegalDocumentsPage.tsx` | `DataContext` + `legalDocuments.ts` | **Operational** |
| 58 | `hrPayroll` | `HrPayrollPage.tsx` | `DataContext` + `hrPayroll.ts` | **Operational** |
| 59 | `itInfrastructure` | `ItInfrastructurePage.tsx` | `DataContext` + `itInfrastructure.ts` | **Operational** *(Phase A Routed)* |
| 60 | `auditLogs` | `AuditLogsPage.tsx` | `DataContext` + append-only `auditLogs` | **Operational** |
| 61 | `securityOperations` | `SecurityOperationsPage.tsx` | `DataContext` + `securityOperations.ts` | **Operational** |
| 62 | `dataPrivacy` | `DataPrivacyPage.tsx` | `DataContext` + `dataPrivacy.ts` | **Operational** |
| 63 | `businessContinuity` | `BusinessContinuityPage.tsx` | `DataContext` + `businessContinuity.ts` | **Operational** |
| 64 | `clinicalQualityIndicators` | `ClinicalQualityIndicatorsPage.tsx` | `DataContext` + `clinicalQualityIndicators.ts` | **Operational** |
| 65 | `clinicalGovernance` | `ClinicalGovernancePage.tsx` | `DataContext` + `clinicalGovernance.ts` | **Operational** |
| 66 | `pilotApproval` | `PilotApprovalPage.tsx` | Direct Firestore `pilotApprovals`, `pilotScenarios`, `pilotIssues`, `pilotControls` | **Operational** |
| 67 | `settings` | `SettingsPage.tsx` | `DataContext` + `BackupRecoveryTab` (`backupManager.ts`) + clinic/role/branch config | **Operational** |

---

*End of SmartCare Clinic Final Module Inventory.*
