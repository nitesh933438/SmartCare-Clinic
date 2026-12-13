import React, { useState, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import {
  AllergyCheckResult,
  AllergyWarningAcknowledgement,
  PrescriptionApprovalStatus,
  PrescriptionItem,
  PrescriptionRejectionRecord,
  PrescriptionReviewStatus,
} from '../types/clinic';
import { Search, Printer, X, ShieldCheck, ShieldAlert, Clock, AlertTriangle, Ban, Package } from 'lucide-react';
import { PatientSafetyAlertBanner } from '../components/safety/PatientSafetyAlertBanner';

interface UnifiedRxView {
  id: string;
  rxNumber: string;
  patientId: string;
  patientName: string;
  doctorName: string;
  branchId?: string;
  date: string;
  diagnosis: string;
  followUpDays: number;
  prescriptionStatus: PrescriptionApprovalStatus;
  rxReviewStatus?: PrescriptionReviewStatus;
  rxRejection?: PrescriptionRejectionRecord;
  approvedByName?: string;
  approvedAt?: string;
  revisionNumber?: number;
  items: PrescriptionItem[];
  allergyCheckSnapshot?: AllergyCheckResult;
  allergyWarningAcknowledgement?: AllergyWarningAcknowledgement;
}

export const PrescriptionsPage: React.FC = () => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const {
    consultations,
    prescriptions,
    clinicSettings,
    doctors,
    patientAllergies,
    adverseDrugReactions,
    checkPrescriptionAllergiesForPatient,
    getRxPharmacyAvailability,
    formatDate,
  } = useData();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'draft'>('all');
  const [selectedRx, setSelectedRx] = useState<UnifiedRxView | null>(null);

  const canSeeDrafts =
    currentUser?.role === 'Doctor' || currentUser?.role === 'Admin';
  const showPharmacyAvailability =
    canSeeDrafts || currentUser?.role === 'Pharmacist';

  const unifiedRxList = useMemo<UnifiedRxView[]>(() => {
    if (canSeeDrafts && consultations.length > 0) {
      return consultations.map((c) => ({
        id: c.id,
        rxNumber: `RX-${c.id.toUpperCase()}`,
        patientId: c.patientId,
        patientName: c.patientName,
        doctorName: c.doctorName,
        branchId: c.branchId,
        date: c.date,
        diagnosis: c.diagnosis,
        followUpDays: c.followUpDays,
        prescriptionStatus: c.prescriptionStatus || 'Draft',
        rxReviewStatus: c.rxReviewStatus,
        rxRejection: c.rxRejection,
        approvedByName: c.approvedByName,
        approvedAt: c.approvedAt,
        revisionNumber: c.revisionNumber,
        items: c.prescriptions,
        allergyCheckSnapshot: c.allergyCheckSnapshot,
        allergyWarningAcknowledgement: c.allergyWarningAcknowledgement,
      }));
    }

    return prescriptions
      .filter((rx) => rx.prescriptionStatus === 'Approved')
      .map((rx) => ({
        id: rx.id,
        rxNumber: rx.rxNumber || `RX-${rx.id.toUpperCase()}`,
        patientId: rx.patientId,
        patientName: rx.patientName,
        doctorName: rx.doctorName,
        date: rx.date,
        diagnosis: rx.diagnosis,
        followUpDays: rx.followUpDays ?? 7,
        prescriptionStatus: rx.prescriptionStatus || 'Approved',
        approvedByName: rx.approvedByName,
        approvedAt: rx.approvedAt,
        revisionNumber: rx.revisionNumber,
        items: rx.items,
        allergyCheckSnapshot: rx.allergyCheckSnapshot,
        allergyWarningAcknowledgement: rx.allergyWarningAcknowledgement,
      }));
  }, [canSeeDrafts, consultations, prescriptions]);

  const filtered = unifiedRxList.filter((rx) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      rx.patientName.toLowerCase().includes(q) ||
      rx.doctorName.toLowerCase().includes(q) ||
      rx.diagnosis.toLowerCase().includes(q) ||
      rx.items.some((i) => i.medicineName.toLowerCase().includes(q));
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'approved' && rx.prescriptionStatus === 'Approved') ||
      (statusFilter === 'draft' && rx.prescriptionStatus !== 'Approved');
    return matchesQuery && matchesStatus;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.nav.prescriptions}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {canSeeDrafts
              ? 'Electronic Prescriptions & Doctor Rx Orders Directory (Draft vs Doctor-Approved Separation)'
              : 'Doctor-Approved Electronic Prescriptions Ready for Dispensing & Patient Handout'}
          </p>
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search prescriptions by patient name, medication or doctor..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
          />
        </div>

        {canSeeDrafts && (
          <div className="flex items-center gap-1.5 text-xs">
            {(['all', 'approved', 'draft'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer capitalize ${
                  statusFilter === st
                    ? 'bg-slate-900 dark:bg-teal-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {st === 'all' ? 'All Orders' : st === 'approved' ? 'Doctor Approved' : 'Drafts Only'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Prescriptions Grid Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          <p className="text-xs text-slate-400">
            {searchQuery.trim() || statusFilter !== 'all'
              ? 'No prescriptions match the current search or status filter.'
              : 'No prescriptions recorded yet.'}
          </p>
          {(searchQuery.trim() || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((c) => {
          const isApproved = c.prescriptionStatus === 'Approved';
          const isRejected = !isApproved && c.rxReviewStatus === 'Rejected' && Boolean(c.rxRejection?.rejected);
          const stockHints = showPharmacyAvailability
            ? getRxPharmacyAvailability({ items: c.items, branchId: c.branchId })
            : [];
          const liveCheck = checkPrescriptionAllergiesForPatient(
            c.patientId,
            c.items.map((i) => i.medicineName)
          );
          const warnings = liveCheck.hasWarnings
            ? liveCheck.warnings
            : c.allergyCheckSnapshot?.warnings || [];
          const activeAllergyCount = patientAllergies.filter(
            (a) =>
              a.patientId === c.patientId &&
              a.status !== 'Ruled Out' &&
              a.status !== 'Resolved or Inactive'
          ).length;
          const activeAdrCount = adverseDrugReactions.filter(
            (r) => r.patientId === c.patientId && r.resolutionStatus !== 'Not Confirmed'
          ).length;

          return (
            <div
              key={c.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3 gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-mono font-bold text-teal-600 dark:text-teal-400 uppercase tracking-wider">
                        {c.rxNumber}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                          isApproved
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : isRejected
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {isApproved
                          ? 'Doctor Approved'
                          : isRejected
                            ? 'Rejected — Revision Required'
                            : 'Draft — Unverified'}
                      </span>
                      {(c.revisionNumber || 1) > 1 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                          Rev #{c.revisionNumber}
                        </span>
                      )}
                      {warnings.length > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-semibold flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3" />
                          {warnings.length} Allergy Alert
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {c.patientName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {c.doctorName} · {formatDate(c.date)}
                      {(activeAllergyCount > 0 || activeAdrCount > 0) &&
                        ` · ${activeAllergyCount} allergy / ${activeAdrCount} ADR on file`}
                    </p>
                  </div>

                  <button
                    onClick={() => setSelectedRx(c)}
                    className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{isApproved ? 'Print Rx' : 'Preview Draft'}</span>
                  </button>
                </div>

                <div className="mt-3">
                  <PatientSafetyAlertBanner
                    patientId={c.patientId}
                    encounterReference={c.rxNumber}
                    contextLabel="Prescription Order"
                    compact
                  />
                </div>

                {isRejected && c.rxRejection && (
                  <div className="mt-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-900 dark:text-rose-200 space-y-0.5">
                    <div className="font-bold flex items-center gap-1.5">
                      <Ban className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Draft Prescription Rejected by {c.rxRejection.rejectedByName}</span>
                    </div>
                    <div>
                      <strong>Reason:</strong> {c.rxRejection.reason}
                    </div>
                  </div>
                )}

                {warnings.length > 0 && (
                  <div className="mt-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-900 dark:text-rose-200 space-y-1">
                    <div className="font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Prescription Allergy Check Alert</span>
                    </div>
                    {warnings.map((w, idx) => (
                      <div key={idx}>
                        <strong>[{w.warningLevel === 'CRITICAL_DOCTOR_VERIFIED' ? 'CRITICAL' : w.severity}]</strong> {w.medicineName} ↔ {w.matchedSubstance} ({w.verificationStatus}) — {w.reportedReaction}
                      </div>
                    ))}
                    {c.allergyWarningAcknowledgement && (
                      <div className="pt-1 border-t border-rose-200/70 dark:border-rose-800/70 text-[10px] text-slate-700 dark:text-slate-300">
                        <strong>Doctor Ack ({c.allergyWarningAcknowledgement.acknowledgedByDoctorName}):</strong>{' '}
                        {c.allergyWarningAcknowledgement.clinicalJustification}
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-3">
                  <span className="text-[11px] font-medium text-slate-500">
                    Diagnosis: <strong className="text-slate-800 dark:text-slate-200">{c.diagnosis}</strong>
                  </span>
                </div>

                {/* Prescribed Items */}
                <div className="mt-3 space-y-2">
                  {c.items.map((rx, idx) => {
                    const hint = stockHints[idx];
                    return (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-xs flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                            <span>
                              {rx.medicineName} ({rx.dosage})
                            </span>
                            {hint && (
                              <span
                                title="Read-only pharmacy stock reference"
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                  hint.status === 'In Stock'
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : hint.status === 'Low Stock'
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                      : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                                }`}
                              >
                                <Package className="w-2.5 h-2.5" />
                                {hint.status}
                                {hint.availableStock > 0 ? ` (${hint.availableStock})` : ''}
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

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Follow-up in {c.followUpDays} days</span>
                {isApproved ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      Validated by {c.approvedByName || c.doctorName}
                    </span>
                  </span>
                ) : isRejected ? (
                  <span className="text-rose-600 dark:text-rose-400 font-medium flex items-center gap-1">
                    <Ban className="w-3.5 h-3.5" />
                    <span>Rejected — Revise in Consultations</span>
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Draft — Pending Physician Approval</span>
                  </span>
                )}
              </div>
            </div>
          );
          })}
        </div>
      )}

      {/* Printable Prescription Modal */}
      {selectedRx && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl p-6 relative">
            <div className="flex items-center justify-between pb-3 border-b mb-4 print:hidden">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">Doctor Prescription Slip</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                    selectedRx.prescriptionStatus === 'Approved'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {selectedRx.prescriptionStatus === 'Approved' ? 'Approved' : 'Unverified Draft'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  disabled={selectedRx.prescriptionStatus !== 'Approved'}
                  onClick={() => window.print()}
                  title={
                    selectedRx.prescriptionStatus !== 'Approved'
                      ? 'Only Doctor-Approved prescriptions can be printed for dispensing'
                      : undefined
                  }
                  className="px-3 py-1 bg-slate-900 text-white rounded text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  onClick={() => setSelectedRx(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {selectedRx.prescriptionStatus !== 'Approved' && (
              <div className="mb-3 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Draft prescription cannot be printed or dispensed until signed &amp; approved by an authorized Doctor in Consultations.
                </span>
              </div>
            )}

            <div className="p-4 space-y-4 text-xs text-slate-900 dark:text-white">
              {(() => {
                const matchedDoctor = doctors.find(
                  (d) => d.name.toLowerCase() === selectedRx.doctorName.toLowerCase()
                );
                return (
                  <div className="flex items-start justify-between border-b pb-4">
                    <div>
                      <h3 className="font-bold text-base">{clinicSettings.clinicName}</h3>
                      <p className="text-[11px] text-slate-500">{clinicSettings.prescriptionHeader}</p>
                      <p className="text-slate-700 dark:text-slate-300 text-[11px] font-medium mt-1">
                        {selectedRx.doctorName}
                      </p>
                      <p className="text-slate-400 text-[10px]">
                        {matchedDoctor?.qualification || 'Consulting Physician'}
                        {matchedDoctor?.registrationNumber
                          ? ` · Reg #${matchedDoctor.registrationNumber}`
                          : ''}
                      </p>
                    </div>
                    <div className="text-right font-mono text-[11px] text-slate-400">
                      <div>Date: {formatDate(selectedRx.date)}</div>
                      <div>{clinicSettings.phone}</div>
                    </div>
                  </div>
                );
              })()}

              <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-lg flex justify-between font-medium">
                <span>Patient: <strong>{selectedRx.patientName}</strong></span>
                <span>Diagnosis: <strong>{selectedRx.diagnosis}</strong></span>
              </div>

              <PatientSafetyAlertBanner
                patientId={selectedRx.patientId}
                encounterReference={selectedRx.rxNumber}
                contextLabel="Prescription Preview"
                compact
              />

              <div className="space-y-3 pt-2">
                <span className="text-xl font-bold font-serif text-teal-600">℞</span>
                <div className="space-y-2">
                  {selectedRx.items.map((p, idx) => (
                    <div key={idx} className="border-b pb-2">
                      <div className="font-bold text-sm">
                        {idx + 1}. {p.medicineName} ({p.dosage})
                      </div>
                      <div className="text-slate-600 dark:text-slate-300 font-mono mt-0.5">
                        Dosage: {p.frequency} — For {p.duration}
                      </div>
                      <div className="text-slate-400 text-[11px]">
                        Instructions: {p.instructions}
                      </div>
                    </div>
                  ))}
                </div>

                {selectedRx.allergyWarningAcknowledgement && (
                  <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 text-[11px] text-slate-800 space-y-0.5">
                    <div className="font-bold text-amber-900">
                      Doctor Allergy Warning Acknowledgement ({selectedRx.allergyWarningAcknowledgement.acknowledgedByDoctorName})
                    </div>
                    <div>
                      <strong>Justification:</strong> {selectedRx.allergyWarningAcknowledgement.clinicalJustification}
                    </div>
                    <div>
                      <strong>Benefit-Risk:</strong> {selectedRx.allergyWarningAcknowledgement.benefitRiskAssessment}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-6 flex items-end justify-between gap-4 border-t border-slate-200 dark:border-slate-700">
                <p className="text-[10px] text-slate-400 max-w-xs">
                  {clinicSettings.prescriptionFooter}
                </p>
                <div className="text-center font-mono text-[11px] border-t border-slate-300 dark:border-slate-700 w-48 pt-1 shrink-0">
                  {selectedRx.prescriptionStatus === 'Approved'
                    ? selectedRx.approvedByName || selectedRx.doctorName
                    : 'PENDING DOCTOR SIGN-OFF'}
                  <br />
                  <span className="text-[10px] text-slate-400">
                    {selectedRx.prescriptionStatus === 'Approved'
                      ? 'Authorized Physician Signature'
                      : 'Unverified Draft'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
