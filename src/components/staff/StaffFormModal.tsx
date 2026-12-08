import React, { useState, useEffect } from 'react';
import { StaffMember, StaffRole } from '../../types/clinic';
import { STAFF_ROLES } from '../../lib/permissions';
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
  const [employeeId, setEmployeeId] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [department, setDepartment] = useState(DEPARTMENTS[1]);
  const [designation, setDesignation] = useState('');
  const [role, setRole] = useState<StaffRole>('Doctor');
  const [joiningDate, setJoiningDate] = useState('2026-03-07');
  const [shift, setShift] = useState<StaffMember['shift']>('Full Day');
  const [qualification, setQualification] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialStaff) {
      setEmployeeId(initialStaff.employeeId);
      setName(initialStaff.name);
      setEmail(initialStaff.email);
      setPhone(initialStaff.phone);
      setPhotoURL(initialStaff.photoURL || '');
      setDepartment(initialStaff.department);
      setDesignation(initialStaff.designation);
      setRole(initialStaff.role);
      setJoiningDate(initialStaff.joiningDate);
      setShift(initialStaff.shift);
      setQualification(initialStaff.qualification || '');
      setLicenseNumber(initialStaff.licenseNumber || '');
    } else {
      setEmployeeId('');
      setName('');
      setEmail('');
      setPhone('');
      setPhotoURL('');
      setDepartment(DEPARTMENTS[1]);
      setDesignation('');
      setRole('Doctor');
      setJoiningDate(new Date().toISOString().split('T')[0]);
      setShift('Full Day');
      setQualification('');
      setLicenseNumber('');
    }
    setError(null);
  }, [initialStaff, isOpen]);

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
                Department *
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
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
