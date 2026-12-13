import { describe, it, expect, vi } from 'vitest';
import {
  validateFirebaseAppletConfig,
  validateR2PresignEndpointUrl,
  assertNoServerSecretsInClientEnv,
  resolveSmartCareEnvironment,
  validateClientEnvironmentConfig,
} from '../../src/lib/envConfig';
import {
  assertSafePrivateSignedUrl,
  filterDocumentsForStaffRole,
  canStaffAccessPatientDocument,
  CloudflareR2DocumentStorageAdapter,
  DemoMemoryDocumentStorageAdapter,
} from '../../src/lib/patientDocuments';

describe('Phase C Infrastructure & Security Verification', () => {
  describe('Environment Configuration Validation (envConfig.ts)', () => {
    it('rejects placeholder or incomplete Firebase client configs', () => {
      const res = validateFirebaseAppletConfig({
        projectId: 'remixed-project-id',
        apiKey: '',
        appId: '',
        authDomain: '',
        firestoreDatabaseId: '',
      });
      expect(res.valid).toBe(false);
      expect(res.errors.length).toBeGreaterThan(0);
    });

    it('accepts valid production Firebase client configuration', () => {
      const res = validateFirebaseAppletConfig({
        projectId: 'smartcare-clinic-eabc0',
        apiKey: 'AIzaSyTestApiKey123456789',
        appId: '1:123456:web:abc123xyz',
        authDomain: 'smartcare-clinic-eabc0.firebaseapp.com',
        firestoreDatabaseId: 'ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f',
      });
      expect(res.valid).toBe(true);
      expect(res.errors).toHaveLength(0);
    });

    it('validates and normalizes R2 presigned endpoint URLs', () => {
      expect(validateR2PresignEndpointUrl('').valid).toBe(true);
      expect(validateR2PresignEndpointUrl('https://signer.example.com/presign/').normalizedUrl).toBe(
        'https://signer.example.com/presign'
      );
      expect(validateR2PresignEndpointUrl('http://localhost:8787/presign').valid).toBe(true);
      expect(validateR2PresignEndpointUrl('http://insecure.example.com').valid).toBe(false);
      expect(validateR2PresignEndpointUrl('https://my-bucket.r2.dev/upload').valid).toBe(false);
      expect(validateR2PresignEndpointUrl('https://signer.example.com/path?token=123').valid).toBe(false);
    });

    it('detects forbidden secret variables prefixed with VITE_', () => {
      const violations = assertNoServerSecretsInClientEnv({
        VITE_APP_ENV: 'pilot',
        VITE_CLOUDFLARE_API_TOKEN: 'secret_token_123',
        VITE_STRIPE_SECRET: 'sk_live_abc',
      });
      expect(violations.length).toBe(2);
    });

    it('enforces pilot/production sandbox security rules', () => {
      const result = validateClientEnvironmentConfig(
        {
          VITE_APP_ENV: 'pilot',
          VITE_DISABLE_DEMO_SANDBOX: 'false',
        },
        {
          projectId: 'smartcare-clinic-eabc0',
          apiKey: 'key',
          appId: 'app',
          authDomain: 'domain',
          firestoreDatabaseId: 'db',
        }
      );
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes('VITE_DISABLE_DEMO_SANDBOX'))).toBe(true);
    });
  });

  describe('Private R2 Storage & Branch Security', () => {
    it('rejects public URLs or embedded credentials in private signed URLs', () => {
      expect(() => assertSafePrivateSignedUrl('https://public.example.com/file.pdf', true, 'download')).toThrow(
        /invalid or non-private/i
      );
      expect(() => assertSafePrivateSignedUrl('https://user:pass@signer.example.com/file.pdf', false, 'download')).toThrow(
        /must not embed credentials/i
      );
      expect(() => assertSafePrivateSignedUrl('https://bucket.r2.dev/file.pdf', false, 'download')).toThrow(
        /non-private public/i
      );
      expect(() => assertSafePrivateSignedUrl('http://insecure.com/file.pdf', false, 'download')).toThrow(
        /HTTPS is required/i
      );
      expect(
        assertSafePrivateSignedUrl('https://signer.example.com/secure/file.pdf', false, 'download')
      ).toBe('https://signer.example.com/secure/file.pdf');
    });

    it('enforces branch isolation for staff document filtering', () => {
      const docs: any[] = [
        { id: 'd1', branchId: 'branch-north', status: 'Active', category: 'Lab Report', accessClassification: 'Clinical Staff Only', uploadedAt: '2026-12-13T01:00:00.000Z' },
        { id: 'd2', branchId: 'branch-south', status: 'Active', category: 'Prescription Scan', accessClassification: 'Clinical Staff Only', uploadedAt: '2026-12-13T02:00:00.000Z' },
        { id: 'd3', branchId: undefined, status: 'Active', category: 'General Intake', accessClassification: 'Clinical Staff Only', uploadedAt: '2026-12-13T03:00:00.000Z' },
      ];

      const northNurse = { role: 'Nurse' as const, branchId: 'branch-north' };
      const filtered = filterDocumentsForStaffRole(docs, 'Nurse', northNurse);

      expect(filtered.some((d) => d.id === 'd1')).toBe(true);
      expect(filtered.some((d) => d.id === 'd3')).toBe(true);
      expect(filtered.some((d) => d.id === 'd2')).toBe(false);
    });

    it('DemoMemoryDocumentStorageAdapter supports upload, download, and deleteObject', async () => {
      const adapter = new DemoMemoryDocumentStorageAdapter();
      const bytes = new Uint8Array([1, 2, 3, 4, 5]);
      await adapter.uploadObject({
        storageObjectKey: 'clinics/test/patients/p1/doc.pdf',
        bytes,
        mimeType: 'application/pdf',
        sha256Checksum: 'abc',
        patientId: 'p1',
        documentId: 'doc1',
      });
      const downloaded = await adapter.downloadObject({
        storageObjectKey: 'clinics/test/patients/p1/doc.pdf',
        patientId: 'p1',
        documentId: 'doc1',
      });
      expect(downloaded.byteLength).toBe(5);

      await adapter.deleteObject({
        storageObjectKey: 'clinics/test/patients/p1/doc.pdf',
        patientId: 'p1',
        documentId: 'doc1',
      });
      await expect(
        adapter.downloadObject({
          storageObjectKey: 'clinics/test/patients/p1/doc.pdf',
          patientId: 'p1',
          documentId: 'doc1',
        })
      ).rejects.toThrow();
    });

    it('CloudflareR2DocumentStorageAdapter fails closed when unconfigured', async () => {
      const adapter = new CloudflareR2DocumentStorageAdapter({
        endpointUrl: '',
        getBearerToken: async () => 'token',
      });
      await expect(adapter.uploadObject({
        storageObjectKey: 'key',
        bytes: new Uint8Array(1),
        mimeType: 'application/pdf',
        sha256Checksum: 'abc',
        patientId: 'p1',
        documentId: 'd1',
      })).rejects.toThrow(/not configured/i);
    });
  });
});
