export type StaffRole = 'Admin' | 'Doctor' | 'Receptionist' | 'Pharmacist' | 'Accountant' | string;
export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'Unknown' | string;
export type VerificationStatus = 'Verified' | 'Unverified' | 'Pending' | 'Recorded' | 'Rejected' | 'Approved' | string;
export type ClinicModuleId = string;
export type PermissionAction = 'view' | 'create' | 'edit' | 'approve' | 'cancel' | 'export' | 'manage' | string;
export type ModulePermissionSet = Record<string, boolean>;
export type RoleModulePermissions = Record<string, ModulePermissionSet>;
export type RolePermissionsMatrix = Record<string, RoleModulePermissions>;
export type NotificationCategory = string;
export type NotificationType = 'admin_alert' | 'adr_confirmed' | 'adr_reported' | 'allergy_verification_pending' | 'allergy_verified' | 'appointment_cancelled' | 'appraisal_approved_closed' | 'appraisal_assigned' | 'appraisal_cycle_opened' | 'appraisal_review_completed' | 'appraisal_revision_requested' | 'appraisal_self_assessment_submitted' | 'asset_safety_restored' | 'assistance_application_assigned' | 'assistance_application_submitted' | 'assistance_approved' | 'assistance_first_approved' | 'assistance_info_requested' | 'assistance_info_submitted' | 'assistance_partially_approved' | 'assistance_rejected' | 'assistance_subsidy_applied' | 'backup_job_completed' | 'backup_job_failed' | 'backup_retention_review_due' | 'backup_verification_failed' | 'billing_reconciliation_pending' | 'care_plan_approved' | 'care_plan_created' | 'care_plan_progress_added' | 'care_plan_review_due' | 'care_plan_updated' | 'cash_session_closed' | 'cash_session_handover' | 'cash_session_opened' | 'cash_variance_flagged' | 'cash_variance_reviewed' | 'certificate_approved' | 'certificate_issued' | 'certificate_pending_approval' | 'certificate_replaced' | 'certificate_revoked' | 'chronic_plan_updated' | 'chronic_review_missed' | 'chronic_review_scheduled' | 'chronic_review_upcoming' | 'claim_appealed' | 'claim_approved' | 'claim_query_raised' | 'claim_query_responded' | 'claim_rejected' | 'claim_settled' | 'claim_submitted' | 'clinical_correction_clarification' | 'committee_action_assigned' | 'complaint_assigned' | 'complaint_clarification_requested' | 'complaint_clarification_submitted' | 'complaint_reopened' | 'complaint_resolved' | 'complaint_status_updated' | 'complaint_submitted' | 'consultation_only' | 'continuity_incident_reported' | 'continuity_incident_updated' | 'cqi_audit_approved' | 'cqi_audit_assigned' | 'cqi_audit_review_requested' | 'cqi_improvement_closed' | 'cqi_improvement_due_soon' | 'cqi_improvement_overdue' | 'cqi_improvement_plan_assigned' | 'cqi_target_missed' | 'credential_expired' | 'credential_expiring_soon' | 'credential_rejected' | 'credential_renewal_submitted' | 'credential_submitted' | 'credential_suspended' | 'credential_verified' | 'data_categories_review' | 'demographic_correction' | 'diagnostic_order_created' | 'discharge_summary_approved' | 'dormant_no_visit' | 'dr_plan_review_due' | 'duplicate_content' | 'education_approved' | 'education_archived' | 'education_published' | 'education_resource_shared' | 'education_review_due' | 'education_submitted_review' | 'emergency_cart_expired_item' | 'emergency_cart_inspection_approved' | 'emergency_cart_inspection_due' | 'emergency_cart_inspection_failed' | 'emergency_cart_inspection_overdue' | 'emergency_cart_out_of_service' | 'emergency_cart_seal_broken' | 'emergency_cart_sealed' | 'emergency_cart_shortage_detected' | 'emergency_corrective_action_assigned' | 'emergency_corrective_action_overdue' | 'emergency_drill_completed' | 'emergency_drill_scheduled' | 'emergency_escalated' | 'emergency_event_acknowledged' | 'emergency_event_closed' | 'emergency_event_reported' | 'emergency_incident_escalated' | 'emergency_incident_reported' | 'emergency_incident_resolved' | 'emergency_inspection_failed' | 'emergency_inspection_overdue' | 'emergency_inspection_scheduled' | 'emergency_inspection_verified' | 'emergency_replenishment_approved' | 'emergency_replenishment_fulfilled' | 'emergency_replenishment_requested' | 'emergency_review_approved' | 'emergency_review_submitted' | 'emergency_stabilized' | 'emergency_team_dispatched' | 'emergency_transferred' | 'equipment_calibration_due' | 'equipment_calibration_failed' | 'equipment_maintenance_overdue' | 'equipment_out_of_service' | 'equipment_return_to_service_approved' | 'equipment_return_to_service_pending' | 'equipment_safety_warning' | 'err' | 'error' | 'exposure_incident_escalated' | 'external_record_accepted' | 'external_record_clarification_requested' | 'external_record_rejected' | 'external_record_under_review' | 'external_record_uploaded' | 'feedback_escalated_to_complaint' | 'feedback_followup_assigned' | 'feedback_submitted' | 'financial_adjustment_recorded' | 'follow_up_reminder' | 'governance_action_overdue' | 'grievance_acknowledged' | 'grievance_closed' | 'grievance_overdue_reminder' | 'grievance_recovery_task' | 'grievance_resolution_proposed' | 'handover_ack_requested' | 'handover_assigned' | 'handover_clarification_requested' | 'handover_completed' | 'handover_overdue' | 'handover_reassigned' | 'hr_attendance_exception' | 'hr_compensation_updated' | 'idempotent_retry' | 'identical_hash' | 'imaging_appointment_cancelled' | 'imaging_appointment_rescheduled' | 'imaging_appointment_scheduled' | 'imaging_order_created' | 'imaging_procedure_updated' | 'imaging_report_amended' | 'imaging_report_released' | 'imaging_report_verified' | 'incomplete_portal_onboarding' | 'insurance_profile_expiring' | 'insurance_profile_rejected' | 'insurance_profile_submitted' | 'insurance_profile_verified' | 'ipc_audit_findings' | 'ipc_audit_scheduled' | 'ipc_cleaning_task_missed' | 'ipc_cleaning_task_overdue' | 'ipc_corrective_action_assigned' | 'ipc_corrective_action_verified' | 'ipc_equipment_disinfection_defect' | 'ipc_hand_hygiene_noncompliant' | 'ipc_incident_escalated' | 'ipc_incident_reported' | 'ipc_incident_resolved' | 'ipc_policy_published' | 'ipc_training_refresher_due' | 'it_asset_registered' | 'it_device_assigned' | 'it_device_returned' | 'it_device_transferred' | 'it_license_expired' | 'it_license_renewal_due' | 'it_support_assigned' | 'it_support_status_updated' | 'it_support_submitted' | 'it_warranty_expired' | 'it_warranty_expiring' | 'kb_approved' | 'kb_published' | 'kb_rejected' | 'kb_review_due' | 'kb_reviewer_assigned' | 'kb_submitted_for_review' | 'lab_critical_ack_pending' | 'lab_critical_escalated' | 'lab_critical_result' | 'lab_processing_completed' | 'lab_qc_failure' | 'lab_report_released' | 'lab_result_amended' | 'lab_result_awaiting_verification' | 'lab_sample_mismatch' | 'legal_doc_expired' | 'legal_doc_expiring_soon' | 'legal_doc_needs_correction' | 'legal_doc_rejected' | 'legal_doc_verification_pending' | 'legal_doc_verified' | 'legal_renewal_completed' | 'legal_renewal_overdue' | 'legal_renewal_task_assigned' | 'legal_requirement_review_due' | 'low_stock' | 'loyalty_points_awarded' | 'loyalty_policy_updated' | 'maintenance_request_approved' | 'maintenance_request_created' | 'maintenance_request_rejected' | 'medicine_expiry' | 'metadata_collision' | 'network_failure' | 'new_appointment' | 'none' | 'oh_assessment_assigned' | 'oh_followup_reminder' | 'oh_restriction_review_due' | 'ok' | 'online_confirmed' | 'other_income' | 'outreach_event_published' | 'outreach_registration_confirmed' | 'outstanding_invoice' | 'patient_announcement' | 'patient_checked_in' | 'patient_invoice_issued' | 'patient_link_approved' | 'patient_no_show' | 'patient_payment_updated' | 'patient_prescription_ready' | 'patient_waiting' | 'patient_walk_in' | 'payment_support_approved' | 'payment_support_completed' | 'payment_support_installment_due' | 'payment_support_rejected' | 'payment_support_requested' | 'payroll_approved' | 'payroll_correction_logged' | 'payroll_paid' | 'payroll_period_created' | 'payroll_submitted_review' | 'payslip_generated' | 'pending_expense_approval' | 'pending_staff_approval' | 'pending_supplier_payment' | 'performance_goal_due' | 'policy_acknowledgement_request' | 'policy_published' | 'policy_review_request' | 'preauth_approved' | 'preauth_query_raised' | 'preauth_query_responded' | 'preauth_rejected' | 'preauth_submitted' | 'preventive_care_reminder' | 'privacy_consent_updated' | 'privacy_consent_withdrawn' | 'privacy_data_request_submitted' | 'privacy_data_request_updated' | 'privacy_disclosure_approved' | 'privacy_disclosure_requested' | 'privacy_incident_reported' | 'privacy_incident_updated' | 'privacy_retention_review_due' | 'procedure_approved' | 'procedure_cancelled' | 'procedure_checklist_completed' | 'procedure_documented' | 'procedure_scheduled' | 'procurement_amendment_requested' | 'procurement_budget_threshold' | 'procurement_completed' | 'procurement_partial_delivery' | 'procurement_po_created' | 'procurement_quotation_added' | 'procurement_request_approved' | 'procurement_request_rejected' | 'procurement_request_submitted' | 'procurement_vendor_issue_logged' | 'psa_alert_verified' | 'psa_review_due' | 'psa_review_overdue' | 'psa_reviewer_assigned' | 'psa_verification_requested' | 'psi_capa_assigned' | 'psi_capa_due_soon' | 'psi_capa_overdue' | 'psi_capa_verification_requested' | 'psi_capa_verified' | 'psi_incident_reported' | 'psi_incident_resolved' | 'psi_investigation_due' | 'psi_investigator_assigned' | 'psi_rca_recorded' | 'qa_clarification_requested' | 'qa_correction_requested' | 'qa_review_assigned' | 'qa_review_completed' | 'qa_review_overdue' | 'quality_capa_assigned' | 'quality_capa_completed' | 'quality_capa_escalated' | 'quality_capa_overdue' | 'quality_capa_verified' | 'quality_indicator_threshold_missed' | 'quality_investigation_assigned' | 'quality_investigation_closed' | 'quality_investigation_rca_reviewed' | 'quality_project_milestone_due' | 'quality_review_finalized' | 'queue_token_called' | 'queue_token_paused' | 'queue_token_resumed' | 'rating_1_5' | 'recently_registered' | 'reconciliation_exception_flagged' | 'reconciliation_finalized' | 'record_copy' | 'recovery_drill_completed' | 'referral_accepted' | 'referral_appointment_scheduled' | 'referral_approved' | 'referral_created' | 'referral_declined' | 'referral_follow_up_due' | 'referral_outcome_recorded' | 'restriction_or_deletion' | 'room_assigned' | 'roster_published' | 'safety_case_reopened' | 'safety_corrective_action_assigned' | 'safety_corrective_action_due' | 'safety_corrective_action_verified' | 'safety_doctor_assessed' | 'safety_escalation_triggered' | 'safety_inspection_assigned' | 'safety_instruction_released' | 'safety_observation_reported' | 'safety_review_assigned' | 'safety_review_overdue' | 'sample_collection_pending' | 'sample_recollection_required' | 'schedule_changed' | 'scheduled_followup_due' | 'security_event_flagged' | 'security_incident_assigned' | 'security_incident_created' | 'security_incident_status_updated' | 'shift_assigned' | 'shift_swap_decided' | 'shift_swap_requested' | 'short_text' | 'staff_access_review_completed' | 'staff_access_review_initiated' | 'success' | 'survey_published' | 'survey_response_received' | 'suspicious_activity_detected' | 'task_assigned' | 'task_clarification_requested' | 'task_completed' | 'task_due_reminder' | 'task_overdue_escalated' | 'task_reassigned' | 'transfer_acknowledged' | 'transfer_authorized' | 'transport_approved' | 'transport_arrived' | 'transport_assigned' | 'transport_cancelled' | 'transport_emergency_escalated' | 'transport_handover_completed' | 'transport_requested' | 'transport_rescheduled' | 'unfilled_shift_alert' | 'unresolved_feedback' | 'upcoming_appointment' | 'upcoming_appointments' | 'upcoming_shift_reminder' | 'vaccination_administered' | 'vaccination_cancelled' | 'vaccination_next_dose_recommended' | 'vaccination_scheduled' | 'vaccination_service' | 'visit_closed' | 'waste_collection_recorded' | 'waste_corrective_action_assigned' | 'waste_disposal_confirmed' | 'waste_exception_reported' | 'waste_handover_created' | 'waste_storage_overdue' | 'wellness_program_published' | 'wellness_support_assigned' | 'work_order_assigned' | 'work_order_completed' | 'yes_no' | (string & {});
export type AppNotification = any;
export type AppPreferences = any;

export interface ClinicBranch {
  id: string;
  name: string;
  code?: string;
  address?: string;
  phone?: string;
  email?: string;
  timezone?: string;
  openingHours?: string;
  closingHours?: string;
  isDefault?: boolean;
  active?: boolean;
  [key: string]: any;
}

export interface Patient {
  id: string;
  patientId?: string;
  name?: string;
  phone?: string;
  age?: number;
  gender?: string;
  bloodGroup?: string;
  registrationDate?: string;
  lastVisit?: string;
  allergies?: string[];
  address?: string;
  branchId?: string;
  portalUid?: string;
  status?: string;
  emergencyContact?: Record<string, any>;
  [key: string]: any;
}

export interface StaffMember {
  id: string;
  employeeId?: string;
  uid?: string;
  name?: string;
  role?: StaffRole;
  designation?: string;
  department?: string;
  qualification?: string;
  licenseNumber?: string;
  phone?: string;
  email?: string;
  branchId?: string;
  branchIds?: string[];
  employmentStatus?: string;
  status?: string;
  clinicalAuditorAuthorized?: boolean;
  [key: string]: any;
}

export interface Doctor {
  id: string;
  doctorId?: string;
  name?: string;
  department?: string;
  specialization?: string;
  branchId?: string;
  active?: boolean;
  [key: string]: any;
}

export interface DoctorSetting {
  id: string;
  doctorId?: string;
  name?: string;
  department?: string;
  [key: string]: any;
}

export interface Appointment {
  id: string;
  appointmentNumber?: string;
  patientId?: string;
  patientName?: string;
  patientPhone?: string;
  branchId?: string;
  department?: string;
  doctorName?: string;
  doctorId?: string;
  date?: string;
  time?: string;
  status?: string;
  type?: string;
  reason?: string;
  tokenNumber?: number;
  assignedRoomNumber?: string;
  calledAt?: string;
  pausedAt?: string;
  rescheduleKey?: string;
  durationMinutes?: number;
  [key: string]: any;
}

export interface Consultation {
  id: string;
  consultationNumber?: string;
  patientId?: string;
  patientName?: string;
  doctorId?: string;
  doctorName?: string;
  department?: string;
  branchId?: string;
  date?: string;
  diagnosis?: string;
  prescriptions?: any[];
  prescriptionStatus?: string;
  chiefComplaints?: string;
  clinicalNotes?: string;
  revisionNumber?: number;
  updatedAt?: string;
  updatedByName?: string;
  status?: string;
  [key: string]: any;
}

export interface Prescription {
  id: string;
  rxNumber?: string;
  patientId?: string;
  patientName: string;
  doctorId?: string;
  doctorName?: string;
  date?: string;
  diagnosis?: string;
  items?: any[];
  status?: string;
  [key: string]: any;
}

export type PrescriptionRecord = Prescription;

export interface Medicine {
  id: string;
  name?: string;
  genericName?: string;
  category?: string;
  manufacturer?: string;
  batchNumber?: string;
  expiryDate?: string;
  mrp?: number;
  sellingPrice?: number;
  purchasePrice?: number;
  stock?: number;
  unit?: string;
  reorderLevel?: number;
  branchId?: string;
  [key: string]: any;
}

export interface MedicineBatch {
  id: string;
  medicineId: string;
  medicineName?: string;
  batchNumber?: string;
  expiryDate?: string;
  mrp?: number;
  sellingPrice?: number;
  purchasePrice?: number;
  stock?: number;
  unit?: string;
  branchId?: string;
  [key: string]: any;
}

export interface Invoice {
  id: string;
  invoiceNumber?: string;
  date?: string;
  patientId: string;
  patientName: string;
  patientPhone?: string;
  consultationFee?: number;
  items?: any[];
  subtotal?: number;
  grandTotal?: number;
  paymentMode?: string;
  paymentStatus?: string;
  branchId?: string;
  [key: string]: any;
}

export interface BillingRefund {
  id: string;
  refundNumber?: string;
  invoiceId?: string;
  patientId?: string;
  patientName?: string;
  amount?: number;
  reason?: string;
  status?: string;
  date?: string;
  branchId?: string;
  [key: string]: any;
}

export interface EmergencyCartReplenishmentRequestRecord {
  id: string;
  replenishmentCode: string;
  cartId: string;
  cartCode: string;
  branchId: string;
  department: string;
  itemType: string;
  itemId: string;
  itemName: string;
  requestedQuantity: number;
  unit: string;
  reason: string;
  status: string;
  requestedByUid: string;
  requestedByName: string;
  requestedAt: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  approvalNotes?: string;
  rejectedByUid?: string;
  rejectedByName?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  fulfilledByUid?: string;
  fulfilledByName?: string;
  fulfilledAt?: string;
  fulfillmentNotes?: string;
  linkedMedicineId?: string;
  linkedPurchaseOrderId?: string;
  linkedEquipmentId?: string;
  linkedMaintenanceRequestId?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface EmergencyCartSealEventRecord {
  id: string;
  eventCode: string;
  cartId: string;
  cartCode: string;
  branchId: string;
  eventType: string;
  sealNumber?: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  reason: string;
  timestamp: string;
  createdAt: string;
  [key: string]: any;
}

export type EmergencyEventCategory =
  | 'Code Blue - Cardiac/Respiratory Arrest'
  | 'Code Red - Fire/Smoke Threat'
  | 'Code Black - Security/Violence'
  | 'Code Yellow - Facility/Hazard/Disaster'
  | 'Code Orange - Mass Casualty/External'
  | 'Medical Emergency - Acute Patient'
  | 'Rapid Response - Clinical Deterioration';

export type EmergencyEventSeverity = 'Low' | 'Moderate' | 'Severe' | 'Critical';

export type EmergencyEventStatus =
  | 'Reported'
  | 'Acknowledged'
  | 'Active'
  | 'Stabilized'
  | 'Transferred'
  | 'Closed';

export type EmergencyEscalationLevel =
  | 'Level 1 - Department Internal'
  | 'Level 2 - Branch-wide Team'
  | 'Level 3 - Senior Clinical / External Support';

export type EmergencyTeamRole =
  | 'Team Lead'
  | 'Airway Specialist'
  | 'Compressor / CPR'
  | 'Medication / IV Access'
  | 'Scribe / Recorder'
  | 'Runner / Logistics'
  | 'Support Staff';

export type EmergencyTeamMemberStatus = 'Pending' | 'Acknowledged' | 'On Scene' | 'Stood Down';

export interface EmergencyResponseTeamMember {
  id: string;
  staffId?: string;
  staffUid: string;
  staffName: string;
  staffRole: string;
  assignedRole: EmergencyTeamRole;
  status: EmergencyTeamMemberStatus;
  acknowledgedAt?: string;
  onSceneAt?: string;
  stoodDownAt?: string;
  notes?: string;
}

export type EmergencyTimelineEntryType =
  | 'Reported'
  | 'Acknowledged'
  | 'Team Assigned'
  | 'Clinical Action'
  | 'Cart / Equipment Deployed'
  | 'Escalation'
  | 'Transfer Initiated'
  | 'Stabilization'
  | 'Closure'
  | 'Correction Note';

export interface EmergencyResponseTimelineEntry {
  id: string;
  eventId: string;
  eventCode: string;
  branchId: string;
  entryType: EmergencyTimelineEntryType;
  description: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
  metadata?: Record<string, any>;
  isCorrection?: boolean;
  refEntryId?: string;
  createdAt: string;
}

export interface EmergencyResponseEventRecord {
  id: string;
  eventCode: string;
  category: EmergencyEventCategory;
  severity: EmergencyEventSeverity;
  branchId: string;
  department: string;
  location: string;
  eventDateTime: string;
  status: EmergencyEventStatus;
  escalationLevel: EmergencyEscalationLevel;
  coordinatorUid: string;
  coordinatorName: string;
  coordinatorRole: string;
  summary: string;
  isPatientRelated: boolean;
  patientId?: string;
  patientName?: string;
  patientPhone?: string;
  linkedCrashCartId?: string;
  linkedCrashCartCode?: string;
  linkedEquipmentIds?: string[];
  linkedTransportRequestId?: string;
  responseTeam: EmergencyResponseTeamMember[];
  acknowledgedAt?: string;
  acknowledgedByUid?: string;
  acknowledgedByName?: string;
  stabilizedAt?: string;
  stabilizedByUid?: string;
  transferredAt?: string;
  transferredToLocation?: string;
  transferredByUid?: string;
  closedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  closureNotes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface EmergencyReviewRecommendation {
  id: string;
  recommendation: string;
  actionType:
    | 'Policy Revision'
    | 'Staff Training'
    | 'Equipment / Cart Replenishment'
    | 'Workflow Optimization'
    | 'Facility Adjustment';
  assignedOwnerUid: string;
  assignedOwnerName: string;
  dueDate: string;
  status: 'Pending' | 'In Progress' | 'Implemented' | 'Verified';
  verifiedAt?: string;
  notes?: string;
}

export interface EmergencyPostIncidentReviewRecord {
  id: string;
  reviewCode: string;
  eventId: string;
  eventCode: string;
  branchId: string;
  status: 'Draft' | 'Submitted' | 'Under Review' | 'Approved' | 'Closed';
  eventSummary: string;
  timelineReviewNotes: string;
  resourceAvailabilityNotes: string;
  communicationCoordinationNotes: string;
  contributingOperationalFactors: string;
  lessonsLearned: string;
  recommendations: EmergencyReviewRecommendation[];
  leadReviewerUid: string;
  leadReviewerName: string;
  submittedAt?: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  approvalNotes?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  closureNotes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface EmergencyComplianceAuditRecord {
  id: string;
  auditReference: string;
  cartId: string;
  cartCode: string;
  branchId: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  details: string;
  timestamp: string;
  createdAt: string;
  [key: string]: any;
}

// --- Additional Core Clinic Domain Types & Interfaces for Test Suites & Modules ---

export interface UserProfile {
  id?: string;
  uid?: string;
  name: string;
  email: string;
  role: StaffRole;
  branchId?: string;
  branchIds?: string[];
  phone?: string;
  active?: boolean;
  [key: string]: any;
}

export interface CriticalEscalationPolicy {
  id?: string;
  testName?: string;
  criticalLow?: number;
  criticalHigh?: number;
  alertMessage?: string;
  notifyRoles?: string[];
  active?: boolean;
  [key: string]: any;
}

export interface DiagnosticTestCatalogItem {
  id: string;
  testCode?: string;
  name?: string;
  category?: string;
  department?: string;
  price?: number;
  fee?: number;
  tatHours?: number;
  sampleType?: string;
  description?: string;
  active?: boolean;
  [key: string]: any;
}

export interface DiagnosticTestPackage {
  id: string;
  packageCode?: string;
  name?: string;
  tests?: string[];
  packagePrice?: number;
  discountPrice?: number;
  active?: boolean;
  [key: string]: any;
}

export interface DiagnosticResultRecord {
  id: string;
  testId?: string;
  testName?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  category?: string;
  resultValue?: string;
  referenceRange?: string;
  unit?: string;
  status?: string;
  processingStatus?: string;
  assignedLabStaffUid?: string;
  enteredByUid?: string;
  date?: string;
  [key: string]: any;
}

export interface LegalDocumentCategoryConfig {
  id: string;
  categoryName?: string;
  description?: string;
  active?: boolean;
  [key: string]: any;
}

export interface LegalDocumentRecord {
  id: string;
  documentCode?: string;
  title?: string;
  categoryId?: string;
  categoryName?: string;
  branchId?: string;
  status?: string;
  verified?: boolean;
  expiryDate?: string;
  [key: string]: any;
}

export interface LegalRenewalTaskRecord {
  id: string;
  taskCode?: string;
  documentId?: string;
  title?: string;
  branchId?: string;
  status?: string;
  dueDate?: string;
  [key: string]: any;
}

export interface RegulatoryRequirementChecklistRecord {
  id: string;
  requirementCode?: string;
  title?: string;
  branchId?: string;
  status?: string;
  category?: string;
  [key: string]: any;
}

export interface MedicalCertificateRecord {
  id: string;
  certificateReference?: string;
  branchId?: string;
  certificateNumber?: string;
  patientId?: string;
  patientName?: string;
  doctorId?: string;
  doctorName?: string;
  issueDate?: string;
  purpose?: string;
  diagnosis?: string;
  recommendation?: string;
  status?: string;
  [key: string]: any;
}

export type DocumentStorageProvider = 'local' | 'r2' | 'firebase' | string;

export type DocumentAccessClassification =
  | 'Clinical Staff Only'
  | 'Doctor & Admin Only'
  | 'Reception Administrative'
  | 'Patient Portal Approved'
  | string;

export type DocumentRecordStatus = 'Active' | 'Archived' | 'Deleted' | string;

export interface PatientDocumentRecord {
  id: string;
  patientId: string;
  patientCode?: string;
  patientName?: string;
  title?: string;
  category: DocumentCategory;
  branchId?: string;
  date?: string;
  originalFilename?: string;
  sanitizedFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedAt: string;
  uploadedByUid: string;
  uploadedByName: string;
  uploadedByRole: StaffRole | 'Patient';
  storageProvider: string;
  storageObjectKey: string;
  sha256Checksum: string;
  accessClassification: DocumentAccessClassification;
  status: DocumentRecordStatus | string;
  patientApproved: boolean;
  patientApprovedAt?: string;
  patientApprovedByUid?: string;
  patientApprovedByName?: string;
  consultationId?: string;
  archivedAt?: string;
  archivedByUid?: string;
  archivedByName?: string;
  archiveReason?: string;
  deletedAt?: string;
  deletedByUid?: string;
  deletedByName?: string;
  deletionReason?: string;
  notes?: string;
  idempotencyKey?: string;
  [key: string]: any;
}

export interface ClinicSettings {
  id?: string;
  clinicName?: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
  currencySymbol?: string;
  taxPercent?: number;
  timezone?: string;
  dateFormat?: string;
  timeFormat?: string;
  rxRequiredDirectSalePolicy?: string;
  allowMedicineReturnRestock?: boolean;
  [key: string]: any;
}

export interface PatientFeedbackRecord {
  id: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  rating?: number;
  comments?: string;
  date?: string;
  [key: string]: any;
}

export interface PatientPrivacyPreferences {
  id?: string;
  patientId?: string;
  shareRecordsWithFamily?: boolean;
  smsConsent?: boolean;
  emailConsent?: boolean;
  [key: string]: any;
}

export interface VisitClosureRecord {
  id: string;
  visitId?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  closedByUid?: string;
  closedByName?: string;
  closureDate?: string;
  notes?: string;
  [key: string]: any;
}

export interface LoyaltyLedgerEntry {
  id: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  points?: number;
  type?: string;
  description?: string;
  date?: string;
  [key: string]: any;
}

export interface OutreachRegistrationRecord {
  id: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  campaignTitle?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface SurveyResponseRecord {
  id: string;
  surveyId?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  score?: number;
  feedback?: string;
  date?: string;
  [key: string]: any;
}

export interface ProcedureCatalogueItem {
  id: string;
  procedureCode?: string;
  name: string;
  department?: string;
  category: string;
  fee?: number;
  estimatedDurationMinutes: number;
  preparationInstructions: string;
  billingAmountPaise: number;
  durationMinutes?: number;
  active?: boolean;
  [key: string]: any;
}

export interface ClinicalProcedureRecord {
  id: string;
  procedureId?: string;
  procedureName?: string;
  patientId?: string;
  patientName?: string;
  doctorId?: string;
  doctorName?: string;
  branchId?: string;
  date?: string;
  status?: string;
  fee?: number;
  notes?: string;
  [key: string]: any;
}

export type POStatus = 'Draft' | 'Submitted' | 'Approved' | 'Rejected' | 'Ordered' | 'Partially Received' | 'Received' | 'Cancelled' | string;
export type ProcurementCategory = string;
export type ProcurementPriority = 'Low' | 'Normal' | 'Urgent' | 'Emergency' | string;
export type ProcurementRequestStatus = 'Draft' | 'Submitted' | 'Under Review' | 'Approved' | 'Rejected' | 'Ordered' | 'Partially Received' | 'Completed' | 'Cancelled' | string;
export type VendorObservationType = string;
export type VendorObservationOutcome = string;

export interface ProcurementApprovalHistoryEntry {
  id?: string;
  step?: string;
  actorUid: string;
  actorName: string;
  action: string;
  timestamp: string;
  remarks?: string;
  [key: string]: any;
}

export interface ProcurementQuotationVersion {
  versionNumber: number;
  unitPricePaise: number;
  shippingPaise: number;
  totalPricePaise: number;
  estimatedDeliveryDays: number;
  validUntil: string;
  paymentTerms?: string;
  warrantyTerms?: string;
  changeNote?: string;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface ProcurementQuotationRecord {
  id: string;
  quotationCode: string;
  procurementRequestId: string;
  branchId: string;
  supplierId: string;
  supplierName: string;
  itemSummary: string;
  quantity: number;
  unit: string;
  status: string;
  versionNumber: number;
  versions: ProcurementQuotationVersion[];
  unitPricePaise: number;
  shippingPaise: number;
  totalPricePaise: number;
  estimatedDeliveryDays: number;
  validUntil: string;
  sourceAttachment?: {
    storageObjectKey: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    sha256Checksum: string;
  };
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface ProcurementRequestItem {
  medicineId?: string;
  itemId?: string;
  itemName: string;
  unit: string;
  requestedQuantity: number;
  receivedQuantity?: number;
  unitEstimatePaise: number;
  notes?: string;
  [key: string]: any;
}

export interface ProcurementRequestRecord {
  id: string;
  requestCode: string;
  branchId: string;
  department: string;
  category: ProcurementCategory;
  title: string;
  justification: string;
  requiredByDate: string;
  priority: ProcurementPriority;
  status: ProcurementRequestStatus;
  requesterUid: string;
  requesterName: string;
  requesterRole: StaffRole;
  items: ProcurementRequestItem[];
  approvalHistory: ProcurementApprovalHistoryEntry[];
  auditHistory: any[];
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  linkedPurchaseOrderId?: string;
  selectedQuotationId?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface ProcurementApprovalPolicyConfig {
  id: string;
  policyCode?: string;
  branchId?: string;
  category?: string;
  nonAdminApprovalLimitPaise?: number;
  requireTwoLevelApprovalAbovePaise?: number;
  active?: boolean;
  updatedByUid?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface ProcurementBudgetConfig {
  id: string;
  budgetCode?: string;
  branchId?: string;
  department?: string;
  periodLabel?: string;
  periodStart?: string;
  periodEnd?: string;
  allocatedPaise?: number;
  warningThresholdPct?: number;
  active?: boolean;
  createdByUid?: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface VendorPerformanceObservationRecord {
  id: string;
  observationCode?: string;
  branchId?: string;
  supplierId?: string;
  supplierName?: string;
  relatedPurchaseOrderId?: string;
  relatedReceiptId?: string;
  relatedReturnId?: string;
  observationType?: any;
  outcome?: any;
  factualNotes?: string;
  deliveredOnTime?: boolean;
  recordedByUid?: string;
  recordedByName?: string;
  recordedAt?: string;
  [key: string]: any;
}

export interface ReorderSuggestionItem {
  medicineId: string;
  medicineName?: string;
  branchId?: string;
  currentUsableStock?: number;
  reorderLevel?: number;
  suggestedReorderQty?: number;
  isInformationalOnly?: boolean;
  [key: string]: any;
}

export interface SupplierPerformanceSummary {
  supplierId: string;
  supplierName?: string;
  totalOrders?: number;
  onTimeDeliveries?: number;
  [key: string]: any;
}

export interface BudgetUtilizationSummary {
  budget?: ProcurementBudgetConfig;
  allocatedPaise?: number;
  committedRequestPaise?: number;
  orderedPoPaise?: number;
  utilizationPct?: number;
  thresholdExceeded?: boolean;
  remainingPaise?: number;
  [key: string]: any;
}

export interface ProcurementDashboardMetrics {
  totalRequests?: number;
  pendingApprovals?: number;
  openPurchaseOrders?: number;
  activeBudgetsCount?: number;
  [key: string]: any;
}

export interface Supplier {
  id: string;
  supplierId?: string;
  name?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  drugLicenseNo?: string;
  creditDays?: number;
  branchId?: string;
  active?: boolean;
  [key: string]: any;
}

export interface PurchaseOrder {
  id: string;
  orderNumber?: string;
  supplierId?: string;
  supplierName?: string;
  date?: string;
  expectedDeliveryDate?: string;
  items?: any[];
  discount?: number;
  tax?: number;
  totalAmount?: number;
  totalPaise?: number;
  itemsCount?: number;
  paymentStatus?: string;
  status?: any;
  createdBy?: string;
  branchId?: string;
  department?: string;
  procurementRequestId?: string;
  procurementRequestCode?: string;
  quotationId?: string;
  quotationCode?: string;
  receiptRef?: string;
  [key: string]: any;
}

export interface PurchaseReceipt {
  id: string;
  receiptNumber?: string;
  poId?: string;
  supplierId?: string;
  supplierName?: string;
  supplierInvoiceRef?: string;
  receivedDate?: string;
  items?: any[];
  receivedBy?: string;
  [key: string]: any;
}

export interface PurchaseInvoice {
  id: string;
  invoiceNumber?: string;
  supplierId?: string;
  supplierName?: string;
  poRef?: string;
  receiptRef?: string;
  date?: string;
  items?: any[];
  subtotal?: number;
  discount?: number;
  taxAmount?: number;
  freight?: number;
  grandTotal?: number;
  paidAmount?: number;
  outstandingAmount?: number;
  paymentStatus?: string;
  [key: string]: any;
}

export interface SupplierPayment {
  id: string;
  paymentId?: string;
  supplierId?: string;
  supplierName?: string;
  amount?: number;
  paymentMethod?: string;
  date?: string;
  recordedBy?: string;
  [key: string]: any;
}

export interface PurchaseReturn {
  id: string;
  returnNumber?: string;
  supplierId?: string;
  supplierName?: string;
  purchaseRef?: string;
  medicineName?: string;
  batchNumber?: string;
  returnQty?: number;
  reason?: string;
  date?: string;
  creditAmount?: number;
  status?: string;
  [key: string]: any;
}

export interface Expense {
  id: string;
  expenseId?: string;
  title?: string;
  category?: any;
  amount?: number;
  date?: string;
  paymentMode?: string;
  recordedBy?: string;
  branchId?: string;
  status?: any;
  [key: string]: any;
}

export interface CleaningTaskRecord {
  id: string;
  taskCode?: string;
  taskNumber?: string;
  branchId: string;
  department?: string;
  location?: string;
  status?: string;
  dueDate?: string;
  date?: string;
  assignedStaffUid?: string;
  assignedStaffName?: string;
  assignedStaffRole?: string;
  verified?: boolean;
  areaType?: string;
  areaOrEquipmentName?: string;
  cleaningCategory?: string;
  delayOrMissReason?: string;
  [key: string]: any;
}

export interface ClinicalQaReviewCase {
  id: string;
  caseNumber?: string;
  branchId?: string;
  status?: string;
  title?: string;
  dueDate?: string;
  [key: string]: any;
}

export interface ClinicalSafetyObservationRecord {
  id: string;
  observationNumber?: string;
  branchId?: string;
  status?: string;
  description?: string;
  [key: string]: any;
}

export interface EmergencyIncidentRecord {
  id: string;
  incidentNumber?: string;
  incidentCode?: string;
  title?: string;
  branchId: string;
  department?: string;
  roomOrLocation?: string;
  status: EmergencyIncidentStatus;
  severity?: string;
  category?: string;
  escalationLevel?: number;
  escalationContactNotifiedName?: string;
  description?: string;
  immediateResponse?: string;
  assignedResponderName?: string;
  assignedResponderUid?: string;
  resolutionNotes?: string;
  resolvedByName?: string;
  resolutionEvidenceKeys?: string[];
  history?: any[];
  incidentDate?: string;
  incidentTime?: string;
  reportedByName?: string;
  [key: string]: any;
}

export interface InfectionControlIncidentRecord {
  id: string;
  incidentCode?: string;
  incidentNumber?: string;
  branchId: string;
  department?: string;
  roomOrArea?: string;
  category?: string;
  severity?: string;
  title?: string;
  description?: string;
  immediateAction?: string;
  incidentDate?: string;
  incidentTime?: string;
  reportedByName?: string;
  status?: string;
  assignedReviewerUid?: string;
  resolutionNotes?: string;
  ipcExpensePaise?: number;
  restrictedSensitiveSummary?: string;
  [key: string]: any;
}

export interface PatientComplaintRecord {
  id: string;
  complaintNumber?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  status?: string;
  description?: string;
  confidential?: boolean;
  sensitivityLevel?: string;
  internalNotes?: any[];
  [key: string]: any;
}

export interface WasteComplianceExceptionRecord {
  id?: string;
  exceptionNumber?: string;
  branchId?: string;
  status?: string;
  description?: string;
  correctiveActionPlan?: string;
  assignedToName?: string;
  targetResolutionDate?: string;
  resolutionNotes?: string;
  resolvedByName?: string;
  resolutionEvidenceKeys?: string[];
  [key: string]: any;
}

export interface ImagingAppointment {
  id: string;
  appointmentNumber?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  testName?: string;
  status?: string;
  date?: string;
  time?: string;
  [key: string]: any;
}

export interface ImagingReportAttachmentRef {
  id?: string;
  storageObjectKey?: string;
  filename?: string;
  mimeType?: string;
  sizeBytes?: number;
  sha256Checksum?: string;
  [key: string]: any;
}

export interface ImagingTestCatalogItem {
  id: string;
  testCode?: string;
  name?: string;
  modality?: string;
  fee?: number;
  active?: boolean;
  [key: string]: any;
}

export interface TransportRequestRecord {
  id: string;
  requestCode?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  status?: string;
  pickupLocation?: string;
  dropLocation?: string;
  date?: string;
  [key: string]: any;
}

export interface VaccinationRecord {
  id: string;
  vaccineName?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  date?: string;
  batchNumber?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientConsentRecord {
  id: string;
  patientId?: string;
  patientName?: string;
  consentType?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface PaymentRecord {
  id: string;
  paymentNumber?: string;
  patientId?: string;
  patientName?: string;
  amount?: number;
  paymentMode?: string;
  date?: string;
  branchId?: string;
  [key: string]: any;
}

export interface PatientSafetyAlert {
  id: string;
  alertCode?: string;
  patientId?: string;
  patientName?: string;
  severity?: string;
  description?: string;
  status?: string;
  branchId?: string;
  date?: string;
  [key: string]: any;
}

export interface PatientCommunicationPreferences {
  id?: string;
  patientId?: string;
  smsEnabled?: boolean;
  emailEnabled?: boolean;
  whatsappEnabled?: boolean;
  [key: string]: any;
}

export interface MaintenanceRequestRecord {
  id: string;
  requestCode?: string;
  branchId?: string;
  category?: string;
  description?: string;
  priority?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface WorkOrderRecord {
  id: string;
  workOrderCode?: string;
  branchId?: string;
  status?: string;
  title?: string;
  [key: string]: any;
}

export interface ImagingOrder {
  id: string;
  orderNumber?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  testName?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface ImagingReportRecord {
  id: string;
  reportNumber?: string;
  orderId?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  findings?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface ClinicResource {
  id: string;
  resourceCode?: string;
  name?: string;
  branchId?: string;
  type?: string;
  active?: boolean;
  [key: string]: any;
}

export interface ResourceBooking {
  id: string;
  bookingCode?: string;
  resourceId?: string;
  branchId?: string;
  date?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffDutySchedule {
  id: string;
  staffId?: string;
  staffName?: string;
  branchId?: string;
  date?: string;
  shift?: string;
  [key: string]: any;
}

export interface StaffLeaveRequest {
  id: string;
  staffId?: string;
  staffName?: string;
  branchId?: string;
  startDate?: string;
  endDate?: string;
  status?: string;
  [key: string]: any;
}

export interface SpecialistDirectoryEntry {
  id: string;
  name?: string;
  specialization?: string;
  branchId?: string;
  phone?: string;
  email?: string;
  [key: string]: any;
}

export interface SecurityEventRecord {
  id: string;
  eventCode?: string;
  branchId?: string;
  eventType?: string;
  description?: string;
  timestamp?: string;
  [key: string]: any;
}

export interface SecurityIncidentRecord {
  id: string;
  incidentCode?: string;
  branchId?: string;
  severity?: string;
  description?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffAttendanceRecord {
  id: string;
  staffId?: string;
  staffName?: string;
  branchId?: string;
  date?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffCompetencyRecord {
  id: string;
  staffId?: string;
  staffName?: string;
  competencyTitle?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffTrainingAssignmentRecord {
  id: string;
  staffId?: string;
  staffName?: string;
  trainingTitle?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicHolidayClosure {
  id: string;
  branchId?: string;
  date?: string;
  reason?: string;
  [key: string]: any;
}

export interface StaffCredentialRecord {
  id: string;
  staffId?: string;
  staffName?: string;
  credentialName?: string;
  expiryDate?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffTrainingRecord {
  id: string;
  trainingTitle?: string;
  branchId?: string;
  date?: string;
  status?: string;
  [key: string]: any;
}

export interface InternalTrainingCertificateRecord {
  id: string;
  certificateNumber?: string;
  staffId?: string;
  staffName?: string;
  trainingTitle?: string;
  issueDate?: string;
  [key: string]: any;
}

export interface WorkforceShiftRecord {
  id: string;
  shiftName?: string;
  branchId?: string;
  startTime?: string;
  endTime?: string;
  [key: string]: any;
}

export interface VaccineCatalogueItem {
  id: string;
  vaccineCode?: string;
  name: string;
  description?: string;
  manufacturer: string;
  targetDisease: string;
  totalDosesInSeries: number;
  recommendedIntervalDays?: number;
  minAgeDays?: number;
  maxAgeDays?: number;
  eligibilityNotes?: string;
  routeOfAdministration: string;
  standardSite: string;
  billingAmountPaise: number;
  linkedMedicineId?: string;
  price?: number;
  active?: boolean;
  [key: string]: any;
}

export interface DiagnosticOrder {
  id: string;
  orderNumber?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  testName?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface DispensingRecord {
  id: string;
  dispenseNumber?: string;
  patientId?: string;
  patientName?: string;
  medicineName?: string;
  quantity?: number;
  branchId?: string;
  date?: string;
  [key: string]: any;
}

export interface FollowUpRecommendation {
  id: string;
  patientId?: string;
  patientName?: string;
  doctorId?: string;
  doctorName?: string;
  recommendedDate?: string;
  status?: string;
  notes?: string;
  [key: string]: any;
}

export interface ClinicWorkflowTask {
  id: string;
  taskNumber?: string;
  branchId?: string;
  title?: string;
  status?: string;
  dueDate?: string;
  [key: string]: any;
}

export interface WorkflowSlaPolicy {
  id: string;
  policyName?: string;
  department?: string;
  targetHours?: number;
  active?: boolean;
  [key: string]: any;
}

export interface SoftwareLicenseRecord {
  id: string;
  licenseName?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicAssetRecord {
  id?: string;
  assetCode?: string;
  name?: string;
  department?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ItSupportTicketRecord {
  id: string;
  ticketNumber?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ItDeviceAssignmentRecord {
  id: string;
  deviceCode?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ItGovernancePolicyConfig {
  id: string;
  policyName?: string;
  branchId?: string;
  active?: boolean;
  [key: string]: any;
}

export interface ServiceVendorRecord {
  id: string;
  vendorName?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface AuthUser {
  id: string;
  uid?: string;
  name: string;
  email: string;
  role: StaffRole;
  branchId?: string;
  branchIds?: string[];
  status?: AccountStatus;
  department?: string;
  clinicId?: string;
  labAuthorized?: boolean;
  clinicalAuditorAuthorized?: boolean;
  itAuthorized?: boolean;
  privacyAuthorized?: boolean;
  recoveryAuthorized?: boolean;
  safetyOfficerAuthorized?: boolean;
  occupationalHealthAuthorized?: boolean;
  auditScopeBranchIds?: string[];
  [key: string]: any;
}

export interface PayrollPolicyConfig {
  id: string;
  policyName?: string;
  branchId?: string;
  active?: boolean;
  [key: string]: any;
}

export interface SalaryPayment {
  id: string;
  paymentNumber?: string;
  staffId?: string;
  staffName?: string;
  amount?: number;
  date?: string;
  branchId?: string;
  [key: string]: any;
}

export interface TelemedicineConsentRecord {
  id: string;
  patientId?: string;
  patientName?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface TelemedicineSessionRecord {
  id: string;
  sessionCode?: string;
  patientId?: string;
  patientName?: string;
  doctorId?: string;
  doctorName?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export type TelemedicineSessionStatus = string;

export type EmergencyUrgencyLevel = string;
export type MobilityRequirement = string;
export type TransferStatus = string;
export type TransportLifecycleStatus = string;
export type TransportPriority = string;
export type TransportProviderCategory = string;
export type TransportPurpose = string;
export type VehicleStatus = string;

export interface MedicalTransferRecord {
  id: string;
  transferCode?: string;
  patientId?: string;
  patientName?: string;
  fromLocation?: string;
  toLocation?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface TransportProviderRecord {
  id: string;
  providerName?: string;
  phone?: string;
  active?: boolean;
  [key: string]: any;
}

export type PaymentMode = string;
export type VaccinationDoseStatus = string;
export type VaccineAdministrationRoute = string;

export type SuspiciousActivityDetection = any;
export type SecurityIncidentCategory = any;
export type SecurityIncidentSeverity = any;
export type SecurityIncidentStatus = any;
export type StaffAccessReviewStatus = any;

export type ComplaintCategoryConfig = any;
export type ComplaintEscalationPolicy = any;
export type ComplaintPriority = any;
export type ComplaintStatus = any;
export type FeedbackExperienceAspect = any;

export type StaffCredentialRenewalRecord = any;
export type StaffCredentialType = any;
export type StaffCredentialVerificationMethod = any;
export type StaffCredentialVerificationStatus = any;

export type EmploymentStatus = any;

export type AppraisalCategoryEvaluation = any;
export type AppraisalCycleStatus = any;
export type AppraisalEvaluationCategory = any;
export type AppraisalRecordStatus = any;
export type DevelopmentGoalStatus = any;
export type QualitativePerformanceDescriptor = any;
export type StaffAppraisalRecord = any;
export type StaffDevelopmentGoalRecord = any;
export type StaffRecognitionSupportRecord = any;
export type StaffRecognitionSupportType = any;
export type WorkflowTaskPriority = any;

export type ShiftSwapRequestRecord = any;
export type ShiftSwapRequestType = any;
export type WorkforceCoverageDepartment = any;
export type WorkforceRosterVersionRecord = any;
export type WorkforceShiftCategory = any;

export type StaffTrainingCategory = any;
export type StaffTrainingStatus = any;
export type StaffTrainingAssignmentStatus = any;
export type CompetencyResult = any;

export type OccupationalDocumentVerificationStatus = any;
export type OccupationalFitnessStatus = any;
export type OccupationalHealthAssessmentStatus = any;
export type OccupationalHealthAssessmentType = any;
export type OccupationalHealthRecord = any;
export type OccupationalWorkRestrictionType = any;
export type SafetyInspectionAreaType = any;
export type SafetyInspectionChecklistItem = any;
export type SafetyInspectionRiskLevel = any;
export type StaffWellnessProgramRecord = any;
export type StaffWellnessSupportRequestRecord = any;
export type WellnessEnergyBand = any;
export type WellnessProgramCategory = any;
export type WellnessSupportRequestCategory = any;
export type WellnessWorkloadFeel = any;
export type WorkplaceExposureCategory = any;
export type WorkplaceExposureFollowUpStatus = any;
export type WorkplaceExposureIncidentRecord = any;
export type WorkplaceSafetyInspectionRecord = any;

export type SupplierLedgerEntry = any;

export type WorkflowAutomationRuleConfig = any;
export type WorkflowTaskCategory = any;
export type WorkflowTaskLifecycleStatus = any;
export type WorkflowTaskSourceModule = any;

export type LegalRequirementReviewFrequency = any;
export type LegalRequirementTrackingStatus = any;
export type LegalVerificationOutcome = any;
export type MaintenanceRequestCategory = any;
export type MaintenanceRequestPriority = any;
export type MaintenanceRequestStatus = any;
export type ServiceVendorCategory = any;
export type WorkOrderPartItem = any;
export type WorkOrderStatus = any;

export type CertificateTemplateConfig = any;
export type CertificateType = any;
export type CertificateVerificationView = any;
export type MedicalCertificateStatus = any;

export type EducationContentCategory = any;
export type EducationContentStatus = any;
export type EducationContentType = any;
export type PatientEducationResourceRecord = any;
export type PreventiveCareProgrammeRecord = any;
export type PreventiveProgrammeCategory = any;

export type PatientSafetyAlertCategory = any;
export type PatientSafetyAlertReviewDecision = any;
export type PatientSafetyAlertSeverity = any;
export type PatientSafetyAlertSource = any;
export type PatientSafetyCapaRecord = any;
export type PatientSafetyIncidentRecord = any;
export type SafetyCapaPriority = any;
export type SafetyCapaStatus = any;
export type SafetyCapaType = any;
export type SafetyContributingFactorCategory = any;
export type SafetyIncidentCategory = any;
export type SafetyIncidentFiveWhyEntry = any;
export type SafetyIncidentReportType = any;
export type SafetyIncidentStatus = any;

export type AdrReactionType = any;
export type AdrSeverity = any;

export type AllergyCheckResult = any;
export type AllergyWarningAcknowledgement = any;
export type PrescriptionApprovalStatus = any;
export type PrescriptionItem = any;
export type PrescriptionRejectionRecord = any;
export type PrescriptionReviewStatus = any;

export type ProcedureStatus = any;
export type PreProcedureChecklistItem = any;

export type QualityCapaLinkedType = any;
export type QualityIndicatorCategory = any;
export type QualityIndicatorComputedMetricKey = any;
export type QualityIndicatorMeasurementMethod = any;
export type QualityImprovementProjectStatus = any;
export type QualityReportingPeriodType = any;
export type QualityTargetDirection = any;
export type RcaFishboneCategories = any;
export type SafetyInvestigationCase = any;
export type SafetyInvestigationCategory = any;
export type SafetyInvestigationSeverity = any;
export type SafetyInvestigationSourceModule = any;

export type ImagingModality = any;
export type ImagingWorkflowStatus = any;
export type StaffAccessReviewCycleRecord = any;

export type DocumentCategory = any;
export type InsuranceClaimRecord = any;
export type InsuranceClaimStatus = any;
export type InsuranceClaimType = any;
export type InsuranceDependentRelationship = any;
export type InsuranceDirectoryStatus = any;
export type InsurancePolicyType = any;
export type InsurancePreAuthRecord = any;
export type InsurancePreAuthStatus = any;
export type InsuranceProfileVerificationStatus = any;
export type InsuranceProviderDirectoryRecord = any;
export type InsuranceProviderType = any;
export type InsuranceSettlementMode = any;
export type PatientInsuranceProfileRecord = any;

export type ItDeviceCategory = any;
export type ItAssetCondition = any;
export type SoftwareLicenseType = any;
export type ItSupportTicketCategory = any;
export type ItSupportTicketPriority = any;
export type ItSupportTicketStatus = any;

export interface DiagnosticParameterConfig {
  parameterId?: string;
  name?: string;
  unit?: string;
  referenceRangeConfigured?: boolean;
  refMin?: number;
  refMax?: number;
  criticalRuleConfigured?: boolean;
  criticalMin?: number;
  criticalMax?: number;
  criticalRuleDescription?: string;
  [key: string]: any;
}
export type DiagnosticSample = any;
export type DiagnosticSampleStatus = any;
export type DiagnosticSampleType = any;
export type LabProcessingStatus = any;
export type CriticalBasis = any;
export type CriticalResultAlert = any;
export type DiagnosticQcConfig = any;
export type DiagnosticQcRecord = any;
export type QcReviewStatus = any;

export type LegalDocumentStatus = any;
export type LegalDocumentVisibilityScope = any;
export type LegalRenewalStatus = any;

export type ExternalMedicalRecord = any;
export type ExternalRecordCategory = any;
export type ExternalRecordFacilityType = any;
export type ExternalRecordConsentMethod = any;
export type ExternalRecordImportStatus = any;
export type ReconciledMedication = any;
export type ReconciledFinding = any;

export type AssistanceApplicationStatus = any;
export type AssistanceCategory = any;
export type AssistanceChecklistItem = any;
export type AssistanceDocumentRef = any;
export type AssistanceProgramStatus = any;
export type FinancialAssistanceApplicationRecord = any;
export type FinancialAssistanceProgramRecord = any;
export type PaymentSupportRecord = any;
export type PaymentSupportStatus = any;
export type PaymentSupportType = any;

export type CashRegisterSession = any;
export type FinancialAdjustmentActionType = any;
export type FinancialAdjustmentTargetType = any;
export type PaymentReconciliationMethod = any;
export type PaymentReconciliationRecord = any;
export type ReceivableFollowUpChannel = any;
export type ReconciliationExceptionType = any;

export type CompensationComponentCategory = any;
export type EmployeePayslipRecord = any;
export type EmploymentCategory = any;
export type PayrollCorrectionType = any;
export type PayrollRunRecord = any;
export type StaffCompensationStructure = any;

export type CleaningAreaType = any;
export type CleaningCategory = any;
export type CleaningFrequency = any;
export type EquipmentDisinfectionMethod = any;
export type HandHygieneObservationCategory = any;
export type HandHygieneObservationRecord = any;
export type HandHygieneOutcome = any;
export type HandHygieneShift = any;
export type InfectionControlAuditRecord = any;
export type InfectionControlPolicyRecord = any;
export type IpcAuditChecklistCategory = any;
export type IpcAuditChecklistItem = any;
export type IpcAuditMode = any;
export type IpcCorrectiveActionRecord = any;
export type IpcCorrectiveActionSourceType = any;
export type IpcIncidentCategory = any;
export type IpcIncidentSeverity = any;
export type IpcPolicyCategory = any;
export type IpcTrainingCategory = any;
export type StaffIpcTrainingRecord = any;

export type EmergencyDrillRecord = any;
export type EmergencyDrillType = any;
export type EmergencyEquipmentRecord = any;
export type EmergencyEquipmentType = any;
export type EmergencyIncidentCategory = any;
export type EmergencyIncidentSeverity = any;
export type FireSafetyChecklistItem = any;
export type FireSafetyInspectionMode = any;
export type FireSafetyInspectionRecord = any;
export type SafetyCorrectiveActionRecord = any;
export type SafetyCorrectiveActionSourceType = any;
export type StaffSafetyTrainingCategory = any;
export type StaffSafetyTrainingRecord = any;

export type BranchEmergencyProfile = any;
export type DisclosureRecipientCategory = any;
export type PatientDataAccessRequest = any;
export type PatientDataRequestStatus = any;
export type PatientDataRequestType = any;
export type PrivacyIncidentCategory = any;
export type PrivacyIncidentRecord = any;
export type PrivacyIncidentSeverity = any;
export type PrivacyIncidentStatus = any;
export type RetentionHoldRecord = any;
export type RetentionHoldType = any;
export type RetentionLegalReviewStatus = any;
export type RetentionRecordCategory = any;
export type RetentionReviewOutcome = any;

export type CrmCampaignStatus = any;
export type CrmEngagementTask = any;
export type CrmEngagementTaskCategory = any;
export type CrmFollowUpOutcome = any;
export type CrmMessageTemplate = any;
export type CrmTemplateCategory = any;
export type PatientRelationshipStatus = any;
export type DatePresetId = any;
export type ConsentChannel = any;
export type ConsentPurpose = any;
export type ConsentStatus = any;
export type DataExportDisclosureRecord = any;
export type DataRetentionPolicyRecord = any;
export type DisclosureApprovalStatus = any;
export type DisclosurePurpose = any;
export type IdentityVerificationStatus = any;

export type ClinicalQualityIndicatorComputedResult = any;
export type ClinicalQualityIndicatorDefinition = any;
export type ImprovementClosureDecision = any;
export type PdsaStage = any;
export type ClinicalSafetyCategory = any;
export type DoctorRiskCategory = any;
export type SafetyFlagLifecycleStatus = any;
export type SafetyLinkedRecordType = any;
export type SafetyObservationSource = any;
export type ClinicalDocumentationTemplate = any;
export type ConsultationDraftBackup = any;
export type DiagnosticOrderPriority = any;
export type ImagingOrderPriority = any;
export type CrmCampaignChannel = any;

export type AuditChecklistResponse = any;
export type AuditFindingSeverity = any;
export type ClinicalQualityAuditChecklistItem = any;
export type ClinicalQualityAuditFinding = any;
export type ClinicalQualityAuditRecord = any;
export type ClinicalQualityAuditType = any;
export type ClinicalQualityImprovementPlan = any;

export type KnowledgeVisibilityScope = any;
export type ClinicalQaChecklistFieldCheck = any;
export type ClinicalQaChecklistItemConfig = any;
export type ClinicalQaChecklistTemplate = any;
export type ClinicalQaFindingCategory = any;
export type ClinicalQaRecordType = any;
export type ClinicalQaResolutionStatus = any;
export type ClinicalQaReviewCategory = any;

export type ClinicalHandoverRecord = any;
export type ClinicalHandoverStatus = any;
export type ClinicalHandoverType = any;
export type HandoverPendingItemRef = any;
export type HandoverSbarContent = any;
export type ClinicalKnowledgeDocument = any;
export type KnowledgeDocumentStatus = any;
export type KnowledgeDocumentType = any;

export type GovernanceCommitteeRecord = any;
export type CommitteeMeetingRecord = any;
export type InternalComplianceReviewRecord = any;
export type InternalComplianceOutcome = any;
export type InternalComplianceApprovalStatus = any;
export type StaffPolicyAcknowledgementRecord = any;
export type GovernanceActionRecord = any;
export type ClinicalHandoverPriority = any;

export type DoctorMonitoringPlanRecord = any;
export type MonitoringMeasurementType = any;
export type ClinicalGovernancePolicyRecord = any;
export type ClinicalGovernancePolicyCategory = any;
export type ClinicalGovernancePolicyStatus = any;

export type ChronicConditionCategory = any;
export type ChronicConditionRecord = any;
export type ChronicConditionStatus = any;
export type ChronicReviewRecord = any;
export type ChronicReviewStatus = any;

export type BiDomainId = any;
export type BiQueryScope = any;
export type BiTrendInterval = any;
export type ClinicalCarePlanRecord = any;
export type CarePlanStatus = any;
export type CarePlanObjectiveStatus = any;

// Phase 97: Medical Gas, Oxygen Supply & Cylinder Safety Management Types
export type MedicalGasType = 'Oxygen (O2)' | 'Nitrous Oxide (N2O)' | 'Medical Air' | 'Carbon Dioxide (CO2)' | 'Nitrogen' | string;
export type CylinderStatus = 'Available' | 'In Use' | 'Empty' | 'Reserved' | 'Quarantined' | 'Maintenance Required' | 'Retired' | string;
export type CylinderOwnership = 'Owned' | 'Rented' | 'Consignment' | string;
export type CylinderCapacity = 'D-Size (Small)' | 'E-Size (Medium)' | 'F-Size (Large)' | 'G-Size' | 'H-Size (Jumbo)' | 'Manifold Bank' | string;

export interface MedicalGasCylinderRecord {
  id: string;
  cylinderCode: string;
  gasType: MedicalGasType;
  supplierId: string;
  supplierName: string;
  capacity: CylinderCapacity;
  serialNumber: string;
  batchNumber?: string;
  ownership: CylinderOwnership;
  branchId: string;
  storageLocation: string;
  acquisitionDate: string;
  lastInspectionDate?: string;
  nextInspectionDate?: string;
  status: CylinderStatus;
  hydrostaticTestDueDate?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface CylinderMovementRecord {
  id: string;
  movementCode: string;
  cylinderId: string;
  cylinderCode: string;
  branchId: string;
  movementType: 'Receipt' | 'Transfer' | 'Issue' | 'Return' | 'Quarantine' | 'Refill Dispatch' | 'Refill Return' | 'Retirement' | string;
  fromLocation?: string;
  toLocation?: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
  notes: string;
  createdAt: string;
  [key: string]: any;
}

export interface MedicalGasInspectionRecord {
  id: string;
  inspectionCode: string;
  cylinderId: string;
  cylinderCode: string;
  branchId: string;
  storageLocation: string;
  inspectorUid: string;
  inspectorName: string;
  inspectorRole: string;
  inspectionDate: string;
  outcome: 'Pass' | 'Fail' | 'Requires Review';
  checklist: Array<{ item: string; status: 'Pass' | 'Fail' | 'N/A'; observations?: string }>;
  generalObservations: string;
  safetyEscalationRequired: boolean;
  status: 'Pending Review' | 'Approved' | 'Rejected';
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface MedicalGasRefillRequestRecord {
  id: string;
  refillCode: string;
  branchId: string;
  cylinderIds: string[];
  supplierId: string;
  supplierName: string;
  status: 'Pending Approval' | 'Approved' | 'Dispatched to Supplier' | 'Received & Verified' | 'Rejected' | 'Cancelled' | string;
  requestedByUid: string;
  requestedByName: string;
  requestedAt: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  approvalNotes?: string;
  receivedByUid?: string;
  receivedByName?: string;
  receivedAt?: string;
  verificationNotes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

// Phase 98: Medical Electrical Safety, Device Testing & Electrical Compliance Types
export type ElectricalSafetyClassification =
  | 'Class I (Protective Earthing)'
  | 'Class II (Double Insulated)'
  | 'Class III (SELV)'
  | 'Applied Part Type BF'
  | 'Applied Part Type CF'
  | string;

export type ElectricalInspectionStatus = 'Pending' | 'Passed' | 'Failed' | 'Safety Review Required' | 'Out of Service' | string;

export interface MedicalElectricalSafetyRecord {
  id: string;
  assetCode: string;
  equipmentName: string;
  category: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  branchId: string;
  department: string;
  safetyClassification: ElectricalSafetyClassification;
  operationalStatus: 'Operational' | 'Safety Review Required' | 'Out of Service' | string;
  lastInspectionDate?: string;
  nextInspectionDate: string;
  responsibleInspectorUid?: string;
  responsibleInspectorName?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface MedicalElectricalInspectionRecord {
  id: string;
  inspectionCode: string;
  assetId: string;
  assetCode: string;
  branchId: string;
  department: string;
  inspectorUid: string;
  inspectorName: string;
  inspectorRole: string;
  testInstrumentId: string;
  testInstrumentCode: string;
  testInstrumentCalibrationValid: boolean;
  inspectionDate: string;
  outcome: 'Pass' | 'Fail' | 'Requires Review';
  checklist: Array<{ item: string; status: 'Pass' | 'Fail' | 'N/A'; measurementValue?: string; observations?: string }>;
  earthContinuityOhms?: number;
  insulationResistanceMohms?: number;
  earthLeakageMa?: number;
  generalObservations: string;
  status: 'Pending Review' | 'Approved' | 'Rejected';
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  linkedWorkOrderId?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

// Phase 99: Water Quality, Water Supply & Sanitation Safety Management Types
export type WaterSourceCategory =
  | 'Municipal Supply'
  | 'Borewell / Groundwater'
  | 'Storage Tank'
  | 'Drinking Water Dispenser'
  | 'Filtration & Treatment System'
  | string;

export type WaterSourceStatus = 'Operational' | 'Restricted / Boiling Advisory' | 'Out of Service' | string;
export type WaterTestStatus = 'Pending' | 'Submitted' | 'Verified' | 'Requires Review' | 'Failed' | string;

export interface WaterSourceRecord {
  id: string;
  sourceCode: string;
  sourceName: string;
  category: WaterSourceCategory;
  branchId: string;
  location: string;
  department: string;
  installationDate: string;
  providerOrSupplier?: string;
  operationalStatus: WaterSourceStatus;
  lastInspectionDate?: string;
  nextInspectionDate: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface WaterQualityTestRecord {
  id: string;
  testCode: string;
  sourceId: string;
  sourceName: string;
  branchId: string;
  collectionDate: string;
  sampleNumber: string;
  collectorName: string;
  testingLaboratory: string;
  labReportRef: string;
  parameters: Array<{ parameter: string; unit: string; measuredValue: string; standardLimit: string; outcome: 'Pass' | 'Fail' }>;
  status: WaterTestStatus;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  verificationNotes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface WaterSanitationInspectionRecord {
  id: string;
  inspectionCode: string;
  sourceId: string;
  sourceName: string;
  branchId: string;
  inspectorUid: string;
  inspectorName: string;
  inspectorRole: string;
  inspectionDate: string;
  outcome: 'Pass' | 'Fail' | 'Requires Review';
  checklist: Array<{ item: string; status: 'Pass' | 'Fail' | 'N/A'; observations?: string }>;
  status: 'Pending Review' | 'Approved' | 'Rejected';
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export type BackupCategory = string;
export type BackupExecutionJobRecord = any;
export type BackupFileFormat = string;
export type BackupPolicyConfig = any;
export type BackupPolicyFrequency = string;
export type ContinuityIncidentRecord = any;
export type ContinuityIncidentSeverity = string;
export type ContinuityIncidentStatus = string;
export type ContinuityIncidentType = string;
export type DisasterRecoveryPlanRecord = any;
export type DrCriticalityTier = string;
export type DrEscalationContact = any;
export type DrProcedureStep = any;

export interface RecoveryChecklistItem {
  id: string;
  taskTitle?: string;
  label?: string;
  checked?: boolean;
  completed?: boolean;
  assignedRole?: string;
  notes?: string;
  [key: string]: any;
}

export interface RecoveryDrillRecord {
  id: string;
  drillCode?: string;
  title?: string;
  date?: string;
  status?: string;
  branchId?: string;
  [key: string]: any;
}

export type BiActorContext = any;
export interface BiDataset {
  appointments: Appointment[];
  attendanceRecords: StaffAttendanceRecord[];
  branches: ClinicBranch[];
  cashRegisterSessions: CashRegisterSession[];
  clinicResources: ClinicResource[];
  clinicalSafetyObservations: ClinicalSafetyObservationRecord[];
  consultations: Consultation[];
  diagnosticOrders: DiagnosticOrder[];
  diagnosticQcRecords: DiagnosticQcRecord[];
  diagnosticResults: DiagnosticResultRecord[];
  dutySchedules: StaffDutySchedule[];
  emergencyIncidents: EmergencyIncidentRecord[];
  expenses: Expense[];
  financialAdjustments: FinancialAdjustmentRecord[];
  followUps: FollowUpRecommendation[];
  imagingOrders: ImagingOrder[];
  imagingReports: ImagingReportRecord[];
  invoices: Invoice[];
  ipcAudits: InfectionControlAuditRecord[];
  ipcHandHygieneObservations: HandHygieneObservationRecord[];
  ipcIncidents: InfectionControlIncidentRecord[];
  leaveRequests: StaffLeaveRequest[];
  maintenanceRequests: MaintenanceRequestRecord[];
  medicineBatches: MedicineBatch[];
  medicines: Medicine[];
  patientComplaints: PatientComplaintRecord[];
  patientFeedback: PatientFeedbackRecord[];
  patients: Patient[];
  payments: PaymentRecord[];
  payrollRuns: PayrollRunRecord[];
  purchaseInvoices: PurchaseInvoice[];
  purchaseOrders: PurchaseOrder[];
  qualityIndicatorResults: QualityIndicatorResultSnapshot[];
  qualityIndicators: QualityIndicatorConfig[];
  refunds: BillingRefund[];
  resourceBookings: ResourceBooking[];
  safetyInvestigations: SafetyInvestigationCase[];
  salaryPayments: SalaryPayment[];
  staff: StaffMember[];
  supplierPayments: SupplierPayment[];
  suppliers: Supplier[];
  visitClosures: VisitClosureRecord[];
  wasteCollections: WasteCollectionRecord[];
  wasteExceptions: WasteComplianceExceptionRecord[];
  workOrders: WorkOrderRecord[];
  workflowTasks: ClinicWorkflowTask[];
  [key: string]: any;
}
export type ClinicalQualityIndicatorCategory = string;
export type ExpenseCategory = string;
export type ExpenseStatus = string;




// --- Restored Domain Types & Interfaces (Stage 7.1) ---

export interface PaginatedBiRows<T = any> {
  rows?: T[];
  items: T[];
  total?: number;
  totalRows?: number;
  page: number;
  pageSize: number;
  totalPages: number;
  [key: string]: any;
}

export interface DailyOperatingInterval {
  start: string;
  end: string;
  label?: string;
  [key: string]: any;
}

export interface DocumentStorageRuntimeStatus {
  mode: string;
  configured: boolean;
  providerLabel: string;
  endpointConfigured: boolean;
  integrityMechanism: string;
  encryptionAtRestClaim: string;
  notes: string;
  [key: string]: any;
}

export interface EmergencyCartRecord {
  id: string;
  cartCode?: string;
  cartName?: string;
  cartType?: EmergencyCartType;
  branchId?: string;
  department?: string;
  location?: string;
  status?: string;
  currentSealNumber?: string;
  assignedStaffUid?: string;
  assignedStaffName?: string;
  [key: string]: any;
}

export type AccountStatus = 'Active' | 'Inactive' | 'active' | 'pending' | 'rejected' | 'suspended';
export type AdrReportingSource = string;
export type AdrResolutionStatus = string;
export type AllergyCategory = string;
export type AllergyInfoSource = string;
export type AllergySeverity = string;
export type AllergyVerificationStatus = string;
export type AppointmentStatus = string;
export type AppointmentType = string;
export type AssistanceAuditAction = string;
export type AttendanceStatus = string;
export type BackupIntegrityStatus = string;
export type BackupLifecycleStatus = string;
export type BillingType = string;
export interface BranchComparisonRow {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export interface BusinessContinuityDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type CashVarianceType = string;
export type CertificateValidityStatus = string;
export type CleaningTaskStatus = string;
export type ClinicAssetOperationalStatus = string;
export type ClinicClosureType = string;
export type ClinicDateFormat = string;
export type ClinicDayOfWeek = string;
export type ClinicResourceStatus = string;
export type ClinicResourceType = string;
export type ClinicTimeFormat = string;
export interface ClinicalGovernancePolicyVersion {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export interface ClinicalOpsBiAnalytics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type ClinicalQaLifecycleStatus = string;
export type ClinicalQualityAuditStatus = string;
export type ClinicalQualityIndicatorKey = string;
export type ClinicalTemplateCategory = string;
export type CommunicationDeliveryStatus = string;
export type CommunicationHistoryCategory = string;
export type ComplaintRelatedServiceType = string;
export interface ComplaintTrendAggregate {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type CorrectionField = string;
export type CrmSegmentType = string;
export type CurrencyCode = string;
export type CurrencyDisplayMode = string;
export interface DoctorProductivityMetrics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type DocumentAuditAction = string;
export type DrPlanStatus = string;
export type EducationReviewDueState = string;
export type EmergencyCartItemType = string;
export type EmergencyCartType = string;
export type EmergencyEquipmentMaintenanceStatus = string;
export type EmergencyEquipmentStatus = string;
export type EmergencyIncidentStatus = 'Reported' | 'Under Review' | 'Response Active' | 'Resolved' | 'Closed';
export interface EmergencySafetyDashboardMetrics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type EngagementAuditEntityType = string;
export type EquipmentAuditEntityType = string;
export type EquipmentDocumentType = string;
export type EquipmentRiskClassification = string;
export type EquipmentSafetyStatus = string;
export type FeedbackFollowUpStatus = string;
export type FeedbackSubmissionType = string;
export interface FinancialBiTrendPoint {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export interface FinancialBranchBreakdownRow {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export interface FinancialPerformanceBiAnalytics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type FireSafetyInspectionStatus = string;
export type FollowUpStatus = string;
export type Gender = string;
export type GovernanceActionStatus = string;
export interface GovernanceCommitteeMember {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type GrievanceSensitivityLevel = string;
export type GrievanceSubmissionChannel = string;
export interface HandoverStalenessAssessment {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type ImagingAppointmentStatus = string;
export type ImprovementPlanStatus = string;
export interface InfectionControlDashboardMetrics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type InsuranceAuditAction = string;
export type InternalCertificateStatus = string;
export type IpcAuditStatus = string;
export type IpcCorrectiveActionStatus = string;
export type IpcIncidentStatus = string;
export type IpcPolicyStatus = string;
export interface ItSupportWorkNote {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type KnowledgeAuditAction = string;
export type KnowledgeReviewDecision = string;
export type KnowledgeReviewDueState = string;
export type LabAbnormalFlag = string;
export type LeaveStatus = string;
export type LeaveType = string;
export interface LegalDocumentDashboardMetrics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type LegalStorageModeUsed = 'demo_memory_only' | 'r2_presigned_private';
export interface LongitudinalObservationPoint {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type LoyaltyEligibleActivityCategory = string;
export type LoyaltyLedgerEntryType = string;
export type LoyaltyProgrammeLifecycleStatus = string;
export interface MaintenanceDashboardMetrics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type MeasurementProvenance = string;
export type MedicineCategory = string;
export type NumberFormatLocale = string;
export type OutreachProgrammeStatus = string;
export type OutreachProgrammeType = string;
export type OutreachRegistrationStatus = string;
export interface OutreachVolunteerAssignment {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type PatientArrivalStatus = string;
export interface PatientIdentityManagementMetrics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type PatientInstructionCategory = string;
export type PatientJourneyStageStatus = string;
export type PatientPortalNavTab = string;
export interface PatientPortalSafetyNotice {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type PatientSafetyAlertStatus = string;
export type PatientVerificationMethod = string;
export type PatientVerificationStatus = string;
export interface PharmacyAvailabilityHint {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export interface PharmacyInventoryBiAnalytics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type PortalAccountType = string;
export type PortalBookingConfirmationStatus = string;
export interface PortalRescheduleRequest {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type PreventivePlanStatus = string;
export type PreventiveProgrammeStatus = string;
export type PreventiveReminderDeliveryStatus = string;
export interface PrivacyIncidentNote {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type PrivacyPreferenceUpdateSource = string;
export interface QualityDashboardMetrics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export interface QualityExperienceBiAnalytics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type RecallOutcome = string;
export type RecoveryDrillStatus = string;
export type ReferralPriority = string;
export type ReferralStatus = string;
export type RetentionHoldStatus = string;
export type RxDispensingStatus = string;
export type SafetyCorrectiveActionStatus = string;
export type SafetyInspectionStatus = string;
export type SafetyInvestigationStatus = string;
export type SafetyRcaReviewDecision = string;
export type SecurityEventOutcome = string;
export type SecurityEventSeverity = string;
export type SecurityEventType = string;
export type ServiceIncomeCategory = string;
export type ShiftType = string;
export type SlaStatusType = string;
export type SoftwareLicenseRenewalStatus = string;
export type SoftwareLicenseVerificationStatus = string;
export type StaffCredentialRenewalStatus = string;
export interface StaffMessageRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type StaffPolicyAcknowledgementStatus = string;
export type SurveyCategory = string;
export type SurveyTemplateStatus = string;
export type SuspiciousActivityRuleType = string;
export type SuspiciousDetectionStatus = string;
export type UserRole = string;
export type VendorDocumentVerificationStatus = string;
export type VendorServiceRecordType = string;
export interface VisitInvestigationItemStatus {
  kind: string;
  orderId: string;
  orderNumber?: string;
  orderStatus?: string;
  verificationStatus?: string;
  releasedToPatient?: boolean;
  summaryText?: string;
  [key: string]: any;
}
export type WaitingRoomDisplayMode = string;
export type WasteCategoryType = string;
export type WasteCollectionStatus = string;
export interface WasteDashboardMetrics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type WasteExceptionSeverity = string;
export type WasteExceptionStatus = string;
export type WasteExceptionType = string;
export interface WeekdayOperatingHours {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}
export type WellnessProgramStatus = string;
export type WellnessSupportRequestStatus = string;
export type WorkflowAutomationTriggerType = string;
export interface WorkforceCoverageGapIndicator {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface AdrHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface AdverseDrugReactionRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface AllergyHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface AppointmentSlotRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface AppraisalCycleRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface AppraisalHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface AppraisalVersionSnapshot {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface AssistanceAuditHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface AssistanceDecisionSnapshot {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface AssistancePolicyVersion {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface AuditLog {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export type AuditResult = string;

export interface BackupRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface BackupVerificationAuditEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface BatchDeductionAllocation {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface BiDateRangeResult {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export type BiReportId = string;

export interface BiomedicalComplianceDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface BranchOperatingHoursConfig {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface BranchStockTransfer {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CalendarOperationalSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CalibrationMeasurementEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export type CalibrationOutcome = string;

export interface CarePlanObjective {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CarePlanProgressRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CarePlanVersionRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CashSessionDepositEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CashSessionHandoverEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CertificateVerificationRecord {
  id?: string;
  revoked?: boolean;
  validUntil?: string;
  validityStatus?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CheckInValidationResult {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ChronicConditionHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ChronicTrendPoint {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ChronicTrendSeries {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CleaningScheduleRecord {
  id: string;
  branchId: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicAssetMaintenanceSchedule {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicAssetRepairRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicalDocumentationTemplateField {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicalHandoverDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicalQaDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicalQaFindingEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicalQaHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicalQualityAuditTrailEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicalQualityDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicalReferralRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicalRevisionSnapshot {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CommitteeMeetingAgendaItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CommitteeMeetingDecision {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CommunicationHistoryRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CommunicationMetadataCorrection {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CompensationComponentItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ComplaintHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ComplaintInternalNote {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ComplaintInternalNoteRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ComplaintPatientVisibleResponse {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ControlledBiReportResult {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ControlledBiReportSpec {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CriticalAlertHistoryEvent {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CrmCampaignRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CrmContactAttempt {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CrmDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CrmPatientOverview {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface CrmSegmentConfig {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DataPrivacyDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DataRequestDecisionHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DepartmentSetting {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DevelopmentGoalMilestone {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DiagnosticOrderedTestLine {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DiagnosticQcAuditEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DiagnosticResultEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DiagnosticResultRevision {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DischargeSummaryApprovedRxSnapshot {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DischargeSummaryInvestigationItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DischargeSummaryRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DischargeSummaryRevisionEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DisclosureAuditEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DispensingItemRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DoctorConsultationContext {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DoctorDayScheduleInterval {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DoctorDayScheduleRecord {
  id: string;
  doctorId?: string;
  doctorName?: string;
  date: string;
  bookedIntervals: DoctorDayScheduleInterval[];
  lastAppointmentId?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface QueueCounterRecord {
  id: string;
  doctorId?: string;
  doctorName?: string;
  date: string;
  nextSequence: number;
  lastAppointmentId?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface DoctorPendingInvestigationItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DoctorRiskAssessmentEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DoctorWorkspaceSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DrSystemDependency {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EmergencyAssemblyPoint {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EmergencyAuditHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EmergencyCartInspectionRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EmergencyCartTemplateItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EmergencyEvacuationRoute {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EmergencyExitPoint {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EmergencyPreparednessContact {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EmergencyReplenishmentRequestRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EmergencyResponseProcedure {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EngagementAuditRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EquipmentCalibrationRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EquipmentComplianceAuditRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EquipmentDisinfectionRecord {
  id: string;
  disinfectionCode: string;
  branchId: string;
  status?: string;
  [key: string]: any;
}

export interface EquipmentLifecycleHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EquipmentPreventivePlanRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EquipmentPrivateDocumentRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface EquipmentVendorServiceRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ExecutiveBiSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ExpenseApproval {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ExpenseApprovalPolicy {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ExternalRecordHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ExternalRecordReconciliationReview {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface FeedbackConfig {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface FeedbackConsentSnapshot {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface FeedbackFollowUpHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface FeedbackFollowUpRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface FinancialAdjustmentRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface FinancialAssistanceAnalyticsSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface FinancialOperationsReportSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface FollowUpRecallAttempt {
  id: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface GovernanceActionProgressUpdate {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface GrievanceResolutionVersion {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface HandoverAmendmentRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface HandoverAuditEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface HandoverClarificationEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface HandoverClinicalContextSnapshot {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface HrDepartmentPayrollSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface HrPayrollDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface HrWorkforceBiAnalytics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ImagingOrderedStudyLine {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ImagingReportRevision {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ImagingWorkflowEvent {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface IncidentInvestigationRevision {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface InsuranceAnalyticsSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface InsuranceAuditRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface InsuranceDocumentLink {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface InsuranceSettlementRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface InternalComplianceChecklistItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface InvestigationReviewerDecision {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface InvoiceItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface IpcAuditHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface IpcPolicyVersionSnapshot {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ItInfrastructureDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ItReminderDispatchLog {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ItSupportStatusHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface KnowledgeAuditEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface KnowledgeBaseDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface KnowledgeDocumentAttachment {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface KnowledgeDocumentVersion {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface KnowledgeReviewRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface LegalDocumentAccessAuditEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface LoyaltyEarningRule {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface LoyaltyProgramConfig {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface MaintenanceStatusHistoryItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface MedicalCertificateHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface MedicalTransferChecklistItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export type MedicineReturnCondition = string;

export interface MedicineReturnItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface MonthlyFinancialTrendPoint {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface OccupationalHealthConfidentialRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface OccupationalHealthHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface OriginalIncidentSubmissionSnapshot {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface OutreachProgrammeRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientAccount {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientAllergyRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientComplaintPortalView {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientConsentHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientCorrectionRequest {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientDocumentAuditEvent {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientEducationAnalyticsSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientEducationAuditEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientEducationBookmarkRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientEducationFeedbackRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientEducationPortalResourceView {
  id: string;
  resourceCode: string;
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  contentEn: string;
  contentHi: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export type PatientEducationShareContext = string;

export interface PatientEducationShareRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientEducationVersionSnapshot {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientGuardianRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientJourneyAnalytics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientJourneyStage {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientJourneyTimeline {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientLinkRequest {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientLoyaltySummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientPortalVisitSummaryView {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientPrivacyPreferenceVersion {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientProfileCorrectionRequest {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientSafetyAlertAcknowledgement {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientSafetyAlertAuditEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientSafetyAlertDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientSafetyAlertVersionEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientSelfMeasurementRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientVerificationHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientVisit {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientVisitInstruction {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PaymentSupportInstallment {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PayrollApprovalHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PayrollAttendanceSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PayrollCorrectionRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PayrollLineBreakdownItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PayrollPeriodRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PharmacyBranchInventorySummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PharmacySkuMovementItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PossibleDuplicateRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PreVaccinationChecklistItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PrescriptionAllergyWarning {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PrescriptionAuditCheckResult {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PreventiveCareParticipationRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PreventiveCareReminderRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface PrivacyIncidentHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ProcedureDocumentationRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface QipMilestone {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface QipReviewEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface QualityAuditHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface QualityCapaRecord {
  id: string;
  branchId: string;
  status?: string;
  targetDate?: string;
  assignedToUid?: string;
  completedByUid?: string;
  [key: string]: any;
}

export interface QualityImprovementProject {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface QualityIndicatorConfig {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface QualityIndicatorResultSnapshot {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface QualityManagementReviewRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface QueueCorrectionAuditEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface RcaAnalysisVersion {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface RcaFiveWhysEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export type RecallMethod = string;

export interface ReceiptItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ReceivableFollowUpRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ReceivableInvoiceSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ReceiverAvailabilityResult {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ReceptionDashboardMetrics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ReconciliationExceptionEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ReferralDocumentAttachment {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ReferralOutcomeRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ReferralWorkflowEvent {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ReportExportAuditRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ResourceMaintenanceRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface RetentionPolicyVersionEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface RetentionReviewDecisionRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface RoomAssignmentValidationResult {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SafetyEscalationEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SafetyIncidentAuditEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SafetyInspectionHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SafetyMonitoringDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SafetyStatusHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SatisfactionAnalyticsSlice {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SatisfactionOutreachAnalyticsSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SecurityIncidentNote {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SecurityIncidentStatusEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SecurityOperationsDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ShiftHandoverReadinessSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ShiftSwapHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffAccessReviewItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffAnnouncementRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffCompetencyHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffCredentialDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffCredentialHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffHandoverRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffInvitation {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffPerformanceDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffReadOnlyReferenceSnapshot {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffWellnessDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffWellnessParticipationRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffWorkloadAwarenessSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffWorkloadWarningItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface StockMovementRecord {
  id: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SupplierPayableSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SurveyQuestionAnswer {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SurveyQuestionDefinition {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SurveyTemplateRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface SuspiciousActivityRule {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface TaskDiscussionCommentRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface TelemedicineWorkflowEvent {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface TransportAnalyticsSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface TransportAssignmentHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface TransportAuditRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface TransportDocumentLink {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface TransportStatusHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface VaccinationConsentHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface VisitBillingReconciliationSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface VisitClosureAuditEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface VisitClosureDashboardMetrics {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface VisitClosureDocumentationCheck {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface VisitCoordinationItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface VisitCoordinationSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface VisitFollowUpSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface VisitInvestigationStatusSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface VisitPrescriptionStatusSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WaitingRoomAnnouncement {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WaitingRoomDisplayConfig {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WaitingRoomDisplayToken {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WasteAgencyVendor {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WasteCategoryConfig {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WasteChecklistItemConfig {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WasteCollectionRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WasteComplianceChecklistRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WasteCustodyHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WasteDisposalRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WasteHandoverRecord {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export type WasteQuantityUnit = string;

export interface WasteStorageLocation {
  id: string;
  name?: string;
  branchId: string;
  status?: string;
  maxHoldingHours?: number;
  categoryStock?: Record<string, { quantity: number; [key: string]: any }>;
  [key: string]: any;
}

export interface WasteStorageMovementEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WellnessSupportHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WorkOrderStatusHistoryItem {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WorkflowTaskDashboardSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WorkflowTaskEscalationEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WorkflowTaskHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WorkforceAnalyticsSummary {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WorkforceCoverageRequirement {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WorkforceRosterSnapshotShift {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WorkforceShiftAmendmentEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WorkforceShiftAssignment {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WorkloadFatiguePolicyConfig {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface WorkplaceExposureHistoryEntry {
  id?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicAutomationControlSettings {
  id?: string;
  masterAutomationEnabled: boolean;
  autoRunOnSessionStart: boolean;
  backgroundCheckCooldownMinutes: number;
  workflowAutoSweepEnabled: boolean;
  workflowDueAlertsEnabled: boolean;
  stockAutoAlertsEnabled: boolean;
  expiryAlertLeadDays: number;
  autoBlockExpiredDispense: boolean;
  queueAutoTokenAssign: boolean;
  queueAutoAssignAvailableRoom: boolean;
  waitingDisplayRefreshSeconds: number;
  followUpAutoAlertsEnabled: boolean;
  followUpOverdueGraceDays: number;
  itAutoExpiryRemindersEnabled: boolean;
  complaintSlaAutoAlertEnabled: boolean;
  workforceAutoShiftAlertEnabled: boolean;
  backupReminderEnabled: boolean;
  backupReminderIntervalDays: number;
  updatedAt?: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface AutomationModuleRunStatus {
  moduleId:
    | 'workflowSweep'
    | 'workflowDueAlerts'
    | 'pharmacyStock'
    | 'followUps'
    | 'itExpiry'
    | 'complaintsSla'
    | 'workforceShifts'
    | 'backupReminder';
  label: string;
  status: 'executed' | 'skipped' | 'disabled' | 'error';
  triggeredCount: number;
  detail: string;
}

export interface AutomationEngineRunSummary {
  mode: 'auto' | 'manual';
  executedAt: string;
  actorName: string;
  totalTriggeredCount: number;
  modules: AutomationModuleRunStatus[];
}
