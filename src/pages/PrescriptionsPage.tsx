import React, { useState, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { PrescriptionApprovalStatus, PrescriptionItem } from '../types/clinic';
import { Search, Printer, X, ShieldCheck, Clock, AlertTriangle } from 'lucide-react';

interface UnifiedRxView {
  id: string;
  rxNumber: string;
  patientId: string;
  patientName: string;
  doctorName: string;
  date: string;
  diagnosis: string;
  followUpDays: number;
  prescriptionStatus: PrescriptionApprovalStatus;
  approvedByName?: string;
  approvedAt?: string;
  revisionNumber?: number;
  items: PrescriptionItem[];
}

export const PrescriptionsPage: React.FC = () => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const { consultations, prescriptions, clinicSettings, doctors, formatDate } = useData();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'draft'>('all');
  const [selectedRx, setSelectedRx] = useState<UnifiedRxView | null>(null);

  const canSeeDrafts =
    currentUser?.role === 'Doctor' || currentUser?.role === 'Admin';

  const unifiedRxList = useMemo<UnifiedRxView[]>(() => {
    // Clinical roles (Doctor/Admin) see consultation Rx (Draft + Approved);
    // Pharmacy & Reception see only Approved prescription orders from /prescriptions.
    if (canSeeDrafts && consultations.length > 0) {
      return consultations.map((c) => ({
        id: c.id,
        rxNumber: `RX-${c.id.toUpperCase()}`,
        patientId: c.patientId,
        patientName: c.patientName,
        doctorName: c.doctorName,
        date: c.date,
        diagnosis: c.diagnosis,
        followUpDays: c.followUpDays,
        prescriptionStatus: c.prescriptionStatus || 'Draft',
        approvedByName: c.approvedByName,
        approvedAt: c.approvedAt,
        revisionNumber: c.revisionNumber,
        items: c.prescriptions,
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
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((c) => {
          const isApproved = c.prescriptionStatus === 'Approved';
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
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {isApproved ? 'Doctor Approved' : 'Draft — Unverified'}
                      </span>
                      {(c.revisionNumber || 1) > 1 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                          Rev #{c.revisionNumber}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {c.patientName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {c.doctorName} · {formatDate(c.date)}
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
                  <span className="text-[11px] font-medium text-slate-500">
                    Diagnosis: <strong className="text-slate-800 dark:text-slate-200">{c.diagnosis}</strong>
                  </span>
                </div>

                {/* Prescribed Items */}
                <div className="mt-3 space-y-2">
                  {c.items.map((rx, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-xs flex items-center justify-between"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {rx.medicineName} ({rx.dosage})
                        </div>
                        <div className="text-[11px] text-slate-500">{rx.instructions}</div>
                      </div>
                      <div className="text-right font-mono text-[11px] text-teal-700 dark:text-teal-400 font-medium">
                        {rx.frequency} · {rx.duration}
                      </div>
                    </div>
                  ))}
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
