# PHASE 30 — DOCUMENT MANAGEMENT, MEDICAL ATTACHMENTS & SECURE FILE ACCESS

**Status Summary**: Domain, UI, Firestore rules/blueprint, and unit test implementation **COMPLETED & VERIFIED** (`compile_applet`: **PASS**, `lint_applet` (`tsc --noEmit`): **PASS**, `npm run test:unit`: **PASS** — 85/85 tests across 11 files). Live Cloudflare R2 presigned upload/download and Firestore Emulator test execution remain **NOT EXECUTED** in this container environment due to unconfigured `VITE_R2_PRESIGN_ENDPOINT` worker infrastructure and absence of a local `java` runtime (`Error: Could not spawn java -version`).

---

## 1. Storage Architecture Inspection Findings
- **Existing Deployment**: Firebase Spark free-tier React + Vite SPA (`smartcare-clinic-eabc0`, Firestore DB `ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f`). No Firebase Storage bucket or Cloudflare R2 worker endpoint was present in repository files or environment variables prior to Phase 30.
- **No Binary Content in Firestore**: `PatientDocumentRecord` stores strictly metadata (`storageObjectKey`, `sha256Checksum`, `mimeType`, `fileSizeBytes`, lifecycle/approval attributes). Binary file buffers and base64 payloads are never written to Firestore documents.
- **Configured Storage Adapters (`src/lib/patientDocuments.ts`)**:
  - `CloudflareR2DocumentStorageAdapter` (`providerId: 'cloudflare_r2_presigned'`): Used outside Demo Mode; requires `VITE_R2_PRESIGN_ENDPOINT` + Firebase ID Bearer token, rejects non-HTTPS endpoints (except localhost loopback), rejects any presign response flagged `public: true`, and uploads binary objects before Firestore metadata creation. When `VITE_R2_PRESIGN_ENDPOINT` is empty, `getDocumentStorageRuntimeStatus(false)` returns `{ mode: 'live_unconfigured', configured: false }` and uploads fail closed cleanly without fabricating URLs.
  - `DemoMemoryDocumentStorageAdapter` (`providerId: 'demo_memory_only'`): Session-only in-memory store for Demo Mode and deterministic automated tests, seeded cleanly in `DataContext.tsx` with `DEMO_SEED_DOCUMENT_LABELS`.

## 2. File Validation, Security Hardening & Integrity Verification
- Implemented in `validateDocumentUploadCandidate`, `sanitizeDocumentFilename`, `buildSafeStorageObjectKey`, `computeBinarySha256Hex`, `verifyDownloadedBytesIntegrity`, and `findDuplicatePatientDocument` (`src/lib/patientDocuments.ts`):
  - **Allowed Formats**: `.pdf` (`application/pdf`), `.png` (`image/png`), `.jpg`/`.jpeg` (`image/jpeg`), `.webp` (`image/webp`), size `> 0` and `<= 10 MB` (`10,485,760` bytes).
  - **Executable & Double-Extension Defense**: Blocks all active/script/executable extensions (`.exe`, `.bat`, `.cmd`, `.sh`, `.js`, `.mjs`, `.php`, `.html`, `.svg`, `.msi`, etc.) across **every extension segment**, rejecting spoofed double extensions like `lab_report.exe.pdf`, MIME-to-extension mismatches, 0-byte uploads, path traversal (`..`), and archived patient uploads.
  - **SHA-256 Integrity vs. Encryption Distinction**: Uses browser/Node `crypto.subtle.digest('SHA-256', ...)` for binary checksum calculation at upload time and post-download tampering detection (`verifyDownloadedBytesIntegrity`). **Client-side AES binary encryption is not implemented or claimed**; encryption at rest relies on HTTPS TLS transport + private Cloudflare R2 bucket server-side encryption once the worker signer endpoint is deployed.
  - **Duplicate & Atomicity Guarantees**: `DataContext.uploadPatientDocument` executes binary `storageAdapter.uploadObject(...)` **before** `createPatientDocumentWithAuditInFirestore` (`runTransaction`). If object storage fails, zero Firestore metadata is written and a `upload_failed` event is logged. Duplicate active `(patientId, category, sha256Checksum)` pairs and `idempotencyKey` retries are prevented atomically.

## 3. Document Lifecycle, Audit Trail & Role-Based Access Matrix
- Implemented across `src/lib/patientDocuments.ts`, `src/lib/firestore.ts`, `src/context/DataContext.tsx`, and `firestore.rules` (Section 19: `/patientDocuments/{docId}`, `/patientDocumentEvents/{eventId}`):
  - **Doctor**: Upload all clinical document categories, view/download `Active` and `Archived` records, exclusively toggle Patient Portal visibility (`canRoleApproveDocumentForPatient`), archive/restore documents, inspect document audit events.
  - **Receptionist**: Strictly scoped to `Active` documents with `accessClassification === 'Reception Administrative'` and categories in `['Consent Form', 'Referral Document', 'Previous Prescription', 'Other Authorized Clinical Document']`. Denied laboratory/diagnostic/medical-history records, archived records, Patient Portal approval, and audit log listing.
  - **Admin**: Governance oversight (`Active`, `Archived`, and read-only `Deleted` metadata visibility), upload internal/administrative documents, archive/restore, mandatory-reason soft-delete (`status: 'Deleted'`, `deletionReason.length >= 5`, irreversible in Firestore Rules), audit log inspection. Explicitly prevented from forging Doctor `patientApproved = true` portal visibility.
  - **Pharmacist & Accountant**: Strictly denied access to patient documents and document audit events both in UI/helpers and Firestore Rules.
  - **Patient Portal**: Views **only** own documents matching `status === 'Active' && patientApproved === true && accessClassification === 'Patient Portal Approved'`. Archiving (`status: 'Archived'`) automatically sets `patientApproved: false` and revokes portal access; restoring from archive keeps `patientApproved: false` until a Doctor explicitly re-approves.

## 4. UI Surfaces Added / Updated
- `src/components/patients/PatientDocumentsPanel.tsx` — Reusable, role-scoped clinical document manager (runtime storage status banner, pre-validated upload form, search/category/status filters, detail inspection drawer, SHA-256 verified Blob download, Doctor portal-release toggle, archive/restore/soft-delete prompts, and audit event log).
- `src/components/patients/PatientProfileModal.tsx` — Added `"Clinical Overview & Visits"` vs `"Medical Documents & Attachments"` tabs inside patient profiles.
- `src/pages/PatientsPage.tsx` — Added top-level `"Medical Documents"` tab accessible to Doctor, Admin, and Receptionist (and completely hidden from Pharmacist/Accountant).
- `src/pages/ConsultationsPage.tsx` — Added collapsible `"Clinical Attachments & Patient Documents"` section scoped to the active consultation patient and `consultationId`.
- `src/components/patientPortal/PatientPortalShell.tsx` — Added `"Documents"` tab to Patient Portal navigation showing Doctor-approved active patient documents with `"Verify Checksum & Download"` integrity verification and `URL.revokeObjectURL` cleanup.

## 5. Schema, Rules & Seed Files Updated
- `src/types/clinic.ts` — Added `DocumentCategory`, `DocumentAccessClassification`, `DocumentRecordStatus`, `DocumentStorageProvider`, `PatientDocumentRecord`, `DocumentAuditAction`, `PatientDocumentAuditEvent`, `DocumentStorageRuntimeStatus`, and `'documents'` portal tab.
- `src/data/mockData.ts` — Seeded 4 realistic clinical demo documents (`doc-demo-1` .. `doc-demo-4`) with exact Node-computed SHA-256 hashes matching `buildDemoSamplePdfBytes` plus seeded `INITIAL_PATIENT_DOCUMENT_EVENTS`.
- `src/lib/firestore.ts` — Added `listPatientDocumentsForStaffFromFirestore`, `createPatientDocumentWithAuditInFirestore`, `updatePatientDocumentWithAuditInFirestore`, `appendDocumentAuditEventInFirestore`, `listDocumentAuditEventsForStaffFromFirestore`, and extended `loadPatientScopedWorkspaceFromFirestore`.
- `firestore.rules` — Added `isValidPatientDocument`, `isValidPatientDocumentEvent`, and Section 19 strict RBAC & immutability rules.
- `firebase-blueprint.json` — Registered `PatientDocumentRecord` and `PatientDocumentAuditEvent` schemas and collections.

## 6. Verification Results

| Check / Suite | Command / Method | Outcome | Notes |
| :--- | :--- | :--- | :--- |
| Production Bundle Build | `compile_applet` (`vite build`) | **PASS** | Clean production build, zero errors |
| TypeScript Typecheck | `lint_applet` (`tsc --noEmit`) | **PASS** | Zero TypeScript errors across all modified files |
| Unit Test Suite | `npm run test:unit` | **PASS** | **11 test files, 85/85 tests passed** (`tests/unit/patientDocuments.test.ts`: **13/13 passed**) |
| Firestore Rules Emulator | `which java; npm run test:emulator` | **NOT EXECUTED** | `tests/firestore/securityRules.test.ts` extended with Section G (`Phase 30: Patient Documents & Audit Events`), but local container lacks `java` runtime (`Error: Could not spawn java -version`) |
| Live Cloudflare R2 Worker | Runtime upload/download against `VITE_R2_PRESIGN_ENDPOINT` | **NOT EXECUTED** | Fail-closed `CloudflareR2DocumentStorageAdapter` unit-tested with mocked signer responses; no live R2 worker URL provisioned on Spark tier |
