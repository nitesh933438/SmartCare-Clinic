import React, { useState, useEffect } from 'react';
import { StaffMember, StaffRole } from '../../types/clinic';
import { STAFF_ROLES } from '../../lib/permissions';
import { useData } from '../../context/DataContext';
import { DEFAULT_BRANCH_ID } from '../../lib/branchIsolation';
import { X, UserPlus, Save, AlertCircle } from 'lucide-react';

interface StaffFormModalProps {
  isOpen: boolean;
  initialStaff?: StaffMember | null;
  onClose: () => void;
  onSave: (
    data: Omit<StaffMember, 'id' | 'employeeId' | 'createdAt' | 'updatedAt'> & {
      employeeId?: string;
    },
    editingId?: string
  ) => Promise<void>;
}

const DEPARTMENTS = [
  'Clinic Administration',
  'General Outpatient Dept',
  'Pediatrics & Neonatology',
  'Pharmacy & Dispensing',
  'Front Desk & Billing',
  'Finance & Accounts',
  'Diagnostics & Lab',
];

export const StaffFormModal: React.FC<StaffFormModalProps> = ({
  isOpen,
  initialStaff,
  onClose,
  onSave,
}) => {
  const { branches, departments } = useData();
  const [employeeId, setEmployeeId] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [department, setDepartment] = useState(DEPARTMENTS[1]);
  const [departmentIds, setDepartmentIds] = useState<string[]>([]);
  const [branchId, setBranchId] = useState(DEFAULT_BRANCH_ID);
  const [branchIds, setBranchIds] = useState<string[]>([DEFAULT_BRANCH_ID]);
  const [designation, setDesignation] = useState('');
  const [role, setRole] = useState<StaffRole>('Doctor');
  const [joiningDate, setJoiningDate] = useState('2026-03-07');
  const [shift, setShift] = useState<StaffMember['shift']>('Full Day');
  const [qualification, setQualification] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [labAuthorized, setLabAuthorized] = useState(false);
  const [clinicalAuditorAuthorized, setClinicalAuditorAuthorized] = useState(false);
  const [itAuthorized, setItAuthorized] = useState(false);
  const [privacyAuthorized, setPrivacyAuthorized] = useState(false);
  const [safetyOfficerAuthorized, setSafetyOfficerAuthorized] = useState(false);
  const [occupationalHealthAuthorized, setOccupationalHealthAuthorized] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fallbackBranch = branches.find((b) => b.isDefault)?.id || branches[0]?.id || DEFAULT_BRANCH_ID;
    if (initialStaff) {
      const initPrimaryBranch = initialStaff.branchId || fallbackBranch;
      const initBranches =
        initialStaff.branchIds && initialStaff.branchIds.length > 0
          ? Array.from(new Set([initPrimaryBranch, ...initialStaff.branchIds]))
          : [initPrimaryBranch];
      setEmployeeId(initialStaff.employeeId);
      setName(initialStaff.name);
      setEmail(initialStaff.email);
      setPhone(initialStaff.phone);
      setPhotoURL(initialStaff.photoURL || '');
      setDepartment(initialStaff.department);
      setDepartmentIds(initialStaff.departmentIds || []);
      setBranchId(initPrimaryBranch);
      setBranchIds(initBranches);
      setDesignation(initialStaff.designation);
      setRole(initialStaff.role);
      setJoiningDate(initialStaff.joiningDate);
      setShift(initialStaff.shift);
      setQualification(initialStaff.qualification || '');
      setLicenseNumber(initialStaff.licenseNumber || '');
      setLabAuthorized(Boolean(initialStaff.labAuthorized));
      setClinicalAuditorAuthorized(Boolean(initialStaff.clinicalAuditorAuthorized));
      setItAuthorized(Boolean(initialStaff.itAuthorized));
      setPrivacyAuthorized(Boolean(initialStaff.privacyAuthorized));
      setSafetyOfficerAuthorized(Boolean(initialStaff.safetyOfficerAuthorized));
      setOccupationalHealthAuthorized(Boolean(initialStaff.occupationalHealthAuthorized));
    } else {
      setEmployeeId('');
      setName('');
      setEmail('');
      setPhone('');
      setPhotoURL('');
      setDepartment(departments[0]?.name || DEPARTMENTS[1]);
      setDepartmentIds(departments[0]?.id ? [departments[0].id] : []);
      setBranchId(fallbackBranch);
      setBranchIds([fallbackBranch]);
      setDesignation('');
      setRole('Doctor');
      setJoiningDate(new Date().toISOString().split('T')[0]);
      setShift('Full Day');
      setQualification('');
      setLicenseNumber('');
      setLabAuthorized(false);
      setClinicalAuditorAuthorized(false);
      setItAuthorized(false);
      setPrivacyAuthorized(false);
      setSafetyOfficerAuthorized(false);
      setOccupationalHealthAuthorized(false);
    }
    setError(null);
  }, [initialStaff, isOpen, branches, departments]);

  const toggleBranchAssignment = (bid: string) => {
    setBranchIds((prev) => {
      if (prev.includes(bid)) {
        const next = prev.filter((id) => id !== bid);
        if (next.length === 0) return prev;
        if (bid === branchId) setBranchId(next[0]);
        return next;
      }
      return [...prev, bid];
    });
  };

  const toggleDeptAssignment = (deptId: string) => {
    setDepartmentIds((prev) =>
      prev.includes(deptId) ? prev.filter((id) => id !== deptId) : [...prev, deptId]
    );
  };

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !email.trim()) {
      setError('Full name and work email are required.');
      return;
    }

    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    if (photoURL.trim() && !photoURL.trim().startsWith('https://')) {
      setError('Profile photo reference must be a secure HTTPS URL.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          employeeId: employeeId.trim() || undefined,
          uid: initialStaff?.uid,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          photoURL: photoURL.trim() || undefined,
          department,
          designation: designation.trim() || role,
          role,
          joiningDate,
          shift,
          status: initialStaff?.status || 'On Duty',
          employmentStatus: initialStaff?.employmentStatus || 'Active',
          qualification: qualification.trim() || undefined,
          licenseNumber: licenseNumber.trim() || undefined,
          branchId,
          branchIds: Array.from(new Set([branchId, ...branchIds])),
          departmentIds: departmentIds.length > 0 ? departmentIds : undefined,
          labAuthorized,
          clinicalAuditorAuthorized,
          itAuthorized,
          privacyAuthorized,
          safetyOfficerAuthorized,
          occupationalHealthAuthorized: role === 'Doctor' || role === 'Admin' ? occupationalHealthAuthorized : false,
        },
        initialStaff?.id
      );
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to save staff profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-900/40 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {initialStaff ? `Edit Staff Profile (${initialStaff.employeeId})` : 'Add New Clinic Staff'}
              </h3>
              <p className="text-[11px] text-slate-500">
                Historical staff records are preserved for audit traceability and never deleted.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[78vh] overflow-y-auto text-xs">
          {error && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Employee ID (auto-generated if blank)
              </label>
              <input
                type="text"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                disabled={Boolean(initialStaff)}
                placeholder="SC-EMP-107"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dr. Kavita Deshmukh"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Official Email *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff.member@smartcare.clinic"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Mobile Number *
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98230 11223"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Assigned RBAC Role *
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Designation *
              </label>
              <input
                type="text"
                required
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="Consultant Pediatrician / Billing Desk"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Primary Department *
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {Array.from(new Set([...DEPARTMENTS, ...departments.map((d) => d.name)])).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Primary Branch *
              </label>
              <select
                value={branchId}
                onChange={(e) => {
                  const next = e.target.value;
                  setBranchId(next);
                  setBranchIds((prev) => Array.from(new Set([next, ...prev])));
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Joining Date *
              </label>
              <input
                type="date"
                required
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Duty Shift
              </label>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value as StaffMember['shift'])}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="Full Day">Full Day</option>
                <option value="Morning (8 AM - 2 PM)">Morning (8 AM - 2 PM)</option>
                <option value="Evening (2 PM - 8 PM)">Evening (2 PM - 8 PM)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Professional Qualification
              </label>
              <input
                type="text"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                placeholder="MBBS, MD / B.Pharm / B.Com"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Licence / Registration Number
              </label>
              <input
                type="text"
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                placeholder="MMC-2018-0412 / PCI-MH-88120"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Profile Photo URL (optional HTTPS)
              </label>
              <input
                type="url"
                value={photoURL}
                onChange={(e) => setPhotoURL(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            {branches.length > 0 && (
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Authorized Clinic Branches (Multi-Branch Access)
                </label>
                <div className="flex flex-wrap gap-2">
                  {branches.map((b) => {
                    const checked = branchIds.includes(b.id) || branchId === b.id;
                    return (
                      <label
                        key={b.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                          checked
                            ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-500 text-teal-800 dark:text-teal-200'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBranchAssignment(b.id)}
                          className="rounded text-teal-600"
                        />
                        <span className="font-mono font-semibold">{b.code}</span>
                        <span>{b.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {departments.length > 0 && (
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Additional Clinical Departments
                </label>
                <div className="flex flex-wrap gap-2">
                  {departments.map((d) => {
                    const checked = departmentIds.includes(d.id);
                    return (
                      <label
                        key={d.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                          checked
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:border-teal-600'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDeptAssignment(d.id)}
                          className="rounded text-teal-600"
                        />
                        <span>{d.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={labAuthorized}
                  onChange={(e) => setLabAuthorized(e.target.checked)}
                  className="mt-0.5 rounded text-teal-600"
                />
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 block">
                    Authorized Laboratory Specialist / Sample Technician
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Grants access to sample collection, lab processing workbench, and result entry. Does not grant clinical diagnostic ordering or doctor-verification rights unless role is Doctor.
                  </span>
                </div>
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clinicalAuditorAuthorized}
                  onChange={(e) => setClinicalAuditorAuthorized(e.target.checked)}
                  disabled={role === 'Accountant'}
                  className="mt-0.5 rounded text-teal-600"
                />
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 block">
                    Authorized Clinical Quality Auditor
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Allows reviewing assigned clinical documentation audit cases within assigned branches. Never grants permission to alter finalized clinical records, diagnoses, or prescriptions. Accountants cannot hold auditor access.
                  </span>
                </div>
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={itAuthorized}
                  onChange={(e) => setItAuthorized(e.target.checked)}
                  className="mt-0.5 rounded text-teal-600"
                />
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 block">
                    Authorized IT Support &amp; Infrastructure Staff
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Grants branch-scoped IT asset registration, device assignment/return, and IT support ticket handling. Does not grant Admin-only policy configuration, asset disposal, or unmasked license verification.
                  </span>
                </div>
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacyAuthorized}
                  onChange={(e) => setPrivacyAuthorized(e.target.checked)}
                  className="mt-0.5 rounded text-teal-600"
                />
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 block">
                    Authorized Privacy Reviewer &amp; Data Protection Officer Delegate
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Grants branch-scoped review of patient data access requests, controlled disclosure approvals, retention holds, and confidential privacy incident investigation notes.
                  </span>
                </div>
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={safetyOfficerAuthorized}
                  onChange={(e) => setSafetyOfficerAuthorized(e.target.checked)}
                  className="mt-0.5 rounded text-teal-600"
                />
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 block">
                    Authorized Workplace Safety Officer
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Grants branch-scoped scheduling and verification of workplace safety inspections, exposure escalation follow-ups, and voluntary wellness programme publishing.
                  </span>
                </div>
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={occupationalHealthAuthorized}
                  onChange={(e) => setOccupationalHealthAuthorized(e.target.checked)}
                  disabled={role !== 'Doctor' && role !== 'Admin'}
                  className="mt-0.5 rounded text-teal-600"
                />
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 block">
                    Authorized Occupational Health Professional
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Grants confidential occupational health clinical review and fitness-for-duty sign-off for staff in assigned branches (strictly separated from ordinary Admin/HR view; Doctors or designated OH leads only).
                  </span>
                </div>
              </label>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : initialStaff ? 'Save Changes' : 'Create Staff Profile'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
