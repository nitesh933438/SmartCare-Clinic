import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { Appointment, AppointmentType, AppointmentStatus, Patient } from '../types/clinic';
import { AddPatientModal } from '../components/patients/AddPatientModal';
import {
  Calendar,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  User,
  Stethoscope,
  X,
  AlertCircle,
  Play,
  UserPlus,
  Users,
  ShieldCheck,
  CalendarDays,
  ListOrdered,
  Phone,
} from 'lucide-react';

interface AppointmentsPageProps {
  onStartConsultation?: (appointment: Appointment) => void;
}

export const AppointmentsPage: React.FC<AppointmentsPageProps> = ({
  onStartConsultation,
}) => {
  const { t } = useLanguage();
  const {
    appointments,
    patients,
    doctors,
    clinicSettings,
    bookAppointment,
    updateAppointmentStatus,
    formatDate,
    formatTime,
    formatCurrency,
    getClinicToday,
  } = useData();

  const activeDoctors = doctors.filter((d) => d.active);
  const defaultDoc = activeDoctors[0] || doctors[0];

  const [activeTab, setActiveTab] = useState<'queue' | 'calendar' | 'availability'>('queue');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [isNewPatientModalOpen, setIsNewPatientModalOpen] = useState(false);

  // New appointment form state
  const [selectedPatientId, setSelectedPatientId] = useState(patients[0]?.id || '');
  const [doctorName, setDoctorName] = useState(defaultDoc?.name || 'Dr. Rajesh Sharma');
  const [department, setDepartment] = useState(
    defaultDoc?.department || 'General Internal Medicine'
  );
  const [date, setDate] = useState(getClinicToday());
  const [time, setTime] = useState('11:30 AM');
  const [type, setType] = useState<AppointmentType>('Consultation');
  const [symptoms, setSymptoms] = useState('');
  const [fee, setFee] = useState<number>(
    defaultDoc?.consultationFee ?? clinicSettings.defaultConsultationFee
  );

  // Filters
  const filteredAppointments = appointments.filter((apt) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      apt.patientName.toLowerCase().includes(q) ||
      apt.doctorName.toLowerCase().includes(q) ||
      apt.tokenNumber.toString().includes(q) ||
      apt.patientPhone.includes(q);

    const matchesDoctor = selectedDoctor === 'all' || apt.doctorName === selectedDoctor;
    const matchesStatus = selectedStatus === 'all' || apt.status === selectedStatus;

    return matchesSearch && matchesDoctor && matchesStatus;
  });

  const handleBookSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pat = patients.find((p) => p.id === selectedPatientId);
    if (!pat) return;

    bookAppointment({
      patientId: pat.id,
      patientName: pat.name,
      patientPhone: pat.phone,
      doctorName,
      department,
      date,
      time,
      type,
      symptoms: symptoms.trim() || 'General OPD follow-up',
      fee,
    });

    setIsBookModalOpen(false);
    setSymptoms('');
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header and Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.nav.appointments} & Queue Management
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Live OPD tokens, specialist schedules, and walk-in triage · Date: {formatDate(getClinicToday())} ({clinicSettings.timezone})
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsNewPatientModalOpen(true)}
            className="px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Register Patient</span>
          </button>
          <button
            onClick={() => setIsBookModalOpen(true)}
            className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.dashboard.bookAppointment}</span>
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-xl max-w-md">
        <button
          onClick={() => setActiveTab('queue')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'queue'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <ListOrdered className="w-3.5 h-3.5" />
          <span>Live Queue Dashboard</span>
        </button>
        <button
          onClick={() => setActiveTab('calendar')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'calendar'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>Calendar & Schedule</span>
        </button>
        <button
          onClick={() => setActiveTab('availability')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === 'availability'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <Stethoscope className="w-3.5 h-3.5" />
          <span>Doctor Rosters</span>
        </button>
      </div>

      {/* Tab Content: Queue / Calendar / Availability */}
      {activeTab === 'availability' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Specialist Doctor Availability &amp; Shift Rosters ({clinicSettings.timezone})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {doctors.map((docItem) => (
              <div
                key={docItem.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white text-sm">
                    {docItem.name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      docItem.active
                        ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {docItem.active ? 'Active / On Roster' : 'Inactive'}
                  </span>
                </div>
                <p className="text-slate-500">
                  {docItem.department}
                  {docItem.roomNumber ? ` · ${docItem.roomNumber}` : ''}
                  {docItem.qualification ? ` · ${docItem.qualification}` : ''}
                </p>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 space-y-1">
                  <div>
                    Working Days: {docItem.workingDays.join(', ')} ({docItem.workingHours})
                  </div>
                  <div>
                    Slot Duration: {docItem.slotDurationMinutes} mins · Max Daily Capacity: {docItem.maxDailyCapacity} patients · Fee: {formatCurrency(docItem.consultationFee)}
                  </div>
                  {docItem.breakTime && <div>Break: {docItem.breakTime}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === 'calendar' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Clinic Appointment Calendar (March 2026)
            </h3>
            <span className="text-xs font-mono text-teal-600 dark:text-teal-400">Daily View Active</span>
          </div>
          <div className="grid grid-cols-7 gap-2 text-center text-xs">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="font-bold text-slate-400 py-2">{d}</div>
            ))}
            {Array.from({ length: 31 }).map((_, i) => {
              const dayNum = i + 1;
              const isToday = dayNum === 7;
              return (
                <div
                  key={i}
                  className={`p-3 rounded-lg border text-left min-h-20 flex flex-col justify-between ${
                    isToday
                      ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="font-mono text-xs">{dayNum}</span>
                  {dayNum === 7 && <span className="text-[10px] font-bold text-teal-600 dark:text-teal-400">14 Booked</span>}
                  {dayNum === 8 && <span className="text-[10px] text-slate-400">8 Booked</span>}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          {/* Filter and Search Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by patient name, doctor, phone, or token #..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto">
              <select
                aria-label="Filter by doctor"
                value={selectedDoctor}
                onChange={(e) => setSelectedDoctor(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Doctors</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by appointment status"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="Scheduled">Scheduled</option>
                <option value="In Consultation">In Consultation</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>

          {/* Appointments Queue Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                    <th className="py-3 px-4 font-semibold">Token #</th>
                    <th className="py-3 px-4 font-semibold">Patient Name</th>
                    <th className="py-3 px-4 font-semibold">Doctor & Speciality</th>
                    <th className="py-3 px-4 font-semibold">Slot Time</th>
                    <th className="py-3 px-4 font-semibold">Type</th>
                    <th className="py-3 px-4 font-semibold">Symptoms / Complaints</th>
                    <th className="py-3 px-4 font-semibold">{t.common.status}</th>
                    <th className="py-3 px-4 font-semibold text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAppointments.map((apt) => (
                    <tr
                      key={apt.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-mono font-bold text-xs px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white">
                          #{apt.tokenNumber}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {apt.patientName}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {apt.patientPhone}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-slate-800 dark:text-slate-200 font-medium">
                          {apt.doctorName}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {apt.department}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatTime(apt.time)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {apt.type}
                      </td>
                      <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                        {apt.symptoms}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                            apt.status === 'Completed'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200'
                              : apt.status === 'In Consultation'
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 animate-pulse'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200'
                          }`}
                        >
                          {apt.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {apt.status === 'Scheduled' && (
                            <button
                              onClick={() => updateAppointmentStatus(apt.id, 'In Consultation')}
                              className="px-2 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 rounded border border-blue-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              <span>Call In</span>
                            </button>
                          )}
                          {apt.status === 'In Consultation' && (
                            <button
                              onClick={() => {
                                updateAppointmentStatus(apt.id, 'Completed');
                                if (onStartConsultation) onStartConsultation(apt);
                              }}
                              className="px-2 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 rounded border border-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Complete & Prescribe</span>
                            </button>
                          )}
                          {apt.status === 'Completed' && (
                            <span className="text-[11px] text-slate-400 font-mono">
                              Finished ({formatCurrency(apt.fee)})
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filteredAppointments.length === 0 && (
              <div className="py-12 px-4 text-center">
                <Calendar className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  No appointments match criteria
                </h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                  Book a new appointment slot for today or subsequent clinical days.
                </p>
              </div>
            )}
          </div>
        </>
      )}

      {/* Book Appointment Modal */}
      {isBookModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Book Patient Appointment & Generate Token
                </h3>
                <p className="text-xs text-slate-500">Phase 4 Atomic Token Queue Allocation</p>
              </div>
              <button
                onClick={() => setIsBookModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBookSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Registered Patient *
                </label>
                <select
                  aria-label="Select registered patient"
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId}) · {p.phone}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Attending Doctor
                  </label>
                  <select
                    value={doctorName}
                    onChange={(e) => {
                      const chosen = doctors.find((d) => d.name === e.target.value);
                      setDoctorName(e.target.value);
                      if (chosen) {
                        setDepartment(chosen.department);
                        setFee(chosen.consultationFee);
                      } else {
                        setFee(clinicSettings.defaultConsultationFee);
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    {(activeDoctors.length > 0 ? activeDoctors : doctors).map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name} ({d.specialization})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Slot Time
                  </label>
                  <input
                    type="text"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    placeholder="11:30 AM"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Primary Symptoms / Reason for Visit
                </label>
                <input
                  type="text"
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  placeholder="e.g. Fever, chronic joint pain, routine diabetes check"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsBookModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 rounded-lg shadow-xs cursor-pointer"
                >
                  Confirm Slot & Generate Token
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Register New Patient Modal */}
      <AddPatientModal
        isOpen={isNewPatientModalOpen}
        onClose={() => setIsNewPatientModalOpen(false)}
        onCreated={(newPat) => {
          setSelectedPatientId(newPat.id);
          setIsBookModalOpen(true);
        }}
      />
    </div>
  );
};
