import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BRANCH_SCOPED_COLLECTION_FIELD_MAP,
  FIRESTORE_BRANCH_IN_QUERY_LIMIT,
  getBranchFieldForCollection,
  isBranchScopedCollection,
  isValidFirestoreBranchId,
  planBranchScopedFirestoreBatches,
  resolveStaffAuthorizedBranchIds,
} from '../../src/lib/branchIsolation';

const ROOT = process.cwd();

function extractRulesBranchScopedCollections(): Set<string> {
  const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  const lines = rules.split(/\r?\n/);
  const result = new Set<string>();

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^\s*match\s+\/([a-zA-Z0-9_]+)\/\{[^}]+\}\s*\{/);
    if (!match) continue;
    let braces = 1;
    let j = i + 1;
    while (j < lines.length && braces > 0) {
      const line = lines[j];
      if (/^\s*allow\s+(read|list)\b/.test(line)) {
        let buf = line.trim();
        let k = j;
        while (!buf.includes(';') && k + 1 < lines.length) {
          k++;
          buf += ' ' + lines[k].trim();
        }
        if (buf.includes('canStaffAccessBranch')) {
          result.add(match[1]);
        }
      }
      braces += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
      j++;
    }
  }
  return result;
}

describe('Round 2 Remediation: Multi-Branch Firestore Query Scoping & Named Database Contracts', () => {
  it('keeps BRANCH_SCOPED_COLLECTION_FIELD_MAP in exact 1:1 parity with firestore.rules', () => {
    const rulesCollections = extractRulesBranchScopedCollections();
    const mappedCollections = new Set(Object.keys(BRANCH_SCOPED_COLLECTION_FIELD_MAP));

    expect(rulesCollections.size).toBe(61);
    expect([...rulesCollections].filter((c) => !mappedCollections.has(c))).toEqual([]);
    expect([...mappedCollections].filter((c) => !rulesCollections.has(c))).toEqual([]);

    expect(getBranchFieldForCollection('diagnosticOrders')).toBe('orderingBranchId');
    expect(getBranchFieldForCollection('clinicalReferrals')).toBe('referringBranchId');
    expect(getBranchFieldForCollection('patients')).toBe('branchId');
    expect(isBranchScopedCollection('clinicSettings')).toBe(false);
    expect(isBranchScopedCollection('rolePermissions')).toBe(false);
  });

  it('eliminates all direct unscoped collection(db, ...) reads on branch-scoped collections in DataContext.tsx', () => {
    const rulesCollections = extractRulesBranchScopedCollections();
    const dcLines = fs.readFileSync(path.join(ROOT, 'src/context/DataContext.tsx'), 'utf8').split(/\r?\n/);
    const violations: string[] = [];

    for (let i = 0; i < dcLines.length; i++) {
      const m = dcLines[i].match(/collection\(db,\s*['"]([a-zA-Z0-9_]+)['"]/);
      if (m && rulesCollections.has(m[1])) {
        violations.push(`DataContext.tsx:${i + 1} (${m[1]})`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('resolves Admin global, single-branch, multi-branch, and fail-closed scopes accurately', () => {
    expect(resolveStaffAuthorizedBranchIds({ role: 'Admin', branchId: 'branch-main' })).toEqual({
      mode: 'all',
      branchIds: [],
    });

    expect(resolveStaffAuthorizedBranchIds({ role: 'Doctor', branchId: 'branch-main' })).toEqual({
      mode: 'scoped',
      branchIds: ['branch-main'],
    });

    expect(
      resolveStaffAuthorizedBranchIds({
        role: 'Doctor',
        branchId: 'branch-main',
        branchIds: ['branch-main', 'branch-east', 'all', 'ALL', '   ', 'branch-south'],
      })
    ).toEqual({
      mode: 'scoped',
      branchIds: ['branch-main', 'branch-east', 'branch-south'],
    });

    expect(resolveStaffAuthorizedBranchIds({ role: 'Doctor', branchId: '', branchIds: [] })).toEqual({
      mode: 'none',
      branchIds: [],
    });
    expect(resolveStaffAuthorizedBranchIds({ role: 'Receptionist', branchId: 'all' })).toEqual({
      mode: 'none',
      branchIds: [],
    });
    expect(resolveStaffAuthorizedBranchIds(null)).toEqual({ mode: 'none', branchIds: [] });
    expect(isValidFirestoreBranchId('all')).toBe(false);
    expect(isValidFirestoreBranchId('ALL')).toBe(false);
    expect(isValidFirestoreBranchId('')).toBe(false);
    expect(isValidFirestoreBranchId('branch-main')).toBe(true);
  });

  it('plans eq, multi-branch in (chunked at 30), cross-branch denial, and fail-closed queries', () => {
    // Non-admin with no branch -> fail closed (null)
    expect(planBranchScopedFirestoreBatches('patients', { mode: 'none', branchIds: [] })).toBeNull();
    expect(planBranchScopedFirestoreBatches('patients', null)).toBeNull();

    // Single branch -> eq
    expect(
      planBranchScopedFirestoreBatches('patients', { mode: 'scoped', branchIds: ['branch-main'] })
    ).toEqual([{ kind: 'eq', field: 'branchId', value: 'branch-main' }]);

    // Multi-branch -> in on exact field per collection
    expect(
      planBranchScopedFirestoreBatches('patients', {
        mode: 'scoped',
        branchIds: ['branch-main', 'branch-east'],
      })
    ).toEqual([{ kind: 'in', field: 'branchId', values: ['branch-main', 'branch-east'] }]);

    expect(
      planBranchScopedFirestoreBatches('diagnosticOrders', {
        mode: 'scoped',
        branchIds: ['branch-main', 'branch-east'],
      })
    ).toEqual([{ kind: 'in', field: 'orderingBranchId', values: ['branch-main', 'branch-east'] }]);

    expect(
      planBranchScopedFirestoreBatches('clinicalReferrals', {
        mode: 'scoped',
        branchIds: ['branch-main', 'branch-east'],
      })
    ).toEqual([{ kind: 'in', field: 'referringBranchId', values: ['branch-main', 'branch-east'] }]);

    // Cross-branch requestedBranchId denied for non-admin
    expect(
      planBranchScopedFirestoreBatches(
        'patients',
        { mode: 'scoped', branchIds: ['branch-main', 'branch-east'] },
        'branch-west'
      )
    ).toBeNull();

    // Authorized narrowing succeeds
    expect(
      planBranchScopedFirestoreBatches(
        'patients',
        { mode: 'scoped', branchIds: ['branch-main', 'branch-east'] },
        'branch-east'
      )
    ).toEqual([{ kind: 'eq', field: 'branchId', value: 'branch-east' }]);

    // Admin global access and optional branch narrowing
    expect(planBranchScopedFirestoreBatches('patients', { mode: 'all', branchIds: [] })).toEqual([
      { kind: 'unrestricted' },
    ]);
    expect(
      planBranchScopedFirestoreBatches('patients', { mode: 'all', branchIds: [] }, 'branch-west')
    ).toEqual([{ kind: 'eq', field: 'branchId', value: 'branch-west' }]);

    // Chunking when > 30 branches assigned
    const manyBranches = Array.from({ length: FIRESTORE_BRANCH_IN_QUERY_LIMIT + 2 }, (_, i) => `b-${i}`);
    const batches = planBranchScopedFirestoreBatches('patients', {
      mode: 'scoped',
      branchIds: manyBranches,
    });
    expect(batches).toHaveLength(2);
    expect(batches?.[0]).toEqual({
      kind: 'in',
      field: 'branchId',
      values: manyBranches.slice(0, FIRESTORE_BRANCH_IN_QUERY_LIMIT),
    });
    expect(batches?.[1]).toEqual({
      kind: 'in',
      field: 'branchId',
      values: manyBranches.slice(FIRESTORE_BRANCH_IN_QUERY_LIMIT),
    });

    // Global config collections stay unrestricted even when branch scope is absent
    expect(planBranchScopedFirestoreBatches('clinicSettings', { mode: 'none', branchIds: [] })).toEqual([
      { kind: 'unrestricted' },
    ]);
  });

  it('enforces named Firestore database targeting and strict rules install checks in emulator helpers', () => {
    const firebaseJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8'));
    const appletConfig = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'firebase-applet-config.json'), 'utf8')
    );
    const helpers = fs.readFileSync(path.join(ROOT, 'tests/firestore/emulatorHelpers.ts'), 'utf8');

    expect(firebaseJson.firestore.database).toBe(appletConfig.firestoreDatabaseId);
    expect(helpers).toContain('getFirestore(app, params.databaseId)');
    expect(helpers).toContain('assertDatabaseTargetsNamedId');
    expect(helpers).toContain('/databases/${encodeURIComponent(databaseId)}:securityRules');
    expect(helpers).toContain('/databases/${encodeURIComponent(databaseId)}/documents');
    expect(helpers).toContain('if (!resp.ok)');
    expect(helpers).not.toContain('Best-effort named database rules sync');
    expect(helpers).not.toContain('ctx.firestore() as unknown as Firestore');
  });
});
