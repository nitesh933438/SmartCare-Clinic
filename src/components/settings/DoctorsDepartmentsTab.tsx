import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { DepartmentSetting, DoctorSetting } from '../../types/clinic';
import {
  Stethoscope,
  Building,
  Plus,
  Edit2,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  Clock,
  X,
} from 'lucide-react';

const SHORT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const DoctorsDepartmentsTab: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    departments,
    doctors,
    branches,
    clinicSettings,
    saveDepartmentsAndDoctors,
    formatCurrency,
    logAccessDenied,
  } = useData();

  const isAdmin = currentUser?.role === 'Admin';
  const [subView, setSubView] = useState<'doctors' | 'departments'>('doctors');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Doctor modal state
  const [editingDoctor, setEditingDoctor] = useState<DoctorSetting | null>(null);
  const [showDoctorForm, setShowDoctorForm] = useState(false);

  // Department modal state
  const [editingDept, setEditingDept] = useState<DepartmentSetting | null>(null);
  const [showDeptForm, setShowDeptForm] = useState(false);

  const openNewDoctor = () => {
    setError(null);
    const defaultBranchId = branches.find((b) => b.isDefault)?.id || branches[0]?.id || 'branch-main';
    setEditingDoctor({
      id: `doc-${Date.now()}`,
      name: '',
      qualification: '',
      registrationNumber: '',
      specialization: '',
      department: departments.find((d) => d.active)?.name || 'General Internal Medicine',
      departmentIds: departments.find((d) => d.active)?.id ? [departments.find((d) => d.active)!.id] : [],
      branchId: defaultBranchId,
      branchIds: [defaultBranchId],
      consultationFee: clinicSettings.defaultConsultationFee || 600,
      workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      workingHours: '09:00 AM - 02:00 PM',
      breakTime: '01:00 PM - 01:30 PM',
      slotDurationMinutes: clinicSettings.defaultSlotDurationMinutes || 15,
      maxDailyCapacity: 30,
      roomNumber: '',
      active: true,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setShowDoctorForm(true);
  };

  const openEditDoctor = (docItem: DoctorSetting) => {
    setError(null);
    setEditingDoctor({ ...docItem });
    setShowDoctorForm(true);
  };

  const openNewDept = () => {
    setError(null);
    setEditingDept({
      id: `dept-${Date.now()}`,
      name: '',
      code: '',
      headDoctor: '',
      roomRange: '',
      operatingHours: '08:00 AM - 08:00 PM',
      description: '',
      active: true,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setShowDeptForm(true);
  };

  const openEditDept = (dept: DepartmentSetting) => {
    setError(null);
    setEditingDept({ ...dept });
    setShowDeptForm(true);
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      await logAccessDenied('settings', 'manage', 'clinicSettings/clinicalConfig');
      setError('Only Clinic Admins can configure doctor profiles.');
      return;
    }
    if (!editingDoctor) return;
    if (!editingDoctor.name.trim() || !editingDoctor.specialization.trim()) {
      setError('Doctor name and specialization are required.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updatedDoc: DoctorSetting = {
        ...editingDoctor,
        name: editingDoctor.name.trim(),
        qualification: editingDoctor.qualification.trim(),
        registrationNumber: editingDoctor.registrationNumber.trim(),
        specialization: editingDoctor.specialization.trim(),
        updatedAt: new Date().toISOString().slice(0, 10),
      };

      const exists = doctors.some((d) => d.id === updatedDoc.id);
      const nextDoctors = exists
        ? doctors.map((d) => (d.id === updatedDoc.id ? updatedDoc : d))
        : [updatedDoc, ...doctors];

      await saveDepartmentsAndDoctors(departments, nextDoctors);
      setShowDoctorForm(false);
      setEditingDoctor(null);
      setSuccess(`Saved doctor profile for ${updatedDoc.name}.`);
      setTimeout(() => setSuccess(null), 3500);
    } catch (err: any) {
      setError(err?.message || 'Failed to save doctor profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDoctorActive = async (docItem: DoctorSetting) => {
    if (!isAdmin) return;
    setSaving(true);
    try {
      const nextDoctors = doctors.map((d) =>
        d.id === docItem.id
          ? { ...d, active: !d.active, updatedAt: new Date().toISOString().slice(0, 10) }
          : d
      );
      await saveDepartmentsAndDoctors(departments, nextDoctors);
      setSuccess(`${docItem.name} marked as ${!docItem.active ? 'Active' : 'Inactive'}.`);
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      setError(err?.message || 'Failed to update doctor status.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      await logAccessDenied('settings', 'manage', 'clinicSettings/clinicalConfig');
      setError('Only Clinic Admins can manage departments.');
      return;
    }
    if (!editingDept) return;
    if (!editingDept.name.trim() || !editingDept.code.trim()) {
      setError('Department name and short code are required.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updatedDept: DepartmentSetting = {
        ...editingDept,
        name: editingDept.name.trim(),
        code: editingDept.code.trim().toUpperCase(),
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      const exists = departments.some((d) => d.id === updatedDept.id);
      const nextDepts = exists
        ? departments.map((d) => (d.id === updatedDept.id ? updatedDept : d))
        : [updatedDept, ...departments];

      await saveDepartmentsAndDoctors(nextDepts, doctors);
      setShowDeptForm(false);
      setEditingDept(null);
      setSuccess(`Saved department '${updatedDept.name}'.`);
      setTimeout(() => setSuccess(null), 3500);
    } catch (err: any) {
      setError(err?.message || 'Failed to save department.');
    } finally {
      setSaving(false);
    }
  };

  const toggleWorkingDay = (day: string) => {
    if (!editingDoctor) return;
    const exists = editingDoctor.workingDays.includes(day);
    setEditingDoctor({
      ...editingDoctor,
      workingDays: exists
        ? editingDoctor.workingDays.filter((d) => d !== day)
        : [...editingDoctor.workingDays, day],
    });
  };

  if (!isAdmin) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-xl p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Admin Authorization Required
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Only authorized Clinic Admins can configure doctor profiles, consultation fees, slot durations, or clinical departments.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubView('doctors')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              subView === 'doctors'
                ? 'bg-slate-900 text-white dark:bg-teal-600'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5" />
            <span>Doctors &amp; Schedules ({doctors.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('departments')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              subView === 'departments'
                ? 'bg-slate-900 text-white dark:bg-teal-600'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Building className="w-3.5 h-3.5" />
            <span>Departments ({departments.length})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={subView === 'doctors' ? openNewDoctor : openNewDept}
          className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{subView === 'doctors' ? 'Add Doctor Profile' : 'Add Department'}</span>
        </button>
      </div>

      {/* Doctors View */}
      {subView === 'doctors' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Configured Consulting Doctors
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Qualifications and registration numbers are entered manually by Admins and never fabricated.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Doctor &amp; Credentials</th>
                  <th className="py-2.5 px-4 font-semibold">Department &amp; Specialization</th>
                  <th className="py-2.5 px-4 font-semibold">Schedule &amp; Slot</th>
                  <th className="py-2.5 px-4 font-semibold text-right">OPD Fee</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {doctors.map((docItem) => (
                  <tr key={docItem.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {docItem.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {docItem.qualification || 'Qualification not entered'}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        Reg: {docItem.registrationNumber || 'Not listed'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {docItem.department}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {docItem.specialization}
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {(docItem.branchIds && docItem.branchIds.length > 0
                          ? docItem.branchIds
                          : [docItem.branchId || 'branch-main']
                        ).map((bid) => {
                          const b = branches.find((br) => br.id === bid);
                          return (
                            <span
                              key={bid}
                              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800"
                            >
                              {b ? b.code : bid}
                            </span>
                          );
                        })}
                        {docItem.roomNumber && (
                          <span className="text-[10px] text-slate-400 self-center">{docItem.roomNumber}</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1 text-slate-700 dark:text-slate-300 font-mono text-[11px]">
                        <Clock className="w-3 h-3 text-teal-600" />
                        <span>{docItem.workingHours}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {docItem.workingDays.join(', ')} · {docItem.slotDurationMinutes} min slot
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(docItem.consultationFee)}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleToggleDoctorActive(docItem)}
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border cursor-pointer ${
                          docItem.active
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {docItem.active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEditDoctor(docItem)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Departments View */}
      {subView === 'departments' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {departments.map((dept) => (
            <div
              key={dept.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {dept.code}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      {dept.name}
                    </h4>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {dept.description || 'Clinical department'}
                  </p>
                </div>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                    dept.active
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {dept.active ? 'Active' : 'Inactive'}
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span>
                  Lead: <strong className="text-slate-800 dark:text-slate-200">{dept.headDoctor || 'Unassigned'}</strong>
                  {dept.roomRange ? ` · ${dept.roomRange}` : ''}
                  {dept.operatingHours ? ` · ${dept.operatingHours}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => openEditDept(dept)}
                  className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                >
                  <Edit2 className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Doctor Form Modal */}
      {showDoctorForm && editingDoctor && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDoctor}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {doctors.some((d) => d.id === editingDoctor.id)
                  ? `Edit Doctor Profile: ${editingDoctor.name}`
                  : 'Add New Consulting Doctor'}
              </h3>
              <button
                type="button"
                onClick={() => setShowDoctorForm(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 max-h-[75vh] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Doctor Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={editingDoctor.name}
                  onChange={(e) => setEditingDoctor({ ...editingDoctor, name: e.target.value })}
                  placeholder="Dr. Ananya Deshmukh"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Specialization *
                </label>
                <input
                  type="text"
                  required
                  value={editingDoctor.specialization}
                  onChange={(e) =>
                    setEditingDoctor({ ...editingDoctor, specialization: e.target.value })
                  }
                  placeholder="Cardiology / General Medicine"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Verified Qualification (Manual Entry Only)
                </label>
                <input
                  type="text"
                  value={editingDoctor.qualification}
                  onChange={(e) =>
                    setEditingDoctor({ ...editingDoctor, qualification: e.target.value })
                  }
                  placeholder="Leave blank if unverified"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Medical Council Registration No.
                </label>
                <input
                  type="text"
                  value={editingDoctor.registrationNumber}
                  onChange={(e) =>
                    setEditingDoctor({ ...editingDoctor, registrationNumber: e.target.value })
                  }
                  placeholder="e.g. MMC-2021-50921"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Assigned Department
                </label>
                <select
                  value={editingDoctor.department}
                  onChange={(e) =>
                    setEditingDoctor({ ...editingDoctor, department: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  OPD Room Number
                </label>
                <input
                  type="text"
                  value={editingDoctor.roomNumber || ''}
                  onChange={(e) =>
                    setEditingDoctor({ ...editingDoctor, roomNumber: e.target.value })
                  }
                  placeholder="Room 105"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Consultation Fee ({clinicSettings.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  value={editingDoctor.consultationFee}
                  onChange={(e) =>
                    setEditingDoctor({
                      ...editingDoctor,
                      consultationFee: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Slot Duration (min)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={60}
                    step={5}
                    value={editingDoctor.slotDurationMinutes}
                    onChange={(e) =>
                      setEditingDoctor({
                        ...editingDoctor,
                        slotDurationMinutes: Math.max(5, Number(e.target.value) || 15),
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Max Daily Tokens
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={editingDoctor.maxDailyCapacity}
                    onChange={(e) =>
                      setEditingDoctor({
                        ...editingDoctor,
                        maxDailyCapacity: Math.max(1, Number(e.target.value) || 25),
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Consulting Hours
                </label>
                <input
                  type="text"
                  value={editingDoctor.workingHours}
                  onChange={(e) =>
                    setEditingDoctor({ ...editingDoctor, workingHours: e.target.value })
                  }
                  placeholder="09:00 AM - 02:00 PM"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Break Hours
                </label>
                <input
                  type="text"
                  value={editingDoctor.breakTime || ''}
                  onChange={(e) =>
                    setEditingDoctor({ ...editingDoctor, breakTime: e.target.value })
                  }
                  placeholder="01:00 PM - 01:30 PM"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Working Days
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {SHORT_DAYS.map((day) => {
                    const selected = editingDoctor.workingDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleWorkingDay(day)}
                        className={`px-2.5 py-1 rounded border text-xs font-medium cursor-pointer ${
                          selected
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:border-teal-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Authorized Practicing Branches
                </label>
                <div className="flex flex-wrap gap-2">
                  {branches.map((b) => {
                    const currentIds =
                      editingDoctor.branchIds && editingDoctor.branchIds.length > 0
                        ? editingDoctor.branchIds
                        : [editingDoctor.branchId || 'branch-main'];
                    const selected = currentIds.includes(b.id);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          const nextIds = selected
                            ? currentIds.filter((id) => id !== b.id)
                            : [...currentIds, b.id];
                          if (nextIds.length === 0) return;
                          setEditingDoctor({
                            ...editingDoctor,
                            branchIds: nextIds,
                            branchId: nextIds.includes(editingDoctor.branchId || '')
                              ? editingDoctor.branchId
                              : nextIds[0],
                          });
                        }}
                        className={`px-2.5 py-1 rounded border text-xs font-medium cursor-pointer ${
                          selected
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {b.code} · {b.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDoctorForm(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Doctor Profile'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Department Form Modal */}
      {showDeptForm && editingDept && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDept}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {departments.some((d) => d.id === editingDept.id)
                  ? `Edit Department: ${editingDept.name}`
                  : 'Add Clinic Department'}
              </h3>
              <button
                type="button"
                onClick={() => setShowDeptForm(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-3.5 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Department Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingDept.name}
                    onChange={(e) => setEditingDept({ ...editingDept, name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingDept.code}
                    onChange={(e) => setEditingDept({ ...editingDept, code: e.target.value })}
                    placeholder="MED"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Department Lead / HOD
                  </label>
                  <input
                    type="text"
                    value={editingDept.headDoctor || ''}
                    onChange={(e) => setEditingDept({ ...editingDept, headDoctor: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Room Range / Wing
                  </label>
                  <input
                    type="text"
                    value={editingDept.roomRange || ''}
                    onChange={(e) => setEditingDept({ ...editingDept, roomRange: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Department Operating Hours
                </label>
                <input
                  type="text"
                  value={editingDept.operatingHours || ''}
                  onChange={(e) => setEditingDept({ ...editingDept, operatingHours: e.target.value })}
                  placeholder="08:00 AM - 08:00 PM"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editingDept.description || ''}
                  onChange={(e) => setEditingDept({ ...editingDept, description: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={editingDept.active}
                  onChange={(e) => setEditingDept({ ...editingDept, active: e.target.checked })}
                  className="rounded border-slate-300 text-teal-600"
                />
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Department Active
                </span>
              </label>
            </div>

            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeptForm(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Department'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
