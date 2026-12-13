# SMARTCARE CLINIC — PRIVATE DOCUMENT STORAGE CONFIGURATION GUIDE

**Module**: Medical & Insurance Document Attachments (Cloudflare R2 + Firebase Auth)  
**Security Standard**: Zero public URLs, fail-closed boundaries, role + branch isolation, SHA-256 integrity verification.

---

## 1. Architecture Overview
SmartCare Clinic stores confidential medical documents, certificates, and insurance files in private object storage using Cloudflare R2 via an authenticated presigning Worker proxy, falling back to secure in-memory storage during offline demo sessions.

---

## 2. Environment Configuration
To enable live Cloudflare R2 storage in pilot or production:
1. Configure your Cloudflare Worker presign endpoint in `.env.local`:
   ```env
   VITE_R2_PRESIGN_ENDPOINT=https://secure-r2-signer.your-domain.workers.dev
   ```
2. **CRITICAL SECURITY RULE**: Never place R2 Access Keys (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) in client `VITE_*` environment variables. All signing operations must occur server-side inside the Cloudflare Worker using verified Firebase ID tokens (`Authorization: Bearer <token>`).

---

## 3. Security Boundary & Fail-Closed Behavior
- **URL Validation**: `assertSafePrivateSignedUrl` rejects any URL that is public (`*.r2.dev`), missing HTTPS, containing query fragments, or embedding credentials.
- **Branch Isolation**: `canStaffAccessPatientDocument` verifies that clinic staff belong to the same branch (`branchId`) as the document record, or hold `Admin` privileges.
- **Fail-Closed Mode**: If `VITE_R2_PRESIGN_ENDPOINT` is unconfigured (`""`), file uploads and downloads operate in metadata-only fail-closed mode or use secure memory adapters for demo sandboxes.
