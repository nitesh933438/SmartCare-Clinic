import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { Consultation } from '../types/clinic';
import {
  FileText,
  Search,
  Printer,
  X,
  Stethoscope,
  Activity,
  CheckCircle2,
  Calendar,
} from 'lucide-react';

export const PrescriptionsPage: React.FC = () => {
  const { t } = useLanguage();
  const { consultations, clinicSettings, doctors, formatDate } = useData();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRxConsultation, setSelectedRxConsultation] = useState<Consultation | null>(null);

  const filtered = consultations.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      c.patientName.toLowerCase().includes(q) ||
      c.doctorName.toLowerCase().includes(q) ||
      c.diagnosis.toLowerCase().includes(q)
    );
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
            Electronic Prescriptions & Doctor Rx Orders Directory
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search prescriptions by patient name, medication or doctor..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Prescriptions Grid Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((c) => (
          <div
            key={c.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs flex flex-col justify-between space-y-4"
          >
            <div>
              <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <span className="text-[10px] font-mono font-bold text-teal-600 dark:text-teal-400 uppercase tracking-wider">
                    Rx ORDER #{c.id.toUpperCase()}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {c.patientName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {c.doctorName} · {formatDate(c.date)}
                  </p>
                </div>

                <button
                  onClick={() => setSelectedRxConsultation(c)}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Rx</span>
                </button>
              </div>

              <div className="mt-3">
                <span className="text-[11px] font-medium text-slate-500">
                  Diagnosis: <strong className="text-slate-800 dark:text-slate-200">{c.diagnosis}</strong>
                </span>
              </div>

              {/* Prescribed Items */}
              <div className="mt-3 space-y-2">
                {c.prescriptions.map((rx, idx) => (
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

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span>Follow-up in {c.followUpDays} days</span>
              <span>Validated by Electronic Signature</span>
            </div>
          </div>
        ))}
      </div>

      {/* Printable Prescription Modal */}
      {selectedRxConsultation && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl p-6 relative">
            <div className="flex items-center justify-between pb-3 border-b mb-4 print:hidden">
              <span className="text-xs font-semibold text-slate-500">Doctor Prescription Slip</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1 bg-slate-900 text-white rounded text-xs flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  onClick={() => setSelectedRxConsultation(null)}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-4 text-xs text-slate-900 dark:text-white">
              {(() => {
                const matchedDoctor = doctors.find(
                  (d) => d.name.toLowerCase() === selectedRxConsultation.doctorName.toLowerCase()
                );
                return (
                  <div className="flex items-start justify-between border-b pb-4">
                    <div>
                      <h3 className="font-bold text-base">{clinicSettings.clinicName}</h3>
                      <p className="text-[11px] text-slate-500">{clinicSettings.prescriptionHeader}</p>
                      <p className="text-slate-700 dark:text-slate-300 text-[11px] font-medium mt-1">
                        {selectedRxConsultation.doctorName}
                      </p>
                      <p className="text-slate-400 text-[10px]">
                        {matchedDoctor?.qualification || 'Consulting Physician'}
                        {matchedDoctor?.registrationNumber
                          ? ` · Reg #${matchedDoctor.registrationNumber}`
                          : ''}
                      </p>
                    </div>
                    <div className="text-right font-mono text-[11px] text-slate-400">
                      <div>Date: {formatDate(selectedRxConsultation.date)}</div>
                      <div>{clinicSettings.phone}</div>
                    </div>
                  </div>
                );
              })()}

              {/* Patient bar */}
              <div className="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-lg flex justify-between font-medium">
                <span>Patient: <strong>{selectedRxConsultation.patientName}</strong></span>
                <span>Diagnosis: <strong>{selectedRxConsultation.diagnosis}</strong></span>
              </div>

              {/* Rx Symbol & List */}
              <div className="space-y-3 pt-2">
                <span className="text-xl font-bold font-serif text-teal-600">℞</span>
                <div className="space-y-2">
                  {selectedRxConsultation.prescriptions.map((p, idx) => (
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

              {/* Footer & Doctor sign line */}
              <div className="pt-6 flex items-end justify-between gap-4 border-t border-slate-200 dark:border-slate-700">
                <p className="text-[10px] text-slate-400 max-w-xs">
                  {clinicSettings.prescriptionFooter}
                </p>
                <div className="text-center font-mono text-[11px] border-t border-slate-300 dark:border-slate-700 w-48 pt-1 shrink-0">
                  {selectedRxConsultation.doctorName}<br />
                  <span className="text-[10px] text-slate-400">Attending Physician</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
