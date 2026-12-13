import {
  AppNotification,
  AppPreferences,
  NotificationCategory,
  NotificationType,
  StaffRole,
} from '../types/clinic';

export const ALL_NOTIFICATION_TYPES: Array<{
  type: NotificationType;
  label: string;
  category: NotificationCategory;
}> = [
  { type: 'new_appointment', label: 'New Appointment', category: 'appointments' },
  { type: 'appointment_cancelled', label: 'Appointment Cancelled', category: 'appointments' },
  { type: 'upcoming_appointment', label: 'Upcoming Appointment', category: 'appointments' },
  { type: 'patient_checked_in', label: 'Patient Checked In', category: 'appointments' },
  { type: 'patient_waiting', label: 'Patient Waiting', category: 'appointments' },
  { type: 'patient_walk_in', label: 'Patient Added as Walk-in', category: 'appointments' },
  { type: 'queue_token_called', label: 'Queue Token Called', category: 'appointments' },
  { type: 'queue_token_paused', label: 'Queue Token Temporarily Paused', category: 'appointments' },
  { type: 'queue_token_resumed', label: 'Queue Token Resumed', category: 'appointments' },
  { type: 'room_assigned', label: 'Consultation Room Assigned', category: 'appointments' },
  { type: 'patient_no_show', label: 'Patient Marked No-Show', category: 'appointments' },
  { type: 'follow_up_reminder', label: 'Follow-up Reminder', category: 'appointments' },
  { type: 'low_stock', label: 'Low Medicine Stock', category: 'inventory' },
  { type: 'medicine_expiry', label: 'Medicine Expiry Warning', category: 'inventory' },
  { type: 'pending_supplier_payment', label: 'Pending Supplier Payment', category: 'finance' },
  { type: 'outstanding_invoice', label: 'Outstanding Patient Invoice', category: 'finance' },
  { type: 'pending_expense_approval', label: 'Pending Expense Approval', category: 'approvals' },
  { type: 'pending_staff_approval', label: 'Pending Staff Approval', category: 'approvals' },
  { type: 'admin_alert', label: 'Administrative Alert', category: 'admin' },
  { type: 'patient_link_approved', label: 'Portal Account Verified', category: 'patient_portal' },
  { type: 'patient_prescription_ready', label: 'Approved Prescription Ready', category: 'patient_portal' },
  { type: 'patient_invoice_issued', label: 'New Clinic Invoice', category: 'patient_portal' },
  { type: 'patient_payment_updated', label: 'Payment Receipt Updated', category: 'patient_portal' },
  { type: 'patient_announcement', label: 'Clinic Announcement', category: 'patient_portal' },
  { type: 'diagnostic_order_created', label: 'New Diagnostic Test Order', category: 'laboratory' },
  { type: 'sample_collection_pending', label: 'Sample Collection Pending', category: 'laboratory' },
  { type: 'lab_processing_completed', label: 'Lab Processing Completed', category: 'laboratory' },
  { type: 'lab_result_awaiting_verification', label: 'Result Awaiting Doctor Verification', category: 'laboratory' },
  { type: 'lab_report_released', label: 'Verified Lab Report Available', category: 'laboratory' },
  { type: 'sample_recollection_required', label: 'Sample Recollection Required', category: 'laboratory' },
  { type: 'lab_qc_failure', label: 'Laboratory QC Failure', category: 'laboratory' },
  { type: 'lab_sample_mismatch', label: 'Sample Order/Type Mismatch', category: 'laboratory' },
  { type: 'lab_critical_result', label: 'Critical Lab Result Flagged', category: 'laboratory' },
  { type: 'lab_critical_ack_pending', label: 'Critical Acknowledgement Pending', category: 'laboratory' },
  { type: 'lab_critical_escalated', label: 'Critical Alert Escalated', category: 'laboratory' },
  { type: 'lab_result_amended', label: 'Verified Lab Result Amended', category: 'laboratory' },
  { type: 'imaging_order_created', label: 'New Radiology / Imaging Order', category: 'radiology' },
  { type: 'imaging_appointment_scheduled', label: 'Imaging Appointment Scheduled', category: 'radiology' },
  { type: 'imaging_appointment_rescheduled', label: 'Imaging Appointment Rescheduled', category: 'radiology' },
  { type: 'imaging_appointment_cancelled', label: 'Imaging Appointment Cancelled', category: 'radiology' },
  { type: 'imaging_procedure_updated', label: 'Imaging Procedure Status Updated', category: 'radiology' },
  { type: 'imaging_report_verified', label: 'Imaging Report Verified', category: 'radiology' },
  { type: 'imaging_report_released', label: 'Verified Imaging Report Available', category: 'radiology' },
  { type: 'imaging_report_amended', label: 'Verified Imaging Report Amended', category: 'radiology' },
  { type: 'referral_created', label: 'New Clinical Referral', category: 'referrals' },
  { type: 'referral_approved', label: 'Clinical Referral Approved', category: 'referrals' },
  { type: 'referral_accepted', label: 'Specialist Referral Accepted', category: 'referrals' },
  { type: 'referral_declined', label: 'Specialist Referral Declined', category: 'referrals' },
  { type: 'referral_appointment_scheduled', label: 'Referral Appointment Scheduled', category: 'referrals' },
  { type: 'referral_outcome_recorded', label: 'Specialist Referral Outcome Recorded', category: 'referrals' },
  { type: 'referral_follow_up_due', label: 'Referral Follow-up Due', category: 'referrals' },
  { type: 'care_plan_created', label: 'New Clinical Care Plan', category: 'care_plans' },
  { type: 'care_plan_approved', label: 'Clinical Care Plan Approved', category: 'care_plans' },
  { type: 'care_plan_updated', label: 'Clinical Care Plan Updated', category: 'care_plans' },
  { type: 'care_plan_review_due', label: 'Care Plan Review Due', category: 'care_plans' },
  { type: 'care_plan_progress_added', label: 'Care Plan Progress Added', category: 'care_plans' },
  { type: 'procedure_scheduled', label: 'Procedure Scheduled', category: 'procedures' },
  { type: 'procedure_approved', label: 'Procedure Approved', category: 'procedures' },
  { type: 'procedure_checklist_completed', label: 'Procedure Checklist Completed', category: 'procedures' },
  { type: 'procedure_documented', label: 'Procedure Documented', category: 'procedures' },
  { type: 'procedure_cancelled', label: 'Procedure Cancelled', category: 'procedures' },
  { type: 'vaccination_scheduled', label: 'Vaccination Scheduled', category: 'vaccinations' },
  { type: 'vaccination_administered', label: 'Vaccination Administered', category: 'vaccinations' },
  { type: 'vaccination_cancelled', label: 'Vaccination Cancelled', category: 'vaccinations' },
  { type: 'vaccination_next_dose_recommended', label: 'Next Vaccination Dose Due', category: 'vaccinations' },
  { type: 'feedback_submitted', label: 'Patient Feedback Received', category: 'service_quality' },
  { type: 'complaint_submitted', label: 'Patient Complaint Submitted', category: 'service_quality' },
  { type: 'complaint_assigned', label: 'Complaint Assigned', category: 'service_quality' },
  { type: 'complaint_status_updated', label: 'Complaint Status Updated', category: 'service_quality' },
  { type: 'complaint_clarification_requested', label: 'Complaint Clarification Requested', category: 'service_quality' },
  { type: 'complaint_clarification_submitted', label: 'Patient Clarification Provided', category: 'service_quality' },
  { type: 'complaint_resolved', label: 'Complaint Resolved', category: 'service_quality' },
  { type: 'complaint_reopened', label: 'Complaint Reopened', category: 'service_quality' },
  { type: 'grievance_acknowledged', label: 'Grievance Acknowledged', category: 'service_quality' },
  { type: 'grievance_resolution_proposed', label: 'Grievance Resolution Proposed', category: 'service_quality' },
  { type: 'grievance_overdue_reminder', label: 'Overdue Grievance Reminder', category: 'service_quality' },
  { type: 'grievance_recovery_task', label: 'Service Recovery Task Created', category: 'service_quality' },
  { type: 'grievance_closed', label: 'Grievance Closed', category: 'service_quality' },
  { type: 'policy_review_request', label: 'Policy Review Request', category: 'clinical_governance' },
  { type: 'policy_published', label: 'Policy Published', category: 'clinical_governance' },
  { type: 'policy_acknowledgement_request', label: 'Policy Acknowledgement Request', category: 'clinical_governance' },
  { type: 'committee_action_assigned', label: 'Governance Committee Action Assigned', category: 'clinical_governance' },
  { type: 'governance_action_overdue', label: 'Governance Action Overdue Warning', category: 'clinical_governance' },
  { type: 'certificate_pending_approval', label: 'Certificate Awaiting Doctor Approval', category: 'medical_certificates' },
  { type: 'certificate_approved', label: 'Certificate Approved by Doctor', category: 'medical_certificates' },
  { type: 'certificate_issued', label: 'Medical Certificate Issued', category: 'medical_certificates' },
  { type: 'certificate_revoked', label: 'Medical Certificate Revoked', category: 'medical_certificates' },
  { type: 'certificate_replaced', label: 'Medical Certificate Replaced', category: 'medical_certificates' },
  { type: 'external_record_uploaded', label: 'External Medical Record Uploaded', category: 'external_records' },
  { type: 'external_record_under_review', label: 'External Record Under Doctor Review', category: 'external_records' },
  { type: 'external_record_accepted', label: 'External Record Accepted by Doctor', category: 'external_records' },
  { type: 'external_record_rejected', label: 'External Record Review Concluded', category: 'external_records' },
  { type: 'external_record_clarification_requested', label: 'External Record Clarification Requested', category: 'external_records' },
  { type: 'chronic_review_scheduled', label: 'Chronic Monitoring Review Scheduled', category: 'chronic_care' },
  { type: 'chronic_review_upcoming', label: 'Upcoming Chronic Care Review', category: 'chronic_care' },
  { type: 'chronic_review_missed', label: 'Missed Chronic Care Review', category: 'chronic_care' },
  { type: 'chronic_plan_updated', label: 'Monitoring Plan Approved or Updated', category: 'chronic_care' },
  { type: 'safety_observation_reported', label: 'Clinical Safety Observation Reported', category: 'clinical_safety' },
  { type: 'safety_review_assigned', label: 'Clinical Safety Review Assigned', category: 'clinical_safety' },
  { type: 'safety_review_overdue', label: 'Clinical Safety Review Overdue', category: 'clinical_safety' },
  { type: 'safety_doctor_assessed', label: 'Doctor Clinical Safety Assessment Recorded', category: 'clinical_safety' },
  { type: 'safety_escalation_triggered', label: 'Clinical Safety Escalation Alert', category: 'clinical_safety' },
  { type: 'safety_instruction_released', label: 'Doctor Safety Guidance Published', category: 'clinical_safety' },
  { type: 'safety_case_reopened', label: 'Clinical Safety Case Reopened', category: 'clinical_safety' },
  { type: 'qa_review_assigned', label: 'Clinical QA Review Assigned', category: 'clinical_qa' },
  { type: 'qa_clarification_requested', label: 'QA Clarification Requested', category: 'clinical_qa' },
  { type: 'qa_correction_requested', label: 'QA Versioned Correction Requested', category: 'clinical_qa' },
  { type: 'qa_review_completed', label: 'Clinical QA Review Resolved', category: 'clinical_qa' },
  { type: 'qa_review_overdue', label: 'Clinical QA Review Overdue', category: 'clinical_qa' },
  { type: 'task_assigned', label: 'New Workflow Task Assigned', category: 'tasks' },
  { type: 'task_reassigned', label: 'Workflow Task Reassigned', category: 'tasks' },
  { type: 'task_due_reminder', label: 'Task Due Date Reminder', category: 'tasks' },
  { type: 'task_overdue_escalated', label: 'Overdue Task Escalated', category: 'tasks' },
  { type: 'task_clarification_requested', label: 'Task Clarification Requested', category: 'tasks' },
  { type: 'task_completed', label: 'Workflow Task Completed', category: 'tasks' },
  { type: 'visit_closed', label: 'Visit Closed & Post-Visit Summary Ready', category: 'patient_portal' },
  { type: 'discharge_summary_approved', label: 'Doctor-Signed Discharge Summary Ready', category: 'patient_portal' },
  { type: 'billing_reconciliation_pending', label: 'Visit Billing Reconciliation Review', category: 'finance' },
  { type: 'maintenance_request_created', label: 'New Clinic Maintenance Request', category: 'maintenance' },
  { type: 'maintenance_request_approved', label: 'Maintenance Request Approved', category: 'maintenance' },
  { type: 'maintenance_request_rejected', label: 'Maintenance Request Rejected', category: 'maintenance' },
  { type: 'work_order_assigned', label: 'Maintenance Work Order Assigned', category: 'maintenance' },
  { type: 'work_order_completed', label: 'Maintenance Work Order Completed', category: 'maintenance' },
  { type: 'asset_safety_restored', label: 'Asset Clinical Safety Verified & Restored', category: 'maintenance' },
  { type: 'waste_collection_recorded', label: 'Biomedical Waste Collection Recorded', category: 'biomedical_waste' },
  { type: 'waste_storage_overdue', label: 'Temporary Waste Storage Overdue Alert', category: 'biomedical_waste' },
  { type: 'waste_handover_created', label: 'Authorized Waste Handover Logged', category: 'biomedical_waste' },
  { type: 'waste_disposal_confirmed', label: 'Waste Disposal Confirmation Verified', category: 'biomedical_waste' },
  { type: 'waste_exception_reported', label: 'Waste Compliance Exception Reported', category: 'biomedical_waste' },
  { type: 'waste_corrective_action_assigned', label: 'Waste Corrective Action Assigned', category: 'biomedical_waste' },
  { type: 'emergency_inspection_scheduled', label: 'Fire Safety Inspection Scheduled', category: 'emergency_safety' },
  { type: 'emergency_inspection_overdue', label: 'Fire Safety Inspection Overdue', category: 'emergency_safety' },
  { type: 'emergency_inspection_failed', label: 'Fire Safety Inspection Failed', category: 'emergency_safety' },
  { type: 'emergency_inspection_verified', label: 'Fire Safety Inspection Verified', category: 'emergency_safety' },
  { type: 'emergency_incident_reported', label: 'Emergency Incident Reported', category: 'emergency_safety' },
  { type: 'emergency_incident_escalated', label: 'Emergency Incident Escalated', category: 'emergency_safety' },
  { type: 'emergency_incident_resolved', label: 'Emergency Incident Resolved', category: 'emergency_safety' },
  { type: 'emergency_drill_scheduled', label: 'Emergency Drill Scheduled', category: 'emergency_safety' },
  { type: 'emergency_drill_completed', label: 'Emergency Drill Completed', category: 'emergency_safety' },
  { type: 'safety_corrective_action_assigned', label: 'Safety Corrective Action Assigned', category: 'emergency_safety' },
  { type: 'safety_corrective_action_verified', label: 'Safety Corrective Action Verified', category: 'emergency_safety' },
  { type: 'ipc_policy_published', label: 'Infection Prevention Policy Published', category: 'infection_control' },
  { type: 'ipc_hand_hygiene_noncompliant', label: 'Hand Hygiene Non-Compliance Observed', category: 'infection_control' },
  { type: 'ipc_cleaning_task_overdue', label: 'Cleaning / Disinfection Task Overdue', category: 'infection_control' },
  { type: 'ipc_cleaning_task_missed', label: 'Cleaning / Disinfection Task Missed', category: 'infection_control' },
  { type: 'ipc_equipment_disinfection_defect', label: 'Equipment Disinfection Defect Reported', category: 'infection_control' },
  { type: 'ipc_incident_reported', label: 'Infection Control Incident Reported', category: 'infection_control' },
  { type: 'ipc_incident_escalated', label: 'Infection Control Incident Action Required', category: 'infection_control' },
  { type: 'ipc_incident_resolved', label: 'Infection Control Incident Resolved', category: 'infection_control' },
  { type: 'ipc_audit_scheduled', label: 'Infection Control Audit Scheduled', category: 'infection_control' },
  { type: 'ipc_audit_findings', label: 'Infection Control Audit Findings Logged', category: 'infection_control' },
  { type: 'ipc_corrective_action_assigned', label: 'IPC Corrective Action Assigned', category: 'infection_control' },
  { type: 'ipc_corrective_action_verified', label: 'IPC Corrective Action Verified', category: 'infection_control' },
  { type: 'ipc_training_refresher_due', label: 'Staff IPC Training Refresher Due', category: 'infection_control' },
  { type: 'quality_indicator_threshold_missed', label: 'Quality Indicator Target Missed', category: 'quality_management' },
  { type: 'quality_investigation_assigned', label: 'Safety Investigation Assigned', category: 'quality_management' },
  { type: 'quality_investigation_rca_reviewed', label: 'Investigation RCA Decision Recorded', category: 'quality_management' },
  { type: 'quality_investigation_closed', label: 'Safety Investigation Closed', category: 'quality_management' },
  { type: 'quality_capa_assigned', label: 'Quality CAPA Assigned', category: 'quality_management' },
  { type: 'quality_capa_completed', label: 'Quality CAPA Ready for Verification', category: 'quality_management' },
  { type: 'quality_capa_verified', label: 'Quality CAPA Verified', category: 'quality_management' },
  { type: 'quality_capa_overdue', label: 'Quality CAPA Overdue', category: 'quality_management' },
  { type: 'quality_capa_escalated', label: 'Overdue Quality CAPA Escalated', category: 'quality_management' },
  { type: 'quality_project_milestone_due', label: 'Quality Project Milestone Due', category: 'quality_management' },
  { type: 'quality_review_finalized', label: 'Quality Management Review Finalized', category: 'quality_management' },
  { type: 'legal_doc_verification_pending', label: 'Legal Document Awaiting Verification', category: 'legal_documents' },
  { type: 'legal_doc_verified', label: 'Legal Document Verified by Admin', category: 'legal_documents' },
  { type: 'legal_doc_rejected', label: 'Legal Document Rejected', category: 'legal_documents' },
  { type: 'legal_doc_needs_correction', label: 'Legal Document Needs Correction', category: 'legal_documents' },
  { type: 'legal_doc_expiring_soon', label: 'License / Permit Expiring Soon', category: 'legal_documents' },
  { type: 'legal_doc_expired', label: 'License / Permit Expired', category: 'legal_documents' },
  { type: 'legal_renewal_task_assigned', label: 'Renewal Task Assigned', category: 'legal_documents' },
  { type: 'legal_renewal_overdue', label: 'Legal Renewal Task Overdue', category: 'legal_documents' },
  { type: 'legal_renewal_completed', label: 'Renewal Version Issued', category: 'legal_documents' },
  { type: 'legal_requirement_review_due', label: 'Regulatory Requirement Review Due', category: 'legal_documents' },
  { type: 'procurement_request_submitted', label: 'Procurement Request Submitted', category: 'procurement' },
  { type: 'procurement_request_approved', label: 'Procurement Request Approved', category: 'procurement' },
  { type: 'procurement_request_rejected', label: 'Procurement Request Rejected', category: 'procurement' },
  { type: 'procurement_amendment_requested', label: 'Procurement Amendment Requested', category: 'procurement' },
  { type: 'procurement_po_created', label: 'Purchase Order Generated', category: 'procurement' },
  { type: 'procurement_partial_delivery', label: 'Partial Delivery Recorded', category: 'procurement' },
  { type: 'procurement_completed', label: 'Procurement Order Completed', category: 'procurement' },
  { type: 'procurement_quotation_added', label: 'Supplier Quotation Recorded', category: 'procurement' },
  { type: 'procurement_budget_threshold', label: 'Procurement Budget Threshold Alert', category: 'procurement' },
  { type: 'procurement_vendor_issue_logged', label: 'Vendor Performance Issue Logged', category: 'procurement' },
  { type: 'cash_session_opened', label: 'Cash Register Session Opened', category: 'finance' },
  { type: 'cash_session_handover', label: 'Cash Register Handover Recorded', category: 'finance' },
  { type: 'cash_session_closed', label: 'Cash Register Session Closed', category: 'finance' },
  { type: 'cash_variance_flagged', label: 'Significant Cash Variance Flagged', category: 'finance' },
  { type: 'cash_variance_reviewed', label: 'Cash Session Variance Reviewed', category: 'finance' },
  { type: 'reconciliation_exception_flagged', label: 'Payment Reconciliation Exception Flagged', category: 'finance' },
  { type: 'reconciliation_finalized', label: 'Payment Reconciliation Finalized', category: 'finance' },
  { type: 'financial_adjustment_recorded', label: 'Financial Adjustment Recorded', category: 'finance' },
  { type: 'hr_compensation_updated', label: 'Compensation Structure Updated', category: 'admin' },
  { type: 'payroll_period_created', label: 'Payroll Period Created', category: 'approvals' },
  { type: 'payroll_submitted_review', label: 'Payroll Run Submitted for Review', category: 'approvals' },
  { type: 'payroll_approved', label: 'Payroll Run Approved', category: 'approvals' },
  { type: 'payroll_paid', label: 'Salary Payment Recorded', category: 'finance' },
  { type: 'payroll_correction_logged', label: 'Payroll Correction Recorded', category: 'approvals' },
  { type: 'payslip_generated', label: 'Private Payslip Available', category: 'finance' },
  { type: 'hr_attendance_exception', label: 'Payroll Attendance Exception Flagged', category: 'admin' },
  { type: 'it_asset_registered', label: 'IT Asset Registered', category: 'it_infrastructure' },
  { type: 'it_warranty_expiring', label: 'IT Asset Warranty Expiring Soon', category: 'it_infrastructure' },
  { type: 'it_warranty_expired', label: 'IT Asset Warranty Expired', category: 'it_infrastructure' },
  { type: 'it_license_renewal_due', label: 'Software License Renewal Due', category: 'it_infrastructure' },
  { type: 'it_license_expired', label: 'Software License Expired', category: 'it_infrastructure' },
  { type: 'it_support_submitted', label: 'IT Support Ticket Submitted', category: 'it_infrastructure' },
  { type: 'it_support_assigned', label: 'IT Support Ticket Assigned', category: 'it_infrastructure' },
  { type: 'it_support_status_updated', label: 'IT Support Ticket Updated', category: 'it_infrastructure' },
  { type: 'it_device_assigned', label: 'IT Device Assigned', category: 'it_infrastructure' },
  { type: 'it_device_returned', label: 'IT Device Returned', category: 'it_infrastructure' },
  { type: 'it_device_transferred', label: 'IT Device Transferred', category: 'it_infrastructure' },
  { type: 'security_event_flagged', label: 'Security Event Flagged', category: 'security' },
  { type: 'suspicious_activity_detected', label: 'Suspicious Activity Detected', category: 'security' },
  { type: 'security_incident_created', label: 'Security Incident Created', category: 'security' },
  { type: 'security_incident_assigned', label: 'Security Incident Assigned', category: 'security' },
  { type: 'security_incident_status_updated', label: 'Security Incident Status Updated', category: 'security' },
  { type: 'staff_access_review_initiated', label: 'Staff Access Review Initiated', category: 'security' },
  { type: 'staff_access_review_completed', label: 'Staff Access Review Completed', category: 'security' },
  { type: 'privacy_consent_updated', label: 'Patient Consent Updated', category: 'data_privacy' },
  { type: 'privacy_consent_withdrawn', label: 'Patient Consent Withdrawn', category: 'data_privacy' },
  { type: 'privacy_data_request_submitted', label: 'Patient Data Request Submitted', category: 'data_privacy' },
  { type: 'privacy_data_request_updated', label: 'Patient Data Request Updated', category: 'data_privacy' },
  { type: 'privacy_disclosure_requested', label: 'Data Disclosure Approval Pending', category: 'data_privacy' },
  { type: 'privacy_disclosure_approved', label: 'Data Disclosure Approved', category: 'data_privacy' },
  { type: 'privacy_retention_review_due', label: 'Data Retention Review Due', category: 'data_privacy' },
  { type: 'privacy_incident_reported', label: 'Privacy Incident Reported', category: 'data_privacy' },
  { type: 'privacy_incident_updated', label: 'Privacy Incident Status Updated', category: 'data_privacy' },
  { type: 'backup_job_completed', label: 'Manual Clinic Backup Completed', category: 'business_continuity' },
  { type: 'backup_job_failed', label: 'Clinic Backup Job Failed', category: 'business_continuity' },
  { type: 'backup_verification_failed', label: 'Backup Integrity Verification Failed', category: 'business_continuity' },
  { type: 'backup_retention_review_due', label: 'Backup Retention Review Due', category: 'business_continuity' },
  { type: 'dr_plan_review_due', label: 'Disaster Recovery Plan Review Due', category: 'business_continuity' },
  { type: 'recovery_drill_completed', label: 'Isolated Recovery Drill Completed', category: 'business_continuity' },
  { type: 'continuity_incident_reported', label: 'Business Continuity Incident Reported', category: 'business_continuity' },
  { type: 'continuity_incident_updated', label: 'Continuity Incident Status Updated', category: 'business_continuity' },
  { type: 'kb_submitted_for_review', label: 'Protocol / SOP Submitted for Review', category: 'knowledge_base' },
  { type: 'kb_reviewer_assigned', label: 'Knowledge Base Reviewer Assigned', category: 'knowledge_base' },
  { type: 'kb_approved', label: 'Protocol / SOP Approved', category: 'knowledge_base' },
  { type: 'kb_rejected', label: 'Protocol / SOP Rejected', category: 'knowledge_base' },
  { type: 'kb_published', label: 'Protocol / SOP Published', category: 'knowledge_base' },
  { type: 'kb_review_due', label: 'Protocol / SOP Review Due', category: 'knowledge_base' },
  { type: 'psi_incident_reported', label: 'Safety Incident / Near Miss Reported', category: 'patient_safety_incidents' },
  { type: 'psi_investigator_assigned', label: 'Safety Investigation Assigned', category: 'patient_safety_incidents' },
  { type: 'psi_investigation_due', label: 'Safety Investigation Review Due', category: 'patient_safety_incidents' },
  { type: 'psi_rca_recorded', label: 'Incident RCA Revision Recorded', category: 'patient_safety_incidents' },
  { type: 'psi_capa_assigned', label: 'Safety CAPA Action Assigned', category: 'patient_safety_incidents' },
  { type: 'psi_capa_due_soon', label: 'Safety CAPA Due Soon', category: 'patient_safety_incidents' },
  { type: 'psi_capa_overdue', label: 'Safety CAPA Action Overdue', category: 'patient_safety_incidents' },
  { type: 'psi_capa_verification_requested', label: 'Safety CAPA Verification Requested', category: 'patient_safety_incidents' },
  { type: 'psi_capa_verified', label: 'Safety CAPA Action Verified', category: 'patient_safety_incidents' },
  { type: 'psi_incident_resolved', label: 'Safety Incident Resolved / Closed', category: 'patient_safety_incidents' },
  { type: 'handover_assigned', label: 'Clinical / Shift Handover Assigned', category: 'clinical_handovers' },
  { type: 'handover_ack_requested', label: 'Handover Acknowledgement Requested', category: 'clinical_handovers' },
  { type: 'handover_clarification_requested', label: 'Handover Clarification Requested', category: 'clinical_handovers' },
  { type: 'handover_overdue', label: 'Handover Acknowledgement Overdue', category: 'clinical_handovers' },
  { type: 'handover_reassigned', label: 'Clinical Handover Reassigned', category: 'clinical_handovers' },
  { type: 'handover_completed', label: 'Clinical Handover Completed', category: 'clinical_handovers' },
  { type: 'psa_verification_requested', label: 'Safety Alert Verification Requested', category: 'patient_safety_alerts' },
  { type: 'psa_alert_verified', label: 'High-Priority Safety Alert Verified', category: 'patient_safety_alerts' },
  { type: 'psa_review_due', label: 'Safety Alert Review Due', category: 'patient_safety_alerts' },
  { type: 'psa_review_overdue', label: 'Safety Alert Review Overdue', category: 'patient_safety_alerts' },
  { type: 'psa_reviewer_assigned', label: 'Safety Alert Reviewer Assigned', category: 'patient_safety_alerts' },
  { type: 'cqi_target_missed', label: 'Clinical Quality Indicator Below Target', category: 'clinical_quality_indicators' },
  { type: 'cqi_audit_assigned', label: 'Quality Audit Assigned', category: 'clinical_quality_indicators' },
  { type: 'cqi_audit_review_requested', label: 'Quality Audit Review Requested', category: 'clinical_quality_indicators' },
  { type: 'cqi_audit_approved', label: 'Quality Audit Approved / Closed', category: 'clinical_quality_indicators' },
  { type: 'cqi_improvement_plan_assigned', label: 'PDSA Improvement Plan Assigned', category: 'clinical_quality_indicators' },
  { type: 'cqi_improvement_due_soon', label: 'PDSA Improvement Plan Due Soon', category: 'clinical_quality_indicators' },
  { type: 'cqi_improvement_overdue', label: 'PDSA Improvement Plan Overdue', category: 'clinical_quality_indicators' },
  { type: 'cqi_improvement_closed', label: 'PDSA Improvement Plan Closed', category: 'clinical_quality_indicators' },
  { type: 'credential_submitted', label: 'Staff Credential Submitted for Verification', category: 'staff_credentials' },
  { type: 'credential_verified', label: 'Staff Credential Verified', category: 'staff_credentials' },
  { type: 'credential_rejected', label: 'Staff Credential Verification Rejected', category: 'staff_credentials' },
  { type: 'credential_suspended', label: 'Staff Credential Suspended', category: 'staff_credentials' },
  { type: 'credential_expiring_soon', label: 'Staff Credential Renewal Due Soon', category: 'staff_credentials' },
  { type: 'credential_expired', label: 'Staff Credential Expired', category: 'staff_credentials' },
  { type: 'credential_renewal_submitted', label: 'Credential Renewal Application Submitted', category: 'staff_credentials' },
  { type: 'shift_assigned', label: 'New Duty Shift Assigned', category: 'staff_scheduling' },
  { type: 'roster_published', label: 'Duty Roster Published', category: 'staff_scheduling' },
  { type: 'schedule_changed', label: 'Duty Schedule Amended', category: 'staff_scheduling' },
  { type: 'shift_swap_requested', label: 'Shift Swap / Replacement Requested', category: 'staff_scheduling' },
  { type: 'shift_swap_decided', label: 'Shift Swap Decision Recorded', category: 'staff_scheduling' },
  { type: 'upcoming_shift_reminder', label: 'Upcoming Duty Shift Reminder', category: 'staff_scheduling' },
  { type: 'unfilled_shift_alert', label: 'Unfilled Duty Shift Alert', category: 'staff_scheduling' },
  { type: 'appraisal_cycle_opened', label: 'Appraisal Cycle Opened', category: 'staff_performance' },
  { type: 'appraisal_assigned', label: 'Staff Appraisal Assigned', category: 'staff_performance' },
  { type: 'appraisal_self_assessment_submitted', label: 'Self-Assessment Submitted', category: 'staff_performance' },
  { type: 'appraisal_review_completed', label: 'Manager Appraisal Review Completed', category: 'staff_performance' },
  { type: 'appraisal_revision_requested', label: 'Appraisal Revision Requested', category: 'staff_performance' },
  { type: 'appraisal_approved_closed', label: 'Appraisal Approved & Closed', category: 'staff_performance' },
  { type: 'performance_goal_due', label: 'Development Goal Review Due', category: 'staff_performance' },
  { type: 'wellness_program_published', label: 'Wellness Programme Published', category: 'staff_wellness' },
  { type: 'oh_assessment_assigned', label: 'Occupational Health Review Assigned', category: 'staff_wellness' },
  { type: 'oh_restriction_review_due', label: 'Work Restriction Review Due', category: 'staff_wellness' },
  { type: 'oh_followup_reminder', label: 'Occupational Health Follow-Up Due', category: 'staff_wellness' },
  { type: 'exposure_incident_escalated', label: 'Workplace Exposure Incident Escalated', category: 'staff_wellness' },
  { type: 'safety_inspection_assigned', label: 'Safety Inspection Assigned', category: 'staff_wellness' },
  { type: 'safety_corrective_action_due', label: 'Safety Corrective Action Due', category: 'staff_wellness' },
  { type: 'wellness_support_assigned', label: 'Staff Support Request Assigned', category: 'staff_wellness' },
  { type: 'education_submitted_review', label: 'Patient Education Guide Submitted for Review', category: 'patient_education' },
  { type: 'education_approved', label: 'Patient Education Guide Approved by Doctor', category: 'patient_education' },
  { type: 'education_published', label: 'Patient Education Guide Published', category: 'patient_education' },
  { type: 'education_archived', label: 'Patient Education Guide Archived / Withdrawn', category: 'patient_education' },
  { type: 'education_review_due', label: 'Patient Education Content Review Due', category: 'patient_education' },
  { type: 'education_resource_shared', label: 'Educational Health Guide Shared', category: 'patient_education' },
  { type: 'preventive_care_reminder', label: 'Preventive Care Awareness Reminder', category: 'patient_education' },
  { type: 'assistance_application_submitted', label: 'Financial Assistance Application Submitted', category: 'financial_assistance' },
  { type: 'assistance_application_assigned', label: 'Financial Assistance Reviewer Assigned', category: 'financial_assistance' },
  { type: 'assistance_info_requested', label: 'Financial Assistance Additional Info Requested', category: 'financial_assistance' },
  { type: 'assistance_info_submitted', label: 'Financial Assistance Info Submitted', category: 'financial_assistance' },
  { type: 'assistance_first_approved', label: 'Assistance First-Level Approval Recorded', category: 'financial_assistance' },
  { type: 'assistance_approved', label: 'Financial Assistance Approved', category: 'financial_assistance' },
  { type: 'assistance_partially_approved', label: 'Financial Assistance Partially Approved', category: 'financial_assistance' },
  { type: 'assistance_rejected', label: 'Financial Assistance Rejected', category: 'financial_assistance' },
  { type: 'assistance_subsidy_applied', label: 'Assistance Subsidy Applied to Invoice', category: 'financial_assistance' },
  { type: 'payment_support_requested', label: 'Payment Support Plan Requested', category: 'financial_assistance' },
  { type: 'payment_support_approved', label: 'Payment Support Plan Approved', category: 'financial_assistance' },
  { type: 'payment_support_rejected', label: 'Payment Support Plan Rejected', category: 'financial_assistance' },
  { type: 'payment_support_installment_due', label: 'Payment Support Installment Reminder', category: 'financial_assistance' },
  { type: 'payment_support_completed', label: 'Payment Support Plan Completed', category: 'financial_assistance' },
  { type: 'insurance_profile_submitted', label: 'Insurance Profile Submitted for Verification', category: 'insurance_claims' },
  { type: 'insurance_profile_verified', label: 'Insurance Profile Verified', category: 'insurance_claims' },
  { type: 'insurance_profile_rejected', label: 'Insurance Profile Rejected', category: 'insurance_claims' },
  { type: 'insurance_profile_expiring', label: 'Insurance Policy Expiring / Expired', category: 'insurance_claims' },
  { type: 'preauth_submitted', label: 'Pre-Authorization Request Submitted', category: 'insurance_claims' },
  { type: 'preauth_query_raised', label: 'Pre-Authorization Query Raised', category: 'insurance_claims' },
  { type: 'preauth_query_responded', label: 'Pre-Authorization Query Responded', category: 'insurance_claims' },
  { type: 'preauth_approved', label: 'Pre-Authorization Decision Recorded', category: 'insurance_claims' },
  { type: 'preauth_rejected', label: 'Pre-Authorization Declined', category: 'insurance_claims' },
  { type: 'claim_submitted', label: 'Insurance Claim Submitted', category: 'insurance_claims' },
  { type: 'claim_query_raised', label: 'Insurer Claim Query Raised', category: 'insurance_claims' },
  { type: 'claim_query_responded', label: 'Insurer Claim Query Responded', category: 'insurance_claims' },
  { type: 'claim_approved', label: 'Insurance Claim Decision Recorded', category: 'insurance_claims' },
  { type: 'claim_rejected', label: 'Insurance Claim Rejected', category: 'insurance_claims' },
  { type: 'claim_settled', label: 'Insurance Settlement Reconciled', category: 'insurance_claims' },
  { type: 'claim_appealed', label: 'Insurance Claim Appeal / Resubmission Logged', category: 'insurance_claims' },
  { type: 'transport_requested', label: 'Patient Transport Requested', category: 'patient_transport' },
  { type: 'transport_approved', label: 'Patient Transport Approved', category: 'patient_transport' },
  { type: 'transport_assigned', label: 'Transport Vehicle Assigned', category: 'patient_transport' },
  { type: 'transport_rescheduled', label: 'Transport Schedule Updated', category: 'patient_transport' },
  { type: 'transport_cancelled', label: 'Transport Request Cancelled', category: 'patient_transport' },
  { type: 'transport_arrived', label: 'Transport Arrived', category: 'patient_transport' },
  { type: 'transport_handover_completed', label: 'Transport Handover Completed', category: 'patient_transport' },
  { type: 'transport_emergency_escalated', label: 'Emergency Transport Escalation Confirmed', category: 'patient_transport' },
  { type: 'transfer_authorized', label: 'Inter-Facility Transfer Authorized', category: 'patient_transport' },
  { type: 'transfer_acknowledged', label: 'Receiving Facility Handover Acknowledged', category: 'patient_transport' },
  { type: 'survey_published', label: 'Patient Satisfaction Survey Published', category: 'community_outreach' },
  { type: 'survey_response_received', label: 'Patient Survey Response Received', category: 'service_quality' },
  { type: 'feedback_followup_assigned', label: 'Experience Follow-Up Assigned', category: 'service_quality' },
  { type: 'feedback_escalated_to_complaint', label: 'Feedback Escalated to Complaint', category: 'service_quality' },
  { type: 'loyalty_points_awarded', label: 'Non-Cash Loyalty Points Updated', category: 'community_outreach' },
  { type: 'loyalty_policy_updated', label: 'Loyalty Programme Policy Updated', category: 'community_outreach' },
  { type: 'outreach_event_published', label: 'Community Outreach Event Published', category: 'community_outreach' },
  { type: 'outreach_registration_confirmed', label: 'Community Outreach Registration Confirmed', category: 'community_outreach' },
  { type: 'equipment_calibration_due', label: 'Medical Equipment Calibration Due / Overdue', category: 'biomedical_equipment' },
  { type: 'equipment_calibration_failed', label: 'Medical Equipment Calibration Failed', category: 'biomedical_equipment' },
  { type: 'equipment_maintenance_overdue', label: 'Preventive Maintenance Overdue', category: 'biomedical_equipment' },
  { type: 'equipment_out_of_service', label: 'Equipment Marked Out of Service', category: 'biomedical_equipment' },
  { type: 'equipment_return_to_service_pending', label: 'Return-to-Service Approval Requested', category: 'biomedical_equipment' },
  { type: 'equipment_return_to_service_approved', label: 'Equipment Returned to Service', category: 'biomedical_equipment' },
  { type: 'equipment_safety_warning', label: 'Clinical Equipment Safety Warning', category: 'biomedical_equipment' },
  { type: 'emergency_cart_inspection_due', label: 'Crash Cart Inspection Due', category: 'emergency_carts' },
  { type: 'emergency_cart_inspection_overdue', label: 'Crash Cart Inspection Overdue', category: 'emergency_carts' },
  { type: 'emergency_cart_inspection_failed', label: 'Crash Cart Inspection Failed', category: 'emergency_carts' },
  { type: 'emergency_cart_inspection_approved', label: 'Crash Cart Inspection Approved', category: 'emergency_carts' },
  { type: 'emergency_cart_seal_broken', label: 'Crash Cart Seal Broken — Inspection Required', category: 'emergency_carts' },
  { type: 'emergency_cart_sealed', label: 'Crash Cart Sealed Ready', category: 'emergency_carts' },
  { type: 'emergency_cart_shortage_detected', label: 'Crash Cart Supply Shortage Detected', category: 'emergency_carts' },
  { type: 'emergency_cart_expired_item', label: 'Crash Cart Expired or Recalled Item', category: 'emergency_carts' },
  { type: 'emergency_replenishment_requested', label: 'Crash Cart Replenishment Requested', category: 'emergency_carts' },
  { type: 'emergency_replenishment_approved', label: 'Crash Cart Replenishment Approved', category: 'emergency_carts' },
  { type: 'emergency_replenishment_fulfilled', label: 'Crash Cart Replenishment Fulfilled', category: 'emergency_carts' },
  { type: 'emergency_cart_out_of_service', label: 'Crash Cart Marked Out of Service', category: 'emergency_carts' },
  { type: 'emergency_event_reported', label: 'Emergency Code Event Reported', category: 'emergency_coordination' },
  { type: 'emergency_event_acknowledged', label: 'Emergency Code Event Acknowledged', category: 'emergency_coordination' },
  { type: 'emergency_team_dispatched', label: 'Emergency Response Team Assigned / Dispatched', category: 'emergency_coordination' },
  { type: 'emergency_escalated', label: 'Emergency Response Escalated', category: 'emergency_coordination' },
  { type: 'emergency_stabilized', label: 'Emergency Event Scene / Patient Stabilized', category: 'emergency_coordination' },
  { type: 'emergency_transferred', label: 'Emergency Medical Transfer Initiated', category: 'emergency_coordination' },
  { type: 'emergency_event_closed', label: 'Emergency Response Event Closed', category: 'emergency_coordination' },
  { type: 'emergency_review_submitted', label: 'Post-Incident Review Submitted', category: 'emergency_coordination' },
  { type: 'emergency_review_approved', label: 'Post-Incident Review Approved', category: 'emergency_coordination' },
  { type: 'emergency_corrective_action_assigned', label: 'Emergency Corrective Action Assigned', category: 'emergency_coordination' },
  { type: 'emergency_corrective_action_overdue', label: 'Emergency Corrective Action Overdue', category: 'emergency_coordination' },
];

export const ROLE_ALLOWED_CATEGORIES: Record<StaffRole, NotificationCategory[]> = {
  Admin: ['appointments', 'inventory', 'finance', 'approvals', 'admin', 'patient_portal', 'laboratory', 'radiology', 'telemedicine', 'referrals', 'care_plans', 'procedures', 'vaccinations', 'service_quality', 'medical_certificates', 'external_records', 'clinical_safety', 'chronic_care', 'clinical_qa', 'tasks', 'maintenance', 'biomedical_waste', 'emergency_safety', 'infection_control', 'quality_management', 'legal_documents', 'procurement', 'it_infrastructure', 'security', 'data_privacy', 'business_continuity', 'knowledge_base', 'patient_safety_incidents', 'clinical_handovers', 'patient_safety_alerts', 'clinical_quality_indicators', 'clinical_governance', 'staff_credentials', 'staff_scheduling', 'staff_performance', 'staff_wellness', 'patient_education', 'financial_assistance', 'insurance_claims', 'patient_transport', 'community_outreach', 'biomedical_equipment', 'emergency_carts', 'emergency_coordination'],
  Doctor: ['appointments', 'admin', 'laboratory', 'radiology', 'telemedicine', 'referrals', 'care_plans', 'procedures', 'vaccinations', 'service_quality', 'medical_certificates', 'external_records', 'clinical_safety', 'chronic_care', 'clinical_qa', 'tasks', 'maintenance', 'biomedical_waste', 'emergency_safety', 'infection_control', 'quality_management', 'legal_documents', 'procurement', 'it_infrastructure', 'data_privacy', 'business_continuity', 'knowledge_base', 'patient_safety_incidents', 'clinical_handovers', 'patient_safety_alerts', 'clinical_quality_indicators', 'clinical_governance', 'staff_credentials', 'staff_scheduling', 'staff_performance', 'staff_wellness', 'patient_education', 'financial_assistance', 'insurance_claims', 'patient_transport', 'community_outreach', 'biomedical_equipment', 'emergency_carts', 'emergency_coordination'],
  Receptionist: ['appointments', 'admin', 'patient_portal', 'laboratory', 'radiology', 'telemedicine', 'referrals', 'care_plans', 'procedures', 'vaccinations', 'service_quality', 'medical_certificates', 'external_records', 'clinical_safety', 'chronic_care', 'clinical_qa', 'tasks', 'maintenance', 'biomedical_waste', 'emergency_safety', 'infection_control', 'quality_management', 'legal_documents', 'procurement', 'it_infrastructure', 'data_privacy', 'business_continuity', 'knowledge_base', 'patient_safety_incidents', 'clinical_handovers', 'clinical_quality_indicators', 'clinical_governance', 'staff_scheduling', 'staff_performance', 'staff_wellness', 'patient_education', 'financial_assistance', 'insurance_claims', 'patient_transport', 'community_outreach', 'biomedical_equipment', 'emergency_coordination'],
  Pharmacist: ['inventory', 'admin', 'laboratory', 'radiology', 'telemedicine', 'vaccinations', 'service_quality', 'clinical_safety', 'chronic_care', 'clinical_qa', 'tasks', 'maintenance', 'biomedical_waste', 'emergency_safety', 'infection_control', 'quality_management', 'legal_documents', 'procurement', 'it_infrastructure', 'business_continuity', 'knowledge_base', 'patient_safety_incidents', 'clinical_handovers', 'patient_safety_alerts', 'clinical_quality_indicators', 'clinical_governance', 'staff_credentials', 'staff_scheduling', 'staff_performance', 'staff_wellness', 'patient_education', 'financial_assistance', 'biomedical_equipment', 'emergency_carts', 'emergency_coordination'],
  Accountant: ['finance', 'approvals', 'admin', 'service_quality', 'tasks', 'maintenance', 'biomedical_waste', 'emergency_safety', 'infection_control', 'quality_management', 'legal_documents', 'procurement', 'it_infrastructure', 'business_continuity', 'clinical_quality_indicators', 'clinical_governance', 'staff_wellness', 'financial_assistance', 'insurance_claims', 'patient_transport'],
};

const SENSITIVE_MEDICAL_PATTERNS: RegExp[] = [
  /\bdiagnosis\b[:\s-]*/gi,
  /\bsymptoms?\b[:\s-]*/gi,
  /\ballerg(?:y|ies)\b[:\s-]*/gi,
  /\bclinical\s*notes?\b[:\s-]*/gi,
  /\bchronic\s*conditions?\b[:\s-]*/gi,
  /\bblood\s*pressure\b[:\s-]*/gi,
  /\bprescription\s*details?\b[:\s-]*/gi,
];

/**
 * Strips any clinical/medical phrasing from notification titles or messages
 * so notifications never leak protected patient medical details.
 */
export function sanitizeNotificationText(text: string, maxLength: number = 220): string {
  let clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  for (const rx of SENSITIVE_MEDICAL_PATTERNS) {
    clean = clean.replace(rx, '[redacted clinical term] ');
  }
  if (clean.length > maxLength) {
    return `${clean.slice(0, maxLength - 3)}...`;
  }
  return clean;
}

export function getAuthorizedRolesForNotification(
  category: NotificationCategory,
  requestedRoles?: StaffRole[]
): StaffRole[] {
  const validRoles: StaffRole[] = ['Admin', 'Doctor', 'Receptionist', 'Pharmacist', 'Accountant'];
  const defaultByCategory: Record<NotificationCategory, StaffRole[]> = {
    appointments: ['Admin', 'Doctor', 'Receptionist'],
    inventory: ['Admin', 'Pharmacist'],
    finance: ['Admin', 'Accountant'],
    approvals: ['Admin', 'Accountant'],
    admin: ['Admin'],
    patient_portal: ['Admin', 'Receptionist'],
    laboratory: ['Admin', 'Doctor', 'Pharmacist', 'Receptionist'],
    radiology: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
    telemedicine: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
    referrals: ['Admin', 'Doctor', 'Receptionist'],
    care_plans: ['Admin', 'Doctor', 'Receptionist'],
    procedures: ['Admin', 'Doctor', 'Receptionist'],
    vaccinations: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
    service_quality: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
    medical_certificates: ['Admin', 'Doctor', 'Receptionist'],
    external_records: ['Admin', 'Doctor', 'Receptionist'],
    clinical_safety: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
    chronic_care: ['Admin', 'Doctor', 'Receptionist'],
    clinical_qa: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
    tasks: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist', 'Accountant'],
    maintenance: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist', 'Accountant'],
    biomedical_waste: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist', 'Accountant'],
    emergency_safety: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist', 'Accountant'],
    infection_control: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist', 'Accountant'],
    quality_management: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist', 'Accountant'],
    legal_documents: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist', 'Accountant'],
    procurement: ['Admin', 'Accountant', 'Pharmacist'],
    it_infrastructure: ['Admin'],
    security: ['Admin'],
    data_privacy: ['Admin', 'Doctor', 'Receptionist'],
    business_continuity: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist', 'Accountant'],
    knowledge_base: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
    patient_safety_incidents: ['Admin', 'Doctor'],
    clinical_handovers: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
    patient_safety_alerts: ['Admin', 'Doctor', 'Pharmacist'],
    clinical_quality_indicators: ['Admin', 'Doctor', 'Pharmacist', 'Receptionist'],
    clinical_governance: ['Admin', 'Doctor', 'Pharmacist', 'Receptionist', 'Accountant'],
    staff_training: ['Admin', 'Doctor', 'Pharmacist', 'Receptionist', 'Accountant'],
    staff_credentials: ['Admin', 'Doctor', 'Pharmacist'],
    staff_scheduling: ['Admin', 'Doctor', 'Pharmacist', 'Receptionist'],
    staff_performance: ['Admin', 'Doctor', 'Pharmacist', 'Receptionist'],
    staff_wellness: ['Admin', 'Doctor', 'Pharmacist', 'Receptionist'],
    patient_education: ['Admin', 'Doctor', 'Pharmacist', 'Receptionist'],
    financial_assistance: ['Admin', 'Accountant'],
    insurance_claims: ['Admin', 'Accountant', 'Receptionist'],
    patient_transport: ['Admin', 'Doctor', 'Receptionist'],
    community_outreach: ['Admin', 'Doctor', 'Receptionist'],
    biomedical_equipment: ['Admin', 'Doctor', 'Pharmacist', 'Receptionist'],
    emergency_carts: ['Admin', 'Doctor', 'Pharmacist'],
    emergency_coordination: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
  };

  if (!requestedRoles || requestedRoles.length === 0) {
    return defaultByCategory[category];
  }

  const filtered = requestedRoles.filter((r) => validRoles.includes(r));
  if (!filtered.includes('Admin')) {
    filtered.push('Admin');
  }
  return Array.from(new Set(filtered));
}

export function buildNotificationDedupKey(params: {
  type: NotificationType;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  relatedRecordId?: string;
  title?: string;
}): string {
  const scope = params.recipientUid
    ? `uid_${params.recipientUid}`
    : `roles_${(params.recipientRoles || []).slice().sort().join('_')}`;
  const rec = params.relatedRecordId ? params.relatedRecordId.trim() : 'none';
  const titleSlug = (params.title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return `${params.type}__${scope}__${rec}__${titleSlug}`.slice(0, 128);
}

export function shouldSuppressDuplicateNotification(
  existing: AppNotification[],
  candidate: Pick<AppNotification, 'type' | 'recipientUid' | 'recipientRoles' | 'relatedRecordId' | 'title' | 'dedupKey' | 'createdAt'>,
  windowMinutes: number = 60
): AppNotification | null {
  const candKey =
    candidate.dedupKey ||
    buildNotificationDedupKey({
      type: candidate.type,
      recipientUid: candidate.recipientUid,
      recipientRoles: candidate.recipientRoles,
      relatedRecordId: candidate.relatedRecordId,
      title: candidate.title,
    });
  const candMs = Date.parse(candidate.createdAt || '') || Date.now();
  const windowMs = Math.max(1, windowMinutes) * 60 * 1000;

  for (const item of existing) {
    const itemKey =
      item.dedupKey ||
      buildNotificationDedupKey({
        type: item.type,
        recipientUid: item.recipientUid,
        recipientRoles: item.recipientRoles,
        relatedRecordId: item.relatedRecordId,
        title: item.title,
      });
    if (itemKey !== candKey) continue;
    if (candidate.dedupKey && item.dedupKey === candidate.dedupKey) {
      return item;
    }
    const itemMs = Date.parse(item.createdAt || '') || 0;
    if (Math.abs(candMs - itemMs) <= windowMs) {
      return item;
    }
  }
  return null;
}

export function createSafeNotification(params: {
  id?: string;
  recipientUid?: string;
  recipientPatientId?: string;
  recipientRoles?: StaffRole[];
  title: string;
  message: string;
  type: NotificationType;
  category: NotificationCategory;
  relatedRecordId?: string;
  actionModule?: AppNotification['actionModule'];
  createdByUid?: string;
  priority?: 'normal' | 'high';
  dedupKey?: string;
  isEssentialSecurity?: boolean;
}): AppNotification {
  const safeTitle = sanitizeNotificationText(params.title, 96);
  const safeMessage = sanitizeNotificationText(params.message, 220);
  const normalizedRoles = params.recipientUid
    ? []
    : getAuthorizedRolesForNotification(params.category, params.recipientRoles);
  const dedupKey =
    params.dedupKey?.trim().slice(0, 128) ||
    buildNotificationDedupKey({
      type: params.type,
      recipientUid: params.recipientUid,
      recipientRoles: normalizedRoles,
      relatedRecordId: params.relatedRecordId,
      title: safeTitle,
    });

  return {
    id: params.id || `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    ...(params.recipientUid ? { recipientUid: params.recipientUid } : {}),
    ...(params.recipientPatientId ? { recipientPatientId: params.recipientPatientId } : {}),
    recipientRoles: normalizedRoles,
    title: safeTitle,
    message: safeMessage,
    type: params.type,
    category: params.category,
    ...(params.relatedRecordId ? { relatedRecordId: params.relatedRecordId } : {}),
    ...(params.actionModule ? { actionModule: params.actionModule } : {}),
    createdAt: new Date().toISOString(),
    ...(params.createdByUid ? { createdByUid: params.createdByUid } : {}),
    readByUids: [],
    priority: params.priority || 'normal',
    dedupKey,
    ...(params.isEssentialSecurity ? { isEssentialSecurity: true } : {}),
  };
}

export function canUserViewNotification(
  notif: AppNotification,
  uid: string | undefined,
  role: StaffRole | undefined,
  prefs?: AppPreferences['notificationPreferences']
): boolean {
  if (!role || !uid) return false;

  // Direct UID match always visible to that recipient
  if (notif.recipientUid) {
    if (notif.recipientUid !== uid) return false;
  } else {
    // Role-based match must pass BOTH notification recipientRoles AND role's allowed categories
    if (!notif.recipientRoles.includes(role)) return false;
    const allowedCats = ROLE_ALLOWED_CATEGORIES[role] || [];
    if (role !== 'Admin' && !allowedCats.includes(notif.category)) return false;
  }

  if (prefs) {
    if (notif.category === 'appointments' && !prefs.appointments) return false;
    if (notif.category === 'inventory' && !prefs.inventory) return false;
    if (notif.category === 'finance' && !prefs.finance) return false;
    if (notif.category === 'approvals' && !prefs.approvals) return false;
    if (notif.category === 'admin' && !prefs.adminAlerts) return false;
    if (notif.category === 'patient_portal' && !prefs.appointments) return false;
    if (notif.category === 'laboratory' && prefs.laboratory === false) return false;
    if (notif.category === 'radiology' && prefs.radiology === false) return false;
    if (notif.category === 'clinical_qa' && prefs.clinicalQa === false) return false;
    if (notif.category === 'tasks' && prefs.tasks === false) return false;
  }

  return true;
}

/**
 * Phase 47: Privacy-safe clinical safety notifications (excludes PII and clinical diagnoses).
 */
export function buildClinicalSafetyNotification(params: {
  type:
    | 'safety_observation_reported'
    | 'safety_review_assigned'
    | 'safety_review_overdue'
    | 'safety_doctor_assessed'
    | 'safety_escalation_triggered'
    | 'safety_instruction_released'
    | 'safety_case_reopened';
  safetyId: string;
  safetyReference: string;
  branchId: string;
  recipientUid?: string;
  recipientPatientId?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  priority?: 'normal' | 'high';
  titleOverride?: string;
  messageOverride?: string;
}): AppNotification {
  const titles: Record<typeof params.type, string> = {
    safety_observation_reported: `Safety Observation ${params.safetyReference}`,
    safety_review_assigned: `Safety Review Assigned (${params.safetyReference})`,
    safety_review_overdue: `Overdue Safety Review (${params.safetyReference})`,
    safety_doctor_assessed: `Doctor Assessment Recorded (${params.safetyReference})`,
    safety_escalation_triggered: `Safety Escalation Alert (${params.safetyReference})`,
    safety_instruction_released: `Doctor Safety Guidance (${params.safetyReference})`,
    safety_case_reopened: `Safety Case Reopened (${params.safetyReference})`,
  };
  const messages: Record<typeof params.type, string> = {
    safety_observation_reported: `Staff concern ${params.safetyReference} logged in branch ${params.branchId} and awaiting clinician review.`,
    safety_review_assigned: `Safety observation ${params.safetyReference} assigned for doctor review in branch ${params.branchId}.`,
    safety_review_overdue: `Open safety case ${params.safetyReference} has passed its scheduled review date.`,
    safety_doctor_assessed: `Verified doctor assessment updated for safety case ${params.safetyReference}.`,
    safety_escalation_triggered: `Escalation logged for safety case ${params.safetyReference}; clinician acknowledgement required.`,
    safety_instruction_released: `Your doctor published updated safety guidance under reference ${params.safetyReference}.`,
    safety_case_reopened: `Safety case ${params.safetyReference} was reopened for additional clinical review.`,
  };

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientPatientId: params.recipientPatientId,
    recipientRoles: params.recipientRoles ?? ['Doctor', 'Admin'],
    title: params.titleOverride || titles[params.type],
    message: params.messageOverride || messages[params.type],
    type: params.type,
    category: 'clinical_safety',
    relatedRecordId: params.safetyId,
    actionModule: 'clinicalSafety',
    createdByUid: params.createdByUid,
    priority:
      params.priority ||
      (params.type === 'safety_escalation_triggered' || params.type === 'safety_review_overdue'
        ? 'high'
        : 'normal'),
    dedupKey: `${params.type}__${params.safetyId}__${params.recipientUid || 'roles'}`,
  });
}

/**
 * Phase 48: Privacy-safe clinical quality assurance notifications (excludes patient PII & clinical diagnoses).
 */
export function buildClinicalQaNotification(params: {
  type:
    | 'qa_review_assigned'
    | 'qa_clarification_requested'
    | 'qa_correction_requested'
    | 'qa_review_completed'
    | 'qa_review_overdue';
  caseId: string;
  caseReference: string;
  recordReference: string;
  branchId: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  priority?: 'normal' | 'high';
}): AppNotification {
  const titles: Record<typeof params.type, string> = {
    qa_review_assigned: `QA Review Assigned (${params.caseReference})`,
    qa_clarification_requested: `QA Clarification Requested (${params.caseReference})`,
    qa_correction_requested: `QA Correction Requested (${params.caseReference})`,
    qa_review_completed: `QA Review Completed (${params.caseReference})`,
    qa_review_overdue: `Overdue QA Review (${params.caseReference})`,
  };
  const messages: Record<typeof params.type, string> = {
    qa_review_assigned: `Documentation review case ${params.caseReference} (${params.recordReference}) assigned in branch ${params.branchId}.`,
    qa_clarification_requested: `Clarification requested on documentation case ${params.caseReference} (${params.recordReference}) in branch ${params.branchId}.`,
    qa_correction_requested: `Authorized versioned correction requested for ${params.recordReference} under review ${params.caseReference}.`,
    qa_review_completed: `Quality review case ${params.caseReference} (${params.recordReference}) was resolved in branch ${params.branchId}.`,
    qa_review_overdue: `Quality review case ${params.caseReference} (${params.recordReference}) has passed its scheduled due date.`,
  };

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Doctor', 'Admin'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'clinical_qa',
    relatedRecordId: params.caseId,
    actionModule: 'clinicalQa',
    createdByUid: params.createdByUid,
    priority:
      params.priority ||
      (params.type === 'qa_review_overdue' || params.type === 'qa_correction_requested'
        ? 'high'
        : 'normal'),
    dedupKey: `${params.type}__${params.caseId}__${params.recipientUid || 'roles'}`,
  });
}

/**
 * Phase 49: Privacy-safe clinical workflow task notifications (omits patient names, clinical diagnoses, and sensitive PHI).
 */
export function buildWorkflowTaskNotification(params: {
  type:
    | 'task_assigned'
    | 'task_reassigned'
    | 'task_due_reminder'
    | 'task_overdue_escalated'
    | 'task_clarification_requested'
    | 'task_completed';
  taskId: string;
  taskReference: string;
  taskTitle: string;
  branchId: string;
  departmentName?: string;
  dueDate?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  priority?: 'normal' | 'high';
  dedupSuffix?: string;
}): AppNotification {
  const cleanTitle = sanitizeNotificationText(params.taskTitle, 72);
  const deptLabel = params.departmentName ? ` · ${params.departmentName}` : '';
  const duePart = params.dueDate ? ` (due ${params.dueDate})` : '';
  const titles: Record<typeof params.type, string> = {
    task_assigned: `Task Assigned (${params.taskReference})`,
    task_reassigned: `Task Reassigned (${params.taskReference})`,
    task_due_reminder: `Task Due Reminder (${params.taskReference})`,
    task_overdue_escalated: `Overdue Task Escalated (${params.taskReference})`,
    task_clarification_requested: `Task Clarification Needed (${params.taskReference})`,
    task_completed: `Task Completed (${params.taskReference})`,
  };
  const messages: Record<typeof params.type, string> = {
    task_assigned: `Workflow task ${params.taskReference}: "${cleanTitle}" assigned in branch ${params.branchId}${deptLabel}${duePart}.`,
    task_reassigned: `Workflow task ${params.taskReference}: "${cleanTitle}" was reassigned in branch ${params.branchId}${deptLabel}${duePart}.`,
    task_due_reminder: `Reminder for workflow task ${params.taskReference}: "${cleanTitle}"${duePart} in branch ${params.branchId}.`,
    task_overdue_escalated: `Overdue escalation raised for workflow task ${params.taskReference} ("${cleanTitle}") in branch ${params.branchId}${duePart}.`,
    task_clarification_requested: `Clarification requested on workflow task ${params.taskReference}: "${cleanTitle}" in branch ${params.branchId}.`,
    task_completed: `Workflow task ${params.taskReference}: "${cleanTitle}" was marked completed in branch ${params.branchId}.`,
  };

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'tasks',
    relatedRecordId: params.taskId,
    actionModule: 'tasks',
    createdByUid: params.createdByUid,
    priority:
      params.priority ||
      (params.type === 'task_overdue_escalated' || params.type === 'task_clarification_requested'
        ? 'high'
        : 'normal'),
    dedupKey: `${params.type}__${params.taskId}__${params.recipientUid || 'roles'}${
      params.dedupSuffix ? `__${params.dedupSuffix}` : ''
    }`,
  });
}

export function buildQualityManagementNotification(params: {
  type:
    | 'quality_indicator_threshold_missed'
    | 'quality_investigation_assigned'
    | 'quality_investigation_rca_reviewed'
    | 'quality_investigation_closed'
    | 'quality_capa_assigned'
    | 'quality_capa_completed'
    | 'quality_capa_verified'
    | 'quality_capa_overdue'
    | 'quality_capa_escalated'
    | 'quality_project_milestone_due'
    | 'quality_review_finalized';
  recordId: string;
  referenceCode: string;
  branchId: string;
  titleDetail?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  priority?: 'normal' | 'high';
}): AppNotification {
  const detail = params.titleDetail ? `: ${sanitizeNotificationText(params.titleDetail, 64)}` : '';
  const titles: Record<typeof params.type, string> = {
    quality_indicator_threshold_missed: `Indicator Target Missed (${params.referenceCode})`,
    quality_investigation_assigned: `Investigation Assigned (${params.referenceCode})`,
    quality_investigation_rca_reviewed: `RCA Reviewed (${params.referenceCode})`,
    quality_investigation_closed: `Investigation Closed (${params.referenceCode})`,
    quality_capa_assigned: `Quality CAPA Assigned (${params.referenceCode})`,
    quality_capa_completed: `CAPA Awaiting Independent Verification (${params.referenceCode})`,
    quality_capa_verified: `Quality CAPA Verified (${params.referenceCode})`,
    quality_capa_overdue: `Overdue Quality CAPA (${params.referenceCode})`,
    quality_capa_escalated: `Overdue Quality CAPA Escalated (${params.referenceCode})`,
    quality_project_milestone_due: `QIP Review / Milestone Due (${params.referenceCode})`,
    quality_review_finalized: `Management Review Finalized (${params.referenceCode})`,
  };
  const messages: Record<typeof params.type, string> = {
    quality_indicator_threshold_missed: `Quality indicator ${params.referenceCode} missed its configured branch target in branch ${params.branchId}${detail}.`,
    quality_investigation_assigned: `Safety process investigation ${params.referenceCode} assigned in branch ${params.branchId}${detail}.`,
    quality_investigation_rca_reviewed: `RCA review decision recorded on investigation ${params.referenceCode} in branch ${params.branchId}${detail}.`,
    quality_investigation_closed: `Investigation ${params.referenceCode} closed in branch ${params.branchId}${detail}.`,
    quality_capa_assigned: `Corrective & preventive action ${params.referenceCode} assigned in branch ${params.branchId}${detail}.`,
    quality_capa_completed: `CAPA ${params.referenceCode} marked completed and ready for independent verification in branch ${params.branchId}.`,
    quality_capa_verified: `CAPA ${params.referenceCode} independently verified in branch ${params.branchId}.`,
    quality_capa_overdue: `CAPA ${params.referenceCode} in branch ${params.branchId} has passed its target completion date.`,
    quality_capa_escalated: `Overdue CAPA ${params.referenceCode} escalated in branch ${params.branchId}${detail}.`,
    quality_project_milestone_due: `Quality Improvement Project ${params.referenceCode} has a review or milestone approaching in branch ${params.branchId}.`,
    quality_review_finalized: `Management Review ${params.referenceCode} was finalized for branch ${params.branchId}${detail}.`,
  };

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin', 'Doctor'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'quality_management',
    relatedRecordId: params.recordId,
    actionModule: 'qualityManagement',
    createdByUid: params.createdByUid,
    priority:
      params.priority ||
      (params.type === 'quality_capa_overdue' || params.type === 'quality_capa_escalated'
        ? 'high'
        : 'normal'),
    dedupKey: `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

export function buildLegalDocumentNotification(params: {
  type:
    | 'legal_doc_verification_pending'
    | 'legal_doc_verified'
    | 'legal_doc_rejected'
    | 'legal_doc_needs_correction'
    | 'legal_doc_expiring_soon'
    | 'legal_doc_expired'
    | 'legal_renewal_task_assigned'
    | 'legal_renewal_overdue'
    | 'legal_renewal_completed'
    | 'legal_requirement_review_due';
  recordId: string;
  referenceCode: string;
  branchId: string;
  documentTitle?: string;
  intervalDays?: number;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  priority?: 'normal' | 'high';
  dedupKey?: string;
}): AppNotification {
  const cleanTitle = params.documentTitle
    ? `: ${sanitizeNotificationText(params.documentTitle, 64)}`
    : '';
  const windowPart = params.intervalDays ? ` (${params.intervalDays}d window)` : '';
  const titles: Record<typeof params.type, string> = {
    legal_doc_verification_pending: `Legal Document Verification Needed (${params.referenceCode})`,
    legal_doc_verified: `Legal Document Verified (${params.referenceCode})`,
    legal_doc_rejected: `Legal Document Rejected (${params.referenceCode})`,
    legal_doc_needs_correction: `Legal Document Needs Correction (${params.referenceCode})`,
    legal_doc_expiring_soon: `License Expiring Soon (${params.referenceCode})`,
    legal_doc_expired: `License Expired (${params.referenceCode})`,
    legal_renewal_task_assigned: `Renewal Task Assigned (${params.referenceCode})`,
    legal_renewal_overdue: `Overdue Renewal Task (${params.referenceCode})`,
    legal_renewal_completed: `Renewed Document Issued (${params.referenceCode})`,
    legal_requirement_review_due: `Requirement Review Due (${params.referenceCode})`,
  };
  const messages: Record<typeof params.type, string> = {
    legal_doc_verification_pending: `Uploaded record ${params.referenceCode}${cleanTitle} in branch ${params.branchId} is awaiting Admin verification.`,
    legal_doc_verified: `Admin verified document ${params.referenceCode}${cleanTitle} in branch ${params.branchId}.`,
    legal_doc_rejected: `Admin rejected document ${params.referenceCode}${cleanTitle} in branch ${params.branchId}; check verification notes.`,
    legal_doc_needs_correction: `Corrections requested on document ${params.referenceCode}${cleanTitle} in branch ${params.branchId}.`,
    legal_doc_expiring_soon: `Document ${params.referenceCode}${cleanTitle} in branch ${params.branchId} is approaching expiry${windowPart}. Manual external renewal required.`,
    legal_doc_expired: `Document ${params.referenceCode}${cleanTitle} in branch ${params.branchId} has passed its expiry date. Preserved for audit history; manual renewal required.`,
    legal_renewal_task_assigned: `Renewal task ${params.referenceCode}${cleanTitle} assigned in branch ${params.branchId}.`,
    legal_renewal_overdue: `Renewal task ${params.referenceCode}${cleanTitle} in branch ${params.branchId} is past its due date.`,
    legal_renewal_completed: `Renewal task ${params.referenceCode}${cleanTitle} issued a new document version for Admin verification.`,
    legal_requirement_review_due: `Regulatory requirement checklist ${params.referenceCode} in branch ${params.branchId} requires review.`,
  };

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'legal_documents',
    relatedRecordId: params.recordId,
    actionModule: 'legalDocuments',
    createdByUid: params.createdByUid,
    priority:
      params.priority ||
      (params.type === 'legal_doc_expired' ||
      params.type === 'legal_renewal_overdue' ||
      params.type === 'legal_doc_rejected'
        ? 'high'
        : 'normal'),
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

// Phase 96 Emergency Coordination Notifications
export type EmergencyCoordinationNotificationType =
  | 'emergency_event_reported'
  | 'emergency_event_acknowledged'
  | 'emergency_team_dispatched'
  | 'emergency_escalated'
  | 'emergency_stabilized'
  | 'emergency_transferred'
  | 'emergency_event_closed'
  | 'emergency_review_submitted'
  | 'emergency_review_approved'
  | 'emergency_corrective_action_assigned'
  | 'emergency_corrective_action_overdue';

export function createEmergencyCoordinationNotification(params: {
  type: EmergencyCoordinationNotificationType;
  recordId: string;
  eventCode: string;
  category?: string;
  location?: string;
  details?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  dedupKey?: string;
}): AppNotification {
  const safeDetail = params.details ? ` (${sanitizeNotificationText(params.details, 80)})` : '';
  const locText = params.location ? ` at ${sanitizeNotificationText(params.location, 60)}` : '';
  const catText = params.category ? ` [${sanitizeNotificationText(params.category, 60)}]` : '';

  const titles: Record<EmergencyCoordinationNotificationType, string> = {
    emergency_event_reported: `EMERGENCY ALERT: ${params.eventCode}${catText}`,
    emergency_event_acknowledged: `Emergency Acknowledged: ${params.eventCode}`,
    emergency_team_dispatched: `Response Team Dispatched: ${params.eventCode}`,
    emergency_escalated: `ESCALATION: ${params.eventCode}`,
    emergency_stabilized: `Stabilized: ${params.eventCode}`,
    emergency_transferred: `Transfer Initiated: ${params.eventCode}`,
    emergency_event_closed: `Emergency Closed: ${params.eventCode}`,
    emergency_review_submitted: `Post-Incident Review Submitted: ${params.eventCode}`,
    emergency_review_approved: `Post-Incident Review Approved: ${params.eventCode}`,
    emergency_corrective_action_assigned: `Corrective Action Assigned: ${params.eventCode}`,
    emergency_corrective_action_overdue: `OVERDUE Action: ${params.eventCode}`,
  };

  const messages: Record<EmergencyCoordinationNotificationType, string> = {
    emergency_event_reported: `Emergency code reported${locText}. Immediate response team coordination required.`,
    emergency_event_acknowledged: `Emergency event ${params.eventCode} has been acknowledged by response lead${safeDetail}.`,
    emergency_team_dispatched: `Response team members have been assigned and dispatched to ${params.eventCode}${locText}.`,
    emergency_escalated: `Emergency response level has been escalated for ${params.eventCode}${safeDetail}.`,
    emergency_stabilized: `Clinical team confirmed scene and patient stabilization for ${params.eventCode}${safeDetail}.`,
    emergency_transferred: `Emergency transfer handover initiated for ${params.eventCode}${safeDetail}.`,
    emergency_event_closed: `Emergency event ${params.eventCode} has been formally closed${safeDetail}.`,
    emergency_review_submitted: `Post-incident review submitted for ${params.eventCode}. Awaiting clinical governance approval.`,
    emergency_review_approved: `Post-incident review approved for ${params.eventCode}. Corrective recommendations active.`,
    emergency_corrective_action_assigned: `You have been assigned a post-incident corrective action for ${params.eventCode}${safeDetail}.`,
    emergency_corrective_action_overdue: `Post-incident corrective action recommendation for ${params.eventCode} is past due!`,
  };

  const highPriorityTypes = new Set<EmergencyCoordinationNotificationType>([
    'emergency_event_reported',
    'emergency_escalated',
    'emergency_team_dispatched',
    'emergency_corrective_action_overdue',
  ]);

  const defaultRoles: StaffRole[] = ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'];
  const resolvedRoles = params.recipientUid
    ? []
    : (params.recipientRoles ?? defaultRoles).filter((r) => r !== 'Accountant');

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'emergency_coordination',
    relatedRecordId: params.recordId,
    actionModule: 'emergencyCoordination',
    createdByUid: params.createdByUid,
    priority: highPriorityTypes.has(params.type) ? 'high' : 'normal',
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}


// Phase 96 Emergency Coordination Notifications
export type EmergencyCoordinationNotificationType =
  | 'emergency_event_reported'
  | 'emergency_event_acknowledged'
  | 'emergency_team_dispatched'
  | 'emergency_escalated'
  | 'emergency_stabilized'
  | 'emergency_transferred'
  | 'emergency_event_closed'
  | 'emergency_review_submitted'
  | 'emergency_review_approved'
  | 'emergency_corrective_action_assigned'
  | 'emergency_corrective_action_overdue';

export function createEmergencyCoordinationNotification(params: {
  type: EmergencyCoordinationNotificationType;
  recordId: string;
  eventCode: string;
  category?: string;
  location?: string;
  details?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  dedupKey?: string;
}): AppNotification {
  const safeDetail = params.details ? ` (${sanitizeNotificationText(params.details, 80)})` : '';
  const locText = params.location ? ` at ${sanitizeNotificationText(params.location, 60)}` : '';
  const catText = params.category ? ` [${sanitizeNotificationText(params.category, 60)}]` : '';

  const titles: Record<EmergencyCoordinationNotificationType, string> = {
    emergency_event_reported: `EMERGENCY ALERT: ${params.eventCode}${catText}`,
    emergency_event_acknowledged: `Emergency Acknowledged: ${params.eventCode}`,
    emergency_team_dispatched: `Response Team Dispatched: ${params.eventCode}`,
    emergency_escalated: `ESCALATION: ${params.eventCode}`,
    emergency_stabilized: `Stabilized: ${params.eventCode}`,
    emergency_transferred: `Transfer Initiated: ${params.eventCode}`,
    emergency_event_closed: `Emergency Closed: ${params.eventCode}`,
    emergency_review_submitted: `Post-Incident Review Submitted: ${params.eventCode}`,
    emergency_review_approved: `Post-Incident Review Approved: ${params.eventCode}`,
    emergency_corrective_action_assigned: `Corrective Action Assigned: ${params.eventCode}`,
    emergency_corrective_action_overdue: `OVERDUE Action: ${params.eventCode}`,
  };

  const messages: Record<EmergencyCoordinationNotificationType, string> = {
    emergency_event_reported: `Emergency code reported${locText}. Immediate response team coordination required.`,
    emergency_event_acknowledged: `Emergency event ${params.eventCode} has been acknowledged by response lead${safeDetail}.`,
    emergency_team_dispatched: `Response team members have been assigned and dispatched to ${params.eventCode}${locText}.`,
    emergency_escalated: `Emergency response level has been escalated for ${params.eventCode}${safeDetail}.`,
    emergency_stabilized: `Clinical team confirmed scene and patient stabilization for ${params.eventCode}${safeDetail}.`,
    emergency_transferred: `Emergency transfer handover initiated for ${params.eventCode}${safeDetail}.`,
    emergency_event_closed: `Emergency event ${params.eventCode} has been formally closed${safeDetail}.`,
    emergency_review_submitted: `Post-incident review submitted for ${params.eventCode}. Awaiting clinical governance approval.`,
    emergency_review_approved: `Post-incident review approved for ${params.eventCode}. Corrective recommendations active.`,
    emergency_corrective_action_assigned: `You have been assigned a post-incident corrective action for ${params.eventCode}${safeDetail}.`,
    emergency_corrective_action_overdue: `Post-incident corrective action recommendation for ${params.eventCode} is past due!`,
  };

  const highPriorityTypes = new Set<EmergencyCoordinationNotificationType>([
    'emergency_event_reported',
    'emergency_escalated',
    'emergency_team_dispatched',
    'emergency_corrective_action_overdue',
  ]);

  const defaultRoles: StaffRole[] = ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'];
  const resolvedRoles = params.recipientUid
    ? []
    : (params.recipientRoles ?? defaultRoles).filter((r) => r !== 'Accountant');

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'emergency_coordination',
    relatedRecordId: params.recordId,
    actionModule: 'emergencyCoordination',
    createdByUid: params.createdByUid,
    priority: highPriorityTypes.has(params.type) ? 'high' : 'normal',
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

export function buildProcurementNotification(params: {
  type:
    | 'procurement_request_submitted'
    | 'procurement_request_approved'
    | 'procurement_request_rejected'
    | 'procurement_amendment_requested'
    | 'procurement_po_created'
    | 'procurement_partial_delivery'
    | 'procurement_completed'
    | 'procurement_quotation_added'
    | 'procurement_budget_threshold'
    | 'procurement_vendor_issue_logged';
  recordId: string;
  referenceCode: string;
  branchId: string;
  detailText?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  priority?: 'normal' | 'high';
  dedupKey?: string;
}): AppNotification {
  const detail = params.detailText
    ? `: ${sanitizeNotificationText(params.detailText, 72)}`
    : '';
  const titles: Record<typeof params.type, string> = {
    procurement_request_submitted: `Procurement Request (${params.referenceCode})`,
    procurement_request_approved: `Procurement Approved (${params.referenceCode})`,
    procurement_request_rejected: `Procurement Rejected (${params.referenceCode})`,
    procurement_amendment_requested: `Amendment Requested (${params.referenceCode})`,
    procurement_po_created: `PO Created (${params.referenceCode})`,
    procurement_partial_delivery: `Partial Delivery Received (${params.referenceCode})`,
    procurement_completed: `Procurement Completed (${params.referenceCode})`,
    procurement_quotation_added: `Quotation Logged (${params.referenceCode})`,
    procurement_budget_threshold: `Budget Threshold Alert (${params.referenceCode})`,
    procurement_vendor_issue_logged: `Vendor Issue Logged (${params.referenceCode})`,
  };
  const messages: Record<typeof params.type, string> = {
    procurement_request_submitted: `Request ${params.referenceCode} submitted in branch ${params.branchId} awaiting review${detail}.`,
    procurement_request_approved: `Request ${params.referenceCode} in branch ${params.branchId} was approved${detail}.`,
    procurement_request_rejected: `Request ${params.referenceCode} in branch ${params.branchId} was rejected${detail}.`,
    procurement_amendment_requested: `Amendment requested on ${params.referenceCode} in branch ${params.branchId}${detail}.`,
    procurement_po_created: `Purchase order generated from ${params.referenceCode} in branch ${params.branchId}${detail}.`,
    procurement_partial_delivery: `Partial GRN delivery recorded for ${params.referenceCode} in branch ${params.branchId}${detail}.`,
    procurement_completed: `All ordered items for ${params.referenceCode} received in branch ${params.branchId}${detail}.`,
    procurement_quotation_added: `Supplier quotation recorded for ${params.referenceCode} in branch ${params.branchId}${detail}.`,
    procurement_budget_threshold: `Configured budget ${params.referenceCode} in branch ${params.branchId} reached alert threshold${detail}.`,
    procurement_vendor_issue_logged: `Factual supplier issue ${params.referenceCode} recorded in branch ${params.branchId}${detail}.`,
  };

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin', 'Accountant', 'Pharmacist'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'procurement',
    relatedRecordId: params.recordId,
    actionModule: 'procurement',
    createdByUid: params.createdByUid,
    priority:
      params.priority ||
      (params.type === 'procurement_budget_threshold' ||
      params.type === 'procurement_vendor_issue_logged' ||
      params.type === 'procurement_request_rejected'
        ? 'high'
        : 'normal'),
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

export function buildFinancialOperationNotification(params: {
  type:
    | 'cash_session_opened'
    | 'cash_session_handover'
    | 'cash_session_closed'
    | 'cash_variance_flagged'
    | 'cash_variance_reviewed'
    | 'reconciliation_exception_flagged'
    | 'reconciliation_finalized'
    | 'financial_adjustment_recorded';
  recordId: string;
  referenceCode: string;
  branchId: string;
  detailText?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  priority?: 'normal' | 'high';
  dedupKey?: string;
}): AppNotification {
  const detail = params.detailText
    ? `: ${sanitizeNotificationText(params.detailText, 72)}`
    : '';
  const titles: Record<typeof params.type, string> = {
    cash_session_opened: `Cash Register Opened (${params.referenceCode})`,
    cash_session_handover: `Cash Handover Recorded (${params.referenceCode})`,
    cash_session_closed: `Cash Register Closed (${params.referenceCode})`,
    cash_variance_flagged: `Significant Cash Variance (${params.referenceCode})`,
    cash_variance_reviewed: `Cash Variance Reviewed (${params.referenceCode})`,
    reconciliation_exception_flagged: `Reconciliation Exception (${params.referenceCode})`,
    reconciliation_finalized: `Reconciliation Finalized (${params.referenceCode})`,
    financial_adjustment_recorded: `Financial Adjustment Logged (${params.referenceCode})`,
  };
  const messages: Record<typeof params.type, string> = {
    cash_session_opened: `Cash session ${params.referenceCode} opened for branch ${params.branchId}${detail}.`,
    cash_session_handover: `Cash drawer handover completed for ${params.referenceCode} in branch ${params.branchId}${detail}.`,
    cash_session_closed: `Cash session ${params.referenceCode} closed in branch ${params.branchId}${detail}.`,
    cash_variance_flagged: `Cash session ${params.referenceCode} in branch ${params.branchId} flagged for Accountant/Admin variance review${detail}.`,
    cash_variance_reviewed: `Cash variance review recorded for ${params.referenceCode} in branch ${params.branchId}${detail}.`,
    reconciliation_exception_flagged: `Settlement exception flagged on ${params.referenceCode} in branch ${params.branchId}${detail}.`,
    reconciliation_finalized: `Payment reconciliation ${params.referenceCode} finalized and locked in branch ${params.branchId}${detail}.`,
    financial_adjustment_recorded: `Append-only financial adjustment ${params.referenceCode} recorded in branch ${params.branchId}${detail}.`,
  };

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin', 'Accountant'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'finance',
    relatedRecordId: params.recordId,
    actionModule: 'financialOperations',
    createdByUid: params.createdByUid,
    priority:
      params.priority ||
      (params.type === 'cash_variance_flagged' ||
      params.type === 'reconciliation_exception_flagged' ||
      params.type === 'financial_adjustment_recorded'
        ? 'high'
        : 'normal'),
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

export function buildHrPayrollNotification(params: {
  type:
    | 'hr_compensation_updated'
    | 'payroll_period_created'
    | 'payroll_submitted_review'
    | 'payroll_approved'
    | 'payroll_paid'
    | 'payroll_correction_logged'
    | 'payslip_generated'
    | 'hr_attendance_exception';
  recordId: string;
  referenceCode: string;
  branchId: string;
  detailText?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  priority?: 'normal' | 'high';
  dedupKey?: string;
}): AppNotification {
  const detail = params.detailText
    ? `: ${sanitizeNotificationText(params.detailText, 72)}`
    : '';
  const titles: Record<typeof params.type, string> = {
    hr_compensation_updated: `Compensation Updated (${params.referenceCode})`,
    payroll_period_created: `Payroll Period Opened (${params.referenceCode})`,
    payroll_submitted_review: `Payroll Submitted (${params.referenceCode})`,
    payroll_approved: `Payroll Approved (${params.referenceCode})`,
    payroll_paid: `Salary Paid (${params.referenceCode})`,
    payroll_correction_logged: `Payroll Correction (${params.referenceCode})`,
    payslip_generated: `Payslip Ready (${params.referenceCode})`,
    hr_attendance_exception: `Attendance Exception (${params.referenceCode})`,
  };
  const messages: Record<typeof params.type, string> = {
    hr_compensation_updated: `Compensation revision ${params.referenceCode} recorded for branch ${params.branchId}${detail}.`,
    payroll_period_created: `Payroll period ${params.referenceCode} opened in branch ${params.branchId}${detail}.`,
    payroll_submitted_review: `Payroll run ${params.referenceCode} awaiting review in branch ${params.branchId}${detail}.`,
    payroll_approved: `Payroll run ${params.referenceCode} approved in branch ${params.branchId}${detail}.`,
    payroll_paid: `Salary payment recorded for ${params.referenceCode} in branch ${params.branchId}${detail}.`,
    payroll_correction_logged: `Append-only payroll correction ${params.referenceCode} logged in branch ${params.branchId}${detail}.`,
    payslip_generated: `Your private payslip ${params.referenceCode} is ready${detail}.`,
    hr_attendance_exception: `Attendance/leave exception flagged for ${params.referenceCode} in branch ${params.branchId}${detail}.`,
  };

  const category: NotificationCategory =
    params.type === 'payroll_paid' || params.type === 'payslip_generated'
      ? 'finance'
      : params.type === 'hr_compensation_updated' || params.type === 'hr_attendance_exception'
        ? 'admin'
        : 'approvals';

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin', 'Accountant'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category,
    relatedRecordId: params.recordId,
    actionModule: 'hrPayroll',
    createdByUid: params.createdByUid,
    priority:
      params.priority ||
      (params.type === 'payroll_correction_logged' || params.type === 'hr_attendance_exception'
        ? 'high'
        : 'normal'),
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

export function buildItInfrastructureNotification(params: {
  type:
    | 'it_asset_registered'
    | 'it_warranty_expiring'
    | 'it_warranty_expired'
    | 'it_license_renewal_due'
    | 'it_license_expired'
    | 'it_support_submitted'
    | 'it_support_assigned'
    | 'it_support_status_updated'
    | 'it_device_assigned'
    | 'it_device_returned'
    | 'it_device_transferred';
  recordId: string;
  referenceCode: string;
  branchId: string;
  detailText?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  priority?: 'normal' | 'high';
  dedupKey?: string;
}): AppNotification {
  const detail = params.detailText
    ? `: ${sanitizeNotificationText(params.detailText, 72)}`
    : '';
  const titles: Record<typeof params.type, string> = {
    it_asset_registered: `IT Asset Registered (${params.referenceCode})`,
    it_warranty_expiring: `IT Warranty Expiring (${params.referenceCode})`,
    it_warranty_expired: `IT Warranty Expired (${params.referenceCode})`,
    it_license_renewal_due: `License Renewal Due (${params.referenceCode})`,
    it_license_expired: `Software License Expired (${params.referenceCode})`,
    it_support_submitted: `IT Support Ticket (${params.referenceCode})`,
    it_support_assigned: `IT Ticket Assigned (${params.referenceCode})`,
    it_support_status_updated: `IT Ticket Updated (${params.referenceCode})`,
    it_device_assigned: `IT Device Assigned (${params.referenceCode})`,
    it_device_returned: `IT Device Returned (${params.referenceCode})`,
    it_device_transferred: `IT Device Transferred (${params.referenceCode})`,
  };
  const messages: Record<typeof params.type, string> = {
    it_asset_registered: `IT asset ${params.referenceCode} added in branch ${params.branchId}${detail}.`,
    it_warranty_expiring: `Warranty expiring soon for IT asset ${params.referenceCode} in branch ${params.branchId}${detail}.`,
    it_warranty_expired: `Warranty expired for IT asset ${params.referenceCode} in branch ${params.branchId}${detail}.`,
    it_license_renewal_due: `Software license ${params.referenceCode} renewal approaching in branch ${params.branchId}${detail}.`,
    it_license_expired: `Software license ${params.referenceCode} expired in branch ${params.branchId}${detail}.`,
    it_support_submitted: `IT support request ${params.referenceCode} opened in branch ${params.branchId}${detail}.`,
    it_support_assigned: `IT support request ${params.referenceCode} assigned in branch ${params.branchId}${detail}.`,
    it_support_status_updated: `IT support request ${params.referenceCode} status updated${detail}.`,
    it_device_assigned: `IT device assignment ${params.referenceCode} recorded in branch ${params.branchId}${detail}.`,
    it_device_returned: `IT device return ${params.referenceCode} confirmed in branch ${params.branchId}${detail}.`,
    it_device_transferred: `IT device transfer ${params.referenceCode} recorded in branch ${params.branchId}${detail}.`,
  };

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'it_infrastructure',
    relatedRecordId: params.recordId,
    actionModule: 'itInfrastructure',
    createdByUid: params.createdByUid,
    priority:
      params.priority ||
      (params.type === 'it_warranty_expired' ||
      params.type === 'it_license_expired'
        ? 'high'
        : 'normal'),
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

export function buildSecurityNotification(params: {
  type:
    | 'security_event_flagged'
    | 'suspicious_activity_detected'
    | 'security_incident_created'
    | 'security_incident_assigned'
    | 'security_incident_status_updated'
    | 'staff_access_review_initiated'
    | 'staff_access_review_completed';
  referenceCode: string;
  recordId: string;
  branchId?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid: string;
  priority?: 'normal' | 'high' | 'urgent';
  details?: string;
  dedupKey?: string;
}): AppNotification {
  const detail = params.details ? `: ${params.details}` : '';
  const titles: Record<typeof params.type, string> = {
    security_event_flagged: `Security Event Flagged (${params.referenceCode})`,
    suspicious_activity_detected: `Suspicious Activity Detected (${params.referenceCode})`,
    security_incident_created: `Security Incident Created (${params.referenceCode})`,
    security_incident_assigned: `Security Incident Assigned (${params.referenceCode})`,
    security_incident_status_updated: `Incident Status Updated (${params.referenceCode})`,
    staff_access_review_initiated: `Access Review Initiated (${params.referenceCode})`,
    staff_access_review_completed: `Access Review Completed (${params.referenceCode})`,
  };
  const messages: Record<typeof params.type, string> = {
    security_event_flagged: `Security alert ${params.referenceCode} recorded${detail}.`,
    suspicious_activity_detected: `Suspicious pattern ${params.referenceCode} triggered in branch ${params.branchId || 'main'}${detail}.`,
    security_incident_created: `Security incident ${params.referenceCode} logged for investigation${detail}.`,
    security_incident_assigned: `Security incident ${params.referenceCode} assigned to security team${detail}.`,
    security_incident_status_updated: `Security incident ${params.referenceCode} status updated${detail}.`,
    staff_access_review_initiated: `Periodic staff access review ${params.referenceCode} initiated${detail}.`,
    staff_access_review_completed: `Staff access review ${params.referenceCode} completed by Admin${detail}.`,
  };

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'security',
    relatedRecordId: params.recordId,
    actionModule: 'securityOperations',
    createdByUid: params.createdByUid,
    priority: (params.priority ||
      (params.type === 'suspicious_activity_detected' ||
      params.type === 'security_incident_created'
        ? 'high'
        : 'normal')) as 'normal' | 'high' | undefined,
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

export function buildDataPrivacyNotification(params: {
  type:
    | 'privacy_consent_updated'
    | 'privacy_consent_withdrawn'
    | 'privacy_data_request_submitted'
    | 'privacy_data_request_updated'
    | 'privacy_disclosure_requested'
    | 'privacy_disclosure_approved'
    | 'privacy_retention_review_due'
    | 'privacy_incident_reported'
    | 'privacy_incident_updated';
  referenceCode: string;
  recordId: string;
  branchId?: string;
  recipientUid?: string;
  recipientPatientId?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  priority?: 'normal' | 'high';
  details?: string;
  dedupKey?: string;
}): AppNotification {
  const detail = params.details ? `: ${sanitizeNotificationText(params.details, 80)}` : '';
  const titles: Record<typeof params.type, string> = {
    privacy_consent_updated: `Consent Preference Updated (${params.referenceCode})`,
    privacy_consent_withdrawn: `Consent Withdrawn (${params.referenceCode})`,
    privacy_data_request_submitted: `Data Access Request Submitted (${params.referenceCode})`,
    privacy_data_request_updated: `Data Access Request Updated (${params.referenceCode})`,
    privacy_disclosure_requested: `Data Disclosure Approval Required (${params.referenceCode})`,
    privacy_disclosure_approved: `Data Disclosure Decision Recorded (${params.referenceCode})`,
    privacy_retention_review_due: `Retention Governance Review Due (${params.referenceCode})`,
    privacy_incident_reported: `Privacy Incident Reported (${params.referenceCode})`,
    privacy_incident_updated: `Privacy Incident Updated (${params.referenceCode})`,
  };
  const messages: Record<typeof params.type, string> = {
    privacy_consent_updated: `Privacy consent change recorded for ${params.referenceCode}${detail}.`,
    privacy_consent_withdrawn: `Consent withdrawal recorded for ${params.referenceCode}${detail}. Essential clinical care remains unaffected.`,
    privacy_data_request_submitted: `Patient data access request ${params.referenceCode} submitted in branch ${params.branchId || 'branch-main'}${detail}.`,
    privacy_data_request_updated: `Patient data access request ${params.referenceCode} status updated${detail}.`,
    privacy_disclosure_requested: `External data disclosure ${params.referenceCode} requires authorized privacy approval${detail}.`,
    privacy_disclosure_approved: `Data disclosure ${params.referenceCode} approval status updated${detail}.`,
    privacy_retention_review_due: `Retention policy review ${params.referenceCode} requires authorized review${detail}.`,
    privacy_incident_reported: `Privacy incident ${params.referenceCode} logged in branch ${params.branchId || 'branch-main'}${detail}.`,
    privacy_incident_updated: `Privacy incident ${params.referenceCode} updated${detail}.`,
  };

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientPatientId: params.recipientPatientId,
    recipientRoles: params.recipientRoles ?? ['Admin'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'data_privacy',
    relatedRecordId: params.recordId,
    actionModule: 'dataPrivacy',
    createdByUid: params.createdByUid,
    priority:
      params.priority ||
      (params.type === 'privacy_incident_reported' ||
      params.type === 'privacy_consent_withdrawn' ||
      params.type === 'privacy_disclosure_requested'
        ? 'high'
        : 'normal'),
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

export function buildBusinessContinuityNotification(params: {
  type:
    | 'backup_job_completed'
    | 'backup_job_failed'
    | 'backup_verification_failed'
    | 'backup_retention_review_due'
    | 'dr_plan_review_due'
    | 'recovery_drill_completed'
    | 'continuity_incident_reported'
    | 'continuity_incident_updated';
  referenceCode: string;
  recordId: string;
  branchId?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  priority?: 'normal' | 'high';
  details?: string;
  dedupKey?: string;
}): AppNotification {
  const detail = params.details ? `: ${sanitizeNotificationText(params.details, 80)}` : '';
  const titles: Record<typeof params.type, string> = {
    backup_job_completed: `Manual Backup Completed (${params.referenceCode})`,
    backup_job_failed: `Backup Job Failed (${params.referenceCode})`,
    backup_verification_failed: `Backup Integrity Check Failed (${params.referenceCode})`,
    backup_retention_review_due: `Backup Retention Review Due (${params.referenceCode})`,
    dr_plan_review_due: `DR Plan Review Due (${params.referenceCode})`,
    recovery_drill_completed: `Isolated Recovery Drill Logged (${params.referenceCode})`,
    continuity_incident_reported: `Continuity Incident Reported (${params.referenceCode})`,
    continuity_incident_updated: `Continuity Incident Updated (${params.referenceCode})`,
  };
  const messages: Record<typeof params.type, string> = {
    backup_job_completed: `Manual sanitized backup ${params.referenceCode} verified via SHA-256 checksum (unencrypted JSON/CSV).`,
    backup_job_failed: `Backup execution ${params.referenceCode} failed and requires Admin review${detail}.`,
    backup_verification_failed: `Integrity verification flagged issue on ${params.referenceCode}${detail}. Do not use for recovery.`,
    backup_retention_review_due: `Backup ${params.referenceCode} is nearing expiry or expired and awaiting Admin retention review${detail}.`,
    dr_plan_review_due: `Disaster Recovery Plan ${params.referenceCode} requires periodic review/approval in branch ${params.branchId || 'branch-main'}${detail}.`,
    recovery_drill_completed: `Non-destructive isolated recovery verification ${params.referenceCode} completed in branch ${params.branchId || 'branch-main'}${detail}.`,
    continuity_incident_reported: `Business continuity disruption ${params.referenceCode} logged in branch ${params.branchId || 'branch-main'}${detail}.`,
    continuity_incident_updated: `Continuity incident ${params.referenceCode} updated${detail}.`,
  };

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'business_continuity',
    relatedRecordId: params.recordId,
    actionModule: 'businessContinuity',
    createdByUid: params.createdByUid,
    priority:
      params.priority ||
      (params.type === 'backup_job_failed' ||
      params.type === 'backup_verification_failed' ||
      params.type === 'continuity_incident_reported'
        ? 'high'
        : 'normal'),
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

export function buildKnowledgeBaseNotification(params: {
  type:
    | 'kb_submitted_for_review'
    | 'kb_reviewer_assigned'
    | 'kb_approved'
    | 'kb_rejected'
    | 'kb_published'
    | 'kb_review_due';
  referenceCode: string;
  recordId: string;
  documentTitle: string;
  branchId?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  priority?: 'normal' | 'high';
  details?: string;
  dedupKey?: string;
}): AppNotification {
  const safeTitle = sanitizeNotificationText(params.documentTitle, 80);
  const detail = params.details ? `: ${sanitizeNotificationText(params.details, 80)}` : '';
  const titles: Record<typeof params.type, string> = {
    kb_submitted_for_review: `Protocol Submitted for Review (${params.referenceCode})`,
    kb_reviewer_assigned: `Knowledge Base Reviewer Assigned (${params.referenceCode})`,
    kb_approved: `Protocol / SOP Approved (${params.referenceCode})`,
    kb_rejected: `Protocol / SOP Review Returned (${params.referenceCode})`,
    kb_published: `Active Guidance Published (${params.referenceCode})`,
    kb_review_due: `Protocol Review Due / Overdue (${params.referenceCode})`,
  };
  const messages: Record<typeof params.type, string> = {
    kb_submitted_for_review: `${params.referenceCode} ("${safeTitle}") submitted for clinical review in branch ${params.branchId || 'all'}${detail}.`,
    kb_reviewer_assigned: `You have been assigned to review ${params.referenceCode} ("${safeTitle}")${detail}.`,
    kb_approved: `${params.referenceCode} ("${safeTitle}") approved and ready for controlled publication${detail}.`,
    kb_rejected: `${params.referenceCode} ("${safeTitle}") was returned during clinical review${detail}.`,
    kb_published: `${params.referenceCode} ("${safeTitle}") is now Published as active reference guidance${detail}.`,
    kb_review_due: `${params.referenceCode} ("${safeTitle}") has reached its periodic clinical review due date${detail}.`,
  };

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin', 'Doctor'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'knowledge_base',
    relatedRecordId: params.recordId,
    actionModule: 'clinicalKnowledgeBase',
    createdByUid: params.createdByUid,
    priority:
      params.priority ||
      (params.type === 'kb_review_due' || params.type === 'kb_rejected' ? 'high' : 'normal'),
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

export function buildSafetyIncidentManagementNotification(params: {
  type:
    | 'psi_incident_reported'
    | 'psi_investigator_assigned'
    | 'psi_investigation_due'
    | 'psi_rca_recorded'
    | 'psi_capa_assigned'
    | 'psi_capa_due_soon'
    | 'psi_capa_overdue'
    | 'psi_capa_verification_requested'
    | 'psi_capa_verified'
    | 'psi_incident_resolved';
  referenceCode: string;
  recordId: string;
  branchId?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  priority?: 'normal' | 'high';
  details?: string;
  dedupKey?: string;
}): AppNotification {
  // Scrub strictly to avoid leaking patient clinical info, phone/email PII, or confidential reporter identity
  const scrubbedRawDetails = params.details
    ? params.details
        .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted]')
        .replace(/(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[redacted]')
    : '';
  const safeDetail = scrubbedRawDetails ? `: ${sanitizeNotificationText(scrubbedRawDetails, 80)}` : '';
  const branchText = params.branchId || 'branch-main';
  const titles: Record<typeof params.type, string> = {
    psi_incident_reported: `Safety Report Logged (${params.referenceCode})`,
    psi_investigator_assigned: `Safety Investigation Assigned (${params.referenceCode})`,
    psi_investigation_due: `Investigation Review Due (${params.referenceCode})`,
    psi_rca_recorded: `RCA Revision Recorded (${params.referenceCode})`,
    psi_capa_assigned: `Safety CAPA Assigned (${params.referenceCode})`,
    psi_capa_due_soon: `CAPA Action Due Soon (${params.referenceCode})`,
    psi_capa_overdue: `CAPA Action Overdue (${params.referenceCode})`,
    psi_capa_verification_requested: `CAPA Verification Requested (${params.referenceCode})`,
    psi_capa_verified: `CAPA Decision Recorded (${params.referenceCode})`,
    psi_incident_resolved: `Safety Incident Updated (${params.referenceCode})`,
  };
  const messages: Record<typeof params.type, string> = {
    psi_incident_reported: `Safety incident or near-miss ${params.referenceCode} logged in branch ${branchText}${safeDetail}.`,
    psi_investigator_assigned: `Safety investigation ${params.referenceCode} has been assigned in branch ${branchText}${safeDetail}.`,
    psi_investigation_due: `Safety investigation ${params.referenceCode} has reached its review due date${safeDetail}.`,
    psi_rca_recorded: `New human-led RCA revision added for ${params.referenceCode}${safeDetail}.`,
    psi_capa_assigned: `Corrective/Preventive action ${params.referenceCode} assigned in branch ${branchText}${safeDetail}.`,
    psi_capa_due_soon: `CAPA action ${params.referenceCode} is due soon${safeDetail}.`,
    psi_capa_overdue: `CAPA action ${params.referenceCode} is overdue for completion or verification${safeDetail}.`,
    psi_capa_verification_requested: `CAPA action ${params.referenceCode} is awaiting authorized verification${safeDetail}.`,
    psi_capa_verified: `Verification decision recorded for CAPA ${params.referenceCode}${safeDetail}.`,
    psi_incident_resolved: `Safety incident ${params.referenceCode} status updated${safeDetail}.`,
  };

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin', 'Doctor'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'patient_safety_incidents',
    relatedRecordId: params.recordId,
    actionModule: 'patientSafetyIncidents',
    createdByUid: params.createdByUid,
    priority:
      params.priority ||
      (params.type === 'psi_capa_overdue' ||
      params.type === 'psi_investigation_due' ||
      params.type === 'psi_incident_reported'
        ? 'high'
        : 'normal'),
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

export function isNotificationReadByUser(notif: AppNotification, uid: string | undefined): boolean {
  if (!uid) return false;
  return Array.isArray(notif.readByUids) && notif.readByUids.includes(uid);
}

export function createClinicalHandoverNotification(params: {
  type:
    | 'handover_assigned'
    | 'handover_ack_requested'
    | 'handover_clarification_requested'
    | 'handover_overdue'
    | 'handover_reassigned'
    | 'handover_completed';
  handoverId: string;
  handoverReference: string;
  branchId?: string;
  department?: string;
  priorityLevel?: 'Low' | 'Moderate' | 'High' | 'Urgent';
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  dedupKey?: string;
}): AppNotification {
  const safeDept = sanitizeNotificationText(params.department || 'Clinic Operations', 60);
  const branchText = params.branchId ? ` [${params.branchId}]` : '';
  const priorityNote = params.priorityLevel ? ` (${params.priorityLevel} priority)` : '';

  const titles: Record<typeof params.type, string> = {
    handover_assigned: `Handover Assigned: ${params.handoverReference}`,
    handover_ack_requested: `Acknowledgement Required: ${params.handoverReference}`,
    handover_clarification_requested: `Clarification Requested: ${params.handoverReference}`,
    handover_overdue: `Overdue Handover Escalated: ${params.handoverReference}`,
    handover_reassigned: `Handover Reassigned: ${params.handoverReference}`,
    handover_completed: `Handover Completed: ${params.handoverReference}`,
  };

  const messages: Record<typeof params.type, string> = {
    handover_assigned: `Handover ${params.handoverReference}${branchText} (${safeDept})${priorityNote} assigned for your review.`,
    handover_ack_requested: `Please review and explicitly acknowledge handover ${params.handoverReference}${branchText} (${safeDept})${priorityNote}.`,
    handover_clarification_requested: `Receiving staff requested clarification on handover ${params.handoverReference}${branchText} (${safeDept}).`,
    handover_overdue: `Handover ${params.handoverReference}${branchText} (${safeDept})${priorityNote} exceeded its acknowledgement deadline.`,
    handover_reassigned: `Handover ${params.handoverReference}${branchText} (${safeDept})${priorityNote} has been reassigned.`,
    handover_completed: `Handover ${params.handoverReference}${branchText} (${safeDept}) was marked completed.`,
  };

  const notifPriority =
    params.type === 'handover_overdue' ||
    params.priorityLevel === 'Urgent' ||
    params.priorityLevel === 'High'
      ? 'high'
      : 'normal';

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin', 'Doctor'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'clinical_handovers',
    relatedRecordId: params.handoverId,
    actionModule: 'clinicalHandovers',
    createdByUid: params.createdByUid,
    priority: notifPriority,
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.handoverId}__${params.recipientUid || 'roles'}`,
  });
}

// ---------------------------------------------------------------------------
// Phase 80: Patient Safety Alerts & Clinical Warnings Notification Helper
// ---------------------------------------------------------------------------

export function createPatientSafetyAlertNotification(params: {
  type:
    | 'psa_verification_requested'
    | 'psa_alert_verified'
    | 'psa_review_due'
    | 'psa_review_overdue'
    | 'psa_reviewer_assigned';
  alertId: string;
  alertReference: string;
  category: string;
  severity: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  branchId?: string;
  createdByUid?: string;
  dedupKey?: string;
}): AppNotification {
  const branchText = params.branchId ? ` [${params.branchId}]` : '';
  const safeCategory = sanitizeNotificationText(params.category, 40);

  const titles: Record<typeof params.type, string> = {
    psa_verification_requested: `Verification Requested: ${params.alertReference}`,
    psa_alert_verified: `High-Priority Safety Alert: ${params.alertReference}`,
    psa_review_due: `Review Due: ${params.alertReference}`,
    psa_review_overdue: `Review Overdue: ${params.alertReference}`,
    psa_reviewer_assigned: `Safety Alert Assigned: ${params.alertReference}`,
  };

  const messages: Record<typeof params.type, string> = {
    psa_verification_requested: `Patient safety alert ${params.alertReference}${branchText} (${safeCategory}, ${params.severity}) is submitted for clinical verification.`,
    psa_alert_verified: `High-priority safety alert ${params.alertReference}${branchText} (${safeCategory}, ${params.severity}) has been clinically verified and activated.`,
    psa_review_due: `Patient safety alert ${params.alertReference}${branchText} (${safeCategory}) is scheduled for periodic clinical review.`,
    psa_review_overdue: `Safety alert ${params.alertReference}${branchText} (${safeCategory}) has exceeded its clinical review due date.`,
    psa_reviewer_assigned: `You have been assigned as the clinical reviewer for safety alert ${params.alertReference}${branchText} (${safeCategory}).`,
  };

  const notifPriority =
    params.type === 'psa_review_overdue' ||
    params.severity === 'Critical / STAT' ||
    params.severity === 'High'
      ? 'high'
      : 'normal';

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin', 'Doctor'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'patient_safety_alerts',
    relatedRecordId: params.alertId,
    actionModule: 'patientSafetyAlerts',
    createdByUid: params.createdByUid,
    priority: notifPriority,
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.alertId}__${params.recipientUid || 'roles'}`,
  });
}

// ---------------------------------------------------------------------------
// Phase 81: Clinical Quality Indicators, Audits & Continuous Improvement
// ---------------------------------------------------------------------------

export function createClinicalQualityNotification(params: {
  type:
    | 'cqi_target_missed'
    | 'cqi_audit_assigned'
    | 'cqi_audit_review_requested'
    | 'cqi_audit_approved'
    | 'cqi_improvement_plan_assigned'
    | 'cqi_improvement_due_soon'
    | 'cqi_improvement_overdue'
    | 'cqi_improvement_closed';
  recordId: string;
  referenceCode: string;
  branchId?: string;
  department?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  details?: string;
  dedupKey?: string;
}): AppNotification {
  const branchText = params.branchId && params.branchId !== 'all' ? ` [${params.branchId}]` : '';
  const deptText = params.department && params.department !== 'all'
    ? ` (${sanitizeNotificationText(params.department, 50)})`
    : '';
  const scrubbedRaw = params.details
    ? params.details
        .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted]')
        .replace(/(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[redacted]')
        .replace(/\bSC-\d{4}-\d{3,6}\b/gi, '[redacted]')
        .replace(/\bPAT-\d{2,6}\b/gi, '[redacted]')
    : '';
  const safeDetail = scrubbedRaw ? `: ${sanitizeNotificationText(scrubbedRaw, 80)}` : '';

  const titles: Record<typeof params.type, string> = {
    cqi_target_missed: `Quality Indicator Below Target: ${params.referenceCode}`,
    cqi_audit_assigned: `Quality Audit Assigned: ${params.referenceCode}`,
    cqi_audit_review_requested: `Audit Review Requested: ${params.referenceCode}`,
    cqi_audit_approved: `Quality Audit Finalized: ${params.referenceCode}`,
    cqi_improvement_plan_assigned: `PDSA Plan Assigned: ${params.referenceCode}`,
    cqi_improvement_due_soon: `PDSA Plan Due Soon: ${params.referenceCode}`,
    cqi_improvement_overdue: `PDSA Plan Overdue: ${params.referenceCode}`,
    cqi_improvement_closed: `PDSA Plan Closed: ${params.referenceCode}`,
  };

  const messages: Record<typeof params.type, string> = {
    cqi_target_missed: `Indicator ${params.referenceCode}${branchText}${deptText} is below the clinic-defined operational target${safeDetail}.`,
    cqi_audit_assigned: `Clinical quality audit ${params.referenceCode}${branchText}${deptText} has been assigned to you${safeDetail}.`,
    cqi_audit_review_requested: `Quality audit ${params.referenceCode}${branchText}${deptText} was submitted for independent review${safeDetail}.`,
    cqi_audit_approved: `Quality audit ${params.referenceCode}${branchText}${deptText} approval/closure recorded${safeDetail}.`,
    cqi_improvement_plan_assigned: `Continuous improvement plan ${params.referenceCode}${branchText}${deptText} was assigned to you${safeDetail}.`,
    cqi_improvement_due_soon: `Continuous improvement plan ${params.referenceCode}${branchText}${deptText} is approaching its due date${safeDetail}.`,
    cqi_improvement_overdue: `Continuous improvement plan ${params.referenceCode}${branchText}${deptText} has passed its due date${safeDetail}.`,
    cqi_improvement_closed: `Continuous improvement plan ${params.referenceCode}${branchText}${deptText} has been verified and closed${safeDetail}.`,
  };

  const priority =
    params.type === 'cqi_improvement_overdue' || params.type === 'cqi_target_missed'
      ? 'high'
      : 'normal';

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: params.recipientRoles ?? ['Admin', 'Doctor'],
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'clinical_quality_indicators',
    relatedRecordId: params.recordId,
    actionModule: 'clinicalQualityIndicators',
    createdByUid: params.createdByUid,
    priority,
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

// ---------------------------------------------------------------------------
// Phase 82: Patient Experience, Service Quality & Grievance Resolution
// ---------------------------------------------------------------------------

export function createServiceQualityNotification(params: {
  type:
    | 'feedback_submitted'
    | 'complaint_submitted'
    | 'complaint_assigned'
    | 'complaint_status_updated'
    | 'complaint_clarification_requested'
    | 'complaint_clarification_submitted'
    | 'complaint_resolved'
    | 'complaint_reopened'
    | 'grievance_acknowledged'
    | 'grievance_resolution_proposed'
    | 'grievance_overdue_reminder'
    | 'grievance_recovery_task'
    | 'grievance_closed';
  recordId: string;
  referenceCode: string;
  branchId?: string;
  department?: string;
  confidential?: boolean;
  recipientUid?: string;
  recipientPatientId?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  details?: string;
  dedupKey?: string;
}): AppNotification {
  const branchText = params.branchId && params.branchId !== 'all' ? ` [${params.branchId}]` : '';
  const deptText =
    params.department && !params.confidential && params.department !== 'all'
      ? ` (${sanitizeNotificationText(params.department, 40)})`
      : '';
  const scrubbedRaw =
    params.details && !params.confidential
      ? params.details
          .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted]')
          .replace(/(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[redacted]')
          .replace(/\bSC-\d{4}-\d{3,6}\b/gi, '[redacted]')
          .replace(/\bPAT-\d{2,6}\b/gi, '[redacted]')
      : '';
  const safeDetail = scrubbedRaw ? `: ${sanitizeNotificationText(scrubbedRaw, 72)}` : '';

  const refLabel = params.confidential
    ? `Confidential Grievance ${params.referenceCode}`
    : params.referenceCode;

  const titles: Record<typeof params.type, string> = {
    feedback_submitted: `Service Feedback Recorded: ${params.referenceCode}`,
    complaint_submitted: `New Service Grievance: ${refLabel}`,
    complaint_assigned: `Grievance Assigned: ${refLabel}`,
    complaint_status_updated: `Grievance Updated: ${refLabel}`,
    complaint_clarification_requested: `Additional Info Requested: ${refLabel}`,
    complaint_clarification_submitted: `Patient Reply Received: ${refLabel}`,
    complaint_resolved: `Grievance Resolved: ${refLabel}`,
    complaint_reopened: `Grievance Reopened: ${refLabel}`,
    grievance_acknowledged: `Grievance Acknowledged: ${refLabel}`,
    grievance_resolution_proposed: `Resolution Proposed: ${refLabel}`,
    grievance_overdue_reminder: `Overdue Grievance SLA Reminder: ${refLabel}`,
    grievance_recovery_task: `Service Recovery Task Logged: ${refLabel}`,
    grievance_closed: `Grievance Closed: ${refLabel}`,
  };

  const messages: Record<typeof params.type, string> = {
    feedback_submitted: `Patient experience feedback ${params.referenceCode}${branchText}${deptText} has been recorded${safeDetail}.`,
    complaint_submitted: params.confidential
      ? `Confidential grievance ${params.referenceCode}${branchText} logged under restricted access.`
      : `Service grievance ${params.referenceCode}${branchText}${deptText} logged for review${safeDetail}.`,
    complaint_assigned: params.confidential
      ? `Restricted grievance ${params.referenceCode}${branchText} assigned for confidential handling.`
      : `Grievance ${params.referenceCode}${branchText}${deptText} assigned to clinic handler${safeDetail}.`,
    complaint_status_updated: params.confidential
      ? `Restricted grievance ${params.referenceCode}${branchText} status updated.`
      : `Grievance ${params.referenceCode}${branchText}${deptText} updated${safeDetail}.`,
    complaint_clarification_requested: `Additional information requested on grievance ${params.referenceCode}${branchText}.`,
    complaint_clarification_submitted: `Patient clarification received on grievance ${params.referenceCode}${branchText}.`,
    complaint_resolved: `Grievance ${params.referenceCode}${branchText} marked Resolved${safeDetail}.`,
    complaint_reopened: `Grievance ${params.referenceCode}${branchText} was reopened for follow-up review.`,
    grievance_acknowledged: `Grievance ${params.referenceCode}${branchText} formally acknowledged.`,
    grievance_resolution_proposed: `Resolution proposal recorded for grievance ${params.referenceCode}${branchText}.`,
    grievance_overdue_reminder: params.confidential
      ? `Restricted grievance ${params.referenceCode}${branchText} has exceeded its SLA target.`
      : `Grievance ${params.referenceCode}${branchText}${deptText} exceeded its response/resolution SLA.`,
    grievance_recovery_task: `Non-marketing service recovery follow-up created for grievance ${params.referenceCode}${branchText}.`,
    grievance_closed: `Grievance ${params.referenceCode}${branchText} finalized and closed.`,
  };

  const priority: 'normal' | 'high' =
    params.type === 'grievance_overdue_reminder' ||
    params.type === 'complaint_reopened' ||
    params.confidential
      ? 'high'
      : 'normal';

  const resolvedRoles = params.recipientUid
    ? []
    : params.confidential
    ? ['Admin'] as StaffRole[]
    : params.recipientRoles ?? (['Admin', 'Doctor', 'Receptionist'] as StaffRole[]);

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientPatientId: params.recipientPatientId,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'service_quality',
    relatedRecordId: params.recordId,
    actionModule: 'serviceQuality',
    createdByUid: params.createdByUid,
    priority,
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || params.recipientPatientId || 'roles'}`,
  });
}

// ---------------------------------------------------------------------------
// Phase 94: Medical Equipment Calibration, Biomedical Maintenance & Safety
// Privacy-safe & role-scoped: excludes Accountant from clinical/safety alerts.
// ---------------------------------------------------------------------------

export type BiomedicalNotificationType = Extract<
  NotificationType,
  | 'equipment_calibration_due'
  | 'equipment_calibration_failed'
  | 'equipment_maintenance_overdue'
  | 'equipment_out_of_service'
  | 'equipment_return_to_service_pending'
  | 'equipment_return_to_service_approved'
  | 'equipment_safety_warning'
>;

export function createBiomedicalNotification(params: {
  type: BiomedicalNotificationType;
  recordId: string;
  assetCode: string;
  assetName: string;
  branchId?: string;
  department?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  detail?: string;
  dedupKey?: string;
}): AppNotification {
  const scopeText = [params.branchId, params.department].filter(Boolean).join(' / ');
  const safeDetail = params.detail ? ` — ${sanitizeNotificationText(params.detail, 110)}` : '';
  const deviceLabel = `${sanitizeNotificationText(params.assetName, 60)} (${params.assetCode})`;

  const titles: Record<BiomedicalNotificationType, string> = {
    equipment_calibration_due: `Calibration Due: ${params.assetCode}`,
    equipment_calibration_failed: `Calibration Failed — Out of Service: ${params.assetCode}`,
    equipment_maintenance_overdue: `Preventive Maintenance Overdue: ${params.assetCode}`,
    equipment_out_of_service: `Equipment Out of Service: ${params.assetCode}`,
    equipment_return_to_service_pending: `Return-to-Service Review Needed: ${params.assetCode}`,
    equipment_return_to_service_approved: `Equipment Returned to Service: ${params.assetCode}`,
    equipment_safety_warning: `Equipment Safety Warning: ${params.assetCode}`,
  };

  const messages: Record<BiomedicalNotificationType, string> = {
    equipment_calibration_due: `${deviceLabel} [${scopeText}] has calibration due or overdue. Manual human review required${safeDetail}.`,
    equipment_calibration_failed: `${deviceLabel} [${scopeText}] failed calibration and is flagged Out of Service. Human review & work order escalation required${safeDetail}.`,
    equipment_maintenance_overdue: `${deviceLabel} [${scopeText}] has an overdue preventive maintenance schedule${safeDetail}.`,
    equipment_out_of_service: `${deviceLabel} [${scopeText}] is marked Out of Service. Do not assign to new procedures; existing patient orders require human review${safeDetail}.`,
    equipment_return_to_service_pending: `${deviceLabel} [${scopeText}] awaits Admin or Safety Officer Return-to-Service verification${safeDetail}.`,
    equipment_return_to_service_approved: `${deviceLabel} [${scopeText}] has been verified and authorized to return to clinical service${safeDetail}.`,
    equipment_safety_warning: `Safety notice for ${deviceLabel} [${scopeText}]${safeDetail}.`,
  };

  const resolvedRoles = params.recipientUid
    ? []
    : (params.recipientRoles ?? (['Admin', 'Doctor', 'Pharmacist'] as StaffRole[])).filter(
        (r) => r !== 'Accountant'
      );

  const highPriority =
    params.type === 'equipment_calibration_failed' ||
    params.type === 'equipment_out_of_service' ||
    params.type === 'equipment_safety_warning';

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'biomedical_equipment',
    relatedRecordId: params.recordId,
    actionModule: 'maintenance',
    createdByUid: params.createdByUid,
    priority: highPriority ? 'high' : 'normal',
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}


export function createClinicalGovernanceNotification(params: {
  type:
    | 'policy_review_request'
    | 'policy_published'
    | 'policy_acknowledgement_request'
    | 'committee_action_assigned'
    | 'governance_action_overdue';
  recordId: string;
  referenceCode: string;
  branchId?: string;
  department?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  details?: string;
  dedupKey?: string;
}): AppNotification {
  const branchText = params.branchId && params.branchId !== 'all' ? ` [${params.branchId}]` : '';
  const deptText = params.department && params.department !== 'all' ? ` (${params.department})` : '';
  const safeDetail = params.details ? `: ${sanitizeNotificationText(params.details, 72)}` : '';

  const titles: Record<typeof params.type, string> = {
    policy_review_request: `Medical Policy Review Required: ${params.referenceCode}`,
    policy_published: `Medical Policy Published: ${params.referenceCode}`,
    policy_acknowledgement_request: `Policy Acknowledgement Required: ${params.referenceCode}`,
    committee_action_assigned: `Committee Action Assigned: ${params.referenceCode}`,
    governance_action_overdue: `Governance Action Overdue: ${params.referenceCode}`,
  };

  const messages: Record<typeof params.type, string> = {
    policy_review_request: `Policy ${params.referenceCode}${branchText}${deptText} is submitted for review and approval${safeDetail}.`,
    policy_published: `Policy ${params.referenceCode}${branchText}${deptText} has been approved and published for clinic-wide compliance${safeDetail}.`,
    policy_acknowledgement_request: `Please review and acknowledge published policy ${params.referenceCode}${branchText}${deptText}.`,
    committee_action_assigned: `Governance committee action ${params.referenceCode}${branchText} assigned to you${safeDetail}.`,
    governance_action_overdue: `Governance action ${params.referenceCode}${branchText} has exceeded its due date${safeDetail}.`,
  };

  const priority: 'normal' | 'high' =
    params.type === 'governance_action_overdue' ? 'high' : 'normal';

  const resolvedRoles = params.recipientUid
    ? []
    : params.recipientRoles ?? (['Admin', 'Doctor'] as StaffRole[]);

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'clinical_governance',
    relatedRecordId: params.recordId,
    actionModule: 'clinicalGovernance',
    createdByUid: params.createdByUid,
    priority,
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

export function createStaffCredentialNotification(params: {
  type:
    | 'credential_submitted'
    | 'credential_verified'
    | 'credential_rejected'
    | 'credential_suspended'
    | 'credential_expiring_soon'
    | 'credential_expired'
    | 'credential_renewal_submitted';
  credentialId: string;
  credentialCode: string;
  branchId?: string;
  department?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  intervalTag?: string;
  details?: string;
  dedupKey?: string;
}): AppNotification {
  const branchText = params.branchId && params.branchId !== 'all' ? ` [${params.branchId}]` : '';
  const deptText = params.department && params.department !== 'all' ? ` (${params.department})` : '';
  const safeDetail = params.details ? `: ${sanitizeNotificationText(params.details, 72)}` : '';

  const titles: Record<typeof params.type, string> = {
    credential_submitted: `Credential Submitted: ${params.credentialCode}`,
    credential_verified: `Credential Verified: ${params.credentialCode}`,
    credential_rejected: `Credential Rejected: ${params.credentialCode}`,
    credential_suspended: `Credential Suspended: ${params.credentialCode}`,
    credential_expiring_soon: `Credential Renewal Due Soon: ${params.credentialCode}`,
    credential_expired: `Credential Expired Alert: ${params.credentialCode}`,
    credential_renewal_submitted: `Renewal Submitted: ${params.credentialCode}`,
  };

  const messages: Record<typeof params.type, string> = {
    credential_submitted: `Staff credential ${params.credentialCode}${branchText}${deptText} has been submitted for authorized verification${safeDetail}.`,
    credential_verified: `Staff credential ${params.credentialCode}${branchText}${deptText} verification completed${safeDetail}.`,
    credential_rejected: `Staff credential ${params.credentialCode}${branchText}${deptText} verification was rejected${safeDetail}.`,
    credential_suspended: `Staff credential ${params.credentialCode}${branchText}${deptText} has been suspended by Admin${safeDetail}.`,
    credential_expiring_soon: `Staff credential ${params.credentialCode}${branchText}${deptText} is approaching expiry${params.intervalTag ? ` (${params.intervalTag})` : ''}${safeDetail}.`,
    credential_expired: `Staff credential ${params.credentialCode}${branchText}${deptText} has expired and requires formal renewal review${safeDetail}.`,
    credential_renewal_submitted: `Renewal application for credential ${params.credentialCode}${branchText}${deptText} is awaiting verification review${safeDetail}.`,
  };

  const priority: 'normal' | 'high' =
    params.type === 'credential_expired' || params.type === 'credential_suspended' ? 'high' : 'normal';

  const resolvedRoles = params.recipientUid
    ? []
    : params.recipientRoles ?? (['Admin'] as StaffRole[]);

  const tagSuffix = params.intervalTag ? `__${params.intervalTag}` : '';

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'staff_credentials',
    relatedRecordId: params.credentialId,
    actionModule: 'staffCredentials',
    createdByUid: params.createdByUid,
    priority,
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.credentialId}__${params.recipientUid || 'roles'}${tagSuffix}`,
  });
}

export function createStaffSchedulingNotification(params: {
  type:
    | 'shift_assigned'
    | 'roster_published'
    | 'schedule_changed'
    | 'shift_swap_requested'
    | 'shift_swap_decided'
    | 'upcoming_shift_reminder'
    | 'unfilled_shift_alert';
  recordId: string;
  referenceCode: string;
  branchId?: string;
  department?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  tag?: string;
  details?: string;
  dedupKey?: string;
}): AppNotification {
  const branchText = params.branchId && params.branchId !== 'all' ? ` [${params.branchId}]` : '';
  const deptText = params.department && params.department !== 'all' ? ` (${params.department})` : '';
  const safeDetail = params.details ? `: ${sanitizeNotificationText(params.details, 84)}` : '';

  const titles: Record<typeof params.type, string> = {
    shift_assigned: `Shift Assigned: ${params.referenceCode}`,
    roster_published: `Roster Published: ${params.referenceCode}`,
    schedule_changed: `Schedule Updated: ${params.referenceCode}`,
    shift_swap_requested: `Shift Swap Request: ${params.referenceCode}`,
    shift_swap_decided: `Shift Swap Decision: ${params.referenceCode}`,
    upcoming_shift_reminder: `Upcoming Shift: ${params.referenceCode}`,
    unfilled_shift_alert: `Unfilled Shift Coverage Gap: ${params.referenceCode}`,
  };

  const messages: Record<typeof params.type, string> = {
    shift_assigned: `Duty shift ${params.referenceCode}${branchText}${deptText} has been assigned${safeDetail}.`,
    roster_published: `Workforce duty roster ${params.referenceCode}${branchText} has been formally published${safeDetail}.`,
    schedule_changed: `Schedule update recorded for ${params.referenceCode}${branchText}${deptText}${safeDetail}.`,
    shift_swap_requested: `Shift swap or replacement request ${params.referenceCode}${branchText}${deptText} awaits action${safeDetail}.`,
    shift_swap_decided: `Shift swap request ${params.referenceCode}${branchText}${deptText} decision recorded${safeDetail}.`,
    upcoming_shift_reminder: `Reminder for upcoming shift ${params.referenceCode}${branchText}${deptText}${safeDetail}.`,
    unfilled_shift_alert: `Shift ${params.referenceCode}${branchText}${deptText} has unfilled staffing positions${safeDetail}.`,
  };

  const priority: 'normal' | 'high' =
    params.type === 'unfilled_shift_alert' || params.type === 'schedule_changed' ? 'high' : 'normal';

  const resolvedRoles = params.recipientUid
    ? []
    : params.recipientRoles ?? (['Admin'] as StaffRole[]);

  const tagSuffix = params.tag ? `__${params.tag}` : '';

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'staff_scheduling',
    relatedRecordId: params.recordId,
    actionModule: 'staffScheduling',
    createdByUid: params.createdByUid,
    priority,
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}${tagSuffix}`,
  });
}

export function createStaffPerformanceNotification(params: {
  type:
    | 'appraisal_cycle_opened'
    | 'appraisal_assigned'
    | 'appraisal_self_assessment_submitted'
    | 'appraisal_review_completed'
    | 'appraisal_revision_requested'
    | 'appraisal_approved_closed'
    | 'performance_goal_due';
  recordId: string;
  referenceCode: string;
  branchId?: string;
  department?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  tag?: string;
  details?: string;
  dedupKey?: string;
}): AppNotification {
  const branchText = params.branchId && params.branchId !== 'all' ? ` [${params.branchId}]` : '';
  const deptText = params.department && params.department !== 'all' ? ` (${params.department})` : '';
  const safeDetail = params.details ? `: ${sanitizeNotificationText(params.details, 84)}` : '';

  const titles: Record<typeof params.type, string> = {
    appraisal_cycle_opened: `Appraisal Cycle Open: ${params.referenceCode}`,
    appraisal_assigned: `Appraisal Assigned: ${params.referenceCode}`,
    appraisal_self_assessment_submitted: `Self-Assessment Submitted: ${params.referenceCode}`,
    appraisal_review_completed: `Appraisal Review Ready: ${params.referenceCode}`,
    appraisal_revision_requested: `Appraisal Revision Requested: ${params.referenceCode}`,
    appraisal_approved_closed: `Appraisal Finalized: ${params.referenceCode}`,
    performance_goal_due: `Development Goal Review Due: ${params.referenceCode}`,
  };

  const messages: Record<typeof params.type, string> = {
    appraisal_cycle_opened: `Performance appraisal cycle ${params.referenceCode}${branchText} is now open${safeDetail}.`,
    appraisal_assigned: `Staff appraisal ${params.referenceCode}${branchText}${deptText} has been assigned${safeDetail}.`,
    appraisal_self_assessment_submitted: `Self-assessment for appraisal ${params.referenceCode}${branchText}${deptText} has been submitted${safeDetail}.`,
    appraisal_review_completed: `Manager review completed for appraisal ${params.referenceCode}${branchText}${deptText}${safeDetail}.`,
    appraisal_revision_requested: `Revision requested for appraisal ${params.referenceCode}${branchText}${deptText}${safeDetail}.`,
    appraisal_approved_closed: `Appraisal ${params.referenceCode}${branchText}${deptText} has been approved and finalized${safeDetail}.`,
    performance_goal_due: `Development goal ${params.referenceCode}${branchText}${deptText} is due for progress review${safeDetail}.`,
  };

  const priority: 'normal' | 'high' =
    params.type === 'appraisal_revision_requested' || params.type === 'performance_goal_due'
      ? 'high'
      : 'normal';

  const resolvedRoles = params.recipientUid
    ? []
    : params.recipientRoles ?? (['Admin'] as StaffRole[]);

  const tagSuffix = params.tag ? `__${params.tag}` : '';

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'staff_performance',
    relatedRecordId: params.recordId,
    actionModule: 'staffPerformance',
    createdByUid: params.createdByUid,
    priority,
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}${tagSuffix}`,
  });
}

export function createStaffWellnessNotification(params: {
  type:
    | 'wellness_program_published'
    | 'oh_assessment_assigned'
    | 'oh_restriction_review_due'
    | 'oh_followup_reminder'
    | 'exposure_incident_escalated'
    | 'safety_inspection_assigned'
    | 'safety_corrective_action_due'
    | 'wellness_support_assigned';
  recordId: string;
  referenceCode: string;
  branchId?: string;
  department?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  tag?: string;
  details?: string;
  dedupKey?: string;
}): AppNotification {
  const branchText = params.branchId && params.branchId !== 'all' ? ` [${params.branchId}]` : '';
  const deptText = params.department && params.department !== 'all' ? ` (${params.department})` : '';
  // Never include personal health details in notification messages
  const safeDetail = params.details ? `: ${sanitizeNotificationText(params.details, 84)}` : '';

  const titles: Record<typeof params.type, string> = {
    wellness_program_published: `Voluntary Wellness Programme: ${params.referenceCode}`,
    oh_assessment_assigned: `OH Administrative Review Assigned: ${params.referenceCode}`,
    oh_restriction_review_due: `Work Restriction Review Due: ${params.referenceCode}`,
    oh_followup_reminder: `OH Check-In Reminder: ${params.referenceCode}`,
    exposure_incident_escalated: `Workplace Exposure Escalated: ${params.referenceCode}`,
    safety_inspection_assigned: `Safety Inspection Assigned: ${params.referenceCode}`,
    safety_corrective_action_due: `Safety Corrective Action Due: ${params.referenceCode}`,
    wellness_support_assigned: `Support Request Assigned: ${params.referenceCode}`,
  };

  const messages: Record<typeof params.type, string> = {
    wellness_program_published: `Voluntary wellbeing resource ${params.referenceCode}${branchText} is available${safeDetail}.`,
    oh_assessment_assigned: `Occupational health case ${params.referenceCode}${branchText} assigned for confidential review (open module for details).`,
    oh_restriction_review_due: `Scheduled restriction status review due for ${params.referenceCode}${branchText}${safeDetail}.`,
    oh_followup_reminder: `Occupational health follow-up schedule reminder for ${params.referenceCode}${branchText}.`,
    exposure_incident_escalated: `Workplace safety incident ${params.referenceCode}${branchText}${deptText} escalated per clinic protocol${safeDetail}.`,
    safety_inspection_assigned: `Workplace safety inspection ${params.referenceCode}${branchText}${deptText} assigned${safeDetail}.`,
    safety_corrective_action_due: `Safety corrective action verification due for ${params.referenceCode}${branchText}${safeDetail}.`,
    wellness_support_assigned: `Staff support request ${params.referenceCode}${branchText} assigned for confidential follow-up.`,
  };

  const priority: 'normal' | 'high' =
    params.type === 'exposure_incident_escalated' ||
    params.type === 'oh_restriction_review_due' ||
    params.type === 'safety_corrective_action_due'
      ? 'high'
      : 'normal';

  const resolvedRoles = params.recipientUid
    ? []
    : params.recipientRoles ?? (['Admin'] as StaffRole[]);

  const tagSuffix = params.tag ? `__${params.tag}` : '';

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'staff_wellness',
    relatedRecordId: params.recordId,
    actionModule: 'staffWellness',
    createdByUid: params.createdByUid,
    priority,
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}${tagSuffix}`,
  });
}

export function createPatientEducationNotification(params: {
  type:
    | 'education_submitted_review'
    | 'education_approved'
    | 'education_published'
    | 'education_archived'
    | 'education_review_due';
  recordId: string;
  referenceCode: string;
  branchId?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  details?: string;
  dedupKey?: string;
}): AppNotification {
  const branchText = params.branchId && params.branchId !== 'all' ? ` [${params.branchId}]` : '';
  const safeDetail = params.details ? `: ${sanitizeNotificationText(params.details, 90)}` : '';
  const titles: Record<typeof params.type, string> = {
    education_submitted_review: `Education Guide Review Requested: ${params.referenceCode}`,
    education_approved: `Education Guide Clinically Approved: ${params.referenceCode}`,
    education_published: `Education Guide Published: ${params.referenceCode}`,
    education_archived: `Education Guide Withdrawn / Archived: ${params.referenceCode}`,
    education_review_due: `Education Content Review Due: ${params.referenceCode}`,
  };
  const messages: Record<typeof params.type, string> = {
    education_submitted_review: `Bilingual education guide ${params.referenceCode}${branchText} submitted for Doctor review${safeDetail}.`,
    education_approved: `Doctor approval recorded for patient education guide ${params.referenceCode}${branchText}.`,
    education_published: `Patient education guide ${params.referenceCode}${branchText} is now published to Patient Portal.`,
    education_archived: `Patient education guide ${params.referenceCode}${branchText} has been archived/withdrawn${safeDetail}.`,
    education_review_due: `Periodic clinical review is due for education guide ${params.referenceCode}${branchText}${safeDetail}.`,
  };
  const resolvedRoles = params.recipientUid
    ? []
    : params.recipientRoles ?? (['Admin', 'Doctor'] as StaffRole[]);

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'patient_education',
    relatedRecordId: params.recordId,
    actionModule: 'patientEducation',
    createdByUid: params.createdByUid,
    priority: params.type === 'education_review_due' ? 'high' : 'normal',
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}

export function createFinancialAssistanceNotification(params: {
  type:
    | 'assistance_application_submitted'
    | 'assistance_application_assigned'
    | 'assistance_info_requested'
    | 'assistance_info_submitted'
    | 'assistance_first_approved'
    | 'assistance_approved'
    | 'assistance_partially_approved'
    | 'assistance_rejected'
    | 'assistance_subsidy_applied'
    | 'payment_support_requested'
    | 'payment_support_approved'
    | 'payment_support_rejected'
    | 'payment_support_installment_due'
    | 'payment_support_completed';
  recordId: string;
  referenceCode: string;
  branchId?: string;
  recipientUid?: string;
  recipientPatientId?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  details?: string;
  dedupKey?: string;
}): AppNotification {
  const branchText = params.branchId && params.branchId !== 'all' ? ` [${params.branchId}]` : '';
  const safeDetail = params.details ? ` (${sanitizeNotificationText(params.details, 90)})` : '';
  const titles: Record<typeof params.type, string> = {
    assistance_application_submitted: `Assistance Application Submitted: ${params.referenceCode}`,
    assistance_application_assigned: `Assistance Review Assigned: ${params.referenceCode}`,
    assistance_info_requested: `Additional Info Required: ${params.referenceCode}`,
    assistance_info_submitted: `Assistance Info Updated: ${params.referenceCode}`,
    assistance_first_approved: `Dual Approval Needed: ${params.referenceCode}`,
    assistance_approved: `Financial Assistance Approved: ${params.referenceCode}`,
    assistance_partially_approved: `Assistance Partially Approved: ${params.referenceCode}`,
    assistance_rejected: `Assistance Application Decision: ${params.referenceCode}`,
    assistance_subsidy_applied: `Subsidy Applied to Invoice: ${params.referenceCode}`,
    payment_support_requested: `Payment Support Requested: ${params.referenceCode}`,
    payment_support_approved: `Payment Support Plan Approved: ${params.referenceCode}`,
    payment_support_rejected: `Payment Support Request Declined: ${params.referenceCode}`,
    payment_support_installment_due: `Payment Plan Reminder: ${params.referenceCode}`,
    payment_support_completed: `Payment Plan Completed: ${params.referenceCode}`,
  };
  const messages: Record<typeof params.type, string> = {
    assistance_application_submitted: `Financial assistance application ${params.referenceCode}${branchText} submitted for human review${safeDetail}.`,
    assistance_application_assigned: `You have been assigned to review application ${params.referenceCode}${branchText}.`,
    assistance_info_requested: `Reviewer requested supporting clarification for ${params.referenceCode}${safeDetail}.`,
    assistance_info_submitted: `Additional documentation submitted for ${params.referenceCode}${branchText}.`,
    assistance_first_approved: `First-level approval recorded for ${params.referenceCode}${branchText}; awaiting second-level authorization.`,
    assistance_approved: `Financial assistance application ${params.referenceCode}${branchText} has been approved${safeDetail}.`,
    assistance_partially_approved: `Financial assistance application ${params.referenceCode}${branchText} was partially approved${safeDetail}.`,
    assistance_rejected: `Financial assistance application ${params.referenceCode}${branchText} was declined${safeDetail}.`,
    assistance_subsidy_applied: `Approved assistance subsidy applied to invoice ${params.referenceCode}${branchText}${safeDetail}.`,
    payment_support_requested: `Payment support plan ${params.referenceCode}${branchText} requested for review${safeDetail}.`,
    payment_support_approved: `Payment support plan ${params.referenceCode}${branchText} is now Active${safeDetail}.`,
    payment_support_rejected: `Payment support request ${params.referenceCode}${branchText} was declined${safeDetail}.`,
    payment_support_installment_due: `Reminder for upcoming or due installment on ${params.referenceCode}${safeDetail}.`,
    payment_support_completed: `All scheduled payments for ${params.referenceCode} have been completed.`,
  };

  const resolvedRoles =
    params.recipientUid || params.recipientPatientId
      ? []
      : params.recipientRoles ?? (['Admin', 'Accountant'] as StaffRole[]);

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientPatientId: params.recipientPatientId,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'financial_assistance',
    relatedRecordId: params.recordId,
    actionModule: 'financialAssistance',
    createdByUid: params.createdByUid,
    priority:
      params.type === 'assistance_first_approved' || params.type === 'payment_support_installment_due'
        ? 'high'
        : 'normal',
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || params.recipientPatientId || 'roles'}`,
  });
}

// ============================================================================
// PHASE 91: PRIVACY-SAFE INSURANCE, TPA & CASHLESS CLAIMS NOTIFICATIONS
// ============================================================================

export type InsuranceNotificationType = Extract<
  NotificationType,
  | 'insurance_profile_submitted'
  | 'insurance_profile_verified'
  | 'insurance_profile_rejected'
  | 'insurance_profile_expiring'
  | 'preauth_submitted'
  | 'preauth_query_raised'
  | 'preauth_query_responded'
  | 'preauth_approved'
  | 'preauth_rejected'
  | 'claim_submitted'
  | 'claim_query_raised'
  | 'claim_query_responded'
  | 'claim_approved'
  | 'claim_rejected'
  | 'claim_settled'
  | 'claim_appealed'
>;

export function createInsuranceNotification(params: {
  type: InsuranceNotificationType;
  recordId: string;
  referenceCode: string; // Short non-PII ref code e.g. CLM-2026-0001 / PIP-2026-0001
  branchId?: string;
  recipientUid?: string;
  recipientPatientId?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  detailText?: string; // Sanitized summary only — NO diagnosis, NO full policy/member number, NO sensitive doc content
  dedupKey?: string;
}): AppNotification {
  const safeDetail = params.detailText
    ? ` (${sanitizeNotificationText(params.detailText, 90)})`
    : '';
  const branchText = params.branchId ? ` [Branch: ${params.branchId}]` : '';

  const titles: Record<InsuranceNotificationType, string> = {
    insurance_profile_submitted: 'Insurance Profile Submitted',
    insurance_profile_verified: 'Insurance Profile Verified',
    insurance_profile_rejected: 'Insurance Profile Rejected',
    insurance_profile_expiring: 'Insurance Policy Expiry Alert',
    preauth_submitted: 'Pre-Authorization Submitted',
    preauth_query_raised: 'Pre-Authorization Query Raised',
    preauth_query_responded: 'Pre-Authorization Query Responded',
    preauth_approved: 'Pre-Authorization Approved',
    preauth_rejected: 'Pre-Authorization Rejected',
    claim_submitted: 'Insurance Claim Submitted',
    claim_query_raised: 'Insurance Claim Query Raised',
    claim_query_responded: 'Insurance Claim Query Responded',
    claim_approved: 'Insurance Claim Approved',
    claim_rejected: 'Insurance Claim Rejected',
    claim_settled: 'Insurer Settlement Reconciled',
    claim_appealed: 'Claim Appeal / Resubmission Logged',
  };

  const messages: Record<InsuranceNotificationType, string> = {
    insurance_profile_submitted: `Insurance profile ${params.referenceCode}${branchText} submitted for document verification.`,
    insurance_profile_verified: `Insurance profile ${params.referenceCode}${branchText} documents were clinic-verified${safeDetail}.`,
    insurance_profile_rejected: `Insurance profile ${params.referenceCode}${branchText} could not be verified${safeDetail}.`,
    insurance_profile_expiring: `Insurance profile ${params.referenceCode}${branchText} is expiring soon or expired${safeDetail}.`,
    preauth_submitted: `Pre-authorization ${params.referenceCode}${branchText} has been submitted for TPA/insurer review.`,
    preauth_query_raised: `Insurer/TPA raised a query on pre-authorization ${params.referenceCode}${safeDetail}.`,
    preauth_query_responded: `Response submitted for pre-authorization query ${params.referenceCode}${branchText}.`,
    preauth_approved: `Insurer/TPA pre-authorization decision recorded for ${params.referenceCode}${safeDetail}.`,
    preauth_rejected: `Pre-authorization ${params.referenceCode} was declined by the insurer/TPA${safeDetail}.`,
    claim_submitted: `Claim ${params.referenceCode}${branchText} was submitted to the insurer/TPA.`,
    claim_query_raised: `Insurer/TPA raised a query for claim ${params.referenceCode}${safeDetail}.`,
    claim_query_responded: `Query response logged for claim ${params.referenceCode}${branchText}.`,
    claim_approved: `Insurer/TPA claim approval recorded for ${params.referenceCode}${safeDetail}. Awaiting settlement reconciliation.`,
    claim_rejected: `Claim ${params.referenceCode} was rejected by the insurer/TPA${safeDetail}.`,
    claim_settled: `Insurer settlement payment reconciled for claim ${params.referenceCode}${safeDetail}.`,
    claim_appealed: `Claim ${params.referenceCode}${branchText} appeal/resubmission has been recorded${safeDetail}.`,
  };

  const resolvedRoles =
    params.recipientUid || params.recipientPatientId
      ? []
      : params.recipientRoles ?? (['Admin', 'Accountant', 'Receptionist'] as StaffRole[]);

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientPatientId: params.recipientPatientId,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'insurance_claims',
    relatedRecordId: params.recordId,
    actionModule: 'insuranceClaims',
    createdByUid: params.createdByUid,
    priority:
      params.type === 'preauth_query_raised' ||
      params.type === 'claim_query_raised' ||
      params.type === 'insurance_profile_expiring'
        ? 'high'
        : 'normal',
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || params.recipientPatientId || 'roles'}`,
  });
}

// ---------------------------------------------------------------------------
// Phase 92: Patient Transport, Ambulance & Medical Transfer Notifications
// Privacy-safe: omits clinical diagnoses, handling notes, and phone numbers.
// Explicitly in-app only (no SMS, WhatsApp, or live GPS claimed).
// ---------------------------------------------------------------------------

export type TransportNotificationType = Extract<
  NotificationType,
  | 'transport_requested'
  | 'transport_approved'
  | 'transport_assigned'
  | 'transport_rescheduled'
  | 'transport_cancelled'
  | 'transport_arrived'
  | 'transport_handover_completed'
  | 'transport_emergency_escalated'
  | 'transfer_authorized'
  | 'transfer_acknowledged'
>;

export function createTransportNotification(params: {
  type: TransportNotificationType;
  recordId: string;
  referenceCode: string;
  branchId?: string;
  scheduledSlot?: string;
  recipientUid?: string;
  recipientPatientId?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  dedupKey?: string;
}): AppNotification {
  const branchText = params.branchId ? ` [${params.branchId}]` : '';
  const safeSlot = params.scheduledSlot
    ? ` (${sanitizeNotificationText(params.scheduledSlot, 32)})`
    : '';

  const titles: Record<TransportNotificationType, string> = {
    transport_requested: `Transport Requested: ${params.referenceCode}`,
    transport_approved: `Transport Approved: ${params.referenceCode}`,
    transport_assigned: `Transport Vehicle Assigned: ${params.referenceCode}`,
    transport_rescheduled: `Transport Schedule Updated: ${params.referenceCode}`,
    transport_cancelled: `Transport Cancelled: ${params.referenceCode}`,
    transport_arrived: `Transport Arrived: ${params.referenceCode}`,
    transport_handover_completed: `Transport Handover Completed: ${params.referenceCode}`,
    transport_emergency_escalated: `Emergency Transport Escalation: ${params.referenceCode}`,
    transfer_authorized: `Medical Transfer Authorized: ${params.referenceCode}`,
    transfer_acknowledged: `Transfer Handover Acknowledged: ${params.referenceCode}`,
  };

  const messages: Record<TransportNotificationType, string> = {
    transport_requested: `Transport request ${params.referenceCode}${branchText}${safeSlot} has been created and awaits review.`,
    transport_approved: `Transport request ${params.referenceCode}${branchText}${safeSlot} has been approved for manual vehicle assignment.`,
    transport_assigned: `A clinic-coordinated transport vehicle has been manually assigned for ${params.referenceCode}${safeSlot}. Check portal/desk for pickup details (in-app update only).`,
    transport_rescheduled: `Scheduled pickup time for transport ${params.referenceCode}${safeSlot} has been updated. Please confirm availability in-app.`,
    transport_cancelled: `Transport request ${params.referenceCode}${branchText} has been cancelled. Contact the clinic desk if rebooking is needed.`,
    transport_arrived: `Transport ${params.referenceCode}${branchText} has arrived at the destination; handover confirmation is pending.`,
    transport_handover_completed: `Transport ${params.referenceCode}${branchText} arrival and handover confirmation have been completed.`,
    transport_emergency_escalated: `Human-confirmed emergency transport escalation logged for ${params.referenceCode}${branchText}. Follow clinic emergency protocol and local emergency services immediately.`,
    transfer_authorized: `Inter-facility medical transfer ${params.referenceCode}${branchText} has received clinical doctor authorization.`,
    transfer_acknowledged: `Receiving facility handover acknowledgement recorded for transfer ${params.referenceCode}${branchText}.`,
  };

  const resolvedRoles =
    params.recipientUid || params.recipientPatientId
      ? []
      : (params.recipientRoles ?? (['Admin', 'Doctor', 'Receptionist'] as StaffRole[])).filter(
          (r) => r !== 'Pharmacist'
        );

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientPatientId: params.recipientPatientId,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'patient_transport',
    relatedRecordId: params.recordId,
    actionModule: 'patientTransport',
    createdByUid: params.createdByUid,
    priority:
      params.type === 'transport_emergency_escalated' ||
      params.type === 'transport_cancelled' ||
      params.type === 'transport_rescheduled'
        ? 'high'
        : 'normal',
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || params.recipientPatientId || 'roles'}`,
  });
}

// ---------------------------------------------------------------------------
// Phase 93: Patient Satisfaction, Loyalty Governance & Community Outreach
// Privacy-safe & consent-aware: omits PHI/comments, excludes Accountant.
// ---------------------------------------------------------------------------

export type EngagementNotificationType = Extract<
  NotificationType,
  | 'survey_published'
  | 'survey_response_received'
  | 'feedback_followup_assigned'
  | 'feedback_escalated_to_complaint'
  | 'loyalty_points_awarded'
  | 'loyalty_policy_updated'
  | 'outreach_event_published'
  | 'outreach_registration_confirmed'
>;

export function createEngagementNotification(params: {
  type: EngagementNotificationType;
  recordId: string;
  referenceCode: string;
  branchId?: string;
  recipientUid?: string;
  recipientPatientId?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  detail?: string;
  dedupKey?: string;
}): AppNotification {
  const branchText = params.branchId && params.branchId !== 'ALL' ? ` [${params.branchId}]` : '';
  const safeDetail = params.detail ? ` — ${sanitizeNotificationText(params.detail, 90)}` : '';

  const titles: Record<EngagementNotificationType, string> = {
    survey_published: `New Clinic Survey Available: ${params.referenceCode}`,
    survey_response_received: `Survey Response Logged: ${params.referenceCode}`,
    feedback_followup_assigned: `Experience Follow-Up Assigned: ${params.referenceCode}`,
    feedback_escalated_to_complaint: `Feedback Escalated to Complaint: ${params.referenceCode}`,
    loyalty_points_awarded: `Loyalty Points Updated: ${params.referenceCode}`,
    loyalty_policy_updated: `Loyalty Programme Policy Updated`,
    outreach_event_published: `Community Health Event Open: ${params.referenceCode}`,
    outreach_registration_confirmed: `Outreach Registration Confirmed: ${params.referenceCode}`,
  };

  const messages: Record<EngagementNotificationType, string> = {
    survey_published: `A voluntary clinic experience survey (${params.referenceCode}${branchText}) is open in the Patient Portal${safeDetail}.`,
    survey_response_received: `A patient satisfaction survey response (${params.referenceCode}${branchText}) has been recorded for service quality review.`,
    feedback_followup_assigned: `Service recovery follow-up ${params.referenceCode}${branchText} has been assigned for authorized review${safeDetail}.`,
    feedback_escalated_to_complaint: `Experience follow-up ${params.referenceCode}${branchText} was escalated to the Patient Complaints register${safeDetail}.`,
    loyalty_points_awarded: `Non-cash, non-transferable loyalty points update recorded (${params.referenceCode})${safeDetail}.`,
    loyalty_policy_updated: `Clinic non-cash loyalty programme governance policy has been updated${safeDetail}.`,
    outreach_event_published: `A voluntary community health outreach event (${params.referenceCode}${branchText}) is open for consent-based registration${safeDetail}.`,
    outreach_registration_confirmed: `Consent-based registration ${params.referenceCode}${branchText} has been confirmed in-app${safeDetail}.`,
  };

  const category: NotificationCategory =
    params.type === 'survey_response_received' ||
    params.type === 'feedback_followup_assigned' ||
    params.type === 'feedback_escalated_to_complaint'
      ? 'service_quality'
      : 'community_outreach';

  const resolvedRoles =
    params.recipientUid || params.recipientPatientId
      ? []
      : (params.recipientRoles ?? (['Admin', 'Doctor', 'Receptionist'] as StaffRole[])).filter(
          (r) => r !== 'Accountant'
        );

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientPatientId: params.recipientPatientId,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category,
    relatedRecordId: params.recordId,
    actionModule: category === 'service_quality' ? 'serviceQuality' : 'crmEngagement',
    createdByUid: params.createdByUid,
    priority: params.type === 'feedback_escalated_to_complaint' ? 'high' : 'normal',
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || params.recipientPatientId || 'roles'}`,
  });
}

// ---------------------------------------------------------------------------
// Phase 95: Emergency Crash Cart, Emergency Supplies & Readiness Notifications
// Strictly zero-PII; excludes Receptionist, Accountant, and Patient.
// ---------------------------------------------------------------------------

export type EmergencyCartNotificationType = Extract<
  NotificationType,
  | 'emergency_cart_inspection_due'
  | 'emergency_cart_inspection_overdue'
  | 'emergency_cart_inspection_failed'
  | 'emergency_cart_inspection_approved'
  | 'emergency_cart_seal_broken'
  | 'emergency_cart_sealed'
  | 'emergency_cart_shortage_detected'
  | 'emergency_cart_expired_item'
  | 'emergency_replenishment_requested'
  | 'emergency_replenishment_approved'
  | 'emergency_replenishment_fulfilled'
  | 'emergency_cart_out_of_service'
>;

export function createEmergencyCartNotification(params: {
  type: EmergencyCartNotificationType;
  recordId: string;
  cartCode: string;
  branchId?: string;
  detail?: string;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  createdByUid?: string;
  dedupKey?: string;
}): AppNotification {
  const branchText = params.branchId && params.branchId !== 'ALL' ? ` [${params.branchId}]` : '';
  const safeDetail = params.detail ? ` — ${sanitizeNotificationText(params.detail, 90)}` : '';

  const titles: Record<EmergencyCartNotificationType, string> = {
    emergency_cart_inspection_due: `Crash Cart Inspection Due: ${params.cartCode}`,
    emergency_cart_inspection_overdue: `Crash Cart Inspection Overdue: ${params.cartCode}`,
    emergency_cart_inspection_failed: `Crash Cart Inspection Failed: ${params.cartCode}`,
    emergency_cart_inspection_approved: `Crash Cart Inspection Verified: ${params.cartCode}`,
    emergency_cart_seal_broken: `Crash Cart Seal Broken: ${params.cartCode}`,
    emergency_cart_sealed: `Crash Cart Sealed Ready: ${params.cartCode}`,
    emergency_cart_shortage_detected: `Crash Cart Shortage Detected: ${params.cartCode}`,
    emergency_cart_expired_item: `Crash Cart Expired/Recalled Supply: ${params.cartCode}`,
    emergency_replenishment_requested: `Cart Replenishment Requested: ${params.cartCode}`,
    emergency_replenishment_approved: `Cart Replenishment Approved: ${params.cartCode}`,
    emergency_replenishment_fulfilled: `Cart Replenishment Fulfilled: ${params.cartCode}`,
    emergency_cart_out_of_service: `Crash Cart Out of Service: ${params.cartCode}`,
  };

  const messages: Record<EmergencyCartNotificationType, string> = {
    emergency_cart_inspection_due: `Scheduled readiness inspection is due for crash cart ${params.cartCode}${branchText}${safeDetail}.`,
    emergency_cart_inspection_overdue: `Readiness inspection is overdue for crash cart ${params.cartCode}${branchText}${safeDetail}.`,
    emergency_cart_inspection_failed: `Crash cart ${params.cartCode}${branchText} failed inspection checks and cannot be marked Ready${safeDetail}.`,
    emergency_cart_inspection_approved: `Crash cart inspection for ${params.cartCode}${branchText} was verified and approved${safeDetail}.`,
    emergency_cart_seal_broken: `Security seal broken on crash cart ${params.cartCode}${branchText}. Fresh inspection is required before sealing Ready${safeDetail}.`,
    emergency_cart_sealed: `Crash cart ${params.cartCode}${branchText} has been verified and sealed for readiness${safeDetail}.`,
    emergency_cart_shortage_detected: `Supply shortage logged for crash cart ${params.cartCode}${branchText}${safeDetail}.`,
    emergency_cart_expired_item: `Expired or recalled item flagged on crash cart ${params.cartCode}${branchText}${safeDetail}.`,
    emergency_replenishment_requested: `Emergency supply replenishment requested for crash cart ${params.cartCode}${branchText}${safeDetail}.`,
    emergency_replenishment_approved: `Human-approved replenishment authorized for crash cart ${params.cartCode}${branchText}${safeDetail}.`,
    emergency_replenishment_fulfilled: `Replenishment stock fulfilled for crash cart ${params.cartCode}${branchText}${safeDetail}. Re-inspection may proceed.`,
    emergency_cart_out_of_service: `Crash cart ${params.cartCode}${branchText} has been placed Out of Service${safeDetail}.`,
  };

  const resolvedRoles = params.recipientUid
    ? []
    : (params.recipientRoles ?? (['Admin', 'Doctor', 'Pharmacist'] as StaffRole[])).filter(
        (r) => r !== 'Receptionist' && r !== 'Accountant'
      );

  const highPriorityTypes = new Set<EmergencyCartNotificationType>([
    'emergency_cart_inspection_overdue',
    'emergency_cart_inspection_failed',
    'emergency_cart_seal_broken',
    'emergency_cart_expired_item',
    'emergency_cart_out_of_service',
    'emergency_cart_shortage_detected',
  ]);

  return createSafeNotification({
    recipientUid: params.recipientUid,
    recipientRoles: resolvedRoles,
    title: titles[params.type],
    message: messages[params.type],
    type: params.type,
    category: 'emergency_carts',
    relatedRecordId: params.recordId,
    actionModule: 'emergencyCarts',
    createdByUid: params.createdByUid,
    priority: highPriorityTypes.has(params.type) ? 'high' : 'normal',
    dedupKey:
      params.dedupKey ||
      `${params.type}__${params.recordId}__${params.recipientUid || 'roles'}`,
  });
}







