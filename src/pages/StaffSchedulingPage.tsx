/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  ShiftSwapRequestRecord,
  ShiftSwapRequestType,
  StaffCredentialType,
  WorkforceCoverageDepartment,
  WorkforceRosterVersionRecord,
  WorkforceShiftCategory,
  WorkforceShiftRecord,
} from '../types/clinic';
import {
  COVERAGE_INDICATOR_GROUPS,
  SHIFT_CATEGORY_DEFAULTS,
  WORKFORCE_SCHEDULING_DISCLOSURES,
  WORKFORCE_SHIFT_CATEGORIES,
  addDaysToIsoDate,
  canInitiateShiftSwap,
  canManageWorkforceSchedules,
  computeShiftDurationHours,
  formatDateInTimezone,
  validateStaffAssignmentEligibility,
} from '../lib/staffScheduling';
import {
  INITIAL_BRANCH_OPERATING_CONFIGS,
  INITIAL_CLINIC_HOLIDAYS,
  getBranchHolidayClosureForDate,
  getEffectiveBranchOperatingHours,
} from '../lib/clinicCalendar';
import { resolveRecordBranchId } from '../lib/branchIsolation';
import {
  AlertTriangle,
  ArrowLeftRight,
  BellRing,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  FileCheck2,
  History,
  Info,
  Lock,
  Moon,
  Plus,
  Repeat,
  Search,
  Settings2,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';

type SchedulingTab = 'roster' | 'availability' | 'coverage' | 'swaps';
type RosterPeriodView = 'daily' | 'weekly' | 'monthly';

const CREDENTIAL_TYPE_OPTIONS: StaffCredentialType[] = [
  'Professional Registration',
  'Practice License',
  'Professional Degree',
  'Educational Qualification',
  'Professional Certification',
  'Specialized Training Credential',
];

export const StaffSchedulingPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    branches,
    staff,
    clinicSettings,
    dutySchedules,
    leaveRequests,
    attendanceRecords,
    staffCredentials,
    workforceShifts,
    workforceRosters,
    workforceCoverageTargets,
    shiftSwapRequests,
    createWorkforceShift,
    createRecurringWorkforceShifts,
    copyPreviousWorkforceSchedule,
    assignStaffToWorkforceShift,
    removeStaffFromWorkforceShift,
    reassignStaffOnWorkforceShift,
    reviewWorkforceShiftApproval,
    publishWorkforceRoster,
    amendPublishedWorkforceShift,
    configureWorkforceCoverageTarget,
    createShiftSwapRequest,
    respondToShiftSwapCounterpart,
    reviewShiftSwapRequest,
    dispatchWorkforceSchedulingAlerts,
    getWorkforceAnalyticsSummary,
    getStaffAvailabilityForDate,
    canPerform,
  } = useData();

  const defaultToday = useMemo(
    () => formatDateInTimezone(new Date(), clinicSettings.timezone || 'Asia/Kolkata'),
    [clinicSettings.timezone]
  );

  const [activeTab, setActiveTab] = useState<SchedulingTab>('roster');
  const [periodView, setPeriodView] = useState<RosterPeriodView>('weekly');
  const [selectedDate, setSelectedDate] = useState<string>(defaultToday);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [feedbackNotice, setFeedbackNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modals
  const [showCreateShiftModal, setShowCreateShiftModal] = useState(false);
  const [showRecurringModal, setShowRecurringModal] = useState(false);
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [showCoverageModal, setShowCoverageModal] = useState(false);
  const [showSwapModal, setShowSwapModal] = useState(false);

  const [assignTargetShift, setAssignTargetShift] = useState<WorkforceShiftRecord | null>(null);
  const [removeTarget, setRemoveTarget] = useState<{
    shift: WorkforceShiftRecord;
    staffUid: string;
    staffName: string;
  } | null>(null);
  const [reassignTarget, setReassignTarget] = useState<{
    shift: WorkforceShiftRecord;
    fromStaffUid: string;
    fromStaffName: string;
  } | null>(null);
  const [amendTargetShift, setAmendTargetShift] = useState<WorkforceShiftRecord | null>(null);
  const [historyTargetShift, setHistoryTargetShift] = useState<WorkforceShiftRecord | null>(null);
  const [snapshotViewerRoster, setSnapshotViewerRoster] = useState<WorkforceRosterVersionRecord | null>(null);
  const [swapHistoryViewer, setSwapHistoryViewer] = useState<ShiftSwapRequestRecord | null>(null);
  const [rejectSwapTarget, setRejectSwapTarget] = useState<ShiftSwapRequestRecord | null>(null);

  // Create Shift Form
  const [shiftTitle, setShiftTitle] = useState('');
  const [shiftCategory, setShiftCategory] = useState<WorkforceShiftCategory>('Morning');
  const [shiftBranchId, setShiftBranchId] = useState(currentUser?.branchId || 'branch-main');
  const [shiftDepartment, setShiftDepartment] = useState('General Internal Medicine');
  const [shiftDate, setShiftDate] = useState(defaultToday);
  const [shiftStartTime, setShiftStartTime] = useState(SHIFT_CATEGORY_DEFAULTS.Morning.startTime);
  const [shiftEndTime, setShiftEndTime] = useState(SHIFT_CATEGORY_DEFAULTS.Morning.endTime);
  const [shiftRequiredCount, setShiftRequiredCount] = useState(1);
  const [shiftReqCredentials, setShiftReqCredentials] = useState<StaffCredentialType[]>([]);
  const [shiftAllowHolidayOverride, setShiftAllowHolidayOverride] = useState(false);
  const [shiftInitialStatus, setShiftInitialStatus] = useState<'Draft' | 'Pending Approval' | 'Approved'>('Approved');
  const [shiftNotes, setShiftNotes] = useState('');

  // Recurring Form
  const [recOccurrences, setRecOccurrences] = useState(5);
  const [recIntervalDays, setRecIntervalDays] = useState(1);
  const [recSkipHolidays, setRecSkipHolidays] = useState(true);

  // Copy Schedule Form
  const [copySourceStart, setCopySourceStart] = useState(defaultToday);
  const [copySourceEnd, setCopySourceEnd] = useState(addDaysToIsoDate(defaultToday, 6));
  const [copyTargetStart, setCopyTargetStart] = useState(addDaysToIsoDate(defaultToday, 7));
  const [copyPreserveStaff, setCopyPreserveStaff] = useState(true);

  // Publish Roster Form
  const [pubBranchId, setPubBranchId] = useState(currentUser?.branchId || 'branch-main');
  const [pubStart, setPubStart] = useState(defaultToday);
  const [pubEnd, setPubEnd] = useState(addDaysToIsoDate(defaultToday, 6));
  const [pubAutoApprove, setPubAutoApprove] = useState(false);
  const [pubNotes, setPubNotes] = useState('');

  // Assign / Remove / Reassign / Amend states
  const [selectedStaffForAssign, setSelectedStaffForAssign] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [amendTitle, setAmendTitle] = useState('');
  const [amendStart, setAmendStart] = useState('');
  const [amendEnd, setAmendEnd] = useState('');
  const [amendReqCount, setAmendReqCount] = useState(1);
  const [amendNotes, setAmendNotes] = useState('');

  // Coverage Target Form
  const [covBranchId, setCovBranchId] = useState(currentUser?.branchId || 'branch-main');
  const [covDepartment, setCovDepartment] = useState('General Internal Medicine');
  const [covIndicatorGroup, setCovIndicatorGroup] = useState<WorkforceCoverageDepartment>('Doctor Availability');
  const [covMinPerShift, setCovMinPerShift] = useState(1);
  const [covDailyCount, setCovDailyCount] = useState(2);

  // Swap Form
  const [swapType, setSwapType] = useState<ShiftSwapRequestType>('Replacement Request');
  const [swapSourceShiftId, setSwapSourceShiftId] = useState('');
  const [swapTargetShiftId, setSwapTargetShiftId] = useState('');
  const [swapTargetStaffUid, setSwapTargetStaffUid] = useState('');
  const [swapReason, setSwapReason] = useState('');
  const [swapRejectReason, setSwapRejectReason] = useState('');

  const actorContext = useMemo(
    () =>
      currentUser
        ? {
            uid: currentUser.uid || currentUser.id,
            name: currentUser.name,
            role: currentUser.role,
            status: currentUser.status,
            branchId: currentUser.branchId,
            branchIds: currentUser.branchIds,
            department: currentUser.department,
          }
        : null,
    [currentUser]
  );

  const canManage = Boolean(actorContext && canManageWorkforceSchedules(actorContext));
  const canSwap = Boolean(actorContext && canInitiateShiftSwap(actorContext));
  const canApprove = canPerform('staffScheduling', 'approve');
  const isAdmin = currentUser?.role === 'Admin';

  const periodRange = useMemo(() => {
    if (periodView === 'daily') {
      return { start: selectedDate, end: selectedDate };
    }
    if (periodView === 'weekly') {
      return { start: selectedDate, end: addDaysToIsoDate(selectedDate, 6) };
    }
    const [y, m] = selectedDate.split('-').map(Number);
    const first = `${y}-${String(m).padStart(2, '0')}-01`;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const last = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    return { start: first, end: last };
  }, [periodView, selectedDate]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    workforceShifts.forEach((s) => set.add(s.department));
    staff.forEach((m) => m.department && set.add(m.department));
    return Array.from(set).sort();
  }, [workforceShifts, staff]);

  const filteredShifts = useMemo(() => {
    return workforceShifts
      .filter((s) => {
        if (selectedBranchId !== 'all' && resolveRecordBranchId(s.branchId) !== selectedBranchId) {
          return false;
        }
        if (departmentFilter !== 'all' && s.department !== departmentFilter) {
          return false;
        }
        if (s.date < periodRange.start || s.date > periodRange.end) {
          return false;
        }
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const staffMatch = s.assignments.some((a) => a.staffName.toLowerCase().includes(q));
          return (
            s.title.toLowerCase().includes(q) ||
            s.shiftCode.toLowerCase().includes(q) ||
            s.department.toLowerCase().includes(q) ||
            staffMatch
          );
        }
        return true;
      })
      .sort((a, b) => (a.date === b.date ? a.startTime.localeCompare(b.startTime) : a.date.localeCompare(b.date)));
  }, [workforceShifts, selectedBranchId, departmentFilter, periodRange, searchTerm]);

  const analyticsSummary = useMemo(
    () =>
      getWorkforceAnalyticsSummary({
        periodStart: periodRange.start,
        periodEnd: periodRange.end,
        branchId: selectedBranchId,
      }),
    [getWorkforceAnalyticsSummary, periodRange, selectedBranchId]
  );

  const availabilityList = useMemo(
    () => getStaffAvailabilityForDate(selectedDate, selectedBranchId),
    [getStaffAvailabilityForDate, selectedDate, selectedBranchId]
  );

  const effectiveBranchForCalendar = selectedBranchId === 'all' ? currentUser?.branchId || 'branch-main' : selectedBranchId;
  const calendarHoliday = useMemo(
    () =>
      getBranchHolidayClosureForDate({
        branchId: effectiveBranchForCalendar,
        date: selectedDate,
        holidays: INITIAL_CLINIC_HOLIDAYS,
      }),
    [effectiveBranchForCalendar, selectedDate]
  );
  const calendarOperatingHours = useMemo(
    () =>
      getEffectiveBranchOperatingHours({
        branchId: effectiveBranchForCalendar,
        date: selectedDate,
        configs: INITIAL_BRANCH_OPERATING_CONFIGS,
      }),
    [effectiveBranchForCalendar, selectedDate]
  );

  const assignEligibilityPreview = useMemo(() => {
    const targetShift = assignTargetShift || reassignTarget?.shift;
    if (!targetShift || !selectedStaffForAssign) return null;
    const member = staff.find(
      (m) => m.id === selectedStaffForAssign || m.uid === selectedStaffForAssign
    );
    if (!member) return null;
    return validateStaffAssignmentEligibility({
      shift: targetShift,
      staffMember: member,
      existingWorkforceShifts: workforceShifts,
      existingDutySchedules: dutySchedules,
      leaveRequests,
      attendanceRecords,
      holidays: INITIAL_CLINIC_HOLIDAYS,
      operatingConfigs: INITIAL_BRANCH_OPERATING_CONFIGS,
      staffCredentials,
    });
  }, [
    assignTargetShift,
    reassignTarget,
    selectedStaffForAssign,
    staff,
    workforceShifts,
    dutySchedules,
    leaveRequests,
    attendanceRecords,
    staffCredentials,
  ]);

  const liveCreateOvernightPreview = useMemo(() => {
    try {
      return computeShiftDurationHours(shiftStartTime, shiftEndTime);
    } catch {
      return null;
    }
  }, [shiftStartTime, shiftEndTime]);

  const notifyResult = (type: 'success' | 'error', text: string) => {
    setFeedbackNotice({ type, text });
  };

  const handleCategoryChange = (cat: WorkforceShiftCategory) => {
    setShiftCategory(cat);
    const preset = SHIFT_CATEGORY_DEFAULTS[cat];
    setShiftStartTime(preset.startTime);
    setShiftEndTime(preset.endTime);
  };

  const handleToggleReqCredential = (credType: StaffCredentialType) => {
    setShiftReqCredentials((prev) =>
      prev.includes(credType) ? prev.filter((c) => c !== credType) : [...prev, credType]
    );
  };

  const handleCreateShiftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await createWorkforceShift({
        title: shiftTitle,
        shiftCategory,
        branchId: shiftBranchId,
        department: shiftDepartment,
        timezone: clinicSettings.timezone || 'Asia/Kolkata',
        date: shiftDate,
        startTime: shiftStartTime,
        endTime: shiftEndTime,
        requiredStaffCount: Number(shiftRequiredCount),
        requiredCredentialTypes: shiftReqCredentials,
        allowHolidayOverride: shiftAllowHolidayOverride,
        notes: shiftNotes,
        initialStatus: shiftInitialStatus,
      });
      setShowCreateShiftModal(false);
      setShiftTitle('');
      setShiftNotes('');
      notifyResult('success', `Created shift ${created.shiftCode} (${created.date} ${created.startTime}–${created.endTime}).`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to create shift.');
    }
  };

  const handleRecurringSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await createRecurringWorkforceShifts({
        title: shiftTitle,
        shiftCategory,
        branchId: shiftBranchId,
        department: shiftDepartment,
        timezone: clinicSettings.timezone || 'Asia/Kolkata',
        startDate: shiftDate,
        occurrences: Number(recOccurrences),
        intervalDays: Number(recIntervalDays),
        startTime: shiftStartTime,
        endTime: shiftEndTime,
        requiredStaffCount: Number(shiftRequiredCount),
        requiredCredentialTypes: shiftReqCredentials,
        skipClinicHolidays: recSkipHolidays,
        notes: shiftNotes,
      });
      setShowRecurringModal(false);
      setShiftTitle('');
      notifyResult(
        'success',
        `Generated ${res.createdShifts.length} recurring shift(s). Skipped ${res.skippedDates.length} holiday date(s).`
      );
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to create recurring shifts.');
    }
  };

  const handleCopyScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await copyPreviousWorkforceSchedule({
        sourceStartDate: copySourceStart,
        sourceEndDate: copySourceEnd,
        targetStartDate: copyTargetStart,
        preserveStaffAssignments: copyPreserveStaff,
        branchId: selectedBranchId,
      });
      setShowCopyModal(false);
      notifyResult(
        'success',
        `Copied ${res.copiedShifts.length} shift(s). ${
          res.skippedAssignments.length > 0
            ? `${res.skippedAssignments.length} assignment(s) skipped due to conflicts.`
            : ''
        }`
      );
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to copy schedule.');
    }
  };

  const handlePublishRosterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await publishWorkforceRoster({
        branchId: pubBranchId,
        periodStart: pubStart,
        periodEnd: pubEnd,
        autoApproveDrafts: pubAutoApprove,
        notes: pubNotes,
      });
      setShowPublishModal(false);
      setPubNotes('');
      notifyResult(
        'success',
        `Published immutable roster ${res.roster.rosterCode} (v${res.roster.versionNumber}) with ${res.publishedShifts.length} shifts.`
      );
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to publish roster.');
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTargetShift || !selectedStaffForAssign) return;
    try {
      const updated = await assignStaffToWorkforceShift({
        shiftId: assignTargetShift.id,
        staffIdOrUid: selectedStaffForAssign,
        expectedLockVersion: assignTargetShift.assignmentLockVersion,
      });
      setAssignTargetShift(null);
      setSelectedStaffForAssign('');
      notifyResult('success', `Staff assigned to ${updated.shiftCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Assignment blocked.');
    }
  };

  const handleRemoveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!removeTarget) return;
    try {
      const updated = await removeStaffFromWorkforceShift({
        shiftId: removeTarget.shift.id,
        staffUid: removeTarget.staffUid,
        reason: actionReason,
        expectedLockVersion: removeTarget.shift.assignmentLockVersion,
      });
      setRemoveTarget(null);
      setActionReason('');
      notifyResult('success', `Removed ${removeTarget.staffName} from ${updated.shiftCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Removal failed.');
    }
  };

  const handleReassignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignTarget || !selectedStaffForAssign) return;
    try {
      const updated = await reassignStaffOnWorkforceShift({
        shiftId: reassignTarget.shift.id,
        fromStaffUid: reassignTarget.fromStaffUid,
        toStaffIdOrUid: selectedStaffForAssign,
        reason: actionReason,
        expectedLockVersion: reassignTarget.shift.assignmentLockVersion,
      });
      setReassignTarget(null);
      setSelectedStaffForAssign('');
      setActionReason('');
      notifyResult('success', `Reassigned shift ${updated.shiftCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Reassignment blocked.');
    }
  };

  const handleAmendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amendTargetShift) return;
    try {
      const updated = await amendPublishedWorkforceShift({
        shiftId: amendTargetShift.id,
        title: amendTitle || undefined,
        startTime: amendStart || undefined,
        endTime: amendEnd || undefined,
        requiredStaffCount: Number(amendReqCount),
        notes: amendNotes,
        reason: actionReason,
        expectedLockVersion: amendTargetShift.assignmentLockVersion,
      });
      setAmendTargetShift(null);
      setActionReason('');
      notifyResult('success', `Recorded amendment v${updated.rosterVersion} on ${updated.shiftCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to amend shift.');
    }
  };

  const handleCoverageTargetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const saved = await configureWorkforceCoverageTarget({
        branchId: covBranchId,
        department: covDepartment,
        indicatorGroup: covIndicatorGroup,
        targetMinStaffPerShift: Number(covMinPerShift),
        targetDailyStaffCount: Number(covDailyCount),
      });
      setShowCoverageModal(false);
      notifyResult(
        'success',
        `Saved clinic-defined operational target for ${saved.department} (${saved.branchId}).`
      );
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Failed to save target.');
    }
  };

  const handleCreateSwapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await createShiftSwapRequest({
        requestType: swapType,
        sourceShiftId: swapSourceShiftId,
        targetShiftId: swapType === 'Shift Swap' ? swapTargetShiftId || undefined : undefined,
        targetStaffIdOrUid: swapTargetStaffUid,
        reason: swapReason,
      });
      setShowSwapModal(false);
      setSwapReason('');
      notifyResult('success', `Submitted ${created.requestType} ${created.swapCode}.`);
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Swap request failed.');
    }
  };

  const handleDispatchAlerts = async () => {
    try {
      const count = await dispatchWorkforceSchedulingAlerts(selectedDate);
      notifyResult(
        'success',
        count > 0
          ? `Dispatched ${count} scheduling notification(s) (deduplicated).`
          : 'No new unfilled shifts or upcoming shift reminders required dispatch.'
      );
    } catch (err) {
      notifyResult('error', err instanceof Error ? err.message : 'Alert dispatch failed.');
    }
  };

  const openSwapModalForShift = (shift?: WorkforceShiftRecord) => {
    const fallbackShift =
      shift ||
      workforceShifts.find((s) =>
        s.assignments.some(
          (a) =>
            a.status === 'Assigned' &&
            (isAdmin || a.staffUid === (currentUser?.uid || currentUser?.id))
        )
      );
    setSwapSourceShiftId(fallbackShift?.id || '');
    setSwapTargetShiftId('');
    const otherStaff = staff.find(
      (m) => m.employmentStatus === 'Active' && m.role !== 'Accountant' && (m.uid || m.id) !== (currentUser?.uid || currentUser?.id)
    );
    setSwapTargetStaffUid(otherStaff?.uid || otherStaff?.id || '');
    setSwapReason('');
    setShowSwapModal(true);
  };

  const branchNameById = (id: string) =>
    branches.find((b) => b.id === id)?.name || id;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-400 shrink-0">
            <CalendarClock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              Staff Scheduling, Workforce Planning & Duty Roster
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Branch-isolated shift planning, credential & leave conflict verification, immutable roster snapshots, and shift swap governance.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => {
                  setShiftDate(selectedDate);
                  setShowCreateShiftModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Shift
              </button>
              <button
                type="button"
                onClick={() => {
                  setShiftDate(selectedDate);
                  setShowRecurringModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                <Repeat className="w-3.5 h-3.5" />
                Recurring
              </button>
              <button
                type="button"
                onClick={() => setShowCopyModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Schedule
              </button>
            </>
          )}
          {canApprove && (
            <>
              <button
                type="button"
                onClick={() => {
                  setPubStart(periodRange.start);
                  setPubEnd(periodRange.end);
                  setShowPublishModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                Publish Roster
              </button>
              <button
                type="button"
                onClick={handleDispatchAlerts}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" />
                Send Alerts
              </button>
            </>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackNotice && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
            feedbackNotice.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedbackNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Boundary & Integrity Safeguards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
          <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
          <span>{WORKFORCE_SCHEDULING_DISCLOSURES.scheduledVsAttendanceNotice}</span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
          <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
          <span>{WORKFORCE_SCHEDULING_DISCLOSURES.credentialEligibilityNotice}</span>
        </div>
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
            Shifts in Window
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {analyticsSummary.totalShifts}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {analyticsSummary.publishedShifts} published
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
            Unfilled Shifts
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span
              className={`text-2xl font-bold tabular-nums ${
                analyticsSummary.unfilledShiftsCount > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {analyticsSummary.unfilledShiftsCount}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {analyticsSummary.totalFilledPositions}/{analyticsSummary.totalRequiredPositions} filled
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
            Scheduled Roster Hours
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {analyticsSummary.scheduledStaffHours}h
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {analyticsSummary.recordedAttendanceDaysCount} att. logs
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
            Pending Shift Swaps
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {analyticsSummary.pendingSwapCount}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {analyticsSummary.approvedSwapCount} approved
            </span>
          </div>
        </div>
      </div>

      {/* Filter & Tabs Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'roster', label: 'Duty Roster & Shifts', icon: Calendar },
                { id: 'availability', label: 'Availability & Leave', icon: Users },
                { id: 'coverage', label: 'Coverage & Analytics', icon: Settings2 },
                { id: 'swaps', label: 'Shift Swaps', icon: ArrowLeftRight },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Building2 className="w-3.5 h-3.5" />
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="all">All Accessible Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
            />
          </div>
        </div>
      </div>

      {/* TAB 1: DUTY ROSTER & SHIFTS */}
      {activeTab === 'roster' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['daily', 'weekly', 'monthly'] as RosterPeriodView[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPeriodView(mode)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer border ${
                    periodView === mode
                      ? 'bg-slate-900 dark:bg-teal-600 text-white border-transparent'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {mode} View
                </button>
              ))}
              <span className="text-xs text-slate-500 tabular-nums ml-1">
                {periodRange.start} to {periodRange.end} ({clinicSettings.timezone || 'Asia/Kolkata'})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="all">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search shifts or staff..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 w-52"
                />
              </div>
            </div>
          </div>

          {filteredShifts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
              <CalendarClock className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No shifts scheduled in {periodRange.start} – {periodRange.end}
              </div>
              <p className="text-xs text-slate-500">
                Adjust the date filter, switch to Weekly/Monthly view, or create a new shift.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredShifts.map((shift) => {
                const activeAssignments = shift.assignments.filter((a) => a.status === 'Assigned');
                const isUnfilled = activeAssignments.length < shift.requiredStaffCount;
                const canEditThisShift =
                  Boolean(actorContext) &&
                  canPerform('staffScheduling', 'edit') &&
                  canManageWorkforceSchedules(actorContext!, shift.branchId, shift.department);
                const duration = computeShiftDurationHours(shift.startTime, shift.endTime);

                return (
                  <div
                    key={shift.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                            {shift.shiftCode}
                          </span>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {shift.title}
                          </h3>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium">
                            {shift.shiftCategory}
                          </span>
                          {shift.isOvernight && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-medium">
                              <Moon className="w-3 h-3" />
                              Overnight (+1d)
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                              shift.shiftStatus === 'Published'
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                : shift.shiftStatus === 'Approved'
                                ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                            }`}
                          >
                            {shift.shiftStatus}
                          </span>
                          {isUnfilled && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold">
                              Unfilled ({activeAssignments.length}/{shift.requiredStaffCount})
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Calendar className="w-3.5 h-3.5" />
                            {shift.date}
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3.5 h-3.5" />
                            {shift.startTime} – {shift.endTime} ({duration.durationHours}h)
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="w-3.5 h-3.5" />
                            {branchNameById(shift.branchId)} · {shift.department}
                          </span>
                          <span className="tabular-nums text-[11px] text-slate-400">
                            Roster v{shift.rosterVersion} · Lock v{shift.assignmentLockVersion}
                          </span>
                        </div>

                        {shift.requiredCredentialTypes && shift.requiredCredentialTypes.length > 0 && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Verified Credentials Required:{' '}
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {shift.requiredCredentialTypes.join(', ')}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Shift Actions */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {canEditThisShift && isUnfilled && shift.shiftStatus !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => {
                              setAssignTargetShift(shift);
                              const eligible = staff.find(
                                (m) => m.employmentStatus === 'Active' && m.role !== 'Accountant'
                              );
                              setSelectedStaffForAssign(eligible?.uid || eligible?.id || '');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Assign Staff
                          </button>
                        )}

                        {canApprove && shift.approvalStatus === 'Pending' && canEditThisShift && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await reviewWorkforceShiftApproval({
                                  shiftId: shift.id,
                                  approved: true,
                                });
                                notifyResult('success', `Approved shift ${shift.shiftCode}.`);
                              } catch (err) {
                                notifyResult('error', err instanceof Error ? err.message : 'Approval error');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </button>
                        )}

                        {canEditThisShift && (
                          <button
                            type="button"
                            onClick={() => {
                              setAmendTargetShift(shift);
                              setAmendTitle(shift.title);
                              setAmendStart(shift.startTime);
                              setAmendEnd(shift.endTime);
                              setAmendReqCount(shift.requiredStaffCount);
                              setAmendNotes(shift.notes || '');
                              setActionReason('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Amend
                          </button>
                        )}

                        {canSwap && activeAssignments.length > 0 && (
                          <button
                            type="button"
                            onClick={() => openSwapModalForShift(shift)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            Swap
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setHistoryTargetShift(shift)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          History ({shift.amendmentHistory.length})
                        </button>
                      </div>
                    </div>

                    {/* Assigned Staff Table/Row */}
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                      {activeAssignments.length === 0 ? (
                        <div className="text-xs text-amber-700 dark:text-amber-400">
                          No staff currently assigned ({shift.requiredStaffCount} position(s) required).
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {activeAssignments.map((asg) => (
                            <div
                              key={asg.id}
                              className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs"
                            >
                              <div>
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {asg.staffName}
                                </span>
                                <span className="text-slate-500 ml-1.5">({asg.staffRole})</span>
                              </div>
                              {canEditThisShift && (
                                <div className="flex items-center gap-1 pl-2 border-l border-slate-200 dark:border-slate-700">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReassignTarget({
                                        shift,
                                        fromStaffUid: asg.staffUid,
                                        fromStaffName: asg.staffName,
                                      });
                                      setSelectedStaffForAssign('');
                                      setActionReason('');
                                    }}
                                    className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                                  >
                                    Reassign
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRemoveTarget({
                                        shift,
                                        staffUid: asg.staffUid,
                                        staffName: asg.staffName,
                                      });
                                      setActionReason('');
                                    }}
                                    title="Remove Assignment"
                                    className="p-0.5 text-rose-600 hover:text-rose-700 cursor-pointer"
                                  >
                                    <UserMinus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AVAILABILITY, LEAVE & OPERATING HOURS */}
      {activeTab === 'availability' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Branch Operating Hours ({effectiveBranchForCalendar} · {selectedDate})
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                {calendarOperatingHours.isOpen
                  ? calendarOperatingHours.intervals.map((i) => `${i.start}–${i.end}`).join(', ')
                  : 'Branch weekly schedule is marked Closed for this day.'}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Holiday & Closure Calendar Status
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                {calendarHoliday
                  ? `${calendarHoliday.name} (${calendarHoliday.closureType})`
                  : 'No clinic holiday closure recorded for this date.'}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Staff Availability, Leave & Attendance Visibility ({selectedDate})
              </h3>
              <span className="text-[11px] text-slate-500">
                Read-only Leave & Attendance view (never modified automatically)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-2.5">Staff Member</th>
                    <th className="px-4 py-2.5">Role & Dept</th>
                    <th className="px-4 py-2.5">Branch</th>
                    <th className="px-4 py-2.5">Scheduling Status</th>
                    <th className="px-4 py-2.5">Scheduled Shifts</th>
                    <th className="px-4 py-2.5">Attendance / Leave Reference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {availabilityList.map((item) => (
                    <tr key={item.staffId}>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        {item.staffName}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {item.staffRole} · {item.department}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {branchNameById(item.branchId)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                            item.status === 'Available'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : item.status === 'Scheduled'
                              ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-700 dark:text-slate-300">
                        {item.scheduledShiftsCount}
                      </td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                        {item.leaveInfo || item.attendanceStatus || 'No absence conflict'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: COVERAGE TARGETS, ANALYTICS & ROSTER VERSIONS */}
      {activeTab === 'coverage' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 flex items-start justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{WORKFORCE_SCHEDULING_DISCLOSURES.clinicDefinedTargetsNotice}</span>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowCoverageModal(true)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold shrink-0 cursor-pointer"
              >
                Configure Target
              </button>
            )}
          </div>

          {/* Department Coverage Indicators */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Clinic-Defined Department Staffing Coverage ({periodRange.start} – {periodRange.end})
              </h3>
              <span className="text-[11px] text-slate-500">
                Basis: Clinic-Defined Operational Target
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {analyticsSummary.departmentCoverage.map((cov) => (
                <div
                  key={`${cov.branchId}_${cov.department}`}
                  className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {cov.indicatorGroup}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {cov.department} · {branchNameById(cov.branchId)}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                        cov.status === 'Adequate'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : cov.status === 'Under-Target'
                          ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                      }`}
                    >
                      {cov.status}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded overflow-hidden">
                    <div
                      className="h-full bg-teal-600"
                      style={{ width: `${Math.min(100, cov.coveragePercent)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>
                      Filled: {cov.filledPositions}/{cov.requiredPositions} ({cov.coveragePercent}%)
                    </span>
                    <span>
                      Target: {cov.targetMinStaffPerShift}/shift · {cov.targetDailyStaffCount}/day
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Branch Breakdown & Non-Punitive Overload Notices */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Branch Staffing & Scheduled Hours Summary
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2">Branch</th>
                      <th className="py-2 text-right">Shifts</th>
                      <th className="py-2 text-right">Unfilled</th>
                      <th className="py-2 text-right">Filled/Req</th>
                      <th className="py-2 text-right">Scheduled Hrs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                    {(Object.entries(analyticsSummary.branchBreakdown) as [string, any][]).map(([br, stats]) => (
                      <tr key={br}>
                        <td className="py-2 font-medium text-slate-900 dark:text-white">
                          {branchNameById(br)}
                        </td>
                        <td className="py-2 text-right">{stats.totalShifts}</td>
                        <td className="py-2 text-right">{stats.unfilledShifts}</td>
                        <td className="py-2 text-right">
                          {stats.filledPositions}/{stats.requiredPositions}
                        </td>
                        <td className="py-2 text-right font-semibold">{stats.scheduledHours}h</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Workload Balance & Overtime Indicators (&gt;48h Scheduled)
              </h3>
              <p className="text-[11px] text-slate-500">
                Informational fatigue-prevention indicator only. SmartCare never generates punitive staff rankings or automated payroll deductions.
              </p>
              {analyticsSummary.overtimeStaffNotices.length === 0 ? (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-600 dark:text-slate-300">
                  No staff exceed 48 scheduled hours in this period ({periodRange.start} to {periodRange.end}).
                </div>
              ) : (
                <div className="space-y-2">
                  {analyticsSummary.overtimeStaffNotices.map((item) => (
                    <div
                      key={item.staffUid}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs"
                    >
                      <span className="font-semibold text-amber-900 dark:text-amber-200">
                        {item.staffName}
                      </span>
                      <span className="tabular-nums font-bold text-amber-800 dark:text-amber-300">
                        {item.scheduledHours}h scheduled
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Immutable Published Roster Snapshots */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-teal-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Immutable Published Roster Snapshots ({workforceRosters.length})
                </h3>
              </div>
              <span className="text-[11px] text-slate-500">
                Locked point-in-time roster history for audit integrity
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-2.5">Roster Code</th>
                    <th className="px-4 py-2.5">Version</th>
                    <th className="px-4 py-2.5">Branch</th>
                    <th className="px-4 py-2.5">Period</th>
                    <th className="px-4 py-2.5">Coverage</th>
                    <th className="px-4 py-2.5">Published By</th>
                    <th className="px-4 py-2.5 text-right">Snapshot</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {workforceRosters.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-mono font-semibold text-teal-700 dark:text-teal-400">
                        {r.rosterCode}
                      </td>
                      <td className="px-4 py-3 tabular-nums font-semibold">v{r.versionNumber}</td>
                      <td className="px-4 py-3">{branchNameById(r.branchId)}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {r.periodStart} to {r.periodEnd}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {r.totalShiftCount} shifts ({r.totalAssignedPositions}/{r.totalRequiredPositions})
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {r.publishedByName} ({r.publishedAt.slice(0, 10)})
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSnapshotViewerRoster(r)}
                          className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          View Snapshot
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SHIFT SWAPS & REPLACEMENTS */}
      {activeTab === 'swaps' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              {WORKFORCE_SCHEDULING_DISCLOSURES.schedulingNotificationNotice}
            </div>
            {canSwap && (
              <button
                type="button"
                onClick={() => openSwapModalForShift()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                New Swap / Replacement
              </button>
            )}
          </div>

          <div className="space-y-3">
            {shiftSwapRequests.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                No shift swap or replacement requests visible for your account scope.
              </div>
            ) : (
              shiftSwapRequests.map((sw) => {
                const uid = currentUser?.uid || currentUser?.id;
                const isCounterpart = sw.targetUid === uid || isAdmin;
                const canReviewThisSwap =
                  canApprove &&
                  Boolean(actorContext) &&
                  canManageWorkforceSchedules(actorContext!, sw.branchId, sw.department);

                return (
                  <div
                    key={sw.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                          {sw.swapCode}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium">
                          {sw.requestType}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                            sw.status === 'Approved'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : sw.status === 'Rejected'
                              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          {sw.status}
                        </span>
                      </div>

                      <div className="text-xs text-slate-800 dark:text-slate-200">
                        <span className="font-semibold">{sw.requesterName}</span> ({sw.sourceShiftCode} ·{' '}
                        {sw.sourceDate} {sw.sourceTimeWindow}) ⇄{' '}
                        <span className="font-semibold">{sw.targetName}</span>
                        {sw.targetShiftCode ? ` (${sw.targetShiftCode} · ${sw.targetDate} ${sw.targetTimeWindow})` : ' (Cover Replacement)'}
                      </div>

                      <div className="text-xs text-slate-500">
                        Reason: {sw.reason}
                        {sw.rejectionReason ? ` · Rejection: ${sw.rejectionReason}` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {sw.status === 'Pending Counterpart' && isCounterpart && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await respondToShiftSwapCounterpart({ swapId: sw.id, accepted: true });
                                notifyResult('success', `Accepted swap ${sw.swapCode}; forwarded for manager approval.`);
                              } catch (err) {
                                notifyResult('error', err instanceof Error ? err.message : 'Error');
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Accept Swap
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await respondToShiftSwapCounterpart({
                                  swapId: sw.id,
                                  accepted: false,
                                  notes: 'Unavailable for requested shift.',
                                });
                                notifyResult('success', `Declined swap ${sw.swapCode}.`);
                              } catch (err) {
                                notifyResult('error', err instanceof Error ? err.message : 'Error');
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer"
                          >
                            Decline
                          </button>
                        </>
                      )}

                      {(sw.status === 'Pending Manager Approval' || sw.status === 'Pending Counterpart') &&
                        canReviewThisSwap && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await reviewShiftSwapRequest({ swapId: sw.id, approved: true });
                                  notifyResult('success', `Approved & applied ${sw.swapCode}.`);
                                } catch (err) {
                                  notifyResult('error', err instanceof Error ? err.message : 'Swap validation failed.');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Manager Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectSwapTarget(sw);
                                setSwapRejectReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        )}

                      <button
                        type="button"
                        onClick={() => setSwapHistoryViewer(sw)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                        Timeline
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* MODAL: CREATE SHIFT or RECURRING SHIFTS */}
      {(showCreateShiftModal || showRecurringModal) && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={showRecurringModal ? handleRecurringSubmit : handleCreateShiftSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {showRecurringModal ? 'Generate Recurring Shifts' : 'Create Workforce Shift'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowCreateShiftModal(false);
                  setShowRecurringModal(false);
                }}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Shift Title</label>
                <input
                  required
                  value={shiftTitle}
                  onChange={(e) => setShiftTitle(e.target.value)}
                  placeholder="e.g., Night Emergency Physician Duty"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Category</label>
                <select
                  value={shiftCategory}
                  onChange={(e) => handleCategoryChange(e.target.value as WorkforceShiftCategory)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {WORKFORCE_SHIFT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Branch</label>
                <select
                  value={shiftBranchId}
                  onChange={(e) => setShiftBranchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Department</label>
                <input
                  required
                  value={shiftDepartment}
                  onChange={(e) => setShiftDepartment(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  {showRecurringModal ? 'Start Date' : 'Shift Date'}
                </label>
                <input
                  type="date"
                  required
                  value={shiftDate}
                  onChange={(e) => setShiftDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Start Time (HH:mm)</label>
                <input
                  type="time"
                  required
                  value={shiftStartTime}
                  onChange={(e) => setShiftStartTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">End Time (HH:mm)</label>
                <input
                  type="time"
                  required
                  value={shiftEndTime}
                  onChange={(e) => setShiftEndTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              {liveCreateOvernightPreview && (
                <div className="sm:col-span-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] flex items-center justify-between">
                  <span>
                    Duration: <strong>{liveCreateOvernightPreview.durationHours}h</strong>
                  </span>
                  {liveCreateOvernightPreview.isOvernight && (
                    <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                      Overnight shift detected (ends on {addDaysToIsoDate(shiftDate, 1)})
                    </span>
                  )}
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Required Staff Count</label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  required
                  value={shiftRequiredCount}
                  onChange={(e) => setShiftRequiredCount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              {!showRecurringModal ? (
                <div>
                  <label className="block font-semibold mb-1">Initial Status</label>
                  <select
                    value={shiftInitialStatus}
                    onChange={(e) =>
                      setShiftInitialStatus(e.target.value as 'Draft' | 'Pending Approval' | 'Approved')
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Pending Approval">Pending Approval</option>
                    <option value="Approved">Approved</option>
                  </select>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block font-semibold mb-1">Occurrences (1–60)</label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={recOccurrences}
                      onChange={(e) => setRecOccurrences(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Repeat Every (Days)</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={recIntervalDays}
                      onChange={(e) => setRecIntervalDays(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                </>
              )}

              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">
                  Required Verified Credentials (Optional)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {CREDENTIAL_TYPE_OPTIONS.map((ct) => (
                    <label key={ct} className="flex items-center gap-2 text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shiftReqCredentials.includes(ct)}
                        onChange={() => handleToggleReqCredential(ct)}
                      />
                      <span>{ct}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2 flex items-center gap-4">
                {showRecurringModal ? (
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recSkipHolidays}
                      onChange={(e) => setRecSkipHolidays(e.target.checked)}
                    />
                    <span>Skip Branch Holiday Closures</span>
                  </label>
                ) : (
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shiftAllowHolidayOverride}
                      onChange={(e) => setShiftAllowHolidayOverride(e.target.checked)}
                    />
                    <span>Allow Holiday Override (Emergency Cover)</span>
                  </label>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Shift Notes (No Patient PII)</label>
                <textarea
                  rows={2}
                  value={shiftNotes}
                  onChange={(e) => setShiftNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setShowCreateShiftModal(false);
                  setShowRecurringModal(false);
                }}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                {showRecurringModal ? 'Generate Shifts' : 'Create Shift'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ASSIGN OR REASSIGN STAFF (WITH REAL-TIME CONFLICT & CREDENTIAL VALIDATION PREVIEW) */}
      {(assignTargetShift || reassignTarget) && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={reassignTarget ? handleReassignSubmit : handleAssignSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {reassignTarget
                  ? `Reassign ${reassignTarget.shift.shiftCode}`
                  : `Assign Staff to ${assignTargetShift?.shiftCode}`}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setAssignTargetShift(null);
                  setReassignTarget(null);
                }}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <div>
                Shift: <strong>{(assignTargetShift || reassignTarget?.shift)?.title}</strong>
              </div>
              <div>
                Window: {(assignTargetShift || reassignTarget?.shift)?.date}{' '}
                {(assignTargetShift || reassignTarget?.shift)?.startTime}–
                {(assignTargetShift || reassignTarget?.shift)?.endTime}
              </div>
              {reassignTarget && (
                <div>
                  Replacing: <strong>{reassignTarget.fromStaffName}</strong>
                </div>
              )}
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Select Staff Member</label>
                <select
                  required
                  value={selectedStaffForAssign}
                  onChange={(e) => setSelectedStaffForAssign(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="">-- Choose staff member --</option>
                  {staff
                    .filter((m) => m.role !== 'Accountant')
                    .map((m) => (
                      <option key={m.id} value={m.uid || m.id}>
                        {m.name} ({m.role} · {m.department})
                      </option>
                    ))}
                </select>
              </div>

              {assignEligibilityPreview && (
                <div
                  className={`p-3 rounded-lg border text-xs space-y-1 ${
                    assignEligibilityPreview.valid
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                  }`}
                >
                  <div className="font-semibold">
                    {assignEligibilityPreview.valid
                      ? 'Eligibility Verified (No leave, overlap, branch, or credential conflicts)'
                      : 'Eligibility Blocked:'}
                  </div>
                  {assignEligibilityPreview.errors.map((err, i) => (
                    <div key={i}>• {err}</div>
                  ))}
                  {assignEligibilityPreview.warnings.map((w, i) => (
                    <div key={i} className="text-amber-700 dark:text-amber-300">
                      Notice: {w}
                    </div>
                  ))}
                </div>
              )}

              {reassignTarget && (
                <div>
                  <label className="block font-semibold mb-1">Mandatory Reassignment Reason</label>
                  <input
                    required
                    minLength={4}
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                    placeholder="Reason for replacing assigned staff..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setAssignTargetShift(null);
                  setReassignTarget(null);
                }}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={Boolean(assignEligibilityPreview && !assignEligibilityPreview.valid)}
                className="px-4 py-2 rounded-lg bg-teal-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {reassignTarget ? 'Confirm Reassignment' : 'Assign to Shift'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: REMOVE ASSIGNMENT */}
      {removeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleRemoveSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Remove {removeTarget.staffName} from {removeTarget.shift.shiftCode}
            </h2>
            <div className="text-xs">
              <label className="block font-semibold mb-1">Mandatory Removal Reason</label>
              <input
                required
                minLength={4}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Specify operational reason..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRemoveTarget(null)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                Remove Staff
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: AMEND SHIFT */}
      {amendTargetShift && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleAmendSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Record Formal Amendment ({amendTargetShift.shiftCode})
              </h2>
              <button
                type="button"
                onClick={() => setAmendTargetShift(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Title</label>
                <input
                  value={amendTitle}
                  onChange={(e) => setAmendTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Start Time</label>
                <input
                  type="time"
                  value={amendStart}
                  onChange={(e) => setAmendStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">End Time</label>
                <input
                  type="time"
                  value={amendEnd}
                  onChange={(e) => setAmendEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Required Count</label>
                <input
                  type="number"
                  min={1}
                  value={amendReqCount}
                  onChange={(e) => setAmendReqCount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Mandatory Amendment Reason</label>
                <input
                  required
                  minLength={5}
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Formal reason logged in amendment history..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAmendTargetShift(null)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Amendment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: COPY PREVIOUS SCHEDULE */}
      {showCopyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCopyScheduleSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Copy Previous Duty Schedule
            </h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Source Start</label>
                <input
                  type="date"
                  required
                  value={copySourceStart}
                  onChange={(e) => setCopySourceStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Source End</label>
                <input
                  type="date"
                  required
                  value={copySourceEnd}
                  onChange={(e) => setCopySourceEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Target Start Date</label>
                <input
                  type="date"
                  required
                  value={copyTargetStart}
                  onChange={(e) => setCopyTargetStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <label className="col-span-2 flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={copyPreserveStaff}
                  onChange={(e) => setCopyPreserveStaff(e.target.checked)}
                />
                <span>Preserve eligible staff assignments (conflicts automatically skipped)</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCopyModal(false)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Copy Shifts
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: PUBLISH IMMUTABLE ROSTER */}
      {showPublishModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handlePublishRosterSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Publish Immutable Duty Roster Snapshot
            </h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Branch</label>
                <select
                  value={pubBranchId}
                  onChange={(e) => setPubBranchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Period Start</label>
                <input
                  type="date"
                  required
                  value={pubStart}
                  onChange={(e) => setPubStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Period End</label>
                <input
                  type="date"
                  required
                  value={pubEnd}
                  onChange={(e) => setPubEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <label className="col-span-2 flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pubAutoApprove}
                  onChange={(e) => setPubAutoApprove(e.target.checked)}
                />
                <span>Approve any Draft/Pending shifts in range while publishing</span>
              </label>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Publication Notes</label>
                <input
                  value={pubNotes}
                  onChange={(e) => setPubNotes(e.target.value)}
                  placeholder="Optional roster notes..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Publish Roster Snapshot
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CONFIGURE COVERAGE TARGET */}
      {showCoverageModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCoverageTargetSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Configure Clinic-Defined Staffing Target
            </h2>
            <p className="text-[11px] text-slate-500">
              {WORKFORCE_SCHEDULING_DISCLOSURES.clinicDefinedTargetsNotice}
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Branch</label>
                <select
                  value={covBranchId}
                  onChange={(e) => setCovBranchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Indicator Group</label>
                <select
                  value={covIndicatorGroup}
                  onChange={(e) => setCovIndicatorGroup(e.target.value as WorkforceCoverageDepartment)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {COVERAGE_INDICATOR_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Department Name</label>
                <input
                  required
                  value={covDepartment}
                  onChange={(e) => setCovDepartment(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Min Staff / Shift</label>
                <input
                  type="number"
                  min={1}
                  value={covMinPerShift}
                  onChange={(e) => setCovMinPerShift(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Daily Staff Target</label>
                <input
                  type="number"
                  min={1}
                  value={covDailyCount}
                  onChange={(e) => setCovDailyCount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCoverageModal(false)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Target
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CREATE SWAP / REPLACEMENT REQUEST */}
      {showSwapModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSwapSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Submit Shift Swap or Replacement Request
            </h2>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Request Type</label>
                <select
                  value={swapType}
                  onChange={(e) => setSwapType(e.target.value as ShiftSwapRequestType)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="Replacement Request">Replacement Request</option>
                  <option value="Shift Swap">Shift Swap (Mutual Exchange)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Source Shift</label>
                <select
                  required
                  value={swapSourceShiftId}
                  onChange={(e) => setSwapSourceShiftId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="">-- Select assigned shift --</option>
                  {workforceShifts
                    .filter((s) => s.assignments.some((a) => a.status === 'Assigned'))
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.shiftCode} · {s.date} ({s.startTime}–{s.endTime}) · {s.title}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Counterpart / Replacement Staff</label>
                <select
                  required
                  value={swapTargetStaffUid}
                  onChange={(e) => setSwapTargetStaffUid(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="">-- Choose staff member --</option>
                  {staff
                    .filter((m) => m.employmentStatus === 'Active' && m.role !== 'Accountant')
                    .map((m) => (
                      <option key={m.id} value={m.uid || m.id}>
                        {m.name} ({m.role} · {m.department})
                      </option>
                    ))}
                </select>
              </div>
              {swapType === 'Shift Swap' && (
                <div>
                  <label className="block font-semibold mb-1">Target Shift (Counterpart&apos;s Shift)</label>
                  <select
                    required
                    value={swapTargetShiftId}
                    onChange={(e) => setSwapTargetShiftId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="">-- Select target shift --</option>
                    {workforceShifts
                      .filter(
                        (s) =>
                          s.id !== swapSourceShiftId &&
                          s.assignments.some(
                            (a) => a.status === 'Assigned' && a.staffUid === swapTargetStaffUid
                          )
                      )
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.shiftCode} · {s.date} ({s.startTime}–{s.endTime})
                        </option>
                      ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Reason</label>
                <textarea
                  required
                  minLength={4}
                  rows={2}
                  value={swapReason}
                  onChange={(e) => setSwapReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSwapModal(false)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                Submit Request
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: REJECT SWAP */}
      {rejectSwapTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await reviewShiftSwapRequest({
                  swapId: rejectSwapTarget.id,
                  approved: false,
                  rejectionReason: swapRejectReason,
                });
                setRejectSwapTarget(null);
                notifyResult('success', `Rejected ${rejectSwapTarget.swapCode}.`);
              } catch (err) {
                notifyResult('error', err instanceof Error ? err.message : 'Error');
              }
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Reject {rejectSwapTarget.swapCode}
            </h2>
            <input
              required
              minLength={4}
              value={swapRejectReason}
              onChange={(e) => setSwapRejectReason(e.target.value)}
              placeholder="Mandatory rejection reason..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectSwapTarget(null)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DRAWER / MODAL: SHIFT AMENDMENT HISTORY */}
      {historyTargetShift && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Amendment & Audit History — {historyTargetShift.shiftCode}
              </h2>
              <button
                type="button"
                onClick={() => setHistoryTargetShift(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              {historyTargetShift.amendmentHistory.map((h) => (
                <div
                  key={h.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>
                      {h.action} (v{h.rosterVersion})
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {h.timestamp.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{h.details}</div>
                  <div className="text-[11px] text-slate-500">
                    Actor: {h.actorName} ({h.actorRole})
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: IMMUTABLE ROSTER SNAPSHOT VIEWER */}
      {snapshotViewerRoster && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Immutable Roster Snapshot: {snapshotViewerRoster.rosterCode} (v
                {snapshotViewerRoster.versionNumber})
              </h2>
              <button
                type="button"
                onClick={() => setSnapshotViewerRoster(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-500">
              Published {snapshotViewerRoster.publishedAt.slice(0, 16).replace('T', ' ')} by{' '}
              {snapshotViewerRoster.publishedByName} · Branch:{' '}
              {branchNameById(snapshotViewerRoster.branchId)}
            </div>
            <div className="space-y-2">
              {snapshotViewerRoster.shiftsSnapshot.map((ss) => (
                <div
                  key={ss.shiftId}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {ss.shiftCode} · {ss.title}
                    </div>
                    <div className="text-slate-500 tabular-nums">
                      {ss.date} · {ss.startTime}–{ss.endTime}
                      {ss.isOvernight ? ' +1d' : ''} · {ss.department}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-medium text-slate-700 dark:text-slate-200">
                      {ss.assignedStaffNames.length > 0
                        ? ss.assignedStaffNames.join(', ')
                        : 'Unfilled'}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {ss.assignedStaffUids.length}/{ss.requiredStaffCount} filled
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SWAP TIMELINE */}
      {swapHistoryViewer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Swap Timeline — {swapHistoryViewer.swapCode}
              </h2>
              <button
                type="button"
                onClick={() => setSwapHistoryViewer(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              {swapHistoryViewer.history.map((h) => (
                <div
                  key={h.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>
                      {h.action} ({h.newStatus})
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {h.timestamp.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  {h.notes && <div className="text-slate-600 dark:text-slate-300">{h.notes}</div>}
                  <div className="text-[11px] text-slate-500">
                    Actor: {h.actorName} ({h.actorRole})
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
