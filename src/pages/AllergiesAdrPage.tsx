import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  History,
  FileWarning,
  Pill,
  Clock,
  Lock,
  Edit3,
  Stethoscope,
  X,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import {
  AllergyCategory,
  AllergyInfoSource,
  AllergySeverity,
  AllergyVerificationStatus,
  AdrReactionType,
  AdrResolutionStatus,
  AdrSeverity,
  AdverseDrugReactionRecord,
  PatientAllergyRecord,
} from '../types/clinic';
import { formatClinicDate, formatClinicDateTime } from '../lib/clinicFormatting';

type PageTab = 'allergies' | 'queue' | 'adrs';

function severityBadgeClass(severity: string): string {
  switch (severity) {
    case 'Life-Threatening':
    case 'Severe':
      return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800';
    case 'Moderate':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800';
    case 'Mild':
      return 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800';
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700';
  }
}

function allergyStatusBadgeClass(status: AllergyVerificationStatus): string {
  switch (status) {
    case 'Doctor Verified':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800';
    case 'Patient Reported':
    case 'Pending Doctor Review':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800';
    case 'Ruled Out':
      return 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 line-through';
    case 'Unconfirmed':
    case 'Resolved or Inactive':
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700';
  }
}

function adrStatusBadgeClass(status: AdrResolutionStatus): string {
  switch (status) {
    case 'Confirmed':
      return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800';
    case 'Reported':
    case 'Under Review':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800';
    case 'Not Confirmed':
    case 'Closed':
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700';
  }
}

export const AllergiesAdrPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    patients,
    medicines,
    prescriptions,
    dispensings,
    patientAllergies,
    adverseDrugReactions,
    clinicSettings,
    canPerform,
    createPatientAllergy,
    verifyPatientAllergy,
    ruleOutPatientAllergy,
    updatePatientAllergyStatus,
    amendPatientAllergy,
    reportAdverseDrugReaction,
    reviewAdverseDrugReaction,
  } = useData();

  const isDoctor = currentUser?.role === 'Doctor';
  const isPharmacist = currentUser?.role === 'Pharmacist';
  const canCreate = canPerform('allergiesAdr', 'create');

  const [activeTab, setActiveTab] = useState<PageTab>('allergies');
  const [searchTerm, setSearchTerm] = useState('');
  const [patientFilter, setPatientFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Record New Allergy Modal
  const [isAddAllergyOpen, setIsAddAllergyOpen] = useState(false);
  const [newAlgPatientId, setNewAlgPatientId] = useState('');
  const [newAlgSubstance, setNewAlgSubstance] = useState('');
  const [newAlgIngredients, setNewAlgIngredients] = useState('');
  const [newAlgCategory, setNewAlgCategory] = useState<AllergyCategory>('Medication');
  const [newAlgReaction, setNewAlgReaction] = useState('');
  const [newAlgSeverity, setNewAlgSeverity] = useState<AllergySeverity>('Moderate');
  const [newAlgDate, setNewAlgDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newAlgSource, setNewAlgSource] = useState<AllergyInfoSource>('Patient Reported');
  const [newAlgInitialStatus, setNewAlgInitialStatus] =
    useState<AllergyVerificationStatus>('Pending Doctor Review');
  const [newAlgNotes, setNewAlgNotes] = useState('');

  // Verify / Rule Out Modal (Doctor only)
  const [verifyModalTarget, setVerifyModalTarget] = useState<{
    record: PatientAllergyRecord;
    mode: 'verify' | 'ruleOut';
  } | null>(null);
  const [verifyAssessmentText, setVerifyAssessmentText] = useState('');
  const [verifySeverity, setVerifySeverity] = useState<AllergySeverity>('Moderate');

  // Status Change / Amend Modal
  const [amendModalTarget, setAmendModalTarget] = useState<PatientAllergyRecord | null>(null);
  const [amendReaction, setAmendReaction] = useState('');
  const [amendSeverity, setAmendSeverity] = useState<AllergySeverity>('Moderate');
  const [amendNotes, setAmendNotes] = useState('');
  const [amendStatus, setAmendStatus] = useState<AllergyVerificationStatus>('Unconfirmed');
  const [amendReason, setAmendReason] = useState('');

  // Report ADR Modal
  const [isReportAdrOpen, setIsReportAdrOpen] = useState(false);
  const [adrPatientId, setAdrPatientId] = useState('');
  const [adrMedicine, setAdrMedicine] = useState('');
  const [adrBatchNumber, setAdrBatchNumber] = useState('');
  const [adrPrescriptionId, setAdrPrescriptionId] = useState('');
  const [adrDispensingId, setAdrDispensingId] = useState('');
  const [adrDescription, setAdrDescription] = useState('');
  const [adrType, setAdrType] = useState<AdrReactionType>('Type B (Idiosyncratic / Allergic)');
  const [adrSeverity, setAdrSeverity] = useState<AdrSeverity>('Moderate');
  const [adrOnsetDate, setAdrOnsetDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [adrNotes, setAdrNotes] = useState('');

  // Doctor ADR Review Modal
  const [adrReviewTarget, setAdrReviewTarget] = useState<AdverseDrugReactionRecord | null>(null);
  const [adrReviewStatus, setAdrReviewStatus] = useState<AdrResolutionStatus>('Confirmed');
  const [adrCausality, setAdrCausality] = useState<
    'Certain' | 'Probable' | 'Possible' | 'Unlikely' | 'Unclassifiable'
  >('Probable');
  const [adrReviewNotes, setAdrReviewNotes] = useState('');
  const [adrConvertToAllergy, setAdrConvertToAllergy] = useState(false);
  const [adrConvertedSeverity, setAdrConvertedSeverity] = useState<AllergySeverity>('Severe');

  // History Timeline Modal
  const [historyTarget, setHistoryTarget] = useState<
    | { kind: 'allergy'; record: PatientAllergyRecord }
    | { kind: 'adr'; record: AdverseDrugReactionRecord }
    | null
  >(null);

  const metrics = useMemo(() => {
    const verifiedCount = patientAllergies.filter((a) => a.status === 'Doctor Verified').length;
    const pendingAllergies = patientAllergies.filter(
      (a) =>
        a.status === 'Patient Reported' ||
        a.status === 'Pending Doctor Review' ||
        a.status === 'Unconfirmed'
    ).length;
    const severeCount = patientAllergies.filter(
      (a) =>
        a.severity === 'Severe' &&
        a.status !== 'Ruled Out' &&
        a.status !== 'Resolved or Inactive'
    ).length;
    const activeAdrCount = adverseDrugReactions.filter(
      (r) => r.resolutionStatus === 'Reported' || r.resolutionStatus === 'Under Review'
    ).length;
    return { verifiedCount, pendingAllergies, severeCount, activeAdrCount };
  }, [patientAllergies, adverseDrugReactions]);

  const queueAllergies = useMemo(
    () =>
      patientAllergies.filter(
        (a) =>
          a.status === 'Patient Reported' ||
          a.status === 'Pending Doctor Review' ||
          a.status === 'Unconfirmed'
      ),
    [patientAllergies]
  );

  const queueAdrs = useMemo(
    () =>
      adverseDrugReactions.filter(
        (r) => r.resolutionStatus === 'Reported' || r.resolutionStatus === 'Under Review'
      ),
    [adverseDrugReactions]
  );

  const filteredAllergies = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return patientAllergies.filter((a) => {
      if (patientFilter !== 'all' && a.patientId !== patientFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (q) {
        const hay = `${a.allergyReference} ${a.patientName} ${a.patientCode} ${a.substance} ${a.reportedReaction}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [patientAllergies, searchTerm, patientFilter, statusFilter, severityFilter, categoryFilter]);

  const filteredAdrs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return adverseDrugReactions.filter((r) => {
      if (patientFilter !== 'all' && r.patientId !== patientFilter) return false;
      if (statusFilter !== 'all' && r.resolutionStatus !== statusFilter) return false;
      if (severityFilter !== 'all' && r.severity !== severityFilter) return false;
      if (q) {
        const hay = `${r.adrReference} ${r.patientName} ${r.patientCode} ${r.suspectedMedicine} ${r.reactionDescription}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [adverseDrugReactions, searchTerm, patientFilter, statusFilter, severityFilter]);

  const selectedPatientLegacyAllergies = useMemo(() => {
    if (patientFilter === 'all') return [];
    const pat = patients.find((p) => p.id === patientFilter);
    return pat?.allergies || [];
  }, [patientFilter, patients]);

  const patientPrescriptionsForAdrModal = useMemo(() => {
    if (!adrPatientId) return [];
    return prescriptions.filter((rx) => rx.patientId === adrPatientId);
  }, [adrPatientId, prescriptions]);

  const patientDispensingsForAdrModal = useMemo(() => {
    if (!adrPatientId) return [];
    return dispensings.filter((d) => d.patientId === adrPatientId);
  }, [adrPatientId, dispensings]);

  const handleCreateAllergy = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const created = await createPatientAllergy({
        patientId: newAlgPatientId,
        substance: newAlgSubstance,
        activeIngredients: newAlgIngredients
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        category: newAlgCategory,
        reportedReaction: newAlgReaction,
        severity: newAlgSeverity,
        dateFirstReported: newAlgDate || undefined,
        source: newAlgSource,
        initialStatus: isDoctor
          ? newAlgInitialStatus
          : newAlgSource === 'Patient Reported'
          ? 'Patient Reported'
          : 'Pending Doctor Review',
        clinicalNotes: newAlgNotes || undefined,
      });
      setFeedback({
        type: 'success',
        text: `Recorded allergy ${created.allergyReference} (${created.substance}) with status '${created.status}'.`,
      });
      setIsAddAllergyOpen(false);
      setNewAlgSubstance('');
      setNewAlgIngredients('');
      setNewAlgReaction('');
      setNewAlgNotes('');
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to save allergy record.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDoctorVerifyOrRuleOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyModalTarget) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      if (verifyModalTarget.mode === 'verify') {
        const updated = await verifyPatientAllergy({
          allergyId: verifyModalTarget.record.id,
          clinicalAssessment: verifyAssessmentText,
          newSeverity: verifySeverity,
        });
        setFeedback({
          type: 'success',
          text: `Allergy ${updated.allergyReference} (${updated.substance}) clinically verified.`,
        });
      } else {
        const updated = await ruleOutPatientAllergy({
          allergyId: verifyModalTarget.record.id,
          ruledOutReason: verifyAssessmentText,
        });
        setFeedback({
          type: 'success',
          text: `Allergy ${updated.allergyReference} (${updated.substance}) marked as Ruled Out.`,
        });
      }
      setVerifyModalTarget(null);
      setVerifyAssessmentText('');
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Clinical action failed.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAmendOrStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amendModalTarget) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      let current = amendModalTarget;
      const detailsChanged =
        amendReaction.trim() !== current.reportedReaction ||
        amendSeverity !== current.severity ||
        amendNotes.trim() !== (current.clinicalNotes || '');
      if (detailsChanged) {
        current = await amendPatientAllergy({
          allergyId: current.id,
          reportedReaction: amendReaction,
          severity: amendSeverity,
          clinicalNotes: amendNotes,
          reason: amendReason,
        });
      }
      if (isDoctor && amendStatus !== current.status) {
        current = await updatePatientAllergyStatus({
          allergyId: current.id,
          newStatus: amendStatus,
          reason: amendReason,
        });
      }
      setFeedback({
        type: 'success',
        text: `Updated allergy record ${current.allergyReference} (${current.status}).`,
      });
      setAmendModalTarget(null);
      setAmendReason('');
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to update allergy record.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReportAdr = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const selectedRx = prescriptions.find((rx) => rx.id === adrPrescriptionId);
      const selectedDisp = dispensings.find((d) => d.id === adrDispensingId);
      const created = await reportAdverseDrugReaction({
        patientId: adrPatientId,
        suspectedMedicine: adrMedicine,
        suspectedBatchNumber: adrBatchNumber || undefined,
        prescriptionId: selectedRx?.id,
        prescriptionReference: selectedRx?.rxNumber,
        dispensingId: selectedDisp?.id,
        dispensingReference: selectedDisp?.dispenseNumber,
        reactionDescription: adrDescription,
        reactionType: adrType,
        severity: adrSeverity,
        reportedOnsetDate: adrOnsetDate,
        clinicalNotes: adrNotes || undefined,
      });
      setFeedback({
        type: 'success',
        text: `Reported suspected ADR ${created.adrReference} (${created.suspectedMedicine}) for doctor evaluation.`,
      });
      setIsReportAdrOpen(false);
      setAdrMedicine('');
      setAdrBatchNumber('');
      setAdrPrescriptionId('');
      setAdrDispensingId('');
      setAdrDescription('');
      setAdrNotes('');
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to report ADR.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReviewAdr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adrReviewTarget) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const result = await reviewAdverseDrugReaction({
        adrId: adrReviewTarget.id,
        status: adrReviewStatus,
        causality: adrCausality,
        clinicalNotes: adrReviewNotes,
        convertToVerifiedAllergy: adrReviewStatus === 'Confirmed' && adrConvertToAllergy,
        allergySeverity: adrConvertedSeverity,
      });
      setFeedback({
        type: 'success',
        text: result.newAllergy
          ? `ADR ${result.adr.adrReference} confirmed and converted to Doctor-Verified Allergy ${result.newAllergy.allergyReference}.`
          : `ADR ${result.adr.adrReference} updated to '${result.adr.resolutionStatus}'.`,
      });
      setAdrReviewTarget(null);
      setAdrReviewNotes('');
      setAdrConvertToAllergy(false);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'ADR review failed.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-rose-600 dark:text-rose-400" />
            Allergies & Adverse Drug Reactions (ADR)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Structured allergy verification registry, prescription cross-reactivity safety guardrails, and ADR causality review.
          </p>
        </div>

        {canCreate && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setNewAlgPatientId(patientFilter !== 'all' ? patientFilter : patients[0]?.id || '');
                setNewAlgInitialStatus(isDoctor ? 'Doctor Verified' : 'Pending Doctor Review');
                setIsAddAllergyOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Record Allergy
            </button>
            <button
              type="button"
              onClick={() => {
                setAdrPatientId(patientFilter !== 'all' ? patientFilter : patients[0]?.id || '');
                setIsReportAdrOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <FileWarning className="w-4 h-4" />
              Report Suspected ADR
            </button>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Doctor-Verified Allergies</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {metrics.verifiedCount}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Pending Doctor Review</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
            {metrics.pendingAllergies}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Active Severe Allergies</span>
            <ShieldAlert className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
            {metrics.severeCount}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Open ADR Reports</span>
            <FileWarning className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {metrics.activeAdrCount}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => {
            setActiveTab('allergies');
            setStatusFilter('all');
          }}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
            activeTab === 'allergies'
              ? 'bg-teal-600 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          Allergy Registry ({patientAllergies.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
            activeTab === 'queue'
              ? 'bg-amber-600 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          Doctor Verification Queue ({queueAllergies.length + queueAdrs.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('adrs');
            setStatusFilter('all');
          }}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
            activeTab === 'adrs'
              ? 'bg-rose-600 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          Adverse Drug Reactions ({adverseDrugReactions.length})
        </button>
      </div>

      {/* Filter Bar (for Allergy Registry and ADR tabs) */}
      {activeTab !== 'queue' && (
        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search patient, substance, medicine, ALG/ADR ref..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <select
            value={patientFilter}
            onChange={(e) => setPatientFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="all">All Patients</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.patientId})
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="all">All Statuses</option>
            {activeTab === 'allergies' ? (
              <>
                <option value="Doctor Verified">Doctor Verified</option>
                <option value="Pending Doctor Review">Pending Doctor Review</option>
                <option value="Patient Reported">Patient Reported</option>
                <option value="Unconfirmed">Unconfirmed</option>
                <option value="Ruled Out">Ruled Out</option>
                <option value="Resolved or Inactive">Resolved or Inactive</option>
              </>
            ) : (
              <>
                <option value="Reported">Reported</option>
                <option value="Under Review">Under Review</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Not Confirmed">Not Confirmed</option>
                <option value="Closed">Closed</option>
              </>
            )}
          </select>
          <div className="flex gap-2">
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="all">All Severities</option>
              <option value="Severe">Severe</option>
              {activeTab === 'adrs' && <option value="Life-Threatening">Life-Threatening</option>}
              <option value="Moderate">Moderate</option>
              <option value="Mild">Mild</option>
              {activeTab === 'allergies' && <option value="Unknown">Unknown</option>}
            </select>
            {activeTab === 'allergies' && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="all">All Categories</option>
                <option value="Medication">Medication</option>
                <option value="Food">Food</option>
                <option value="Environmental">Environmental</option>
                <option value="Biological / Vaccine">Biological / Vaccine</option>
                <option value="Other">Other</option>
              </select>
            )}
          </div>
        </div>
      )}

      {/* Legacy Patient.allergies notice if patient selected */}
      {activeTab === 'allergies' && selectedPatientLegacyAllergies.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
          <span>
            <strong>Profile Allergy Notes:</strong> {selectedPatientLegacyAllergies.join(', ')}
          </span>
          <span className="text-[11px] opacity-80">Legacy unverified profile string(s)</span>
        </div>
      )}

      {/* Pharmacist Read-Only Guard Notice on Verified Allergies */}
      {isPharmacist && (
        <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-xs text-sky-900 dark:text-sky-200 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            Pharmacy Safety Policy: You may record patient-reported allergies and report suspected ADRs. Only an authorized Doctor can verify, rule out, or modify clinically verified allergies.
          </span>
        </div>
      )}

      {/* TAB 1: ALLERGY REGISTRY */}
      {activeTab === 'allergies' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Reference & Patient</th>
                  <th className="py-3 px-4">Substance & Category</th>
                  <th className="py-3 px-4">Reaction & Severity</th>
                  <th className="py-3 px-4">Verification Status</th>
                  <th className="py-3 px-4">Source / Attribution</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredAllergies.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No patient allergy records match the current filters.
                    </td>
                  </tr>
                ) : (
                  filteredAllergies.map((alg) => {
                    const isVerifiedOrRuledOut =
                      alg.status === 'Doctor Verified' || alg.status === 'Ruled Out';
                    const canAmendRow =
                      isDoctor || (!isVerifiedOrRuledOut && canPerform('allergiesAdr', 'edit'));
                    return (
                      <tr
                        key={alg.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-3 px-4 align-top">
                          <div className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                            {alg.allergyReference}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                            {alg.patientName}
                          </div>
                          <div className="text-[11px] text-slate-500">{alg.patientCode}</div>
                        </td>
                        <td className="py-3 px-4 align-top">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {alg.substance}
                          </div>
                          <div className="mt-1 inline-block px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px]">
                            {alg.category}
                          </div>
                          {alg.activeIngredients && alg.activeIngredients.length > 0 && (
                            <div className="text-[11px] text-slate-500 mt-1">
                              Ingredients: {alg.activeIngredients.join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top max-w-xs">
                          <div className="text-slate-800 dark:text-slate-200">
                            {alg.reportedReaction}
                          </div>
                          <div className="mt-1">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${severityBadgeClass(
                                alg.severity
                              )}`}
                            >
                              {alg.severity}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${allergyStatusBadgeClass(
                              alg.status
                            )}`}
                          >
                            {alg.status === 'Doctor Verified' ? (
                              <ShieldCheck className="w-3.5 h-3.5" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            )}
                            {alg.status}
                          </span>
                          {alg.clinicalAssessment && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 max-w-xs">
                              {alg.clinicalAssessment}
                            </p>
                          )}
                          {alg.ruledOutReason && (
                            <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                              Ruled out: {alg.ruledOutReason}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top text-[11px] text-slate-600 dark:text-slate-400">
                          <div>Source: {alg.source}</div>
                          <div>
                            Recorded: {alg.recordedByName} ({alg.recordedByRole})
                          </div>
                          {alg.verifiedByDoctorName && (
                            <div className="text-emerald-700 dark:text-emerald-400 font-medium">
                              Verified by {alg.verifiedByDoctorName}
                            </div>
                          )}
                          <div>
                            Updated:{' '}
                            {formatClinicDate(alg.updatedAt, { timezone: clinicSettings.timezone })}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setHistoryTarget({ kind: 'allergy', record: alg })}
                              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                            >
                              <History className="w-3 h-3" />
                              History ({alg.history.length})
                            </button>
                            {isDoctor && alg.status !== 'Doctor Verified' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setVerifyModalTarget({ record: alg, mode: 'verify' });
                                  setVerifySeverity(alg.severity);
                                  setVerifyAssessmentText(alg.clinicalAssessment || '');
                                }}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Verify
                              </button>
                            )}
                            {isDoctor && alg.status !== 'Ruled Out' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setVerifyModalTarget({ record: alg, mode: 'ruleOut' });
                                  setVerifyAssessmentText('');
                                }}
                                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium whitespace-nowrap cursor-pointer"
                              >
                                Rule Out
                              </button>
                            )}
                            {canAmendRow ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setAmendModalTarget(alg);
                                  setAmendReaction(alg.reportedReaction);
                                  setAmendSeverity(alg.severity);
                                  setAmendNotes(alg.clinicalNotes || '');
                                  setAmendStatus(alg.status);
                                  setAmendReason('');
                                }}
                                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" />
                                {isDoctor ? 'Status / Amend' : 'Amend'}
                              </button>
                            ) : (
                              isVerifiedOrRuledOut &&
                              !isDoctor && (
                                <span
                                  title="Doctor verification required to modify"
                                  className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 text-[11px] inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Lock className="w-3 h-3" />
                                  Locked
                                </span>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: DOCTOR VERIFICATION QUEUE */}
      {activeTab === 'queue' && (
        <div className="space-y-4">
          {!isDoctor && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <Stethoscope className="w-4 h-4 shrink-0" />
              <span>
                Only an authorized Doctor can confirm, verify, rule out, or adjudicate items in this queue.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Unverified Allergies Queue */}
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center justify-between">
                <span>Allergies Awaiting Doctor Verification</span>
                <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-xs tabular-nums">
                  {queueAllergies.length}
                </span>
              </h2>
              {queueAllergies.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  All patient allergy records have been reviewed.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {queueAllergies.map((alg) => (
                    <div
                      key={alg.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-xs text-slate-900 dark:text-white">
                            {alg.substance}{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({alg.allergyReference})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400">
                            Patient: {alg.patientName} ({alg.patientCode}) · {alg.category}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${severityBadgeClass(
                            alg.severity
                          )}`}
                        >
                          {alg.severity}
                        </span>
                      </div>
                      <div className="text-xs text-slate-700 dark:text-slate-300">
                        Reaction: {alg.reportedReaction}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>
                          Status: <strong>{alg.status}</strong> · Source: {alg.source}
                        </span>
                        {isDoctor && (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setVerifyModalTarget({ record: alg, mode: 'verify' });
                                setVerifySeverity(alg.severity);
                                setVerifyAssessmentText(alg.clinicalAssessment || '');
                              }}
                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                            >
                              Verify
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setVerifyModalTarget({ record: alg, mode: 'ruleOut' });
                                setVerifyAssessmentText('');
                              }}
                              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
                            >
                              Rule Out
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Open ADRs Queue */}
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center justify-between">
                <span>Suspected ADRs Awaiting Causality Review</span>
                <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-200 text-xs tabular-nums">
                  {queueAdrs.length}
                </span>
              </h2>
              {queueAdrs.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No open ADR reports pending evaluation.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {queueAdrs.map((adr) => (
                    <div
                      key={adr.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-xs text-slate-900 dark:text-white">
                            {adr.suspectedMedicine}{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({adr.adrReference})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400">
                            Patient: {adr.patientName} ({adr.patientCode}) · Onset: {adr.reportedOnsetDate}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${severityBadgeClass(
                            adr.severity
                          )}`}
                        >
                          {adr.severity}
                        </span>
                      </div>
                      <div className="text-xs text-slate-700 dark:text-slate-300">
                        {adr.reactionDescription}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>
                          Reported by {adr.reportedByName} ({adr.reportingSource})
                        </span>
                        {isDoctor && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdrReviewTarget(adr);
                              setAdrReviewStatus('Confirmed');
                              setAdrCausality(adr.causalityAssessment || 'Probable');
                              setAdrReviewNotes(adr.clinicalNotes || '');
                              setAdrConvertToAllergy(false);
                              setAdrConvertedSeverity(
                                adr.severity === 'Life-Threatening' || adr.severity === 'Severe'
                                  ? 'Severe'
                                  : 'Moderate'
                              );
                            }}
                            className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                          >
                            Review & Assess
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ADVERSE DRUG REACTIONS */}
      {activeTab === 'adrs' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">ADR Ref & Patient</th>
                  <th className="py-3 px-4">Suspected Medicine & Batch / Rx</th>
                  <th className="py-3 px-4">Reaction & Severity</th>
                  <th className="py-3 px-4">Status & Causality</th>
                  <th className="py-3 px-4">Reporting & Review</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredAdrs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No Adverse Drug Reaction reports match the current filters.
                    </td>
                  </tr>
                ) : (
                  filteredAdrs.map((adr) => (
                    <tr
                      key={adr.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3 px-4 align-top">
                        <div className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                          {adr.adrReference}
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                          {adr.patientName}
                        </div>
                        <div className="text-[11px] text-slate-500">{adr.patientCode}</div>
                      </td>
                      <td className="py-3 px-4 align-top">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Pill className="w-3.5 h-3.5 text-rose-500" />
                          {adr.suspectedMedicine}
                        </div>
                        {adr.suspectedBatchNumber && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Batch: {adr.suspectedBatchNumber}
                          </div>
                        )}
                        {adr.prescriptionReference && (
                          <div className="text-[11px] text-slate-500">
                            Rx: {adr.prescriptionReference}
                          </div>
                        )}
                        {adr.dispensingReference && (
                          <div className="text-[11px] text-slate-500">
                            Dispense: {adr.dispensingReference}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top max-w-xs">
                        <div className="text-slate-800 dark:text-slate-200">
                          {adr.reactionDescription}
                        </div>
                        {adr.reactionType && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {adr.reactionType}
                          </div>
                        )}
                        <div className="mt-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${severityBadgeClass(
                              adr.severity
                            )}`}
                          >
                            {adr.severity}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${adrStatusBadgeClass(
                            adr.resolutionStatus
                          )}`}
                        >
                          {adr.resolutionStatus}
                        </span>
                        {adr.causalityAssessment && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                            Causality: <strong>{adr.causalityAssessment}</strong>
                          </div>
                        )}
                        {adr.convertedToVerifiedAllergy && adr.linkedAllergyId && (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1 font-medium">
                            Converted to Verified Allergy
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top text-[11px] text-slate-600 dark:text-slate-400">
                        <div>Onset: {adr.reportedOnsetDate}</div>
                        <div>
                          By: {adr.reportedByName} ({adr.reportingSource})
                        </div>
                        {adr.responsibleDoctorName && (
                          <div>Reviewed by {adr.responsibleDoctorName}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setHistoryTarget({ kind: 'adr', record: adr })}
                            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                          >
                            <History className="w-3 h-3" />
                            History ({adr.history.length})
                          </button>
                          {isDoctor && (
                            <button
                              type="button"
                              onClick={() => {
                                setAdrReviewTarget(adr);
                                setAdrReviewStatus(
                                  adr.resolutionStatus === 'Reported' ? 'Confirmed' : adr.resolutionStatus
                                );
                                setAdrCausality(adr.causalityAssessment || 'Probable');
                                setAdrReviewNotes(adr.clinicalNotes || '');
                                setAdrConvertToAllergy(false);
                                setAdrConvertedSeverity(
                                  adr.severity === 'Life-Threatening' || adr.severity === 'Severe'
                                    ? 'Severe'
                                    : 'Moderate'
                                );
                              }}
                              className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                            >
                              Clinical Review
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: Record New Allergy */}
      {isAddAllergyOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Record Patient Allergy
              </h3>
              <button
                type="button"
                onClick={() => setIsAddAllergyOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateAllergy} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Patient *
                </label>
                <select
                  required
                  value={newAlgPatientId}
                  onChange={(e) => setNewAlgPatientId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="">Select patient...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Substance / Medicine *
                  </label>
                  <input
                    required
                    type="text"
                    value={newAlgSubstance}
                    onChange={(e) => setNewAlgSubstance(e.target.value)}
                    placeholder="e.g. Penicillin, Ibuprofen, Peanuts"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Category *
                  </label>
                  <select
                    value={newAlgCategory}
                    onChange={(e) => setNewAlgCategory(e.target.value as AllergyCategory)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="Medication">Medication</option>
                    <option value="Food">Food</option>
                    <option value="Environmental">Environmental</option>
                    <option value="Biological / Vaccine">Biological / Vaccine</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Active Ingredients (optional, comma-separated)
                </label>
                <input
                  type="text"
                  value={newAlgIngredients}
                  onChange={(e) => setNewAlgIngredients(e.target.value)}
                  placeholder="e.g. amoxicillin, clavulanic acid"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reported Reaction *
                </label>
                <input
                  required
                  type="text"
                  value={newAlgReaction}
                  onChange={(e) => setNewAlgReaction(e.target.value)}
                  placeholder="e.g. Anaphylaxis, Urticaria, Bronchospasm"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Severity *
                  </label>
                  <select
                    value={newAlgSeverity}
                    onChange={(e) => setNewAlgSeverity(e.target.value as AllergySeverity)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="Unknown">Unknown</option>
                    <option value="Mild">Mild</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Severe">Severe</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Source *
                  </label>
                  <select
                    value={newAlgSource}
                    onChange={(e) => setNewAlgSource(e.target.value as AllergyInfoSource)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="Patient Reported">Patient Reported</option>
                    <option value="Clinical Observation">Clinical Observation</option>
                    <option value="Previous Medical Records">Previous Medical Records</option>
                    <option value="External Transfer">External Transfer</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    First Reported Date
                  </label>
                  <input
                    type="date"
                    value={newAlgDate}
                    onChange={(e) => setNewAlgDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              {isDoctor && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Initial Verification Status (Doctor)
                  </label>
                  <select
                    value={newAlgInitialStatus}
                    onChange={(e) =>
                      setNewAlgInitialStatus(e.target.value as AllergyVerificationStatus)
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="Doctor Verified">Doctor Verified</option>
                    <option value="Pending Doctor Review">Pending Doctor Review</option>
                    <option value="Patient Reported">Patient Reported</option>
                    <option value="Unconfirmed">Unconfirmed</option>
                  </select>
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Clinical Notes (Staff Only)
                </label>
                <textarea
                  rows={2}
                  value={newAlgNotes}
                  onChange={(e) => setNewAlgNotes(e.target.value)}
                  placeholder="Clinical context or verification assessment..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddAllergyOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Allergy Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Doctor Verify / Rule Out */}
      {verifyModalTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {verifyModalTarget.mode === 'verify'
                  ? 'Clinically Verify Patient Allergy'
                  : 'Rule Out Patient Allergy'}
              </h3>
              <button
                type="button"
                onClick={() => setVerifyModalTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleDoctorVerifyOrRuleOut} className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-900 dark:text-white">
                  {verifyModalTarget.record.substance} ({verifyModalTarget.record.allergyReference})
                </div>
                <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                  Patient: {verifyModalTarget.record.patientName} · Reaction:{' '}
                  {verifyModalTarget.record.reportedReaction}
                </div>
              </div>
              {verifyModalTarget.mode === 'verify' && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Confirmed Severity
                  </label>
                  <select
                    value={verifySeverity}
                    onChange={(e) => setVerifySeverity(e.target.value as AllergySeverity)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="Unknown">Unknown</option>
                    <option value="Mild">Mild</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Severe">Severe</option>
                  </select>
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {verifyModalTarget.mode === 'verify'
                    ? 'Clinical Assessment *'
                    : 'Documented Rule-Out Justification *'}
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={verifyAssessmentText}
                  onChange={(e) => setVerifyAssessmentText(e.target.value)}
                  placeholder={
                    verifyModalTarget.mode === 'verify'
                      ? 'Document clinical basis confirming hypersensitivity...'
                      : 'Document diagnostic challenge, history, or basis for ruling out...'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVerifyModalTarget(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`px-4 py-2 rounded-lg text-white font-semibold cursor-pointer disabled:opacity-50 ${
                    verifyModalTarget.mode === 'verify'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-slate-800 hover:bg-slate-900'
                  }`}
                >
                  {isSubmitting
                    ? 'Saving...'
                    : verifyModalTarget.mode === 'verify'
                    ? 'Confirm Doctor Verification'
                    : 'Mark as Ruled Out'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Amend / Status Update */}
      {amendModalTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isDoctor ? 'Update Verification Status / Amend' : 'Amend Unverified Allergy'}
              </h3>
              <button
                type="button"
                onClick={() => setAmendModalTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAmendOrStatusSubmit} className="space-y-3 text-xs">
              <div className="font-semibold text-slate-900 dark:text-white">
                {amendModalTarget.substance} ({amendModalTarget.allergyReference})
              </div>
              {isDoctor && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Verification Status
                  </label>
                  <select
                    value={amendStatus}
                    onChange={(e) => setAmendStatus(e.target.value as AllergyVerificationStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="Patient Reported">Patient Reported</option>
                    <option value="Pending Doctor Review">Pending Doctor Review</option>
                    <option value="Doctor Verified">Doctor Verified</option>
                    <option value="Unconfirmed">Unconfirmed</option>
                    <option value="Ruled Out">Ruled Out</option>
                    <option value="Resolved or Inactive">Resolved or Inactive</option>
                  </select>
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reported Reaction
                </label>
                <input
                  required
                  type="text"
                  value={amendReaction}
                  onChange={(e) => setAmendReaction(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Severity
                </label>
                <select
                  value={amendSeverity}
                  onChange={(e) => setAmendSeverity(e.target.value as AllergySeverity)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="Unknown">Unknown</option>
                  <option value="Mild">Mild</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Severe">Severe</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Clinical Notes (Staff Only)
                </label>
                <textarea
                  rows={2}
                  value={amendNotes}
                  onChange={(e) => setAmendNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reason for Change *
                </label>
                <input
                  required
                  minLength={3}
                  type="text"
                  value={amendReason}
                  onChange={(e) => setAmendReason(e.target.value)}
                  placeholder="Document clinical or administrative reason..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAmendModalTarget(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Report Suspected ADR */}
      {isReportAdrOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Report Suspected Adverse Drug Reaction (ADR)
              </h3>
              <button
                type="button"
                onClick={() => setIsReportAdrOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleReportAdr} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Patient *
                </label>
                <select
                  required
                  value={adrPatientId}
                  onChange={(e) => setAdrPatientId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="">Select patient...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Suspected Medicine *
                  </label>
                  <input
                    required
                    list="adr-medicine-list"
                    type="text"
                    value={adrMedicine}
                    onChange={(e) => setAdrMedicine(e.target.value)}
                    placeholder="Medicine name..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                  <datalist id="adr-medicine-list">
                    {medicines.map((m) => (
                      <option key={m.id} value={m.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Batch Number (if known)
                  </label>
                  <input
                    type="text"
                    value={adrBatchNumber}
                    onChange={(e) => setAdrBatchNumber(e.target.value)}
                    placeholder="e.g. B-2026-014"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Linked Prescription (optional)
                  </label>
                  <select
                    value={adrPrescriptionId}
                    onChange={(e) => setAdrPrescriptionId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="">None / External</option>
                    {patientPrescriptionsForAdrModal.map((rx) => (
                      <option key={rx.id} value={rx.id}>
                        {rx.rxNumber} ({rx.date})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Linked Dispensing (optional)
                  </label>
                  <select
                    value={adrDispensingId}
                    onChange={(e) => setAdrDispensingId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="">None</option>
                    {patientDispensingsForAdrModal.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.dispenseNumber}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reaction Description *
                </label>
                <textarea
                  required
                  minLength={3}
                  rows={2}
                  value={adrDescription}
                  onChange={(e) => setAdrDescription(e.target.value)}
                  placeholder="Describe symptoms, timing after dose, and clinical presentation..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Reaction Type
                  </label>
                  <select
                    value={adrType}
                    onChange={(e) => setAdrType(e.target.value as AdrReactionType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="Type A (Dose-dependent / Predictable)">Type A (Dose-dependent)</option>
                    <option value="Type B (Idiosyncratic / Allergic)">Type B (Allergic / Idiosyncratic)</option>
                    <option value="Type C (Chronic / Long-term)">Type C (Chronic)</option>
                    <option value="Type D (Delayed)">Type D (Delayed)</option>
                    <option value="Unknown">Unknown</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Severity *
                  </label>
                  <select
                    value={adrSeverity}
                    onChange={(e) => setAdrSeverity(e.target.value as AdrSeverity)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="Mild">Mild</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Severe">Severe</option>
                    <option value="Life-Threatening">Life-Threatening</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Onset Date *
                  </label>
                  <input
                    required
                    type="date"
                    value={adrOnsetDate}
                    onChange={(e) => setAdrOnsetDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Clinical Notes (Staff Only)
                </label>
                <textarea
                  rows={2}
                  value={adrNotes}
                  onChange={(e) => setAdrNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300">
                Suspected ADRs start in Reported status and require Doctor clinical evaluation. Confirmed ADRs are never automatically converted into allergies unless explicitly approved by a Doctor.
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsReportAdrOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit ADR Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: Doctor ADR Clinical Review */}
      {adrReviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Doctor ADR Causality Review
              </h3>
              <button
                type="button"
                onClick={() => setAdrReviewTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleReviewAdr} className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-900 dark:text-white">
                  {adrReviewTarget.suspectedMedicine} ({adrReviewTarget.adrReference})
                </div>
                <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                  Patient: {adrReviewTarget.patientName} · Severity: {adrReviewTarget.severity}
                </div>
                <div className="text-slate-700 dark:text-slate-300 mt-1">
                  {adrReviewTarget.reactionDescription}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Resolution Status *
                  </label>
                  <select
                    value={adrReviewStatus}
                    onChange={(e) => setAdrReviewStatus(e.target.value as AdrResolutionStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="Under Review">Under Review</option>
                    <option value="Confirmed">Confirmed</option>
                    <option value="Not Confirmed">Not Confirmed</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    WHO-UMC Causality *
                  </label>
                  <select
                    value={adrCausality}
                    onChange={(e) =>
                      setAdrCausality(
                        e.target.value as
                          | 'Certain'
                          | 'Probable'
                          | 'Possible'
                          | 'Unlikely'
                          | 'Unclassifiable'
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="Certain">Certain</option>
                    <option value="Probable">Probable</option>
                    <option value="Possible">Possible</option>
                    <option value="Unlikely">Unlikely</option>
                    <option value="Unclassifiable">Unclassifiable</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Doctor Clinical Assessment *
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={adrReviewNotes}
                  onChange={(e) => setAdrReviewNotes(e.target.value)}
                  placeholder="Clinical findings, dechallenge/rechallenge response, management..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              {adrReviewStatus === 'Confirmed' && !adrReviewTarget.convertedToVerifiedAllergy && (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                  <label className="flex items-start gap-2 cursor-pointer text-emerald-900 dark:text-emerald-200 font-medium">
                    <input
                      type="checkbox"
                      checked={adrConvertToAllergy}
                      onChange={(e) => setAdrConvertToAllergy(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Explicitly convert confirmed ADR into a Doctor-Verified Medication Allergy record (optional; non-allergic Type A side effects should remain unchecked).
                    </span>
                  </label>
                  {adrConvertToAllergy && (
                    <div>
                      <label className="block text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 mb-1">
                        New Allergy Severity
                      </label>
                      <select
                        value={adrConvertedSeverity}
                        onChange={(e) =>
                          setAdrConvertedSeverity(e.target.value as AllergySeverity)
                        }
                        className="w-full px-2.5 py-1.5 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900"
                      >
                        <option value="Mild">Mild</option>
                        <option value="Moderate">Moderate</option>
                        <option value="Severe">Severe</option>
                      </select>
                    </div>
                  )}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdrReviewTarget(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save ADR Evaluation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: History Timeline */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full max-h-[85vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <History className="w-4 h-4 text-teal-600" />
                Audit History:{' '}
                {historyTarget.kind === 'allergy'
                  ? historyTarget.record.allergyReference
                  : historyTarget.record.adrReference}
              </h3>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              {historyTarget.record.history.map((entry) => (
                <div
                  key={entry.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {entry.action}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatClinicDateTime(entry.performedAt, { timezone: clinicSettings.timezone })}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    Status:{' '}
                    {entry.previousStatus ? `${entry.previousStatus} → ` : ''}
                    <strong>{entry.newStatus}</strong>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    Actor: {entry.performedByName} ({entry.performedByRole})
                  </div>
                  <div className="text-slate-800 dark:text-slate-200">{entry.reason}</div>
                  {entry.clinicalNotes && (
                    <div className="text-[11px] text-slate-500 italic">{entry.clinicalNotes}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
