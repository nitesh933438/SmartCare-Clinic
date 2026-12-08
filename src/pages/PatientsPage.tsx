import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { Patient, Gender } from '../types/clinic';
import { AddPatientModal } from '../components/patients/AddPatientModal';
import { PatientProfileModal } from '../components/patients/PatientProfileModal';
import {
  Search,
  UserPlus,
  Users,
  Filter,
  Eye,
  AlertTriangle,
  ChevronRight,
  X,
  Phone,
  Calendar,
} from 'lucide-react';

interface PatientsPageProps {
  onBookAppointment?: (patient: Patient) => void;
  onNewInvoice?: (patient: Patient) => void;
}

export const PatientsPage: React.FC<PatientsPageProps> = ({
  onBookAppointment,
  onNewInvoice,
}) => {
  const { t } = useLanguage();
  const { patients } = useData();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGender, setSelectedGender] = useState<string>('all');
  const [selectedBloodGroup, setSelectedBloodGroup] = useState<string>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedPatientForView, setSelectedPatientForView] = useState<Patient | null>(null);

  // Filter logic
  const filteredPatients = patients.filter((patient) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      patient.name.toLowerCase().includes(query) ||
      patient.patientId.toLowerCase().includes(query) ||
      patient.phone.includes(query);

    const matchesGender = selectedGender === 'all' || patient.gender === selectedGender;
    const matchesBlood = selectedBloodGroup === 'all' || patient.bloodGroup === selectedBloodGroup;

    return matchesSearch && matchesGender && matchesBlood;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header and Add Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.patients.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.patients.subtitle} · Total Registered: {patients.length}
          </p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors self-start sm:self-auto cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>{t.patients.addPatient}</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.patients.searchPlaceholder}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 overflow-x-auto">
          {/* Gender Filter */}
          <select
            aria-label="Filter by gender"
            value={selectedGender}
            onChange={(e) => setSelectedGender(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
          >
            <option value="all">All Genders</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>

          {/* Blood Group Filter */}
          <select
            aria-label="Filter by blood group"
            value={selectedBloodGroup}
            onChange={(e) => setSelectedBloodGroup(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
          >
            <option value="all">All Blood Groups</option>
            <option value="A+">A+</option>
            <option value="A-">A-</option>
            <option value="B+">B+</option>
            <option value="B-">B-</option>
            <option value="AB+">AB+</option>
            <option value="AB-">AB-</option>
            <option value="O+">O+</option>
            <option value="O-">O-</option>
          </select>

          {(searchQuery || selectedGender !== 'all' || selectedBloodGroup !== 'all') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedGender('all');
                setSelectedBloodGroup('all');
              }}
              className="text-xs text-rose-600 dark:text-rose-400 hover:underline px-1.5"
            >
              {t.common.clearFilters}
            </button>
          )}
        </div>
      </div>

      {/* Patients Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                <th className="py-3 px-4 font-semibold">{t.patients.patientId}</th>
                <th className="py-3 px-4 font-semibold">{t.patients.name}</th>
                <th className="py-3 px-4 font-semibold">{t.patients.phone}</th>
                <th className="py-3 px-4 font-semibold">Age / Sex</th>
                <th className="py-3 px-4 font-semibold">{t.patients.bloodGroup}</th>
                <th className="py-3 px-4 font-semibold">{t.patients.regDate}</th>
                <th className="py-3 px-4 font-semibold">{t.patients.lastVisit}</th>
                <th className="py-3 px-4 font-semibold text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPatients.map((patient) => {
                const hasAllergy = patient.allergies && patient.allergies.length > 0;

                return (
                  <tr
                    key={patient.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {patient.patientId}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>{patient.name}</span>
                        {hasAllergy && (
                          <span
                            title={`Allergy Alert: ${patient.allergies.join(', ')}`}
                            className="text-rose-500 dark:text-rose-400 cursor-help"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate max-w-xs">
                        {patient.address}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {patient.phone}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {patient.age}y / {patient.gender}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-mono px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {patient.bloodGroup}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {patient.registrationDate}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {patient.lastVisit}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => setSelectedPatientForView(patient)}
                        className="px-2.5 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded border border-teal-200/80 dark:border-teal-800/80 inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{t.patients.viewProfile}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Empty state */}
        {filteredPatients.length === 0 && (
          <div className="py-12 px-4 text-center">
            <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {t.common.emptyTitle}
            </h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
              {t.common.emptyDesc}
            </p>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="mt-4 px-3 py-1.5 text-xs bg-slate-900 dark:bg-teal-600 text-white rounded-lg font-medium inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{t.patients.addPatient}</span>
            </button>
          </div>
        )}
      </div>

      {/* Add Patient Modal */}
      <AddPatientModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onCreated={(newPatient) => {
          setSelectedPatientForView(newPatient);
        }}
        onSelectExisting={(existing) => {
          setSelectedPatientForView(existing);
        }}
      />

      {/* Patient Profile Modal */}
      <PatientProfileModal
        patient={selectedPatientForView}
        isOpen={!!selectedPatientForView}
        onClose={() => setSelectedPatientForView(null)}
        onBookAppointment={onBookAppointment}
        onNewInvoice={onNewInvoice}
      />
    </div>
  );
};
