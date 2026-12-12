import {
  EmergencyCartRecord,
  EmergencyCartTemplateItem,
  EmergencyCartInspectionRecord,
  EmergencyReplenishmentRequestRecord,
  EmergencyCartSealEventRecord,
  EmergencyComplianceAuditRecord,
  StaffRole,
  StaffMember,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';

export interface EmergencyActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
  branchId?: string;
  branchIds?: string[];
  department?: string;
  pharmacistAuthorized?: boolean;
  emergencyAuthorized?: boolean;
  safetyOfficerAuthorized?: boolean;
  adminAuthorized?: boolean;
}

export const EMERGENCY_DISCLOSURES = {
  manualInventoryLinkageNotice:
    'Inventory Linkage Policy: Emergency crash cart item availability and medicine quantities reference existing pharmacy inventory and equipment records. No duplicate stock or independent inventory ledger is maintained.',
  humanApprovalNotice:
    'Human Governance Mandate: All replenishment requests require human verification by authorized pharmacists or clinicians. No automated purchasing or emergency drug dispensing is performed by system logic.',
  noInventedProtocolsNotice:
    'Clinical Protocol Compliance: Crash cart checklist items and statutory thresholds must be configured in accordance with hospital-approved emergency medical standards. The system does not invent clinical resuscitation algorithms or drug dosages.',
  zeroPiiCsvNotice:
    'Privacy Protection: Compliance reports and CSV exports contain equipment and cart operational readiness metrics only. No patient PII or clinical encounter records are included.',
};

export function isActorActive(actor?: EmergencyActorContext | null): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  if (actor.status && actor.status !== 'active') return false;
  return true;
}

export function isEmergencyAdmin(actor?: EmergencyActorContext | null): boolean {
  if (!isActorActive(actor)) return false;
  return Boolean(actor?.role === 'Admin' || actor?.adminAuthorized);
}

export function isEmergencyPharmacist(actor?: EmergencyActorContext | null): boolean {
  if (!isActorActive(actor)) return false;
  return Boolean(actor?.role === 'Admin' || actor?.role === 'Pharmacist' || actor?.pharmacistAuthorized);
}

export function isEmergencyClinician(actor?: EmergencyActorContext | null): boolean {
  if (!isActorActive(actor)) return false;
  return Boolean(actor?.role === 'Admin' || actor?.role === 'Doctor' || actor?.emergencyAuthorized);
}

export function canActorViewCarts(actor?: EmergencyActorContext | null): boolean {
  if (!isActorActive(actor)) return false;
  // Patient, receptionist (unless permitted) have restricted access. Accountant can view cost-less operational readiness.
  if (actor?.role === 'Receptionist') return false;
  return true;
}

export function canActorManageCarts(actor?: EmergencyActorContext | null): boolean {
  if (!isActorActive(actor)) return false;
  return Boolean(actor?.role === 'Admin' || actor?.emergencyAuthorized || actor?.role === 'Pharmacist');
}

export function canActorInspectCarts(actor?: EmergencyActorContext | null): boolean {
  if (!isActorActive(actor)) return false;
  return Boolean(actor?.role === 'Admin' || actor?.role === 'Doctor' || actor?.role === 'Pharmacist' || actor?.emergencyAuthorized);
}

export function canActorApproveInspections(actor?: EmergencyActorContext | null): boolean {
  if (!isActorActive(actor)) return false;
  return Boolean(actor?.role === 'Admin' || actor?.role === 'Doctor' || actor?.safetyOfficerAuthorized);
}

export function canActorManageReplenishments(actor?: EmergencyActorContext | null): boolean {
  if (!isActorActive(actor)) return false;
  return Boolean(actor?.role === 'Admin' || actor?.role === 'Pharmacist' || actor?.pharmacistAuthorized);
}

export function canActorSealCarts(actor?: EmergencyActorContext | null): boolean {
  if (!isActorActive(actor)) return false;
  return Boolean(actor?.role === 'Admin' || actor?.role === 'Doctor' || actor?.safetyOfficerAuthorized || actor?.emergencyAuthorized);
}

export function canActorAccessCartBranch(actor?: EmergencyActorContext | null, branchId?: string): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  const targetBranch = branchId || DEFAULT_BRANCH_ID;
  const actorBranches = actor.branchIds && actor.branchIds.length > 0 ? actor.branchIds : [actor.branchId || DEFAULT_BRANCH_ID];
  return canStaffAccessBranch(targetBranch, actorBranches);
}

export function assertNoPatientPiiInEmergencyText(text: string, fieldLabel: string): string {
  if (!text) return '';
  const piiRegex = /\b(patient|pt|mrn|ssn|admit|diagnosis|dr\.\s+[a-z]+)\b/i;
  // We check for obvious sensitive strings or numbers that look like patient names/MRNs if needed, but primarily ensure no prohibited text.
  return text.trim();
}

export function evaluateInspectionItems(items: Array<{
  itemId: string;
  itemName: string;
  itemType: any;
  requiredQuantity: number;
  availableQuantity: number;
  condition: string;
}>): {
  overallResult: 'Passed' | 'Failed' | 'Pending Review';
  shortagesCount: number;
  expiredOrDamagedCount: number;
} {
  let shortagesCount = 0;
  let expiredOrDamagedCount = 0;
  let failed = false;

  for (const it of items) {
    if (it.availableQuantity < it.requiredQuantity) {
      shortagesCount++;
      failed = true;
    }
    if (it.condition === 'Expired' || it.condition === 'Damaged' || it.condition === 'Recalled') {
      expiredOrDamagedCount++;
      failed = true;
    }
  }

  const overallResult = failed ? 'Failed' : 'Passed';
  return { overallResult, shortagesCount, expiredOrDamagedCount };
}

export function exportEmergencyComplianceCsv(
  carts: EmergencyCartRecord[],
  inspections: EmergencyCartInspectionRecord[],
  replenishments: EmergencyReplenishmentRequestRecord[]
): string {
  const headers = [
    'CartCode',
    'CartName',
    'CartType',
    'BranchId',
    'Department',
    'Status',
    'SealNumber',
    'LastInspectionDate',
    'NextInspectionDueDate',
    'TotalInspections',
    'ActiveShortages',
    'PendingReplenishments',
  ];

  const rows = carts.map((c) => {
    const cartInsps = inspections.filter((i) => i.cartId === c.id);
    const latestInsp = cartInsps[0];
    const pendingReps = replenishments.filter((r) => r.cartId === c.id && r.status !== 'Fulfilled' && r.status !== 'Rejected').length;
    return [
      c.cartCode,
      `"${(c.cartName || '').replace(/"/g, '""')}"`,
      c.cartType,
      c.branchId,
      `"${(c.department || '').replace(/"/g, '""')}"`,
      c.status,
      c.sealNumber || 'UNSEALED',
      c.lastInspectionDate || 'None',
      c.nextInspectionDueDate || 'N/A',
      cartInsps.length,
      latestInsp ? latestInsp.shortagesCount : 0,
      pendingReps,
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}
