import React, { useState, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { LeaveStatus, LeaveType, StaffLeaveRequest } from '../../types/clinic';
import { validateStaffLeaveRequest } from '../../lib/staffOperations';
import {
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  Plus,
  AlertTriangle,
  Search,
  Filter,
  X,
  UserCheck,
  Ban,
  FileText,
  ShieldAlert,
} from 'lucide-react';

export const LeaveManagementTab: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    staff,
    dutySchedules,
    leaveRequests,
    appointments,
    getClinicToday,
    submitStaffLeaveRequest,
    reviewStaffLeaveRequest,
    formatDate,
  } = useData();

  const isAdmin = currentUser?.role === 'Admin';
  const todayIso = getClinicToday();

  const [statusFilter, setStatusFilter] = useState<'All' | LeaveStatus>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | LeaveType>('All');
  const [searchTerm, setSearchTerm] = useState('');

  // Apply Leave Modal
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState(currentUser?.staffId || '');
  const [leaveType, setLeaveType] = useState<LeaveType>('Casual');
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [leaveReason, setLeaveReason] = useState('');
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applySubmitting, setApplySubmitting] = useState(false);

  // Review Modal
  const [reviewingLeave, setReviewingLeave] = useState<StaffLeaveRequest | null>(null);
  const [reviewAction, setReviewAction] = useState<'Approved' | 'Rejected'>('Approved');
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [cancellingLeaveId, setCancellingLeaveId] = useState<string | null>(null);

  const activeStaffList = useMemo(
    () => staff.filter((s) => s.employmentStatus === 'Active'),
    [staff]
  );

  // Target staff for application
  const effectiveStaff = useMemo(() => {
    return (
      staff.find((s) => s.id === selectedStaffId) ||
      staff.find((s) => (s.name || s.fullName || '').toLowerCase() === currentUser?.name.toLowerCase()) ||
      activeStaffList[0]
    );
  }, [staff, selectedStaffId, currentUser, activeStaffList]);

  // Preflight validation for leave dates
  const leaveValidation = useMemo(() => {
    if (!effectiveStaff) return null;
    return validateStaffLeaveRequest({
      staffId: effectiveStaff.id,
      startDate,
      endDate,
      existingLeaves: leaveRequests,
    });
  }, [effectiveStaff, startDate, endDate, leaveRequests]);

  // Check scheduled shift conflicts during leave
  const conflictingShiftsCount = useMemo(() => {
    if (!reviewingLeave) return 0;
    return dutySchedules.filter(
      (s) =>
        s.staffId === reviewingLeave.staffId &&
        s.status === 'Scheduled' &&
        s.date >= reviewingLeave.startDate &&
        s.date <= reviewingLeave.endDate
    ).length;
  }, [reviewingLeave, dutySchedules]);

  // Check patient appointments booked if reviewing a Doctor's leave
  const bookedDoctorAppointmentsCount = useMemo(() => {
    if (!reviewingLeave || (reviewingLeave.staffRole || reviewingLeave.role) !== 'Doctor') return 0;
    return appointments.filter(
      (a) =>
        a.status !== 'Cancelled' &&
        a.date >= reviewingLeave.startDate &&
        a.date <= reviewingLeave.endDate &&
        (a.doctorName.toLowerCase() === reviewingLeave.staffName.toLowerCase() ||
          a.doctorId === reviewingLeave.staffId)
    ).length;
  }, [reviewingLeave, appointments]);

  // Filtered leaves
  const filteredLeaves = useMemo(() => {
    return leaveRequests.filter((l) => {
      if (statusFilter !== 'All' && l.status !== statusFilter) return false;
      if (typeFilter !== 'All' && l.leaveType !== typeFilter) return false;
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        return (
          l.staffName.toLowerCase().includes(term) ||
          (l.staffRole || l.role || '').toLowerCase().includes(term) ||
          l.reason.toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [leaveRequests, statusFilter, typeFilter, searchTerm]);

  // Submit Leave Request
  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveStaff) {
      setApplyError('Please select a valid staff member.');
      return;
    }
    if (!leaveReason.trim()) {
      setApplyError('Please provide a reason for the leave application.');
      return;
    }
    if (leaveValidation && !leaveValidation.valid) {
      setApplyError(leaveValidation.error || 'Invalid leave dates.');
      return;
    }

    setApplySubmitting(true);
    setApplyError(null);

    try {
      await submitStaffLeaveRequest({
        staffId: effectiveStaff.id,
        staffName: effectiveStaff.name || effectiveStaff.fullName || 'Staff Member',
        staffRole: effectiveStaff.role,
        role: effectiveStaff.role,
        leaveType,
        startDate,
        endDate,
        reason: leaveReason.trim(),
      });

      setShowApplyModal(false);
      setLeaveReason('');
    } catch (err: unknown) {
      setApplyError(err instanceof Error ? err.message : 'Failed to submit leave request.');
    } finally {
      setApplySubmitting(false);
    }
  };

  // Review Submit
  const handleReviewSubmit = async () => {
    if (!reviewingLeave) return;
    setReviewSubmitting(true);
    try {
      await reviewStaffLeaveRequest({
        leaveId: reviewingLeave.id,
        status: reviewAction,
        reviewNotes: reviewNotes.trim() || undefined,
      });
      setReviewingLeave(null);
      setReviewNotes('');
    } catch (err: unknown) {
      setApplyError(err instanceof Error ? err.message : 'Failed to review leave.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  // Staff self-cancellation of pending leave
  const handleCancelOwnLeave = async (leaveId: string) => {
    try {
      await reviewStaffLeaveRequest({
        leaveId,
        status: 'Cancelled',
        reviewNotes: 'Cancelled by applicant staff member.',
      });
      setCancellingLeaveId(null);
    } catch (err: unknown) {
      setApplyError(err instanceof Error ? err.message : 'Failed to cancel leave request.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Staff Leave Management & Approvals</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-300">
                {leaveRequests.filter((l) => l.status === 'Pending').length} Pending Reviews
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Apply for casual, sick, and earned leave with duty conflict detection and patient appointment safety alerts.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedStaffId(currentUser?.staffId || activeStaffList[0]?.id || '');
                setStartDate(todayIso);
                setEndDate(todayIso);
                setLeaveReason('');
                setApplyError(null);
                setShowApplyModal(true);
              }}
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Apply for Leave</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending Review</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          {/* Type Filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none"
          >
            <option value="All">All Leave Types</option>
            <option value="Casual">Casual Leave</option>
            <option value="Sick">Sick Leave</option>
            <option value="Earned">Earned Leave</option>
            <option value="Emergency">Emergency Leave</option>
            <option value="Unpaid">Unpaid Leave</option>
          </select>

          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search leaves..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Leave Requests Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Staff Member</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Leave Type</th>
                <th className="px-4 py-2.5">Leave Window</th>
                <th className="px-4 py-2.5">Reason</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Review Info</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLeaves.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400 italic">
                    No leave requests found matching the current filters.
                  </td>
                </tr>
              ) : (
                filteredLeaves.map((leave) => {
                  const isMine =
                    currentUser &&
                    (leave.staffName.toLowerCase() === currentUser.name.toLowerCase() ||
                      (currentUser.staffId && leave.staffId === currentUser.staffId));

                  return (
                    <tr key={leave.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        {leave.staffName}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-[11px]">
                          {leave.staffRole || leave.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {leave.leaveType}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="text-slate-900 dark:text-white font-medium">
                          {formatDate(leave.startDate)}
                        </span>
                        {leave.startDate !== leave.endDate && (
                          <span className="text-slate-500">
                            {' '}to{' '}
                            <span className="text-slate-900 dark:text-white font-medium">
                              {formatDate(leave.endDate)}
                            </span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                        {leave.reason}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            leave.status === 'Approved'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : leave.status === 'Pending'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : leave.status === 'Rejected'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {leave.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 max-w-xs truncate">
                        {leave.reviewedBy ? (
                          <span className="text-[11px]">
                            By {leave.reviewedBy}
                            {leave.reviewNotes ? `: "${leave.reviewNotes}"` : ''}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Pending review</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {isAdmin && leave.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewingLeave(leave);
                              setReviewAction('Approved');
                              setReviewNotes('');
                            }}
                            className="px-2.5 py-1 text-teal-600 hover:text-teal-900 dark:text-teal-400 dark:hover:text-teal-200 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/40 rounded text-xs font-semibold cursor-pointer inline-flex items-center gap-1 transition-colors mr-1.5"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Review</span>
                          </button>
                        )}

                        {isMine && leave.status === 'Pending' && (
                          cancellingLeaveId === leave.id ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleCancelOwnLeave(leave.id)}
                                className="px-2 py-1 bg-rose-600 text-white rounded text-[11px] font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setCancellingLeaveId(null)}
                                className="px-1.5 py-1 text-slate-500 text-[11px] cursor-pointer"
                              >
                                Keep
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setCancellingLeaveId(leave.id)}
                              className="px-2 py-1 text-rose-600 hover:text-rose-800 dark:text-rose-400 rounded text-xs font-medium cursor-pointer inline-flex items-center gap-1"
                            >
                              <X className="w-3 h-3" />
                              <span>Cancel</span>
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Apply for Leave Modal */}
      {showApplyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-teal-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Staff Leave Application
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowApplyModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleApplySubmit} className="space-y-3 text-xs">
              {isAdmin && (
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Staff Member
                  </label>
                  <select
                    value={selectedStaffId}
                    onChange={(e) => setSelectedStaffId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                  >
                    {activeStaffList.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name || st.fullName} ({st.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Leave Category <span className="text-rose-500">*</span>
                </label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                >
                  <option value="Casual">Casual Leave (Personal / Family)</option>
                  <option value="Sick">Sick Leave (Medical / Health)</option>
                  <option value="Earned">Earned / Annual Leave</option>
                  <option value="Emergency">Emergency Leave</option>
                  <option value="Unpaid">Unpaid Leave</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Start Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    End Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Reason for Absence <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Provide brief context for leave review..."
                  rows={3}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                  required
                />
              </div>

              {leaveValidation && !leaveValidation.valid && (
                <div className="p-2.5 rounded bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{leaveValidation.error}</span>
                </div>
              )}

              {applyError && (
                <div className="p-2.5 rounded bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs">
                  {applyError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowApplyModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={applySubmitting || (leaveValidation !== null && !leaveValidation.valid)}
                  className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-sm"
                >
                  {applySubmitting ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Leave Review Modal */}
      {reviewingLeave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-teal-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Review Staff Leave Application
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewingLeave(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs space-y-1 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg">
              <p>
                <span className="text-slate-500">Applicant:</span>{' '}
                <strong className="text-slate-900 dark:text-white">{reviewingLeave.staffName}</strong> (
                {reviewingLeave.staffRole || reviewingLeave.role})
              </p>
              <p>
                <span className="text-slate-500">Leave Type:</span>{' '}
                <strong className="text-slate-900 dark:text-white">{reviewingLeave.leaveType}</strong>
              </p>
              <p>
                <span className="text-slate-500">Dates:</span>{' '}
                <strong className="text-slate-900 dark:text-white">
                  {formatDate(reviewingLeave.startDate)} to {formatDate(reviewingLeave.endDate)}
                </strong>
              </p>
              <p>
                <span className="text-slate-500">Reason:</span>{' '}
                <span className="text-slate-800 dark:text-slate-200 italic">"{reviewingLeave.reason}"</span>
              </p>
            </div>

            {/* Shift conflict indicator */}
            {conflictingShiftsCount > 0 && (
              <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>
                  Notice: Staff has <strong>{conflictingShiftsCount}</strong> scheduled duty shifts during this period that should be cancelled or reassigned.
                </span>
              </div>
            )}

            {/* Doctor patient appointment preservation notice */}
            {bookedDoctorAppointmentsCount > 0 && (
              <div className="p-2.5 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 text-blue-800 dark:text-blue-200 text-xs flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 text-blue-600" />
                <span>
                  Patient Safety Advisory: Dr. {reviewingLeave.staffName} has <strong>{bookedDoctorAppointmentsCount}</strong> booked patient appointments during this period. Appointments are preserved and NOT auto-cancelled; please coordinate rescheduling or substitute coverage.
                </span>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Review Decision
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setReviewAction('Approved')}
                    className={`py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer border ${
                      reviewAction === 'Approved'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewAction('Rejected')}
                    className={`py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer border ${
                      reviewAction === 'Rejected'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Review Notes / Comments
                </label>
                <textarea
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Optional review remarks or reason for rejection..."
                  rows={2}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setReviewingLeave(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReviewSubmit}
                disabled={reviewSubmitting}
                className={`px-4 py-1.5 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-sm ${
                  reviewAction === 'Approved'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {reviewSubmitting ? 'Saving...' : `Confirm ${reviewAction}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
