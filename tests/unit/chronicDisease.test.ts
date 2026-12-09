/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  CLINICAL_MONITORING_DISCLAIMER,
  formatChronicConditionReference,
  formatMonitoringPlanReference,
  formatChronicReviewReference,
  formatSelfMeasurementReference,
  createChronicConditionHelper,
  confirmChronicConditionHelper,
  updateChronicConditionHelper,
  closeChronicConditionHelper,
  createMonitoringPlanHelper,
  amendMonitoringPlanHelper,
  scheduleChronicReviewHelper,
  transitionChronicReviewHelper,
  createPatientSelfMeasurementHelper,
  addDoctorNoteToSelfMeasurementHelper,
  parseBloodPressureReading,
  computeBmiFromPositiveMeasurements,
  aggregateLongitudinalPatientObservations,
  buildChronicTrendSeries,
  sanitizeChronicConditionForPortal,
  sanitizeMonitoringPlanForPortal,
  sanitizeChronicReviewForPortal,
  filterSelfMeasurementsForPatientPortal,
  buildChronicCareNotification,
  type ChronicCareActor,
} from '../../src/lib/chronicDisease';
import type {
  Consultation,
  DiagnosticResultRecord,
  Patient,
} from '../../src/types/clinic';

describe('Phase 46: Chronic Disease Registry & Longitudinal Patient Monitoring', () => {
  const doctorMain: ChronicCareActor = {
    uid: 'doc-main-1',
    name: 'Dr. Sneha Kulkarni',
    role: 'Doctor',
    status: 'active',
    branchId: 'branch-main',
  };

  const receptionistMain: ChronicCareActor = {
    uid: 'rec-main-1',
    name: 'Meera Joshi',
    role: 'Receptionist',
    status: 'active',
    branchId: 'branch-main',
  };

  const pharmacistMain: ChronicCareActor = {
    uid: 'phm-main-1',
    name: 'Rohan Deshmukh',
    role: 'Pharmacist',
    status: 'active',
    branchId: 'branch-main',
  };

  const accountantMain: ChronicCareActor = {
    uid: 'acc-main-1',
    name: 'Kiran Nair',
    role: 'Accountant',
    status: 'active',
    branchId: 'branch-main',
  };

  const doctorNorth: ChronicCareActor = {
    uid: 'doc-north-1',
    name: 'Dr. Vikram Seth',
    role: 'Doctor',
    status: 'active',
    branchId: 'branch-north',
  };

  const patientMain: Patient = {
    id: 'pat-1',
    patientId: 'SC-2026-0001',
    name: 'Aarav Mehta',
    phone: '9876543210',
    age: 52,
    gender: 'Male',
    bloodGroup: 'B+',
    registrationDate: '2026-01-10',
    lastVisit: '2026-12-01',
    allergies: [],
    address: 'Pune',
    emergencyContact: { name: 'Kavita Mehta', relationship: 'Spouse', phone: '9876543299' },
    status: 'Active',
    branchId: 'branch-main',
  };

  const patientOther: Patient = {
    ...patientMain,
    id: 'pat-2',
    patientId: 'SC-2026-0002',
    name: 'Sunita Patil',
    branchId: 'branch-main',
  };

  it('formats standardized Phase 46 reference numbers cleanly', () => {
    expect(formatChronicConditionReference(4, 2026)).toBe('CHR-2026-0004');
    expect(formatMonitoringPlanReference(12, 2026)).toBe('MON-2026-0012');
    expect(formatChronicReviewReference(9, 2026)).toBe('REV-2026-0009');
    expect(formatSelfMeasurementReference(18, 2026)).toBe('MSR-2026-0018');
  });

  it('enforces doctor-authoritative lifecycle for chronic condition registration, confirmation, modification, and closure', () => {
    // Non-doctor intake remains Pending Doctor Confirmation and cannot release to Patient Portal
    const pending = createChronicConditionHelper({
      actor: receptionistMain,
      conditionReference: 'CHR-2026-0001',
      patient: patientMain,
      conditionName: 'Type 2 Diabetes Mellitus',
      category: 'Diabetes',
      dateRecorded: '2026-11-01',
      confirmImmediately: false,
      releaseToPatientPortal: true,
    });
    expect(pending.status).toBe('Pending Doctor Confirmation');
    expect(pending.releaseToPatientPortal).toBe(false);
    expect(pending.history).toHaveLength(1);

    // Non-doctor attempting immediate confirmation or modification is blocked
    expect(() =>
      createChronicConditionHelper({
        actor: receptionistMain,
        conditionReference: 'CHR-2026-0002',
        patient: patientMain,
        conditionName: 'Essential Hypertension',
        category: 'Hypertension',
        dateRecorded: '2026-11-01',
        confirmImmediately: true,
      })
    ).toThrow(/Only an authorized Doctor may confirm/i);

    expect(() =>
      confirmChronicConditionHelper({
        actor: pharmacistMain,
        record: pending,
      })
    ).toThrow(/only an authorized Doctor can confirm/i);

    expect(() =>
      createChronicConditionHelper({
        actor: accountantMain,
        conditionReference: 'CHR-2026-0003',
        patient: patientMain,
        conditionName: 'Asthma',
        category: 'Asthma & Respiratory',
        dateRecorded: '2026-11-01',
      })
    ).toThrow(/Unauthorized/i);

    // Doctor confirms, modifies, and closes preserving immutable history
    const confirmed = confirmChronicConditionHelper({
      actor: doctorMain,
      record: pending,
      diagnosisReference: 'ICD-10 E11',
      clinicalNotes: 'Confirmed on review of HbA1c and OPD consultation.',
      reviewDate: '2027-01-15',
      nextStatus: 'Active Monitoring',
      releaseToPatientPortal: true,
      reason: 'Confirmed after clinical evaluation',
    });
    expect(confirmed.status).toBe('Active Monitoring');
    expect(confirmed.verifiedByDoctorUid).toBe(doctorMain.uid);
    expect(confirmed.releaseToPatientPortal).toBe(true);
    expect(confirmed.history).toHaveLength(2);

    const updated = updateChronicConditionHelper({
      actor: doctorMain,
      record: confirmed,
      status: 'Controlled',
      reviewDate: '2027-03-15',
      reason: 'Stable quarterly progress',
    });
    expect(updated.status).toBe('Controlled');
    expect(updated.history).toHaveLength(3);

    // Non-doctor cannot close condition
    expect(() =>
      closeChronicConditionHelper({
        actor: receptionistMain,
        record: updated,
        reason: 'Attempted closure',
      })
    ).toThrow(/only an authorized Doctor can close/i);

    const closed = closeChronicConditionHelper({
      actor: doctorMain,
      record: updated,
      reason: 'Condition resolved / transferred to specialist tertiary centre.',
    });
    expect(closed.status).toBe('Inactive / Closed');
    expect(closed.closedReason).toContain('transferred');
    expect(closed.history).toHaveLength(4);
  });

  it('requires Doctor role for Monitoring Plan creation/amendment and tracks versionHistory without hardcoded thresholds', () => {
    const confirmedCond = createChronicConditionHelper({
      actor: doctorMain,
      conditionReference: 'CHR-2026-0010',
      patient: patientMain,
      conditionName: 'Primary Hypertension',
      category: 'Hypertension',
      dateRecorded: '2026-11-05',
      confirmImmediately: true,
      releaseToPatientPortal: true,
    });

    expect(() =>
      createMonitoringPlanHelper({
        actor: receptionistMain,
        planReference: 'MON-2026-0001',
        condition: confirmedCond,
        objectives: 'Track seated home BP readings before OPD visits',
        selectedMeasurements: ['blood_pressure_systolic', 'weight'],
        reviewFrequency: 'Monthly',
        doctorInstructions: 'Check seated BP morning and evening twice weekly.',
      })
    ).toThrow(/only an authorized Doctor can create or approve monitoring plans/i);

    const plan = createMonitoringPlanHelper({
      actor: doctorMain,
      planReference: 'MON-2026-0001',
      condition: confirmedCond,
      objectives: 'Monitor resting blood pressure and weight trajectory before review.',
      selectedMeasurements: ['blood_pressure_systolic', 'weight', 'blood_pressure_systolic'],
      reviewFrequency: 'Monthly',
      plannedFollowUpDate: '2026-12-20',
      doctorInstructions: 'Record morning seated readings and bring device log to next visit.',
      linkedCarePlanId: 'cp-1',
      linkedCarePlanNumber: 'CP-2026-0001',
      approveImmediately: true,
      releaseToPatientPortal: true,
    });

    expect(plan.status).toBe('Doctor Approved');
    expect(plan.versionNumber).toBe(1);
    expect(plan.selectedMeasurements).toEqual(['blood_pressure_systolic', 'weight']);
    expect(plan.linkedCarePlanNumber).toBe('CP-2026-0001');

    const amended = amendMonitoringPlanHelper({
      actor: doctorMain,
      plan,
      reviewFrequency: 'Every 6 Weeks',
      selectedMeasurements: ['blood_pressure_systolic', 'weight', 'pulse'],
      reason: 'Added pulse rate tracking per clinical evaluation',
    });
    expect(amended.status).toBe('Amended');
    expect(amended.versionNumber).toBe(2);
    expect(amended.versionHistory).toHaveLength(1);
    expect(amended.versionHistory[0].previousFrequency).toBe('Monthly');
    expect(amended.versionHistory[0].previousMeasurements).toEqual(['blood_pressure_systolic', 'weight']);
  });

  it('prevents duplicate scheduled reviews on same condition + date and restricts Completed transitions to Doctors', () => {
    const confirmedCond = createChronicConditionHelper({
      actor: doctorMain,
      conditionReference: 'CHR-2026-0011',
      patient: patientMain,
      conditionName: 'Diabetes',
      category: 'Diabetes',
      dateRecorded: '2026-11-10',
      confirmImmediately: true,
      releaseToPatientPortal: true,
    });

    const rev1 = scheduleChronicReviewHelper({
      actor: receptionistMain,
      reviewReference: 'REV-2026-0001',
      condition: confirmedCond,
      doctorUid: doctorMain.uid,
      doctorName: doctorMain.name,
      scheduledDate: '2026-12-15',
      scheduledTime: '10:30',
      existingReviews: [],
    });
    expect(rev1.status).toBe('Scheduled');

    // Duplicate Scheduled review for same condition + date must fail
    expect(() =>
      scheduleChronicReviewHelper({
        actor: doctorMain,
        reviewReference: 'REV-2026-0002',
        condition: confirmedCond,
        doctorUid: doctorMain.uid,
        doctorName: doctorMain.name,
        scheduledDate: '2026-12-15',
        existingReviews: [rev1],
      })
    ).toThrow(/Duplicate review prevented/i);

    // Receptionist cannot mark review Completed
    expect(() =>
      transitionChronicReviewHelper({
        actor: receptionistMain,
        review: rev1,
        nextStatus: 'Completed',
        reviewFindings: 'Attempted unauthorized completion',
        existingReviews: [rev1],
      })
    ).toThrow(/only an authorized Doctor can finalize clinical review findings/i);

    // Reschedule then Missed -> Doctor Completed
    const resched = transitionChronicReviewHelper({
      actor: receptionistMain,
      review: rev1,
      nextStatus: 'Rescheduled',
      rescheduledDate: '2026-12-18',
      rescheduledTime: '11:00',
      notes: 'Patient requested date change',
      existingReviews: [rev1],
    });
    expect(resched.status).toBe('Rescheduled');
    expect(resched.scheduledDate).toBe('2026-12-18');
    expect(resched.history).toHaveLength(2);

    const completed = transitionChronicReviewHelper({
      actor: doctorMain,
      review: resched,
      nextStatus: 'Completed',
      reviewFindings: 'Reviewed clinic BP and HbA1c trend; continue current plan.',
      objectiveProgressSummary: 'Stable longitudinal trajectory.',
      nextReviewDate: '2027-03-18',
      existingReviews: [resched],
    });
    expect(completed.status).toBe('Completed');
    expect(completed.completedByUid).toBe(doctorMain.uid);
    expect(completed.history).toHaveLength(3);
  });

  it('computes BMI strictly when positive weight and positive heightCm exist, and aggregates existing clinical records without duplication', () => {
    expect(computeBmiFromPositiveMeasurements(72, 175)).toBe(23.5);
    expect(computeBmiFromPositiveMeasurements(72, undefined)).toBeNull();
    expect(computeBmiFromPositiveMeasurements(72, 0)).toBeNull();
    expect(computeBmiFromPositiveMeasurements(0, 175)).toBeNull();
    expect(computeBmiFromPositiveMeasurements(-70, 175)).toBeNull();
    expect(parseBloodPressureReading('128/82')).toEqual({ systolic: 128, diastolic: 82 });
    expect(parseBloodPressureReading('invalid')).toBeNull();

    const consultations: Consultation[] = [
      {
        id: 'con-approved-1',
        patientId: 'pat-1',
        patientName: 'Aarav Mehta',
        doctorName: 'Dr. Sneha Kulkarni',
        doctorId: 'doc-main-1',
        date: '2026-10-05',
        vitals: { bloodPressure: '134/86', pulse: 76, temperature: 98.4, weight: 78, heightCm: 175, spo2: 98 },
        chiefComplaints: 'Follow-up check',
        diagnosis: 'Hypertension',
        clinicalNotes: 'Internal staff clinical note.',
        followUpDays: 30,
        prescriptions: [],
        prescriptionStatus: 'Approved',
        branchId: 'branch-main',
      },
      {
        id: 'con-draft-2',
        patientId: 'pat-1',
        patientName: 'Aarav Mehta',
        doctorName: 'Dr. Sneha Kulkarni',
        date: '2026-11-05',
        vitals: { bloodPressure: '126/80', pulse: 72, temperature: 98.6, weight: 76, spo2: 99 },
        chiefComplaints: 'Vitals check',
        diagnosis: 'Routine',
        clinicalNotes: 'Draft consultation',
        followUpDays: 30,
        prescriptions: [],
        prescriptionStatus: 'Draft',
        branchId: 'branch-main',
      },
    ];

    const diagnosticResults: DiagnosticResultRecord[] = [
      {
        id: 'lab-verified-1',
        reportNumber: 'LAB-2026-0101',
        orderId: 'ord-1',
        orderNumber: 'ORD-1',
        sampleId: 'smp-1',
        patientId: 'pat-1',
        patientCode: 'SC-2026-0001',
        patientName: 'Aarav Mehta',
        consultationId: 'con-approved-1',
        doctorId: 'doc-main-1',
        doctorName: 'Dr. Sneha Kulkarni',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        processingStatus: 'Completed',
        processingHistory: [],
        verificationStatus: 'Verified',
        releasedToPatient: true,
        entries: [
          {
            testId: 't-hba1c',
            testCode: 'HBA1C',
            testName: 'Glycated Hemoglobin',
            parameterId: 'p-1',
            parameterName: 'HbA1c',
            value: '6.9',
            numericValue: 6.9,
            unit: '%',
            referenceRangeConfigured: true,
            abnormalFlag: 'High',
          },
        ],
        enteredByUid: 'lab-1',
        enteredByName: 'Lab Tech',
        enteredAt: '2026-10-12T10:00:00Z',
        verifiedAt: '2026-10-12T14:00:00Z',
        verifiedByName: 'Dr. Sneha Kulkarni',
        revisionNumber: 1,
        revisionHistory: [],
        createdAt: '2026-10-12T10:00:00Z',
        updatedAt: '2026-10-12T14:00:00Z',
      },
      {
        id: 'lab-unverified-2',
        reportNumber: 'LAB-2026-0202',
        orderId: 'ord-2',
        orderNumber: 'ORD-2',
        sampleId: 'smp-2',
        patientId: 'pat-1',
        patientCode: 'SC-2026-0001',
        patientName: 'Aarav Mehta',
        consultationId: 'con-approved-1',
        doctorId: 'doc-main-1',
        doctorName: 'Dr. Sneha Kulkarni',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        processingStatus: 'Completed',
        processingHistory: [],
        verificationStatus: 'Unverified',
        releasedToPatient: false,
        entries: [
          {
            testId: 't-hba1c',
            testCode: 'HBA1C',
            testName: 'Glycated Hemoglobin',
            parameterId: 'p-1',
            parameterName: 'HbA1c',
            value: '8.5',
            numericValue: 8.5,
            unit: '%',
            referenceRangeConfigured: true,
            abnormalFlag: 'High',
          },
        ],
        enteredByUid: 'lab-1',
        enteredByName: 'Lab Tech',
        enteredAt: '2026-11-20T10:00:00Z',
        revisionNumber: 1,
        revisionHistory: [],
        createdAt: '2026-11-20T10:00:00Z',
        updatedAt: '2026-11-20T10:00:00Z',
      },
    ];

    const selfReport = createPatientSelfMeasurementHelper({
      actorUid: 'patient-uid-1',
      measurementReference: 'MSR-2026-0001',
      patient: patientMain,
      measurementType: 'blood_pressure_systolic',
      value: 124,
      secondaryValue: 78,
      recordedAt: '2026-11-12T08:00:00Z',
      patientNotes: 'Home monitor seated',
    });

    // Staff view sees Draft consultation Staff Recorded + Verified Lab + Unverified Patient Report (and excludes Draft Lab!)
    const staffObs = aggregateLongitudinalPatientObservations({
      patientId: patientMain.id,
      patientCode: patientMain.patientId,
      consultations,
      diagnosticResults,
      selfMeasurements: [selfReport],
      actor: doctorMain,
      portalMode: false,
    });

    expect(staffObs.some((o) => o.measurementType === 'bmi' && o.value === 25.5)).toBe(true);
    expect(staffObs.filter((o) => o.measurementType === 'bmi')).toHaveLength(1); // Draft consultation had no heightCm -> no fabricated BMI!
    expect(staffObs.filter((o) => o.measurementType === 'lab_hba1c')).toHaveLength(1); // Draft lab excluded
    expect(staffObs.find((o) => o.sourceCollection === 'patientSelfMeasurements')?.provenance).toBe('Patient Reported');
    expect(staffObs.find((o) => o.sourceCollection === 'patientSelfMeasurements')?.isClinicallyVerified).toBe(false);

    // Portal mode strictly excludes Draft consultations and unreleased labs
    const portalObs = aggregateLongitudinalPatientObservations({
      patientId: patientMain.id,
      patientCode: patientMain.patientId,
      consultations,
      diagnosticResults,
      selfMeasurements: [selfReport],
      portalMode: true,
    });
    expect(portalObs.some((o) => o.sourceRecordId === 'con-draft-2')).toBe(false);
    expect(portalObs.some((o) => o.sourceRecordId === 'con-approved-1')).toBe(true);
  });

  it('preserves null gaps for missing dates and flags insufficient single-point series without zero-filling', () => {
    const selfReport = createPatientSelfMeasurementHelper({
      actorUid: 'patient-uid-1',
      measurementReference: 'MSR-2026-0002',
      patient: patientMain,
      measurementType: 'blood_glucose',
      value: 118,
      recordedAt: '2026-11-01T07:30:00Z',
    });

    const obs = aggregateLongitudinalPatientObservations({
      patientId: patientMain.id,
      patientCode: patientMain.patientId,
      consultations: [],
      diagnosticResults: [],
      selfMeasurements: [selfReport],
      actor: doctorMain,
    });

    const seriesWithAxis = buildChronicTrendSeries({
      observations: obs,
      measurementType: 'blood_glucose',
      dateAxis: ['2026-11-01', '2026-11-08', '2026-11-15'],
      includePatientReported: true,
    });

    expect(seriesWithAxis.points).toHaveLength(3);
    expect(seriesWithAxis.points[0].value).toBe(118);
    expect(seriesWithAxis.points[1].value).toBeNull();
    expect(seriesWithAxis.points[2].value).toBeNull();
    expect(seriesWithAxis.hasInsufficientData).toBe(true);
    expect(seriesWithAxis.disclaimer).toBe(CLINICAL_MONITORING_DISCLAIMER);

    // Excluding patient-reported readings yields 0 valid points and null latestValue
    const clinicalOnly = buildChronicTrendSeries({
      observations: obs,
      measurementType: 'blood_glucose',
      includePatientReported: false,
    });
    expect(clinicalOnly.validPointCount).toBe(0);
    expect(clinicalOnly.latestValue).toBeNull();
  });

  it('keeps patient self-reported provenance permanently Patient Reported even after doctor note', () => {
    const raw = createPatientSelfMeasurementHelper({
      actorUid: 'patient-uid-1',
      measurementReference: 'MSR-2026-0005',
      patient: patientMain,
      measurementType: 'weight',
      value: 74.5,
      recordedAt: '2026-11-20T08:00:00Z',
    });
    expect(raw.provenance).toBe('Patient Reported');
    expect(raw.reviewStatus).toBe('Unverified Patient Report');

    const reviewed = addDoctorNoteToSelfMeasurementHelper({
      actor: doctorMain,
      record: raw,
      doctorNote: 'Reviewed home scale weight during OPD follow-up.',
    });
    expect(reviewed.provenance).toBe('Patient Reported');
    expect(reviewed.reviewStatus).toBe('Reviewed by Doctor (Patient Reported)');
    expect(reviewed.reviewedByDoctorUid).toBe(doctorMain.uid);
    expect(reviewed.value).toBe(74.5);

    expect(() =>
      addDoctorNoteToSelfMeasurementHelper({
        actor: receptionistMain,
        record: raw,
        doctorNote: 'Unauthorized note',
      })
    ).toThrow(/only an authorized Doctor/i);
  });

  it('enforces Patient Portal sanitization (no internal clinicalNotes, no Draft/Pending/other patient leakage) and branch isolation', () => {
    const pendingCond = createChronicConditionHelper({
      actor: receptionistMain,
      conditionReference: 'CHR-2026-0021',
      patient: patientMain,
      conditionName: 'Hypothyroidism',
      category: 'Thyroid Disorder',
      dateRecorded: '2026-11-15',
      clinicalNotes: 'INTERNAL STAFF ONLY NOTE',
    });
    expect(sanitizeChronicConditionForPortal(pendingCond, patientMain.id, patientMain.patientId)).toBeNull();

    const confirmedCond = confirmChronicConditionHelper({
      actor: doctorMain,
      record: pendingCond,
      clinicalNotes: 'SENSITIVE INTERNAL CLINICAL NOTE',
      releaseToPatientPortal: true,
    });

    const portalCond = sanitizeChronicConditionForPortal(
      confirmedCond,
      patientMain.id,
      patientMain.patientId
    );
    expect(portalCond).not.toBeNull();
    expect((portalCond as unknown as Record<string, unknown>).clinicalNotes).toBeUndefined();
    expect(sanitizeChronicConditionForPortal(confirmedCond, patientOther.id, patientOther.patientId)).toBeNull();

    // Branch isolation: north doctor cannot confirm or access branch-main condition
    expect(() =>
      confirmChronicConditionHelper({
        actor: doctorNorth,
        record: pendingCond,
      })
    ).toThrow(/Branch isolation/i);

    const draftPlan = createMonitoringPlanHelper({
      actor: doctorMain,
      planReference: 'MON-2026-0010',
      condition: confirmedCond,
      objectives: 'Track TSH quarterly',
      selectedMeasurements: ['lab_tsh'],
      reviewFrequency: 'Quarterly',
      doctorInstructions: 'Take TSH sample fasting.',
      approveImmediately: false,
      releaseToPatientPortal: true,
    });
    expect(sanitizeMonitoringPlanForPortal(draftPlan, patientMain.id, patientMain.patientId)).toBeNull();

    const approvedPlan = amendMonitoringPlanHelper({
      actor: doctorMain,
      plan: draftPlan,
      reason: 'Approve and release',
      releaseToPatientPortal: true,
    });
    expect(sanitizeMonitoringPlanForPortal(approvedPlan, patientMain.id, patientMain.patientId)).not.toBeNull();
    expect(sanitizeMonitoringPlanForPortal(approvedPlan, patientOther.id, patientOther.patientId)).toBeNull();

    const review = scheduleChronicReviewHelper({
      actor: doctorMain,
      reviewReference: 'REV-2026-0011',
      condition: confirmedCond,
      doctorUid: doctorMain.uid,
      doctorName: doctorMain.name,
      scheduledDate: '2027-02-15',
      releaseToPatientPortal: false,
      existingReviews: [],
    });
    expect(sanitizeChronicReviewForPortal(review, patientMain.id, patientMain.patientId)).toBeNull();

    const ownMeasurements = filterSelfMeasurementsForPatientPortal(
      [
        createPatientSelfMeasurementHelper({
          actorUid: 'u1',
          measurementReference: 'MSR-2026-0091',
          patient: patientMain,
          measurementType: 'pulse',
          value: 72,
          recordedAt: '2026-11-25T09:00:00Z',
        }),
        createPatientSelfMeasurementHelper({
          actorUid: 'u2',
          measurementReference: 'MSR-2026-0092',
          patient: patientOther,
          measurementType: 'pulse',
          value: 80,
          recordedAt: '2026-11-25T09:00:00Z',
        }),
      ],
      patientMain.id,
      patientMain.patientId
    );
    expect(ownMeasurements).toHaveLength(1);
    expect(ownMeasurements[0].patientId).toBe(patientMain.id);
  });

  it('builds privacy-safe, deduped chronic care notifications free of sensitive diagnostic jargon', () => {
    const notif = buildChronicCareNotification({
      type: 'chronic_review_scheduled',
      recipientUid: 'patient-uid-1',
      recipientPatientId: 'pat-1',
      relatedRecordId: 'rev-1',
      referenceLabel: 'REV-2026-0001',
      scheduledDate: '2026-12-20',
      createdByUid: doctorMain.uid,
    });

    expect(notif.category).toBe('chronic_care');
    expect(notif.dedupKey).toBe('chronic_review_scheduled__rev-1__2026-12-20__patient-uid-1');
    expect(notif.title).not.toMatch(/diabetes|hypertension|blood pressure/i);
    expect(notif.message).not.toMatch(/diabetes|hypertension|blood pressure/i);
  });
});
