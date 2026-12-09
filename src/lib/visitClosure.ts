import {
  AppNotification,
  BillingRefund,
  ClinicBranch,
  Consultation,
  DiagnosticOrder,
  DiagnosticResultRecord,
  DischargeSummaryApprovedRxSnapshot,
  DischargeSummaryInvestigationItem,
  DischargeSummaryRecord,
  DischargeSummaryRevisionEntry,
  DispensingRecord,
  FollowUpRecommendation,
  ImagingOrder,
  ImagingReportRecord,
  Invoice,
  Patient,
  PatientPortalVisitSummaryView,
  PaymentRecord,
  PrescriptionRecord,
  RxDispensingStatus,
  StaffMember,
  StaffRole,
  VisitBillingReconciliationSummary,
  VisitClosureAuditEntry,
  VisitClosureDashboardMetrics,
  VisitClosureDocumentationCheck,
  VisitClosureRecord,
  VisitFollowUpSummary,
  VisitInvestigationItemStatus,
  VisitInvestigationStatusSummary,
  VisitPrescriptionStatusSummary,
} from '../types/clinic';
import {
  canStaffAccessBranch,
  DEFAULT_BRANCH_ID,
  resolveRecordBranchId,
} from './branchIsolation';
import {
  getInvoicePaidPaise,
  isCancelledInvoice,
  isSuccessfulPayment,
  sumPaise,
  toPaise,
} from './financeMath';
import { createSafeNotification, sanitizeNotificationText } from './notifications';
import { isRecordOwnedByPatient } from './patientPortal';

export interface VisitClosureActor {
  uid: string;
  name: string;
  role: StaffRole;
  doctorId?: string;
  branchId?: string;
  branchIds?: string[];
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
}

export interface VisitClosureReadinessReport {
  consultationId: string;
  branchId: string;
  documentationCheck: VisitClosureDocumentationCheck;
  prescriptionSummary: VisitPrescriptionStatusSummary;
  investigationSummary: VisitInvestigationStatusSummary;
  billingSummary: VisitBillingReconciliationSummary;
  followUpSummary: VisitFollowUpSummary;
  pendingNonCriticalItems: string[];
  blockingReasons: string[];
  canCloseImmediately: boolean;
  requiresJustification: boolean;
}

export function sanitizeVisitClosureDocId(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || `rec_${Date.now()}`).slice(0, 120);
}

export function buildVisitClosureId(consultationId: string): string {
  return sanitizeVisitClosureDocId(`vc_${consultationId}`);
}

export function buildDischargeSummaryId(consultationId: string): string {
  return sanitizeVisitClosureDocId(`ds_${consultationId}`);
}

export function buildClosureReference(consultationId: string, visitDate?: string): string {
  const datePart = (visitDate || '').replace(/[^0-9]/g, '').slice(0, 8) || 'OPD';
  const suffix = consultationId.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase() || '001';
  return `VC-${datePart}-${suffix}`.slice(0, 64);
}

export function buildSummaryReference(consultationId: string, visitDate?: string): string {
  const datePart = (visitDate || '').replace(/[^0-9]/g, '').slice(0, 8) || 'OPD';
  const suffix = consultationId.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase() || '001';
  return `DS-${datePart}-${suffix}`.slice(0, 64);
}

export function canRolePerformVisitClosure(role?: StaffRole | null): boolean {
  return role === 'Doctor';
}

export function canRoleManageDischargeSummary(role?: StaffRole | null): boolean {
  return role === 'Doctor';
}

export function canRoleReconcileVisitBilling(role?: StaffRole | null): boolean {
  return role === 'Accountant' || role === 'Admin';
}

export function assertActorBranchAccess(
  actor: VisitClosureActor | null | undefined,
  recordBranchId?: string | null
): string {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for branch-protected visit workflows.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: only active clinic staff accounts may perform this action.');
  }
  const branchId = resolveRecordBranchId(recordBranchId);
  if (!canStaffAccessBranch(actor, branchId)) {
    throw new Error(
      `Branch isolation denied: staff member ${actor.name} (${actor.role}) is not authorized for branch ${branchId}.`
    );
  }
  return branchId;
}

export function assertDoctorCanPerformClinicalClosure(
  actor: VisitClosureActor | null | undefined,
  branchId?: string | null
): string {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for clinical visit closure.');
  }
  if (!canRolePerformVisitClosure(actor.role)) {
    throw new Error(
      'Access denied: only an authorized Doctor can finalize visit closure or sign discharge summaries.'
    );
  }
  return assertActorBranchAccess(actor, branchId);
}

export function assertAccountantOrAdminCanReconcileBilling(
  actor: VisitClosureActor | null | undefined,
  branchId?: string | null
): string {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for billing discrepancy resolution.');
  }
  if (!canRoleReconcileVisitBilling(actor.role)) {
    throw new Error(
      'Access denied: only an Accountant or Clinic Admin may resolve visit billing discrepancies.'
    );
  }
  return assertActorBranchAccess(actor, branchId);
}

export function assertPatientOwnRecord(
  recordPatientId: string | undefined,
  linkedPatientDocId: string | undefined,
  linkedPatientCode?: string
): void {
  if (!linkedPatientDocId || !recordPatientId) {
    throw new Error('Access denied: patient record ownership cannot be verified.');
  }
  if (!isRecordOwnedByPatient(recordPatientId, linkedPatientDocId, linkedPatientCode)) {
    throw new Error('Access denied: requested record does not belong to the authenticated patient.');
  }
}

export function evaluateVisitDocumentationCheck(
  consultation?: Pick<
    Consultation,
    'chiefComplaints' | 'diagnosis' | 'clinicalNotes' | 'doctorName'
  > | null
): VisitClosureDocumentationCheck {
  if (!consultation) {
    return {
      complete: false,
      hasChiefComplaints: false,
      hasDiagnosis: false,
      hasClinicalNotes: false,
      hasDoctorIdentity: false,
      missingFields: ['Consultation record'],
    };
  }

  const hasChiefComplaints = Boolean((consultation.chiefComplaints || '').trim());
  const hasDiagnosis = Boolean((consultation.diagnosis || '').trim());
  const hasClinicalNotes = Boolean((consultation.clinicalNotes || '').trim());
  const hasDoctorIdentity = Boolean((consultation.doctorName || '').trim());

  const missingFields: string[] = [];
  if (!hasChiefComplaints) missingFields.push('Chief complaints');
  if (!hasDiagnosis) missingFields.push('Clinical diagnosis');
  if (!hasClinicalNotes) missingFields.push('Clinical notes');
  if (!hasDoctorIdentity) missingFields.push('Attending doctor identity');

  return {
    complete: missingFields.length === 0,
    hasChiefComplaints,
    hasDiagnosis,
    hasClinicalNotes,
    hasDoctorIdentity,
    missingFields,
  };
}

export function aggregateVisitPrescriptionStatus(params: {
  consultation: Consultation;
  prescriptions: PrescriptionRecord[];
  dispensings: DispensingRecord[];
}): VisitPrescriptionStatusSummary {
  const { consultation, prescriptions, dispensings } = params;
  const linkedPrescriptions = prescriptions.filter(
    (rx) => rx.consultationId === consultation.id || rx.visitId === consultation.id
  );
  const rxItems =
    consultation.prescriptions && consultation.prescriptions.length > 0
      ? consultation.prescriptions
      : linkedPrescriptions.flatMap((rx) => rx.items || []);

  if (rxItems.length === 0) {
    return {
      prescriptionStatus: 'No Rx',
      prescriptionCount: 0,
      dispensingStatus: 'Not Required',
      pendingMedicineItems: [],
      dispensedMedicineItems: [],
    };
  }

  const primaryRx = linkedPrescriptions[0];
  const prescriptionStatus =
    consultation.prescriptionStatus || primaryRx?.prescriptionStatus || 'Draft';

  const dispensedQtyByKey: Record<string, number> = {
    ...(primaryRx?.dispensedQtyByItem || {}),
    ...(consultation.dispensedQtyByItem || {}),
  };

  // Also include active pharmacy dispensings linked to this consultation if item counts aren't pre-populated
  const activeDispensings = dispensings.filter(
    (d) =>
      d.status !== 'Reversed' &&
      (d.consultationId === consultation.id ||
        (primaryRx && d.prescriptionId === primaryRx.id))
  );
  if (Object.keys(dispensedQtyByKey).length === 0 && activeDispensings.length > 0) {
    for (const disp of activeDispensings) {
      for (const item of disp.items || []) {
        const idxKey =
          item.prescriptionItemIndex !== undefined
            ? String(item.prescriptionItemIndex)
            : item.medicineName.trim().toLowerCase();
        const qty = Number(item.dispensedQty ?? item.quantity ?? 0);
        if (qty > 0) {
          dispensedQtyByKey[idxKey] = (dispensedQtyByKey[idxKey] || 0) + qty;
        }
      }
    }
  }

  const pendingMedicineItems: string[] = [];
  const dispensedMedicineItems: string[] = [];

  rxItems.forEach((item, idx) => {
    const prescribedQty = Math.max(1, Number(item.quantity || 1));
    const idxQty = Number(dispensedQtyByKey[String(idx)] || 0);
    const nameQty = Number(dispensedQtyByKey[item.medicineName.trim().toLowerCase()] || 0);
    const dispensedQty = Math.max(idxQty, nameQty);
    if (dispensedQty >= prescribedQty) {
      dispensedMedicineItems.push(item.medicineName);
    } else {
      pendingMedicineItems.push(item.medicineName);
    }
  });

  let dispensingStatus: RxDispensingStatus =
    consultation.dispensingStatus || primaryRx?.dispensingStatus || 'Pending';

  if (dispensedMedicineItems.length === rxItems.length && rxItems.length > 0) {
    dispensingStatus = 'Fully Dispensed';
  } else if (dispensedMedicineItems.length > 0 || activeDispensings.length > 0) {
    dispensingStatus = 'Partially Dispensed';
  } else if (!consultation.dispensingStatus && !primaryRx?.dispensingStatus) {
    dispensingStatus = 'Pending';
  }

  return {
    prescriptionStatus,
    prescriptionCount: rxItems.length,
    dispensingStatus,
    pendingMedicineItems,
    dispensedMedicineItems,
  };
}

export function aggregateVisitInvestigationStatus(params: {
  consultationId: string;
  diagnosticOrders: DiagnosticOrder[];
  diagnosticResults: DiagnosticResultRecord[];
  imagingOrders: ImagingOrder[];
  imagingReports: ImagingReportRecord[];
}): VisitInvestigationStatusSummary {
  const {
    consultationId,
    diagnosticOrders,
    diagnosticResults,
    imagingOrders,
    imagingReports,
  } = params;

  const visitLabOrders = diagnosticOrders.filter((o) => o.consultationId === consultationId);
  const visitImagingOrders = imagingOrders.filter((o) => o.consultationId === consultationId);

  const items: VisitInvestigationItemStatus[] = [];
  let verifiedLabCount = 0;
  let pendingLabCount = 0;
  let verifiedRadiologyCount = 0;
  let pendingRadiologyCount = 0;

  for (const order of visitLabOrders) {
    if (order.status === 'Cancelled') {
      items.push({
        kind: 'Laboratory',
        orderId: order.id,
        orderNumber: order.orderNumber,
        orderStatus: order.status,
        verificationStatus: 'Cancelled',
        releasedToPatient: false,
        summaryText: `${order.tests.map((t) => t.testName).join(', ') || 'Lab tests'} — Order Cancelled`,
      });
      continue;
    }

    const result = diagnosticResults.find((r) => r.orderId === order.id);
    const isVerified = Boolean(result && result.verificationStatus === 'Verified');
    const testNames = order.tests.map((t) => t.testName).join(', ') || 'Diagnostic Lab Panel';

    if (isVerified && result) {
      verifiedLabCount += 1;
      items.push({
        kind: 'Laboratory',
        orderId: order.id,
        orderNumber: order.orderNumber,
        orderStatus: order.status,
        verificationStatus: 'Verified',
        releasedToPatient: Boolean(result.releasedToPatient),
        summaryText: `${testNames} — Verified (${result.reportNumber})`,
      });
    } else {
      pendingLabCount += 1;
      items.push({
        kind: 'Laboratory',
        orderId: order.id,
        orderNumber: order.orderNumber,
        orderStatus: order.status,
        verificationStatus: 'Pending Verification — Not Final',
        releasedToPatient: false,
        summaryText: `${testNames} — Pending Verification — Not Final`,
      });
    }
  }

  for (const order of visitImagingOrders) {
    if (order.status === 'Cancelled') {
      items.push({
        kind: 'Radiology',
        orderId: order.id,
        orderNumber: order.orderNumber,
        orderStatus: order.status,
        verificationStatus: 'Cancelled',
        releasedToPatient: false,
        summaryText: `${order.studies.map((s) => s.testName).join(', ') || 'Imaging study'} — Order Cancelled`,
      });
      continue;
    }

    const report = imagingReports.find((r) => r.orderId === order.id);
    const isVerified = Boolean(report && report.verificationStatus === 'Verified');
    const studyNames = order.studies.map((s) => s.testName).join(', ') || 'Imaging Study';

    if (isVerified && report) {
      verifiedRadiologyCount += 1;
      items.push({
        kind: 'Radiology',
        orderId: order.id,
        orderNumber: order.orderNumber,
        orderStatus: order.status,
        verificationStatus: 'Verified',
        releasedToPatient: Boolean(report.releasedToPatient),
        summaryText: `${studyNames} — Verified (${report.reportNumber})`,
      });
    } else {
      pendingRadiologyCount += 1;
      items.push({
        kind: 'Radiology',
        orderId: order.id,
        orderNumber: order.orderNumber,
        orderStatus: order.status,
        verificationStatus: 'Pending Verification — Not Final',
        releasedToPatient: false,
        summaryText: `${studyNames} — Pending Verification — Not Final`,
      });
    }
  }

  const activeLabCount = visitLabOrders.filter((o) => o.status !== 'Cancelled').length;
  const activeImgCount = visitImagingOrders.filter((o) => o.status !== 'Cancelled').length;

  return {
    labOrdersCount: activeLabCount,
    verifiedLabCount,
    pendingLabCount,
    radiologyOrdersCount: activeImgCount,
    verifiedRadiologyCount,
    pendingRadiologyCount,
    allCompletedAndVerified: pendingLabCount === 0 && pendingRadiologyCount === 0,
    items,
  };
}

function allocateInvoiceGrossCategoriesPaise(inv: Invoice): {
  consultationPaise: number;
  medicinePaise: number;
  laboratoryPaise: number;
  radiologyPaise: number;
  procedurePaise: number;
} {
  const targetPaise = Math.max(0, toPaise(inv.grandTotal));
  if (targetPaise === 0) {
    return {
      consultationPaise: 0,
      medicinePaise: 0,
      laboratoryPaise: 0,
      radiologyPaise: 0,
      procedurePaise: 0,
    };
  }

  const consultWeight = Math.max(0, toPaise(inv.consultationFee));
  const itemsWeight = Math.max(0, sumPaise((inv.items || []).map((i) => i.total)));
  const taxPaise = Math.max(0, toPaise(inv.taxAmount));
  const serviceFeePaise = Math.max(0, toPaise(inv.serviceFee));

  const isImaging =
    inv.type === 'imaging_only' ||
    inv.type === 'consultation_plus_imaging' ||
    Boolean(inv.imagingOrderId);
  const isLab =
    !isImaging &&
    (inv.type === 'diagnostic_only' ||
      Boolean(inv.diagnosticOrderId) ||
      inv.serviceCategory === 'Diagnostic/Service Charges');
  const isProcedure =
    !isImaging &&
    !isLab &&
    (inv.type === 'procedure_service' ||
      inv.type === 'vaccination_service' ||
      Boolean(inv.vaccinationRecordId) ||
      inv.serviceCategory === 'Procedures');

  const medicineWeight =
    itemsWeight +
    (!isImaging && !isLab && inv.type !== 'consultation_only' && inv.type !== 'procedure_service'
      ? taxPaise
      : 0);
  const laboratoryWeight = isLab ? serviceFeePaise + taxPaise : 0;
  const radiologyWeight = isImaging ? serviceFeePaise + taxPaise : 0;
  const procedureWeight =
    isProcedure
      ? serviceFeePaise + (inv.type === 'procedure_service' ? taxPaise : 0)
      : !isImaging && !isLab && serviceFeePaise > 0
        ? serviceFeePaise
        : 0;

  const weights = [
    consultWeight,
    medicineWeight,
    laboratoryWeight,
    radiologyWeight,
    procedureWeight,
  ];
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  if (totalWeight <= 0) {
    // Fallback cleanly by invoice type
    if (isImaging) {
      return {
        consultationPaise: 0,
        medicinePaise: 0,
        laboratoryPaise: 0,
        radiologyPaise: targetPaise,
        procedurePaise: 0,
      };
    }
    if (isLab) {
      return {
        consultationPaise: 0,
        medicinePaise: 0,
        laboratoryPaise: targetPaise,
        radiologyPaise: 0,
        procedurePaise: 0,
      };
    }
    if (isProcedure) {
      return {
        consultationPaise: 0,
        medicinePaise: 0,
        laboratoryPaise: 0,
        radiologyPaise: 0,
        procedurePaise: targetPaise,
      };
    }
    if (inv.type === 'medicine_only') {
      return {
        consultationPaise: 0,
        medicinePaise: targetPaise,
        laboratoryPaise: 0,
        radiologyPaise: 0,
        procedurePaise: 0,
      };
    }
    return {
      consultationPaise: targetPaise,
      medicinePaise: 0,
      laboratoryPaise: 0,
      radiologyPaise: 0,
      procedurePaise: 0,
    };
  }

  const allocated = weights.map((w) => Math.floor((targetPaise * w) / totalWeight));
  const remainder = targetPaise - allocated.reduce((a, b) => a + b, 0);
  let maxIdx = 0;
  for (let i = 1; i < weights.length; i++) {
    if (weights[i] > weights[maxIdx]) maxIdx = i;
  }
  allocated[maxIdx] += remainder;

  return {
    consultationPaise: allocated[0],
    medicinePaise: allocated[1],
    laboratoryPaise: allocated[2],
    radiologyPaise: allocated[3],
    procedurePaise: allocated[4],
  };
}

export function reconcileVisitBillingPaise(params: {
  consultation: Consultation;
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  diagnosticOrders: DiagnosticOrder[];
  imagingOrders: ImagingOrder[];
  prescriptions: PrescriptionRecord[];
  dispensings: DispensingRecord[];
  existingBillingSummary?: VisitBillingReconciliationSummary | null;
}): VisitBillingReconciliationSummary {
  const {
    consultation,
    invoices,
    payments,
    refunds,
    diagnosticOrders,
    imagingOrders,
    prescriptions,
    dispensings,
    existingBillingSummary,
  } = params;

  const visitRxIds = new Set(
    prescriptions
      .filter((rx) => rx.consultationId === consultation.id || rx.visitId === consultation.id)
      .map((rx) => rx.id)
  );
  visitRxIds.add(consultation.id);

  const visitDispIds = new Set(
    dispensings
      .filter(
        (d) =>
          d.consultationId === consultation.id ||
          (d.prescriptionId && visitRxIds.has(d.prescriptionId))
      )
      .map((d) => d.id)
  );
  const visitLabIds = new Set(
    diagnosticOrders
      .filter((o) => o.consultationId === consultation.id)
      .map((o) => o.id)
  );
  const visitImgIds = new Set(
    imagingOrders
      .filter((o) => o.consultationId === consultation.id)
      .map((o) => o.id)
  );

  const linkedActiveInvoices = invoices.filter((inv) => {
    if (isCancelledInvoice(inv)) return false;
    if (inv.consultationId === consultation.id) return true;
    if (inv.prescriptionId && visitRxIds.has(inv.prescriptionId)) return true;
    if (inv.dispensingId && visitDispIds.has(inv.dispensingId)) return true;
    if (inv.diagnosticOrderId && visitLabIds.has(inv.diagnosticOrderId)) return true;
    if (inv.imagingOrderId && visitImgIds.has(inv.imagingOrderId)) return true;
    return false;
  });

  // Duplicate detection without auto-mutating invoices
  const duplicateInvoiceWarnings: string[] = [];
  const checkDuplicateRef = (
    keyName: string,
    getKey: (inv: Invoice) => string | undefined
  ) => {
    const seen = new Map<string, string[]>();
    for (const inv of linkedActiveInvoices) {
      const k = getKey(inv);
      if (!k) continue;
      const list = seen.get(k) || [];
      list.push(inv.invoiceNumber || inv.id);
      seen.set(k, list);
    }
    seen.forEach((nums, refId) => {
      if (nums.length > 1) {
        duplicateInvoiceWarnings.push(
          `Multiple active invoices (${nums.join(', ')}) reference ${keyName} ${refId}.`
        );
      }
    });
  };

  checkDuplicateRef('diagnostic order', (i) => i.diagnosticOrderId);
  checkDuplicateRef('imaging order', (i) => i.imagingOrderId);
  checkDuplicateRef('dispensing', (i) => i.dispensingId);

  const consultOnlyInvoices = linkedActiveInvoices.filter(
    (i) => i.type === 'consultation_only'
  );
  if (consultOnlyInvoices.length > 1) {
    duplicateInvoiceWarnings.push(
      `Multiple active consultation-only invoices (${consultOnlyInvoices
        .map((i) => i.invoiceNumber || i.id)
        .join(', ')}) linked to consultation ${consultation.id}.`
    );
  }

  let consultationPaise = 0;
  let medicinePaise = 0;
  let laboratoryPaise = 0;
  let radiologyPaise = 0;
  let procedurePaise = 0;
  let grossBilledPaise = 0;
  let paymentsReceivedPaise = 0;

  const seenInvoiceIds = new Set<string>();
  const linkedInvoiceIds: string[] = [];
  const linkedInvoiceNumbers: string[] = [];

  for (const inv of linkedActiveInvoices) {
    if (seenInvoiceIds.has(inv.id)) continue;
    seenInvoiceIds.add(inv.id);
    linkedInvoiceIds.push(inv.id);
    linkedInvoiceNumbers.push(inv.invoiceNumber || inv.id);

    const cat = allocateInvoiceGrossCategoriesPaise(inv);
    consultationPaise += cat.consultationPaise;
    medicinePaise += cat.medicinePaise;
    laboratoryPaise += cat.laboratoryPaise;
    radiologyPaise += cat.radiologyPaise;
    procedurePaise += cat.procedurePaise;
    grossBilledPaise += Math.max(0, toPaise(inv.grandTotal));
    paymentsReceivedPaise += getInvoicePaidPaise(inv, payments);
  }

  // Deduplicate refunds for linked invoices
  const seenRefundIds = new Set<string>();
  let approvedRefundsPaise = 0;
  let pendingRefundsPaise = 0;
  for (const ref of refunds) {
    if (seenRefundIds.has(ref.id)) continue;
    seenRefundIds.add(ref.id);
    if (!seenInvoiceIds.has(ref.invoiceId)) continue;
    if (ref.status === 'Approved') {
      approvedRefundsPaise += Math.max(0, toPaise(ref.amount));
    } else if (ref.status === 'Pending') {
      pendingRefundsPaise += Math.max(0, toPaise(ref.amount));
    }
  }

  // Verify successful payment sums against overpayments/refund mismatches
  const seenPaymentIds = new Set<string>();
  let verifiedPaymentEventsPaise = 0;
  for (const p of payments) {
    if (seenPaymentIds.has(p.id)) continue;
    seenPaymentIds.add(p.id);
    if (seenInvoiceIds.has(p.invoiceId) && isSuccessfulPayment(p)) {
      verifiedPaymentEventsPaise += toPaise(p.amount);
    }
  }

  const discrepancyReasons: string[] = [...duplicateInvoiceWarnings];
  if (approvedRefundsPaise > paymentsReceivedPaise && paymentsReceivedPaise >= 0) {
    discrepancyReasons.push(
      'Approved refund amount exceeds payments recorded against visit invoices.'
    );
  }
  if (paymentsReceivedPaise > grossBilledPaise && grossBilledPaise > 0) {
    discrepancyReasons.push(
      'Recorded payments exceed gross billed amount on linked visit invoices.'
    );
  }
  if (verifiedPaymentEventsPaise > grossBilledPaise && verifiedPaymentEventsPaise !== paymentsReceivedPaise) {
    discrepancyReasons.push(
      'Payment transaction sum does not reconcile cleanly with invoice ledger.'
    );
  }

  const netCollectedPaise = Math.max(0, paymentsReceivedPaise - approvedRefundsPaise);
  const outstandingBalancePaise = Math.max(0, grossBilledPaise - paymentsReceivedPaise);

  const alreadyResolvedForSameNotes = Boolean(
    existingBillingSummary?.resolvedByUid &&
      existingBillingSummary.resolutionNotes &&
      existingBillingSummary.discrepancyNotes === discrepancyReasons.join(' | ')
  );

  const hasDiscrepancy = discrepancyReasons.length > 0 && !alreadyResolvedForSameNotes;

  let reconciliationStatus: VisitBillingReconciliationSummary['reconciliationStatus'] =
    'No Charges Recorded';

  if (hasDiscrepancy) {
    reconciliationStatus = 'Discrepancy Flagged';
  } else if (alreadyResolvedForSameNotes) {
    reconciliationStatus = 'Discrepancy Resolved';
  } else if (pendingRefundsPaise > 0) {
    reconciliationStatus = 'Refund Pending';
  } else if (linkedInvoiceIds.length === 0) {
    reconciliationStatus = 'No Charges Recorded';
  } else if (outstandingBalancePaise > 0) {
    reconciliationStatus = 'Balance Due';
  } else {
    reconciliationStatus = 'Settled';
  }

  return {
    consultationPaise,
    medicinePaise,
    laboratoryPaise,
    radiologyPaise,
    procedurePaise,
    grossBilledPaise,
    paymentsReceivedPaise,
    approvedRefundsPaise,
    pendingRefundsPaise,
    netCollectedPaise,
    outstandingBalancePaise,
    linkedInvoiceIds,
    linkedInvoiceNumbers,
    duplicateInvoiceWarnings,
    reconciliationStatus,
    hasDiscrepancy,
    ...(discrepancyReasons.length > 0
      ? { discrepancyNotes: discrepancyReasons.join(' | ') }
      : {}),
    ...(alreadyResolvedForSameNotes && existingBillingSummary
      ? {
          discrepancyFlaggedAt: existingBillingSummary.discrepancyFlaggedAt,
          discrepancyFlaggedByUid: existingBillingSummary.discrepancyFlaggedByUid,
          discrepancyFlaggedByName: existingBillingSummary.discrepancyFlaggedByName,
          resolvedByUid: existingBillingSummary.resolvedByUid,
          resolvedByName: existingBillingSummary.resolvedByName,
          resolvedByRole: existingBillingSummary.resolvedByRole,
          resolvedAtUtc: existingBillingSummary.resolvedAtUtc,
          resolutionNotes: existingBillingSummary.resolutionNotes,
        }
      : {}),
  };
}

export function evaluateVisitFollowUpSummary(params: {
  consultationId: string;
  followUps: FollowUpRecommendation[];
  todayIso?: string;
}): VisitFollowUpSummary {
  const { consultationId, followUps } = params;
  const linked = followUps.filter((f) => f.consultationId === consultationId);
  if (linked.length === 0) {
    return {
      hasFollowUpRecommendation: false,
      followUpIds: [],
      statusSummary: 'Not Recommended',
      doctorApproved: false,
    };
  }

  const primary = linked[0];
  let statusSummary: VisitFollowUpSummary['statusSummary'] = 'Pending Scheduling';
  if (linked.some((f) => f.status === 'Completed')) {
    statusSummary = 'Completed';
  } else if (linked.some((f) => f.status === 'Scheduled')) {
    statusSummary = 'Scheduled';
  } else if (linked.every((f) => f.status === 'Cancelled')) {
    statusSummary = 'Cancelled';
  } else {
    statusSummary = 'Pending Scheduling';
  }

  return {
    hasFollowUpRecommendation: true,
    followUpIds: linked.map((f) => f.id),
    recommendedDate: primary.recommendedDate,
    department: primary.department,
    statusSummary,
    doctorApproved: linked.some((f) => f.doctorApproved === true),
  };
}

export function evaluateVisitClosureReadiness(params: {
  actor?: VisitClosureActor | null;
  consultation: Consultation;
  patient?: Patient | null;
  prescriptions: PrescriptionRecord[];
  dispensings: DispensingRecord[];
  diagnosticOrders: DiagnosticOrder[];
  diagnosticResults: DiagnosticResultRecord[];
  imagingOrders: ImagingOrder[];
  imagingReports: ImagingReportRecord[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  followUps: FollowUpRecommendation[];
  dischargeSummary?: DischargeSummaryRecord | null;
  existingClosure?: VisitClosureRecord | null;
}): VisitClosureReadinessReport {
  const {
    actor,
    consultation,
    patient,
    prescriptions,
    dispensings,
    diagnosticOrders,
    diagnosticResults,
    imagingOrders,
    imagingReports,
    invoices,
    payments,
    refunds,
    followUps,
    dischargeSummary,
    existingClosure,
  } = params;

  const branchId = resolveRecordBranchId(consultation.branchId || patient?.branchId);
  const documentationCheck = evaluateVisitDocumentationCheck(consultation);
  const prescriptionSummary = aggregateVisitPrescriptionStatus({
    consultation,
    prescriptions,
    dispensings,
  });
  const investigationSummary = aggregateVisitInvestigationStatus({
    consultationId: consultation.id,
    diagnosticOrders,
    diagnosticResults,
    imagingOrders,
    imagingReports,
  });
  const billingSummary = reconcileVisitBillingPaise({
    consultation,
    invoices,
    payments,
    refunds,
    diagnosticOrders,
    imagingOrders,
    prescriptions,
    dispensings,
    existingBillingSummary: existingClosure?.billingSummary || null,
  });
  const followUpSummary = evaluateVisitFollowUpSummary({
    consultationId: consultation.id,
    followUps,
  });

  const blockingReasons: string[] = [];

  if (actor) {
    if (!canRolePerformVisitClosure(actor.role)) {
      blockingReasons.push('Only an authorized Doctor may finalize visit closure.');
    } else if (actor.status && actor.status !== 'active') {
      blockingReasons.push('Actor account is not active.');
    } else if (!canStaffAccessBranch(actor, branchId)) {
      blockingReasons.push(
        `Doctor does not have branch authorization for ${branchId}.`
      );
    }
  }

  if (patient && patient.status === 'Archived') {
    blockingReasons.push(`Patient record ${patient.name} is archived.`);
  }

  if (!documentationCheck.complete) {
    blockingReasons.push(
      `Mandatory clinical documentation incomplete: ${documentationCheck.missingFields.join(', ')}.`
    );
  }

  const pendingNonCriticalItems: string[] = [];

  if (prescriptionSummary.prescriptionStatus === 'Draft') {
    pendingNonCriticalItems.push('Prescription remains in Draft (not yet Doctor-approved)');
  }
  if (
    prescriptionSummary.dispensingStatus === 'Pending' ||
    prescriptionSummary.dispensingStatus === 'Partially Dispensed'
  ) {
    pendingNonCriticalItems.push(
      `Pharmacy dispensing is ${prescriptionSummary.dispensingStatus}`
    );
  }
  if (investigationSummary.pendingLabCount > 0) {
    pendingNonCriticalItems.push(
      `${investigationSummary.pendingLabCount} laboratory order(s) pending verification`
    );
  }
  if (investigationSummary.pendingRadiologyCount > 0) {
    pendingNonCriticalItems.push(
      `${investigationSummary.pendingRadiologyCount} radiology order(s) pending verification`
    );
  }
  if (billingSummary.outstandingBalancePaise > 0) {
    pendingNonCriticalItems.push('Patient billing balance remains open');
  }
  if (billingSummary.pendingRefundsPaise > 0) {
    pendingNonCriticalItems.push('Pending billing refund review');
  }
  if (billingSummary.hasDiscrepancy) {
    pendingNonCriticalItems.push('Billing discrepancy flagged for Accountant/Admin review');
  }
  if (followUpSummary.statusSummary === 'Pending Scheduling') {
    pendingNonCriticalItems.push('Doctor-recommended follow-up not yet scheduled');
  }
  if (!dischargeSummary || dischargeSummary.status === 'Draft') {
    pendingNonCriticalItems.push(
      dischargeSummary
        ? 'Discharge summary remains in Draft'
        : 'Discharge summary not yet created'
    );
  }

  return {
    consultationId: consultation.id,
    branchId,
    documentationCheck,
    prescriptionSummary,
    investigationSummary,
    billingSummary,
    followUpSummary,
    pendingNonCriticalItems,
    blockingReasons,
    canCloseImmediately:
      blockingReasons.length === 0 && pendingNonCriticalItems.length === 0,
    requiresJustification:
      blockingReasons.length === 0 && pendingNonCriticalItems.length > 0,
  };
}

export function buildVisitClosureRecord(params: {
  actor: VisitClosureActor;
  consultation: Consultation;
  patient: Patient;
  prescriptions: PrescriptionRecord[];
  dispensings: DispensingRecord[];
  diagnosticOrders: DiagnosticOrder[];
  diagnosticResults: DiagnosticResultRecord[];
  imagingOrders: ImagingOrder[];
  imagingReports: ImagingReportRecord[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  followUps: FollowUpRecommendation[];
  dischargeSummary?: DischargeSummaryRecord | null;
  existingClosure?: VisitClosureRecord | null;
  pendingNonCriticalJustification?: string;
  idempotencyKey?: string;
  nowIso?: string;
}): VisitClosureRecord {
  const {
    actor,
    consultation,
    patient,
    existingClosure,
    pendingNonCriticalJustification,
    idempotencyKey,
  } = params;

  const branchId = assertDoctorCanPerformClinicalClosure(
    actor,
    consultation.branchId || patient.branchId
  );

  if (!isRecordOwnedByPatient(consultation.patientId, patient.id, patient.patientId)) {
    throw new Error(
      'Visit closure integrity error: consultation does not match linked patient record.'
    );
  }

  if (existingClosure && existingClosure.status === 'Closed') {
    if (
      idempotencyKey &&
      existingClosure.idempotencyKey &&
      existingClosure.idempotencyKey === idempotencyKey.trim()
    ) {
      return existingClosure;
    }
    throw new Error(
      `Visit ${existingClosure.closureReference} is already closed (${existingClosure.closedAtUtc || ''}).`
    );
  }

  const readiness = evaluateVisitClosureReadiness({
    actor,
    consultation,
    patient,
    prescriptions: params.prescriptions,
    dispensings: params.dispensings,
    diagnosticOrders: params.diagnosticOrders,
    diagnosticResults: params.diagnosticResults,
    imagingOrders: params.imagingOrders,
    imagingReports: params.imagingReports,
    invoices: params.invoices,
    payments: params.payments,
    refunds: params.refunds,
    followUps: params.followUps,
    dischargeSummary: params.dischargeSummary,
    existingClosure,
  });

  if (readiness.blockingReasons.length > 0) {
    throw new Error(readiness.blockingReasons[0]);
  }

  const cleanJustification = (pendingNonCriticalJustification || '').trim();
  if (readiness.pendingNonCriticalItems.length > 0 && cleanJustification.length < 5) {
    throw new Error(
      'Doctor justification (at least 5 characters) is required when closing a visit with pending non-critical items.'
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const closureId = existingClosure?.id || buildVisitClosureId(consultation.id);
  const closureReference =
    existingClosure?.closureReference ||
    buildClosureReference(consultation.id, consultation.date);

  const auditEntry: VisitClosureAuditEntry = {
    id: `vca_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    action: 'Visit Closed',
    timestampUtc: nowIso,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    ...(cleanJustification
      ? {
          notes: `Closed with pending items justified by Dr. ${actor.name}: ${cleanJustification}`.slice(
            0,
            400
          ),
        }
      : { notes: `All clinical and visit checks verified by Dr. ${actor.name}.` }),
  };

  const billingSummary: VisitBillingReconciliationSummary = {
    ...readiness.billingSummary,
    ...(readiness.billingSummary.hasDiscrepancy &&
    !readiness.billingSummary.discrepancyFlaggedAt
      ? {
          discrepancyFlaggedAt: nowIso,
          discrepancyFlaggedByUid: actor.uid,
          discrepancyFlaggedByName: actor.name,
        }
      : {}),
  };

  return {
    id: closureId,
    closureReference,
    consultationId: consultation.id,
    ...(consultation.appointmentId
      ? { appointmentId: consultation.appointmentId }
      : {}),
    patientId: patient.id,
    ...(patient.patientId ? { patientCode: patient.patientId } : {}),
    patientName: patient.name,
    ...(consultation.doctorId ? { doctorId: consultation.doctorId } : {}),
    doctorName: consultation.doctorName,
    branchId,
    visitDate: consultation.date,
    status: 'Closed',
    documentationCheck: readiness.documentationCheck,
    prescriptionSummary: readiness.prescriptionSummary,
    investigationSummary: readiness.investigationSummary,
    billingSummary,
    followUpSummary: readiness.followUpSummary,
    ...(params.dischargeSummary
      ? {
          dischargeSummaryId: params.dischargeSummary.id,
          dischargeSummaryStatus: params.dischargeSummary.status,
        }
      : { dischargeSummaryStatus: 'Not Created' }),
    pendingNonCriticalItems: readiness.pendingNonCriticalItems,
    ...(cleanJustification
      ? { pendingNonCriticalJustification: cleanJustification.slice(0, 1024) }
      : {}),
    closedAtUtc: nowIso,
    closedByUid: actor.uid,
    closedByName: actor.name,
    closedByRole: actor.role,
    ...(idempotencyKey ? { idempotencyKey: idempotencyKey.trim().slice(0, 128) } : {}),
    auditTrail: [...(existingClosure?.auditTrail || []), auditEntry],
    createdAt: existingClosure?.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

export function resolveVisitBillingDiscrepancy(params: {
  actor: VisitClosureActor;
  closure: VisitClosureRecord;
  resolutionNotes: string;
  nowIso?: string;
}): VisitClosureRecord {
  const { actor, closure, resolutionNotes } = params;
  assertAccountantOrAdminCanReconcileBilling(actor, closure.branchId);

  const cleanNotes = resolutionNotes.trim();
  if (cleanNotes.length < 5) {
    throw new Error(
      'Resolution notes (at least 5 characters) are required to resolve a billing discrepancy.'
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const auditEntry: VisitClosureAuditEntry = {
    id: `vca_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    action: 'Billing Discrepancy Resolved',
    timestampUtc: nowIso,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: cleanNotes.slice(0, 400),
  };

  return {
    ...closure,
    billingSummary: {
      ...closure.billingSummary,
      hasDiscrepancy: false,
      reconciliationStatus:
        closure.billingSummary.outstandingBalancePaise > 0
          ? 'Balance Due'
          : 'Discrepancy Resolved',
      resolvedByUid: actor.uid,
      resolvedByName: actor.name,
      resolvedByRole: actor.role,
      resolvedAtUtc: nowIso,
      resolutionNotes: cleanNotes.slice(0, 500),
    },
    auditTrail: [...(closure.auditTrail || []), auditEntry],
    updatedAt: nowIso,
  };
}

export function buildDischargeSummaryInvestigationItems(params: {
  consultationId: string;
  diagnosticOrders: DiagnosticOrder[];
  diagnosticResults: DiagnosticResultRecord[];
  imagingOrders: ImagingOrder[];
  imagingReports: ImagingReportRecord[];
}): DischargeSummaryInvestigationItem[] {
  const {
    consultationId,
    diagnosticOrders,
    diagnosticResults,
    imagingOrders,
    imagingReports,
  } = params;

  const items: DischargeSummaryInvestigationItem[] = [];

  for (const order of diagnosticOrders.filter(
    (o) => o.consultationId === consultationId && o.status !== 'Cancelled'
  )) {
    const result = diagnosticResults.find((r) => r.orderId === order.id);
    const names = order.tests.map((t) => t.testName).join(', ') || 'Laboratory Test';
    if (result && result.verificationStatus === 'Verified') {
      const valueText = (result.entries || [])
        .map((e) => `${e.parameterName || e.testName}: ${e.value}${e.unit ? ` ${e.unit}` : ''}`)
        .join('; ');
      const verifiedSummary = [result.reportSummaryNotes || '', valueText]
        .filter(Boolean)
        .join(' — ')
        .slice(0, 500);
      items.push({
        kind: 'Laboratory',
        orderNumber: order.orderNumber,
        studyOrTestNames: names,
        verificationLabel: 'Verified Result',
        ...(verifiedSummary ? { verifiedSummary } : {}),
        ...(result.verifiedByName ? { verifiedByName: result.verifiedByName } : {}),
        ...(result.verifiedAt ? { verifiedAt: result.verifiedAt } : {}),
      });
    } else {
      // Strictly never expose unverified lab entries or draft text
      items.push({
        kind: 'Laboratory',
        orderNumber: order.orderNumber,
        studyOrTestNames: names,
        verificationLabel: 'Pending Verification — Not Final',
      });
    }
  }

  for (const order of imagingOrders.filter(
    (o) => o.consultationId === consultationId && o.status !== 'Cancelled'
  )) {
    const report = imagingReports.find((r) => r.orderId === order.id);
    const names = order.studies.map((s) => s.testName).join(', ') || 'Imaging Study';
    if (report && report.verificationStatus === 'Verified') {
      const verifiedSummary = (report.impression || report.findings || '').slice(0, 500);
      items.push({
        kind: 'Radiology',
        orderNumber: order.orderNumber,
        studyOrTestNames: names,
        verificationLabel: 'Verified Result',
        ...(verifiedSummary ? { verifiedSummary } : {}),
        ...(report.verifiedByName ? { verifiedByName: report.verifiedByName } : {}),
        ...(report.verifiedAt ? { verifiedAt: report.verifiedAt } : {}),
      });
    } else {
      // Strictly never expose unverified findings/impressions
      items.push({
        kind: 'Radiology',
        orderNumber: order.orderNumber,
        studyOrTestNames: names,
        verificationLabel: 'Pending Verification — Not Final',
      });
    }
  }

  return items;
}

export function buildApprovedRxSnapshot(
  consultation: Consultation,
  prescriptions: PrescriptionRecord[]
): DischargeSummaryApprovedRxSnapshot[] {
  const linkedRx = prescriptions.find(
    (rx) => rx.consultationId === consultation.id || rx.visitId === consultation.id
  );
  const status = consultation.prescriptionStatus || linkedRx?.prescriptionStatus;
  if (status !== 'Approved') {
    return [];
  }
  const items =
    consultation.prescriptions && consultation.prescriptions.length > 0
      ? consultation.prescriptions
      : linkedRx?.items || [];
  return items.map((it) => ({
    medicineName: it.medicineName,
    dosage: it.dosage,
    frequency: it.frequency,
    duration: it.duration,
    instructions: it.instructions || '',
  }));
}

export function saveDischargeSummaryDraft(params: {
  actor: VisitClosureActor;
  consultation: Consultation;
  patient: Patient;
  prescriptions: PrescriptionRecord[];
  diagnosticOrders: DiagnosticOrder[];
  diagnosticResults: DiagnosticResultRecord[];
  imagingOrders: ImagingOrder[];
  imagingReports: ImagingReportRecord[];
  followUps: FollowUpRecommendation[];
  existingSummary?: DischargeSummaryRecord | null;
  approvedDiagnosis: string;
  treatmentSummary: string;
  followUpInstructions: string;
  recommendedFollowUpDate?: string;
  followUpDepartment?: string;
  patientFacingNotes: string;
  visitClosureId?: string;
  nowIso?: string;
}): DischargeSummaryRecord {
  const { actor, consultation, patient, existingSummary } = params;
  const branchId = assertActorBranchAccess(
    actor,
    consultation.branchId || patient.branchId
  );

  if (!canRoleManageDischargeSummary(actor.role)) {
    throw new Error(
      'Access denied: only an authorized Doctor may author or edit discharge summaries.'
    );
  }
  if (patient.status === 'Archived') {
    throw new Error('Cannot author discharge summary for an archived patient.');
  }
  if (!isRecordOwnedByPatient(consultation.patientId, patient.id, patient.patientId)) {
    throw new Error(
      'Discharge summary integrity error: consultation does not belong to linked patient.'
    );
  }
  if (existingSummary && existingSummary.status === 'Approved') {
    throw new Error(
      'Signed discharge summaries are immutable and require a formal versioned amendment with reason.'
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const linkedFollowUp = params.followUps.find(
    (f) => f.consultationId === consultation.id && f.status !== 'Cancelled'
  );

  return {
    id: existingSummary?.id || buildDischargeSummaryId(consultation.id),
    summaryReference:
      existingSummary?.summaryReference ||
      buildSummaryReference(consultation.id, consultation.date),
    consultationId: consultation.id,
    ...(params.visitClosureId || existingSummary?.visitClosureId
      ? { visitClosureId: params.visitClosureId || existingSummary?.visitClosureId }
      : {}),
    ...(consultation.appointmentId
      ? { appointmentId: consultation.appointmentId }
      : {}),
    patientId: patient.id,
    ...(patient.patientId ? { patientCode: patient.patientId } : {}),
    patientName: patient.name,
    branchId,
    visitDate: consultation.date,
    ...(consultation.doctorId ? { doctorId: consultation.doctorId } : {}),
    doctorName: consultation.doctorName,
    status: 'Draft',
    approvedDiagnosis: params.approvedDiagnosis.trim().slice(0, 2000),
    treatmentSummary: params.treatmentSummary.trim().slice(0, 4000),
    approvedPrescriptions: buildApprovedRxSnapshot(consultation, params.prescriptions),
    investigationSummaries: buildDischargeSummaryInvestigationItems({
      consultationId: consultation.id,
      diagnosticOrders: params.diagnosticOrders,
      diagnosticResults: params.diagnosticResults,
      imagingOrders: params.imagingOrders,
      imagingReports: params.imagingReports,
    }),
    followUpInstructions: params.followUpInstructions.trim().slice(0, 2000),
    ...(params.recommendedFollowUpDate || linkedFollowUp?.recommendedDate
      ? {
          recommendedFollowUpDate:
            params.recommendedFollowUpDate || linkedFollowUp?.recommendedDate,
        }
      : {}),
    ...(params.followUpDepartment || linkedFollowUp?.department
      ? { followUpDepartment: params.followUpDepartment || linkedFollowUp?.department }
      : {}),
    patientFacingNotes: params.patientFacingNotes.trim().slice(0, 4000),
    versionNumber: existingSummary?.versionNumber || 1,
    revisionHistory: existingSummary?.revisionHistory || [],
    createdByUid: existingSummary?.createdByUid || actor.uid,
    createdByName: existingSummary?.createdByName || actor.name,
    createdByRole: existingSummary?.createdByRole || actor.role,
    createdAt: existingSummary?.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

export function approveDischargeSummary(params: {
  actor: VisitClosureActor;
  summary: DischargeSummaryRecord;
  nowIso?: string;
}): DischargeSummaryRecord {
  const { actor, summary } = params;
  assertActorBranchAccess(actor, summary.branchId);
  if (!canRoleManageDischargeSummary(actor.role)) {
    throw new Error(
      'Access denied: only an authorized Doctor may sign and approve a discharge summary.'
    );
  }
  if (summary.status === 'Approved') {
    throw new Error('Discharge summary is already signed and approved.');
  }
  if (!summary.approvedDiagnosis.trim()) {
    throw new Error('Approved diagnosis is required before signing a discharge summary.');
  }
  if (!summary.treatmentSummary.trim()) {
    throw new Error('Treatment summary is required before signing a discharge summary.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...summary,
    status: 'Approved',
    approvedByDoctorUid: actor.uid,
    approvedByDoctorName: actor.name,
    approvedAtUtc: nowIso,
    updatedAt: nowIso,
  };
}

export function amendDischargeSummary(params: {
  actor: VisitClosureActor;
  existingSummary: DischargeSummaryRecord;
  amendmentReason: string;
  approvedDiagnosis: string;
  treatmentSummary: string;
  followUpInstructions: string;
  patientFacingNotes: string;
  recommendedFollowUpDate?: string;
  followUpDepartment?: string;
  approvedPrescriptions?: DischargeSummaryApprovedRxSnapshot[];
  investigationSummaries?: DischargeSummaryInvestigationItem[];
  nowIso?: string;
}): DischargeSummaryRecord {
  const { actor, existingSummary, amendmentReason } = params;
  assertActorBranchAccess(actor, existingSummary.branchId);
  if (!canRoleManageDischargeSummary(actor.role)) {
    throw new Error(
      'Access denied: only an authorized Doctor may amend a signed discharge summary.'
    );
  }
  if (existingSummary.status !== 'Approved') {
    throw new Error('Only signed/approved discharge summaries require formal amendments.');
  }
  const cleanReason = amendmentReason.trim();
  if (cleanReason.length < 5) {
    throw new Error('Amendment reason (at least 5 characters) is required.');
  }
  const cleanDiagnosis = params.approvedDiagnosis.trim();
  const cleanTreatment = params.treatmentSummary.trim();
  if (!cleanDiagnosis || !cleanTreatment) {
    throw new Error(
      'Amended discharge summary must retain a non-empty approved diagnosis and treatment summary.'
    );
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const revisionEntry: DischargeSummaryRevisionEntry = {
    versionNumber: existingSummary.versionNumber,
    editedAtUtc: nowIso,
    editedByUid: actor.uid,
    editedByName: actor.name,
    editedByRole: actor.role,
    amendmentReason: cleanReason.slice(0, 500),
    previousStatus: existingSummary.status,
    previousApprovedDiagnosis: existingSummary.approvedDiagnosis,
    previousTreatmentSummary: existingSummary.treatmentSummary,
    previousFollowUpInstructions: existingSummary.followUpInstructions,
    previousPatientFacingNotes: existingSummary.patientFacingNotes,
  };

  return {
    ...existingSummary,
    approvedDiagnosis: cleanDiagnosis.slice(0, 2000),
    treatmentSummary: cleanTreatment.slice(0, 4000),
    followUpInstructions: params.followUpInstructions.trim().slice(0, 2000),
    patientFacingNotes: params.patientFacingNotes.trim().slice(0, 4000),
    ...(params.recommendedFollowUpDate
      ? { recommendedFollowUpDate: params.recommendedFollowUpDate }
      : {}),
    ...(params.followUpDepartment
      ? { followUpDepartment: params.followUpDepartment }
      : {}),
    ...(params.approvedPrescriptions
      ? { approvedPrescriptions: params.approvedPrescriptions }
      : {}),
    ...(params.investigationSummaries
      ? { investigationSummaries: params.investigationSummaries }
      : {}),
    versionNumber: existingSummary.versionNumber + 1,
    isAmended: true,
    revisionHistory: [...(existingSummary.revisionHistory || []), revisionEntry],
    lastAmendedByDoctorUid: actor.uid,
    lastAmendedByDoctorName: actor.name,
    lastAmendedAtUtc: nowIso,
    updatedAt: nowIso,
  };
}

export function computeVisitClosureDashboardMetrics(params: {
  consultations?: Consultation[] | null;
  visitClosures?: VisitClosureRecord[] | null;
  dischargeSummaries?: DischargeSummaryRecord[] | null;
  followUps?: FollowUpRecommendation[] | null;
  diagnosticOrders?: DiagnosticOrder[] | null;
  diagnosticResults?: DiagnosticResultRecord[] | null;
  imagingOrders?: ImagingOrder[] | null;
  imagingReports?: ImagingReportRecord[] | null;
  invoices?: Invoice[] | null;
  payments?: PaymentRecord[] | null;
  todayIso: string;
  branchId?: string;
  branches?: ClinicBranch[];
  unavailableSources?: string[];
}): VisitClosureDashboardMetrics {
  const {
    consultations,
    visitClosures,
    dischargeSummaries,
    followUps,
    diagnosticOrders,
    diagnosticResults,
    imagingOrders,
    imagingReports,
    invoices,
    payments,
    todayIso,
    branchId,
    branches = [],
  } = params;

  const unavailableSources = new Set<string>(params.unavailableSources || []);
  if (!consultations) unavailableSources.add('consultations');
  if (!visitClosures) unavailableSources.add('visitClosures');
  if (!dischargeSummaries) unavailableSources.add('dischargeSummaries');
  if (!followUps) unavailableSources.add('followUps');
  if (!diagnosticOrders || !diagnosticResults || !imagingOrders || !imagingReports) {
    unavailableSources.add('investigations');
  }
  if (!invoices || !payments) unavailableSources.add('billing');

  const matchesBranch = (recBranch?: string | null) => {
    if (!branchId || branchId === 'all') return true;
    return resolveRecordBranchId(recBranch) === branchId;
  };

  const branchLabel =
    !branchId || branchId === 'all'
      ? 'All Branches'
      : branches.find((b) => b.id === branchId)?.name || branchId;

  const scopedConsultations = (consultations || []).filter((c) => matchesBranch(c.branchId));
  const scopedClosures = (visitClosures || []).filter((c) => matchesBranch(c.branchId));
  const closedConsultationIds = new Set(
    scopedClosures.filter((c) => c.status === 'Closed').map((c) => c.consultationId)
  );

  const visitsAwaitingClosure =
    unavailableSources.has('consultations') || unavailableSources.has('visitClosures')
      ? null
      : scopedConsultations.filter((c) => !closedConsultationIds.has(c.id)).length;

  const visitsClosedToday = unavailableSources.has('visitClosures')
    ? null
    : scopedClosures.filter(
        (c) => c.status === 'Closed' && (c.closedAtUtc || '').slice(0, 10) === todayIso
      ).length;

  const missingDocumentationCount = unavailableSources.has('consultations')
    ? null
    : scopedConsultations.filter(
        (c) =>
          !closedConsultationIds.has(c.id) &&
          !evaluateVisitDocumentationCheck(c).complete
      ).length;

  const pendingInvestigationsCount = unavailableSources.has('investigations')
    ? null
    : (diagnosticOrders || []).filter(
        (o) =>
          matchesBranch(o.orderingBranchId) &&
          o.status !== 'Cancelled' &&
          (diagnosticResults || []).find((r) => r.orderId === o.id)?.verificationStatus !==
            'Verified'
      ).length +
      (imagingOrders || []).filter(
        (o) =>
          matchesBranch(o.orderingBranchId) &&
          o.status !== 'Cancelled' &&
          (imagingReports || []).find((r) => r.orderId === o.id)?.verificationStatus !==
            'Verified'
      ).length;

  const outstandingBillingItemsCount = unavailableSources.has('billing')
    ? null
    : (invoices || []).filter((inv) => {
        if (!matchesBranch(inv.branchId) || isCancelledInvoice(inv)) return false;
        const gross = toPaise(inv.grandTotal);
        const paid = getInvoicePaidPaise(inv, payments || []);
        return gross > paid;
      }).length;

  const followUpsScheduledCount = unavailableSources.has('followUps')
    ? null
    : (followUps || []).filter((fu) => fu.status === 'Scheduled').length;

  const dischargeSummariesAwaitingApprovalCount = unavailableSources.has('dischargeSummaries')
    ? null
    : (dischargeSummaries || []).filter(
        (ds) => matchesBranch(ds.branchId) && ds.status === 'Draft'
      ).length;

  return {
    branchScopeLabel: branchLabel,
    date: todayIso,
    visitsAwaitingClosure,
    visitsClosedToday,
    missingDocumentationCount,
    pendingInvestigationsCount,
    outstandingBillingItemsCount,
    followUpsScheduledCount,
    dischargeSummariesAwaitingApprovalCount,
    unavailableSources: Array.from(unavailableSources),
  };
}

/**
 * Patient Portal projection: strictly filters by verified linked patient identity,
 * excludes Draft discharge summaries, unverified lab/imaging findings, and internal
 * staff or billing discrepancy notes.
 */
export function buildPatientPortalVisitSummaries(params: {
  linkedPatientDocId?: string;
  linkedPatientCode?: string;
  consultations: Consultation[];
  visitClosures: VisitClosureRecord[];
  dischargeSummaries: DischargeSummaryRecord[];
  prescriptions: PrescriptionRecord[];
  dispensings: DispensingRecord[];
  diagnosticOrders: DiagnosticOrder[];
  diagnosticResults: DiagnosticResultRecord[];
  imagingOrders: ImagingOrder[];
  imagingReports: ImagingReportRecord[];
  followUps: FollowUpRecommendation[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
}): PatientPortalVisitSummaryView[] {
  const {
    linkedPatientDocId,
    linkedPatientCode,
    consultations,
    visitClosures,
    dischargeSummaries,
    prescriptions,
    dispensings,
    diagnosticOrders,
    diagnosticResults,
    imagingOrders,
    imagingReports,
    followUps,
    invoices,
    payments,
    refunds,
  } = params;

  if (!linkedPatientDocId) return [];

  const ownConsultations = consultations.filter((c) =>
    isRecordOwnedByPatient(c.patientId, linkedPatientDocId, linkedPatientCode)
  );

  return ownConsultations
    .map((c) => {
      // Strictly include ONLY Approved discharge summaries owned by this patient
      const approvedSummary = dischargeSummaries.find(
        (ds) =>
          ds.consultationId === c.id &&
          ds.status === 'Approved' &&
          isRecordOwnedByPatient(ds.patientId, linkedPatientDocId, linkedPatientCode)
      );

      const closure = visitClosures.find(
        (vc) =>
          vc.consultationId === c.id &&
          isRecordOwnedByPatient(vc.patientId, linkedPatientDocId, linkedPatientCode)
      );

      const approvedPrescriptions =
        approvedSummary?.approvedPrescriptions ||
        buildApprovedRxSnapshot(c, prescriptions);

      const rxStatus = aggregateVisitPrescriptionStatus({
        consultation: c,
        prescriptions,
        dispensings,
      });

      const verifiedLabReports = diagnosticResults.filter(
        (r) =>
          r.consultationId === c.id &&
          r.verificationStatus === 'Verified' &&
          r.releasedToPatient === true &&
          isRecordOwnedByPatient(r.patientId, linkedPatientDocId, linkedPatientCode)
      );

      const verifiedImagingReports = imagingReports.filter(
        (r) =>
          r.consultationId === c.id &&
          r.verificationStatus === 'Verified' &&
          r.releasedToPatient === true &&
          isRecordOwnedByPatient(r.patientId, linkedPatientDocId, linkedPatientCode)
      );

      const pendingInvestigationsNotice: string[] = [];
      for (const ord of diagnosticOrders) {
        if (
          ord.consultationId === c.id &&
          ord.status !== 'Cancelled' &&
          isRecordOwnedByPatient(ord.patientId, linkedPatientDocId, linkedPatientCode)
        ) {
          const isReleased = verifiedLabReports.some((r) => r.orderId === ord.id);
          if (!isReleased) {
            pendingInvestigationsNotice.push(
              `Lab (${ord.orderNumber}): Pending Verification — Not Final`
            );
          }
        }
      }
      for (const ord of imagingOrders) {
        if (
          ord.consultationId === c.id &&
          ord.status !== 'Cancelled' &&
          isRecordOwnedByPatient(ord.patientId, linkedPatientDocId, linkedPatientCode)
        ) {
          const isReleased = verifiedImagingReports.some((r) => r.orderId === ord.id);
          if (!isReleased) {
            pendingInvestigationsNotice.push(
              `Imaging (${ord.orderNumber}): Pending Verification — Not Final`
            );
          }
        }
      }

      const billing = reconcileVisitBillingPaise({
        consultation: c,
        invoices,
        payments,
        refunds,
        diagnosticOrders,
        imagingOrders,
        prescriptions,
        dispensings,
      });

      const linkedFollowUp = followUps.find(
        (f) =>
          f.consultationId === c.id &&
          f.doctorApproved === true &&
          f.status !== 'Cancelled' &&
          isRecordOwnedByPatient(f.patientId, linkedPatientDocId, linkedPatientCode)
      );

      return {
        consultationId: c.id,
        visitDate: c.date,
        doctorName: c.doctorName,
        branchId: resolveRecordBranchId(c.branchId),
        diagnosis: approvedSummary?.approvedDiagnosis || c.diagnosis || '',
        treatmentSummary:
          approvedSummary?.treatmentSummary || approvedSummary?.patientFacingNotes || '',
        chiefComplaints: c.chiefComplaints || '',
        approvedPrescriptions,
        dispensingStatus: rxStatus.dispensingStatus,
        verifiedLabReports,
        verifiedImagingReports,
        pendingInvestigationsNotice,
        ...(approvedSummary?.followUpInstructions || linkedFollowUp?.reason
          ? {
              followUpInstructions:
                approvedSummary?.followUpInstructions || linkedFollowUp?.reason,
            }
          : {}),
        ...(approvedSummary?.recommendedFollowUpDate || linkedFollowUp?.recommendedDate
          ? {
              recommendedFollowUpDate:
                approvedSummary?.recommendedFollowUpDate ||
                linkedFollowUp?.recommendedDate,
            }
          : {}),
        ...(approvedSummary ? { dischargeSummary: approvedSummary } : {}),
        visitClosed: Boolean(closure && closure.status === 'Closed'),
        ...(closure?.closedAtUtc ? { closedAtUtc: closure.closedAtUtc } : {}),
        grossBilledPaise: billing.grossBilledPaise,
        netPaidPaise: billing.netCollectedPaise,
        outstandingBalancePaise: billing.outstandingBalancePaise,
      };
    })
    .sort((a, b) => b.visitDate.localeCompare(a.visitDate));
}

/**
 * Privacy-safe notifications: zero clinical diagnosis/prescription details in messages.
 */
export function buildVisitClosureNotification(params: {
  recipientUid?: string;
  closure: VisitClosureRecord;
  createdByUid?: string;
}): AppNotification {
  const { recipientUid, closure, createdByUid } = params;
  return createSafeNotification({
    recipientUid,
    recipientRoles: recipientUid ? undefined : ['Admin', 'Doctor', 'Receptionist'],
    title: sanitizeNotificationText('Outpatient Visit Completed'),
    message: sanitizeNotificationText(
      `Your clinic visit (${closure.visitDate}) with ${closure.doctorName} is finalized. Reference: ${closure.closureReference}.`
    ),
    type: 'visit_closed',
    category: 'patient_portal',
    relatedRecordId: closure.id,
    actionModule: 'consultations',
    createdByUid,
    priority: 'normal',
  });
}

export function buildDischargeSummaryNotification(params: {
  recipientUid?: string;
  summary: DischargeSummaryRecord;
  createdByUid?: string;
}): AppNotification {
  const { recipientUid, summary, createdByUid } = params;
  return createSafeNotification({
    recipientUid,
    recipientRoles: recipientUid ? undefined : ['Admin', 'Doctor'],
    title: sanitizeNotificationText(
      summary.isAmended
        ? 'Updated Visit Discharge Summary Ready'
        : 'Doctor-Signed Discharge Summary Ready'
    ),
    message: sanitizeNotificationText(
      `Your visit summary (${summary.summaryReference}) for ${summary.visitDate} is available in your Patient Portal.`
    ),
    type: 'discharge_summary_approved',
    category: 'patient_portal',
    relatedRecordId: summary.id,
    actionModule: 'consultations',
    createdByUid,
    priority: 'normal',
  });
}

export function buildBillingDiscrepancyNotification(params: {
  closure: VisitClosureRecord;
  createdByUid?: string;
}): AppNotification {
  const { closure, createdByUid } = params;
  return createSafeNotification({
    recipientRoles: ['Accountant', 'Admin'],
    title: sanitizeNotificationText('Visit Billing Reconciliation Review Needed'),
    message: sanitizeNotificationText(
      `Visit ${closure.closureReference} (${closure.visitDate}) flagged for billing reconciliation review.`
    ),
    type: 'billing_reconciliation_pending',
    category: 'finance',
    relatedRecordId: closure.id,
    actionModule: 'salesBilling',
    createdByUid,
    priority: 'high',
  });
}

export function buildDefaultDischargeDraftValues(params: {
  consultation: Consultation;
  followUps: FollowUpRecommendation[];
}): {
  approvedDiagnosis: string;
  treatmentSummary: string;
  followUpInstructions: string;
  recommendedFollowUpDate: string;
  followUpDepartment: string;
  patientFacingNotes: string;
} {
  const { consultation, followUps } = params;
  const fu = followUps.find(
    (f) => f.consultationId === consultation.id && f.status !== 'Cancelled'
  );
  return {
    approvedDiagnosis: (consultation.diagnosis || '').trim(),
    treatmentSummary: (consultation.clinicalNotes || '').trim(),
    followUpInstructions: fu?.reason || '',
    recommendedFollowUpDate: fu?.recommendedDate || '',
    followUpDepartment: fu?.department || '',
    patientFacingNotes: '',
  };
}
