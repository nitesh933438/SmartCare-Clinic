import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useData } from '../../context/DataContext';
import { Patient, Consultation } from '../../types/clinic';
import { NewVisitModal } from './NewVisitModal';
import {
  X,
  User,
  Phone,
  MapPin,
  AlertTriangle,
  Calendar,
  Clock,
  Heart,
  FileText,
  Receipt,
  Plus,
  Stethoscope,
  Activity,
  CheckCircle2,
} from 'lucide-react';

interface PatientProfileModalProps {
  patient: Patient | null;
  isOpen: boolean;
  onClose: () => void;
  onBookAppointment?: (patient: Patient) => void;
  onNewInvoice?: (patient: Patient) => void;
}

export const PatientProfileModal: React.FC<PatientProfileModalProps> = ({
  patient,
  isOpen,
  onClose,
  onBookAppointment,
  onNewInvoice,
}) => {
  const { t } = useLanguage();
  const { consultations, appointments, invoices } = useData();

  const [isNewVisitOpen, setIsNewVisitOpen] = useState(false);

  if (!isOpen || !patient) return null;

  // Filter clinical history for this patient
  const patientAppointments = appointments.filter((a) => a.patientId === patient.id);
  const patientConsultations = consultations.filter((c) => c.patientId === patient.id);
  const patientInvoices = invoices.filter((i) => i.patientId === patient.id);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-6 animate-in fade-in zoom-in-95">
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 dark:bg-teal-600 text-white flex items-center justify-center font-bold text-xl shrink-0 shadow-sm">
              {patient.name.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  {patient.name}
                </h3>
                <span className="font-mono text-xs px-2.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                  {patient.patientId}
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-mono font-medium">
                  Blood: {patient.bloodGroup}
                </span>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-500 mt-1 flex-wrap">
                <span>{patient.age} Years · {patient.gender}</span>
                <span>·</span>
                <span className="font-mono">{patient.phone}</span>
                <span>·</span>
                <span>Reg: {patient.registrationDate}</span>
                <span>·</span>
                <span>Last Visit: {patient.lastVisit}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsNewVisitOpen(true)}
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Record Repeat Visit</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-6">
          {/* Drug Allergy Warning Banner if any */}
          {patient.allergies && patient.allergies.length > 0 ? (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl flex items-center gap-2.5 text-xs text-rose-800 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <div>
                <span className="font-bold">Drug Allergy Warning:</span>{' '}
                {patient.allergies.join(', ')}
              </div>
            </div>
          ) : (
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
              <span>{t.patients.noAllergies}</span>
            </div>
          )}

          {/* Quick Demographics & Emergency Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Address & Contact */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-xs space-y-2">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Residential Address
              </div>
              <div className="flex items-start gap-2 text-slate-700 dark:text-slate-300">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>{patient.address}</span>
              </div>
              {patient.chronicConditions && patient.chronicConditions.length > 0 && (
                <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                  Chronic: {patient.chronicConditions.join(', ')}
                </div>
              )}
            </div>

            {/* Emergency Contact */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-xs space-y-2">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Emergency Next of Kin
              </div>
              <div className="font-semibold text-slate-900 dark:text-white">
                {patient.emergencyContact.name}{' '}
                <span className="font-normal text-slate-500">
                  ({patient.emergencyContact.relationship})
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-mono">
                <Phone className="w-3.5 h-3.5 text-teal-600" />
                <span>{patient.emergencyContact.phone}</span>
              </div>
            </div>
          </div>

          {/* Permanent Visit Timeline & Medical History */}
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 text-teal-600" />
                Permanent Visit History & Timeline ({patientConsultations.length})
              </h4>
              <button
                onClick={() => setIsNewVisitOpen(true)}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Visit Record
              </button>
            </div>

            {patientConsultations.length > 0 ? (
              <div className="space-y-3">
                {patientConsultations.map((visit, idx) => (
                  <div
                    key={visit.id || idx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-3"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-teal-50 dark:bg-teal-950 text-teal-600 dark:text-teal-400 text-xs font-bold flex items-center justify-center">
                          #{patientConsultations.length - idx}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
                          {visit.diagnosis}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500 font-mono">
                        <span>{visit.doctorName}</span>
                        <span>·</span>
                        <span>{visit.date}</span>
                      </div>
                    </div>

                    {/* Vitals badge strip */}
                    {visit.vitals && (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-[11px] font-mono text-slate-700 dark:text-slate-300">
                        <div>BP: <strong className="text-slate-900 dark:text-white">{visit.vitals.bloodPressure}</strong></div>
                        <div>Pulse: <strong className="text-slate-900 dark:text-white">{visit.vitals.pulse} bpm</strong></div>
                        <div>Temp: <strong className="text-slate-900 dark:text-white">{visit.vitals.temperature}°F</strong></div>
                        <div>Weight: <strong className="text-slate-900 dark:text-white">{visit.vitals.weight} kg</strong></div>
                        <div>SpO₂: <strong className="text-slate-900 dark:text-white">{visit.vitals.spo2}%</strong></div>
                      </div>
                    )}

                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                      <div><strong className="text-slate-700 dark:text-slate-200">Complaints:</strong> {visit.chiefComplaints}</div>
                      <div><strong className="text-slate-700 dark:text-slate-200">Notes:</strong> {visit.clinicalNotes}</div>
                    </div>

                    {visit.prescriptions && visit.prescriptions.length > 0 && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <span className="font-semibold text-slate-500 block mb-1">Prescribed Medicines:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {visit.prescriptions.map((rx, rxi) => (
                            <span
                              key={rxi}
                              className="px-2 py-1 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800 font-mono text-[11px]"
                            >
                              {rx.medicineName} ({rx.dosage}) - {rx.frequency}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                <Activity className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No previous consultation visit records found.
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Click 'Record Repeat Visit' above to log the first physical examination.
                </p>
              </div>
            )}
          </div>

          {/* Billing & Purchase History */}
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Receipt className="w-3.5 h-3.5 text-teal-600" />
              Invoices & Billing History ({patientInvoices.length})
            </h4>

            {patientInvoices.length > 0 ? (
              <div className="space-y-2">
                {patientInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-mono font-semibold text-slate-900 dark:text-white">
                        {inv.invoiceNumber}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {inv.date} · {inv.items.length} items
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold font-mono text-slate-900 dark:text-white">
                        ₹{inv.grandTotal.toFixed(2)}
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-medium">
                        {inv.paymentStatus}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">No billing transactions recorded yet.</p>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="text-xs text-slate-500 font-mono">
            Patient Internal ID: {patient.id}
          </div>
          <div className="flex items-center gap-2">
            {onBookAppointment && (
              <button
                onClick={() => {
                  onClose();
                  onBookAppointment(patient);
                }}
                className="px-3.5 py-1.5 text-xs bg-slate-900 dark:bg-slate-800 text-white rounded-lg hover:bg-slate-800 font-medium cursor-pointer"
              >
                Book Appointment
              </button>
            )}
            {onNewInvoice && (
              <button
                onClick={() => {
                  onClose();
                  onNewInvoice(patient);
                }}
                className="px-3.5 py-1.5 text-xs bg-teal-600 text-white rounded-lg hover:bg-teal-500 font-medium cursor-pointer"
              >
                Generate Bill / Invoice
              </button>
            )}
          </div>
        </div>
      </div>

      {/* New Visit Modal */}
      <NewVisitModal
        patient={patient}
        isOpen={isNewVisitOpen}
        onClose={() => setIsNewVisitOpen(false)}
        onVisitCreated={() => {
          // visit created successfully
        }}
      />
    </div>
  );
};
