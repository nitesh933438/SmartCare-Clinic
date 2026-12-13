import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { toPaise, fromPaise } from '../../lib/financeMath';
import { daysBetweenIso } from '../../lib/analyticsEngine';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from '../../lib/branchIsolation';
import {
  BillingType,
  PaymentMode,
  ServiceIncomeCategory,
  InvoiceItem,
  Patient,
  Invoice,
} from '../../types/clinic';
import {
  X,
  Receipt,
  Trash2,
  AlertCircle,
  User,
  Stethoscope,
  Pill,
  ClipboardPlus,
  FlaskConical,
  Scan,
  Syringe,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { computeDiagnosticOrderTotalsPaise } from '../../lib/laboratory';
import {
  computeImagingOrderTotalsPaise,
  validateImagingOrderForBilling,
} from '../../lib/radiology';
import { buildVaccinationBillingPayload } from '../../lib/vaccinations';
import { INGREDIENT_MAPPING_LIMITATION_NOTICE } from '../../lib/allergySafety';

interface NewBillingModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedPatient?: Patient | null;
  onInvoiceCreated: (invoice: Invoice) => void;
}

export const NewBillingModal: React.FC<NewBillingModalProps> = ({
  isOpen,
  onClose,
  preselectedPatient,
  onInvoiceCreated,
}) => {
  const { t } = useLanguage();
  const {
    patients,
    medicines,
    medicineBatches,
    consultations,
    dispensings,
    diagnosticOrders,
    imagingOrders,
    vaccinationRecords,
    vaccineCatalogue,
    invoices,
    doctors,
    branches,
    activeBranchId,
    clinicSettings,
    patientAllergies,
    adverseDrugReactions,
    checkPrescriptionAllergiesForPatient,
    addInvoice,
    getClinicToday,
  } = useData();
  const { currentUser } = useAuth();

  const todayStr = getClinicToday();
  const activeBranches = branches.filter((b) => b.active && canStaffAccessBranch(currentUser, b.id));
  const branchChoices = activeBranches.length > 0 ? activeBranches : branches.filter((b) => b.active);

  const [billingBranchId, setBillingBranchId] = useState<string>(
    activeBranchId || DEFAULT_BRANCH_ID
  );
  const activeDoctors = doctors.filter((d) => d.active);
  const initialDoctor = activeDoctors[0] || doctors[0];

  const [billingType, setBillingType] = useState<BillingType>('both');
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    preselectedPatient ? preselectedPatient.id : patients[0]?.id || ''
  );
  const [isWalkIn, setIsWalkIn] = useState(false);
  const [walkInName, setWalkInName] = useState('Walk-in Customer');
  const [walkInPhone, setWalkInPhone] = useState('+91 ');

  // Optional Consultation / Dispensing cross-branch verification links
  const [linkedConsultationId, setLinkedConsultationId] = useState<string>('');
  const [linkedDispensingId, setLinkedDispensingId] = useState<string>('');
  const [allowCrossBranch, setAllowCrossBranch] = useState<boolean>(false);

  // Doctor & consultation
  const [doctorName, setDoctorName] = useState(initialDoctor?.name || '');
  const [consultationFee, setConsultationFee] = useState<number>(
    initialDoctor?.consultationFee ?? clinicSettings.defaultConsultationFee
  );

  // Procedure / Diagnostic / Other Service fields
  const [serviceCategory, setServiceCategory] = useState<ServiceIncomeCategory>('Procedures');
  const [serviceDescription, setServiceDescription] = useState('12-Lead ECG / Dressing Procedure');
  const [serviceFee, setServiceFee] = useState<number>(850);
  const [selectedDiagOrderId, setSelectedDiagOrderId] = useState<string>('');
  const [selectedImagingOrderId, setSelectedImagingOrderId] = useState<string>('');
  const [selectedVaccinationId, setSelectedVaccinationId] = useState<string>('');

  const getBranchUsableStock = (medicineId: string, branchId: string = billingBranchId): number => {
    const medBatches = medicineBatches.filter((b) => b.medicineId === medicineId);
    if (medBatches.length === 0) {
      const m = medicines.find((med) => med.id === medicineId);
      return m && daysBetweenIso(todayStr, m.expiryDate) >= 0 ? m.stock : 0;
    }
    return medBatches
      .filter(
        (b) =>
          resolveRecordBranchId(b.branchId) === branchId &&
          b.stock > 0 &&
          !b.recalled &&
          !b.quarantined &&
          daysBetweenIso(todayStr, b.expiryDate) >= 0
      )
      .reduce((sum, b) => sum + b.stock, 0);
  };

  // Medicine items
  const [items, setItems] = useState<InvoiceItem[]>(() => {
    const initBranch = activeBranchId || DEFAULT_BRANCH_ID;
    const firstValidMed = medicines.find((m) => getBranchUsableStock(m.id, initBranch) > 0);
    if (!firstValidMed) return [];
    return [
      {
        medicineId: firstValidMed.id,
        medicineName: `${firstValidMed.name} (${firstValidMed.unit})`,
        batch: firstValidMed.batchNumber,
        quantity: 1,
        unitPrice: firstValidMed.sellingPrice,
        taxPercent: 5,
        total: firstValidMed.sellingPrice,
      },
    ];
  });

  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [isPartialPayment, setIsPartialPayment] = useState(false);
  const [partialPaidInput, setPartialPaidInput] = useState<number>(500);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const currentPatient = patients.find((p) => p.id === selectedPatientId);
  const patientConsultations = !isWalkIn && currentPatient
    ? consultations.filter((c) => c.patientId === currentPatient.id)
    : [];
  const patientDispensings = !isWalkIn && currentPatient
    ? dispensings.filter((d) => d.patientId === currentPatient.id && d.status !== 'Reversed')
    : [];
  const selectedCons = patientConsultations.find((c) => c.id === linkedConsultationId);
  const selectedDisp = patientDispensings.find((d) => d.id === linkedDispensingId);
  const hasBranchMismatch =
    (selectedCons && resolveRecordBranchId(selectedCons.branchId) !== billingBranchId) ||
    (selectedDisp && resolveRecordBranchId(selectedDisp.branchId) !== billingBranchId);
  const isAdmin = currentUser?.role === 'Admin';
  const isDiagnosticOrderFlow = billingType === 'diagnostic_only';
  const isImagingOnlyFlow = billingType === 'imaging_only';
  const isConsultPlusImagingFlow = billingType === 'consultation_plus_imaging';
  const isImagingOrderFlow = isImagingOnlyFlow || isConsultPlusImagingFlow;
  const isVaccinationFlow = billingType === 'vaccination_service';
  const isServiceFlow = billingType === 'procedure_service' || billingType === 'other_income';
  const showDoctorFields =
    billingType === 'both' || billingType === 'consultation_only' || isConsultPlusImagingFlow;
  const showMedicineFields = billingType === 'both' || billingType === 'medicine_only';

  const billingPatientAllergies = !isWalkIn && currentPatient
    ? patientAllergies.filter(
        (a) =>
          (a.patientId === currentPatient.id || a.patientId === currentPatient.patientId) &&
          a.status !== 'Ruled Out' &&
          a.status !== 'Resolved or Inactive'
      )
    : [];
  const billingPatientAdrs = !isWalkIn && currentPatient
    ? adverseDrugReactions.filter(
        (r) =>
          (r.patientId === currentPatient.id || r.patientId === currentPatient.patientId) &&
          r.resolutionStatus !== 'Not Confirmed'
      )
    : [];
  const billingItemAllergyCheck = !isWalkIn && currentPatient && showMedicineFields
    ? checkPrescriptionAllergiesForPatient(
        currentPatient.id,
        items.map((i) => i.medicineName)
      )
    : null;

  const unbilledDiagnosticOrders = diagnosticOrders.filter(
    (o) =>
      o.status !== 'Cancelled' &&
      o.billingStatus !== 'Billed' &&
      (isWalkIn || !currentPatient ? true : o.patientId === currentPatient.id)
  );
  const selectedDiagOrder = diagnosticOrders.find((o) => o.id === selectedDiagOrderId) || null;
  const diagTotals = selectedDiagOrder
    ? computeDiagnosticOrderTotalsPaise(selectedDiagOrder)
    : null;
  const hasDiagBranchMismatch = Boolean(
    isDiagnosticOrderFlow &&
      selectedDiagOrder &&
      resolveRecordBranchId(selectedDiagOrder.performingBranchId) !== billingBranchId &&
      resolveRecordBranchId(selectedDiagOrder.orderingBranchId) !== billingBranchId
  );

  const unbilledImagingOrders = imagingOrders.filter(
    (o) =>
      o.status !== 'Cancelled' &&
      o.billingStatus !== 'Billed' &&
      (isWalkIn || !currentPatient ? true : o.patientId === currentPatient.id)
  );
  const selectedImagingOrder =
    imagingOrders.find((o) => o.id === selectedImagingOrderId) || null;
  const imgTotals = selectedImagingOrder
    ? computeImagingOrderTotalsPaise(selectedImagingOrder)
    : null;
  const hasImgBranchMismatch = Boolean(
    isImagingOrderFlow &&
      selectedImagingOrder &&
      resolveRecordBranchId(selectedImagingOrder.performingBranchId) !== billingBranchId &&
      resolveRecordBranchId(selectedImagingOrder.orderingBranchId) !== billingBranchId
  );

  const unbilledVaccinations = vaccinationRecords.filter(
    (v) =>
      v.status !== 'Cancelled' &&
      v.billingStatus !== 'Billed' &&
      v.billingStatus !== 'Waived' &&
      (isWalkIn || !currentPatient ? true : v.patientId === currentPatient.id)
  );
  const selectedVaccination =
    vaccinationRecords.find((v) => v.id === selectedVaccinationId) || null;
  const vacBillingPayload = useMemoVaccinationPayload(
    selectedVaccination,
    vaccineCatalogue
  );
  function useMemoVaccinationPayload(
    rec: typeof selectedVaccination,
    cat: typeof vaccineCatalogue
  ) {
    if (!rec) return null;
    try {
      return buildVaccinationBillingPayload({
        record: rec,
        catalogueItem: cat.find((c) => c.id === rec.catalogueItemId) || null,
      });
    } catch {
      return null;
    }
  }

  const handleAddItem = (medicineId: string) => {
    setError(null);
    const med = medicines.find((m) => m.id === medicineId);
    if (!med) return;

    const branchStock = getBranchUsableStock(med.id, billingBranchId);
    if (branchStock <= 0) {
      setError(`${med.name} has no usable unexpired stock at the selected branch.`);
      return;
    }

    const existingIdx = items.findIndex((i) => i.medicineId === medicineId);
    if (existingIdx >= 0) {
      if (items[existingIdx].quantity + 1 > branchStock) {
        setError(`Only ${branchStock} usable units of ${med.name} are available at this branch.`);
        return;
      }
      const updated = [...items];
      updated[existingIdx] = {
        ...updated[existingIdx],
        quantity: updated[existingIdx].quantity + 1,
        total: fromPaise(
          (updated[existingIdx].quantity + 1) * toPaise(updated[existingIdx].unitPrice)
        ),
      };
      setItems(updated);
    } else {
      setItems([
        ...items,
        {
          medicineId: med.id,
          medicineName: `${med.name} (${med.unit})`,
          batch: med.batchNumber,
          quantity: 1,
          unitPrice: med.sellingPrice,
          taxPercent: 5,
          total: med.sellingPrice,
        },
      ]);
    }
  };

  const handleUpdateItemQty = (index: number, qty: number) => {
    if (qty <= 0) {
      handleRemoveItem(index);
      return;
    }
    const targetItem = items[index];
    const med = medicines.find((m) => m.id === targetItem?.medicineId);
    const branchStock = med ? getBranchUsableStock(med.id, billingBranchId) : 0;
    if (med && qty > branchStock) {
      setError(`Cannot exceed available branch stock (${branchStock}) for ${med.name}.`);
      return;
    }
    setError(null);
    const updated = [...items];
    updated[index] = {
      ...updated[index],
      quantity: qty,
      total: fromPaise(qty * toPaise(updated[index].unitPrice)),
    };
    setItems(updated);
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, idx) => idx !== index));
  };

  // Decimal-safe integer paise calculations
  const consultPaise = showDoctorFields ? Math.max(0, toPaise(consultationFee)) : 0;
  const servicePaise = isServiceFlow ? Math.max(0, toPaise(serviceFee)) : 0;
  const diagSubtotalPaise = isDiagnosticOrderFlow && diagTotals ? diagTotals.subtotalPaise : 0;
  const imgSubtotalPaise = isImagingOrderFlow && imgTotals ? imgTotals.subtotalPaise : 0;
  const vacSubtotalPaise =
    isVaccinationFlow && vacBillingPayload ? vacBillingPayload.totalAmountPaise : 0;
  const medsSubtotalPaise = showMedicineFields
    ? items.reduce((sum, item) => sum + toPaise(item.total), 0)
    : 0;

  const subtotalPaise =
    consultPaise +
    servicePaise +
    diagSubtotalPaise +
    imgSubtotalPaise +
    vacSubtotalPaise +
    medsSubtotalPaise;
  const medsTaxPaise = showMedicineFields
    ? items.reduce(
        (sum, item) => sum + Math.round((toPaise(item.total) * (item.taxPercent ?? 0)) / 100),
        0
      )
    : 0;
  const diagTaxPaise = isDiagnosticOrderFlow && diagTotals ? diagTotals.taxPaise : 0;
  const imgTaxPaise = isImagingOrderFlow && imgTotals ? imgTotals.taxPaise : 0;
  const taxPaise = medsTaxPaise + diagTaxPaise + imgTaxPaise;

  const discountPaise = Math.min(subtotalPaise, Math.max(0, toPaise(discountAmount)));
  const grandTotalPaise = Math.max(0, subtotalPaise - discountPaise + taxPaise);
  const grandTotal = fromPaise(grandTotalPaise);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (!isWalkIn && !currentPatient) {
      setError('Please select a registered patient or switch to walk-in.');
      return;
    }

    if (isDiagnosticOrderFlow) {
      if (!selectedDiagOrder || !diagTotals) {
        setError('Please select an unbilled diagnostic test order to invoice.');
        return;
      }
      if (isWalkIn) {
        setError('Diagnostic order invoices must be linked to the ordered registered patient.');
        return;
      }
    }

    if (isImagingOrderFlow) {
      if (!selectedImagingOrder || !imgTotals) {
        setError('Please select an unbilled radiology & imaging order to invoice.');
        return;
      }
      if (isWalkIn) {
        setError('Imaging order invoices must be linked to the ordered registered patient.');
        return;
      }
      const imgValidation = validateImagingOrderForBilling({
        order: selectedImagingOrder,
        existingInvoices: invoices,
        billingBranchId,
        allowCrossBranch: isAdmin ? allowCrossBranch : false,
      });
      if (!imgValidation.valid) {
        setError(imgValidation.reason || 'Imaging order cannot be billed.');
        return;
      }
    }

    if (isVaccinationFlow) {
      if (!selectedVaccination || !vacBillingPayload) {
        setError('Please select an unbilled vaccination record to invoice.');
        return;
      }
      if (isWalkIn) {
        setError('Vaccination invoices must be linked to the scheduled registered patient.');
        return;
      }
    }

    if (showMedicineFields && items.length === 0) {
      setError('Please add at least one medicine item to the invoice.');
      return;
    }

    if (showMedicineFields) {
      for (const item of items) {
        const med = medicines.find((m) => m.id === item.medicineId);
        if (!med) {
          setError(`Medicine "${item.medicineName}" is no longer in inventory.`);
          return;
        }
        const branchStock = getBranchUsableStock(med.id, billingBranchId);
        if (branchStock <= 0) {
          setError(`"${med.name}" has no unexpired, non-recalled stock at the selected branch.`);
          return;
        }
        if (item.quantity > branchStock) {
          setError(`Insufficient branch stock for "${med.name}" (${branchStock} available at selected branch).`);
          return;
        }
      }
    }

    if (isServiceFlow && (!serviceDescription.trim() || servicePaise <= 0)) {
      setError('Please enter a valid procedure/service description and fee.');
      return;
    }

    let finalStatus: Invoice['paymentStatus'] = 'Paid';
    let finalPaidAmount = grandTotal;

    if (paymentMode === 'Pending') {
      finalStatus = 'Pending';
      finalPaidAmount = 0;
    } else if (isPartialPayment) {
      const partialPaise = toPaise(partialPaidInput);
      if (partialPaise <= 0 || partialPaise >= grandTotalPaise) {
        setError(
          `Partial payment must be strictly between ₹0.01 and ₹${fromPaise(grandTotalPaise - 1).toFixed(2)}.`
        );
        return;
      }
      finalStatus = 'Partial';
      finalPaidAmount = fromPaise(partialPaise);
    }

    const patientName = isWalkIn ? walkInName.trim() || 'Walk-in' : currentPatient?.name || 'Walk-in';
    const patientPhone = isWalkIn ? walkInPhone : currentPatient?.phone || '+91 00000 00000';
    const patientId = isWalkIn ? 'walk-in' : currentPatient?.id || '';

    const resolvedType: BillingType =
      isDiagnosticOrderFlow
        ? 'diagnostic_only'
        : isConsultPlusImagingFlow
        ? 'consultation_plus_imaging'
        : isImagingOnlyFlow
        ? 'imaging_only'
        : isVaccinationFlow
        ? 'vaccination_service'
        : isServiceFlow && serviceCategory === 'Other Clinic Income'
        ? 'other_income'
        : isServiceFlow
        ? 'procedure_service'
        : billingType;

    setSubmitting(true);
    try {
      const newInvoice = await addInvoice({
        type: resolvedType,
        patientId,
        patientName,
        patientPhone,
        doctorName: isDiagnosticOrderFlow
          ? selectedDiagOrder?.doctorName
          : isImagingOnlyFlow
          ? selectedImagingOrder?.doctorName
          : isVaccinationFlow
          ? selectedVaccination?.doctorName || selectedVaccination?.authorizedByDoctorName
          : showDoctorFields || isServiceFlow
          ? doctorName
          : undefined,
        consultationFee: isVaccinationFlow && vacBillingPayload
          ? vacBillingPayload.administrationChargeInr
          : fromPaise(consultPaise),
        serviceCategory:
          isDiagnosticOrderFlow || isImagingOrderFlow
            ? 'Diagnostic/Service Charges'
            : isVaccinationFlow
            ? 'Procedures'
            : isServiceFlow
            ? serviceCategory
            : undefined,
        serviceDescription:
          isDiagnosticOrderFlow && diagTotals
            ? diagTotals.description
            : isImagingOrderFlow && imgTotals
            ? imgTotals.description
            : isVaccinationFlow && vacBillingPayload
            ? vacBillingPayload.lineSummary
            : isServiceFlow
            ? serviceDescription.trim()
            : undefined,
        serviceFee:
          isDiagnosticOrderFlow && diagTotals
            ? diagTotals.subtotal
            : isImagingOrderFlow && imgTotals
            ? imgTotals.subtotal
            : isVaccinationFlow && vacBillingPayload
            ? vacBillingPayload.vaccineChargeInr
            : isServiceFlow
            ? fromPaise(servicePaise)
            : undefined,
        items: showMedicineFields ? items : [],
        subtotal: fromPaise(subtotalPaise),
        discountAmount: fromPaise(discountPaise),
        taxAmount: fromPaise(taxPaise),
        grandTotal,
        paidAmount: finalPaidAmount,
        paymentMode,
        paymentStatus: finalStatus,
        notes: notes.trim() || undefined,
        billedBy: currentUser?.name || 'Clinic Operator',
        branchId: billingBranchId,
        consultationId:
          isDiagnosticOrderFlow && selectedDiagOrder
            ? selectedDiagOrder.consultationId
            : isImagingOrderFlow && selectedImagingOrder
            ? selectedImagingOrder.consultationId
            : linkedConsultationId || undefined,
        dispensingId: linkedDispensingId || undefined,
        diagnosticOrderId:
          isDiagnosticOrderFlow && selectedDiagOrder ? selectedDiagOrder.id : undefined,
        imagingOrderId:
          isImagingOrderFlow && selectedImagingOrder ? selectedImagingOrder.id : undefined,
        vaccinationRecordId:
          isVaccinationFlow && selectedVaccination ? selectedVaccination.id : undefined,
        idempotencyKey:
          isVaccinationFlow && vacBillingPayload ? vacBillingPayload.idempotencyKey : undefined,
        allowCrossBranch: isAdmin ? allowCrossBranch : false,
      });

      onInvoiceCreated(newInvoice);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error generating invoice');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.billing.createInvoice}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden my-6 animate-in fade-in zoom-in-95"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                {t.billing.createInvoice}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                OPD Consultation, Pharmacy POS, Procedures & Service Billing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Transaction Type Switcher */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              {t.billing.transactionType}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setBillingType('both')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  billingType === 'both'
                    ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200 ring-1 ring-teal-600'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-xs">
                  <Stethoscope className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>OPD + Meds</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">Consult + Pharmacy</p>
              </button>

              <button
                type="button"
                onClick={() => setBillingType('medicine_only')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  billingType === 'medicine_only'
                    ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200 ring-1 ring-teal-600'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-xs">
                  <Pill className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>Pharmacy Only</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">OTC / Retail Dispense</p>
              </button>

              <button
                type="button"
                onClick={() => setBillingType('consultation_only')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  billingType === 'consultation_only'
                    ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200 ring-1 ring-teal-600'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-xs">
                  <User className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>Consultation</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">Doctor OPD Fee Only</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsWalkIn(false);
                  setBillingType('diagnostic_only');
                }}
                className={`p-3 rounded-xl border text-left transition-all ${
                  isDiagnosticOrderFlow
                    ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200 ring-1 ring-teal-600'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-xs">
                  <FlaskConical className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>Diagnostic Order</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">Linked Lab Tests</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsWalkIn(false);
                  setBillingType('imaging_only');
                }}
                className={`p-3 rounded-xl border text-left transition-all ${
                  isImagingOnlyFlow
                    ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200 ring-1 ring-teal-600'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-xs">
                  <Scan className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>Imaging Order</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">Radiology Only</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsWalkIn(false);
                  setBillingType('consultation_plus_imaging');
                }}
                className={`p-3 rounded-xl border text-left transition-all ${
                  isConsultPlusImagingFlow
                    ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200 ring-1 ring-teal-600'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-xs">
                  <Scan className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                  <span>OPD + Imaging</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">Consult + Scan</p>
              </button>

              <button
                type="button"
                onClick={() => setBillingType('procedure_service')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  isServiceFlow
                    ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200 ring-1 ring-teal-600'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-xs">
                  <ClipboardPlus className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>Procedures</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">ECG, Dressing, Fees</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsWalkIn(false);
                  setBillingType('vaccination_service');
                }}
                className={`p-3 rounded-xl border text-left transition-all ${
                  isVaccinationFlow
                    ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200 ring-1 ring-teal-600'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-xs">
                  <Syringe className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>Vaccination</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">Vaccine + Admin</p>
              </button>
            </div>
          </div>

          {/* 2. Billing Branch, Patient Selector & Linked Encounter */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Billing Branch *
                </label>
                <select
                  aria-label="Billing branch"
                  value={billingBranchId}
                  onChange={(e) => {
                    setBillingBranchId(e.target.value);
                    setItems([]);
                  }}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {(branchChoices.length > 0 ? branchChoices : branches).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end pb-1.5">
                <label className="flex items-center gap-1.5 cursor-pointer text-xs text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={isWalkIn}
                    onChange={(e) => {
                      setIsWalkIn(e.target.checked);
                      setLinkedConsultationId('');
                      setLinkedDispensingId('');
                    }}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span>{t.billing.walkInCustomer}</span>
                </label>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t.billing.patientDetails}
              </span>
              {isWalkIn ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    placeholder="Customer / Patient Name"
                    className="px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={walkInPhone}
                    onChange={(e) => setWalkInPhone(e.target.value)}
                    placeholder="Phone (+91)"
                    className="px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>
              ) : (
                <select
                  aria-label="Select patient"
                  value={selectedPatientId}
                  onChange={(e) => {
                    setSelectedPatientId(e.target.value);
                    setLinkedConsultationId('');
                    setLinkedDispensingId('');
                  }}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId}) · {p.phone} · Blood {p.bloodGroup}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!isWalkIn && (patientConsultations.length > 0 || patientDispensings.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {patientConsultations.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Link Consultation (Optional)
                    </label>
                    <select
                      value={linkedConsultationId}
                      onChange={(e) => setLinkedConsultationId(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="">None (Standalone invoice)</option>
                      {patientConsultations.slice(0, 10).map((c) => {
                        const cBranchCode =
                          branches.find((b) => b.id === resolveRecordBranchId(c.branchId))?.code || 'MAIN';
                        return (
                          <option key={c.id} value={c.id}>
                            {c.date} · Dr. {c.doctorName} [{cBranchCode}]
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                {patientDispensings.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Link Dispensing Record (Optional)
                    </label>
                    <select
                      value={linkedDispensingId}
                      onChange={(e) => setLinkedDispensingId(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="">None</option>
                      {patientDispensings.slice(0, 10).map((d) => {
                        const dBranchCode =
                          branches.find((b) => b.id === resolveRecordBranchId(d.branchId))?.code || 'MAIN';
                        return (
                          <option key={d.id} value={d.id}>
                            {d.dispensingNumber || d.dispenseNumber || d.id} · {d.date || 'Today'} [{dBranchCode}]
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
              </div>
            )}

            {hasBranchMismatch && (
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 space-y-1.5">
                <div className="font-semibold">
                  Cross-Branch Encounter Warning: Linked consultation or dispensing belongs to a different branch than the billing branch.
                </div>
                {isAdmin ? (
                  <label className="flex items-center gap-2 cursor-pointer text-[11px] font-medium">
                    <input
                      type="checkbox"
                      checked={allowCrossBranch}
                      onChange={(e) => setAllowCrossBranch(e.target.checked)}
                      className="rounded border-amber-400 text-teal-600"
                    />
                    <span>Admin Override: Allow Cross-Branch Billing Consolidation</span>
                  </label>
                ) : (
                  <p className="text-[11px]">
                    Select the matching branch or ask a Clinic Admin to authorize a cross-branch billing override.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 3A. Doctor Consultation Fields */}
          {showDoctorFields && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t.billing.attendingDoctor}
                </label>
                <select
                  value={doctorName}
                  onChange={(e) => {
                    const selected = doctors.find((d) => d.name === e.target.value);
                    setDoctorName(e.target.value);
                    setConsultationFee(
                      selected?.consultationFee ?? clinicSettings.defaultConsultationFee
                    );
                  }}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {(activeDoctors.length > 0 ? activeDoctors : doctors).map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name} ({d.specialization})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t.billing.consultationFee} (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={consultationFee}
                  onChange={(e) => setConsultationFee(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                />
              </div>
            </div>
          )}

          {/* 3C. Linked Diagnostic Order Billing Selector */}
          {isDiagnosticOrderFlow && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Unbilled Diagnostic Test Order *
                </label>
                <select
                  value={selectedDiagOrderId}
                  onChange={(e) => {
                    const ordId = e.target.value;
                    setSelectedDiagOrderId(ordId);
                    const ord = diagnosticOrders.find((o) => o.id === ordId);
                    if (ord) {
                      setIsWalkIn(false);
                      setSelectedPatientId(ord.patientId);
                      setLinkedConsultationId(ord.consultationId);
                      setBillingBranchId(resolveRecordBranchId(ord.performingBranchId));
                    }
                  }}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">Select diagnostic order...</option>
                  {unbilledDiagnosticOrders.map((o) => {
                    const tot = computeDiagnosticOrderTotalsPaise(o);
                    return (
                      <option key={o.id} value={o.id}>
                        {o.orderNumber} · {o.patientName} · {o.tests.length} tests · ₹
                        {tot.grandTotal.toFixed(2)}
                      </option>
                    );
                  })}
                </select>
              </div>

              {selectedDiagOrder && diagTotals && (
                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {selectedDiagOrder.orderNumber} · {selectedDiagOrder.priority}
                    </span>
                    <span>
                      Subtotal ₹{diagTotals.subtotal.toFixed(2)} · GST ₹
                      {diagTotals.taxAmount.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Ordered by {selectedDiagOrder.doctorName} · Tests:{' '}
                    {selectedDiagOrder.tests
                      .map((t) => `${t.testCode} (${t.testName} - ₹${t.unitPrice})`)
                      .join(', ')}
                  </div>
                </div>
              )}

              {hasDiagBranchMismatch && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 space-y-1">
                  <div>
                    Selected billing branch differs from the diagnostic order performing branch.
                  </div>
                  {isAdmin && (
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={allowCrossBranch}
                        onChange={(e) => setAllowCrossBranch(e.target.checked)}
                      />
                      <span>Admin Override: Allow Cross-Branch Diagnostic Billing</span>
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 3D. Linked Radiology & Imaging Order Selector */}
          {isImagingOrderFlow && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Unbilled Radiology / Imaging Order *
                </label>
                <select
                  value={selectedImagingOrderId}
                  onChange={(e) => {
                    const ordId = e.target.value;
                    setSelectedImagingOrderId(ordId);
                    const ord = imagingOrders.find((o) => o.id === ordId);
                    if (ord) {
                      setIsWalkIn(false);
                      setSelectedPatientId(ord.patientId);
                      setLinkedConsultationId(ord.consultationId);
                      setBillingBranchId(resolveRecordBranchId(ord.performingBranchId));
                      if (ord.doctorName) {
                        setDoctorName(ord.doctorName);
                        const matchingDoc = doctors.find((d) => d.name === ord.doctorName);
                        if (matchingDoc) setConsultationFee(matchingDoc.consultationFee);
                      }
                    }
                  }}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">Select imaging order...</option>
                  {unbilledImagingOrders.map((o) => {
                    const tot = computeImagingOrderTotalsPaise(o);
                    return (
                      <option key={o.id} value={o.id}>
                        {o.orderNumber} · {o.patientName} · {o.studies.length} studies · ₹
                        {tot.grandTotal.toFixed(2)}
                      </option>
                    );
                  })}
                </select>
              </div>

              {selectedImagingOrder && imgTotals && (
                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {selectedImagingOrder.orderNumber} · {selectedImagingOrder.priority}
                    </span>
                    <span>
                      Imaging ₹{imgTotals.subtotal.toFixed(2)} · GST ₹
                      {imgTotals.taxAmount.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Ordered by {selectedImagingOrder.doctorName} · Studies:{' '}
                    {selectedImagingOrder.studies
                      .map((s) => `${s.testCode} (${s.testName} - ₹${s.unitPrice})`)
                      .join(', ')}
                  </div>
                </div>
              )}

              {hasImgBranchMismatch && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 space-y-1">
                  <div>
                    Selected billing branch differs from the imaging order performing branch.
                  </div>
                  {isAdmin && (
                    <label className="flex items-center gap-2 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={allowCrossBranch}
                        onChange={(e) => setAllowCrossBranch(e.target.checked)}
                      />
                      <span>Admin Override: Allow Cross-Branch Imaging Billing</span>
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 3E. Linked Vaccination Record Selector */}
          {isVaccinationFlow && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Unbilled Vaccination Record *
                </label>
                <select
                  value={selectedVaccinationId}
                  onChange={(e) => {
                    const vId = e.target.value;
                    setSelectedVaccinationId(vId);
                    const rec = vaccinationRecords.find((v) => v.id === vId);
                    if (rec) {
                      setIsWalkIn(false);
                      setSelectedPatientId(rec.patientId);
                      setBillingBranchId(resolveRecordBranchId(rec.branchId));
                    }
                  }}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">Select vaccination dose...</option>
                  {unbilledVaccinations.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vaccinationNumber} · {v.patientName} · {v.vaccineName} (Dose {v.doseNumber}/{v.totalDosesInSeries}) · ₹{(v.billingAmountPaise / 100).toFixed(2)}
                    </option>
                  ))}
                </select>
              </div>
              {selectedVaccination && vacBillingPayload && (
                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px] space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {vacBillingPayload.lineSummary}
                  </div>
                  <div className="text-slate-500">
                    Vaccine Fee: ₹{vacBillingPayload.vaccineChargeInr.toFixed(2)} · Administration Fee: ₹{vacBillingPayload.administrationChargeInr.toFixed(2)}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3B. Procedure / Diagnostic / Other Service Fields */}
          {isServiceFlow && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Income Category
                </label>
                <select
                  value={serviceCategory}
                  onChange={(e) => setServiceCategory(e.target.value as ServiceIncomeCategory)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="Procedures">Procedures (ECG, Dressing)</option>
                  <option value="Diagnostic/Service Charges">Diagnostic / Lab Handling</option>
                  <option value="Other Clinic Income">Other Clinic Income</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Service Description *
                </label>
                <input
                  type="text"
                  required
                  value={serviceDescription}
                  onChange={(e) => setServiceDescription(e.target.value)}
                  placeholder="e.g. 12-Lead ECG & Nebulization"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Service Charge (₹) *
                </label>
                <input
                  type="number"
                  min="1"
                  step="10"
                  required
                  value={serviceFee}
                  onChange={(e) => setServiceFee(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                />
              </div>
            </div>
          )}

          {/* 4. Medicines Item Selector */}
          {showMedicineFields && (
            <div className="space-y-3">
              {!isWalkIn && currentPatient && (billingPatientAllergies.length > 0 || billingPatientAdrs.length > 0 || billingItemAllergyCheck?.hasWarnings) && (
                <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-rose-800 dark:text-rose-200 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>
                        Pharmacy Dispensing Safety Alert — {currentPatient.name}
                      </span>
                    </span>
                    <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300">
                      Doctor-verified allergies are read-only for Pharmacy
                    </span>
                  </div>

                  {billingPatientAllergies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {billingPatientAllergies.map((a) => (
                        <span
                          key={a.id}
                          className={`px-2 py-0.5 rounded border text-[11px] ${
                            a.status === 'Doctor Verified'
                              ? 'bg-rose-100 border-rose-300 text-rose-900 font-semibold'
                              : 'bg-amber-50 border-amber-300 text-amber-900'
                          }`}
                        >
                          {a.substance} ({a.severity}) · {a.status}
                        </span>
                      ))}
                    </div>
                  )}

                  {billingItemAllergyCheck?.hasWarnings && (
                    <div className="space-y-1">
                      {billingItemAllergyCheck.warnings.map((w, wi) => (
                        <div
                          key={wi}
                          className="p-2 rounded bg-white/90 dark:bg-slate-900 border border-rose-300 text-[11px] text-rose-900 dark:text-rose-200"
                        >
                          <strong>[{w.warningLevel === 'CRITICAL_DOCTOR_VERIFIED' ? 'CRITICAL' : w.severity}]</strong> {w.medicineName} ↔ {w.matchedSubstance} ({w.verificationStatus}) — {w.reportedReaction}{w.matchedIngredient ? ` [${w.matchedIngredient}]` : ''}
                        </div>
                      ))}
                      <div className="text-[10px] text-slate-500 italic">
                        {INGREDIENT_MAPPING_LIMITATION_NOTICE}
                      </div>
                    </div>
                  )}

                  {selectedCons?.allergyWarningAcknowledgement && (
                    <div className="p-2 rounded bg-white dark:bg-slate-900 border border-teal-200 text-[11px] flex items-start gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>Doctor Warning Acknowledgement ({selectedCons.allergyWarningAcknowledgement.acknowledgedByDoctorName}):</strong>{' '}
                        {selectedCons.allergyWarningAcknowledgement.clinicalJustification}
                      </div>
                    </div>
                  )}

                  {billingPatientAdrs.length > 0 && (
                    <div className="text-[11px] text-purple-900 dark:text-purple-200">
                      <strong>Recorded ADRs:</strong>{' '}
                      {billingPatientAdrs.map((r) => `${r.suspectedMedicine} (${r.severity})`).join(', ')}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.billing.dispensedItems}
                </span>

                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      handleAddItem(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  className="text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-teal-700 dark:text-teal-300 font-medium cursor-pointer"
                  defaultValue=""
                >
                  <option value="" disabled>
                    + Add Medicine From Stock...
                  </option>
                  {medicines.map((m) => {
                    const branchQty = getBranchUsableStock(m.id, billingBranchId);
                    const suffix = branchQty <= 0 ? ' [NO BRANCH STOCK]' : '';
                    return (
                      <option key={m.id} value={m.id} disabled={branchQty <= 0}>
                        {m.name} ({branchQty} at branch) — ₹{m.sellingPrice}
                        {suffix}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto text-xs">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 px-3">Medicine</th>
                      <th className="py-2 px-3">Batch</th>
                      <th className="py-2 px-3 text-center">Qty</th>
                      <th className="py-2 px-3 text-right">Price (₹)</th>
                      <th className="py-2 px-3 text-right">Total (₹)</th>
                      <th className="py-2 px-2 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((item, index) => {
                      const branchQty = getBranchUsableStock(item.medicineId, billingBranchId);
                      return (
                      <tr key={index}>
                        <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">
                          {item.medicineName}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-500">{item.batch}</td>
                        <td className="py-2 px-3 text-center">
                          <input
                            type="number"
                            min="1"
                            max={Math.max(1, branchQty)}
                            value={item.quantity}
                            onChange={(e) => handleUpdateItemQty(index, Number(e.target.value))}
                            className="w-14 text-center py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono"
                          />
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {item.unitPrice.toFixed(2)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                          {item.total.toFixed(2)}
                        </td>
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(index)}
                            className="p-1 text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                    {items.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400">
                          No medicines selected yet. Choose a medicine from the dropdown above.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. Discounts, Payment Mode & Partial Collection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t.billing.paymentMode}
                </label>
                <select
                  value={paymentMode}
                  onChange={(e) => {
                    const nextMode = e.target.value as PaymentMode;
                    setPaymentMode(nextMode);
                    if (nextMode === 'Pending') setIsPartialPayment(false);
                  }}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="UPI">UPI / QR Code</option>
                  <option value="Cash">Cash Currency</option>
                  <option value="Card">Card / POS Terminal</option>
                  <option value="Bank Transfer">Bank Transfer / NEFT</option>
                  <option value="Pending">Credit / Pending Clearance (₹0 Paid Now)</option>
                </select>
              </div>

              {paymentMode !== 'Pending' && (
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPartialPayment}
                      onChange={(e) => setIsPartialPayment(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>Collect Partial Deposit Only (Track Balance Due)</span>
                  </label>
                  {isPartialPayment && (
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Amount Received Now (₹)
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        value={partialPaidInput}
                        onChange={(e) => setPartialPaidInput(Number(e.target.value))}
                        className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Discount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(Number(e.target.value))}
                    placeholder="0"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ref / Remarks"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Total Summary Breakdown Box */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs font-mono space-y-1.5">
              {showDoctorFields && (
                <div className="flex justify-between text-slate-500">
                  <span>OPD Doctor Fee:</span>
                  <span className="tabular-nums">₹{fromPaise(consultPaise).toFixed(2)}</span>
                </div>
              )}
              {isImagingOrderFlow && (
                <div className="flex justify-between text-slate-500">
                  <span>Radiology &amp; Imaging:</span>
                  <span className="tabular-nums">₹{fromPaise(imgSubtotalPaise).toFixed(2)}</span>
                </div>
              )}
              {isVaccinationFlow && vacBillingPayload && (
                <div className="flex justify-between text-slate-500">
                  <span>Vaccination &amp; Administration:</span>
                  <span className="tabular-nums">₹{fromPaise(vacSubtotalPaise).toFixed(2)}</span>
                </div>
              )}
              {isServiceFlow && (
                <div className="flex justify-between text-slate-500">
                  <span>{serviceCategory}:</span>
                  <span className="tabular-nums">₹{fromPaise(servicePaise).toFixed(2)}</span>
                </div>
              )}
              {showMedicineFields && (
                <div className="flex justify-between text-slate-500">
                  <span>Pharmacy Medicines:</span>
                  <span className="tabular-nums">₹{fromPaise(medsSubtotalPaise).toFixed(2)}</span>
                </div>
              )}
              {discountPaise > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Concession / Discount:</span>
                  <span className="tabular-nums">-₹{fromPaise(discountPaise).toFixed(2)}</span>
                </div>
              )}
              {taxPaise > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>GST Tax:</span>
                  <span className="tabular-nums">+₹{fromPaise(taxPaise).toFixed(2)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between text-base font-bold text-slate-900 dark:text-white">
                <span>Payable Total:</span>
                <span className="tabular-nums text-teal-600 dark:text-teal-400">
                  ₹{grandTotal.toFixed(2)}
                </span>
              </div>
              {paymentMode !== 'Pending' && isPartialPayment && (
                <div className="pt-1.5 border-t border-dashed border-slate-200 dark:border-slate-700 space-y-1 text-[11px]">
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                    <span>Collected Now:</span>
                    <span className="tabular-nums">₹{Number(partialPaidInput || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-amber-600 dark:text-amber-400">
                    <span>Balance Due:</span>
                    <span className="tabular-nums">
                      ₹{Math.max(0, grandTotal - Number(partialPaidInput || 0)).toFixed(2)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-60 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>{submitting ? 'Generating...' : t.billing.generateAndPrint}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
