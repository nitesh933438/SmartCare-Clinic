import React, { useState, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { AttendanceStatus, StaffAttendanceRecord, StaffDutySchedule } from '../../types/clinic';
import { getStaffDashboardMetrics } from '../../lib/staffOperations';
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Filter,
  UserCheck,
  UserX,
  Shield,
  Edit3,
  Search,
  Coffee,
  X,
  AlertCircle,
} from 'lucide-react';

export const AttendanceTab: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    staff,
    dutySchedules,
    attendanceRecords,
    leaveRequests,
    getClinicToday,
    checkInStaffAttendance,
    checkOutStaffAttendance,
    correctStaffAttendance,
    formatDate,
    formatTime,
  } = useData();

  const todayIso = getClinicToday();
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | AttendanceStatus>('All');
  const [roleFilter, setRoleFilter] = useState<string>('All');

  // Self check-in / check-out feedback
  const [actionLoading, setActionLoading] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Correction Modal State
  const [correctingRecord, setCorrectingRecord] = useState<StaffAttendanceRecord | null>(null);
  const [correctionStatus, setCorrectionStatus] = useState<AttendanceStatus>('Present');
  const [correctionCheckIn, setCorrectionCheckIn] = useState('');
  const [correctionCheckOut, setCorrectionCheckOut] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionError, setCorrectionError] = useState<string | null>(null);

  const isAdmin = currentUser?.role === 'Admin';

  // Metrics for today
  const metrics = useMemo(() => {
    return getStaffDashboardMetrics({
      staff,
      dutySchedules,
      attendanceRecords,
      leaveRequests,
      todayIso,
    });
  }, [staff, dutySchedules, attendanceRecords, leaveRequests, todayIso]);

  // Current logged in user's record for today
  const myRecordToday = useMemo(() => {
    if (!currentUser) return null;
    return attendanceRecords.find(
      (a) =>
        a.date === todayIso &&
        (a.staffName.toLowerCase() === currentUser.name.toLowerCase() ||
          (currentUser.staffId && a.staffId === currentUser.staffId))
    );
  }, [attendanceRecords, currentUser, todayIso]);

  // Current logged in user's duty schedule for today
  const myScheduleToday = useMemo(() => {
    if (!currentUser) return null;
    return dutySchedules.find(
      (s) =>
        s.date === todayIso &&
        s.status !== 'Cancelled' &&
        (s.staffName.toLowerCase() === currentUser.name.toLowerCase() ||
          (currentUser.staffId && s.staffId === currentUser.staffId))
    );
  }, [dutySchedules, currentUser, todayIso]);

  // Filtered attendance records for selected date
  const filteredRecords = useMemo(() => {
    return attendanceRecords.filter((rec) => {
      if (rec.date !== selectedDate) return false;
      if (statusFilter !== 'All' && rec.status !== statusFilter) return false;
      if (roleFilter !== 'All' && (rec.staffRole || rec.role) !== roleFilter) return false;
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        return (
          rec.staffName.toLowerCase().includes(term) ||
          (rec.staffRole || rec.role || '').toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [attendanceRecords, selectedDate, statusFilter, roleFilter, searchTerm]);

  // Self Check-In
  const handleSelfCheckIn = async () => {
    setActionLoading(true);
    setActionFeedback(null);
    try {
      const rec = await checkInStaffAttendance({
        staffId: currentUser?.staffId,
      });
      setActionFeedback({
        type: 'success',
        message: `Checked in successfully at ${rec.checkInTime ? formatTime(rec.checkInTime) : 'now'}${
          rec.isLate ? ` (${rec.lateMinutes} mins late)` : ''
        }.`,
      });
    } catch (err: unknown) {
      setActionFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to check in.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Self Check-Out
  const handleSelfCheckOut = async () => {
    setActionLoading(true);
    setActionFeedback(null);
    try {
      const rec = await checkOutStaffAttendance({
        staffId: currentUser?.staffId,
      });
      setActionFeedback({
        type: 'success',
        message: `Checked out successfully at ${rec.checkOutTime ? formatTime(rec.checkOutTime) : 'now'}${
          rec.isEarlyDeparture ? ` (${rec.earlyDepartureMinutes} mins early)` : ''
        }.`,
      });
    } catch (err: unknown) {
      setActionFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to check out.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Open correction modal
  const openCorrection = (rec: StaffAttendanceRecord) => {
    setCorrectingRecord(rec);
    setCorrectionStatus(rec.status);
    setCorrectionCheckIn(rec.checkInTime || '');
    setCorrectionCheckOut(rec.checkOutTime || '');
    setCorrectionReason('');
    setCorrectionError(null);
  };

  // Save correction
  const handleSaveCorrection = async () => {
    if (!correctingRecord) return;
    if (!correctionReason.trim()) {
      setCorrectionError('A mandatory justification reason must be documented for attendance correction.');
      return;
    }

    try {
      await correctStaffAttendance({
        attendanceId: correctingRecord.id,
        newStatus: correctionStatus,
        newCheckIn: correctionCheckIn || undefined,
        newCheckOut: correctionCheckOut || undefined,
        reason: correctionReason.trim(),
      });
      setCorrectingRecord(null);
    } catch (err: unknown) {
      setCorrectionError(err instanceof Error ? err.message : 'Failed to save correction.');
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Daily Operations Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-1">
            <span>Active Staff</span>
            <UserCheck className="w-4 h-4 text-slate-600 dark:text-slate-300" />
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white">{metrics.totalActiveStaff}</p>
          <span className="text-[11px] text-slate-600 dark:text-slate-400">Employed</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/50 rounded-xl p-3 shadow-sm">
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 text-xs mb-1">
            <span>Present Today</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <p className="text-xl font-bold text-emerald-700 dark:text-emerald-300">{metrics.presentCount}</p>
          <span className="text-[11px] text-emerald-600/80">Checked in</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/50 rounded-xl p-3 shadow-sm">
          <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 text-xs mb-1">
            <span>Late Arrivals</span>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <p className="text-xl font-bold text-amber-700 dark:text-amber-300">{metrics.lateCount}</p>
          <span className="text-[11px] text-amber-600/80">&gt;15 min delay</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/50 rounded-xl p-3 shadow-sm">
          <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 text-xs mb-1">
            <span>On Leave</span>
            <Coffee className="w-4 h-4" />
          </div>
          <p className="text-xl font-bold text-blue-700 dark:text-blue-300">{metrics.onLeaveCount}</p>
          <span className="text-[11px] text-blue-600/80">Approved</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-900/50 rounded-xl p-3 shadow-sm">
          <div className="flex items-center justify-between text-purple-600 dark:text-purple-400 text-xs mb-1">
            <span>Shifts Today</span>
            <Clock className="w-4 h-4" />
          </div>
          <p className="text-xl font-bold text-purple-700 dark:text-purple-300">{metrics.scheduledTodayCount}</p>
          <span className="text-[11px] text-purple-600/80">Scheduled roster</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 rounded-xl p-3 shadow-sm">
          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 text-xs mb-1">
            <span>Pending Leaves</span>
            <Calendar className="w-4 h-4" />
          </div>
          <p className="text-xl font-bold text-rose-700 dark:text-rose-300">{metrics.pendingLeavesCount}</p>
          <span className="text-[11px] text-rose-600/80">Need review</span>
        </div>
      </div>

      {/* 2. Self Check-In / Check-Out Action Banner */}
      <div className="bg-gradient-to-r from-teal-50 to-cyan-50 dark:from-teal-950/40 dark:to-cyan-950/30 border border-teal-200 dark:border-teal-800 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                Staff Self Attendance
              </span>
              <span className="px-2 py-0.5 text-[11px] font-medium bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-300 rounded-full">
                Today: {formatDate(todayIso)}
              </span>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300">
              Welcome, <span className="font-semibold">{currentUser?.name}</span> ({currentUser?.role})
              {myScheduleToday ? (
                <span>
                  {' '}— Scheduled duty:{' '}
                  <strong className="text-teal-900 dark:text-teal-200">
                    {myScheduleToday.shift || myScheduleToday.shiftType} ({myScheduleToday.startTime} – {myScheduleToday.endTime})
                  </strong>
                </span>
              ) : (
                <span className="text-slate-500 italic"> — No specific roster shift assigned today</span>
              )}
            </p>
            {myRecordToday && (
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400 pt-1">
                {myRecordToday.checkInTime && (
                  <span>
                    Check-In:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {formatTime(myRecordToday.checkInTime)}
                    </strong>
                    {myRecordToday.isLate && (
                      <span className="ml-1 text-amber-600 dark:text-amber-400 font-semibold">
                        ({myRecordToday.lateMinutes}m late)
                      </span>
                    )}
                  </span>
                )}
                {myRecordToday.checkOutTime && (
                  <span>
                    Check-Out:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {formatTime(myRecordToday.checkOutTime)}
                    </strong>
                    {myRecordToday.isEarlyDeparture && (
                      <span className="ml-1 text-amber-600 dark:text-amber-400 font-semibold">
                        ({myRecordToday.earlyDepartureMinutes}m early)
                      </span>
                    )}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                  Status: {myRecordToday.status}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!myRecordToday?.checkInTime ? (
              <button
                type="button"
                onClick={handleSelfCheckIn}
                disabled={actionLoading}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-semibold shadow-sm transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Clock className="w-4 h-4" />
                <span>Check In Now</span>
              </button>
            ) : !myRecordToday.checkOutTime ? (
              <button
                type="button"
                onClick={handleSelfCheckOut}
                disabled={actionLoading}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-semibold shadow-sm transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Clock className="w-4 h-4" />
                <span>Check Out Now</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-lg">
                <CheckCircle2 className="w-4 h-4" />
                <span>Shift completed for today</span>
              </div>
            )}
          </div>
        </div>

        {actionFeedback && (
          <div
            className={`mt-3 p-2.5 rounded-lg text-xs flex items-center gap-2 ${
              actionFeedback.type === 'success'
                ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200 border border-emerald-300'
                : 'bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200 border border-rose-300'
            }`}
          >
            {actionFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
        )}
      </div>

      {/* 3. Daily Attendance Roster & Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Staff Attendance Roster</span>
              <span className="text-xs font-normal text-slate-500">
                ({filteredRecords.length} records for {selectedDate})
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verified clinic attendance timestamps with late arrival tracking and authorized corrections.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Date Selector */}
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-lg text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-slate-900 dark:text-white focus:outline-none text-xs"
              />
            </div>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none"
            >
              <option value="All">All Statuses</option>
              <option value="Present">Present</option>
              <option value="Late">Late</option>
              <option value="Half Day">Half Day</option>
              <option value="Absent">Absent</option>
              <option value="On Leave">On Leave</option>
            </select>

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

            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search staff..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Attendance Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Staff Member</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Scheduled Shift</th>
                <th className="px-4 py-2.5">Check In</th>
                <th className="px-4 py-2.5">Check Out</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Audit Note</th>
                {isAdmin && <th className="px-4 py-2.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="px-4 py-8 text-center text-slate-400 italic">
                    No attendance records found for {selectedDate}. Staff members check in daily when arriving.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => {
                  const shift = dutySchedules.find(
                    (s) => s.staffId === rec.staffId && s.date === rec.date && s.status !== 'Cancelled'
                  );
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        {rec.staffName}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-[11px]">
                          {rec.staffRole || rec.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {shift ? (
                          <span className="text-slate-700 dark:text-slate-300">
                            {shift.shift || shift.shiftType} ({shift.startTime} – {shift.endTime})
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">General</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {rec.checkInTime ? (
                          <div>
                            <span className="font-medium text-slate-900 dark:text-white">
                              {formatTime(rec.checkInTime)}
                            </span>
                            {rec.isLate && (
                              <span className="ml-1 text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                                (+{rec.lateMinutes}m)
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {rec.checkOutTime ? (
                          <div>
                            <span className="font-medium text-slate-900 dark:text-white">
                              {formatTime(rec.checkOutTime)}
                            </span>
                            {rec.isEarlyDeparture && (
                              <span className="ml-1 text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                                (-{rec.earlyDepartureMinutes}m)
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            rec.status === 'Present'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : rec.status === 'Late'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : rec.status === 'On Leave'
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                              : rec.status === 'Half Day'
                              ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {rec.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 max-w-xs truncate">
                        {((rec.corrections && rec.corrections.length > 0) || rec.manualCorrection) ? (
                          <span className="text-amber-600 dark:text-amber-400 italic">
                            Corrected by {rec.manualCorrection?.correctedByName || (rec.corrections && rec.corrections[rec.corrections.length - 1]?.correctedByName)}: {rec.manualCorrection?.reason || (rec.corrections && rec.corrections[rec.corrections.length - 1]?.reason)}
                          </span>
                        ) : rec.notes ? (
                          <span>{rec.notes}</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openCorrection(rec)}
                            className="px-2.5 py-1 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded text-xs font-medium cursor-pointer inline-flex items-center gap-1 transition-colors"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Correct</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin Manual Attendance Correction Modal */}
      {correctingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-teal-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Manual Attendance Correction
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCorrectingRecord(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs space-y-1 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg">
              <p>
                <span className="text-slate-500">Staff:</span>{' '}
                <strong className="text-slate-900 dark:text-white">{correctingRecord.staffName}</strong> (
                {correctingRecord.staffRole || correctingRecord.role})
              </p>
              <p>
                <span className="text-slate-500">Date:</span>{' '}
                <strong className="text-slate-900 dark:text-white">{correctingRecord.date}</strong>
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Attendance Status
                </label>
                <select
                  value={correctionStatus}
                  onChange={(e) => setCorrectionStatus(e.target.value as AttendanceStatus)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                >
                  <option value="Present">Present</option>
                  <option value="Late">Late</option>
                  <option value="Half Day">Half Day</option>
                  <option value="Absent">Absent</option>
                  <option value="On Leave">On Leave</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Check-In (ISO/Time)
                  </label>
                  <input
                    type="text"
                    value={correctionCheckIn}
                    onChange={(e) => setCorrectionCheckIn(e.target.value)}
                    placeholder="YYYY-MM-DDTHH:mm:ss"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    Check-Out (ISO/Time)
                  </label>
                  <input
                    type="text"
                    value={correctionCheckOut}
                    onChange={(e) => setCorrectionCheckOut(e.target.value)}
                    placeholder="YYYY-MM-DDTHH:mm:ss"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Correction Justification Reason <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="Explain why this manual attendance adjustment is being made (e.g. biometric machine glitch, approved emergency call-out)..."
                  rows={3}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white"
                />
              </div>

              {correctionError && (
                <div className="p-2.5 rounded bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs">
                  {correctionError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCorrectingRecord(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCorrection}
                className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-sm"
              >
                Apply Authorized Correction
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
