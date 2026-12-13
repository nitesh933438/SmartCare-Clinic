import { describe, expect, it } from 'vitest';
import {
  archiveKnowledgeDocument,
  assertActorCanDownloadKnowledgeAttachment,
  assignKnowledgeReviewer,
  attachReferenceFileToKnowledgeDoc,
  buildKnowledgeBaseDashboardSummary,
  buildSafeKnowledgeAttachmentKey,
  canActorAccessKnowledgeBase,
  canActorApproveOrRejectKnowledgeDoc,
  canActorCreateOrEditKnowledgeDraft,
  canStaffViewKnowledgeDoc,
  CLINICAL_KB_SAFETY_DISCLAIMER,
  createKnowledgeDocumentDraft,
  editKnowledgeDocumentDraft,
  filterKnowledgeDocsForActor,
  getActivePublishedGuidance,
  getKnowledgeReviewDueState,
  getKnowledgeStorageRuntimeStatement,
  isPrivateKnowledgeStorageKeyValid,
  publishKnowledgeDocument,
  resolveRelatedKnowledgeDocuments,
  reviewKnowledgeDocument,
  searchAndFilterKnowledgeDocs,
  startNewRevisionFromKnowledgeDoc,
  submitKnowledgeDocForReview,
  validateKnowledgeAttachmentFile,
} from '../../src/lib/clinicalKnowledgeBase';
import type { ClinicalKnowledgeDocument } from '../../src/types/clinic';
import { KnowledgeBaseActor } from '../../src/lib/clinicalKnowledgeBase';

const INITIAL_CLINICAL_KNOWLEDGE_DOCS: ClinicalKnowledgeDocument[] = [
  {
    id: 'ckb_ckb_pro_2026_0001',
    documentCode: 'CKB-PRO-2026-0001',
    title: 'Outpatient Sepsis Early Recognition & Triage Escalation Protocol',
    documentType: 'Clinical Protocol',
    department: 'General Internal Medicine',
    category: 'Clinical Triage & Escalation',
    tags: ['sepsis', 'triage', 'escalation'],
    summary: 'Outpatient sepsis screening checklist and clinician escalation guidance.',
    instructions: '1. Measure vitals and mental status.\n2. Escalate immediately to attending physician.',
    branchId: 'branch-main',
    visibilityScope: 'All Clinic Staff',
    status: 'Published',
    versionNumber: 2,
    effectiveDate: '2026-01-15',
    reviewDueDate: '2027-12-01',
    ownerUid: 'user-01',
    ownerName: 'Dr. Rajesh Sharma',
    ownerRole: 'Doctor',
    assignedReviewerUid: 'user-admin',
    assignedReviewerName: 'Clinic Admin',
    assignedReviewerRole: 'Admin',
    approvedByUid: 'user-admin',
    approvedByName: 'Clinic Admin',
    publishedByUid: 'user-admin',
    publishedByName: 'Clinic Admin',
    relatedDocumentIds: ['ckb_ckb_pro_2026_0003'],
    referenceOnlyDisclaimer: true,
    noAiClinicalDecisionNotice: true,
    noAutoApplyToPatientNotice: true,
    attachments: [],
    versions: [
      {
        versionNumber: 1,
        title: 'Outpatient Sepsis Screening Checklist (Initial)',
        status: 'Published',
        summary: 'Initial outpatient screening draft.',
        instructions: '1. Measure vitals.',
        effectiveDate: '2025-06-01',
        reviewDueDate: '2026-06-01',
        createdByUid: 'user-01',
        createdByName: 'Dr. Rajesh Sharma',
        createdAt: '2025-06-01T09:00:00.000Z',
        attachmentIds: [],
      },
      {
        versionNumber: 2,
        title: 'Outpatient Sepsis Early Recognition & Triage Escalation Protocol',
        status: 'Published',
        summary: 'Outpatient sepsis screening checklist and clinician escalation guidance.',
        instructions: '1. Measure vitals and mental status.\n2. Escalate immediately to attending physician.',
        effectiveDate: '2026-01-15',
        reviewDueDate: '2027-12-01',
        createdByUid: 'user-01',
        createdByName: 'Dr. Rajesh Sharma',
        createdAt: '2026-01-15T09:00:00.000Z',
        attachmentIds: [],
      },
    ],
    reviews: [],
    auditHistory: [],
    createdAt: '2025-06-01T09:00:00.000Z',
    updatedAt: '2026-01-15T09:00:00.000Z',
  },
  {
    id: 'ckb_ckb_sop_2026_0002',
    documentCode: 'CKB-SOP-2026-0002',
    title: 'High-Alert Medication Double-Check Dispensing SOP',
    documentType: 'Standard Operating Procedure',
    department: 'Pharmacy',
    category: 'Medication Safety & Dispensing',
    tags: ['pharmacy', 'dispensing'],
    summary: 'Two-person verification SOP for high-alert outpatient medicines.',
    instructions: '1. Perform second pharmacist check before counter handoff.',
    branchId: 'branch-main',
    visibilityScope: 'Pharmacy & Admin',
    status: 'Published',
    versionNumber: 1,
    effectiveDate: '2026-02-01',
    reviewDueDate: '2027-12-01',
    ownerUid: 'user-04',
    ownerName: 'Priya Nair',
    ownerRole: 'Pharmacist',
    referenceOnlyDisclaimer: true,
    noAiClinicalDecisionNotice: true,
    noAutoApplyToPatientNotice: true,
    attachments: [],
    versions: [],
    reviews: [],
    auditHistory: [],
    createdAt: '2026-02-01T09:00:00.000Z',
    updatedAt: '2026-02-01T09:00:00.000Z',
  },
  {
    id: 'ckb_ckb_pro_2026_0003',
    documentCode: 'CKB-PRO-2026-0003',
    title: 'Anaphylaxis Outpatient Emergency Preparedness Reference',
    documentType: 'Clinical Protocol',
    department: 'Emergency & Safety',
    category: 'Emergency Response & Resuscitation',
    tags: ['allergy', 'emergency'],
    summary: 'Clinic emergency trolley epinephrine reference.',
    instructions: '1. Summon attending physician immediately.',
    branchId: 'branch-main',
    visibilityScope: 'All Clinic Staff',
    status: 'Published',
    versionNumber: 1,
    effectiveDate: '2025-10-01',
    reviewDueDate: '2026-10-01',
    ownerUid: 'user-01',
    ownerName: 'Dr. Rajesh Sharma',
    ownerRole: 'Doctor',
    referenceOnlyDisclaimer: true,
    noAiClinicalDecisionNotice: true,
    noAutoApplyToPatientNotice: true,
    attachments: [],
    versions: [],
    reviews: [],
    auditHistory: [],
    createdAt: '2025-10-01T09:00:00.000Z',
    updatedAt: '2025-10-01T09:00:00.000Z',
  },
  {
    id: 'ckb_ckb_sop_2026_0004',
    documentCode: 'CKB-SOP-2026-0004',
    title: 'Two-Identifier Patient Intake Verification SOP',
    documentType: 'Standard Operating Procedure',
    department: 'Reception & Front Desk',
    category: 'Patient Intake & Front Desk',
    tags: ['intake', 'identity'],
    summary: 'Front desk verification of full name and phone/DOB.',
    instructions: '1. Confirm two patient identifiers before registration check-in.',
    branchId: 'all',
    visibilityScope: 'All Clinic Staff',
    status: 'Published',
    versionNumber: 1,
    effectiveDate: '2026-03-01',
    reviewDueDate: '2027-12-01',
    ownerUid: 'user-admin',
    ownerName: 'Clinic Admin',
    ownerRole: 'Admin',
    referenceOnlyDisclaimer: true,
    noAiClinicalDecisionNotice: true,
    noAutoApplyToPatientNotice: true,
    attachments: [],
    versions: [],
    reviews: [],
    auditHistory: [],
    createdAt: '2026-03-01T09:00:00.000Z',
    updatedAt: '2026-03-01T09:00:00.000Z',
  },
  {
    id: 'ckb_ckb_sop_2026_0005',
    documentCode: 'CKB-SOP-2026-0005',
    title: 'Cold Chain Excursion Quarantine SOP',
    documentType: 'Standard Operating Procedure',
    department: 'Pharmacy',
    category: 'Medication Safety & Dispensing',
    tags: ['cold-chain'],
    summary: 'Quarantine and QA escalation when refrigerator excursions occur.',
    instructions: '1. Tag affected shelf as Quarantine.',
    branchId: 'branch-main',
    visibilityScope: 'Pharmacy & Admin',
    status: 'Under Review',
    versionNumber: 1,
    effectiveDate: '2026-12-15',
    reviewDueDate: '2027-12-15',
    ownerUid: 'user-04',
    ownerName: 'Priya Nair',
    ownerRole: 'Pharmacist',
    assignedReviewerUid: 'user-01',
    assignedReviewerName: 'Dr. Rajesh Sharma',
    assignedReviewerRole: 'Doctor',
    referenceOnlyDisclaimer: true,
    noAiClinicalDecisionNotice: true,
    noAutoApplyToPatientNotice: true,
    attachments: [],
    versions: [],
    reviews: [],
    auditHistory: [],
    createdAt: '2026-12-05T09:00:00.000Z',
    updatedAt: '2026-12-05T09:00:00.000Z',
  },
  {
    id: 'ckb_ckb_pro_2026_0006',
    documentCode: 'CKB-PRO-2026-0006',
    title: 'Outpatient Blood Glucose Monitoring Protocol',
    documentType: 'Clinical Protocol',
    department: 'General Internal Medicine',
    category: 'Acute & Chronic Care Reference',
    tags: ['glucose'],
    summary: 'Point-of-care capillary glucose testing protocol.',
    instructions: '1. Calibrate glucometer daily.',
    branchId: 'branch-main',
    visibilityScope: 'Clinical Staff Only',
    status: 'Approved',
    versionNumber: 1,
    effectiveDate: '2026-12-20',
    reviewDueDate: '2027-12-20',
    ownerUid: 'user-01',
    ownerName: 'Dr. Rajesh Sharma',
    ownerRole: 'Doctor',
    referenceOnlyDisclaimer: true,
    noAiClinicalDecisionNotice: true,
    noAutoApplyToPatientNotice: true,
    attachments: [],
    versions: [],
    reviews: [],
    auditHistory: [],
    createdAt: '2026-12-06T09:00:00.000Z',
    updatedAt: '2026-12-06T09:00:00.000Z',
  },
  {
    id: 'ckb_ckb_pro_2026_0007',
    documentCode: 'CKB-PRO-2026-0007',
    title: 'North Branch Nebulization Triage Draft',
    documentType: 'Clinical Protocol',
    department: 'Nursing & Triage',
    category: 'Clinical Triage & Escalation',
    tags: ['north'],
    summary: 'North branch respiratory triage draft.',
    instructions: '1. Assess respiratory rate.',
    branchId: 'branch-north',
    visibilityScope: 'Doctor & Admin Only',
    status: 'Draft',
    versionNumber: 1,
    effectiveDate: '2026-12-25',
    reviewDueDate: '2027-12-25',
    ownerUid: 'user-north-doc',
    ownerName: 'Dr. North Clinician',
    ownerRole: 'Doctor',
    referenceOnlyDisclaimer: true,
    noAiClinicalDecisionNotice: true,
    noAutoApplyToPatientNotice: true,
    attachments: [],
    versions: [],
    reviews: [],
    auditHistory: [],
    createdAt: '2026-12-07T09:00:00.000Z',
    updatedAt: '2026-12-07T09:00:00.000Z',
  },
  {
    id: 'ckb_ckb_sop_2025_0008',
    documentCode: 'CKB-SOP-2025-0008',
    title: 'Legacy Paper Intake Filing SOP (Retired)',
    documentType: 'Standard Operating Procedure',
    department: 'Clinic Administration',
    category: 'Documentation & Governance',
    tags: ['archived'],
    summary: 'Superseded paper binder SOP.',
    instructions: 'Archived.',
    branchId: 'all',
    visibilityScope: 'All Clinic Staff',
    status: 'Archived',
    versionNumber: 1,
    effectiveDate: '2025-01-01',
    reviewDueDate: '2026-01-01',
    ownerUid: 'user-admin',
    ownerName: 'Clinic Admin',
    ownerRole: 'Admin',
    referenceOnlyDisclaimer: true,
    noAiClinicalDecisionNotice: true,
    noAutoApplyToPatientNotice: true,
    attachments: [],
    versions: [],
    reviews: [],
    auditHistory: [],
    createdAt: '2025-01-01T09:00:00.000Z',
    updatedAt: '2026-01-01T09:00:00.000Z',
  },
];

const ADMIN_ACTOR: KnowledgeBaseActor = {
  uid: 'user-admin',
  name: 'Clinic Admin',
  role: 'Admin',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-north'],
};

const DOCTOR_MAIN_ACTOR: KnowledgeBaseActor = {
  uid: 'user-01',
  name: 'Dr. Rajesh Sharma',
  role: 'Doctor',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const PHARMACIST_MAIN_ACTOR: KnowledgeBaseActor = {
  uid: 'user-04',
  name: 'Priya Nair',
  role: 'Pharmacist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const RECEPTIONIST_MAIN_ACTOR: KnowledgeBaseActor = {
  uid: 'user-03',
  name: 'Anita Desk',
  role: 'Receptionist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const ACCOUNTANT_ACTOR: KnowledgeBaseActor = {
  uid: 'user-05',
  name: 'Neha Finance',
  role: 'Accountant',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-north'],
};

const PATIENT_ACTOR: KnowledgeBaseActor = {
  uid: 'patient-uid-1',
  name: 'Portal Patient',
  role: 'Receptionist',
  branchId: 'branch-main',
  isPatientSession: true,
};

const VALID_SHA256 = 'a'.repeat(64);

describe('Phase 77 — Clinical Knowledge Base, Medical Protocols & SOPs', () => {
  it('1. Creates and edits draft protocols while preserving non-autonomous clinical safety flags', () => {
    const draft = createKnowledgeDocumentDraft({
      actor: DOCTOR_MAIN_ACTOR,
      existingDocs: INITIAL_CLINICAL_KNOWLEDGE_DOCS,
      title: 'Acute Asthma Bronchodilator Nebulization Protocol',
      documentType: 'Clinical Protocol',
      department: 'General Internal Medicine',
      category: 'Acute & Chronic Care Reference',
      tags: ['asthma', 'nebulization', 'triage', 'asthma'],
      summary: 'Outpatient triage and clinician-supervised bronchodilator reference steps.',
      instructions:
        '1. Check baseline peak flow and SpO2 before physician evaluation.\n2. Administer nebulization strictly on signed physician order.',
      branchId: 'branch-main',
      visibilityScope: 'Clinical Staff Only',
      effectiveDate: '2026-12-15',
      reviewDueDate: '2027-12-15',
      assignedReviewer: { uid: ADMIN_ACTOR.uid, name: ADMIN_ACTOR.name, role: 'Admin' },
      relatedDocumentIds: ['ckb_ckb_pro_2026_0001'],
      nowIso: '2026-12-11T09:00:00.000Z',
    });

    expect(draft.status).toBe('Draft');
    expect(draft.versionNumber).toBe(1);
    expect(draft.documentCode).toMatch(/^CKB-PRO-2026-\d{4}$/);
    expect(draft.tags).toEqual(['asthma', 'nebulization', 'triage']);
    expect(draft.referenceOnlyDisclaimer).toBe(true);
    expect(draft.noAiClinicalDecisionNotice).toBe(true);
    expect(draft.noAutoApplyToPatientNotice).toBe(true);
    expect(CLINICAL_KB_SAFETY_DISCLAIMER.toLowerCase()).toContain('reference material only');

    const edited = editKnowledgeDocumentDraft({
      actor: DOCTOR_MAIN_ACTOR,
      doc: draft,
      title: 'Acute Bronchospasm & Asthma Outpatient Escalation Protocol',
      changeNote: 'Clarified peak flow triage documentation.',
      nowIso: '2026-12-11T09:30:00.000Z',
    });

    expect(edited.title).toBe('Acute Bronchospasm & Asthma Outpatient Escalation Protocol');
    expect(edited.versions[0].title).toBe(edited.title);
    expect(edited.auditHistory.map((a) => a.action)).toEqual(['Created', 'DraftUpdated']);
  });

  it('2. Executes submission, reviewer assignment, changes-requested, rejection, approval, publication, and archiving', () => {
    const draft = createKnowledgeDocumentDraft({
      actor: PHARMACIST_MAIN_ACTOR,
      existingDocs: [],
      title: 'Cytotoxic Drug Spill Containment SOP',
      documentType: 'Standard Operating Procedure',
      department: 'Pharmacy',
      category: 'Medication Safety & Dispensing',
      tags: ['spill', 'safety', 'pharmacy'],
      summary: 'Containment steps for accidental breakage of hazardous medicine vials.',
      instructions:
        '1. Isolate counter zone and wear double nitrile gloves and splash protection.\n2. Collect glass fragments with forceps into cytotoxic sharps bin.',
      branchId: 'branch-main',
      visibilityScope: 'Pharmacy & Admin',
      effectiveDate: '2026-12-15',
      reviewDueDate: '2027-12-15',
      nowIso: '2026-12-01T10:00:00.000Z',
    });

    // Reject assigning non-clinical/non-admin reviewer
    expect(() =>
      assignKnowledgeReviewer({
        actor: ADMIN_ACTOR,
        doc: draft,
        reviewer: { uid: RECEPTIONIST_MAIN_ACTOR.uid, name: RECEPTIONIST_MAIN_ACTOR.name, role: 'Receptionist' },
      })
    ).toThrow(/Doctor or Admin/i);

    const assigned = assignKnowledgeReviewer({
      actor: ADMIN_ACTOR,
      doc: draft,
      reviewer: { uid: DOCTOR_MAIN_ACTOR.uid, name: DOCTOR_MAIN_ACTOR.name, role: 'Doctor' },
    });
    expect(assigned.assignedReviewerUid).toBe(DOCTOR_MAIN_ACTOR.uid);

    const submitted = submitKnowledgeDocForReview({
      actor: PHARMACIST_MAIN_ACTOR,
      doc: assigned,
      submissionNote: 'Ready for physician safety review',
    });
    expect(submitted.status).toBe('Under Review');

    // Changes requested returns to Draft
    const returned = reviewKnowledgeDocument({
      actor: DOCTOR_MAIN_ACTOR,
      doc: submitted,
      decision: 'Changes Requested',
      comments: 'Add eye-wash station step immediately after splash exposure.',
    });
    expect(returned.status).toBe('Draft');

    // Re-submit & Reject
    const resubmitted = submitKnowledgeDocForReview({ actor: PHARMACIST_MAIN_ACTOR, doc: returned });
    const rejected = reviewKnowledgeDocument({
      actor: DOCTOR_MAIN_ACTOR,
      doc: resubmitted,
      decision: 'Rejected',
      comments: 'Superseded by infection control spill SOP.',
    });
    expect(rejected.status).toBe('Rejected');

    // Cannot publish unapproved/rejected document
    expect(() =>
      publishKnowledgeDocument({ actor: ADMIN_ACTOR, doc: rejected })
    ).toThrow(/Only verified and Approved/i);

    // Resubmit Rejected draft after revision, Approve, Publish, then Archive
    const corrected = editKnowledgeDocumentDraft({
      actor: PHARMACIST_MAIN_ACTOR,
      doc: rejected,
      instructions:
        '1. Evacuate immediate bench.\n2. Use dedicated pharmacy spill kit and wash eye/skin 15 minutes if exposed.\n3. Log incident.',
      changeNote: 'Added eye-wash and incident logging clarification.',
    });
    const finalSubmitted = submitKnowledgeDocForReview({ actor: PHARMACIST_MAIN_ACTOR, doc: corrected });
    const approved = reviewKnowledgeDocument({
      actor: DOCTOR_MAIN_ACTOR,
      doc: finalSubmitted,
      decision: 'Approved',
      comments: 'Meets pharmacy safety standard.',
    });
    expect(approved.status).toBe('Approved');
    expect(approved.approvedByUid).toBe(DOCTOR_MAIN_ACTOR.uid);

    const published = publishKnowledgeDocument({
      actor: ADMIN_ACTOR,
      doc: approved,
      effectiveDate: '2026-12-20',
      reviewDueDate: '2027-12-20',
      publishNote: 'Released to Main Branch Pharmacy.',
    });
    expect(published.status).toBe('Published');
    expect(published.publishedByUid).toBe(ADMIN_ACTOR.uid);

    const archived = archiveKnowledgeDocument({
      actor: ADMIN_ACTOR,
      doc: published,
      archiveReason: 'Replaced by 2027 clinic-wide hazardous handling SOP.',
    });
    expect(archived.status).toBe('Archived');
    expect(archived.archiveReason).toContain('2027');
  });

  it('3. Preserves previous versions immutably and blocks direct edits on Approved/Published content', () => {
    const publishedDoc = INITIAL_CLINICAL_KNOWLEDGE_DOCS[0]; // v2 Published

    // Direct in-place mutation of Published content is blocked
    expect(() =>
      editKnowledgeDocumentDraft({
        actor: DOCTOR_MAIN_ACTOR,
        doc: publishedDoc,
        title: 'Modified In-Place Title',
      })
    ).toThrow(/Immutable state/i);

    // Direct attachment to Published doc is blocked
    expect(() =>
      attachReferenceFileToKnowledgeDoc({
        actor: DOCTOR_MAIN_ACTOR,
        doc: publishedDoc,
        storageObjectKey: 'clinics/c1/knowledge-base/all/doc1/v2_guide.pdf',
        filename: 'guide.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2048,
        sha256Checksum: VALID_SHA256,
        storageModeUsed: 'demo_memory_only',
      })
    ).toThrow(/Create a new Draft revision/i);

    // Start v3 Draft without overwriting v1 or v2
    const v3Draft = startNewRevisionFromKnowledgeDoc({
      actor: DOCTOR_MAIN_ACTOR,
      doc: publishedDoc,
      changeNote: 'Annual 2027 lactate screening threshold reference update.',
    });
    expect(v3Draft.versionNumber).toBe(3);
    expect(v3Draft.status).toBe('Draft');
    expect(v3Draft.versions).toHaveLength(3);
    expect(v3Draft.versions[0].versionNumber).toBe(1);
    expect(v3Draft.versions[0].title).toBe('Outpatient Sepsis Screening Checklist (Initial)');
    expect(v3Draft.versions[1].versionNumber).toBe(2);
    expect(v3Draft.versions[1].status).toBe('Published');

    const v3Edited = editKnowledgeDocumentDraft({
      actor: DOCTOR_MAIN_ACTOR,
      doc: v3Draft,
      title: 'Outpatient Sepsis Early Recognition Protocol (2027 Revision)',
      changeNote: 'Updated sepsis triage wording.',
    });

    // v1 and v2 snapshots stay completely unaltered
    expect(v3Edited.versions[0].title).toBe('Outpatient Sepsis Screening Checklist (Initial)');
    expect(v3Edited.versions[1].title).toBe('Outpatient Sepsis Early Recognition & Triage Escalation Protocol');
    expect(v3Edited.versions[2].title).toBe('Outpatient Sepsis Early Recognition Protocol (2027 Revision)');
  });

  it('4. Blocks patients, Accountants, unauthorized reviewers/publishers, and cross-branch mutations', () => {
    // Patient sessions blocked at every gate
    expect(canActorAccessKnowledgeBase(PATIENT_ACTOR)).toBe(false);
    expect(filterKnowledgeDocsForActor(INITIAL_CLINICAL_KNOWLEDGE_DOCS, PATIENT_ACTOR)).toEqual([]);
    expect(getActivePublishedGuidance(INITIAL_CLINICAL_KNOWLEDGE_DOCS, PATIENT_ACTOR)).toEqual([]);

    // Accountant blocked completely
    expect(canActorAccessKnowledgeBase(ACCOUNTANT_ACTOR)).toBe(false);
    expect(filterKnowledgeDocsForActor(INITIAL_CLINICAL_KNOWLEDGE_DOCS, ACCOUNTANT_ACTOR)).toEqual([]);

    // Receptionist: read-only Published clinic-wide / front-desk docs only; cannot create, edit, approve, or publish
    expect(canActorCreateOrEditKnowledgeDraft(RECEPTIONIST_MAIN_ACTOR)).toBe(false);
    expect(canActorApproveOrRejectKnowledgeDoc(RECEPTIONIST_MAIN_ACTOR)).toBe(false);
    const receptionistDocs = filterKnowledgeDocsForActor(
      INITIAL_CLINICAL_KNOWLEDGE_DOCS,
      RECEPTIONIST_MAIN_ACTOR
    );
    expect(receptionistDocs.every((d) => d.status === 'Published')).toBe(true);
    expect(
      receptionistDocs.every(
        (d) => d.visibilityScope === 'All Clinic Staff' || d.visibilityScope === 'Front Desk & Admin'
      )
    ).toBe(true);
    expect(receptionistDocs.some((d) => d.documentCode === 'CKB-SOP-2026-0002')).toBe(false); // Pharmacy & Admin hidden

    // Pharmacist cannot approve, reject, publish, archive, or create all-branch docs
    expect(canActorApproveOrRejectKnowledgeDoc(PHARMACIST_MAIN_ACTOR)).toBe(false);
    expect(() =>
      createKnowledgeDocumentDraft({
        actor: PHARMACIST_MAIN_ACTOR,
        existingDocs: [],
        title: 'Clinic-wide Protocol Attempt',
        documentType: 'Clinical Protocol',
        department: 'Pharmacy',
        category: 'Medication Safety & Dispensing',
        tags: ['test'],
        summary: 'Summary test content.',
        instructions: '1. Detailed step-by-step SOP text.',
        branchId: 'all',
        visibilityScope: 'All Clinic Staff',
        effectiveDate: '2026-12-15',
        reviewDueDate: '2027-12-15',
      })
    ).toThrow(/Branch restriction/i);

    const underReviewDoc = INITIAL_CLINICAL_KNOWLEDGE_DOCS.find((d) => d.status === 'Under Review')!;
    expect(() =>
      reviewKnowledgeDocument({
        actor: PHARMACIST_MAIN_ACTOR,
        doc: underReviewDoc,
        decision: 'Approved',
        comments: 'Self-approve attempt',
      })
    ).toThrow(/Unauthorized/i);

    // Branch isolation: North Branch draft is hidden from Main-only Doctor and cannot be modified by Main Doctor
    const northDraft = INITIAL_CLINICAL_KNOWLEDGE_DOCS.find((d) => d.branchId === 'branch-north')!;
    expect(canStaffViewKnowledgeDoc(DOCTOR_MAIN_ACTOR, northDraft)).toBe(false);
    expect(canStaffViewKnowledgeDoc(ADMIN_ACTOR, northDraft)).toBe(true);
    expect(() =>
      editKnowledgeDocumentDraft({
        actor: DOCTOR_MAIN_ACTOR,
        doc: northDraft,
        title: 'Cross-Branch Tamper',
      })
    ).toThrow(/Unauthorized/i);
  });

  it('5. Supports search, multi-filter directory, active-only guidance, and excludes Archived/Rejected from related links', () => {
    const sepsisSearch = searchAndFilterKnowledgeDocs({
      docs: INITIAL_CLINICAL_KNOWLEDGE_DOCS,
      actor: DOCTOR_MAIN_ACTOR,
      query: 'sepsis',
    });
    expect(sepsisSearch.map((d) => d.documentCode)).toEqual(['CKB-PRO-2026-0001']);

    const sopActiveOnly = searchAndFilterKnowledgeDocs({
      docs: INITIAL_CLINICAL_KNOWLEDGE_DOCS,
      actor: ADMIN_ACTOR,
      documentType: 'Standard Operating Procedure',
      activeGuidanceOnly: true,
    });
    expect(sopActiveOnly.every((d) => d.status === 'Published')).toBe(true);
    expect(sopActiveOnly.some((d) => d.status === 'Archived')).toBe(false);

    const overdueOnly = searchAndFilterKnowledgeDocs({
      docs: INITIAL_CLINICAL_KNOWLEDGE_DOCS,
      actor: ADMIN_ACTOR,
      status: 'OVERDUE',
      referenceDateYmd: '2026-12-11',
    });
    expect(overdueOnly.map((d) => d.documentCode)).toEqual(['CKB-PRO-2026-0003']);

    // Related docs exclude Archived docs automatically
    const related = resolveRelatedKnowledgeDocuments(
      {
        ...INITIAL_CLINICAL_KNOWLEDGE_DOCS[0],
        relatedDocumentIds: ['ckb_ckb_pro_2026_0003', 'ckb_ckb_sop_2025_0008'],
      },
      INITIAL_CLINICAL_KNOWLEDGE_DOCS,
      ADMIN_ACTOR
    );
    expect(related.map((r) => r.documentCode)).toEqual(['CKB-PRO-2026-0003']);
  });

  it('6. Computes review-due, overdue alerts, and dashboard summary accurately', () => {
    const overdueState = getKnowledgeReviewDueState(
      { status: 'Published', reviewDueDate: '2026-10-01' },
      '2026-12-11'
    );
    expect(overdueState.state).toBe('Overdue');
    expect(overdueState.isOverdue).toBe(true);
    expect(overdueState.daysUntilDue).toBe(-71);

    const dueSoonState = getKnowledgeReviewDueState(
      { status: 'Published', reviewDueDate: '2026-12-25' },
      '2026-12-11'
    );
    expect(dueSoonState.state).toBe('Due Soon');
    expect(dueSoonState.isDueSoon).toBe(true);

    const archivedIgnored = getKnowledgeReviewDueState(
      { status: 'Archived', reviewDueDate: '2025-01-01' },
      '2026-12-11'
    );
    expect(archivedIgnored.isOverdue).toBe(false);

    const summary = buildKnowledgeBaseDashboardSummary({
      docs: INITIAL_CLINICAL_KNOWLEDGE_DOCS,
      actor: ADMIN_ACTOR,
      referenceDateYmd: '2026-12-11',
    });
    expect(summary.publishedCount).toBe(4);
    expect(summary.underReviewCount).toBe(1);
    expect(summary.approvedPendingPublishCount).toBe(1);
    expect(summary.draftCount).toBe(1);
    expect(summary.archivedCount).toBe(1);
    expect(summary.overdueReviewCount).toBe(1);
  });

  it('7. Enforces private storage key hygiene, MIME/extension checks, authorized downloads, and honest R2 status', () => {
    expect(isPrivateKnowledgeStorageKeyValid('clinics/c1/knowledge-base/all/doc1/v1_chart.pdf')).toBe(true);
    expect(isPrivateKnowledgeStorageKeyValid('https://cdn.example.com/public.pdf')).toBe(false);
    expect(isPrivateKnowledgeStorageKeyValid('data:application/pdf;base64,AAAA')).toBe(false);
    expect(isPrivateKnowledgeStorageKeyValid('clinics/c1/knowledge-base/../secret.pdf')).toBe(false);

    const badExt = validateKnowledgeAttachmentFile({
      filename: 'payload.exe',
      mimeType: 'application/octet-stream',
      sizeBytes: 1024,
    });
    expect(badExt.ok).toBe(false);

    const mismatchMime = validateKnowledgeAttachmentFile({
      filename: 'chart.pdf',
      mimeType: 'image/png',
      sizeBytes: 1024,
    });
    expect(mismatchMime.ok).toBe(false);

    const validKey = buildSafeKnowledgeAttachmentKey({
      clinicId: 'smartcare-clinic',
      branchId: 'branch-main',
      documentId: 'ckb_test_001',
      versionNumber: 1,
      filename: 'Triage Protocol Chart (v1).pdf',
    });
    expect(validKey).toMatch(/^clinics\/smartcare-clinic\/knowledge-base\/branch-main\/ckb_test_001\/v1_/);

    const draft = createKnowledgeDocumentDraft({
      actor: DOCTOR_MAIN_ACTOR,
      existingDocs: [],
      title: 'Diagnostic Imaging Contrast Safety Checklist',
      documentType: 'Clinical Protocol',
      department: 'Radiology',
      category: 'Specimen & Diagnostic Handling',
      tags: ['radiology', 'contrast'],
      summary: 'Pre-contrast renal function and allergy screening reminder.',
      instructions: '1. Confirm serum creatinine within clinic screening window before scheduling contrast CT.',
      branchId: 'branch-main',
      visibilityScope: 'Clinical Staff Only',
      effectiveDate: '2026-12-15',
      reviewDueDate: '2027-12-15',
    });

    const withAttachment = attachReferenceFileToKnowledgeDoc({
      actor: DOCTOR_MAIN_ACTOR,
      doc: draft,
      storageObjectKey: validKey,
      filename: 'Contrast Screening Flowchart.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 42000,
      sha256Checksum: VALID_SHA256,
      storageModeUsed: 'demo_memory_only',
      notes: 'Departmental wall-poster PDF',
    });
    expect(withAttachment.attachments).toHaveLength(1);
    expect(withAttachment.auditHistory.some((a) => a.action === 'AttachmentAdded')).toBe(true);

    // Patient & Receptionist denied download on Clinical Staff Only doc
    expect(() =>
      assertActorCanDownloadKnowledgeAttachment(PATIENT_ACTOR, withAttachment, withAttachment.attachments[0].id)
    ).toThrow(/Access denied/i);
    expect(() =>
      assertActorCanDownloadKnowledgeAttachment(RECEPTIONIST_MAIN_ACTOR, withAttachment, withAttachment.attachments[0].id)
    ).toThrow(/Access denied/i);

    const authorizedDownload = assertActorCanDownloadKnowledgeAttachment(
      DOCTOR_MAIN_ACTOR,
      withAttachment,
      withAttachment.attachments[0].id
    );
    expect(authorizedDownload.sanitizedFilename).toContain('.pdf');

    // Honest R2 unconfigured notice in live mode
    const liveUnconfigured = getKnowledgeStorageRuntimeStatement(false, '');
    expect(liveUnconfigured.mode).toBe('live_unconfigured');
    expect(liveUnconfigured.publicUrlsAllowed).toBe(false);
    expect(liveUnconfigured.honestLimitationNotice).toContain('VITE_R2_PRESIGN_ENDPOINT');
  });
});
