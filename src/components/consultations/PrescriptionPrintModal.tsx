import React, { useEffect } from 'react';
import { Consultation, Patient } from '../../types/clinic';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { isSafeLogoUrl } from '../../lib/clinicFormatting';
import { X, Printer, ShieldCheck, Stethoscope } from 'lucide-react';

interface PrescriptionPrintModalProps {
  consultation: Consultation | null;
  patient?: Patient | null;
  isOpen: boolean;
  onClose: () => void;
  onApprove?: () => void;
}

export const PrescriptionPrintModal: React.FC<PrescriptionPrintModalProps> = ({
  consultation,
  patient: _patient,
  isOpen,
  onClose,
  onApprove,
}) => {
  const { currentUser } = useAuth();
  const { clinicSettings, doctors, formatDate } = useData();
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !consultation) return null;

  const matchedDoctor = doctors.find(
    (d) => d.name.toLowerCase() === consultation.doctorName.toLowerCase()
  );

  const isDoctor = Boolean(
    currentUser && currentUser.role === 'Doctor' && currentUser.status === 'active'
  );
  const isApproved = consultation.prescriptionStatus === 'Approved';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Digital Prescription"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden my-6 animate-in fade-in zoom-in-95 print:shadow-none print:m-0 print:max-w-none print:border-0 print:rounded-none"
      >
        {/* Top Control Bar (Hidden on print) */}
        <div className="p-4 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Digital Prescription & Treatment Plan (A4 Printable)
            </span>
            <span className={`text-[10px] px-2 py-0.5 rounded font-medium ${isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
              Status: {isApproved ? 'Approved & Final' : 'Draft / Pending Doctor Approval'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isApproved && isDoctor && onApprove && (
              <button
                type="button"
                onClick={onApprove}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Doctor Sign & Approve</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              disabled={!isApproved}
              title={!isApproved ? 'Doctor approval required before printing final Rx' : undefined}
              className="px-3 py-1.5 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Export PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close prescription modal"
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-md cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet Content */}
        <div className="p-6 sm:p-12 space-y-6 bg-white text-slate-900 font-sans print:p-6 print:space-y-4">
          {!isApproved && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium">
              UNVERIFIED DRAFT: This prescription has not been approved by an authorized Doctor and is hidden from the Patient Portal and final dispensing.
            </div>
          )}
          {/* Clinic Letterhead */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-6">
            <div className="flex items-center gap-3">
              {clinicSettings.logoUrl && isSafeLogoUrl(clinicSettings.logoUrl) ? (
                <img
                  src={clinicSettings.logoUrl}
                  alt={clinicSettings.clinicName}
                  decoding="async"
                  className="w-12 h-12 rounded-xl object-contain border border-slate-200 bg-white p-1"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-xl">
                  <Stethoscope className="w-6 h-6 text-teal-400" />
                </div>
              )}
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  {clinicSettings.clinicName}
                </h1>
                <p className="text-xs text-slate-600">
                  {clinicSettings.prescriptionHeader || clinicSettings.tagline}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {clinicSettings.address} · Tel: {clinicSettings.phone}
                </p>
              </div>
            </div>

            <div className="text-right text-xs text-slate-600 space-y-0.5">
              <div><strong className="text-slate-900">Date:</strong> {formatDate(consultation.date)}</div>
              <div className="font-mono text-teal-700 font-semibold">Rx ID: {consultation.id}</div>
              <div>GSTIN: {clinicSettings.gstin}</div>
            </div>
          </div>

          {/* Patient Demographics & Vitals Box */}
          <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 p-4 rounded-xl border border-slate-300 bg-slate-50 text-xs">
            <div className="space-y-1">
              <div><strong className="text-slate-700">Patient Name:</strong> <span className="font-bold text-slate-900 text-sm">{consultation.patientName}</span></div>
              <div><strong className="text-slate-700">Patient ID:</strong> <span className="font-mono">{consultation.patientId}</span></div>
              <div>
                <strong className="text-slate-700">Attending Physician:</strong>{' '}
                <span className="font-semibold">
                  {consultation.doctorName}
                  {matchedDoctor?.qualification ? ` (${matchedDoctor.qualification})` : ''}
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <div><strong className="text-slate-700">Vitals Recorded:</strong> BP: <span className="font-mono">{consultation.vitals.bloodPressure}</span> · Pulse: <span className="font-mono">{consultation.vitals.pulse} bpm</span></div>
              <div>Temp: <span className="font-mono">{consultation.vitals.temperature}°F</span> · Weight: <span className="font-mono">{consultation.vitals.weight} kg</span> · SpO₂: <span className="font-mono">{consultation.vitals.spo2}%</span></div>
              <div><strong className="text-slate-700">Follow-up:</strong> After {consultation.followUpDays} Days</div>
            </div>
          </div>

          {/* Chief Complaints & Diagnosis */}
          <div className="space-y-3 text-xs">
            <div className="border-l-4 border-teal-600 pl-3 py-1">
              <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px] block">Chief Complaints</span>
              <p className="text-slate-900 mt-0.5">{consultation.chiefComplaints}</p>
            </div>

            <div className="border-l-4 border-slate-900 pl-3 py-1">
              <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px] block">Provisional Diagnosis</span>
              <p className="font-bold text-slate-900 text-sm mt-0.5">{consultation.diagnosis}</p>
            </div>

            {consultation.clinicalNotes && (
              <div className="border-l-4 border-slate-400 pl-3 py-1">
                <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px] block">Clinical Advice & Notes</span>
                <p className="text-slate-800 mt-0.5">{consultation.clinicalNotes}</p>
              </div>
            )}
          </div>

          {/* Rx Symbol & Medication Table */}
          <div className="space-y-3 pt-2">
            <div className="text-2xl font-serif font-bold text-slate-900 tracking-wider">
              ℞
            </div>

            <div className="border border-slate-300 rounded-lg overflow-x-auto print:overflow-visible">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b-2 border-slate-900 text-slate-700">
                    <th className="py-2 px-3 font-bold">#</th>
                    <th className="py-2 px-3 font-bold">Medicine Name & Strength</th>
                    <th className="py-2 px-3 font-bold">Dosage & Frequency</th>
                    <th className="py-2 px-3 font-bold">Duration</th>
                    <th className="py-2 px-3 font-bold">Instructions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {consultation.prescriptions.map((rx, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-3 font-mono font-medium text-slate-600">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">{rx.medicineName} <span className="font-normal font-mono text-slate-600">({rx.dosage})</span></td>
                      <td className="py-2.5 px-3 font-mono text-slate-800">{rx.frequency}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-800">{rx.duration}</td>
                      <td className="py-2.5 px-3 text-slate-700 italic">{rx.instructions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {consultation.allergyWarningAcknowledgement && (
              <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-[11px] text-slate-800 space-y-1">
                <div className="font-bold text-amber-900">
                  Doctor Allergy Warning Review &amp; Acknowledgement ({consultation.allergyWarningAcknowledgement.acknowledgedByDoctorName})
                </div>
                <div>
                  <strong>Clinical Justification:</strong> {consultation.allergyWarningAcknowledgement.clinicalJustification}
                </div>
                <div>
                  <strong>Benefit-Risk Assessment:</strong> {consultation.allergyWarningAcknowledgement.benefitRiskAssessment}
                </div>
              </div>
            )}
          </div>

          {/* Footer Signature & Stamp Area */}
          <div className="pt-16 flex items-end justify-between border-t border-slate-300 mt-12">
            <div className="text-[11px] text-slate-500 max-w-xs space-y-1">
              <p>{clinicSettings.prescriptionFooter}</p>
              <p className="font-mono text-slate-600">{clinicSettings.clinicName} · {clinicSettings.timezone}</p>
            </div>

            <div className="text-center space-y-2">
              <div className="h-12 flex items-center justify-center font-serif italic font-bold text-teal-900 text-sm">
                {consultation.doctorName}
              </div>
              <div className="border-t border-slate-900 pt-1 text-xs font-bold text-slate-900">
                {consultation.doctorName}
              </div>
              <div className="text-[10px] text-slate-600">
                {matchedDoctor?.specialization || 'Consulting Medical Officer'}<br />
                {matchedDoctor?.registrationNumber
                  ? `Registration No: ${matchedDoctor.registrationNumber}`
                  : 'Registration No: On file'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
