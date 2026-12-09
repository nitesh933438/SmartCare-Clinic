import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  MedicineBatch,
  PaymentMode,
  VaccinationDoseStatus,
  VaccinationRecord,
  VaccineAdministrationRoute,
  VaccineCatalogueItem,
} from '../types/clinic';
import {
  canAdministerVaccination,
  canManageVaccineCatalogue,
  canScheduleVaccination,
  findEligibleVaccineBatches,
  isVaccinationDoctor,
} from '../lib/vaccinations';
import { resolveRecordBranchId } from '../lib/branchIsolation';
import { InvoiceModal } from '../components/billing/InvoiceModal';
import { Invoice } from '../types/clinic';
import {
  Syringe,
  Plus,
  Search,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Calendar,
  Ban,
  Edit3,
  Receipt,
  Check,
  X,
  FileCheck2,
  Thermometer,
  PackageCheck,
  History,
} from 'lucide-react';

type VaccinationTab = 'registry' | 'catalogue' | 'stock';

const STATUS_BADGE_MAP: Record<VaccinationDoseStatus, string> = {
  Scheduled:
    'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  Confirmed:
    'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  Administered:
    'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  Missed:
    'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  Cancelled:
    'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
};

export const VaccinationsPage: React.FC = () => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const {
    patients,
    doctors,
    staff,
    branches,
    activeBranchId,
    medicines,
    medicineBatches,
    stockMovements,
    vaccineCatalogue,
    vaccinationRecords,
    canPerform,
    getClinicToday,
    formatDate,
    formatDateTime,
    formatCurrency,
    saveVaccineCatalogueItem,
    approveVaccineCatalogueItem,
    scheduleVaccination,
    recordVaccinationConsent,
    updateVaccinationChecklist,
    administerVaccination,
    recommendNextDose,
    updateVaccinationStatus,
    rescheduleVaccination,
    amendVaccination,
    billVaccinationRecord,
    toggleBatchRecallOrQuarantine,
  } = useData();

  const todayStr = getClinicToday();

  const actor = useMemo(
    () => ({
      uid: currentUser?.id || '',
      name: currentUser?.name || '',
      role: currentUser?.role || 'Receptionist',
      status: 'active',
      branchId: currentUser?.branchId,
      branchIds: currentUser?.branchIds,
    }),
    [currentUser]
  );

  const canManageCat =
    canManageVaccineCatalogue(actor) || canPerform('vaccinations', 'create');
  const canSchedule = canScheduleVaccination(actor) && canPerform('vaccinations', 'create');
  const canAdminister = canAdministerVaccination(actor) && canPerform('vaccinations', 'edit');
  const isDoctorActor = isVaccinationDoctor(actor);
  const canManageBatchSafety =
    currentUser?.role === 'Admin' || currentUser?.role === 'Pharmacist';

  const [activeTab, setActiveTab] = useState<VaccinationTab>('registry');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [selectedRecordId, setSelectedRecordId] = useState<string>(
    vaccinationRecords[0]?.id || ''
  );

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Schedule Modal state
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [schedPatientId, setSchedPatientId] = useState('');
  const [schedCatalogueId, setSchedCatalogueId] = useState('');
  const [schedDoseNumber, setSchedDoseNumber] = useState<number>(1);
  const [schedDateTime, setSchedDateTime] = useState(`${todayStr}T10:30`);
  const [schedDoctorId, setSchedDoctorId] = useState('');
  const [schedBranchId, setSchedBranchId] = useState(activeBranchId);
  const [schedIdemKey, setSchedIdemKey] = useState('');

  // Consent Modal state
  const [isConsentOpen, setIsConsentOpen] = useState(false);
  const [consentAction, setConsentAction] = useState<'Granted' | 'Withdrawn'>('Granted');
  const [consentAckBy, setConsentAckBy] = useState('');
  const [consentRel, setConsentRel] = useState<'Self' | 'Parent' | 'Guardian'>('Self');
  const [consentNotes, setConsentNotes] = useState('');

  // Administer Modal state
  const [isAdministerOpen, setIsAdministerOpen] = useState(false);
  const [adminBatchId, setAdminBatchId] = useState('');
  const [adminDoctorUid, setAdminDoctorUid] = useState('');
  const [adminSite, setAdminSite] = useState('Left Deltoid');
  const [adminRoute, setAdminRoute] = useState<VaccineAdministrationRoute>('Intramuscular');
  const [adminVolume, setAdminVolume] = useState('0.5 mL');
  const [adminScreening, setAdminScreening] = useState('');
  const [adminNotes, setAdminNotes] = useState('');

  // Next Dose Recommendation Modal state
  const [isNextDoseOpen, setIsNextDoseOpen] = useState(false);
  const [nextDoseDate, setNextDoseDate] = useState('');
  const [nextDoseNotes, setNextDoseNotes] = useState('');

  // Reschedule Modal state
  const [isRescheduleOpen, setIsRescheduleOpen] = useState(false);
  const [reschedDateTime, setReschedDateTime] = useState('');
  const [reschedDoctorId, setReschedDoctorId] = useState('');

  // Cancel Modal state
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // Amend Modal state
  const [isAmendOpen, setIsAmendOpen] = useState(false);
  const [amendReason, setAmendReason] = useState('');
  const [amendNotes, setAmendNotes] = useState('');

  // Billing Modal state
  const [isBillOpen, setIsBillOpen] = useState(false);
  const [billMode, setBillMode] = useState<PaymentMode>('UPI');
  const [billDiscount, setBillDiscount] = useState<number>(0);
  const [billNotes, setBillNotes] = useState('');
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);

  // Catalogue Modal state
  const [isCatalogueOpen, setIsCatalogueOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catDisease, setCatDisease] = useState('');
  const [catManufacturer, setCatManufacturer] = useState('');
  const [catDoses, setCatDoses] = useState<number>(2);
  const [catInterval, setCatInterval] = useState<string>('28');
  const [catRoute, setCatRoute] = useState<VaccineAdministrationRoute>('Intramuscular');
  const [catSite, setCatSite] = useState('Left Deltoid');
  const [catTemp, setCatTemp] = useState('2°C to 8°C (Cold Chain Maintained)');
  const [catEligibility, setCatEligibility] = useState('');
  const [catDescription, setCatDescription] = useState('');
  const [catVacChargeRupees, setCatVacChargeRupees] = useState<string>('700');
  const [catAdminChargeRupees, setCatAdminChargeRupees] = useState<string>('150');
  const [catLinkedMedicineId, setCatLinkedMedicineId] = useState<string>('');
  const [catActive, setCatActive] = useState<boolean>(true);

  // Batch Recall / Quarantine Modal state
  const [safetyBatchTarget, setSafetyBatchTarget] = useState<MedicineBatch | null>(null);
  const [safetyActionType, setSafetyActionType] = useState<'recall' | 'quarantine' | 'clear'>(
    'recall'
  );
  const [safetyReason, setSafetyReason] = useState('');

  const activePatients = useMemo(
    () => patients.filter((p) => p.status !== 'Archived'),
    [patients]
  );
  const activeDoctors = useMemo(() => doctors.filter((d) => d.active), [doctors]);
  const doctorAuthorizers = useMemo(
    () =>
      staff.filter(
        (s) =>
          s.employmentStatus === 'Active' &&
          (s.role === 'Doctor' || s.role === 'Admin')
      ),
    [staff]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vaccinationRecords.filter((rec) => {
      if (
        branchFilter !== 'all' &&
        resolveRecordBranchId(rec.branchId) !== branchFilter
      ) {
        return false;
      }
      if (statusFilter !== 'all' && rec.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        rec.vaccinationNumber.toLowerCase().includes(q) ||
        rec.patientName.toLowerCase().includes(q) ||
        (rec.patientCode || '').toLowerCase().includes(q) ||
        rec.vaccineName.toLowerCase().includes(q) ||
        (rec.batchNumber || '').toLowerCase().includes(q) ||
        (rec.doctorName || '').toLowerCase().includes(q)
      );
    });
  }, [vaccinationRecords, branchFilter, statusFilter, searchQuery]);

  const activeRecord = useMemo(() => {
    const found = filteredRecords.find((r) => r.id === selectedRecordId);
    return found || filteredRecords[0] || null;
  }, [filteredRecords, selectedRecordId]);

  const activeCatalogueItem = useMemo(
    () =>
      activeRecord
        ? vaccineCatalogue.find((c) => c.id === activeRecord.catalogueItemId) || null
        : null,
    [activeRecord, vaccineCatalogue]
  );

  const batchAvailabilityForActive = useMemo(() => {
    if (!activeRecord) return { eligible: [], blocked: [] };
    return findEligibleVaccineBatches({
      batches: medicineBatches,
      medicines,
      catalogueItem: activeCatalogueItem,
      branchId: activeRecord.branchId,
      currentDateStr: todayStr,
    });
  }, [activeRecord, activeCatalogueItem, medicineBatches, medicines, todayStr]);

  const vaccineInventoryBatches = useMemo(() => {
    const vaccineMedIds = new Set(
      medicines.filter((m) => m.category === 'Vaccines').map((m) => m.id)
    );
    vaccineCatalogue.forEach((v) => {
      if (v.linkedMedicineId) vaccineMedIds.add(v.linkedMedicineId);
    });
    return medicineBatches.filter(
      (b) =>
        vaccineMedIds.has(b.medicineId) ||
        b.medicineName.toLowerCase().includes('vaccine') ||
        b.medicineName.toLowerCase().includes('vax') ||
        b.medicineName.toLowerCase().includes('toxoid')
    );
  }, [medicineBatches, medicines, vaccineCatalogue]);

  const vaccineMovements = useMemo(
    () =>
      stockMovements.filter(
        (m) => m.movementType === 'Vaccination' || m.type === 'Vaccination'
      ),
    [stockMovements]
  );

  const kpis = useMemo(() => {
    return {
      total: vaccinationRecords.length,
      pending: vaccinationRecords.filter(
        (r) => r.status === 'Scheduled' || r.status === 'Confirmed'
      ).length,
      administered: vaccinationRecords.filter((r) => r.status === 'Administered').length,
      missed: vaccinationRecords.filter((r) => r.status === 'Missed').length,
      cancelled: vaccinationRecords.filter((r) => r.status === 'Cancelled').length,
    };
  }, [vaccinationRecords]);

  const clearFeedback = () => {
    setActionError(null);
    setActionSuccess(null);
  };

  const openScheduleModal = () => {
    clearFeedback();
    const firstPatient = activePatients[0];
    const firstApprovedVaccine = vaccineCatalogue.find(
      (v) => v.active && v.doctorApproved !== false
    );
    const firstDoc = activeDoctors[0];
    setSchedPatientId(firstPatient?.id || '');
    setSchedCatalogueId(firstApprovedVaccine?.id || '');
    setSchedDoseNumber(1);
    setSchedDateTime(`${todayStr}T10:30`);
    setSchedDoctorId(firstDoc?.id || '');
    setSchedBranchId(activeBranchId);
    setSchedIdemKey(
      `vac-ui-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    );
    setIsScheduleOpen(true);
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    clearFeedback();
    setBusy(true);
    try {
      const selectedDoc = doctors.find((d) => d.id === schedDoctorId);
      const created = await scheduleVaccination({
        patientId: schedPatientId,
        catalogueItemId: schedCatalogueId,
        doseNumber: schedDoseNumber,
        scheduledDateTime: schedDateTime,
        doctorId: selectedDoc?.id,
        doctorName: selectedDoc?.name,
        branchId: schedBranchId,
        idempotencyKey: schedIdemKey,
      });
      setSelectedRecordId(created.id);
      setIsScheduleOpen(false);
      setActionSuccess(
        `Scheduled ${created.vaccineName} Dose ${created.doseNumber} (${created.vaccinationNumber}) for ${created.patientName}.`
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to schedule vaccination.');
    } finally {
      setBusy(false);
    }
  };

  const openConsentModal = (action: 'Granted' | 'Withdrawn') => {
    if (!activeRecord) return;
    clearFeedback();
    setConsentAction(action);
    setConsentAckBy(activeRecord.consentAcknowledgedBy || activeRecord.patientName);
    setConsentRel(activeRecord.consentRelationship || 'Self');
    setConsentNotes('');
    setIsConsentOpen(true);
  };

  const handleConsentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecord || busy) return;
    clearFeedback();
    setBusy(true);
    try {
      await recordVaccinationConsent({
        recordId: activeRecord.id,
        action: consentAction,
        acknowledgedBy: consentAckBy,
        relationship: consentRel,
        notes: consentNotes,
      });
      setIsConsentOpen(false);
      setActionSuccess(
        `Informed consent marked ${consentAction} for ${activeRecord.vaccinationNumber}.`
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to save consent update.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleChecklist = async (itemId: string, verified: boolean) => {
    if (!activeRecord || busy) return;
    clearFeedback();
    setBusy(true);
    try {
      await updateVaccinationChecklist({
        recordId: activeRecord.id,
        itemId,
        verified,
      });
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to update checklist item.');
    } finally {
      setBusy(false);
    }
  };

  const openAdministerModal = () => {
    if (!activeRecord) return;
    clearFeedback();
    const { eligible } = batchAvailabilityForActive;
    setAdminBatchId(eligible[0]?.id || '');
    const defaultAuth =
      doctorAuthorizers.find(
        (s) =>
          (isDoctorActor && (s.uid === currentUser?.id || s.id === currentUser?.id)) ||
          (activeRecord.doctorName &&
            s.name.toLowerCase() === activeRecord.doctorName.toLowerCase())
      ) || doctorAuthorizers[0];
    setAdminDoctorUid(defaultAuth?.uid || defaultAuth?.id || (isDoctorActor ? actor.uid : ''));
    setAdminSite(activeCatalogueItem?.standardSite || 'Left Deltoid');
    setAdminRoute(activeCatalogueItem?.routeOfAdministration || 'Intramuscular');
    setAdminVolume('0.5 mL');
    setAdminScreening('Vitals stable, afebrile, no acute allergies or contraindications.');
    setAdminNotes('');
    setIsAdministerOpen(true);
  };

  const handleAdministerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecord || busy) return;
    clearFeedback();
    setBusy(true);
    try {
      const updated = await administerVaccination({
        recordId: activeRecord.id,
        batchId: adminBatchId,
        doctorAuthorizerUid: adminDoctorUid || undefined,
        administrationSite: adminSite,
        route: adminRoute,
        doseVolumeMl: adminVolume,
        screeningObservations: adminScreening,
        clinicalNotes: adminNotes,
      });
      setIsAdministerOpen(false);
      setActionSuccess(
        `Dose ${updated.doseNumber} of ${updated.vaccineName} administered using lot ${updated.batchNumber}. Pharmacy stock deducted atomically.`
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Vaccination administration failed.');
    } finally {
      setBusy(false);
    }
  };

  const openNextDoseModal = () => {
    if (!activeRecord) return;
    clearFeedback();
    setNextDoseDate(activeRecord.nextDoseRecommendedDate || '');
    setNextDoseNotes(activeRecord.nextDoseDoctorNotes || '');
    setIsNextDoseOpen(true);
  };

  const handleNextDoseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecord || busy) return;
    clearFeedback();
    setBusy(true);
    try {
      const updated = await recommendNextDose({
        recordId: activeRecord.id,
        recommendedDate: nextDoseDate,
        notes: nextDoseNotes,
      });
      setIsNextDoseOpen(false);
      setActionSuccess(
        `Doctor recommended Dose ${updated.nextDoseNumber} follow-up date: ${updated.nextDoseRecommendedDate}.`
      );
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to save next-dose recommendation.'
      );
    } finally {
      setBusy(false);
    }
  };

  const openRescheduleModal = () => {
    if (!activeRecord) return;
    clearFeedback();
    setReschedDateTime(activeRecord.scheduledDateTime);
    setReschedDoctorId(activeRecord.doctorId || '');
    setIsRescheduleOpen(true);
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecord || busy) return;
    clearFeedback();
    setBusy(true);
    try {
      const docMatch = doctors.find((d) => d.id === reschedDoctorId);
      const updated = await rescheduleVaccination({
        recordId: activeRecord.id,
        newScheduledDateTime: reschedDateTime,
        doctorId: docMatch?.id,
        doctorName: docMatch?.name,
      });
      setIsRescheduleOpen(false);
      setActionSuccess(
        `Rescheduled ${updated.vaccinationNumber} to ${updated.scheduledDateTime}.`
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to reschedule vaccination.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusQuickChange = async (
    nextStatus: 'Confirmed' | 'Missed' | 'Cancelled',
    reason?: string
  ) => {
    if (!activeRecord || busy) return;
    clearFeedback();
    setBusy(true);
    try {
      const updated = await updateVaccinationStatus({
        recordId: activeRecord.id,
        nextStatus,
        reason,
      });
      setIsCancelOpen(false);
      setCancelReason('');
      setActionSuccess(`Vaccination ${updated.vaccinationNumber} marked ${updated.status}.`);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setBusy(false);
    }
  };

  const openAmendModal = () => {
    if (!activeRecord) return;
    clearFeedback();
    setAmendReason('');
    setAmendNotes(activeRecord.clinicalNotes || '');
    setIsAmendOpen(true);
  };

  const handleAmendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecord || busy) return;
    clearFeedback();
    setBusy(true);
    try {
      await amendVaccination({
        recordId: activeRecord.id,
        reason: amendReason,
        clinicalNotes: amendNotes,
      });
      setIsAmendOpen(false);
      setActionSuccess(
        `Audited clinical amendment saved for ${activeRecord.vaccinationNumber}.`
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Amendment failed.');
    } finally {
      setBusy(false);
    }
  };

  const openBillModal = () => {
    if (!activeRecord) return;
    clearFeedback();
    setBillMode('UPI');
    setBillDiscount(0);
    setBillNotes(`Immunization fee for ${activeRecord.vaccinationNumber}`);
    setIsBillOpen(true);
  };

  const handleBillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecord || busy) return;
    clearFeedback();
    setBusy(true);
    try {
      const res = await billVaccinationRecord({
        recordId: activeRecord.id,
        paymentMode: billMode,
        discountAmount: billDiscount,
        notes: billNotes,
      });
      setIsBillOpen(false);
      setPreviewInvoice(res.invoice);
      setActionSuccess(
        `Invoice ${res.invoice.invoiceNumber} generated for ${res.record.vaccinationNumber}.`
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to generate vaccination invoice.');
    } finally {
      setBusy(false);
    }
  };

  const openCatalogueModal = (item?: VaccineCatalogueItem) => {
    clearFeedback();
    if (item) {
      setEditingCatId(item.id);
      setCatName(item.name);
      setCatDisease(item.targetDisease);
      setCatManufacturer(item.manufacturer);
      setCatDoses(item.totalDosesInSeries);
      setCatInterval(
        item.recommendedIntervalDays !== undefined ? String(item.recommendedIntervalDays) : ''
      );
      setCatRoute(item.routeOfAdministration);
      setCatSite(item.standardSite);
      setCatTemp(item.storageTemperatureGuidance || '2°C to 8°C (Cold Chain Maintained)');
      setCatEligibility(item.eligibilityNotes || '');
      setCatDescription(item.description || '');
      setCatVacChargeRupees(
        String((item.vaccineChargePaise ?? item.billingAmountPaise) / 100)
      );
      setCatAdminChargeRupees(String((item.administrationChargePaise ?? 0) / 100));
      setCatLinkedMedicineId(item.linkedMedicineId || '');
      setCatActive(item.active);
    } else {
      setEditingCatId(null);
      setCatName('');
      setCatDisease('');
      setCatManufacturer('');
      setCatDoses(2);
      setCatInterval('28');
      setCatRoute('Intramuscular');
      setCatSite('Left Deltoid');
      setCatTemp('2°C to 8°C (Cold Chain Maintained)');
      setCatEligibility('Doctor review required before administration.');
      setCatDescription('');
      setCatVacChargeRupees('600');
      setCatAdminChargeRupees('150');
      setCatLinkedMedicineId('');
      setCatActive(true);
    }
    setIsCatalogueOpen(true);
  };

  const handleCatalogueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    clearFeedback();
    setBusy(true);
    try {
      const vacPaise = Math.round((Number(catVacChargeRupees) || 0) * 100);
      const admPaise = Math.round((Number(catAdminChargeRupees) || 0) * 100);
      const existingItem = editingCatId
        ? vaccineCatalogue.find((v) => v.id === editingCatId)
        : undefined;
      const nowIso = new Date().toISOString();
      const saved = await saveVaccineCatalogueItem({
        id: existingItem?.id || `vac-cat-${Date.now()}`,
        name: catName,
        description: catDescription,
        manufacturer: catManufacturer,
        targetDisease: catDisease,
        totalDosesInSeries: catDoses,
        recommendedIntervalDays: catInterval.trim() !== '' ? Number(catInterval) : undefined,
        eligibilityNotes: catEligibility,
        storageTemperatureGuidance: catTemp,
        routeOfAdministration: catRoute,
        standardSite: catSite,
        vaccineChargePaise: vacPaise,
        administrationChargePaise: admPaise,
        billingAmountPaise: vacPaise + admPaise,
        linkedMedicineId: catLinkedMedicineId || undefined,
        active: catActive,
        doctorApproved: isDoctorActor,
        createdAt: existingItem?.createdAt || nowIso,
        updatedAt: nowIso,
      });
      setIsCatalogueOpen(false);
      setActionSuccess(`Saved vaccine configuration "${saved.name}".`);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to save vaccine catalogue item.');
    } finally {
      setBusy(false);
    }
  };

  const handleSafetySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!safetyBatchTarget || busy) return;
    clearFeedback();
    setBusy(true);
    try {
      const updated = await toggleBatchRecallOrQuarantine({
        batchId: safetyBatchTarget.id,
        recalled: safetyActionType === 'recall',
        quarantined: safetyActionType === 'quarantine',
        recallReason: safetyActionType === 'clear' ? '' : safetyReason,
      });
      setSafetyBatchTarget(null);
      setSafetyReason('');
      setActionSuccess(
        `Updated batch ${updated.batchNumber} safety state (${
          updated.recalled ? 'Recalled' : updated.quarantined ? 'Quarantined' : 'Cleared'
        }).`
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to update batch safety state.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Syringe className="w-5 h-5 text-teal-600" />
            <span>{t.nav.vaccinations}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Doctor-Approved Vaccine Catalogue, FEFO Cold-Chain Lots, Safety Checklists &amp; Immunization Records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageCat && (
            <button
              type="button"
              onClick={() => openCatalogueModal()}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-teal-600" />
              <span>Add Vaccine</span>
            </button>
          )}
          {canSchedule && (
            <button
              type="button"
              onClick={openScheduleModal}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Schedule Vaccine</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <span className="text-[11px] font-medium text-slate-500">Total Records</span>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
            {kpis.total}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <span className="text-[11px] font-medium text-slate-500">Scheduled / Confirmed</span>
          <div className="text-xl font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400 mt-0.5">
            {kpis.pending}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <span className="text-[11px] font-medium text-slate-500">Administered</span>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
            {kpis.administered}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <span className="text-[11px] font-medium text-slate-500">Missed / Overdue</span>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
            {kpis.missed}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <span className="text-[11px] font-medium text-slate-500">Cancelled</span>
          <div className="text-xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
            {kpis.cancelled}
          </div>
        </div>
      </div>

      {/* Feedback Banners */}
      {actionError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button type="button" onClick={() => setActionError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {actionSuccess && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{actionSuccess}</span>
          </div>
          <button type="button" onClick={() => setActionSuccess(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('registry')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'registry'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <FileCheck2 className="w-3.5 h-3.5" />
          <span>Immunization Registry ({vaccinationRecords.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('catalogue')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'catalogue'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Vaccine Catalogue ({vaccineCatalogue.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('stock')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'stock'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Thermometer className="w-3.5 h-3.5" />
          <span>Cold-Chain Lots &amp; Recalls ({vaccineInventoryBatches.length})</span>
        </button>
      </div>

      {/* TAB 1: IMMUNIZATION REGISTRY & ADMINISTRATION */}
      {activeTab === 'registry' && (
        <div className="space-y-4">
          {/* Search & Filter Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by VAC #, patient name/ID, vaccine, doctor, or batch lot..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Filter vaccinations by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300"
              >
                <option value="all">All Statuses</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Administered">Administered</option>
                <option value="Missed">Missed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
              <select
                aria-label="Filter vaccinations by branch"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Master List */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRecords.map((rec) => {
                const isSelected = activeRecord?.id === rec.id;
                const branchCode =
                  branches.find((b) => b.id === resolveRecordBranchId(rec.branchId))?.code ||
                  'MAIN';
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => {
                      clearFeedback();
                      setSelectedRecordId(rec.id);
                    }}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer space-y-1.5 ${
                      isSelected
                        ? 'bg-teal-50/70 dark:bg-teal-950/30 border-l-4 border-teal-600'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-900 dark:text-white">
                        {rec.vaccinationNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${STATUS_BADGE_MAP[rec.status]}`}
                      >
                        {rec.status}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {rec.vaccineName}{' '}
                      <span className="font-mono text-[11px] font-medium text-teal-600 dark:text-teal-400">
                        (Dose {rec.doseNumber}/{rec.totalDosesInSeries})
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2">
                      <span className="truncate">
                        {rec.patientName} ({rec.patientCode || rec.patientId})
                      </span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                        {branchCode}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 flex items-center justify-between">
                      <span>{formatDateTime(rec.scheduledDateTime)}</span>
                      <span>
                        {rec.billingStatus}
                        {rec.batchNumber ? ` · Lot ${rec.batchNumber}` : ''}
                      </span>
                    </div>
                  </button>
                );
              })}

              {filteredRecords.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-500">
                  No vaccination records match your filters.
                </div>
              )}
            </div>

            {/* Detail Clinical Workspace */}
            <div className="lg:col-span-7">
              {activeRecord ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5 text-xs">
                  {/* Top Summary */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                          {activeRecord.vaccinationNumber}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${STATUS_BADGE_MAP[activeRecord.status]}`}
                        >
                          {activeRecord.status}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[10px]">
                          Dose {activeRecord.doseNumber} of {activeRecord.totalDosesInSeries}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            activeRecord.billingStatus === 'Billed'
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                              : activeRecord.billingStatus === 'Refunded'
                              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          Billing: {activeRecord.billingStatus}
                          {activeRecord.billedInvoiceNumber
                            ? ` (${activeRecord.billedInvoiceNumber})`
                            : ''}
                        </span>
                      </div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        {activeRecord.vaccineName} · {activeRecord.targetDisease}
                      </h2>
                      <div className="text-slate-600 dark:text-slate-300">
                        Patient: <strong>{activeRecord.patientName}</strong>{' '}
                        <span className="font-mono text-slate-400">
                          ({activeRecord.patientCode || activeRecord.patientId})
                        </span>
                        {activeRecord.doctorName ? ` · Doctor: ${activeRecord.doctorName}` : ''}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Scheduled: {formatDateTime(activeRecord.scheduledDateTime)} · Total Fee:{' '}
                        {formatCurrency(activeRecord.billingAmountPaise / 100)}
                      </div>
                    </div>
                  </div>

                  {/* Consent Status & History */}
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck
                          className={`w-4 h-4 ${
                            activeRecord.consentObtained && !activeRecord.consentWithdrawn
                              ? 'text-emerald-600'
                              : 'text-amber-600'
                          }`}
                        />
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white">
                            Informed Consent:{' '}
                          </span>
                          {activeRecord.consentWithdrawn ? (
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              Withdrawn ({activeRecord.consentAcknowledgedBy})
                            </span>
                          ) : activeRecord.consentObtained ? (
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              Granted by {activeRecord.consentAcknowledgedBy || activeRecord.patientName}{' '}
                              ({activeRecord.consentRelationship || 'Self'})
                            </span>
                          ) : (
                            <span className="font-semibold text-amber-700 dark:text-amber-400">
                              Pending Patient / Guardian Consent
                            </span>
                          )}
                        </div>
                      </div>

                      {activeRecord.status !== 'Administered' &&
                        activeRecord.status !== 'Cancelled' &&
                        (canSchedule || canAdminister) && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openConsentModal('Granted')}
                              className="px-2.5 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Grant Consent
                            </button>
                            <button
                              type="button"
                              onClick={() => openConsentModal('Withdrawn')}
                              className="px-2.5 py-1 rounded border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Withdraw
                            </button>
                          </div>
                        )}
                    </div>

                    {activeRecord.consentHistory && activeRecord.consentHistory.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 space-y-1 text-[11px] text-slate-500">
                        {activeRecord.consentHistory.map((ch, idx) => (
                          <div key={idx} className="font-mono">
                            {ch.action} by {ch.acknowledgedBy} ({ch.relationship}) · recorded by{' '}
                            {ch.recordedByName} on {formatDateTime(ch.timestamp)}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Pre-Administration Safety Checklist */}
                  <div className="space-y-2">
                    <div className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px]">
                      Pre-Administration Safety Checklist
                    </div>
                    <div className="space-y-1.5">
                      {activeRecord.safetyChecklist.map((chk) => {
                        const locked =
                          activeRecord.status === 'Administered' ||
                          activeRecord.status === 'Cancelled' ||
                          chk.id === 'vchk-5';
                        return (
                          <label
                            key={chk.id}
                            className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                              chk.verified
                                ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                            } ${locked ? 'opacity-85' : 'cursor-pointer'}`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={chk.verified}
                                disabled={locked || busy}
                                onChange={(e) =>
                                  handleToggleChecklist(chk.id, e.target.checked)
                                }
                                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                              />
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {chk.label}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono text-slate-400 shrink-0">
                              {chk.verified ? 'Verified' : 'Pending'}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Clinical Administration Record (when Administered) */}
                  {activeRecord.status === 'Administered' && (
                    <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-2">
                      <div className="font-bold text-emerald-900 dark:text-emerald-200 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        <PackageCheck className="w-4 h-4 text-emerald-600" />
                        <span>Administration &amp; Batch Verification</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        <div>
                          Batch Lot: <strong>{activeRecord.batchNumber || '—'}</strong>
                        </div>
                        <div>
                          Batch Expiry: <strong>{activeRecord.batchExpiryDate || '—'}</strong>
                        </div>
                        <div>
                          Site / Route:{' '}
                          <strong>
                            {activeRecord.administrationSite} ({activeRecord.route})
                          </strong>
                        </div>
                        <div>
                          Volume: <strong>{activeRecord.doseVolumeMl || '0.5 mL'}</strong>
                        </div>
                        <div>
                          Administered:{' '}
                          <strong>
                            {activeRecord.administeredAt
                              ? formatDateTime(activeRecord.administeredAt)
                              : '—'}
                          </strong>
                        </div>
                        <div>
                          Authorized Doctor:{' '}
                          <strong>{activeRecord.authorizedByDoctorName || '—'}</strong>
                        </div>
                      </div>
                      {activeRecord.screeningObservations && (
                        <div className="text-[11px] text-slate-700 dark:text-slate-300 pt-1 border-t border-emerald-200/50 dark:border-emerald-900/40">
                          <strong>Screening Observations:</strong>{' '}
                          {activeRecord.screeningObservations}
                        </div>
                      )}
                      {activeRecord.clinicalNotes && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-400">
                          <strong>Clinical Notes:</strong> {activeRecord.clinicalNotes}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Cancellation Reason Banner */}
                  {activeRecord.status === 'Cancelled' && activeRecord.cancellationReason && (
                    <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                      <strong>Cancellation Reason:</strong> {activeRecord.cancellationReason}
                    </div>
                  )}

                  {/* Next Dose Recommendation Card */}
                  {(activeRecord.nextDoseRecommended ||
                    (activeRecord.status === 'Administered' &&
                      activeRecord.doseNumber < activeRecord.totalDosesInSeries &&
                      isDoctorActor)) && (
                    <div className="p-3.5 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/40 dark:bg-teal-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="font-bold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-teal-600" />
                          <span>
                            {activeRecord.nextDoseRecommended
                              ? `Doctor Recommended Dose ${activeRecord.nextDoseNumber} on ${formatDate(
                                  activeRecord.nextDoseRecommendedDate || ''
                                )}`
                              : `Series Follow-Up (${activeRecord.doseNumber} of ${activeRecord.totalDosesInSeries} Completed)`}
                          </span>
                        </div>
                        {activeRecord.nextDoseDoctorNotes && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            {activeRecord.nextDoseDoctorNotes}
                          </div>
                        )}
                      </div>
                      {isDoctorActor &&
                        activeRecord.status === 'Administered' &&
                        activeRecord.doseNumber < activeRecord.totalDosesInSeries && (
                          <button
                            type="button"
                            onClick={openNextDoseModal}
                            className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {activeRecord.nextDoseRecommended
                              ? 'Update Recommendation'
                              : 'Recommend Next Dose'}
                          </button>
                        )}
                    </div>
                  )}

                  {/* Amendment History */}
                  {activeRecord.amendmentHistory && activeRecord.amendmentHistory.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <History className="w-3.5 h-3.5" />
                        <span>Clinical Amendment Audit Log</span>
                      </div>
                      {activeRecord.amendmentHistory.map((am, idx) => (
                        <div
                          key={idx}
                          className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-600 dark:text-slate-300 font-mono"
                        >
                          {formatDateTime(am.amendedAt)} · {am.amendedByName} ({am.amendedByRole})
                          — {am.reason}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
                    {(activeRecord.status === 'Scheduled' ||
                      activeRecord.status === 'Confirmed' ||
                      activeRecord.status === 'Missed') &&
                      canSchedule && (
                        <>
                          {activeRecord.status === 'Scheduled' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleStatusQuickChange('Confirmed')}
                              className="px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Confirm Visit
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={openRescheduleModal}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Reschedule
                          </button>
                          {activeRecord.status !== 'Missed' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleStatusQuickChange('Missed')}
                              className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-50 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Mark Missed
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              clearFeedback();
                              setCancelReason('');
                              setIsCancelOpen(true);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 hover:bg-rose-50 font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Cancel</span>
                          </button>
                        </>
                      )}

                    {(activeRecord.status === 'Scheduled' ||
                      activeRecord.status === 'Confirmed') &&
                      canAdminister && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={openAdministerModal}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Syringe className="w-3.5 h-3.5" />
                          <span>Administer Dose</span>
                        </button>
                      )}

                    {canAdminister && activeRecord.status !== 'Cancelled' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={openAmendModal}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Amend</span>
                      </button>
                    )}

                    {activeRecord.status !== 'Cancelled' &&
                      activeRecord.billingStatus !== 'Billed' &&
                      activeRecord.billingStatus !== 'Waived' &&
                      canPerform('salesBilling', 'create') && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={openBillModal}
                          className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>Generate Bill</span>
                        </button>
                      )}
                  </div>
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                  Select a vaccination record on the left to manage consent, checklist, batch lot, and administration.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: VACCINE CATALOGUE */}
      {activeTab === 'catalogue' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {vaccineCatalogue.map((item) => {
            const vacFee = item.vaccineChargePaise ?? item.billingAmountPaise;
            const adminFee = item.administrationChargePaise ?? 0;
            const totalFee = vacFee + adminFee;
            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.name}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          item.active
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {item.active ? 'Active' : 'Inactive'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          item.doctorApproved !== false
                            ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {item.doctorApproved !== false
                          ? 'Doctor Approved'
                          : 'Pending Doctor Approval'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {item.targetDisease} · {item.manufacturer}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {formatCurrency(totalFee / 100)}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Vac {formatCurrency(vacFee / 100)} + Adm {formatCurrency(adminFee / 100)}
                    </div>
                  </div>
                </div>

                {item.description && (
                  <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                    {item.description}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  <div>Series: {item.totalDosesInSeries} dose(s)</div>
                  <div>
                    Ref Interval:{' '}
                    {item.recommendedIntervalDays !== undefined
                      ? `${item.recommendedIntervalDays} days`
                      : 'Single / Clinical'}
                  </div>
                  <div>Route: {item.routeOfAdministration}</div>
                  <div>Site: {item.standardSite}</div>
                </div>

                <div className="text-[11px] text-slate-500 space-y-0.5">
                  <div>
                    <strong>Cold Chain:</strong> {item.storageTemperatureGuidance}
                  </div>
                  {item.eligibilityNotes && (
                    <div>
                      <strong>Eligibility Guidance:</strong> {item.eligibilityNotes}
                    </div>
                  )}
                  {item.reviewedByDoctorName && (
                    <div className="text-teal-700 dark:text-teal-400">
                      Reviewed by {item.reviewedByDoctorName}
                    </div>
                  )}
                </div>

                {canManageCat && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                    {item.doctorApproved === false && isDoctorActor && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          clearFeedback();
                          setBusy(true);
                          try {
                            await approveVaccineCatalogueItem(item.id);
                            setActionSuccess(
                              `Doctor approval recorded for "${item.name}".`
                            );
                          } catch (err: unknown) {
                            setActionError(
                              err instanceof Error ? err.message : 'Approval failed.'
                            );
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve Config</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openCatalogueModal(item)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Edit Vaccine
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: VACCINE COLD-CHAIN STOCK & RECALLS */}
      {activeTab === 'stock' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Vaccine Batches (Reusing Pharmacy Batch Inventory)
              </h3>
              <span className="text-[11px] text-slate-500">
                Expired, recalled, or quarantined batches are automatically blocked at administration.
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                    <th className="py-2.5 px-4">Branch</th>
                    <th className="py-2.5 px-4">Batch Lot</th>
                    <th className="py-2.5 px-4">Vaccine Formulation</th>
                    <th className="py-2.5 px-4">Storage / Bin</th>
                    <th className="py-2.5 px-4">Expiry</th>
                    <th className="py-2.5 px-4 text-center">Doses Left</th>
                    <th className="py-2.5 px-4">Safety Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {vaccineInventoryBatches.map((batch) => {
                    const expired = batch.expiryDate < todayStr;
                    const branchCode =
                      branches.find((b) => b.id === resolveRecordBranchId(batch.branchId))
                        ?.code || 'MAIN';
                    return (
                      <tr key={batch.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 font-mono text-[11px]">{branchCode}</td>
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-900 dark:text-white">
                          {batch.batchNumber}
                        </td>
                        <td className="py-2.5 px-4 font-medium">{batch.medicineName}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-500">
                          {batch.rackLocation || 'Cold Chain'}
                        </td>
                        <td
                          className={`py-2.5 px-4 font-mono ${
                            expired ? 'text-rose-600 font-bold' : ''
                          }`}
                        >
                          {batch.expiryDate}
                        </td>
                        <td className="py-2.5 px-4 text-center font-mono font-bold tabular-nums">
                          {batch.stock}
                        </td>
                        <td className="py-2.5 px-4">
                          {batch.recalled ? (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-semibold">
                              Recalled
                            </span>
                          ) : batch.quarantined ? (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                              Quarantined
                            </span>
                          ) : expired ? (
                            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-semibold">
                              Expired
                            </span>
                          ) : batch.stock <= 0 ? (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              Depleted
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                              Eligible
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {canManageBatchSafety && (
                            <div className="inline-flex items-center gap-1.5">
                              {batch.recalled || batch.quarantined ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    clearFeedback();
                                    setSafetyBatchTarget(batch);
                                    setSafetyActionType('clear');
                                    setSafetyReason('');
                                  }}
                                  className="px-2.5 py-1 rounded border border-emerald-300 text-emerald-700 hover:bg-emerald-50 text-[11px] font-semibold cursor-pointer"
                                >
                                  Clear Flag
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      clearFeedback();
                                      setSafetyBatchTarget(batch);
                                      setSafetyActionType('recall');
                                      setSafetyReason('');
                                    }}
                                    className="px-2.5 py-1 rounded border border-rose-300 text-rose-700 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer"
                                  >
                                    Recall
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      clearFeedback();
                                      setSafetyBatchTarget(batch);
                                      setSafetyActionType('quarantine');
                                      setSafetyReason('');
                                    }}
                                    className="px-2.5 py-1 rounded border border-amber-300 text-amber-700 hover:bg-amber-50 text-[11px] font-semibold cursor-pointer"
                                  >
                                    Quarantine
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Recent Vaccination Stock Movements ({vaccineMovements.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-4">Vaccine &amp; Batch</th>
                    <th className="py-2.5 px-4 text-center">Delta</th>
                    <th className="py-2.5 px-4">Stock After</th>
                    <th className="py-2.5 px-4">Actor &amp; Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {vaccineMovements.slice(0, 15).map((mv) => (
                    <tr key={mv.id}>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">
                        {formatDateTime(mv.createdAt)}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium">{mv.medicineName}</div>
                        <div className="text-[10px] font-mono text-slate-400">
                          Lot {mv.batchNumber}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono font-bold text-rose-600 tabular-nums">
                        {mv.delta ?? mv.quantityDelta}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums">{mv.newStock}</td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                        <div>{mv.reason}</div>
                        <div className="text-[10px] text-slate-400">
                          By {mv.performedByName || mv.actorName}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {vaccineMovements.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        No vaccination stock deductions recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SCHEDULE VACCINATION MODAL */}
      {isScheduleOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleScheduleSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Schedule Vaccination Dose
              </h3>
              <button
                type="button"
                onClick={() => setIsScheduleOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block font-semibold mb-1">Active Patient *</label>
                <select
                  required
                  value={schedPatientId}
                  onChange={(e) => setSchedPatientId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {activePatients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId}) · {p.age}y
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Doctor-Approved Vaccine *</label>
                  <select
                    required
                    value={schedCatalogueId}
                    onChange={(e) => {
                      setSchedCatalogueId(e.target.value);
                      setSchedDoseNumber(1);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {vaccineCatalogue
                      .filter((v) => v.active && v.doctorApproved !== false)
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.totalDosesInSeries} doses)
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Dose # *</label>
                  <input
                    type="number"
                    min={1}
                    max={
                      vaccineCatalogue.find((v) => v.id === schedCatalogueId)
                        ?.totalDosesInSeries || 10
                    }
                    required
                    value={schedDoseNumber}
                    onChange={(e) => setSchedDoseNumber(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Scheduled Date &amp; Time *</label>
                  <input
                    type="datetime-local"
                    required
                    value={schedDateTime}
                    onChange={(e) => setSchedDateTime(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Responsible Doctor</label>
                  <select
                    value={schedDoctorId}
                    onChange={(e) => setSchedDoctorId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {activeDoctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.specialization})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Clinic Branch *</label>
                <select
                  value={schedBranchId}
                  onChange={(e) => setSchedBranchId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {branches
                    .filter((b) => b.active)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsScheduleOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !schedCatalogueId || !schedPatientId}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Scheduling...' : 'Confirm Schedule'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INFORMED CONSENT MODAL */}
      {isConsentOpen && activeRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConsentSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {consentAction === 'Granted'
                  ? 'Record Informed Consent'
                  : 'Withdraw Informed Consent'}
              </h3>
              <button
                type="button"
                onClick={() => setIsConsentOpen(false)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <div>
                <label className="block font-semibold mb-1">Acknowledged By (Name) *</label>
                <input
                  type="text"
                  required
                  value={consentAckBy}
                  onChange={(e) => setConsentAckBy(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Relationship *</label>
                <select
                  value={consentRel}
                  onChange={(e) =>
                    setConsentRel(e.target.value as 'Self' | 'Parent' | 'Guardian')
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Self">Self (Patient)</option>
                  <option value="Parent">Parent</option>
                  <option value="Guardian">Legal Guardian</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={consentNotes}
                  onChange={(e) => setConsentNotes(e.target.value)}
                  placeholder="Optional consent verification notes"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsConsentOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`px-4 py-2 rounded-lg text-white font-semibold cursor-pointer ${
                  consentAction === 'Granted' ? 'bg-emerald-600' : 'bg-rose-600'
                }`}
              >
                {consentAction === 'Granted' ? 'Save Consent Granted' : 'Confirm Withdrawal'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADMINISTER VACCINE MODAL */}
      {isAdministerOpen && activeRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleAdministerSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden text-xs my-6"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Administer Vaccine · {activeRecord.vaccinationNumber}
                </h3>
                <p className="text-[11px] text-slate-500">
                  FEFO batch selection &amp; atomic stock deduction
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAdministerOpen(false)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-3 max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block font-semibold mb-1">Eligible FEFO Vaccine Batch *</label>
                <select
                  required
                  value={adminBatchId}
                  onChange={(e) => setAdminBatchId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                >
                  {batchAvailabilityForActive.eligible.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchNumber} · {b.medicineName} · Exp {b.expiryDate} ({b.stock} doses)
                    </option>
                  ))}
                  {batchAvailabilityForActive.eligible.length === 0 && (
                    <option value="">No eligible unexpired non-recalled lots at branch</option>
                  )}
                </select>
              </div>

              {batchAvailabilityForActive.blocked.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1 text-[11px] text-amber-900 dark:text-amber-200">
                  <div className="font-bold">Blocked / Restricted Lots:</div>
                  {batchAvailabilityForActive.blocked.map(({ batch, reason }) => (
                    <div key={batch.id} className="font-mono">
                      • {batch.batchNumber}: {reason}
                    </div>
                  ))}
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Authorizing Doctor *</label>
                <select
                  required
                  value={adminDoctorUid}
                  onChange={(e) => setAdminDoctorUid(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {doctorAuthorizers.map((s) => (
                    <option key={s.id} value={s.uid || s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Site *</label>
                  <input
                    type="text"
                    required
                    value={adminSite}
                    onChange={(e) => setAdminSite(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Route</label>
                  <select
                    value={adminRoute}
                    onChange={(e) =>
                      setAdminRoute(e.target.value as VaccineAdministrationRoute)
                    }
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Intramuscular">Intramuscular</option>
                    <option value="Subcutaneous">Subcutaneous</option>
                    <option value="Intradermal">Intradermal</option>
                    <option value="Oral">Oral</option>
                    <option value="Intranasal">Intranasal</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Volume</label>
                  <input
                    type="text"
                    value={adminVolume}
                    onChange={(e) => setAdminVolume(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Pre-Administration Screening Observations *
                </label>
                <textarea
                  rows={2}
                  required
                  minLength={3}
                  value={adminScreening}
                  onChange={(e) => setAdminScreening(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Clinical Notes</label>
                <textarea
                  rows={2}
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Optional post-observation notes (15-min observation)"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAdministerOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !adminBatchId || !adminDoctorUid}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Recording...' : 'Record Administration'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* NEXT DOSE RECOMMENDATION MODAL */}
      {isNextDoseOpen && activeRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleNextDoseSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Recommend Dose {activeRecord.doseNumber + 1} Follow-Up Date
              </h3>
              <button
                type="button"
                onClick={() => setIsNextDoseOpen(false)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              {activeCatalogueItem?.recommendedIntervalDays !== undefined && (
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                  Catalogue Reference Interval:{' '}
                  <strong>{activeCatalogueItem.recommendedIntervalDays} days</strong> (Clinician sets explicit target date).
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Recommended Date (YYYY-MM-DD) *</label>
                <input
                  type="date"
                  required
                  value={nextDoseDate}
                  onChange={(e) => setNextDoseDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Doctor Instructions</label>
                <textarea
                  rows={2}
                  value={nextDoseNotes}
                  onChange={(e) => setNextDoseNotes(e.target.value)}
                  placeholder="Clinical guidance for the subsequent dose"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsNextDoseOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Save Recommendation
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RESCHEDULE MODAL */}
      {isRescheduleOpen && activeRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRescheduleSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Reschedule {activeRecord.vaccinationNumber}
              </h3>
              <button
                type="button"
                onClick={() => setIsRescheduleOpen(false)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <div>
                <label className="block font-semibold mb-1">New Date &amp; Time *</label>
                <input
                  type="datetime-local"
                  required
                  value={reschedDateTime}
                  onChange={(e) => setReschedDateTime(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Doctor</label>
                <select
                  value={reschedDoctorId}
                  onChange={(e) => setReschedDoctorId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">Keep Current Doctor</option>
                  {activeDoctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsRescheduleOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Save Reschedule
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CANCEL MODAL */}
      {isCancelOpen && activeRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleStatusQuickChange('Cancelled', cancelReason);
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Cancel Vaccination {activeRecord.vaccinationNumber}
              </h3>
              <button
                type="button"
                onClick={() => setIsCancelOpen(false)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <label className="block font-semibold">Cancellation Reason (min 5 chars) *</label>
              <input
                type="text"
                required
                minLength={5}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Patient deferred due to acute fever"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCancelOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Keep Scheduled
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
              >
                Confirm Cancellation
              </button>
            </div>
          </form>
        </div>
      )}

      {/* AMEND RECORD MODAL */}
      {isAmendOpen && activeRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAmendSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Audited Amendment · {activeRecord.vaccinationNumber}
              </h3>
              <button
                type="button"
                onClick={() => setIsAmendOpen(false)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <div>
                <label className="block font-semibold mb-1">
                  Amendment Reason (min 5 chars) *
                </label>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={amendReason}
                  onChange={(e) => setAmendReason(e.target.value)}
                  placeholder="Reason for audit trail"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Updated Clinical Notes</label>
                <textarea
                  rows={3}
                  value={amendNotes}
                  onChange={(e) => setAmendNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAmendOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Save Amendment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BILLING MODAL */}
      {isBillOpen && activeRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleBillSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Generate Immunization Invoice
              </h3>
              <button
                type="button"
                onClick={() => setIsBillOpen(false)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 font-mono space-y-1">
                <div className="flex justify-between">
                  <span>Vaccine Charge:</span>
                  <span>
                    {formatCurrency(
                      (activeRecord.vaccineChargePaise ?? activeRecord.billingAmountPaise) / 100
                    )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Administration Fee:</span>
                  <span>
                    {formatCurrency((activeRecord.administrationChargePaise ?? 0) / 100)}
                  </span>
                </div>
                <div className="flex justify-between font-bold border-t border-slate-200 dark:border-slate-700 pt-1">
                  <span>Net Payable:</span>
                  <span>
                    {formatCurrency(
                      Math.max(
                        0,
                        activeRecord.billingAmountPaise / 100 - (Number(billDiscount) || 0)
                      )
                    )}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Payment Mode</label>
                  <select
                    value={billMode}
                    onChange={(e) => setBillMode(e.target.value as PaymentMode)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="UPI">UPI / QR</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Pending">Pending / Credit</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Discount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={billDiscount}
                    onChange={(e) => setBillDiscount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Invoice Notes</label>
                <input
                  type="text"
                  value={billNotes}
                  onChange={(e) => setBillNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsBillOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
              >
                {busy ? 'Generating...' : 'Generate Invoice'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD / EDIT VACCINE CATALOGUE MODAL */}
      {isCatalogueOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCatalogueSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden text-xs my-6"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingCatId ? 'Edit Vaccine Configuration' : 'Add Vaccine to Catalogue'}
              </h3>
              <button
                type="button"
                onClick={() => setIsCatalogueOpen(false)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Vaccine Name *</label>
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="e.g. Hepatitis B Adult Vaccine"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Target Disease *</label>
                  <input
                    type="text"
                    required
                    value={catDisease}
                    onChange={(e) => setCatDisease(e.target.value)}
                    placeholder="e.g. Hepatitis B Virus"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Manufacturer *</label>
                  <input
                    type="text"
                    required
                    value={catManufacturer}
                    onChange={(e) => setCatManufacturer(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Total Doses *</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    required
                    value={catDoses}
                    onChange={(e) => setCatDoses(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Ref Interval (Days)</label>
                  <input
                    type="number"
                    min={0}
                    value={catInterval}
                    onChange={(e) => setCatInterval(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Route</label>
                  <select
                    value={catRoute}
                    onChange={(e) =>
                      setCatRoute(e.target.value as VaccineAdministrationRoute)
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Intramuscular">Intramuscular</option>
                    <option value="Subcutaneous">Subcutaneous</option>
                    <option value="Intradermal">Intradermal</option>
                    <option value="Oral">Oral</option>
                    <option value="Intranasal">Intranasal</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Standard Site</label>
                  <input
                    type="text"
                    value={catSite}
                    onChange={(e) => setCatSite(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Linked Inventory Item</label>
                  <select
                    value={catLinkedMedicineId}
                    onChange={(e) => setCatLinkedMedicineId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">Auto-Match by Name</option>
                    {medicines
                      .filter((m) => m.category === 'Vaccines')
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Vaccine Fee (₹) *</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    required
                    value={catVacChargeRupees}
                    onChange={(e) => setCatVacChargeRupees(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Administration Fee (₹) *</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    required
                    value={catAdminChargeRupees}
                    onChange={(e) => setCatAdminChargeRupees(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Cold Chain Guidance</label>
                <input
                  type="text"
                  value={catTemp}
                  onChange={(e) => setCatTemp(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Eligibility &amp; Age Guidance</label>
                <input
                  type="text"
                  value={catEligibility}
                  onChange={(e) => setCatEligibility(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={catDescription}
                  onChange={(e) => setCatDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={catActive}
                  onChange={(e) => setCatActive(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600"
                />
                <span>Active for clinic scheduling</span>
              </label>
            </div>
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCatalogueOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Save Catalogue Item
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BATCH RECALL / QUARANTINE MODAL */}
      {safetyBatchTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSafetySubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {safetyActionType === 'clear'
                  ? `Clear Safety Flag · ${safetyBatchTarget.batchNumber}`
                  : safetyActionType === 'recall'
                  ? `Recall Batch · ${safetyBatchTarget.batchNumber}`
                  : `Quarantine Batch · ${safetyBatchTarget.batchNumber}`}
              </h3>
              <button
                type="button"
                onClick={() => setSafetyBatchTarget(null)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <p className="text-slate-600 dark:text-slate-300">
                Formulation: <strong>{safetyBatchTarget.medicineName}</strong> (Exp{' '}
                {safetyBatchTarget.expiryDate})
              </p>
              {safetyActionType !== 'clear' && (
                <div>
                  <label className="block font-semibold mb-1">Safety / Recall Reason *</label>
                  <input
                    type="text"
                    required
                    value={safetyReason}
                    onChange={(e) => setSafetyReason(e.target.value)}
                    placeholder="e.g. Manufacturer recall notice / cold-chain excursion"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              )}
            </div>
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSafetyBatchTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`px-4 py-2 rounded-lg text-white font-semibold cursor-pointer ${
                  safetyActionType === 'clear' ? 'bg-emerald-600' : 'bg-rose-600'
                }`}
              >
                Confirm
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INVOICE PREVIEW MODAL */}
      <InvoiceModal
        invoice={previewInvoice}
        isOpen={Boolean(previewInvoice)}
        onClose={() => setPreviewInvoice(null)}
      />
    </div>
  );
};
