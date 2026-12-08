import {
  ClinicModuleId,
  PermissionAction,
  RoleModulePermissions,
  RolePermissionsMatrix,
  StaffMember,
  StaffRole,
  UserProfile,
} from '../types/clinic';
import { CLINIC_MODULES, hasModulePermission } from './permissions';

export const PRIMARY_ADMIN_LOCKED_EMAIL = 'nitesh933438@gmail.com';

export function countActiveAdmins(
  staffList: StaffMember[],
  userProfiles: UserProfile[] = []
): number {
  const adminKeys = new Set<string>();
  for (const s of staffList) {
    if (s.role === 'Admin' && s.employmentStatus === 'Active') {
      adminKeys.add((s.email || s.id).toLowerCase());
    }
  }
  for (const u of userProfiles) {
    if (u.role === 'Admin' && u.status === 'active') {
      adminKeys.add((u.email || u.uid).toLowerCase());
    }
  }
  return adminKeys.size;
}

export function assertAdminActor(
  actorRole: StaffRole | undefined,
  matrix?: RolePermissionsMatrix
): void {
  if (actorRole !== 'Admin') {
    throw new Error('Access denied: only an active Clinic Admin can perform this administrative action.');
  }
  if (matrix && !hasModulePermission(matrix, actorRole, 'staffRoles', 'manage')) {
    throw new Error('Access denied: missing staffRoles.manage permission.');
  }
}

export function assertNotLastAdminLoss(params: {
  targetEmail: string;
  currentRole: StaffRole;
  currentIsActive: boolean;
  nextRole: StaffRole;
  nextIsActive: boolean;
  staffList: StaffMember[];
  userProfiles?: UserProfile[];
}): void {
  const {
    targetEmail,
    currentRole,
    currentIsActive,
    nextRole,
    nextIsActive,
    staffList,
    userProfiles = [],
  } = params;

  const isLosingAdmin = currentRole === 'Admin' && currentIsActive && (nextRole !== 'Admin' || !nextIsActive);
  if (!isLosingAdmin) return;

  if (targetEmail.trim().toLowerCase() === PRIMARY_ADMIN_LOCKED_EMAIL.toLowerCase()) {
    throw new Error(
      `Protected Primary Admin (${PRIMARY_ADMIN_LOCKED_EMAIL}) cannot be demoted or deactivated.`
    );
  }

  const remainingAdmins = countActiveAdmins(staffList, userProfiles);
  if (remainingAdmins <= 1) {
    throw new Error(
      'Last Active Admin Protection: at least one active Admin must remain enabled in the clinic.'
    );
  }
}

export function assertNoSelfDeactivation(
  actorUid: string | undefined,
  actorEmail: string | undefined,
  targetUid: string | undefined,
  targetEmail: string | undefined
): void {
  if (actorUid && targetUid && actorUid === targetUid) {
    throw new Error('Security guard: you cannot deactivate or suspend your own active session account.');
  }
  if (actorEmail && targetEmail && actorEmail.toLowerCase() === targetEmail.toLowerCase()) {
    throw new Error('Security guard: you cannot deactivate or suspend your own active staff profile.');
  }
}

export function sanitizeAdminPermissionsFloor(
  targetRole: StaffRole,
  modules: RoleModulePermissions
): RoleModulePermissions {
  if (targetRole !== 'Admin') return modules;
  return {
    ...modules,
    staffRoles: { ...modules.staffRoles, view: true, manage: true, approve: true },
    auditLogs: { ...modules.auditLogs, view: true, export: true },
    settings: { ...modules.settings, view: true, edit: true, manage: true },
  };
}

export function summarizePermissionChanges(
  before: RoleModulePermissions,
  after: RoleModulePermissions
): string[] {
  const diffs: string[] = [];
  for (const mod of CLINIC_MODULES) {
    for (const action of mod.supportedActions) {
      const prevVal = Boolean(before[mod.id]?.[action]);
      const nextVal = Boolean(after[mod.id]?.[action]);
      if (prevVal !== nextVal) {
        diffs.push(`${mod.id}.${action}: ${prevVal ? 'ON' : 'OFF'}->${nextVal ? 'ON' : 'OFF'}`);
      }
    }
  }
  return diffs;
}

export function canUserPerformAction(
  matrix: RolePermissionsMatrix,
  role: StaffRole | undefined,
  status: string | undefined,
  module: ClinicModuleId,
  action: PermissionAction = 'view'
): boolean {
  if (!role || status !== 'active') return false;
  return hasModulePermission(matrix, role, module, action);
}
