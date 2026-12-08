import React, { useState } from 'react';
import { StaffInvitation, StaffRole } from '../../types/clinic';
import { STAFF_ROLES } from '../../lib/permissions';
import { X, Send, Copy, CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';

interface StaffInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInvite: (data: {
    name: string;
    email: string;
    phone: string;
    department: string;
    designation: string;
    intendedRole: StaffRole;
    notes?: string;
  }) => Promise<StaffInvitation>;
}

export const StaffInviteModal: React.FC<StaffInviteModalProps> = ({
  isOpen,
  onClose,
  onInvite,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('General Outpatient Dept');
  const [designation, setDesignation] = useState('');
  const [intendedRole, setIntendedRole] = useState<StaffRole>('Receptionist');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = useState<StaffInvitation | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleClose = () => {
    setCreatedInvite(null);
    setError(null);
    setName('');
    setEmail('');
    setPhone('');
    setDesignation('');
    setNotes('');
    setCopied(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !email.trim()) {
      setError('Full name and email address are required.');
      return;
    }

    setSubmitting(true);
    try {
      const inv = await onInvite({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || '+91 98000 00000',
        department,
        designation: designation.trim() || intendedRole,
        intendedRole,
        notes: notes.trim() || undefined,
      });
      setCreatedInvite(inv);
    } catch (err: any) {
      setError(err?.message || 'Failed to create onboarding invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  const onboardingInstructions = createdInvite
    ? `SmartCare Clinic Onboarding\nStaff: ${createdInvite.name} (${createdInvite.employeeId})\nInvite Code: ${createdInvite.inviteCode}\nIntended Role: ${createdInvite.intendedRole}\nPortal: ${window.location.origin}\nInstructions: Sign in via Google or Request Staff Access using ${createdInvite.email}. Access remains pending until Clinic Admin final authorization.`
    : '';

  const handleCopy = async () => {
    if (!onboardingInstructions) return;
    try {
      await navigator.clipboard.writeText(onboardingInstructions);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored in restricted frames
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-900/40 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Invite & Onboard Clinic Staff
              </h3>
              <p className="text-[11px] text-slate-500">
                Admin-assisted zero-trust onboarding (no external paid email gateway required)
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {createdInvite ? (
          <div className="p-6 space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2">
              <div className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
                <span>Invitation Created — Status: {createdInvite.status}</span>
              </div>
              <p className="text-emerald-700 dark:text-emerald-300/90">
                Share the onboarding details below with <strong>{createdInvite.name}</strong>. Their account stays in <strong>pending</strong> status until you verify and activate it after sign-up.
              </p>
            </div>

            <pre className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono whitespace-pre-wrap text-slate-700 dark:text-slate-200">
              {onboardingInstructions}
            </pre>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleCopy}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold flex items-center gap-1.5 cursor-pointer hover:border-teal-500"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copied ? 'Copied to Clipboard!' : 'Copy Onboarding Instructions'}</span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                className="px-5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-3.5 text-xs">
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-[11px] text-blue-900 dark:text-blue-200 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
              <span>
                No passwords are generated or stored. Invited staff authenticate via Google or Firebase Email Sign-Up and stay <strong>pending</strong> until explicit Admin authorization.
              </span>
            </div>

            {error && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rohan Kulkarni"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Staff Email *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="rohan.k@smartcare.clinic"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mobile Number
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98230 55441"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Intended Role *
                </label>
                <select
                  value={intendedRole}
                  onChange={(e) => setIntendedRole(e.target.value as StaffRole)}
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
                  Department
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Designation
                </label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="Front Desk Coordinator"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Onboarding Notes (optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Morning OPD shift onboarding..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? 'Generating...' : 'Generate Staff Invitation'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
