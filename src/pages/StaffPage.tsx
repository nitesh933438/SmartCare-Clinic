import React, { useState, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { EmploymentStatus, StaffMember, StaffRole } from '../types/clinic';
import { STAFF_ROLES } from '../lib/permissions';
import { StaffFormModal } from '../components/staff/StaffFormModal';
import { StaffDetailModal } from '../components/staff/StaffDetailModal';
import { StaffInviteModal } from '../components/staff/StaffInviteModal';
import { PermissionMatrixTab } from '../components/staff/PermissionMatrixTab';
import { AttendanceTab } from '../components/staff/AttendanceTab';
import { DutySchedulingTab } from '../components/staff/DutySchedulingTab';
import { LeaveManagementTab } from '../components/staff/LeaveManagementTab';
import { summarizeStaffProfileCredentials } from '../lib/staffCredentials';
import {
  Users,
  UserPlus,
  Send,
  Shield,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  UserCheck,
  UserX,
  Phone,
  Mail,
  Eye,
  Edit3,
  Copy,
  AlertCircle,
  Activity,
  Calendar,
  Coffee,
  BadgeCheck,
} from 'lucide-react';

type StaffTab = 'overview' | 'attendance' | 'schedules' | 'leaves' | 'directory' | 'invitations' | 'permissions';

export const StaffPage: React.FC = () => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const {
    staff,
    staffUsers,
    staffInvitations,
    leaveRequests,
    staffCredentials,
    rolePermissions,
    auditLogs,
    canPerform,
    addStaffMember,
    updateStaffMember,
    deactivateStaffMember,
    reactivateStaffMember,
    inviteStaffMember,
    revokeStaffInvitation,
    authorizePendingUser,
    updateRolePermissions,
  } = useData();

  const isAdmin = currentUser?.role === 'Admin';
  const canCreateStaff = canPerform('staffRoles', 'create');
  const canManageStaff = canPerform('staffRoles', 'manage') && isAdmin;
  const canApproveStaff = canPerform('staffRoles', 'approve') && isAdmin;
  const canViewCredentialRegistry = canPerform('staffCredentials', 'view');
  const isConfidentialCredentialViewer =
    isAdmin || currentUser?.role === 'Doctor' || currentUser?.role === 'Pharmacist';

  const [activeTab, setActiveTab] = useState<StaffTab>('overview');
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | StaffRole>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | EmploymentStatus>('All');

  // Modals
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [viewingStaff, setViewingStaff] = useState<StaffMember | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);

  // Pending approvals state
  const [approvalRoles, setApprovalRoles] = useState<Record<string, StaffRole>>({});
  const [approvalMessage, setApprovalMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const pendingUsers = useMemo(
    () => staffUsers.filter((u) => u.status === 'pending'),
    [staffUsers]
  );

  const activeStaff = useMemo(
    () => staff.filter((s) => s.employmentStatus === 'Active'),
    [staff]
  );
  const inactiveStaff = useMemo(
    () => staff.filter((s) => s.employmentStatus === 'Inactive'),
    [staff]
  );

  const pendingInvitationsCount = useMemo(
    () =>
      staffInvitations.filter(
        (i) => i.status === 'Invited (Awaiting Sign-Up)' || i.status === 'Pending Approval'
      ).length,
    [staffInvitations]
  );

  const pendingLeavesCount = useMemo(
    () => leaveRequests.filter((l) => l.status === 'Pending').length,
    [leaveRequests]
  );

  const roleBreakdown = useMemo(() => {
    const counts: Record<StaffRole, number> = {
      Admin: 0,
      Doctor: 0,
      Receptionist: 0,
      Pharmacist: 0,
      Accountant: 0,
    };
    for (const m of activeStaff) {
      counts[m.role] = (counts[m.role] || 0) + 1;
    }
    return counts;
  }, [activeStaff]);

  const filteredStaff = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return staff.filter((m) => {
      if (roleFilter !== 'All' && m.role !== roleFilter) return false;
      if (statusFilter !== 'All' && m.employmentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.employeeId.toLowerCase().includes(q) ||
        m.designation.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q)
      );
    });
  }, [staff, searchTerm, roleFilter, statusFilter]);

  const recentAdminActivity = useMemo(
    () =>
      auditLogs
        .filter((l) => l.module === 'Staff & Roles' || l.module === 'Security' || l.module === 'Settings')
        .slice(0, 8),
    [auditLogs]
  );

  const recentPermissionChanges = useMemo(
    () =>
      auditLogs
        .filter((l) => ['PERMISSION_CHANGED', 'ROLE_ASSIGNED', 'STAFF_APPROVED'].includes(l.action))
        .slice(0, 6),
    [auditLogs]
  );

  const handleSaveStaff = async (
    data: Omit<StaffMember, 'id' | 'employeeId' | 'createdAt' | 'updatedAt'> & {
      employeeId?: string;
    },
    editingId?: string
  ) => {
    if (editingId) {
      await updateStaffMember(editingId, data);
    } else {
      await addStaffMember(data);
    }
  };

  const handleAuthorizeUser = async (
    uid: string,
    defaultRole: StaffRole,
    decision: 'active' | 'rejected'
  ) => {
    setApprovalMessage(null);
    const chosenRole = approvalRoles[uid] || defaultRole;
    try {
      await authorizePendingUser(
        uid,
        chosenRole,
        decision,
        decision === 'active'
          ? `Approved by ${currentUser?.name} as ${chosenRole}`
          : `Rejected by ${currentUser?.name}`
      );
      setApprovalMessage({
        type: 'success',
        text:
          decision === 'active'
            ? `User authorized with role '${chosenRole}' and added to active staff directory.`
            : 'Pending staff request was rejected and logged.',
      });
    } catch (err: any) {
      setApprovalMessage({
        type: 'error',
        text: err?.message || 'Unable to process authorization decision.',
      });
    }
  };

  const handleCopyInvite = async (code: string, email: string, intendedRole: StaffRole) => {
    try {
      await navigator.clipboard.writeText(
        `SmartCare Clinic Invite Code: ${code} | Email: ${email} | Intended Role: ${intendedRole}`
      );
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.nav.staffRoles}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Staff Directory, Onboarding Authorizations, Fine-Grained Role Permissions & Governance
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowInviteModal(true)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-500 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-teal-600" />
              <span>Invite Staff</span>
            </button>

            {canCreateStaff && (
              <button
                type="button"
                onClick={() => {
                  setEditingStaff(null);
                  setShowFormModal(true);
                }}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Staff Profile</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Staff Overview
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('attendance')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'attendance'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Daily Attendance</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('schedules')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'schedules'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Duty Schedules</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('leaves')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'leaves'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Coffee className="w-3.5 h-3.5" />
          <span>Leave Management</span>
          {pendingLeavesCount > 0 && (
            <span className="px-1.5 py-0.2 text-[10px] rounded bg-rose-500 text-white font-bold">
              {pendingLeavesCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('directory')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'directory'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Staff Directory ({staff.length})
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('invitations')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'invitations'
                ? 'bg-slate-900 dark:bg-teal-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <span>Invitations & Approvals</span>
            {pendingUsers.length + pendingInvitationsCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-500 text-white font-bold">
                {pendingUsers.length + pendingInvitationsCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('permissions')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'permissions'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Roles & Permissions Matrix
        </button>
      </div>

      {/* TAB 1: STAFF OVERVIEW DASHBOARD */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Active Staff Members</span>
                <UserCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {activeStaff.length}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Authorized across {STAFF_ROLES.length} clinic roles
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Doctors & Pharmacists</span>
                <Users className="w-4 h-4 text-teal-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {roleBreakdown.Doctor + roleBreakdown.Pharmacist}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {roleBreakdown.Doctor} Doctors · {roleBreakdown.Pharmacist} Pharmacists
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{isAdmin ? 'Pending Approvals & Invites' : 'Front Desk & Finance'}</span>
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {isAdmin
                  ? pendingUsers.length + pendingInvitationsCount
                  : roleBreakdown.Receptionist + roleBreakdown.Accountant}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {isAdmin
                  ? `${pendingUsers.length} sign-ups · ${pendingInvitationsCount} open invites`
                  : `${roleBreakdown.Receptionist} Reception · ${roleBreakdown.Accountant} Accounts`}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Inactive / Archived Staff</span>
                <UserX className="w-4 h-4 text-rose-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {inactiveStaff.length}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Deactivated profiles preserved for audit history
              </p>
            </div>
          </div>

          {/* Role Distribution Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Active Staff Breakdown by Role
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {STAFF_ROLES.map((roleName) => (
                <div
                  key={roleName}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80"
                >
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                    {roleName}
                  </div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {roleBreakdown[roleName] || 0}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Admin-only Administrative Activity & Permission Change Feed */}
          {isAdmin ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-teal-600" />
                  <span>Recent Administrative Activity</span>
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {recentAdminActivity.length === 0 ? (
                    <p className="text-slate-400 py-3">No recent administrative events.</p>
                  ) : (
                    recentAdminActivity.map((log) => (
                      <div key={log.id} className="py-2.5 flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {log.action}
                          </span>
                          <p className="text-slate-600 dark:text-slate-300 mt-1">{log.details}</p>
                        </div>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">
                          {log.timestamp}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-teal-600" />
                  <span>Permission & Role Change History</span>
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {recentPermissionChanges.length === 0 ? (
                    <p className="text-slate-400 py-3">No recent permission updates.</p>
                  ) : (
                    recentPermissionChanges.map((log) => (
                      <div key={log.id} className="py-2.5 flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300">
                            {log.action}
                          </span>
                          <p className="text-slate-600 dark:text-slate-300 mt-1">{log.details}</p>
                        </div>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">
                          {log.timestamp}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              Administrative activity logs and pending invitation queues are restricted to Clinic Admins.
            </div>
          )}
        </div>
      )}

      {/* TAB 2: STAFF DIRECTORY */}
      {activeTab === 'directory' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by Employee ID, name, email, designation or department..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'All' | StaffRole)}
              className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="All">All Roles</option>
              {STAFF_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by employment status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | EmploymentStatus)}
              className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Pending">Pending</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredStaff.map((member) => {
              const canViewMemberNumbers =
                isConfidentialCredentialViewer || (currentUser?.id && member.uid === currentUser.id);
              const credSummary =
                canViewCredentialRegistry || canViewMemberNumbers
                  ? summarizeStaffProfileCredentials(member.uid, staffCredentials)
                  : null;
              return (
              <div
                key={member.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {member.photoURL ? (
                        <img
                          src={member.photoURL}
                          alt={member.name}
                          loading="lazy"
                          decoding="async"
                          className="w-10 h-10 rounded-xl object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-teal-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                          {member.name.charAt(0)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                          {member.name}
                        </h3>
                        <p className="text-[11px] font-mono text-slate-400">{member.employeeId}</p>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded shrink-0 ${
                        member.employmentStatus === 'Active'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                      }`}
                    >
                      {member.employmentStatus}
                    </span>
                  </div>

                  <div className="mt-3">
                    <span className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                      {member.role} · {member.designation}
                    </span>
                    <p className="text-[11px] text-slate-500 mt-0.5">{member.department}</p>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <div className="flex items-center gap-1.5 truncate">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{member.email}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{member.phone}</span>
                    </div>
                    {member.licenseNumber && canViewMemberNumbers && (
                      <div className="text-[11px] text-slate-400 font-mono">
                        Reg: {member.licenseNumber}
                      </div>
                    )}
                  </div>

                  {credSummary && credSummary.total > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                        <BadgeCheck className="w-3 h-3 text-teal-600" />
                        <span>Credential Registry ({credSummary.total})</span>
                      </div>
                      <div className="flex flex-wrap gap-1 text-[10px] font-semibold">
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                          {credSummary.verifiedCount} Verified
                        </span>
                        {credSummary.pendingCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                            {credSummary.pendingCount} Pending
                          </span>
                        )}
                        {credSummary.upcomingRenewalCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
                            {credSummary.upcomingRenewalCount} Renewal Due
                          </span>
                        )}
                        {credSummary.expiredCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                            {credSummary.expiredCount} Expired
                          </span>
                        )}
                        {credSummary.suspendedOrRestrictedCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-200">
                            {credSummary.suspendedOrRestrictedCount} Restricted
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-[10px] text-slate-400 font-mono">
                    Joined {member.joiningDate}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setViewingStaff(member)}
                      className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Details</span>
                    </button>

                    {canManageStaff && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStaff(member);
                          setShowFormModal(true);
                        }}
                        className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: INVITATIONS & PENDING USER AUTHORIZATIONS (ADMIN ONLY) */}
      {activeTab === 'invitations' && isAdmin && (
        <div className="space-y-6">
          {approvalMessage && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                approvalMessage.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              }`}
            >
              {approvalMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{approvalMessage.text}</span>
            </div>
          )}

          {/* Pending Firebase Sign-Ups */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Pending Firebase Account Authorizations ({pendingUsers.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Staff accounts created via Google Sign-In or Registration stay pending until explicitly authorized.
                </p>
              </div>
            </div>

            {pendingUsers.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                No pending Firebase staff accounts awaiting approval.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {pendingUsers.map((u) => {
                  const selectedRole = approvalRoles[u.uid] || u.role;
                  return (
                    <div
                      key={u.uid}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{u.name}</div>
                        <div className="text-slate-500">{u.email}</div>
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          UID: {u.uid} · Requested Role: {u.role}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Assign role for ${u.email}`}
                          value={selectedRole}
                          onChange={(e) =>
                            setApprovalRoles((prev) => ({
                              ...prev,
                              [u.uid]: e.target.value as StaffRole,
                            }))
                          }
                          className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                        >
                          {STAFF_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>

                        {canApproveStaff && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAuthorizeUser(u.uid, u.role, 'active')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Authorize</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAuthorizeUser(u.uid, u.role, 'rejected')}
                              className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Staff Invitations Ledger */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Staff Onboarding Invitations ({staffInvitations.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Admin-assisted onboarding codes; invited staff must still authenticate and receive final Admin approval.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInviteModal(true)}
                className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>New Invite</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                    <th className="py-2.5 px-4">Invite Code</th>
                    <th className="py-2.5 px-4">Staff Member</th>
                    <th className="py-2.5 px-4">Intended Role</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {staffInvitations.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 dark:text-white">
                        {inv.inviteCode}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {inv.name}
                        </div>
                        <div className="text-[11px] text-slate-500">{inv.email}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="font-medium text-teal-600 dark:text-teal-400">
                          {inv.intendedRole}
                        </span>
                        <div className="text-[11px] text-slate-400">{inv.department}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                            inv.status === 'Activated'
                              ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                              : inv.status === 'Revoked'
                              ? 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyInvite(inv.inviteCode, inv.email, inv.intendedRole)
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:border-teal-500 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedCode === inv.inviteCode ? 'Copied' : 'Copy'}</span>
                        </button>
                        {inv.status !== 'Revoked' && inv.status !== 'Activated' && (
                          <button
                            type="button"
                            onClick={() => revokeStaffInvitation(inv.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-[11px] cursor-pointer"
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: FINE-GRAINED ROLE PERMISSIONS MATRIX */}
      {activeTab === 'permissions' && (
        <PermissionMatrixTab
          rolePermissions={rolePermissions}
          canManagePermissions={canManageStaff}
          auditLogs={auditLogs}
          onSaveRolePermissions={updateRolePermissions}
        />
      )}

      {/* TAB 5: STAFF ATTENDANCE */}
      {activeTab === 'attendance' && <AttendanceTab />}

      {/* TAB 6: STAFF DUTY SCHEDULING */}
      {activeTab === 'schedules' && <DutySchedulingTab />}

      {/* TAB 7: STAFF LEAVE MANAGEMENT */}
      {activeTab === 'leaves' && <LeaveManagementTab />}

      {/* MODALS */}
      <StaffFormModal
        isOpen={showFormModal}
        initialStaff={editingStaff}
        onClose={() => {
          setShowFormModal(false);
          setEditingStaff(null);
        }}
        onSave={handleSaveStaff}
      />

      <StaffDetailModal
        member={viewingStaff}
        auditLogs={auditLogs}
        staffCredentials={staffCredentials}
        canManage={canManageStaff}
        canViewCredentialRegistry={canViewCredentialRegistry}
        canViewConfidentialDetails={
          isConfidentialCredentialViewer ||
          Boolean(viewingStaff?.uid && currentUser?.id && viewingStaff.uid === currentUser.id)
        }
        onClose={() => setViewingStaff(null)}
        onEdit={(member) => {
          setEditingStaff(member);
          setShowFormModal(true);
        }}
        onDeactivate={deactivateStaffMember}
        onReactivate={reactivateStaffMember}
      />

      <StaffInviteModal
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        onInvite={inviteStaffMember}
      />
    </div>
  );
};
