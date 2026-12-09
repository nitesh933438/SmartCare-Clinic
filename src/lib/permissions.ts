import {
  ClinicModuleId,
  ModulePermissionSet,
  PermissionAction,
  RoleModulePermissions,
  RolePermissionsMatrix,
  StaffRole,
} from '../types/clinic';

export const STAFF_ROLES: StaffRole[] = [
  'Admin',
  'Doctor',
  'Receptionist',
  'Pharmacist',
  'Accountant',
];

export const PERMISSION_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'approve',
  'cancel',
  'export',
  'manage',
];

export const CLINIC_MODULES: Array<{
  id: ClinicModuleId;
  label: string;
  supportedActions: PermissionAction[];
}> = [
  { id: 'dashboard', label: 'Dashboard', supportedActions: ['view'] },
  { id: 'patients', label: 'Patients', supportedActions: ['view', 'create', 'edit', 'export'] },
  { id: 'appointments', label: 'Appointments', supportedActions: ['view', 'create', 'edit', 'cancel'] },
  { id: 'consultations', label: 'Consultations', supportedActions: ['view', 'create', 'edit'] },
  { id: 'prescriptions', label: 'Prescriptions', supportedActions: ['view', 'create', 'approve', 'cancel', 'export'] },
  { id: 'laboratory', label: 'Laboratory', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'radiology', label: 'Radiology & Imaging', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'telemedicine', label: 'Telemedicine & Virtual Care', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'referrals', label: 'Clinical Referrals', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'pharmacy', label: 'Pharmacy', supportedActions: ['view', 'create', 'edit', 'approve'] },
  { id: 'medicineInventory', label: 'Inventory', supportedActions: ['view', 'create', 'edit', 'approve', 'export'] },
  { id: 'salesBilling', label: 'Billing', supportedActions: ['view', 'create', 'approve', 'cancel', 'export'] },
  { id: 'purchases', label: 'Purchases', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel'] },
  { id: 'suppliers', label: 'Suppliers', supportedActions: ['view', 'create', 'edit', 'manage'] },
  { id: 'expenses', label: 'Expenses', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'reports', label: 'Reports', supportedActions: ['view', 'export'] },
  { id: 'staffRoles', label: 'Staff & Roles', supportedActions: ['view', 'create', 'edit', 'approve', 'manage'] },
  { id: 'auditLogs', label: 'Audit Logs', supportedActions: ['view', 'export'] },
  { id: 'settings', label: 'Settings', supportedActions: ['view', 'edit', 'manage'] },
  { id: 'carePlans', label: 'Clinical Care Plans', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'procedures', label: 'Clinical Procedures', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'vaccinations', label: 'Vaccination & Immunization', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'serviceQuality', label: 'Feedback & Service Quality', supportedActions: ['view', 'create', 'edit', 'approve', 'export', 'manage'] },
  { id: 'medicalCertificates', label: 'Medical Certificates', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'externalRecords', label: 'External Records & History', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'allergiesAdr', label: 'Allergies & Adverse Drug Reactions (ADR)', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'chronicDisease', label: 'Chronic Disease Registry & Monitoring', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'clinicalSafety', label: 'Clinical Risk Assessment & Patient Safety', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'clinicalQa', label: 'Clinical Quality Assurance & Record Audits', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'tasks', label: 'Workflow Automation & Task Management', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'maintenance', label: 'Maintenance & Work Orders', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'biomedicalWaste', label: 'Biomedical Waste Management', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'emergencySafety', label: 'Fire Safety & Emergency Preparedness', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'infectionControl', label: 'Infection Prevention & Control', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'qualityManagement', label: 'Quality Management & Incident Investigation', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'legalDocuments', label: 'Legal Documents, Licenses & Permits', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
  { id: 'procurement', label: 'Procurement & Purchase Planning', supportedActions: ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'] },
];

const emptySet = (): ModulePermissionSet => ({
  view: false,
  create: false,
  edit: false,
  approve: false,
  cancel: false,
  export: false,
  manage: false,
});

const perms = (overrides: Partial<ModulePermissionSet>): ModulePermissionSet => ({
  ...emptySet(),
  ...overrides,
});

const allPerms = (): ModulePermissionSet => ({
  view: true,
  create: true,
  edit: true,
  approve: true,
  cancel: true,
  export: true,
  manage: true,
});

export const DEFAULT_ROLE_PERMISSIONS: RolePermissionsMatrix = {
  Admin: {
    dashboard: perms({ view: true }),
    patients: allPerms(),
    appointments: allPerms(),
    consultations: perms({ view: true, create: true }),
    prescriptions: perms({ view: true, export: true }),
    laboratory: perms({ view: true, edit: true, export: true, manage: true }),
    radiology: perms({ view: true, edit: true, export: true, manage: true }),
    telemedicine: allPerms(),
    referrals: allPerms(),
    pharmacy: allPerms(),
    medicineInventory: allPerms(),
    salesBilling: allPerms(),
    purchases: allPerms(),
    suppliers: allPerms(),
    expenses: allPerms(),
    reports: allPerms(),
    staffRoles: allPerms(),
    auditLogs: perms({ view: true, export: true }),
    settings: allPerms(),
    carePlans: allPerms(),
    procedures: allPerms(),
    vaccinations: allPerms(),
    serviceQuality: allPerms(),
    medicalCertificates: perms({ view: true, export: true, manage: true }),
    externalRecords: perms({ view: true, export: true, manage: true }),
    allergiesAdr: allPerms(),
    chronicDisease: perms({ view: true, export: true, manage: true }),
    clinicalSafety: perms({ view: true, create: true, edit: true, export: true, manage: true }),
    clinicalQa: perms({ view: true, create: true, edit: true, export: true, manage: true }),
    tasks: allPerms(),
    maintenance: allPerms(),
    biomedicalWaste: allPerms(),
    emergencySafety: allPerms(),
    infectionControl: allPerms(),
    qualityManagement: allPerms(),
    legalDocuments: allPerms(),
    procurement: allPerms(),
  },
  Doctor: {
    dashboard: perms({ view: true }),
    patients: perms({ view: true, create: true, edit: true }),
    appointments: perms({ view: true, edit: true }),
    consultations: perms({ view: true, create: true, edit: true }),
    prescriptions: perms({ view: true, create: true, approve: true, cancel: true }),
    laboratory: perms({ view: true, create: true, approve: true, cancel: true, export: true }),
    radiology: perms({ view: true, create: true, approve: true, cancel: true, export: true }),
    telemedicine: perms({ view: true, create: true, edit: true, approve: true, cancel: true, export: true }),
    referrals: perms({ view: true, create: true, edit: true, approve: true, cancel: true, export: true }),
    pharmacy: perms({ view: true }),
    medicineInventory: perms({ view: true }),
    salesBilling: perms({ view: false }),
    purchases: perms({ view: false }),
    suppliers: perms({ view: false }),
    expenses: perms({ view: true, create: true }),
    reports: perms({ view: true }),
    staffRoles: perms({ view: true }),
    auditLogs: perms({ view: false }),
    settings: perms({ view: false }),
    carePlans: perms({ view: true, create: true, edit: true, approve: true, cancel: true, export: true }),
    procedures: perms({ view: true, create: true, edit: true, approve: true, cancel: true, export: true }),
    vaccinations: perms({ view: true, create: true, edit: true, approve: true, cancel: true, export: true }),
    serviceQuality: perms({ view: true, edit: true, approve: true }),
    medicalCertificates: perms({ view: true, create: true, edit: true, approve: true, cancel: true, export: true }),
    externalRecords: perms({ view: true, create: true, edit: true, approve: true, cancel: true, export: true }),
    allergiesAdr: perms({ view: true, create: true, edit: true, approve: true, cancel: true, export: true, manage: true }),
    chronicDisease: perms({ view: true, create: true, edit: true, approve: true, cancel: true, export: true, manage: true }),
    clinicalSafety: perms({ view: true, create: true, edit: true, approve: true, cancel: true, export: true, manage: true }),
    clinicalQa: perms({ view: true, create: true, edit: true, approve: true, cancel: true, export: true, manage: true }),
    tasks: perms({ view: true, create: true, edit: true, approve: true, cancel: true, export: true }),
    maintenance: perms({ view: true, create: true, edit: true, approve: true }),
    biomedicalWaste: perms({ view: true, create: true, edit: true, approve: true }),
    emergencySafety: perms({ view: true, create: true, edit: true }),
    infectionControl: perms({ view: true, create: true, edit: true }),
    qualityManagement: perms({ view: true, create: true, edit: true, approve: true, export: true }),
    legalDocuments: perms({ view: true, create: true, edit: true }),
    procurement: perms({ view: true, create: true, edit: true }),
  },
  Receptionist: {
    dashboard: perms({ view: true }),
    patients: perms({ view: true, create: true, edit: true }),
    appointments: perms({ view: true, create: true, edit: true, cancel: true }),
    consultations: perms({ view: false }),
    prescriptions: perms({ view: true }),
    laboratory: perms({ view: true }),
    radiology: perms({ view: true, create: true, edit: true, cancel: true }),
    telemedicine: perms({ view: true, create: true, edit: true, cancel: true }),
    referrals: perms({ view: true, edit: true }),
    pharmacy: perms({ view: false }),
    medicineInventory: perms({ view: false }),
    salesBilling: perms({ view: true, create: true, export: true }),
    purchases: perms({ view: false }),
    suppliers: perms({ view: false }),
    expenses: perms({ view: true, create: true }),
    reports: perms({ view: true }),
    staffRoles: perms({ view: false }),
    auditLogs: perms({ view: false }),
    settings: perms({ view: false }),
    carePlans: perms({ view: true, edit: true }),
    procedures: perms({ view: true, create: true, edit: true }),
    vaccinations: perms({ view: true, create: true, edit: true }),
    serviceQuality: perms({ view: true, create: true, edit: true }),
    medicalCertificates: perms({ view: true }),
    externalRecords: perms({ view: true, create: true }),
    allergiesAdr: perms({ view: true, create: true }),
    chronicDisease: perms({ view: true, create: true, edit: true }),
    clinicalSafety: perms({ view: true, create: true }),
    clinicalQa: perms({ view: true, edit: true }),
    tasks: perms({ view: true, create: true, edit: true }),
    maintenance: perms({ view: true, create: true }),
    biomedicalWaste: perms({ view: true, create: true }),
    emergencySafety: perms({ view: true, create: true }),
    infectionControl: perms({ view: true, create: true }),
    qualityManagement: perms({ view: true, create: true, edit: true }),
    legalDocuments: perms({ view: true, create: true, edit: true }),
    procurement: perms({ view: true, create: true, edit: true }),
  },
  Pharmacist: {
    dashboard: perms({ view: true }),
    patients: perms({ view: true }),
    appointments: perms({ view: false }),
    consultations: perms({ view: false }),
    prescriptions: perms({ view: true }),
    laboratory: perms({ view: true, edit: true, export: true }),
    radiology: perms({ view: true, edit: true, export: true }),
    telemedicine: perms({ view: true }),
    referrals: perms({ view: false }),
    pharmacy: perms({ view: true, create: true, edit: true, approve: true }),
    medicineInventory: perms({ view: true, create: true, edit: true, export: true }),
    salesBilling: perms({ view: true, create: true }),
    purchases: perms({ view: true, create: true, edit: true }),
    suppliers: perms({ view: true, create: true, edit: true }),
    expenses: perms({ view: true, create: true }),
    reports: perms({ view: true }),
    staffRoles: perms({ view: false }),
    auditLogs: perms({ view: false }),
    settings: perms({ view: false }),
    carePlans: perms({ view: true }),
    procedures: perms({ view: true }),
    vaccinations: perms({ view: true, edit: true }),
    serviceQuality: perms({ view: true, edit: true }),
    medicalCertificates: emptySet(),
    externalRecords: emptySet(),
    allergiesAdr: perms({ view: true, create: true }),
    chronicDisease: perms({ view: true }),
    clinicalSafety: perms({ view: true, create: true }),
    clinicalQa: perms({ view: true, edit: true }),
    tasks: perms({ view: true, create: true, edit: true }),
    maintenance: perms({ view: true, create: true }),
    biomedicalWaste: perms({ view: true, create: true }),
    emergencySafety: perms({ view: true, create: true }),
    infectionControl: perms({ view: true, create: true, edit: true }),
    qualityManagement: perms({ view: true, create: true, edit: true }),
    legalDocuments: perms({ view: true, create: true, edit: true }),
    procurement: perms({ view: true, create: true, edit: true, export: true }),
  },
  Accountant: {
    dashboard: perms({ view: true }),
    patients: perms({ view: true }),
    appointments: perms({ view: false }),
    consultations: perms({ view: false }),
    prescriptions: perms({ view: false }),
    laboratory: perms({ view: false }),
    radiology: perms({ view: false }),
    telemedicine: perms({ view: false }),
    referrals: perms({ view: false }),
    pharmacy: perms({ view: true }),
    medicineInventory: perms({ view: true, export: true }),
    salesBilling: perms({ view: true, approve: true, cancel: true, export: true }),
    purchases: perms({ view: true, approve: true }),
    suppliers: perms({ view: true, edit: true, manage: true }),
    expenses: perms({ view: true, create: true, edit: true, approve: true, cancel: true, export: true }),
    reports: perms({ view: true, export: true }),
    staffRoles: perms({ view: true }),
    auditLogs: perms({ view: true }),
    settings: perms({ view: true }),
    carePlans: perms({ view: true }),
    procedures: perms({ view: false }),
    vaccinations: perms({ view: false }),
    serviceQuality: perms({ view: true }),
    medicalCertificates: emptySet(),
    externalRecords: emptySet(),
    allergiesAdr: emptySet(),
    chronicDisease: emptySet(),
    clinicalSafety: emptySet(),
    clinicalQa: emptySet(),
    tasks: perms({ view: true, edit: true }),
    maintenance: perms({ view: true, export: true }),
    biomedicalWaste: perms({ view: true, export: true }),
    emergencySafety: perms({ view: true, export: true }),
    infectionControl: perms({ view: true, export: true }),
    qualityManagement: perms({ view: true, export: true }),
    legalDocuments: perms({ view: true, create: true, edit: true, export: true }),
    procurement: perms({ view: true, approve: true, export: true, manage: true }),
  },
};

export function cloneDefaultRolePermissions(): RolePermissionsMatrix {
  return JSON.parse(JSON.stringify(DEFAULT_ROLE_PERMISSIONS)) as RolePermissionsMatrix;
}

export function normalizeRolePermissions(
  role: StaffRole,
  partial?: Partial<RoleModulePermissions> | null
): RoleModulePermissions {
  const base = cloneDefaultRolePermissions()[role];
  if (!partial) return base;
  const result = { ...base };
  for (const mod of CLINIC_MODULES) {
    if (partial[mod.id]) {
      result[mod.id] = { ...base[mod.id], ...partial[mod.id] };
    }
  }
  return result;
}

export function hasModulePermission(
  matrix: RolePermissionsMatrix,
  role: StaffRole | undefined,
  module: ClinicModuleId,
  action: PermissionAction = 'view'
): boolean {
  if (!role) return false;
  if (role === 'Admin') {
    // Admin retains critical administrative governance safety floor
    if (module === 'staffRoles' || module === 'settings' || module === 'auditLogs') {
      if (action === 'view' || action === 'manage') return true;
    }
  }
  const roleMap = matrix[role] || DEFAULT_ROLE_PERMISSIONS[role];
  const modPerms = roleMap?.[module];
  if (!modPerms) return false;
  return Boolean(modPerms[action]);
}
