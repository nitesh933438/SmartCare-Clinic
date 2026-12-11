import {
  ClinicalGovernancePolicyRecord,
  ClinicalGovernancePolicyVersion,
  GovernanceCommitteeRecord,
  CommitteeMeetingRecord,
  InternalComplianceReviewRecord,
  StaffPolicyAcknowledgementRecord,
  GovernanceActionRecord,
  GovernanceActionProgressUpdate,
  StaffRole,
} from '../types/clinic';

/**
 * Helper to generate policy reference code e.g. POL-2026-0001
 */
export function generatePolicyCode(existingCount: number): string {
  const num = String(existingCount + 1).padStart(4, '0');
  return `POL-2026-${num}`;
}

/**
 * Helper to generate committee code e.g. COM-2026-0001
 */
export function generateCommitteeCode(existingCount: number): string {
  const num = String(existingCount + 1).padStart(4, '0');
  return `COM-2026-${num}`;
}

/**
 * Helper to generate compliance review code e.g. ICR-2026-0001
 */
export function generateComplianceReviewCode(existingCount: number): string {
  const num = String(existingCount + 1).padStart(4, '0');
  return `ICR-2026-${num}`;
}

/**
 * Helper to generate governance action code e.g. GAC-2026-0001
 */
export function generateGovernanceActionCode(existingCount: number): string {
  const num = String(existingCount + 1).padStart(4, '0');
  return `GAC-2026-${num}`;
}

/**
 * Check if a policy is due for review or overdue
 */
export function isPolicyReviewDueOrOverdue(reviewDate: string): 'current' | 'due_soon' | 'overdue' {
  if (!reviewDate) return 'current';
  const today = new Date().toISOString().split('T')[0];
  const rev = new Date(reviewDate).getTime();
  const now = new Date(today).getTime();
  const diffDays = Math.ceil((rev - now) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'overdue';
  if (diffDays <= 30) return 'due_soon';
  return 'current';
}

/**
 * Check if a governance action is overdue
 */
export function isActionOverdue(dueDate: string, status: string): boolean {
  if (status === 'Verified & Closed') return false;
  const today = new Date().toISOString().split('T')[0];
  return dueDate < today;
}

/**
 * Export Clinical Governance Policies to CSV
 */
export function exportPoliciesToCSV(policies: ClinicalGovernancePolicyRecord[]): void {
  const headers = [
    'Policy Code',
    'Title',
    'Category',
    'Department',
    'Status',
    'Version',
    'Owner',
    'Effective Date',
    'Review Date',
    'Branch',
  ];
  const rows = policies.map((p) => [
    p.policyCode,
    `"${p.title.replace(/"/g, '""')}"`,
    `"${p.category}"`,
    `"${p.department}"`,
    p.status,
    String(p.version),
    `"${p.policyOwnerName}"`,
    p.effectiveDate,
    p.reviewDate,
    p.branchId,
  ]);
  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `clinical_governance_policies_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Export Compliance Reviews to CSV
 */
export function exportComplianceReviewsToCSV(reviews: InternalComplianceReviewRecord[]): void {
  const headers = [
    'Review Code',
    'Scope',
    'Department',
    'Reviewer',
    'Outcome',
    'Approval Status',
    'Linked Policy',
    'Branch',
    'Created At',
  ];
  const rows = reviews.map((r) => [
    r.reviewCode,
    `"${r.scope.replace(/"/g, '""')}"`,
    `"${r.department}"`,
    `"${r.reviewerName}"`,
    r.outcome,
    r.approvalStatus,
    `"${r.linkedPolicyTitle || 'N/A'}"`,
    r.branchId,
    r.createdAt,
  ]);
  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `internal_compliance_reviews_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Export Governance Actions to CSV
 */
export function exportGovernanceActionsToCSV(actions: GovernanceActionRecord[]): void {
  const headers = [
    'Action Code',
    'Title',
    'Priority',
    'Due Date',
    'Assigned Staff',
    'Status',
    'Branch',
    'Evidence References',
  ];
  const rows = actions.map((a) => [
    a.actionCode,
    `"${a.title.replace(/"/g, '""')}"`,
    a.priority,
    a.dueDate,
    `"${a.assignedStaffName}"`,
    a.status,
    a.branchId,
    `"${a.evidenceReferences || 'N/A'}"`,
  ]);
  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `governance_actions_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
