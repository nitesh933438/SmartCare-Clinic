
// ============================================================================
// PHASE 95: EMERGENCY CRASH CART, EMERGENCY SUPPLIES & READINESS MANAGEMENT
// ============================================================================

export type EmergencyCartStatus =
  | 'Active'
  | 'Under Inspection'
  | 'Replenishment Required'
  | 'Sealed'
  | 'Out of Service'
  | 'Retired';

export type EmergencyCartType =
  | 'Adult Emergency'
  | 'Pediatric Emergency'
  | 'Trauma & Cardiac'
  | 'General Ward Crash Cart'
  | 'Specialized Procedure Cart';

export interface EmergencyCartRecord {
  id: string;
  cartCode: string;
  cartName: string;
  cartType: EmergencyCartType;
  branchId: string;
  department: string;
  physicalLocation: string;
  assignedStaffUid: string;
  assignedStaffName: string;
  status: EmergencyCartStatus;
  sealNumber?: string;
  sealedAt?: string;
  sealedByUid?: string;
  sealedByName?: string;
  lastInspectionDate?: string;
  nextInspectionDueDate: string;
  lastInspectionResult?: 'Passed' | 'Failed' | 'Pending Review';
  outOfServiceReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type EmergencyCartItemType =
  | 'Medicine'
  | 'Consumable Supply'
  | 'Medical Equipment'
  | 'Airway & Ventilation'
  | 'IV & Infusion';

export interface EmergencyCartTemplateItem {
  id: string;
  cartType: EmergencyCartType;
  itemType: EmergencyCartItemType;
  itemName: string;
  itemCode?: string;
  medicineId?: string;
  equipmentId?: string;
  requiredQuantity: number;
  unit: string;
  criticalLevel: 'Critical Life-Saving' | 'Standard Emergency' | 'Accessory';
  maxExpiryDaysWarning?: number;
}

export interface EmergencyCartInspectionItemDetail {
  itemId: string;
  itemName: string;
  itemType: EmergencyCartItemType;
  requiredQuantity: number;
  availableQuantity: number;
  batchNumber?: string;
  expiryDate?: string;
  condition: 'Good' | 'Expired' | 'Damaged' | 'Missing' | 'Recalled' | 'Near Expiry';
  notes?: string;
}

export interface EmergencyCartInspectionRecord {
  id: string;
  inspectionCode: string;
  cartId: string;
  cartCode: string;
  branchId: string;
  department: string;
  inspectionType: 'Scheduled' | 'Ad-Hoc' | 'Post-Seal-Break' | 'Pre-Shift';
  inspectorUid: string;
  inspectorName: string;
  inspectionDate: string;
  items: EmergencyCartInspectionItemDetail[];
  overallResult: 'Passed' | 'Failed' | 'Pending Review';
  shortagesCount: number;
  expiredOrDamagedCount: number;
  missingItemsSummary?: string;
  immediateActionsTaken?: string;
  supportingDocReference?: string;
  status: 'Submitted' | 'Verified' | 'Approved' | 'Rejected';
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  reviewNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmergencyReplenishmentRequestRecord {
  id: string;
  requestCode: string;
  cartId: string;
  cartCode: string;
  inspectionId?: string;
  branchId: string;
  department: string;
  itemDescription: string;
  linkedMedicineId?: string;
  linkedEquipmentId?: string;
  requestedQuantity: number;
  urgency: 'Emergency Immediate' | 'Urgent' | 'Routine';
  status: 'Requested' | 'Approved' | 'Fulfilled' | 'Rejected';
  requestedByUid: string;
  requestedByName: string;
  requestedAt: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  fulfilledByUid?: string;
  fulfilledByName?: string;
  fulfilledAt?: string;
  rejectionReason?: string;
  notes?: string;
}

export interface EmergencyCartSealEventRecord {
  id: string;
  cartId: string;
  cartCode: string;
  eventType: 'Sealed' | 'Seal Broken';
  sealIdentifier: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  timestamp: string;
  breakReason?: string;
  inspectionReferenceId?: string;
  notes?: string;
}

export interface EmergencyComplianceAuditRecord {
  id: string;
  timestamp: string;
  action: string;
  cartId?: string;
  cartCode?: string;
  branchId: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  summary: string;
}
