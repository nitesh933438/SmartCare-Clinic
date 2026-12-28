import React, { useState, useRef, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import {
  AllergyWarningAcknowledgement,
  Appointment,
  ClinicalDocumentationTemplate,
  Consultation,
  ConsultationDraftBackup,
  DiagnosticOrderPriority,
  DiagnosticResultRecord,
  ImagingOrderPriority,
  ImagingReportRecord,
  PrescriptionApprovalStatus,
  PrescriptionItem,
} from '../types/clinic';
import { PrescriptionPrintModal } from '../components/consultations/PrescriptionPrintModal';
import { DiagnosticReportPrintModal } from '../components/laboratory/DiagnosticReportPrintModal';
import { ImagingReportPrintModal } from '../components/radiology/ImagingReportPrintModal';
import { VisitClosureDashboardSection } from '../components/consultations/VisitClosureDashboardSection';
import { VisitClosurePanel } from '../components/consultations/VisitClosurePanel';
import { DischargeSummaryModal } from '../components/consultations/DischargeSummaryModal';
import {
  DoctorWorkspaceSubView,
  DoctorWorkspaceView,
} from '../components/consultations/DoctorWorkspaceView';
import { PatientSafetyAlertBanner } from '../components/safety/PatientSafetyAlertBanner';
import { ShareEducationPanel } from '../components/education/ShareEducationPanel';
import {
  Stethoscope,
  Plus,
  Search,
  X,
  Printer,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Trash2,
  Clock,
  AlertCircle,
  Loader2,
  Edit3,
  History,
  ChevronDown,
  ChevronUp,
  CalendarCheck2,
  FolderOpen,
  FlaskConical,
  Scan,
  Save,
  RotateCcw,
  XCircle,
  UserCheck,
  Layers,
} from 'lucide-react';
import {
  canRoleCreateOrApproveFollowUp,
  getEffectiveFollowUpStatus,
} from '../lib/followUpCare';
import { PatientDocumentsPanel } from '../components/patients/PatientDocumentsPanel';
import { canRoleOpenPatientDocuments } from '../lib/patientDocuments';
import { DEFAULT_BRANCH_ID, resolveRecordBranchId } from '../lib/branchIsolation';
import { isImagingTestAvailableAtBranch } from '../lib/radiology';
import { INGREDIENT_MAPPING_LIMITATION_NOTICE } from '../lib/allergySafety';
import {
  buildConsultationDraftStorageKey,
  buildTemplateDraftPreview,
  clearLocalConsultationDraft,
  loadLocalConsultationDraft,
  prepareNewConsultationFromAppointment,
  saveLocalConsultationDraft,
} from '../lib/doctorWorkspace';

interface ConsultationsPageProps {
  onPrescribe?: (consultation: Consultation) => void;
}

export const ConsultationsPage: React.FC<ConsultationsPageProps> = ({ onPrescribe }) => {
  const { t } = useLanguage();
  const {
    consultations,
    patients,
    doctors,
    departments,
    branches,
    followUps,
    diagnosticTests,
    diagnosticPackages,
    diagnosticOrders,
    diagnosticResults,
    imagingTests,
    imagingOrders,
    imagingReports,
    patientAllergies,
    adverseDrugReactions,
    addConsultation,
    updateConsultationRecord,
    setConsultationApprovalStatus,
    checkPrescriptionAllergiesForPatient,
    createFollowUpRecommendation,
    createDiagnosticOrder,
    createImagingOrder,
    getClinicToday,
    formatCurrency,
    prescriptions,
    visitClosures,
    dischargeSummaries,
    evaluateConsultationClosureReadiness,
    closeConsultationVisit,
    resolveVisitBillingDiscrepancy,
    saveDischargeSummaryDraft,
    approveDischargeSummary,
    amendDischargeSummary,
    getVisitClosureDashboardMetrics,
    clinicalDocTemplates,
    rejectConsultationPrescription,
    confirmConsultationIdentity,
    getDoctorConsultationContext,
    getRxPharmacyAvailability,
  } = useData();
  const { currentUser } = useAuth();
  const isDoctor =
    currentUser?.role === 'Doctor' && currentUser?.status === 'active';
  const isAdminOrDoctor =
    (currentUser?.role === 'Doctor' || currentUser?.role === 'Admin') &&
    currentUser?.status === 'active';
  const canManageFollowUp = canRoleCreateOrApproveFollowUp(currentUser?.role);

  const [activeTab, setActiveTab] = useState<'emr' | DoctorWorkspaceSubView>(
    isAdminOrDoctor ? 'workspace' : 'emr'
  );

  const activePatients = useMemo(
    () => patients.filter((p) => p.status !== 'Archived'),
    [patients]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedConsultation, setSelectedConsultation] = useState<Consultation | null>(
    consultations[0] || null
  );
  const activeConsultation = useMemo(() => {
    if (!selectedConsultation) return null;
    return consultations.find((c) => c.id === selectedConsultation.id) ?? selectedConsultation;
  }, [consultations, selectedConsultation]);

  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isTogglingApproval, setIsTogglingApproval] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(`idem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`);

  // Revision History & Documents toggles
  const [showRevisionHistory, setShowRevisionHistory] = useState(false);
  const [showConsultationDocs, setShowConsultationDocs] = useState(false);
  const [isDischargeSummaryModalOpen, setIsDischargeSummaryModalOpen] = useState(false);
  const canOpenDocuments = canRoleOpenPatientDocuments(currentUser?.role);
  const activeConsultationPatient = useMemo(() => {
    if (!activeConsultation) return null;
    return (
      patients.find(
        (p) =>
          p.id === activeConsultation.patientId ||
          p.patientId === activeConsultation.patientId
      ) || null
    );
  }, [activeConsultation, patients]);

  // Amend Consultation Modal state (Doctor only)
  const [isAmendModalOpen, setIsAmendModalOpen] = useState(false);
  const [amendError, setAmendError] = useState<string | null>(null);
  const [isAmending, setIsAmending] = useState(false);
  const isAmendingRef = useRef(false);
  const [amendReason, setAmendReason] = useState('');
  const [amendBp, setAmendBp] = useState('120/80');
  const [amendPulse, setAmendPulse] = useState(76);
  const [amendTemp, setAmendTemp] = useState(98.6);
  const [amendWeight, setAmendWeight] = useState(70);
  const [amendSpo2, setAmendSpo2] = useState(98);
  const [amendComplaints, setAmendComplaints] = useState('');
  const [amendExaminationNotes, setAmendExaminationNotes] = useState('');
  const [amendDiagnosis, setAmendDiagnosis] = useState('');
  const [amendTreatmentPlan, setAmendTreatmentPlan] = useState('');
  const [amendNotes, setAmendNotes] = useState('');
  const [amendFollowUpDays, setAmendFollowUpDays] = useState(7);
  const [amendRxRows, setAmendRxRows] = useState<PrescriptionItem[]>([]);
  const [amendRxStatus, setAmendRxStatus] = useState<PrescriptionApprovalStatus>('Draft');

  // Phase 76: Inline Draft Rx Rejection modal in EMR view
  const [isRejectRxOpen, setIsRejectRxOpen] = useState(false);
  const [rejectRxReason, setRejectRxReason] = useState('');
  const [rejectRxSaving, setRejectRxSaving] = useState(false);

  // Create Follow-up Modal state
  const [isFollowUpModalOpen, setIsFollowUpModalOpen] = useState(false);
  const [fuDate, setFuDate] = useState('');
  const [fuDepartment, setFuDepartment] = useState('');
  const [fuReason, setFuReason] = useState('');
  const [fuDoctorApproved, setFuDoctorApproved] = useState(true);
  const [fuError, setFuError] = useState<string | null>(null);
  const [fuSaving, setFuSaving] = useState(false);
  const [fuSuccessMsg, setFuSuccessMsg] = useState<string | null>(null);
  const fuIdemRef = useRef<string>(
    `con_fu_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  // Doctor Diagnostic Order modal state
  const [isLabOrderModalOpen, setIsLabOrderModalOpen] = useState(false);
  const [labSelectedTestIds, setLabSelectedTestIds] = useState<string[]>([]);
  const [labSelectedPkgIds, setLabSelectedPkgIds] = useState<string[]>([]);
  const [labClinicalReason, setLabClinicalReason] = useState('');
  const [labPriority, setLabPriority] = useState<DiagnosticOrderPriority>('Routine');
  const [labPerformingBranchId, setLabPerformingBranchId] = useState<string>(DEFAULT_BRANCH_ID);
  const [labCrossBranchAuthorized, setLabCrossBranchAuth] = useState(false);
  const [labOrderError, setLabOrderError] = useState<string | null>(null);
  const [labOrderSuccess, setLabOrderSuccess] = useState<string | null>(null);
  const [labOrderSaving, setLabOrderSaving] = useState(false);
  const labOrderIdemRef = useRef<string>(
    `lab_ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );
  const [labReportModalTarget, setLabReportModalTarget] = useState<{
    result: DiagnosticResultRecord;
    orderId: string;
  } | null>(null);

  // Doctor Radiology / Imaging Order modal state
  const [isImgOrderModalOpen, setIsImgOrderModalOpen] = useState(false);
  const [imgSelectedTestIds, setImgSelectedTestIds] = useState<string[]>([]);
  const [imgClinicalIndication, setImgClinicalIndication] = useState('');
  const [imgPriority, setImgPriority] = useState<ImagingOrderPriority>('Routine');
  const [imgPerformingBranchId, setImgPerformingBranchId] = useState<string>(DEFAULT_BRANCH_ID);
  const [imgAssignedFacility, setImgAssignedFacility] = useState('');
  const [imgCrossBranchAuthorized, setImgCrossBranchAuth] = useState(false);
  const [imgOrderError, setImgOrderError] = useState<string | null>(null);
  const [imgOrderSuccess, setImgOrderSuccess] = useState<string | null>(null);
  const [imgOrderSaving, setImgOrderSaving] = useState(false);
  const imgOrderIdemRef = useRef<string>(
    `img_ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );
  const [imgReportModalTarget, setImgReportModalTarget] = useState<{
    report: ImagingReportRecord;
    orderId: string;
  } | null>(null);

  // Form state for new consultation & prescription builder
  const [patientId, setPatientId] = useState(activePatients[0]?.id || '');
  const [linkedAppointmentId, setLinkedAppointmentId] = useState<string | undefined>(undefined);
  const [consultationStartedAt, setConsultationStartedAt] = useState<string>(() =>
    new Date().toISOString()
  );
  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [showHistoryContextInModal, setShowHistoryContextInModal] = useState(true);
  const [doctorName, setDoctorName] = useState(currentUser?.name || 'Dr. Rajesh Sharma');
  const [bp, setBp] = useState('120/80');
  const [pulse, setPulse] = useState(76);
  const [temp, setTemp] = useState(98.6);
  const [weight, setWeight] = useState(70);
  const [spo2, setSpo2] = useState(98);
  const [chiefComplaints, setChiefComplaints] = useState('');
  const [examinationNotes, setExaminationNotes] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [treatmentPlan, setTreatmentPlan] = useState('');
  const [notes, setNotes] = useState('');
  const [followUpDays, setFollowUpDays] = useState(7);
  const [documentationStatus, setDocumentationStatus] = useState<'Completed' | 'Draft'>('Completed');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [structuredSections, setStructuredSections] = useState<Record<string, string>>({});
  const [initialRxStatus, setInitialRxStatus] = useState<PrescriptionApprovalStatus>(
    isDoctor ? 'Approved' : 'Draft'
  );
  const [recoverableDraft, setRecoverableDraft] = useState<ConsultationDraftBackup | null>(null);
  const [lastAutosavedAt, setLastAutosavedAt] = useState<string | null>(null);
  const [showUnsavedCloseWarning, setShowUnsavedCloseWarning] = useState(false);

  // Phase 45: Allergy Warning Acknowledgement state (New, Amend, and Approve Toggle)
  const [newAckProceed, setNewAckProceed] = useState(false);
  const [newAckJustification, setNewAckJustification] = useState('');
  const [newAckBenefitRisk, setNewAckBenefitRisk] = useState('');

  const [amendAckProceed, setAmendAckProceed] = useState(false);
  const [amendAckJustification, setAmendAckJustification] = useState('');
  const [amendAckBenefitRisk, setAmendAckBenefitRisk] = useState('');

  const [isApproveAckModalOpen, setIsApproveAckModalOpen] = useState(false);
  const [approveAckProceed, setApproveAckProceed] = useState(false);
  const [approveAckJustification, setApproveAckJustification] = useState('');
  const [approveAckBenefitRisk, setApproveAckBenefitRisk] = useState('');
  const [approveAckError, setApproveAckError] = useState<string | null>(null);

  // Multi-item prescription builder rows (blank by default — doctor adds items intentionally)
  const [rxRows, setRxRows] = useState<PrescriptionItem[]>([
    {
      medicineName: '',
      dosage: '',
      frequency: '1-0-1 (After Food)',
      duration: '5 Days',
      instructions: '',
    },
  ]);

  const activeConsultationAllergies = useMemo(() => {
    if (!activeConsultation) return [];
    const targetPat = activeConsultationPatient;
    return patientAllergies.filter(
      (a) =>
        (a.patientId === activeConsultation.patientId ||
          (targetPat && (a.patientId === targetPat.id || a.patientId === targetPat.patientId))) &&
        a.status !== 'Ruled Out' &&
        a.status !== 'Resolved or Inactive'
    );
  }, [activeConsultation, activeConsultationPatient, patientAllergies]);

  const activeConsultationAdrs = useMemo(() => {
    if (!activeConsultation) return [];
    const targetPat = activeConsultationPatient;
    return adverseDrugReactions.filter(
      (r) =>
        (r.patientId === activeConsultation.patientId ||
          (targetPat && (r.patientId === targetPat.id || r.patientId === targetPat.patientId))) &&
        r.resolutionStatus !== 'Not Confirmed'
    );
  }, [activeConsultation, activeConsultationPatient, adverseDrugReactions]);

  const activeConsultationAllergyCheck = useMemo(() => {
    if (!activeConsultation) return null;
    return checkPrescriptionAllergiesForPatient(
      activeConsultation.patientId,
      (activeConsultation.prescriptions || []).map((r) => r.medicineName)
    );
  }, [activeConsultation, checkPrescriptionAllergiesForPatient]);

  const newModalAllergyCheck = useMemo(() => {
    if (!patientId) return null;
    return checkPrescriptionAllergiesForPatient(
      patientId,
      rxRows.map((r) => r.medicineName).filter((n) => n.trim())
    );
  }, [checkPrescriptionAllergiesForPatient, patientId, rxRows]);

  const newModalPatientAllergies = useMemo(() => {
    const p = activePatients.find((pat) => pat.id === patientId);
    if (!p) return [];
    return patientAllergies.filter(
      (a) =>
        (a.patientId === p.id || a.patientId === p.patientId) &&
        a.status !== 'Ruled Out' &&
        a.status !== 'Resolved or Inactive'
    );
  }, [activePatients, patientId, patientAllergies]);

  const amendModalAllergyCheck = useMemo(() => {
    if (!activeConsultation) return null;
    return checkPrescriptionAllergiesForPatient(
      activeConsultation.patientId,
      amendRxRows.map((r) => r.medicineName).filter((n) => n.trim())
    );
  }, [activeConsultation, amendRxRows, checkPrescriptionAllergiesForPatient]);

  const selectedTemplate = useMemo(
    () => clinicalDocTemplates.find((tmpl) => tmpl.id === selectedTemplateId) || null,
    [clinicalDocTemplates, selectedTemplateId]
  );

  const newModalClinicalContext = useMemo(() => {
    if (!isNewModalOpen || !patientId) return null;
    return getDoctorConsultationContext({
      patientId,
      appointmentId: linkedAppointmentId,
    });
  }, [isNewModalOpen, patientId, linkedAppointmentId, getDoctorConsultationContext]);

  const activeDraftStorageKey = useMemo(() => {
    if (!patientId) return '';
    return buildConsultationDraftStorageKey({
      doctorUid: currentUser?.id || 'staff',
      patientId,
      appointmentId: linkedAppointmentId,
    });
  }, [currentUser?.id, patientId, linkedAppointmentId]);

  const newModalRxAvailability = useMemo(
    () =>
      getRxPharmacyAvailability({
        items: rxRows.filter((r) => r.medicineName.trim()),
      }),
    [getRxPharmacyAvailability, rxRows]
  );

  const activeConsRxAvailability = useMemo(
    () =>
      activeConsultation
        ? getRxPharmacyAvailability({
            items: activeConsultation.prescriptions || [],
            branchId: activeConsultation.branchId,
          })
        : [],
    [activeConsultation, getRxPharmacyAvailability]
  );

  const hasUnsavedNewDraftContent = useMemo(
    () =>
      Boolean(
        chiefComplaints.trim() ||
          examinationNotes.trim() ||
          diagnosis.trim() ||
          treatmentPlan.trim() ||
          notes.trim() ||
          rxRows.some((r) => r.medicineName.trim())
      ),
    [chiefComplaints, examinationNotes, diagnosis, treatmentPlan, notes, rxRows]
  );

  React.useEffect(() => {
    if (!isNewModalOpen || !activeDraftStorageKey || !patientId) return;
    if (!hasUnsavedNewDraftContent) return;
    const saved = saveLocalConsultationDraft({
      draftKey: activeDraftStorageKey,
      appointmentId: linkedAppointmentId,
      patientId,
      branchId: DEFAULT_BRANCH_ID,
      doctorUid: currentUser?.id || 'staff',
      doctorName,
      vitals: {
        bloodPressure: bp,
        pulse: Number(pulse) || 76,
        temperature: Number(temp) || 98.6,
        weight: Number(weight) || 70,
        spo2: Number(spo2) || 98,
      },
      chiefComplaints,
      examinationNotes,
      diagnosis,
      treatmentPlan,
      clinicalNotes: notes,
      followUpDays: Number(followUpDays) || 7,
      templateId: selectedTemplateId || undefined,
      templateVersion: selectedTemplate?.version,
      structuredSections,
      prescriptions: rxRows,
      identityConfirmed,
      updatedAt: new Date().toISOString(),
    });
    setLastAutosavedAt(saved.updatedAt);
  }, [
    isNewModalOpen,
    activeDraftStorageKey,
    patientId,
    linkedAppointmentId,
    hasUnsavedNewDraftContent,
    currentUser?.id,
    doctorName,
    bp,
    pulse,
    temp,
    weight,
    spo2,
    chiefComplaints,
    examinationNotes,
    diagnosis,
    treatmentPlan,
    notes,
    followUpDays,
    selectedTemplateId,
    selectedTemplate?.version,
    structuredSections,
    rxRows,
    identityConfirmed,
  ]);

  const addRxRow = () => {
    setRxRows((prev) => [
      ...prev,
      {
        medicineName: '',
        dosage: '',
        frequency: '1-0-1 (After Food)',
        duration: '5 Days',
        instructions: '',
      },
    ]);
  };

  const removeRxRow = (index: number) => {
    setRxRows((prev) => prev.filter((_, i) => i !== index));
  };

  const openNewModalWithContext = (opts?: {
    appointment?: Appointment;
    template?: ClinicalDocumentationTemplate;
  }) => {
    setFormError(null);
    setShowUnsavedCloseWarning(false);
    setLastAutosavedAt(null);
    const targetPatient =
      (opts?.appointment &&
        activePatients.find(
          (p) => p.id === opts.appointment!.patientId || p.patientId === opts.appointment!.patientId
        )) ||
      activePatients.find((p) => p.id === patientId) ||
      activePatients[0];

    if (targetPatient) {
      const prepared = prepareNewConsultationFromAppointment({
        patient: targetPatient,
        appointment: opts?.appointment || null,
        doctorName: currentUser?.name || doctorName,
      });
      setPatientId(prepared.patientId);
      setLinkedAppointmentId(prepared.appointmentId);
      setDoctorName(prepared.doctorName);
      setBp(prepared.vitals.bloodPressure);
      setPulse(prepared.vitals.pulse);
      setTemp(prepared.vitals.temperature);
      setWeight(prepared.vitals.weight);
      setSpo2(prepared.vitals.spo2);
      setChiefComplaints(prepared.chiefComplaints);
      setExaminationNotes(prepared.examinationNotes);
      setDiagnosis(prepared.diagnosis);
      setTreatmentPlan(prepared.treatmentPlan);
      setNotes(prepared.clinicalNotes);
      setFollowUpDays(prepared.followUpDays);
      setRxRows([
        {
          medicineName: '',
          dosage: '',
          frequency: '1-0-1 (After Food)',
          duration: '5 Days',
          instructions: '',
        },
      ]);
      setIdentityConfirmed(prepared.identityConfirmed);
      const draftKey = buildConsultationDraftStorageKey({
        doctorUid: currentUser?.id || 'staff',
        patientId: prepared.patientId,
        appointmentId: prepared.appointmentId,
      });
      setRecoverableDraft(loadLocalConsultationDraft(draftKey));
    } else {
      setPatientId('');
      setLinkedAppointmentId(undefined);
      setRecoverableDraft(null);
    }

    if (opts?.template) {
      const preview = buildTemplateDraftPreview({ template: opts.template });
      setSelectedTemplateId(preview.templateId);
      setStructuredSections(preview.structuredSections);
    } else {
      setSelectedTemplateId('');
      setStructuredSections({});
    }

    setConsultationStartedAt(new Date().toISOString());
    setDocumentationStatus('Completed');
    setInitialRxStatus(isDoctor ? 'Approved' : 'Draft');
    setNewAckProceed(false);
    setNewAckJustification('');
    setNewAckBenefitRisk('');
    setIsNewModalOpen(true);
  };

  const openNewModal = () => {
    openNewModalWithContext();
  };

  const handleRequestCloseNewModal = () => {
    if (hasUnsavedNewDraftContent && !showUnsavedCloseWarning) {
      setShowUnsavedCloseWarning(true);
      return;
    }
    setShowUnsavedCloseWarning(false);
    setIsNewModalOpen(false);
  };

  const openAmendModal = (cons: Consultation) => {
    setAmendError(null);
    setAmendReason('');
    setAmendBp(cons.vitals.bloodPressure);
    setAmendPulse(cons.vitals.pulse);
    setAmendTemp(cons.vitals.temperature);
    setAmendWeight(cons.vitals.weight);
    setAmendSpo2(cons.vitals.spo2);
    setAmendComplaints(cons.chiefComplaints);
    setAmendExaminationNotes(cons.examinationNotes || '');
    setAmendDiagnosis(cons.diagnosis);
    setAmendTreatmentPlan(cons.treatmentPlan || '');
    setAmendNotes(cons.clinicalNotes);
    setAmendFollowUpDays(cons.followUpDays || 7);
    setAmendRxRows(cons.prescriptions.map((r) => ({ ...r })));
    setAmendRxStatus(cons.prescriptionStatus || 'Draft');
    setAmendAckProceed(Boolean(cons.allergyWarningAcknowledgement?.proceededDespiteWarning));
    setAmendAckJustification(cons.allergyWarningAcknowledgement?.clinicalJustification || '');
    setAmendAckBenefitRisk(cons.allergyWarningAcknowledgement?.benefitRiskAssessment || '');
    setIsAmendModalOpen(true);
  };

  const handleAmendConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConsultation || isAmendingRef.current || isAmending) return;
    if (amendReason.trim().length < 4) {
      setAmendError('Please provide an amendment reason (minimum 4 characters) for the clinical audit trail.');
      return;
    }
    const targetRxStatus = isDoctor ? amendRxStatus : 'Draft';
    let ackPayload: AllergyWarningAcknowledgement | undefined = undefined;
    if (targetRxStatus === 'Approved' && amendModalAllergyCheck?.hasWarnings) {
      if (!amendAckProceed || amendAckJustification.trim().length < 5 || amendAckBenefitRisk.trim().length < 5) {
        setAmendError(
          'Allergy warning detected: Doctor must confirm clinical override, enter clinical justification (min 5 chars), and enter benefit-risk assessment (min 5 chars) before approving.'
        );
        return;
      }
      ackPayload = {
        acknowledgedByDoctorUid: currentUser?.id || 'doctor',
        acknowledgedByDoctorName: currentUser?.name || activeConsultation.doctorName,
        acknowledgedAt: new Date().toISOString(),
        clinicalJustification: amendAckJustification.trim(),
        benefitRiskAssessment: amendAckBenefitRisk.trim(),
        proceededDespiteWarning: true,
        warningsAcknowledged: amendModalAllergyCheck.warnings,
      };
    }

    isAmendingRef.current = true;
    setIsAmending(true);
    setAmendError(null);
    try {
      const updated = await updateConsultationRecord(
        activeConsultation.id,
        {
          vitals: {
            bloodPressure: amendBp.trim() || '120/80',
            pulse: Number(amendPulse) || 72,
            temperature: Number(amendTemp) || 98.6,
            weight: Number(amendWeight) || 70,
            spo2: Number(amendSpo2) || 98,
          },
          chiefComplaints: amendComplaints.trim(),
          examinationNotes: amendExaminationNotes.trim(),
          diagnosis: amendDiagnosis.trim(),
          treatmentPlan: amendTreatmentPlan.trim(),
          clinicalNotes: amendNotes.trim(),
          followUpDays: Number(amendFollowUpDays) || 7,
          prescriptions: amendRxRows.filter((r) => r.medicineName.trim()),
          prescriptionStatus: targetRxStatus,
          documentationStatus: 'Completed',
          completedAt: new Date().toISOString(),
          ...(ackPayload ? { allergyWarningAcknowledgement: ackPayload } : {}),
        },
        amendReason.trim(),
        {
          expectedRevisionNumber: activeConsultation.revisionNumber,
          expectedUpdatedAt: activeConsultation.updatedAt,
        }
      );
      setSelectedConsultation(updated);
      setIsAmendModalOpen(false);
    } catch (err: any) {
      setAmendError(err?.message || 'Unable to amend clinical consultation.');
    } finally {
      isAmendingRef.current = false;
      setIsAmending(false);
    }
  };

  const filtered = consultations.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      c.patientName.toLowerCase().includes(q) ||
      c.diagnosis.toLowerCase().includes(q) ||
      c.doctorName.toLowerCase().includes(q)
    );
  });

  const handleCreateConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || isSaving) return;
    isSubmittingRef.current = true;
    setFormError(null);

    const pat = activePatients.find((p) => p.id === patientId);
    if (!pat) {
      setFormError('Please select an active (non-archived) patient from the clinic directory.');
      isSubmittingRef.current = false;
      return;
    }

    if (!identityConfirmed) {
      setFormError(
        `Patient identity confirmation required: please confirm you verified ${pat.name} (${pat.patientId}) before saving clinical documentation.`
      );
      isSubmittingRef.current = false;
      return;
    }

    const cleanedRxRows = rxRows.filter((r) => r.medicineName.trim());
    const targetRxStatus = isDoctor && documentationStatus === 'Completed' ? initialRxStatus : 'Draft';
    let ackPayload: AllergyWarningAcknowledgement | undefined = undefined;
    if (targetRxStatus === 'Approved' && newModalAllergyCheck?.hasWarnings) {
      if (!newAckProceed || newAckJustification.trim().length < 5 || newAckBenefitRisk.trim().length < 5) {
        setFormError(
          'Allergy warning detected: Doctor must confirm clinical override, enter clinical justification (min 5 chars), and enter benefit-risk assessment (min 5 chars) before approving.'
        );
        isSubmittingRef.current = false;
        return;
      }
      ackPayload = {
        acknowledgedByDoctorUid: currentUser?.id || 'doctor',
        acknowledgedByDoctorName: currentUser?.name || doctorName,
        acknowledgedAt: new Date().toISOString(),
        clinicalJustification: newAckJustification.trim(),
        benefitRiskAssessment: newAckBenefitRisk.trim(),
        proceededDespiteWarning: true,
        warningsAcknowledged: newModalAllergyCheck.warnings,
      };
    }

    setIsSaving(true);
    let newCons: Consultation;
    try {
      const nowIso = new Date().toISOString();
      await confirmConsultationIdentity({
        patientId: pat.id,
        confirmedPatientCodeOrId: pat.patientId,
      });
      newCons = await addConsultation({
        appointmentId: linkedAppointmentId || `apt-auto-${Date.now()}`,
        patientId: pat.id,
        patientName: pat.name,
        doctorName,
        vitals: {
          bloodPressure: bp,
          pulse: Number(pulse),
          temperature: Number(temp),
          weight: Number(weight),
          spo2: Number(spo2),
        },
        chiefComplaints: chiefComplaints.trim() || 'Clinical consultation review',
        examinationNotes: examinationNotes.trim() || undefined,
        diagnosis:
          diagnosis.trim() ||
          (documentationStatus === 'Draft' ? 'Provisional evaluation (Draft)' : 'General Clinical Review'),
        treatmentPlan: treatmentPlan.trim() || undefined,
        clinicalNotes: notes.trim() || 'Discussed management plan with patient.',
        followUpDays: Number(followUpDays) || 7,
        prescriptions: cleanedRxRows,
        prescriptionStatus: targetRxStatus,
        documentationStatus,
        startedAt: consultationStartedAt,
        completedAt: documentationStatus === 'Completed' ? nowIso : undefined,
        identityConfirmed: true,
        identityConfirmedAt: nowIso,
        identityConfirmedByName: currentUser?.name || doctorName,
        ...(selectedTemplate
          ? {
              templateId: selectedTemplate.id,
              templateName: selectedTemplate.name,
              templateVersion: selectedTemplate.version,
              structuredSections,
            }
          : {}),
        ...(ackPayload ? { allergyWarningAcknowledgement: ackPayload } : {}),
        idempotencyKey: idempotencyKeyRef.current,
      });
    } catch (err: any) {
      setFormError(err?.message || 'Error creating consultation record');
      isSubmittingRef.current = false;
      setIsSaving(false);
      return;
    }

    // Database persistence succeeded; clear local autosaved draft & rotate idempotency key
    if (activeDraftStorageKey) {
      clearLocalConsultationDraft(activeDraftStorageKey);
    }
    setRecoverableDraft(null);
    setShowUnsavedCloseWarning(false);
    idempotencyKeyRef.current = `idem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    try {
      setSelectedConsultation(newCons);
      setActiveTab('emr');
      setIsNewModalOpen(false);
      if (newCons.prescriptions.length > 0 && newCons.prescriptionStatus === 'Approved') {
        setIsPrintModalOpen(true);
      }
      if (onPrescribe) onPrescribe(newCons);
    } catch (uiErr) {
      console.warn('Post-save UI callback warning:', uiErr);
    } finally {
      isSubmittingRef.current = false;
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.nav.consultations} & Digital Prescriptions
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Electronic Medical Records, Vitals, and Doctor-Approved Rx Builder
          </p>
        </div>

        <button
          onClick={openNewModal}
          className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Consultation & Prescription</span>
        </button>
      </div>

      {/* Segmented Workspace Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 text-xs">
        {(
          [
            ...(isAdminOrDoctor
              ? [{ id: 'workspace', label: t.doctorWorkspace.unifiedWorkspaceTab }]
              : []),
            { id: 'emr', label: t.doctorWorkspace.consultationNotesTab },
            ...(isAdminOrDoctor
              ? [
                  { id: 'templates', label: t.doctorWorkspace.templatesTab },
                  { id: 'investigations', label: t.doctorWorkspace.investigationReviewTab },
                  { id: 'productivity', label: t.doctorWorkspace.productivityTab },
                ]
              : []),
          ] as Array<{ id: 'emr' | DoctorWorkspaceSubView; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-slate-900 dark:bg-teal-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Phase 76: Doctor Workspace, Templates, Investigations & Productivity Views */}
      {activeTab !== 'emr' && isAdminOrDoctor && (
        <DoctorWorkspaceView
          activeSubView={activeTab}
          onStartConsultationFromAppointment={(apt) =>
            openNewModalWithContext({ appointment: apt })
          }
          onStartConsultationWithTemplate={(tmpl) =>
            openNewModalWithContext({ template: tmpl })
          }
          onOpenConsultationInEmr={(cons) => {
            setSelectedConsultation(cons);
            setActiveTab('emr');
          }}
          onAmendConsultation={(cons) => {
            setSelectedConsultation(cons);
            setActiveTab('emr');
            openAmendModal(cons);
          }}
        />
      )}

      {/* Phase 55 Zero-PII Visit Closure Operational Dashboard */}
      {activeTab === 'emr' && (
        <VisitClosureDashboardSection metrics={getVisitClosureDashboardMetrics()} />
      )}

      {/* Main Grid: Left Consultation List, Right Detail Note */}
      {activeTab === 'emr' && (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left List */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search diagnosis or patient..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {filtered.map((c) => {
              const isSelected = activeConsultation?.id === c.id;
              return (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => {
                    setActionError(null);
                    setShowRevisionHistory(false);
                    setShowConsultationDocs(false);
                    setSelectedConsultation(c);
                  }}
                  className={`w-full text-left p-3 rounded-lg border text-xs cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-teal-50/60 dark:bg-teal-950/40 border-teal-600 dark:border-teal-700'
                      : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                      {c.patientName}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {(c.revisionNumber || 1) > 1 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-mono">
                          Rev #{c.revisionNumber}
                        </span>
                      )}
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                          c.prescriptionStatus === 'Approved'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {c.prescriptionStatus === 'Approved' ? 'Approved' : 'Draft'}
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] font-medium text-teal-700 dark:text-teal-400 truncate">
                    {c.diagnosis}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
                    <span>{c.doctorName} · BP {c.vitals.bloodPressure}</span>
                    <span className="font-mono text-slate-400">{c.date}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Active Clinical Note */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs">
          {activeConsultation ? (
            <div className="space-y-5">
              {actionError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] uppercase font-bold text-teal-600 tracking-wider">
                      OPD Clinical Encounter & Rx
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                        activeConsultation.prescriptionStatus === 'Approved'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {activeConsultation.prescriptionStatus === 'Approved'
                        ? 'Approved (Visible in Patient Portal)'
                        : 'Draft (Hidden from Patient Portal)'}
                    </span>
                    {(activeConsultation.revisionNumber || 1) > 1 && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold">
                        Revision #{activeConsultation.revisionNumber}
                      </span>
                    )}
                    {activeConsultation.identityConfirmed && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 font-semibold flex items-center gap-1">
                        <UserCheck className="w-3 h-3" />
                        Identity Verified
                      </span>
                    )}
                    {activeConsultation.rxReviewStatus === 'Rejected' && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 font-semibold">
                        Rx Rejected
                      </span>
                    )}
                    {activeConsultation.templateName && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 font-mono">
                        Template: {activeConsultation.templateName} v{activeConsultation.templateVersion || 1}
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {activeConsultation.patientName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Attending: {activeConsultation.doctorName} · Date: {activeConsultation.date}
                    {activeConsultation.approvedByName
                      ? ` · Signed by: ${activeConsultation.approvedByName}`
                      : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isDoctor ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openAmendModal(activeConsultation)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Amend Clinical Record</span>
                      </button>
                      {activeConsultation.prescriptionStatus !== 'Approved' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRejectRxReason('');
                            setIsRejectRxOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{t.doctorWorkspace.rejectDraftRx}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isTogglingApproval}
                        onClick={async () => {
                          setActionError(null);
                          const nextStatus: PrescriptionApprovalStatus =
                            activeConsultation.prescriptionStatus === 'Approved'
                              ? 'Draft'
                              : 'Approved';
                          if (
                            nextStatus === 'Approved' &&
                            activeConsultationAllergyCheck?.hasWarnings &&
                            !activeConsultation.allergyWarningAcknowledgement?.proceededDespiteWarning
                          ) {
                            setApproveAckError(null);
                            setApproveAckProceed(false);
                            setApproveAckJustification('');
                            setApproveAckBenefitRisk('');
                            setIsApproveAckModalOpen(true);
                            return;
                          }
                          setIsTogglingApproval(true);
                          try {
                            await setConsultationApprovalStatus(activeConsultation.id, nextStatus);
                            setSelectedConsultation((prev) =>
                              prev ? { ...prev, prescriptionStatus: nextStatus } : prev
                            );
                          } catch (err: any) {
                            setActionError(err?.message || 'Unable to change prescription approval status.');
                          } finally {
                            setIsTogglingApproval(false);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                          activeConsultation.prescriptionStatus === 'Approved'
                            ? 'border border-amber-300 text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                      >
                        {activeConsultation.prescriptionStatus === 'Approved' ? (
                          <>
                            <Clock className="w-3.5 h-3.5" />
                            <span>Revert to Draft</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Approve Prescription</span>
                          </>
                        )}
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300">
                      Doctor sign-off required to approve or amend Rx
                    </span>
                  )}
                  <button
                    onClick={() => setIsPrintModalOpen(true)}
                    className="px-3 py-1.5 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Prescription (A4)</span>
                  </button>
                  {canManageFollowUp && (
                    <button
                      type="button"
                      onClick={() => {
                        setFuError(null);
                        setFuSuccessMsg(null);
                        const matchingDoc = doctors.find(
                          (d) => d.name === activeConsultation.doctorName
                        );
                        setFuDepartment(
                          matchingDoc?.department ||
                            departments[0]?.name ||
                            'General Internal Medicine'
                        );
                        setFuDate('');
                        setFuReason('');
                        setFuDoctorApproved(
                          activeConsultation.prescriptionStatus === 'Approved'
                        );
                        fuIdemRef.current = `con_fu_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
                        setIsFollowUpModalOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-teal-300 dark:border-teal-700 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <CalendarCheck2 className="w-3.5 h-3.5" />
                      <span>Record Follow-up</span>
                    </button>
                  )}
                  {isDoctor && (
                    <button
                      type="button"
                      onClick={() => {
                        setLabOrderError(null);
                        setLabOrderSuccess(null);
                        setLabSelectedTestIds([]);
                        setLabSelectedPkgIds([]);
                        setLabClinicalReason('');
                        setLabPriority('Routine');
                        setLabPerformingBranchId(
                          resolveRecordBranchId(activeConsultation.branchId) ||
                            branches[0]?.id ||
                            DEFAULT_BRANCH_ID
                        );
                        setLabCrossBranchAuth(false);
                        labOrderIdemRef.current = `lab_ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
                        setIsLabOrderModalOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <FlaskConical className="w-3.5 h-3.5" />
                      <span>Order Diagnostic Tests</span>
                    </button>
                  )}
                  {isDoctor && (
                    <button
                      type="button"
                      onClick={() => {
                        setImgOrderError(null);
                        setImgOrderSuccess(null);
                        setImgSelectedTestIds([]);
                        setImgClinicalIndication('');
                        setImgPriority('Routine');
                        setImgAssignedFacility('');
                        setImgPerformingBranchId(
                          resolveRecordBranchId(activeConsultation.branchId) ||
                            branches[0]?.id ||
                            DEFAULT_BRANCH_ID
                        );
                        setImgCrossBranchAuth(false);
                        imgOrderIdemRef.current = `img_ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
                        setIsImgOrderModalOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-cyan-300 dark:border-cyan-700 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Scan className="w-3.5 h-3.5" />
                      <span>Order Imaging Study</span>
                    </button>
                  )}
                </div>
              </div>

              <PatientSafetyAlertBanner
                patientId={activeConsultation.patientId}
                encounterReference={activeConsultation.id}
                contextLabel="OPD Consultation EMR"
              />

              {/* Phase 45: Patient Allergy & ADR Clinical Safety Banner */}
              {(activeConsultationAllergies.length > 0 ||
                activeConsultationAdrs.length > 0 ||
                activeConsultation.allergyWarningAcknowledgement) && (
                <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-rose-800 dark:text-rose-200">
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>
                        Patient Allergy &amp; ADR Safety Profile ({activeConsultationAllergies.length} active allergy · {activeConsultationAdrs.length} ADR)
                      </span>
                    </div>
                    {activeConsultationAllergyCheck?.hasWarnings && (
                      <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                        {activeConsultationAllergyCheck.warnings.length} Rx Match Warning(s)
                      </span>
                    )}
                  </div>

                  {activeConsultationAllergies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {activeConsultationAllergies.map((alg) => {
                        const isVerified = alg.status === 'Doctor Verified';
                        return (
                          <span
                            key={alg.id}
                            className={`px-2 py-1 rounded border text-[11px] font-medium ${
                              isVerified
                                ? 'bg-rose-100 dark:bg-rose-900/50 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
                                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                            }`}
                          >
                            <strong>{alg.substance}</strong> ({alg.severity}) ·{' '}
                            {isVerified ? 'Doctor Verified' : `${alg.status} (Unverified)`}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {activeConsultationAdrs.length > 0 && (
                    <div className="text-[11px] text-purple-900 dark:text-purple-200 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 rounded-lg px-2.5 py-1.5">
                      <strong>ADR History:</strong>{' '}
                      {activeConsultationAdrs
                        .map((r) => `${r.suspectedMedicine} (${r.severity} · ${r.resolutionStatus})`)
                        .join('; ')}
                    </div>
                  )}

                  {activeConsultation.allergyWarningAcknowledgement && (
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800/70 text-[11px] space-y-1">
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
                        <span>
                          Doctor Allergy Warning Acknowledgement — {activeConsultation.allergyWarningAcknowledgement.acknowledgedByDoctorName}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        <strong>Clinical Justification:</strong>{' '}
                        {activeConsultation.allergyWarningAcknowledgement.clinicalJustification}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        <strong>Benefit-Risk Assessment:</strong>{' '}
                        {activeConsultation.allergyWarningAcknowledgement.benefitRiskAssessment}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Vitals Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 font-mono text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 block">Blood Pressure</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {activeConsultation.vitals.bloodPressure}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Pulse Rate</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {activeConsultation.vitals.pulse} bpm
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Body Temp</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {activeConsultation.vitals.temperature}°F
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Weight</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {activeConsultation.vitals.weight} kg
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">SpO2 Oxygen</span>
                  <span className="font-bold text-teal-600 dark:text-teal-400">
                    {activeConsultation.vitals.spo2}%
                  </span>
                </div>
              </div>

              {/* Draft Prescription Rejection Banner */}
              {activeConsultation.rxReviewStatus === 'Rejected' && activeConsultation.rxRejection?.rejected && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>
                      Draft Prescription Rejected by {activeConsultation.rxRejection.rejectedByName} (Rev #{activeConsultation.rxRejection.revisionNumber})
                    </span>
                  </div>
                  <div>Reason: {activeConsultation.rxRejection.reason}</div>
                </div>
              )}

              {/* Complaints, Exam Findings, Diagnosis & Treatment Plan */}
              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Chief Complaints & History
                  </span>
                  <p className="text-slate-800 dark:text-slate-200">
                    {activeConsultation.chiefComplaints}
                  </p>
                </div>

                {activeConsultation.examinationNotes && (
                  <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Physical & Clinical Examination Notes
                    </span>
                    <p className="text-slate-800 dark:text-slate-200">
                      {activeConsultation.examinationNotes}
                    </p>
                  </div>
                )}

                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Clinical Impression / Diagnosis
                  </span>
                  <p className="font-bold text-sm text-slate-900 dark:text-white">
                    {activeConsultation.diagnosis}
                  </p>
                </div>

                {activeConsultation.treatmentPlan && (
                  <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Treatment & Care Plan
                    </span>
                    <p className="text-slate-800 dark:text-slate-200">
                      {activeConsultation.treatmentPlan}
                    </p>
                  </div>
                )}

                {activeConsultation.structuredSections &&
                  Object.keys(activeConsultation.structuredSections).length > 0 && (
                    <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-1.5">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Template Structured Sections ({activeConsultation.templateName || 'Template'})
                      </span>
                      {Object.entries(activeConsultation.structuredSections)
                        .filter(([, val]) => val && typeof val === 'string' && val.trim())
                        .map(([key, val]) => (
                          <div key={key} className="text-slate-700 dark:text-slate-300">
                            <span className="font-semibold capitalize">
                              {key.replace(/_/g, ' ')}:
                            </span>{' '}
                            {String(val)}
                          </div>
                        ))}
                    </div>
                  )}

                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Clinical Management & Lifestyle Advice
                  </span>
                  <p className="text-slate-700 dark:text-slate-300">
                    {activeConsultation.clinicalNotes}
                  </p>
                </div>
              </div>

              {/* Prescribed Medications with Read-Only Pharmacy Stock Context */}
              <div className="pt-2">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                    Prescription Orders (Rx)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {t.doctorWorkspace.pharmacyStockHint}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
                  {activeConsultation.prescriptions.map((rx, idx) => {
                    const hint = activeConsRxAvailability[idx];
                    return (
                      <div key={idx} className="p-3 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                            <span>
                              {rx.medicineName}{' '}
                              <span className="font-mono text-slate-400">({rx.dosage})</span>
                            </span>
                            {hint && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold ${
                                  hint.status === 'In Stock'
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : hint.status === 'Low Stock'
                                      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                      : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                }`}
                              >
                                {hint.status} ({hint.availableStock} {hint.unit || 'units'})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">{rx.instructions}</div>
                        </div>
                        <div className="text-right font-mono text-[11px] text-teal-700 dark:text-teal-400 font-medium shrink-0">
                          {rx.frequency} · {rx.duration}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Linked Follow-up Recommendations */}
              {(() => {
                const linkedFollowUps = followUps.filter(
                  (fu) => fu.consultationId === activeConsultation.id
                );
                const todayIso = getClinicToday();
                if (linkedFollowUps.length === 0 && !fuSuccessMsg) return null;
                return (
                  <div className="pt-2 space-y-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                      Linked Follow-up Care Plan
                    </span>
                    {fuSuccessMsg && (
                      <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300">
                        {fuSuccessMsg}
                      </div>
                    )}
                    {linkedFollowUps.map((fu) => {
                      const eff = getEffectiveFollowUpStatus(fu, todayIso);
                      return (
                        <div
                          key={fu.id}
                          className="p-3 rounded-lg border border-teal-200 dark:border-teal-900/50 bg-teal-50/40 dark:bg-teal-950/20 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              Recommended Date: <span className="font-mono">{fu.recommendedDate}</span> ·{' '}
                              {fu.department}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              {fu.reason}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold">
                            {eff}
                            {fu.scheduledDate ? ` (${fu.scheduledDate} ${fu.scheduledTime || ''})` : ''}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Share Doctor-Approved Health Education Guide */}
              {(() => {
                const targetPat = patients.find(
                  (p) =>
                    p.id === activeConsultation.patientId ||
                    p.patientId === activeConsultation.patientId
                );
                if (!targetPat || currentUser?.role === 'Accountant') return null;
                return (
                  <div className="pt-2">
                    <ShareEducationPanel
                      patient={targetPat}
                      context="Consultation"
                      consultationId={activeConsultation.id}
                      compact
                    />
                  </div>
                );
              })()}

              {/* Linked Diagnostic Orders & Lab Results */}
              {(() => {
                const linkedOrders = diagnosticOrders.filter(
                  (ord) => ord.consultationId === activeConsultation.id
                );
                if (linkedOrders.length === 0 && !labOrderSuccess) return null;
                return (
                  <div className="pt-2 space-y-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                      Linked Diagnostic &amp; Laboratory Orders ({linkedOrders.length})
                    </span>
                    {labOrderSuccess && (
                      <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300">
                        {labOrderSuccess}
                      </div>
                    )}
                    {linkedOrders.map((ord) => {
                      const linkedRes = diagnosticResults.find((r) => r.orderId === ord.id);
                      return (
                        <div
                          key={ord.id}
                          className="p-3 rounded-lg border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/40 dark:bg-indigo-950/20 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-mono font-semibold text-slate-900 dark:text-white">
                              {ord.orderNumber} · {ord.priority} · {ord.status}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              Tests: {ord.tests.map((t) => `${t.testCode} (${t.testName})`).join(', ')}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Indication: {ord.clinicalReason} · Billing: {ord.billingStatus}
                            </div>
                          </div>
                          {linkedRes && (
                            <button
                              type="button"
                              onClick={() =>
                                setLabReportModalTarget({ result: linkedRes, orderId: ord.id })
                              }
                              className="px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <FlaskConical className="w-3 h-3 text-teal-600" />
                              <span>
                                Lab Report ({linkedRes.verificationStatus})
                              </span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Linked Radiology & Imaging Orders */}
              {(() => {
                const linkedImaging = imagingOrders.filter(
                  (ord) => ord.consultationId === activeConsultation.id
                );
                if (linkedImaging.length === 0 && !imgOrderSuccess) return null;
                return (
                  <div className="pt-2 space-y-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                      Linked Radiology &amp; Imaging Orders ({linkedImaging.length})
                    </span>
                    {imgOrderSuccess && (
                      <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300">
                        {imgOrderSuccess}
                      </div>
                    )}
                    {linkedImaging.map((ord) => {
                      const linkedRpt = imagingReports.find((r) => r.orderId === ord.id);
                      return (
                        <div
                          key={ord.id}
                          className="p-3 rounded-lg border border-cyan-200 dark:border-cyan-900/50 bg-cyan-50/40 dark:bg-cyan-950/20 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-mono font-semibold text-slate-900 dark:text-white">
                              {ord.orderNumber} · {ord.priority} · {ord.status}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              Studies: {ord.studies.map((s) => `${s.testCode} (${s.testName})`).join(', ')}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Indication: {ord.clinicalIndication} · Billing: {ord.billingStatus}
                              {ord.assignedFacility ? ` · Facility: ${ord.assignedFacility}` : ''}
                            </div>
                          </div>
                          {linkedRpt && (
                            <button
                              type="button"
                              onClick={() =>
                                setImgReportModalTarget({ report: linkedRpt, orderId: ord.id })
                              }
                              className="px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Scan className="w-3 h-3 text-teal-600" />
                              <span>
                                Imaging Report ({linkedRpt.verificationStatus})
                              </span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Consultation Medical Attachments & Documents */}
              {canOpenDocuments && activeConsultationPatient && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowConsultationDocs((prev) => !prev)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <FolderOpen className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Clinical Attachments &amp; Patient Documents
                    </span>
                    {showConsultationDocs ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                  {showConsultationDocs && (
                    <div className="mt-3">
                      <PatientDocumentsPanel
                        patient={activeConsultationPatient}
                        consultationId={activeConsultation.id}
                        compact
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Revision Audit History */}
              {(activeConsultation.revisionHistory?.length || 0) > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowRevisionHistory((prev) => !prev)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      Clinical Amendment & Revision History ({activeConsultation.revisionHistory?.length})
                    </span>
                    {showRevisionHistory ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {showRevisionHistory && (
                    <div className="mt-2 space-y-2">
                      {activeConsultation.revisionHistory!.map((rev, idx) => (
                        <div
                          key={`${rev.revisionNumber}-${idx}`}
                          className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 text-[11px] space-y-1"
                        >
                          <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                            <span>Prior Revision #{rev.revisionNumber}</span>
                            <span className="font-mono text-slate-500">{rev.editedAt}</span>
                          </div>
                          <div className="text-slate-600 dark:text-slate-400">
                            Edited by: {rev.editedByName} ({rev.editedByRole}) · Reason:{' '}
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {rev.editReason}
                            </span>
                          </div>
                          <div className="text-slate-600 dark:text-slate-400">
                            Previous Diagnosis: <span className="font-medium">{rev.previousDiagnosis}</span> · Status:{' '}
                            {rev.previousPrescriptionStatus || 'Draft'}
                          </div>
                          {rev.previousPrescriptions?.length > 0 && (
                            <div className="text-slate-500">
                              Previous Rx:{' '}
                              {rev.previousPrescriptions
                                .map((item) => `${item.medicineName} (${item.dosage})`)
                                .join(', ')}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Phase 55: Visit Closure, Billing Reconciliation & Discharge Summary */}
              <VisitClosurePanel
                consultation={activeConsultation}
                readiness={evaluateConsultationClosureReadiness(activeConsultation.id)}
                existingClosure={
                  visitClosures.find((vc) => vc.consultationId === activeConsultation.id) || null
                }
                existingSummary={
                  dischargeSummaries.find((ds) => ds.consultationId === activeConsultation.id) ||
                  null
                }
                actorRole={currentUser?.role}
                isDoctor={isDoctor}
                onCloseVisit={closeConsultationVisit}
                onResolveBillingDiscrepancy={resolveVisitBillingDiscrepancy}
                onOpenDischargeSummary={() => setIsDischargeSummaryModalOpen(true)}
              />
            </div>
          ) : (
            <div className="py-20 text-center text-slate-400 text-xs">
              Select a clinical encounter from the left or log a new note.
            </div>
          )}
        </div>
      </div>
      )}

      {/* New Consultation & Prescription Builder Modal */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl p-6 my-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-600 flex items-center justify-center">
                  <Stethoscope className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    OPD Consultation &amp; Digital Prescription Builder
                  </h3>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    <span>Clinical Notes &amp; Doctor-Verified Rx Release</span>
                    {lastAutosavedAt && (
                      <span className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 font-medium">
                        <Save className="w-3 h-3" />
                        {t.doctorWorkspace.draftSavedLocal}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRequestCloseNewModal}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {showUnsavedCloseWarning && (
              <div className="mb-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
                <span>
                  Unsaved consultation changes are safely cached locally. Discard window or continue editing?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowUnsavedCloseWarning(false)}
                    className="px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                  >
                    Keep Editing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowUnsavedCloseWarning(false);
                      setIsNewModalOpen(false);
                    }}
                    className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                  >
                    Close Window
                  </button>
                </div>
              </div>
            )}

            {recoverableDraft && (
              <div className="mb-3 p-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex flex-wrap items-center justify-between gap-2 text-xs text-teal-900 dark:text-teal-200">
                <div>
                  <div className="font-bold">{t.doctorWorkspace.draftRecoverBanner}</div>
                  <div className="text-[11px] opacity-80">
                    Saved {recoverableDraft.updatedAt.slice(0, 19).replace('T', ' ')}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBp(recoverableDraft.vitals.bloodPressure);
                      setPulse(recoverableDraft.vitals.pulse);
                      setTemp(recoverableDraft.vitals.temperature);
                      setWeight(recoverableDraft.vitals.weight);
                      setSpo2(recoverableDraft.vitals.spo2);
                      setChiefComplaints(recoverableDraft.chiefComplaints);
                      setExaminationNotes(recoverableDraft.examinationNotes);
                      setDiagnosis(recoverableDraft.diagnosis);
                      setTreatmentPlan(recoverableDraft.treatmentPlan);
                      setNotes(recoverableDraft.clinicalNotes);
                      setFollowUpDays(recoverableDraft.followUpDays);
                      setSelectedTemplateId(recoverableDraft.templateId || '');
                      setStructuredSections(recoverableDraft.structuredSections || {});
                      setRxRows(
                        recoverableDraft.prescriptions.length > 0
                          ? recoverableDraft.prescriptions
                          : rxRows
                      );
                      setIdentityConfirmed(recoverableDraft.identityConfirmed);
                      setRecoverableDraft(null);
                    }}
                    className="px-2.5 py-1 rounded bg-teal-600 text-white font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{t.doctorWorkspace.restoreDraft}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearLocalConsultationDraft(recoverableDraft.draftKey);
                      setRecoverableDraft(null);
                    }}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                  >
                    {t.doctorWorkspace.discardDraft}
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleCreateConsultation} className="space-y-4 text-xs max-h-[70vh] overflow-y-auto pr-1">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {activePatients.length === 0 && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                  No active patients found. Archived patients cannot be assigned new clinical visits unless reactivated.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Active Patient *</label>
                  <select
                    value={patientId}
                    onChange={(e) => {
                      const nextPid = e.target.value;
                      const nextPat = activePatients.find((p) => p.id === nextPid);
                      setPatientId(nextPid);
                      setLinkedAppointmentId(undefined);
                      setIdentityConfirmed(false);
                      if (nextPat) {
                        const fresh = prepareNewConsultationFromAppointment({
                          patient: nextPat,
                          doctorName,
                        });
                        setChiefComplaints(fresh.chiefComplaints);
                        setExaminationNotes('');
                        setDiagnosis('');
                        setTreatmentPlan('');
                        setNotes('');
                        setRxRows([
                          {
                            medicineName: '',
                            dosage: '',
                            frequency: '1-0-1 (After Food)',
                            duration: '5 Days',
                            instructions: '',
                          },
                        ]);
                        const dk = buildConsultationDraftStorageKey({
                          doctorUid: currentUser?.id || 'staff',
                          patientId: nextPid,
                        });
                        setRecoverableDraft(loadLocalConsultationDraft(dk));
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    {activePatients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.patientId})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Attending Doctor *</label>
                  <input
                    type="text"
                    value={doctorName}
                    onChange={(e) => setDoctorName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Phase 76: Mandatory Patient Identity Confirmation */}
              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={identityConfirmed}
                  onChange={(e) => setIdentityConfirmed(e.target.checked)}
                />
                <UserCheck className="w-4 h-4 text-teal-600 shrink-0" />
                <span>
                  {t.doctorWorkspace.confirmIdentityLabel}
                  {newModalClinicalContext?.patient
                    ? ` — ${newModalClinicalContext.patient.name} (${newModalClinicalContext.patient.patientId}, Age ${newModalClinicalContext.patient.age})`
                    : ''}
                </span>
              </label>

              {/* Phase 80: Active Patient Safety Alerts Banner */}
              {patientId && (
                <PatientSafetyAlertBanner
                  patientId={patientId}
                  encounterReference={linkedAppointmentId || 'NEW-CONSULTATION'}
                  contextLabel="New Consultation Composer"
                  compact
                />
              )}

              {/* Phase 76: Read-Only Historical Context Separation (Never Auto-Copied) */}
              {newModalClinicalContext && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/40 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowHistoryContextInModal((prev) => !prev)}
                    className="w-full px-3 py-2 flex items-center justify-between font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <span>
                      {t.doctorWorkspace.historicalContextTitle} (
                      {newModalClinicalContext.historicalConsultations.length} prior visits ·{' '}
                      {newModalClinicalContext.activeAllergies.length} allergies ·{' '}
                      {newModalClinicalContext.chronicConditions.length} chronic)
                    </span>
                    {showHistoryContextInModal ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                  {showHistoryContextInModal && (
                    <div className="px-3 pb-3 pt-1 border-t border-slate-200 dark:border-slate-700 space-y-1.5 text-[11px]">
                      <div className="text-slate-500 dark:text-slate-400 italic">
                        {t.doctorWorkspace.historicalContextNotice}
                      </div>
                      {newModalClinicalContext.chronicConditions.length > 0 && (
                        <div>
                          <strong>Chronic Conditions:</strong>{' '}
                          {newModalClinicalContext.chronicConditions
                            .map((c) => `${c.conditionName} (${c.status})`)
                            .join(', ')}
                        </div>
                      )}
                      {newModalClinicalContext.activeCarePlans.length > 0 && (
                        <div>
                          <strong>Active Care Plans:</strong>{' '}
                          {newModalClinicalContext.activeCarePlans
                            .map((cp) => `${cp.carePlanNumber} (${cp.department})`)
                            .join(', ')}
                        </div>
                      )}
                      {newModalClinicalContext.historicalConsultations.length > 0 ? (
                        <div className="space-y-1">
                          <strong>Recent Past Encounters (Read-Only):</strong>
                          {newModalClinicalContext.historicalConsultations.slice(0, 3).map((hc) => (
                            <div
                              key={hc.id}
                              className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                            >
                              <span className="font-mono text-slate-400">{hc.date}</span> ·{' '}
                              <strong>{hc.diagnosis}</strong> · {hc.doctorName}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-slate-400">No prior clinic consultations recorded.</div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Phase 76: Structured Clinical Documentation Template Selector */}
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-teal-600" />
                    <span>Clinical Documentation Template (Structured Prompts Only)</span>
                  </label>
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedTemplateId(nextId);
                      const tmpl = clinicalDocTemplates.find((tItem) => tItem.id === nextId);
                      if (tmpl) {
                        const prev = buildTemplateDraftPreview({
                          template: tmpl,
                          existingStructuredSections: structuredSections,
                        });
                        setStructuredSections(prev.structuredSections);
                      } else {
                        setStructuredSections({});
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">Free-Form Consultation Note</option>
                    {clinicalDocTemplates.map((tmpl) => (
                      <option key={tmpl.id} value={tmpl.id}>
                        {tmpl.name} ({tmpl.category} · v{tmpl.version})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedTemplate && (
                  <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                    {selectedTemplate.fields.map((field) => (
                      <div key={field.key}>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                          {field.label}
                          {field.required ? ' *' : ''}
                        </label>
                        <textarea
                          rows={2}
                          required={field.required && documentationStatus === 'Completed'}
                          value={structuredSections[field.key] || ''}
                          onChange={(e) =>
                            setStructuredSections((prev) => ({
                              ...prev,
                              [field.key]: e.target.value,
                            }))
                          }
                          placeholder={field.placeholder || 'Enter clinician documentation...'}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Vitals row */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[10px] block">
                  Latest Vitals Measurement
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">BP</label>
                    <input
                      type="text"
                      value={bp}
                      onChange={(e) => setBp(e.target.value)}
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Pulse</label>
                    <input
                      type="number"
                      value={pulse}
                      onChange={(e) => setPulse(Number(e.target.value))}
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Temp (°F)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={temp}
                      onChange={(e) => setTemp(Number(e.target.value))}
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Weight (kg)</label>
                    <input
                      type="number"
                      value={weight}
                      onChange={(e) => setWeight(Number(e.target.value))}
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">SpO2 (%)</label>
                    <input
                      type="number"
                      value={spo2}
                      onChange={(e) => setSpo2(Number(e.target.value))}
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Chief Complaints *</label>
                <input
                  type="text"
                  required={documentationStatus === 'Completed'}
                  value={chiefComplaints}
                  onChange={(e) => setChiefComplaints(e.target.value)}
                  placeholder="Enter presenting symptoms for current visit..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Examination Notes</label>
                <textarea
                  rows={2}
                  value={examinationNotes}
                  onChange={(e) => setExaminationNotes(e.target.value)}
                  placeholder="Document physician-observed physical examination findings..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Diagnosis (Physician-Entered) *</label>
                <input
                  type="text"
                  required={documentationStatus === 'Completed'}
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder="Enter clinical diagnosis / impression..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Treatment &amp; Care Plan</label>
                <textarea
                  rows={2}
                  value={treatmentPlan}
                  onChange={(e) => setTreatmentPlan(e.target.value)}
                  placeholder="Specify clinical management plan, investigations, and return precautions..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                />
              </div>

              {/* Prescription Builder Rows */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[11px]">
                    Prescription Builder (Rx) · Optional
                  </span>
                  <button
                    type="button"
                    onClick={addRxRow}
                    className="text-xs text-teal-600 dark:text-teal-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Medicine
                  </button>
                </div>

                <div className="space-y-2">
                  {rxRows.map((rx, idx) => {
                    const availHint = rx.medicineName.trim()
                      ? newModalRxAvailability.find(
                          (h) => h.medicineName.toLowerCase() === rx.medicineName.trim().toLowerCase()
                        )
                      : undefined;
                    return (
                    <div key={idx} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-800 dark:text-slate-200">Medicine #{idx + 1}</span>
                          {availHint && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold ${
                                availHint.status === 'In Stock'
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : availHint.status === 'Low Stock'
                                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              }`}
                            >
                              {availHint.status} ({availHint.availableStock})
                            </span>
                          )}
                        </div>
                        {rxRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeRxRow(idx)}
                            className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          type="text"
                          value={rx.medicineName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRxRows((prev) => prev.map((item, i) => i === idx ? { ...item, medicineName: val } : item));
                          }}
                          placeholder="Medicine Name (Optional)"
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded"
                        />
                        <input
                          type="text"
                          required={Boolean(rx.medicineName.trim())}
                          value={rx.dosage}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRxRows((prev) => prev.map((item, i) => i === idx ? { ...item, dosage: val } : item));
                          }}
                          placeholder="Strength (e.g. 500mg)"
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded"
                        />
                        <input
                          type="text"
                          required={Boolean(rx.medicineName.trim())}
                          value={rx.frequency}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRxRows((prev) => prev.map((item, i) => i === idx ? { ...item, frequency: val } : item));
                          }}
                          placeholder="Frequency (1-0-1)"
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded"
                        />
                        <input
                          type="text"
                          required={Boolean(rx.medicineName.trim())}
                          value={rx.duration}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRxRows((prev) => prev.map((item, i) => i === idx ? { ...item, duration: val } : item));
                          }}
                          placeholder="Duration (5 Days)"
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded"
                        />
                      </div>
                      <input
                        type="text"
                        value={rx.instructions}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRxRows((prev) => prev.map((item, i) => i === idx ? { ...item, instructions: val } : item));
                        }}
                        placeholder="Instructions (e.g. Take after food with warm water)"
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border rounded text-[11px]"
                      />
                    </div>
                  )})}
                </div>
              </div>

              {/* Live Prescription Allergy Safety Check & Doctor Acknowledgement (New Modal) */}
              {(newModalPatientAllergies.length > 0 || newModalAllergyCheck?.hasWarnings) && (
                <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-rose-800 dark:text-rose-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>
                        Patient Allergy Check ({newModalPatientAllergies.length} active record(s))
                      </span>
                    </span>
                    {newModalAllergyCheck?.hasWarnings && (
                      <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                        {newModalAllergyCheck.warnings.length} Rx Warning(s)
                      </span>
                    )}
                  </div>

                  {newModalPatientAllergies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {newModalPatientAllergies.map((a) => (
                        <span
                          key={a.id}
                          className={`px-2 py-0.5 rounded border text-[11px] ${
                            a.status === 'Doctor Verified'
                              ? 'bg-rose-100 border-rose-300 text-rose-900 font-semibold'
                              : 'bg-amber-50 border-amber-300 text-amber-900'
                          }`}
                        >
                          {a.substance} · {a.severity} [{a.status}]
                        </span>
                      ))}
                    </div>
                  )}

                  {newModalAllergyCheck?.hasWarnings && (
                    <div className="space-y-2">
                      {newModalAllergyCheck.warnings.map((w, wi) => (
                        <div
                          key={wi}
                          className={`p-2 rounded-lg border text-[11px] ${
                            w.warningLevel === 'CRITICAL_DOCTOR_VERIFIED'
                              ? 'bg-rose-100/90 border-rose-300 text-rose-900'
                              : 'bg-amber-50 border-amber-300 text-amber-900'
                          }`}
                        >
                          <div className="font-bold">
                            [{w.warningLevel === 'CRITICAL_DOCTOR_VERIFIED' ? 'CRITICAL' : w.severity}] {w.medicineName} ↔ {w.matchedSubstance} ({w.verificationStatus})
                          </div>
                          <div>
                            {w.matchType}{w.matchedIngredient ? ` · ${w.matchedIngredient}` : ''} — Reaction: {w.reportedReaction}
                          </div>
                        </div>
                      ))}

                      <div className="text-[10px] text-slate-600 dark:text-slate-400 italic">
                        {INGREDIENT_MAPPING_LIMITATION_NOTICE}
                      </div>

                      {isDoctor && initialRxStatus === 'Approved' && (
                        <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 space-y-2">
                          <div className="font-bold text-rose-800 dark:text-rose-300">
                            Mandatory Doctor Acknowledgement to Approve Prescription
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Clinical Justification *</label>
                            <input
                              type="text"
                              value={newAckJustification}
                              onChange={(e) => setNewAckJustification(e.target.value)}
                              placeholder="Explain why benefit outweighs allergy risk or alternative unavailable"
                              className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Benefit-Risk Assessment *</label>
                            <input
                              type="text"
                              value={newAckBenefitRisk}
                              onChange={(e) => setNewAckBenefitRisk(e.target.value)}
                              placeholder="Document monitoring plan / desensitization / clinical risk balance"
                              className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                            />
                          </div>
                          <label className="flex items-center gap-2 font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newAckProceed}
                              onChange={(e) => setNewAckProceed(e.target.checked)}
                            />
                            <span>
                              I acknowledge the allergy alert and clinically authorize prescribing this medication.
                            </span>
                          </label>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Clinical Notes & Advice</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Low sodium diet advised. Regular BP monitoring."
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Follow-up (Days)</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={followUpDays}
                    onChange={(e) => setFollowUpDays(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Documentation Save Mode</label>
                  <select
                    value={documentationStatus}
                    onChange={(e) =>
                      setDocumentationStatus(e.target.value as 'Completed' | 'Draft')
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Completed">Complete Consultation Documentation</option>
                    <option value="Draft">Save Incomplete Consultation as Draft</option>
                  </select>
                </div>
                {isDoctor ? (
                  <div>
                    <label className="block font-semibold mb-1">Prescription Release Status</label>
                    <select
                      value={documentationStatus === 'Draft' ? 'Draft' : initialRxStatus}
                      disabled={documentationStatus === 'Draft'}
                      onChange={(e) =>
                        setInitialRxStatus(e.target.value as PrescriptionApprovalStatus)
                      }
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="Approved">Approved &amp; Release to Patient Portal</option>
                      <option value="Draft">Save as Draft (Internal Review Only)</option>
                    </select>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[11px] flex items-center">
                    Only an active Doctor can approve or release prescriptions. This record will be saved as Draft pending Doctor sign-off.
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={handleRequestCloseNewModal}
                  className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || activePatients.length === 0}
                  className="px-5 py-2 font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSaving ? (
                    <Loader2 className="w-4 h-4 animate-spin text-teal-300" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-teal-300" />
                  )}
                  <span>
                    {isSaving
                      ? 'Saving Consultation...'
                      : documentationStatus === 'Draft'
                        ? 'Save Draft Consultation'
                        : isDoctor && initialRxStatus === 'Approved'
                          ? 'Save & Approve Prescription'
                          : 'Save as Draft Rx'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Amend Clinical Consultation Modal (Doctor Only, Revision-Preserving) */}
      {isAmendModalOpen && activeConsultation && isDoctor && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl p-6 my-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Amend Clinical Consultation (Preserves Revision Audit Trail)
                </h3>
                <p className="text-xs text-slate-500">
                  {activeConsultation.patientName} · Current Revision #{activeConsultation.revisionNumber || 1}
                </p>
              </div>
              <button
                onClick={() => setIsAmendModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAmendConsultation} className="space-y-3 text-xs max-h-[70vh] overflow-y-auto">
              {amendError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{amendError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Reason for Clinical Amendment *</label>
                <input
                  type="text"
                  required
                  value={amendReason}
                  onChange={(e) => setAmendReason(e.target.value)}
                  placeholder="e.g. Updated dosage after reviewing lab Creatinine report"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">BP</label>
                  <input
                    type="text"
                    value={amendBp}
                    onChange={(e) => setAmendBp(e.target.value)}
                    className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">Pulse</label>
                  <input
                    type="number"
                    value={amendPulse}
                    onChange={(e) => setAmendPulse(Number(e.target.value))}
                    className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">Temp (°F)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={amendTemp}
                    onChange={(e) => setAmendTemp(Number(e.target.value))}
                    className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">Weight</label>
                  <input
                    type="number"
                    value={amendWeight}
                    onChange={(e) => setAmendWeight(Number(e.target.value))}
                    className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">SpO2</label>
                  <input
                    type="number"
                    value={amendSpo2}
                    onChange={(e) => setAmendSpo2(Number(e.target.value))}
                    className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border rounded font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Chief Complaints *</label>
                <input
                  type="text"
                  required
                  value={amendComplaints}
                  onChange={(e) => setAmendComplaints(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Examination Notes</label>
                <textarea
                  rows={2}
                  value={amendExaminationNotes}
                  onChange={(e) => setAmendExaminationNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Diagnosis *</label>
                <input
                  type="text"
                  required
                  value={amendDiagnosis}
                  onChange={(e) => setAmendDiagnosis(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Treatment &amp; Care Plan</label>
                <textarea
                  rows={2}
                  value={amendTreatmentPlan}
                  onChange={(e) => setAmendTreatmentPlan(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                />
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[11px]">
                    Prescription Orders (Rx)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAmendRxRows((prev) => [
                        ...prev,
                        {
                          medicineName: '',
                          dosage: '',
                          frequency: '1-0-1',
                          duration: '5 Days',
                          instructions: '',
                        },
                      ])
                    }
                    className="text-xs text-teal-600 dark:text-teal-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Medicine
                  </button>
                </div>
                {amendRxRows.map((rx, idx) => (
                  <div key={idx} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        type="text"
                        required
                        value={rx.medicineName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAmendRxRows((prev) => prev.map((item, i) => (i === idx ? { ...item, medicineName: val } : item)));
                        }}
                        placeholder="Medicine"
                        className="px-2 py-1.5 bg-white dark:bg-slate-900 border rounded"
                      />
                      <input
                        type="text"
                        required
                        value={rx.dosage}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAmendRxRows((prev) => prev.map((item, i) => (i === idx ? { ...item, dosage: val } : item)));
                        }}
                        placeholder="Dosage"
                        className="px-2 py-1.5 bg-white dark:bg-slate-900 border rounded"
                      />
                      <input
                        type="text"
                        required
                        value={rx.frequency}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAmendRxRows((prev) => prev.map((item, i) => (i === idx ? { ...item, frequency: val } : item)));
                        }}
                        placeholder="Frequency"
                        className="px-2 py-1.5 bg-white dark:bg-slate-900 border rounded"
                      />
                      <input
                        type="text"
                        required
                        value={rx.duration}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAmendRxRows((prev) => prev.map((item, i) => (i === idx ? { ...item, duration: val } : item)));
                        }}
                        placeholder="Duration"
                        className="px-2 py-1.5 bg-white dark:bg-slate-900 border rounded"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={rx.instructions}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAmendRxRows((prev) => prev.map((item, i) => (i === idx ? { ...item, instructions: val } : item)));
                        }}
                        placeholder="Instructions"
                        className="flex-1 px-2 py-1.5 bg-white dark:bg-slate-900 border rounded text-[11px]"
                      />
                      {amendRxRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setAmendRxRows((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Clinical Notes</label>
                  <textarea
                    rows={2}
                    value={amendNotes}
                    onChange={(e) => setAmendNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Follow-up (Days)</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={amendFollowUpDays}
                    onChange={(e) => setAmendFollowUpDays(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-mono"
                  />
                </div>
              </div>

              {amendModalAllergyCheck?.hasWarnings && (
                <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 space-y-2 text-xs">
                  <div className="font-bold text-rose-800 dark:text-rose-200 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      {amendModalAllergyCheck.warnings.length} Allergy Warning(s) Detected for Amended Rx
                    </span>
                  </div>
                  {amendModalAllergyCheck.warnings.map((w, wi) => (
                    <div
                      key={wi}
                      className="p-2 rounded border border-rose-300 bg-white/80 dark:bg-slate-900 text-[11px] text-rose-900 dark:text-rose-200"
                    >
                      <strong>[{w.warningLevel === 'CRITICAL_DOCTOR_VERIFIED' ? 'CRITICAL' : w.severity}]</strong> {w.medicineName} ↔ {w.matchedSubstance} ({w.verificationStatus}) — {w.reportedReaction}{w.matchedIngredient ? ` [${w.matchedIngredient}]` : ''}
                    </div>
                  ))}
                  <div className="text-[10px] text-slate-600 dark:text-slate-400 italic">
                    {INGREDIENT_MAPPING_LIMITATION_NOTICE}
                  </div>
                  {amendRxStatus === 'Approved' && (
                    <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-rose-300 space-y-2">
                      <div>
                        <label className="block font-semibold mb-1">Clinical Justification *</label>
                        <input
                          type="text"
                          value={amendAckJustification}
                          onChange={(e) => setAmendAckJustification(e.target.value)}
                          placeholder="Clinical rationale for overriding warning"
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Benefit-Risk Assessment *</label>
                        <input
                          type="text"
                          value={amendAckBenefitRisk}
                          onChange={(e) => setAmendAckBenefitRisk(e.target.value)}
                          placeholder="Benefit-risk & monitoring plan"
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      </div>
                      <label className="flex items-center gap-2 font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={amendAckProceed}
                          onChange={(e) => setAmendAckProceed(e.target.checked)}
                        />
                        <span>Confirm Doctor override acknowledgement for amended prescription</span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Prescription Release Status</label>
                <select
                  value={amendRxStatus}
                  onChange={(e) => setAmendRxStatus(e.target.value as PrescriptionApprovalStatus)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Approved">Approved & Release to Patient Portal</option>
                  <option value="Draft">Draft (Internal Review Only)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setIsAmendModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAmending}
                  className="px-5 py-2 font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 rounded-lg cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isAmending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>{isAmending ? 'Saving Amendment...' : 'Save Revision'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Follow-up Recommendation Modal */}
      {isFollowUpModalOpen && activeConsultation && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Record Follow-up Recommendation
                </h3>
                <p className="text-[11px] text-slate-500">
                  {activeConsultation.patientName} · {activeConsultation.doctorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !fuSaving && setIsFollowUpModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (fuSaving) return;
                setFuError(null);
                setFuSaving(true);
                try {
                  const saved = await createFollowUpRecommendation({
                    patientId: activeConsultation.patientId,
                    consultationId: activeConsultation.id,
                    department: fuDepartment,
                    recommendedDate: fuDate,
                    reason: fuReason,
                    doctorApproved: fuDoctorApproved,
                    idempotencyKey: fuIdemRef.current,
                  });
                  setIsFollowUpModalOpen(false);
                  setFuSuccessMsg(
                    `Follow-up saved for ${saved.recommendedDate} (${saved.status}).`
                  );
                } catch (err: any) {
                  setFuError(err?.message || 'Unable to save follow-up recommendation.');
                } finally {
                  setFuSaving(false);
                }
              }}
              className="p-5 space-y-3.5"
            >
              {fuError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{fuError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Department *</label>
                  <select
                    value={fuDepartment}
                    onChange={(e) => setFuDepartment(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {departments.map((dep) => (
                      <option key={dep.id} value={dep.name}>
                        {dep.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Doctor-Entered Follow-up Date *
                  </label>
                  <input
                    type="date"
                    required
                    min={activeConsultation.date}
                    value={fuDate}
                    onChange={(e) => setFuDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Doctor-Entered Follow-up Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  maxLength={280}
                  value={fuReason}
                  onChange={(e) => setFuReason(e.target.value)}
                  placeholder="Enter exact clinical follow-up objective"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fuDoctorApproved}
                  onChange={(e) => setFuDoctorApproved(e.target.checked)}
                />
                <span>Approve &amp; display in Patient Portal</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsFollowUpModalOpen(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={fuSaving}
                  className="px-4 py-2 bg-slate-900 dark:bg-teal-600 text-white font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {fuSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Follow-up</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Doctor Diagnostic Test Order Modal */}
      {isLabOrderModalOpen && activeConsultation && isDoctor && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden text-xs my-6">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-teal-600" />
                  <span>Order Diagnostic &amp; Laboratory Tests</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  {activeConsultation.patientName} · Consultation #{activeConsultation.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !labOrderSaving && setIsLabOrderModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (labOrderSaving) return;
                setLabOrderError(null);
                setLabOrderSaving(true);
                try {
                  const created = await createDiagnosticOrder({
                    patientId: activeConsultation.patientId,
                    consultationId: activeConsultation.id,
                    selectedTestIds: labSelectedTestIds,
                    selectedPackageIds: labSelectedPkgIds,
                    clinicalReason: labClinicalReason,
                    priority: labPriority,
                    orderingBranchId: resolveRecordBranchId(activeConsultation.branchId),
                    performingBranchId: labPerformingBranchId,
                    crossBranchAuthorized: labCrossBranchAuthorized,
                    idempotencyKey: labOrderIdemRef.current,
                  });
                  setIsLabOrderModalOpen(false);
                  setLabOrderSuccess(
                    `Diagnostic Order ${created.orderNumber} (${created.tests.length} test${created.tests.length === 1 ? '' : 's'}) queued for sample collection.`
                  );
                } catch (err: any) {
                  setLabOrderError(err?.message || 'Unable to create diagnostic test order.');
                } finally {
                  setLabOrderSaving(false);
                }
              }}
              className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto"
            >
              {labOrderError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{labOrderError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Performing Laboratory Branch *</label>
                  <select
                    value={labPerformingBranchId}
                    onChange={(e) => {
                      setLabPerformingBranchId(e.target.value);
                      setLabSelectedTestIds([]);
                      setLabSelectedPkgIds([]);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {branches
                      .filter((b) => b.active)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.code})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Order Priority *</label>
                  <select
                    value={labPriority}
                    onChange={(e) => setLabPriority(e.target.value as DiagnosticOrderPriority)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Routine">Routine</option>
                    <option value="Urgent">Urgent</option>
                    <option value="STAT">STAT (Immediate)</option>
                  </select>
                </div>
              </div>

              {resolveRecordBranchId(activeConsultation.branchId) !== labPerformingBranchId && (
                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={labCrossBranchAuthorized}
                    onChange={(e) => setLabCrossBranchAuth(e.target.checked)}
                  />
                  <span>
                    Explicitly authorize cross-branch laboratory referral from ordering branch
                  </span>
                </label>
              )}

              <div>
                <label className="block font-semibold mb-1">Clinical Reason / Indication *</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={labClinicalReason}
                  onChange={(e) => setLabClinicalReason(e.target.value)}
                  placeholder="Enter clinical reason for ordering these tests"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-semibold">
                  Diagnostic Tests Available at Selected Branch *
                </label>
                <div className="max-h-44 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                  {diagnosticTests
                    .filter(
                      (t) => t.active && t.branchIds.includes(labPerformingBranchId)
                    )
                    .map((test) => {
                      const checked = labSelectedTestIds.includes(test.id);
                      return (
                        <label
                          key={test.id}
                          className="flex items-center justify-between gap-2 p-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setLabSelectedTestIds((prev) =>
                                  e.target.checked
                                    ? [...prev, test.id]
                                    : prev.filter((id) => id !== test.id)
                                )
                              }
                            />
                            <div>
                              <span className="font-mono font-semibold">{test.testCode}</span> ·{' '}
                              <span className="font-medium">{test.name}</span>
                              <div className="text-[10px] text-slate-500">
                                {test.sampleType} · {test.turnaroundHours}h TAT
                              </div>
                            </div>
                          </div>
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                            {formatCurrency(test.price)}
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>

              {diagnosticPackages.some(
                (p) => p.active && p.branchIds.includes(labPerformingBranchId)
              ) && (
                <div className="space-y-1.5">
                  <label className="block font-semibold">Optional Diagnostic Packages</label>
                  <div className="space-y-1.5 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5">
                    {diagnosticPackages
                      .filter((p) => p.active && p.branchIds.includes(labPerformingBranchId))
                      .map((pkg) => {
                        const checked = labSelectedPkgIds.includes(pkg.id);
                        return (
                          <label key={pkg.id} className="flex items-center justify-between cursor-pointer">
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setLabSelectedPkgIds((prev) =>
                                    e.target.checked
                                      ? [...prev, pkg.id]
                                      : prev.filter((id) => id !== pkg.id)
                                  )
                                }
                              />
                              <span>
                                <strong className="font-mono">{pkg.packageCode}</strong> · {pkg.name} (
                                {pkg.testIds.length} tests)
                              </span>
                            </div>
                            <span className="font-mono font-semibold">
                              {formatCurrency(pkg.packagePrice)}
                            </span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsLabOrderModalOpen(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    labOrderSaving ||
                    (labSelectedTestIds.length === 0 && labSelectedPkgIds.length === 0)
                  }
                  className="px-4 py-2 bg-slate-900 dark:bg-teal-600 text-white font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {labOrderSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Issue Diagnostic Order</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Doctor Radiology & Imaging Order Modal */}
      {isImgOrderModalOpen && activeConsultation && isDoctor && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden text-xs my-6">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Scan className="w-4 h-4 text-teal-600" />
                  <span>Order Radiology &amp; Imaging Study</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  {activeConsultation.patientName} · Consultation #{activeConsultation.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !imgOrderSaving && setIsImgOrderModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (imgOrderSaving) return;
                setImgOrderError(null);
                setImgOrderSaving(true);
                try {
                  const created = await createImagingOrder({
                    patientId: activeConsultation.patientId,
                    consultationId: activeConsultation.id,
                    selectedTestIds: imgSelectedTestIds,
                    clinicalIndication: imgClinicalIndication,
                    priority: imgPriority,
                    orderingBranchId: resolveRecordBranchId(activeConsultation.branchId),
                    performingBranchId: imgPerformingBranchId,
                    assignedFacility: imgAssignedFacility || undefined,
                    crossBranchAuthorized: imgCrossBranchAuthorized,
                    idempotencyKey: imgOrderIdemRef.current,
                  });
                  setIsImgOrderModalOpen(false);
                  setImgOrderSuccess(
                    `Imaging Order ${created.orderNumber} (${created.studies.length} ${created.studies.length === 1 ? 'study' : 'studies'}) submitted for scheduling.`
                  );
                } catch (err: any) {
                  setImgOrderError(err?.message || 'Unable to create imaging order.');
                } finally {
                  setImgOrderSaving(false);
                }
              }}
              className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto"
            >
              {imgOrderError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{imgOrderError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Performing Imaging Branch *</label>
                  <select
                    value={imgPerformingBranchId}
                    onChange={(e) => {
                      setImgPerformingBranchId(e.target.value);
                      setImgSelectedTestIds([]);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {branches
                      .filter((b) => b.active)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.code})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Order Priority *</label>
                  <select
                    value={imgPriority}
                    onChange={(e) => setImgPriority(e.target.value as ImagingOrderPriority)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Routine">Routine</option>
                    <option value="Urgent">Urgent</option>
                    <option value="STAT">STAT (Immediate)</option>
                  </select>
                </div>
              </div>

              {resolveRecordBranchId(activeConsultation.branchId) !== imgPerformingBranchId && (
                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={imgCrossBranchAuthorized}
                    onChange={(e) => setImgCrossBranchAuth(e.target.checked)}
                  />
                  <span>
                    Explicitly authorize cross-branch imaging referral from ordering branch
                  </span>
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Clinical Indication *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={imgClinicalIndication}
                    onChange={(e) => setImgClinicalIndication(e.target.value)}
                    placeholder="Clinical indication for imaging study"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Assigned Imaging Facility (Optional)</label>
                  <input
                    type="text"
                    value={imgAssignedFacility}
                    onChange={(e) => setImgAssignedFacility(e.target.value)}
                    placeholder="e.g. Main Wing X-Ray Suite"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block font-semibold">
                  Configured Imaging Procedures Available at Selected Branch *
                </label>
                <div className="max-h-48 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                  {imagingTests
                    .filter((item) => isImagingTestAvailableAtBranch(item, imgPerformingBranchId))
                    .map((item) => {
                      const checked = imgSelectedTestIds.includes(item.id);
                      return (
                        <label
                          key={item.id}
                          className="flex items-center justify-between gap-2 p-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setImgSelectedTestIds((prev) =>
                                  e.target.checked
                                    ? [...prev, item.id]
                                    : prev.filter((id) => id !== item.id)
                                )
                              }
                            />
                            <div>
                              <span className="font-mono font-semibold">{item.testCode}</span> ·{' '}
                              <span className="font-medium">{item.name}</span>
                              <div className="text-[10px] text-slate-500">
                                {item.modality} · {item.bodyRegion} · {item.turnaroundHours}h TAT
                              </div>
                            </div>
                          </div>
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                            {formatCurrency(item.price)}
                          </span>
                        </label>
                      );
                    })}
                  {imagingTests.filter((item) =>
                    isImagingTestAvailableAtBranch(item, imgPerformingBranchId)
                  ).length === 0 && (
                    <div className="p-4 text-center text-slate-500">
                      No imaging modalities are configured as available at this branch.
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsImgOrderModalOpen(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={imgOrderSaving || imgSelectedTestIds.length === 0}
                  className="px-4 py-2 bg-slate-900 dark:bg-teal-600 text-white font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {imgOrderSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Issue Imaging Order</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Diagnostic Report Preview Modal */}
      <DiagnosticReportPrintModal
        result={labReportModalTarget?.result || null}
        order={
          labReportModalTarget
            ? diagnosticOrders.find((o) => o.id === labReportModalTarget.orderId) || null
            : null
        }
        isOpen={Boolean(labReportModalTarget)}
        onClose={() => setLabReportModalTarget(null)}
      />

      {/* Radiology Imaging Report Preview Modal */}
      <ImagingReportPrintModal
        report={imgReportModalTarget?.report || null}
        order={
          imgReportModalTarget
            ? imagingOrders.find((o) => o.id === imgReportModalTarget.orderId) || null
            : null
        }
        isOpen={Boolean(imgReportModalTarget)}
        onClose={() => setImgReportModalTarget(null)}
      />

      {/* Printable Prescription Modal */}
      <PrescriptionPrintModal
        consultation={activeConsultation}
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        onApprove={async () => {
          if (!activeConsultation) return;
          setActionError(null);
          if (
            activeConsultationAllergyCheck?.hasWarnings &&
            !activeConsultation.allergyWarningAcknowledgement?.proceededDespiteWarning
          ) {
            setIsPrintModalOpen(false);
            setApproveAckError(null);
            setApproveAckProceed(false);
            setApproveAckJustification('');
            setApproveAckBenefitRisk('');
            setIsApproveAckModalOpen(true);
            return;
          }
          try {
            await setConsultationApprovalStatus(activeConsultation.id, 'Approved');
            setSelectedConsultation((prev) =>
              prev ? { ...prev, prescriptionStatus: 'Approved' } : prev
            );
          } catch (err: any) {
            setActionError(err?.message || 'Unable to approve prescription.');
            throw err;
          }
        }}
      />

      {/* Doctor Allergy Warning Acknowledgement Modal for Draft -> Approved Transition */}
      {isApproveAckModalOpen && activeConsultation && activeConsultationAllergyCheck && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-xs my-6">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-rose-50/70 dark:bg-rose-950/30">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-rose-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Doctor Allergy Warning Acknowledgement Required
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {activeConsultation.patientName} · {activeConsultationAllergyCheck.warnings.length} warning(s)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsApproveAckModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setApproveAckError(null);
                if (!approveAckProceed || approveAckJustification.trim().length < 5 || approveAckBenefitRisk.trim().length < 5) {
                  setApproveAckError('Please enter clinical justification, benefit-risk assessment, and confirm acknowledgement.');
                  return;
                }
                setIsTogglingApproval(true);
                try {
                  const ack: AllergyWarningAcknowledgement = {
                    acknowledgedByDoctorUid: currentUser?.id || 'doctor',
                    acknowledgedByDoctorName: currentUser?.name || activeConsultation.doctorName,
                    acknowledgedAt: new Date().toISOString(),
                    clinicalJustification: approveAckJustification.trim(),
                    benefitRiskAssessment: approveAckBenefitRisk.trim(),
                    proceededDespiteWarning: true,
                    warningsAcknowledged: activeConsultationAllergyCheck.warnings,
                  };
                  await setConsultationApprovalStatus(activeConsultation.id, 'Approved', ack);
                  setSelectedConsultation((prev) =>
                    prev ? { ...prev, prescriptionStatus: 'Approved', allergyWarningAcknowledgement: ack } : prev
                  );
                  setIsApproveAckModalOpen(false);
                } catch (err: any) {
                  setApproveAckError(err?.message || 'Unable to approve prescription.');
                } finally {
                  setIsTogglingApproval(false);
                }
              }}
              className="p-5 space-y-3"
            >
              {approveAckError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
                  {approveAckError}
                </div>
              )}
              <div className="space-y-1.5">
                {activeConsultationAllergyCheck.warnings.map((w, wi) => (
                  <div key={wi} className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px]">
                    <strong>[{w.warningLevel === 'CRITICAL_DOCTOR_VERIFIED' ? 'CRITICAL' : w.severity}]</strong> {w.medicineName} ↔ {w.matchedSubstance} ({w.verificationStatus})
                    <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                      {w.matchType}{w.matchedIngredient ? ` · ${w.matchedIngredient}` : ''} — Reaction: {w.reportedReaction}
                    </div>
                  </div>
                ))}
              </div>
              <div className="text-[10px] text-slate-500 italic">
                {INGREDIENT_MAPPING_LIMITATION_NOTICE}
              </div>
              <div>
                <label className="block font-semibold mb-1">Clinical Justification *</label>
                <textarea
                  rows={2}
                  required
                  minLength={5}
                  value={approveAckJustification}
                  onChange={(e) => setApproveAckJustification(e.target.value)}
                  placeholder="Clinical justification for prescribing despite allergy warning"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Benefit-Risk Assessment *</label>
                <textarea
                  rows={2}
                  required
                  minLength={5}
                  value={approveAckBenefitRisk}
                  onChange={(e) => setApproveAckBenefitRisk(e.target.value)}
                  placeholder="Document risk mitigation & monitoring"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={approveAckProceed}
                  onChange={(e) => setApproveAckProceed(e.target.checked)}
                />
                <span>I acknowledge the allergy alerts and authorize this prescription</span>
              </label>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsApproveAckModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isTogglingApproval}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isTogglingApproval ? 'Approving...' : 'Acknowledge & Approve Rx'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isRejectRxOpen && activeConsultation && isDoctor && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t.doctorWorkspace.rejectDraftRx}
              </h3>
              <button
                type="button"
                onClick={() => setIsRejectRxOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (rejectRxSaving) return;
                setRejectRxSaving(true);
                setActionError(null);
                try {
                  const updated = await rejectConsultationPrescription({
                    consultationId: activeConsultation.id,
                    rejectionReason: rejectRxReason,
                  });
                  setSelectedConsultation(updated);
                  setIsRejectRxOpen(false);
                } catch (err: any) {
                  setActionError(err?.message || 'Unable to reject draft prescription.');
                } finally {
                  setRejectRxSaving(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">
                  {t.doctorWorkspace.rejectionReasonLabel} *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={4}
                  value={rejectRxReason}
                  onChange={(e) => setRejectRxReason(e.target.value)}
                  placeholder="Specify clinical reason for rejecting draft prescription..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsRejectRxOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rejectRxSaving || rejectRxReason.trim().length < 4}
                  className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                >
                  {rejectRxSaving ? 'Saving...' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isDischargeSummaryModalOpen && activeConsultation && (
        <DischargeSummaryModal
          consultation={activeConsultation}
          branchName={
            branches.find((b) => b.id === resolveRecordBranchId(activeConsultation.branchId))
              ?.name || resolveRecordBranchId(activeConsultation.branchId)
          }
          existingSummary={
            dischargeSummaries.find((ds) => ds.consultationId === activeConsultation.id) || null
          }
          prescriptions={prescriptions}
          diagnosticOrders={diagnosticOrders}
          diagnosticResults={diagnosticResults}
          imagingOrders={imagingOrders}
          imagingReports={imagingReports}
          followUps={followUps}
          isDoctor={isDoctor}
          onClose={() => setIsDischargeSummaryModalOpen(false)}
          onSaveDraft={saveDischargeSummaryDraft}
          onApprove={approveDischargeSummary}
          onAmend={amendDischargeSummary}
        />
      )}
    </div>
  );
};
