import { describe, it, expect } from 'vitest';
import {
  QualityActorContext,
  QUALITY_NON_ACCREDITATION_DISCLAIMER,
  QUALITY_NO_AUTO_LIABILITY_NOTICE,
  assertZeroQualityPii,
  sanitizeQualityText,
  validateQualityEvidenceKeys,
  canRoleViewQualityModule,
  canRoleConfigureQualityIndicators,
  canRoleCreateOrAssignInvestigation,
  canRoleAuthorRca,
  canRoleVerifyCapa,
  canRoleViewManagementReviews,
  canRoleViewQualityFinancialSummary,
  sanitizeInvestigationForViewer,
  isTargetMet,
  isInvestigationOverdue,
  isCapaOverdue,
  createQualityIndicatorConfig,
  updateQualityIndicatorConfig,
  computeQualityIndicatorMetricValue,
  createQualityIndicatorResultSnapshot,
  listLinkableIncidentsForQualityInvestigation,
  createSafetyInvestigationCase,
  addRcaVersionToInvestigation,
  recordInvestigationRcaDecision,
  closeSafetyInvestigationCase,
  createQualityCapaPlan,
  updateQualityCapaProgress,
  verifyOrRejectQualityCapa,
  escalateOverdueQualityCapa,
  createQualityImprovementProject,
  addQipReviewAndVersion,
  summarizeComplaintsForQualityDashboard,
  createQualityManagementReview,
  updateOrFinalizeManagementReview,
  computeQualityDashboardMetrics,
} from '../../src/lib/qualityManagement';
import { DEFAULT_ROLE_PERMISSIONS, hasModulePermission } from '../../src/lib/permissions';
import {
  ALL_NOTIFICATION_TYPES,
  ROLE_ALLOWED_CATEGORIES,
  buildQualityManagementNotification,
} from '../../src/lib/notifications';
import {
  Appointment,
  CleaningTaskRecord,
  ClinicBranch,
  ClinicalQaReviewCase,
  ClinicalSafetyObservationRecord,
  Consultation,
  EmergencyIncidentRecord,
  InfectionControlIncidentRecord,
  MaintenanceRequestRecord,
  PatientComplaintRecord,
  PatientFeedbackRecord,
  StaffMember,
  WasteComplianceExceptionRecord,
  WorkOrderRecord,
} from '../../src/types/clinic';

// Strictly fictional test actors and non-PII fixtures
const adminMain: QualityActorContext = {
  uid: 'uid-admin-test',
  name: 'Clinic Admin Test',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
};

const adminSecond: QualityActorContext = {
  uid: 'uid-admin-2',
  name: 'Second Admin Reviewer',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
};

const doctorMain: QualityActorContext = {
  uid: 'uid-doc-main',
  name: 'Dr. Test Main',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const doctorWest: QualityActorContext = {
  uid: 'uid-doc-west',
  name: 'Dr. Test West',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-west',
  branchIds: ['branch-west'],
};

const pharmacistMain: QualityActorContext = {
  uid: 'uid-pharm-main',
  name: 'Test Pharmacist',
  role: 'Pharmacist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const receptionistMain: QualityActorContext = {
  uid: 'uid-rec-main',
  name: 'Test Receptionist',
  role: 'Receptionist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const accountantUser: QualityActorContext = {
  uid: 'uid-acc-main',
  name: 'Test Accountant',
  role: 'Accountant',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const testBranches: ClinicBranch[] = [
  {
    id: 'branch-main',
    name: 'Main OPD Branch',
    code: 'MAIN',
    address: 'Block A',
    phone: '000-000-0001',
    email: 'main@clinic.test',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00',
    closingHours: '18:00',
    active: true,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'branch-west',
    name: 'West Annex Branch',
    code: 'WEST',
    address: 'Block B',
    phone: '000-000-0002',
    email: 'west@clinic.test',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00',
    closingHours: '18:00',
    active: true,
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const staffPharmacist: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role'> = {
  id: 'st-pharm-1',
  uid: 'uid-pharm-main',
  name: 'Test Pharmacist',
  role: 'Pharmacist',
};

const staffDoctorMain: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role'> = {
  id: 'st-doc-1',
  uid: 'uid-doc-main',
  name: 'Dr. Test Main',
  role: 'Doctor',
};

const staffAccountant: Pick<StaffMember, 'id' | 'uid' | 'name' | 'role'> = {
  id: 'st-acc-1',
  uid: 'uid-acc-main',
  name: 'Test Accountant',
  role: 'Accountant',
};

describe('Phase 64 — Clinic Quality Management & Safety Investigation', () => {
  describe('1. Zero-PII & Private Storage Governance', () => {
    it('exports mandatory non-accreditation and non-liability disclaimers', () => {
      expect(QUALITY_NON_ACCREDITATION_DISCLAIMER.toLowerCase()).toContain('do not represent external accreditation');
      expect(QUALITY_NO_AUTO_LIABILITY_NOTICE.toLowerCase()).toContain('never determines clinical fault');
    });

    it('rejects email addresses, mobile numbers, MRN, or diagnosis labels in quality text', () => {
      expect(() =>
        assertZeroQualityPii('Contact invalid.person@test.example for detail', 'Summary')
      ).toThrow();
      expect(() =>
        assertZeroQualityPii('Call 9000000001 for status', 'Summary')
      ).toThrow();
      expect(() =>
        assertZeroQualityPii('Patient Name: Alpha Beta', 'Summary')
      ).toThrow();
      expect(() =>
        assertZeroQualityPii('Diagnosis: Viral Fever', 'RCA findings')
      ).toThrow();
      expect(assertZeroQualityPii('Standard SOP double-check completed in OPD counter', 'Summary')).toBe(
        'Standard SOP double-check completed in OPD counter'
      );
    });

    it('sanitizes text and enforces private/ or quality-docs/ storage key namespaces', () => {
      expect(sanitizeQualityText('Note line 1\nReach foo@test.example')).toBe(
        'Note line 1 Reach [redacted-email]'
      );
      expect(validateQualityEvidenceKeys(['private/quality/qinv-01/doc.pdf', 'quality-docs/audit.pdf'])).toEqual([
        'private/quality/qinv-01/doc.pdf',
        'quality-docs/audit.pdf',
      ]);
      expect(() => validateQualityEvidenceKeys(['https://public.example.com/file.pdf'])).toThrow();
      expect(() => validateQualityEvidenceKeys(['data:application/pdf;base64,AAAA'])).toThrow();
      expect(() => validateQualityEvidenceKeys(['uploads/unscoped/file.pdf'])).toThrow();
    });
  });

  describe('2. Quality Indicators & Measured vs Manual Separation', () => {
    it('allows only Admin to create/update indicator configs and checks branch scope', () => {
      expect(canRoleConfigureQualityIndicators('Admin')).toBe(true);
      expect(canRoleConfigureQualityIndicators('Doctor')).toBe(false);
      expect(canRoleConfigureQualityIndicators('Accountant')).toBe(false);

      expect(() =>
        createQualityIndicatorConfig({
          actor: doctorMain,
          branchId: 'branch-main',
          name: 'Consultation Documentation',
          description: 'Percentage of completed visits with documentation.',
          category: 'Documentation Quality',
          measurementMethod: 'Computed',
          computedMetricKey: 'consultation_completion_pct',
          unit: '%',
          targetValue: 95,
          targetDirection: 'at_least',
          reportingPeriodType: 'Monthly',
          existingIndicators: [],
        })
      ).toThrow();

      const indicator = createQualityIndicatorConfig({
        actor: adminMain,
        branchId: 'branch-main',
        name: 'Average Waiting Time',
        description: 'Clinic-configured operational target from check-in to consultation call.',
        category: 'Operational Flow',
        measurementMethod: 'Computed',
        computedMetricKey: 'appointment_wait_minutes',
        unit: 'min',
        targetValue: 20,
        targetDirection: 'at_most',
        reportingPeriodType: 'Monthly',
        existingIndicators: [],
      });

      expect(indicator.indicatorCode).toMatch(/^QIND-\d{4}-0001$/);
      expect(indicator.nonAccreditationDisclaimer).toBe(true);

      const updated = updateQualityIndicatorConfig({
        actor: adminMain,
        indicator,
        updates: { targetValue: 18, active: true },
      });
      expect(updated.targetValue).toBe(18);
    });

    it('computes real operational metrics and distinguishes Measured vs Manual immutable snapshots', () => {
      const sampleAppointments: Appointment[] = [
        {
          id: 'apt-1',
          tokenNumber: 1,
          patientId: 'pat-1',
          patientName: 'Test One',
          patientPhone: '000-000-0001',
          doctorId: 'doc-1',
          doctorName: 'Dr. Test',
          department: 'General Medicine',
          date: '2026-12-01',
          time: '10:00',
          type: 'Consultation',
          symptoms: 'Cough',
          fee: 500,
          status: 'Completed',
          branchId: 'branch-main',
          checkedInAt: '2026-12-01T10:00:00Z',
          calledAt: '2026-12-01T10:15:00Z',
        },
        {
          id: 'apt-2',
          tokenNumber: 2,
          patientId: 'pat-2',
          patientName: 'Test Two',
          patientPhone: '000-000-0002',
          doctorId: 'doc-1',
          doctorName: 'Dr. Test',
          department: 'General Medicine',
          date: '2026-12-01',
          time: '10:30',
          type: 'Consultation',
          symptoms: 'Fever',
          fee: 500,
          status: 'Completed',
          branchId: 'branch-main',
          checkedInAt: '2026-12-01T10:30:00Z',
          calledAt: '2026-12-01T10:55:00Z',
        },
      ];
      const sampleConsultations: Consultation[] = [
        {
          id: 'cons-1',
          patientId: 'pat-1',
          patientName: 'Test One',
          doctorId: 'doc-1',
          doctorName: 'Dr. Test',
          date: '2026-12-01',
          vitals: { bloodPressure: '120/80', pulse: 72, temperature: 98.4, weight: 65, spo2: 99 },
          chiefComplaints: 'Cough',
          diagnosis: 'Acute Bronchitis',
          clinicalNotes: 'Reviewed and counseled.',
          followUpDays: 5,
          prescriptions: [],
          branchId: 'branch-main',
        },
      ];
      const sampleQa: ClinicalQaReviewCase[] = [
        {
          id: 'qa-1',
          caseReference: 'QA-2026-0001',
          recordType: 'consultation',
          recordId: 'cons-1',
          recordReference: 'cons-1',
          issueKey: 'cons-1::doc',
          branchId: 'branch-main',
          patientId: 'pat-1',
          patientCode: 'PAT-0001',
          patientName: 'Test One',
          reviewCategory: 'Documentation Completeness',
          status: 'Resolved',
          findingsOnly: true,
          findings: [],
          clarifications: [],
          correctionReferences: [],
          history: [],
          createdByUid: 'uid-admin-test',
          createdByName: 'Admin',
          createdByRole: 'Admin',
          createdAt: '2026-12-02T09:00:00Z',
          updatedAt: '2026-12-02T10:00:00Z',
        },
      ];
      const sampleCleaning: CleaningTaskRecord[] = [
        {
          id: 'cln-1',
          taskCode: 'CLTSK-2026-0001',
          scheduleId: 'sch-1',
          branchId: 'branch-main',
          department: 'OPD',
          areaType: 'Consultation Room',
          areaOrEquipmentName: 'OPD Room 1',
          cleaningCategory: 'Routine Surface Cleaning',
          dueDate: '2026-12-01',
          status: 'Completed',
          assignedStaffUid: 'uid-rec-main',
          assignedStaffName: 'Test Staff',
          assignedStaffRole: 'Receptionist',
          verified: true,
          immutableVerifiedSnapshot: true,
          history: [],
          createdAt: '2026-12-01T08:00:00Z',
          updatedAt: '2026-12-01T09:00:00Z',
        },
        {
          id: 'cln-2',
          taskCode: 'CLTSK-2026-0002',
          scheduleId: 'sch-1',
          branchId: 'branch-main',
          department: 'OPD',
          areaType: 'Consultation Room',
          areaOrEquipmentName: 'OPD Room 2',
          cleaningCategory: 'Routine Surface Cleaning',
          dueDate: '2026-12-01',
          status: 'Due',
          assignedStaffUid: 'uid-rec-main',
          assignedStaffName: 'Test Staff',
          assignedStaffRole: 'Receptionist',
          verified: false,
          immutableVerifiedSnapshot: false,
          history: [],
          createdAt: '2026-12-01T08:00:00Z',
          updatedAt: '2026-12-01T09:00:00Z',
        },
      ];
      const sampleWorkOrders: WorkOrderRecord[] = [
        {
          id: 'wo-1',
          workOrderCode: 'WO-2026-0001',
          requestId: 'mr-1',
          requestCode: 'MR-2026-0001',
          branchId: 'branch-main',
          assignedTechnicianUid: 'uid-staff-1',
          assignedTechnicianName: 'Tech One',
          description: 'Calibrate Thermometer',
          partsUsed: [],
          partsCostPaise: 0,
          serviceCostPaise: 0,
          estimatedCostPaise: 0,
          actualCostPaise: 0,
          status: 'Completed',
          statusHistory: [],
          plannedStartDate: '2026-12-01',
          expectedCompletionDate: '2026-12-02',
          createdAt: '2026-12-01T08:00:00Z',
          updatedAt: '2026-12-02T08:00:00Z',
        },
      ];
      const sampleMaintReqs: MaintenanceRequestRecord[] = [];
      const sampleComplaints: PatientComplaintRecord[] = [
        {
          id: 'cmp-1',
          complaintNumber: 'CMP-001',
          branchId: 'branch-main',
          patientId: 'pat-1',
          patientUid: 'pat-uid-1',
          categoryId: 'cat-wait',
          categoryName: 'Wait Time',
          priority: 'Medium',
          description: 'Queue delay',
          submissionDate: '2026-12-01',
          status: 'Resolved',
          reopenCount: 0,
          internalNotes: [],
          patientResponses: [],
          statusHistory: [],
          createdAt: '2026-12-01T10:00:00Z',
          updatedAt: '2026-12-01T14:00:00Z',
          resolvedAt: '2026-12-01T14:00:00Z',
        },
      ];

      const waitMetric = computeQualityIndicatorMetricValue({
        metricKey: 'appointment_wait_minutes',
        branchId: 'branch-main',
        appointments: sampleAppointments,
        consultations: sampleConsultations,
        clinicalQaCases: sampleQa,
        cleaningTasks: sampleCleaning,
        workOrders: sampleWorkOrders,
        maintenanceRequests: sampleMaintReqs,
        patientComplaints: sampleComplaints,
      });
      expect(waitMetric.measuredValue).toBe(20); // avg(15, 25)
      expect(waitMetric.sampleSize).toBe(2);

      const consultPct = computeQualityIndicatorMetricValue({
        metricKey: 'consultation_completion_pct',
        branchId: 'branch-main',
        appointments: sampleAppointments,
        consultations: sampleConsultations,
        clinicalQaCases: sampleQa,
        cleaningTasks: sampleCleaning,
        workOrders: sampleWorkOrders,
        maintenanceRequests: sampleMaintReqs,
        patientComplaints: sampleComplaints,
      });
      expect(consultPct.measuredValue).toBe(50);

      const cleanPct = computeQualityIndicatorMetricValue({
        metricKey: 'cleaning_completion_pct',
        branchId: 'branch-main',
        appointments: sampleAppointments,
        consultations: sampleConsultations,
        clinicalQaCases: sampleQa,
        cleaningTasks: sampleCleaning,
        workOrders: sampleWorkOrders,
        maintenanceRequests: sampleMaintReqs,
        patientComplaints: sampleComplaints,
      });
      expect(cleanPct.measuredValue).toBe(50);

      const complaintHrs = computeQualityIndicatorMetricValue({
        metricKey: 'complaint_resolution_hours',
        branchId: 'branch-main',
        appointments: sampleAppointments,
        consultations: sampleConsultations,
        clinicalQaCases: sampleQa,
        cleaningTasks: sampleCleaning,
        workOrders: sampleWorkOrders,
        maintenanceRequests: sampleMaintReqs,
        patientComplaints: sampleComplaints,
      });
      expect(complaintHrs.measuredValue).toBe(4);

      const computedConfig = createQualityIndicatorConfig({
        actor: adminMain,
        branchId: 'branch-main',
        name: 'Wait Time Indicator',
        description: 'Measured average wait time.',
        category: 'Operational Flow',
        measurementMethod: 'Computed',
        computedMetricKey: 'appointment_wait_minutes',
        unit: 'min',
        targetValue: 18,
        targetDirection: 'at_most',
        reportingPeriodType: 'Monthly',
        existingIndicators: [],
      });

      const snapNov = createQualityIndicatorResultSnapshot({
        actor: adminMain,
        indicator: computedConfig,
        branchId: 'branch-main',
        reportingPeriod: '2026-11',
        measuredValue: 15,
        valueSource: 'Measured',
        sampleSize: 10,
      });
      const snapDec = createQualityIndicatorResultSnapshot({
        actor: adminMain,
        indicator: computedConfig,
        branchId: 'branch-main',
        reportingPeriod: '2026-12',
        measuredValue: 20,
        valueSource: 'Measured',
        sampleSize: 2,
      });

      expect(snapNov.targetMet).toBe(true);
      expect(snapDec.targetMet).toBe(false);
      expect(snapNov.immutableSnapshot).toBe(true);
      expect(snapNov.reportingPeriod).toBe('2026-11');
      expect(snapDec.reportingPeriod).toBe('2026-12');

      const manualConfig = createQualityIndicatorConfig({
        actor: adminMain,
        branchId: 'branch-main',
        name: 'Reception Checklist Audit',
        description: 'Manual monthly spot check score.',
        category: 'Documentation Quality',
        measurementMethod: 'Manual',
        unit: '%',
        targetValue: 90,
        targetDirection: 'at_least',
        reportingPeriodType: 'Monthly',
        existingIndicators: [computedConfig],
      });

      expect(() =>
        createQualityIndicatorResultSnapshot({
          actor: receptionistMain,
          indicator: manualConfig,
          branchId: 'branch-main',
          reportingPeriod: '2026-12',
          measuredValue: 92,
          valueSource: 'Measured',
        })
      ).toThrow();

      const manualSnap = createQualityIndicatorResultSnapshot({
        actor: receptionistMain,
        indicator: manualConfig,
        branchId: 'branch-main',
        reportingPeriod: '2026-12',
        measuredValue: 92,
        valueSource: 'Manual',
        notes: 'Checked 25 intake forms manually.',
      });
      expect(manualSnap.valueSource).toBe('Manual');
      expect(manualSnap.targetMet).toBe(true);
      expect(isTargetMet(89, 90, 'at_least')).toBe(false);
    });
  });

  describe('3. Non-Duplicate Incident Linking, Human RCA Versioning & Restricted Notes', () => {
    const obsList: ClinicalSafetyObservationRecord[] = [
      {
        id: 'cso-1',
        safetyReference: 'SAF-2026-0001',
        branchId: 'branch-main',
        patientId: 'pat-secret',
        patientName: 'Confidential Name Should Never Leak',
        patientCode: 'PAT-9999',
        category: 'Medication Safety Concern',
        description: 'Near-miss lookalike blister check caught prior to handover.',
        sourceOfInformation: 'Prescription / Pharmacy Check',
        status: 'Under Clinical Review',
        concernOnly: false,
        doctorConfirmed: true,
        reportedByUid: 'uid-pharm-main',
        reportedByName: 'Test Pharmacist',
        reportedByRole: 'Pharmacist',
        reportedAt: '2026-12-01T11:00:00Z',
        assessmentHistory: [],
        escalationHistory: [],
        escalated: false,
        reopenCount: 0,
        patientInstructionsApproved: false,
        releasedToPatient: false,
        statusHistory: [],
        createdAt: '2026-12-01T11:00:00Z',
        updatedAt: '2026-12-01T12:00:00Z',
        doctorAssessment: {
          id: 'dra-1',
          riskCategory: 'High',
          clinicalAssessment: 'Dispensing rack separation review needed.',
          assessmentReason: 'Lookalike outer packaging risk.',
          requiredReviewAction: 'Relabel racks.',
          reviewDate: '2026-12-01',
          assessedByDoctorUid: 'uid-doc-main',
          assessedByDoctorName: 'Dr. Test Main',
          assessedAt: '2026-12-01T12:00:00Z',
        },
      },
    ];
    const emgList: EmergencyIncidentRecord[] = [
      {
        id: 'emg-west-1',
        incidentCode: 'EINC-2026-0001',
        branchId: 'branch-west',
        department: 'Utility',
        roomOrLocation: 'West Utility Room',
        category: 'Fire / Smoke',
        severity: 'Medium',
        title: 'False alarm trigger in utility room',
        description: 'Steam from autoclave triggered smoke detector.',
        immediateResponse: 'Ventilated utility room and reset panel.',
        incidentDate: '2026-12-02',
        incidentTime: '14:00',
        occurredAtIso: '2026-12-02T14:00:00Z',
        reportedByUid: 'uid-doc-west',
        reportedByName: 'Dr. Test West',
        reportedByRole: 'Doctor',
        reportedAt: '2026-12-02T14:05:00Z',
        status: 'Reported',
        escalationLevel: 1,
        responseActions: [],
        linkedCorrectiveActionIds: [],
        informationalNoAutoDispatchNotice: true,
        history: [],
        createdAt: '2026-12-02T14:10:00Z',
        updatedAt: '2026-12-02T14:10:00Z',
      },
    ];
    const ipcList: InfectionControlIncidentRecord[] = [
      {
        id: 'ipc-1',
        incidentCode: 'ICINC-2026-0001',
        branchId: 'branch-main',
        title: 'Delayed sterilization indicator verification',
        category: 'Sterilization / Disinfection Breach',
        severity: 'High',
        incidentDate: '2026-12-03',
        incidentTime: '10:00',
        occurredAtIso: '2026-12-03T10:00:00Z',
        department: 'Procedure Room',
        roomOrArea: 'Autoclave Bay',
        description: 'Autoclave cycle strip log missed signature before reuse.',
        immediateAction: 'Quarantined tray pending cycle check.',
        status: 'Reported',
        reportedByUid: 'uid-doc-main',
        reportedByName: 'Dr. Test Main',
        reportedByRole: 'Doctor',
        reportedAt: '2026-12-03T10:00:00Z',
        linkedCorrectiveActionIds: [],
        noAiDiagnosisNotice: true,
        zeroPatientPiiNotice: true,
        history: [],
        createdAt: '2026-12-03T10:00:00Z',
        updatedAt: '2026-12-03T10:00:00Z',
      },
    ];
    const wasteList: WasteComplianceExceptionRecord[] = [];

    it('lists linkable Phase 47/61/62/63 records without exposing patient PII and respects branch isolation', () => {
      const mainLinks = listLinkableIncidentsForQualityInvestigation({
        actor: doctorMain,
        branchId: 'branch-main',
        clinicalSafetyObservations: obsList,
        emergencyIncidents: emgList,
        ipcIncidents: ipcList,
        wasteExceptions: wasteList,
        existingInvestigations: [],
      });

      expect(mainLinks).toHaveLength(2);
      const clinicalLink = mainLinks.find((l) => l.sourceModule === 'clinicalSafety')!;
      expect(clinicalLink.safeOperationalTitle).not.toContain('Confidential Name');
      expect(clinicalLink.safeOperationalSummary).not.toContain('PAT-9999');

      // West doctor cannot see main branch incidents
      const westLinks = listLinkableIncidentsForQualityInvestigation({
        actor: doctorWest,
        branchId: 'ALL',
        clinicalSafetyObservations: obsList,
        emergencyIncidents: emgList,
        ipcIncidents: ipcList,
        wasteExceptions: wasteList,
        existingInvestigations: [],
      });
      expect(westLinks.every((l) => l.branchId === 'branch-west')).toBe(true);
    });

    it('prevents duplicate links to the same source incident and enforces RCA versioning, reviewer decisions, and confidentiality masking', () => {
      expect(canRoleCreateOrAssignInvestigation('Doctor')).toBe(false);
      expect(canRoleCreateOrAssignInvestigation('Admin')).toBe(true);

      const inv = createSafetyInvestigationCase({
        actor: adminMain,
        branchId: 'branch-main',
        sourceModule: 'clinicalSafety',
        sourceRecordId: 'cso-1',
        sourceReferenceCode: 'SAF-2026-0001',
        category: 'Medication & Dispensing Process',
        severity: 'High',
        title: 'Pharmacy lookalike shelf separation review',
        summary: 'Operational dispensing verification process review following SAF-2026-0001.',
        restrictedClinicalInvestigationNotes: 'Internal peer review note for Admin & Doctor only.',
        ownerStaff: staffPharmacist,
        incidentDate: '2026-12-01',
        dueDate: '2026-12-10',
        qualityExpensePaise: 50000,
        existingInvestigations: [],
      });

      expect(inv.investigationCode).toMatch(/^QINV-\d{4}-0001$/);
      expect(inv.noAutoLiabilityNotice).toBe(true);
      expect(isInvestigationOverdue(inv, '2026-12-12')).toBe(true);

      // Duplicate link rejected
      expect(() =>
        createSafetyInvestigationCase({
          actor: adminMain,
          branchId: 'branch-main',
          sourceModule: 'clinicalSafety',
          sourceRecordId: 'cso-1',
          sourceReferenceCode: 'SAF-2026-0001',
          category: 'Medication & Dispensing Process',
          severity: 'High',
          title: 'Duplicate attempt',
          summary: 'Should fail duplicate check.',
          ownerStaff: staffPharmacist,
          incidentDate: '2026-12-01',
          dueDate: '2026-12-10',
          existingInvestigations: [inv],
        })
      ).toThrow();

      // Restricted investigation view rules
      expect(sanitizeInvestigationForViewer(inv, 'Accountant')).toBeNull();
      const recView = sanitizeInvestigationForViewer(inv, 'Receptionist')!;
      expect(recView.restrictedClinicalInvestigationNotes).toBeUndefined();
      const docView = sanitizeInvestigationForViewer(inv, 'Doctor')!;
      expect(docView.restrictedClinicalInvestigationNotes).toBe(
        'Internal peer review note for Admin & Doctor only.'
      );

      // Author RCA v1 (Pharmacist allowed on Medication & Dispensing Process / owned case; Receptionist blocked)
      expect(canRoleAuthorRca(receptionistMain, inv)).toBe(false);
      expect(canRoleAuthorRca(pharmacistMain, inv)).toBe(true);

      const withRca1 = addRcaVersionToInvestigation({
        actor: pharmacistMain,
        investigation: inv,
        methodology: 'Combined',
        fiveWhys: [
          { level: 1, question: 'Why was lookalike box picked?', answer: 'Boxes stored in adjacent bins.' },
          { level: 2, question: 'Why stored adjacently?', answer: 'Alphabetical arrangement lacked TALLman separator.' },
        ],
        fishbone: {
          people: ['New counter rotation'],
          process: ['Missing two-person lookalike verification'],
          equipment: [],
          environment: ['Dim lower rack lighting'],
          materials: ['Similar outer cartons'],
          management: ['Rack audit checklist overdue'],
        },
        contributingFactors: ['Adjacent storage', 'Lack of color divider'],
        findingsSummary: 'Process review identified rack layout and barcode check opportunity.',
        conclusions: 'Separate lookalike packs and add physical bin dividers.',
        evidenceStorageKeys: ['private/quality/qinv-1/rack-audit.pdf'],
      });

      expect(withRca1.currentRcaVersionNumber).toBe(1);
      expect(withRca1.rcaVersions[0].noAutoLiabilityDetermination).toBe(true);
      expect(withRca1.status).toBe('RCA Completed');

      // Doctor requests revision, then approves v2
      const revReq = recordInvestigationRcaDecision({
        actor: doctorMain,
        investigation: withRca1,
        decision: 'Revision Requested',
        comments: 'Add secondary shelf verification step in findings.',
      });
      expect(revReq.status).toBe('Under Investigation');

      const withRca2 = addRcaVersionToInvestigation({
        actor: pharmacistMain,
        investigation: revReq,
        methodology: 'Five Whys',
        fiveWhys: [
          { level: 1, question: 'Why was lookalike box picked?', answer: 'Adjacent storage without barcode prompt.' },
        ],
        fishbone: { people: [], process: ['Add barcode scan gate'], equipment: [], environment: [], materials: [], management: [] },
        contributingFactors: ['Missing barcode scan checkpoint'],
        findingsSummary: 'Updated process findings including barcode verification before handover.',
        conclusions: 'Physical bin dividers plus mandatory barcode scan before dispense.',
      });
      expect(withRca2.currentRcaVersionNumber).toBe(2);
      expect(withRca2.rcaVersions).toHaveLength(2);

      const approved = recordInvestigationRcaDecision({
        actor: doctorMain,
        investigation: withRca2,
        decision: 'Approved',
        comments: 'Thorough human-authored operational RCA verified.',
      });
      expect(approved.status).toBe('Under Management Review');
    });
  });

  describe('4. CAPA Execution, Overdue Escalation & Mandatory Independent Verification', () => {
    it('prevents self-verification by assignee or executor and blocks investigation closure until CAPAs verified', () => {
      const inv = createSafetyInvestigationCase({
        actor: adminMain,
        branchId: 'branch-main',
        sourceModule: 'standalone',
        category: 'Documentation & Handoff Process',
        severity: 'Medium',
        title: 'Discharge summary handoff audit',
        summary: 'Ensure standardized two-step handoff verification.',
        ownerStaff: staffDoctorMain,
        incidentDate: '2026-11-20',
        dueDate: '2026-12-05',
        existingInvestigations: [],
      });
      const invWithRca = addRcaVersionToInvestigation({
        actor: doctorMain,
        investigation: inv,
        methodology: 'Five Whys',
        fiveWhys: [{ level: 1, question: 'Why delayed?', answer: 'Manual paper checklist missed during shift change.' }],
        fishbone: { people: [], process: ['Shift handoff timing'], equipment: [], environment: [], materials: [], management: [] },
        contributingFactors: ['Shift handoff timing'],
        findingsSummary: 'Checklist lacked clear owner sign-off column.',
        conclusions: 'Standardize electronic handoff confirmation.',
      });

      // Accountant cannot be assigned operational CAPA
      expect(() =>
        createQualityCapaPlan({
          actor: adminMain,
          branchId: 'branch-main',
          linkedType: 'Investigation',
          linkedId: invWithRca.id,
          linkedCode: invWithRca.investigationCode,
          department: 'OPD',
          title: 'Invalid assignee',
          description: 'Test accountant exclusion',
          completionCriteria: 'N/A',
          priority: 'Low',
          assignedStaff: staffAccountant,
          targetDate: '2026-12-01',
          existingCapas: [],
        })
      ).toThrow();

      // Assign CAPA to Doctor Main
      const capa = createQualityCapaPlan({
        actor: adminMain,
        branchId: 'branch-main',
        linkedType: 'Investigation',
        linkedId: invWithRca.id,
        linkedCode: invWithRca.investigationCode,
        department: 'OPD',
        title: 'Deploy shift handoff sign-off template',
        description: 'Roll out standardized handoff verification step across main OPD.',
        completionCriteria: '100% handoff logs signed over 14 days.',
        priority: 'High',
        assignedStaff: staffDoctorMain,
        targetDate: '2026-12-01',
        capaExpensePaise: 25000,
        existingCapas: [],
      });

      expect(capa.capaCode).toMatch(/^QCAP-\d{4}-0001$/);
      expect(isCapaOverdue(capa, '2026-12-09')).toBe(true);

      // Escalate overdue CAPA
      const escalated = escalateOverdueQualityCapa({
        actor: adminMain,
        capa,
        reason: 'Target date 2026-12-01 elapsed without completion update.',
        referenceDateIso: '2026-12-09',
      });
      expect(escalated.escalated).toBe(true);

      // Assignee updates progress -> Completed
      const inProg = updateQualityCapaProgress({
        actor: doctorMain,
        capa: escalated,
        nextStatus: 'In Progress',
        notes: 'Drafted checklist and briefed OPD nurses.',
      });
      expect(inProg.status).toBe('In Progress');

      const completed = updateQualityCapaProgress({
        actor: doctorMain,
        capa: inProg,
        nextStatus: 'Completed',
        notes: 'Deployed standardized handoff verification for all shifts.',
        evidenceStorageKeys: ['private/quality/capas/qcap-01/log.pdf'],
      });
      expect(completed.status).toBe('Completed');

      // Cannot close investigation while CAPA is unverified
      expect(() =>
        closeSafetyInvestigationCase({
          actor: adminMain,
          investigation: invWithRca,
          closureSummary: 'Attempt premature closure.',
          linkedCapas: [completed],
        })
      ).toThrow();

      // Mandatory independent verification: assignee (doctorMain) CANNOT verify their own CAPA
      expect(canRoleVerifyCapa(doctorMain, completed)).toBe(false);
      expect(() =>
        verifyOrRejectQualityCapa({
          actor: doctorMain,
          capa: completed,
          decision: 'Verified',
          verificationNotes: 'Self-verification attempt should fail.',
        })
      ).toThrow();

      // Another independent Admin/Doctor CAN verify
      expect(canRoleVerifyCapa(adminSecond, completed)).toBe(true);
      const verified = verifyOrRejectQualityCapa({
        actor: adminSecond,
        capa: completed,
        decision: 'Verified',
        verificationNotes: 'Independently reviewed signed handoff logs and verified effectiveness.',
      });
      expect(verified.status).toBe('Verified');
      expect(verified.immutableClosed).toBe(true);

      // Once verified, CAPA is immutable
      expect(() =>
        updateQualityCapaProgress({
          actor: doctorMain,
          capa: verified,
          nextStatus: 'In Progress',
          notes: 'Cannot reopen verified CAPA.',
        })
      ).toThrow();

      // Now Admin can close the investigation
      const closedInv = closeSafetyInvestigationCase({
        actor: adminMain,
        investigation: invWithRca,
        closureSummary: 'RCA reviewed and all linked CAPA actions independently verified.',
        linkedCapas: [verified],
      });
      expect(closedInv.status).toBe('Closed');
    });
  });

  describe('5. Quality Improvement Projects, Phase 42 Complaint Trends & Management Reviews', () => {
    it('creates QIPs with milestones, tracks versioned reviews, and aggregates Phase 42 trends without PII', () => {
      const complaints: PatientComplaintRecord[] = [
        {
          id: 'cmp-1',
          complaintNumber: 'CMP-101',
          branchId: 'branch-main',
          patientId: 'pat-1',
          patientUid: 'pat-uid-1',
          categoryId: 'cat-wait',
          categoryName: 'Waiting Delay',
          priority: 'Medium',
          description: 'Waited 30 mins — Hidden Patient Name',
          submissionDate: '2026-11-30',
          status: 'Under Review',
          reopenCount: 0,
          internalNotes: [],
          patientResponses: [],
          statusHistory: [],
          slaDueAt: '2026-12-01T10:00:00Z',
          createdAt: '2026-11-30T10:00:00Z',
          updatedAt: '2026-11-30T10:00:00Z',
        },
        {
          id: 'cmp-2',
          complaintNumber: 'CMP-102',
          branchId: 'branch-main',
          patientId: 'pat-2',
          patientUid: 'pat-uid-2',
          categoryId: 'cat-wait',
          categoryName: 'Waiting Delay',
          priority: 'Low',
          description: 'Audio low',
          submissionDate: '2026-12-01',
          status: 'Resolved',
          reopenCount: 0,
          internalNotes: [],
          patientResponses: [],
          statusHistory: [],
          createdAt: '2026-12-01T09:00:00Z',
          updatedAt: '2026-12-01T12:00:00Z',
          resolvedAt: '2026-12-01T12:00:00Z',
        },
      ];
      const feedback: PatientFeedbackRecord[] = [
        {
          id: 'fb-1',
          feedbackNumber: 'FB-001',
          branchId: 'branch-main',
          patientId: 'pat-1',
          patientUid: 'pat-uid-1',
          ratingScaleMax: 5,
          overallRating: 4,
          aspectRatings: {},
          submissionDate: '2026-12-02',
          status: 'Reviewed',
          createdAt: '2026-12-02T10:00:00Z',
          updatedAt: '2026-12-02T10:00:00Z',
        },
        {
          id: 'fb-2',
          feedbackNumber: 'FB-002',
          branchId: 'branch-main',
          patientId: 'pat-2',
          patientUid: 'pat-uid-2',
          ratingScaleMax: 5,
          overallRating: 5,
          aspectRatings: {},
          submissionDate: '2026-12-02',
          status: 'Submitted',
          createdAt: '2026-12-02T11:00:00Z',
          updatedAt: '2026-12-02T11:00:00Z',
        },
      ];

      const trends = summarizeComplaintsForQualityDashboard({
        branchId: 'branch-main',
        complaints,
        feedback,
      });
      expect(trends.totalComplaintsCount).toBe(2);
      expect(trends.openComplaintsCount).toBe(1);
      expect(trends.resolvedComplaintsCount).toBe(1);
      expect(trends.avgResolutionHours).toBe(3);
      expect(trends.averageFeedbackRating).toBe(4.5);
      expect(trends.zeroPatientPiiNotice).toBe(true);
      expect(JSON.stringify(trends)).not.toContain('Hidden Patient Name');

      const qip = createQualityImprovementProject({
        actor: adminMain,
        branchId: 'branch-main',
        title: 'Reduce Morning OPD Check-In Queue Wait',
        objective: 'Streamline triage desk and queue display alerts to lower waiting times.',
        linkedComplaintIds: ['cmp-1'],
        linkedFeedbackCount: 2,
        baselineValue: 24,
        targetValue: 15,
        unit: 'min',
        ownerStaff: staffDoctorMain,
        startDate: '2026-12-01',
        targetDate: '2027-01-15',
        nextReviewDate: '2026-12-20',
        milestones: [{ title: 'Add pre-visit check-in prompt', dueDate: '2026-12-12' }],
        projectExpensePaise: 120000,
        existingProjects: [],
      });
      expect(qip.projectCode).toMatch(/^QPRJ-\d{4}-0001$/);
      expect(qip.versionNumber).toBe(1);

      const reviewedQip = addQipReviewAndVersion({
        actor: doctorMain,
        project: qip,
        reviewDate: '2026-12-20',
        progressPct: 60,
        measuredOutcomeValue: 18,
        outcomeSummary: 'Wait time improved from 24 min to 18 min after milestone 1.',
        milestoneIdToComplete: qip.milestones[0].id,
        nextReviewDate: '2027-01-05',
      });
      expect(reviewedQip.versionNumber).toBe(2);
      expect(reviewedQip.milestones[0].status).toBe('Completed');
      expect(reviewedQip.currentValue).toBe(18);
    });

    it('creates versioned Management Reviews, enforces role access, and locks finalized records', () => {
      expect(canRoleViewManagementReviews('Admin')).toBe(true);
      expect(canRoleViewManagementReviews('Doctor')).toBe(true);
      expect(canRoleViewManagementReviews('Accountant')).toBe(true);
      expect(canRoleViewManagementReviews('Receptionist')).toBe(false);
      expect(canRoleViewManagementReviews('Pharmacist')).toBe(false);

      const rev = createQualityManagementReview({
        actor: adminMain,
        branchId: 'branch-main',
        reviewDate: '2026-12-15',
        title: 'Q4 Branch Quality & Safety Review',
        participants: [staffDoctorMain, staffPharmacist],
        indicatorsReviewedCodes: ['QIND-2026-0001'],
        linkedInvestigationCodes: ['QINV-2026-0001'],
        majorFindings: 'Waiting time remains near threshold; IPC cleaning completion trending upward.',
        decisions: 'Continue OPD queue smoothing project and complete CAPA verification.',
        existingReviews: [],
      });
      expect(rev.reviewCode).toMatch(/^QMREV-\d{4}-0001$/);
      expect(rev.status).toBe('Draft');
      expect(rev.versionNumber).toBe(1);

      const finalized = updateOrFinalizeManagementReview({
        actor: adminMain,
        review: rev,
        decisions: 'Finalized decisions: approve extra morning reception shift and verify all open CAPAs.',
        changeNote: 'Leadership sign-off',
        finalize: true,
      });
      expect(finalized.status).toBe('Finalized');
      expect(finalized.versionNumber).toBe(2);
      expect(finalized.versions).toHaveLength(2);

      // Finalized reviews cannot be altered
      expect(() =>
        updateOrFinalizeManagementReview({
          actor: adminMain,
          review: finalized,
          majorFindings: 'Attempt post-finalization edit',
          changeNote: 'Should fail',
        })
      ).toThrow();
    });
  });

  describe('6. Dashboard Aggregation, Accountant Masking, Permissions & Notifications', () => {
    it('masks safety investigations from Accountant while allowing Accountant read-only financial summary', () => {
      const inv = createSafetyInvestigationCase({
        actor: adminMain,
        branchId: 'branch-main',
        sourceModule: 'standalone',
        category: 'Equipment & Facility Safety',
        severity: 'High',
        title: 'Autoclave seal inspection follow-up',
        summary: 'Routine equipment review case.',
        ownerStaff: staffDoctorMain,
        incidentDate: '2026-12-01',
        dueDate: '2026-12-20',
        qualityExpensePaise: 75000,
        existingInvestigations: [],
      });

      const docMetrics = computeQualityDashboardMetrics({
        branchId: 'branch-main',
        branches: testBranches,
        indicators: [],
        indicatorResults: [],
        investigations: [inv],
        capas: [],
        projects: [],
        reviews: [],
        patientComplaints: [],
        patientFeedback: [],
        viewerRole: 'Doctor',
        referenceDateIso: '2026-12-09',
      });
      expect(docMetrics.openInvestigationsCount).toBe(1);
      expect(docMetrics.totalQualityExpensePaise).toBe(0); // Doctor cannot see financial expense totals

      const accMetrics = computeQualityDashboardMetrics({
        branchId: 'branch-main',
        branches: testBranches,
        indicators: [],
        indicatorResults: [],
        investigations: [inv],
        capas: [],
        projects: [],
        reviews: [],
        patientComplaints: [],
        patientFeedback: [],
        viewerRole: 'Accountant',
        referenceDateIso: '2026-12-09',
      });
      expect(accMetrics.openInvestigationsCount).toBe(0); // Investigations masked for Accountant
      expect(accMetrics.totalQualityExpensePaise).toBe(75000); // Expense aggregate visible to Accountant
      expect(canRoleViewQualityFinancialSummary('Accountant')).toBe(true);
      expect(canRoleViewQualityFinancialSummary('Admin')).toBe(true);
      expect(canRoleViewQualityFinancialSummary('Doctor')).toBe(false);
    });

    it('registers Phase 64 permissions and notification metadata cleanly', () => {
      expect(canRoleViewQualityModule('Admin')).toBe(true);
      expect(canRoleViewQualityModule('Accountant')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Admin', 'qualityManagement', 'view')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Doctor', 'qualityManagement', 'view')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Pharmacist', 'qualityManagement', 'view')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Receptionist', 'qualityManagement', 'view')).toBe(true);
      expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Accountant', 'qualityManagement', 'view')).toBe(true);

      expect(ALL_NOTIFICATION_TYPES.some((n) => n.type === 'quality_capa_verified')).toBe(true);
      expect(ALL_NOTIFICATION_TYPES.some((n) => n.type === 'quality_investigation_assigned')).toBe(
        true
      );
      expect(ROLE_ALLOWED_CATEGORIES.Admin).toContain('quality_management');
      expect(ROLE_ALLOWED_CATEGORIES.Doctor).toContain('quality_management');

      const notif = buildQualityManagementNotification({
        type: 'quality_capa_verified',
        recordId: 'qcap-1',
        referenceCode: 'QCAP-2026-0001',
        branchId: 'branch-main',
        priority: 'normal',
      });
      expect(notif.category).toBe('quality_management');
      expect(notif.actionModule).toBe('qualityManagement');
    });
  });
});
