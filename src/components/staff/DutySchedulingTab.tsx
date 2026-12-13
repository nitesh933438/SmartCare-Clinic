import React, { useState, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { ShiftType, StaffDutySchedule, StaffMember } from '../../types/clinic';
import { validateShiftOverlap } from '../../lib/staffOperations';
import {
  Calendar,
  Clock,
  Plus,
  Filter,
  Search,
  AlertTriangle,
  CheckCircle2,
  X,
  UserCheck,
  Ban,
  Coffee,
} from 'lucide-react';

const SHIFT_DEFAULTS: Record<string, { start: string; end: string }> = {
  Morning: { start: '08:00', end: '16:00' },
  Evening: { start: '14:00', end: '22:00' },
  Night: { start: '22:00', end: '06:00' },
  'Full Day': { start: '09:00', end: '21:00' },
  Custom: { start: '09:00', end: '17:00' },
  'Morning (8 AM - 2 PM)': { start: '08:00', end: '14:00' },
  'Evening (2 PM - 8 PM)': { start: '14:00', end: '20:00' },
  'Night Shift': { start: '22:00', end: '06:00' },
};

export const DutySchedulingTab: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    staff,
    dutySchedules,
    leaveRequests,
    getClinicToday,
    addDutySchedule,
    cancelDutySchedule,
    formatDate,
  } = useData();

  const isAdmin = currentUser?.role === 'Admin';
  const todayIso = getClinicToday();

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [roleFilter, setRoleFilter] = useState<string>('All');
  const [shiftFilter, setShiftFilter] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');

  // Assign Shift Modal
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [assignDate, setAssignDate] = useState(todayIso);
  const [assignShiftType, setAssignShiftType] = useState<ShiftType>('Morning');
  const [assignStartTime, setAssignStartTime] = useState(SHIFT_DEFAULTS.Morning.start);
  const [assignEndTime, setAssignEndTime] = useState(SHIFT_DEFAULTS.Morning.end);
  const [assignBreakStart, setAssignBreakStart] = useState('13:00');
  const [assignBreakEnd, setAssignBreakEnd] = useState('13:30');
  const [assignNotes, setAssignNotes] = useState('');
  const [assignError, setAssignError] = useState<string | null>(null);
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  // Cancel Shift Modal
  const [cancellingSchedule, setCancellingSchedule] = useState<StaffDutySchedule | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  const activeStaffList = useMemo(
    () => staff.filter((s) => s.employmentStatus === 'Active'),
    [staff]
  );

  // Handle shift type change to set default times
  const handleShiftTypeChange = (st: ShiftType) => {
    setAssignShiftType(st);
    if (SHIFT_DEFAULTS[st]) {
      setAssignStartTime(SHIFT_DEFAULTS[st].start);
      setAssignEndTime(SHIFT_DEFAULTS[st].end);
    }
  };

  // Preflight validation for shift assignment
  const validationResult = useMemo(() => {
    if (!selectedStaffId) return null;
    return validateShiftOverlap({
      staffId: selectedStaffId,
      date: assignDate,
      startTime: assignStartTime,
      endTime: assignEndTime,
      existingSchedules: dutySchedules,
    });
  }, [selectedStaffId, assignDate, assignStartTime, assignEndTime, dutySchedules]);

  // Check if staff has approved leave on this date
  const leaveConflict = useMemo(() => {
    if (!selectedStaffId || !assignDate) return null;
    return leaveRequests.find(
      (l) =>
        l.staffId === selectedStaffId &&
        l.status === 'Approved' &&
        assignDate >= l.startDate &&
        assignDate <= l.endDate
    );
  }, [selectedStaffId, assignDate, leaveRequests]);

  // Filtered schedules
  const filteredSchedules = useMemo(() => {
    return dutySchedules.filter((sched) => {
      if (selectedDate && sched.date !== selectedDate) return false;
      if (roleFilter !== 'All' && (sched.staffRole || sched.role) !== roleFilter) return false;
      if (shiftFilter !== 'All' && (sched.shift || sched.shiftType) !== shiftFilter) return false;
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        return (
          sched.staffName.toLowerCase().includes(term) ||
          ((sched.staffRole || sched.role || '').toLowerCase().includes(term)) ||
          (sched.notes && sched.notes.toLowerCase().includes(term))
        );
      }
      return true;
    });
  }, [dutySchedules, selectedDate, roleFilter, shiftFilter, searchTerm]);

  // Submit Shift Assignment
  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffId) {
      setAssignError('Please select a staff member.');
      return;
    }
    const staffMember = staff.find((s) => s.id === selectedStaffId);
    if (!staffMember) {
      setAssignError('Staff member record not found.');
      return;
    }

    if (leaveConflict) {
      setAssignError(
        `Staff member is on approved leave (${leaveConflict.leaveType}) from ${leaveConflict.startDate} to ${leaveConflict.endDate}.`
      );
      return;
    }

    if (validationResult && !validationResult.valid) {
      setAssignError(validationResult.error || 'Shift overlap conflict detected.');
      return;
    }

    setAssignSubmitting(true);
    setAssignError(null);

    try {
      await addDutySchedule({
        staffId: staffMember.id,
        staffName: staffMember.name || staffMember.fullName || 'Staff Member',
        staffRole: staffMember.role,
        role: staffMember.role,
        date: assignDate,
        startTime: assignStartTime,
        endTime: assignEndTime,
        shift: assignShiftType,
        shiftType: assignShiftType,
        breakTime: assignBreakStart ? `${assignBreakStart} - ${assignBreakEnd}` : undefined,
        breakStartTime: assignBreakStart || undefined,
        breakEndTime: assignBreakEnd || undefined,
        status: 'Scheduled',
        notes: assignNotes.trim() || undefined,
      });

      setShowAssignModal(false);
      setSelectedStaffId('');
      setAssignNotes('');
    } catch (err: unknown) {
      setAssignError(err instanceof Error ? err.message : 'Failed to schedule shift.');
    } finally {
      setAssignSubmitting(false);
    }
  };

  // Submit Shift Cancellation
  const handleCancelSubmit = async () => {
    if (!cancellingSchedule) return;
    setCancelSubmitting(true);
    setCancelError(null);
    try {
      await cancelDutySchedule(cancellingSchedule.id, cancelReason.trim());
      setCancellingSchedule(null);
      setCancelReason('');
    } catch (err: unknown) {
      setCancelError(err instanceof Error ? err.message : 'Failed to cancel shift.');
    } finally {
      setCancelSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Clinic Staff Duty Roster</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-300">
                {dutySchedules.filter((s) => s.status !== 'Cancelled').length} Total Active Shifts
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage doctor OPD schedules, nursing shifts, receptionist duty hours, and break allocations with automatic conflict detection.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStaffId(activeStaffList[0]?.id || '');
                  setAssignDate(selectedDate || todayIso);
                  setShowAssignModal(true);
                  setAssignError(null);
                }}
                className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Assign Shift</span>
              </button>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
          {/* Date Picker */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-lg text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-slate-900 dark:text-white focus:outline-none text-xs"
            />
          </div>

          <button
            type="button"
            onClick={() => setSelectedDate('')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              !selectedDate
                ? 'bg-slate-900 dark:bg-teal-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            All Dates
          </button>

          {/* Role Filter */}
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none"
          >
            <option value="All">All Roles</option>
            <option value="Doctor">Doctor</option>
            <option value="Receptionist">Receptionist</option>
            <option value="Pharmacist">Pharmacist</option>
            <option value="Accountant">Accountant</option>
            <option value="Admin">Admin</option>
          </select>

          {/* Shift Type Filter */}
          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none"
          >
            <option value="All">All Shift Types</option>
            <option value="Morning">Morning (08:00–16:00)</option>
            <option value="Evening">Evening (14:00–22:00)</option>
            <option value="Night">Night (22:00–06:00)</option>
            <option value="Full Day">Full Day</option>
            <option value="Custom">Custom</option>
          </select>

          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search roster..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Roster Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Staff Member</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Shift Type</th>
                <th className="px-4 py-2.5">Working Hours</th>
                <th className="px-4 py-2.5">Break Window</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Notes</th>
                {isAdmin && <th className="px-4 py-2.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredSchedules.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 9 : 8} className="px-4 py-8 text-center text-slate-400 italic">
                    No scheduled duty shifts found matching the current filters.
                  </td>
                </tr>
              ) : (
                filteredSchedules.map((sched) => (
                  <tr key={sched.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatDate(sched.date)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      {sched.staffName}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                      <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-[11px]">
                        {sched.staffRole || sched.role}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {sched.shift || sched.shiftType}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 font-mono text-slate-900 dark:text-slate-100">
                        <Clock className="w-3 h-3 text-teal-600" />
                        {sched.startTime} – {sched.endTime}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-400">
                      {(sched.breakStartTime && sched.breakEndTime) || sched.breakTime ? (
                        <span className="inline-flex items-center gap-1 text-[11px]">
                          <Coffee className="w-3 h-3 text-amber-500" />
                          {sched.breakTime || `${sched.breakStartTime} – ${sched.breakEndTime}`}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          sched.status === 'Scheduled'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : sched.status === 'Completed'
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {sched.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500 max-w-xs truncate">
                      {sched.notes || <span className="text-slate-400">—</span>}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        {sched.status === 'Scheduled' && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancellingSchedule(sched);
                              setCancelReason('');
                            }}
                            className="px-2.5 py-1 text-rose-600 hover:text-rose-900 dark:text-rose-400 dark:hover:text-rose-200 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 rounded text-xs font-medium cursor-pointer inline-flex items-center gap-1 transition-colors"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Cancel</span>
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assign Shift Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-teal-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Assign Staff Duty Shift
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Staff Member <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                  required
                >
                  <option value="">Select staff member...</option>
                  {activeStaffList.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name || st.fullName} ({st.role} — {st.department || 'General'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Duty Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={assignDate}
                    onChange={(e) => setAssignDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Shift Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={assignShiftType}
                    onChange={(e) => handleShiftTypeChange(e.target.value as ShiftType)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                  >
                    <option value="Morning">Morning (08:00 – 16:00)</option>
                    <option value="Evening">Evening (14:00 – 22:00)</option>
                    <option value="Night">Night (22:00 – 06:00)</option>
                    <option value="Full Day">Full Day</option>
                    <option value="Custom">Custom Shift</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Start Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="time"
                    value={assignStartTime}
                    onChange={(e) => setAssignStartTime(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    End Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="time"
                    value={assignEndTime}
                    onChange={(e) => setAssignEndTime(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Break Start (Optional)
                  </label>
                  <input
                    type="time"
                    value={assignBreakStart}
                    onChange={(e) => setAssignBreakStart(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Break End (Optional)
                  </label>
                  <input
                    type="time"
                    value={assignBreakEnd}
                    onChange={(e) => setAssignBreakEnd(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Shift Notes / Clinic Bay
                </label>
                <input
                  type="text"
                  value={assignNotes}
                  onChange={(e) => setAssignNotes(e.target.value)}
                  placeholder="e.g. OPD Room 2, Emergency night coverage, Pharmacy counter 1"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                />
              </div>

              {/* Conflict Warnings */}
              {leaveConflict && (
                <div className="p-2.5 rounded bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Staff is on approved leave ({leaveConflict.leaveType}) on this date ({leaveConflict.startDate} to {leaveConflict.endDate}).
                  </span>
                </div>
              )}

              {validationResult && !validationResult.valid && (
                <div className="p-2.5 rounded bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{validationResult.error}</span>
                </div>
              )}

              {assignError && (
                <div className="p-2.5 rounded bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs">
                  {assignError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assignSubmitting || (validationResult !== null && !validationResult.valid) || leaveConflict !== null}
                  className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-sm"
                >
                  {assignSubmitting ? 'Assigning...' : 'Assign Shift'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Shift Confirmation Modal */}
      {cancellingSchedule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-sm w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-rose-600 pb-2 border-b border-slate-100 dark:border-slate-800">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Cancel Shift Assignment
              </h3>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              Are you sure you want to cancel the <strong>{cancellingSchedule.shift || cancellingSchedule.shiftType}</strong> shift for{' '}
              <strong>{cancellingSchedule.staffName}</strong> on {cancellingSchedule.date} (
              {cancellingSchedule.startTime} – {cancellingSchedule.endTime})?
            </p>

            {cancelError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                {cancelError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Reason for Cancellation
              </label>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => {
                  setCancelReason(e.target.value);
                  if (cancelError) setCancelError(null);
                }}
                placeholder="e.g. Doctor schedule change, emergency leave..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setCancellingSchedule(null);
                  setCancelError(null);
                }}
                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
              >
                Keep Shift
              </button>
              <button
                type="button"
                onClick={handleCancelSubmit}
                disabled={cancelSubmitting}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-sm disabled:opacity-50"
              >
                {cancelSubmitting ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
