import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const readFile = (rel: string): string =>
  fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

function extractMatchBlock(rules: string, matchHeader: string): string {
  const start = rules.indexOf(matchHeader);
  expect(start, `Missing rule block: ${matchHeader}`).toBeGreaterThan(-1);
  const lineEnd = rules.indexOf('\n', start);
  const openBrace = rules.lastIndexOf('{', lineEnd === -1 ? rules.length : lineEnd);
  expect(openBrace, `Missing opening brace for rule block: ${matchHeader}`).toBeGreaterThan(start);
  let depth = 0;
  for (let i = openBrace; i < rules.length; i++) {
    if (rules[i] === '{') depth++;
    else if (rules[i] === '}') {
      depth--;
      if (depth === 0) {
        return rules.slice(start, i + 1);
      }
    }
  }
  throw new Error(`Unclosed rule block: ${matchHeader}`);
}

describe('Batch 1 Firestore Security Rules Contract (No-Java Static Verification)', () => {
  const rules = readFile('firestore.rules');
  const secTests = readFile('tests/firestore/securityRules.test.ts');

  it('hardens patientAccounts against self-activation and status/email/createdAt/link tampering', () => {
    const block = extractMatchBlock(rules, 'match /patientAccounts/{uid}');

    expect(block).toContain(`incoming().status == 'pending'`);
    expect(block).toContain(`!incoming().keys().hasAny(['linkedPatientDocId', 'linkedPatientId'])`);
    expect(block).toContain(`!(existing().get('status', '') in ['suspended', 'rejected'])`);
    expect(block).toContain(`incoming().diff(existing()).affectedKeys().hasOnly(['lastLogin', 'name'])`);
    expect(block).toContain(`incoming().status == existing().status`);
    expect(block).toContain(`incoming().get('email', '') == existing().get('email', '')`);
    expect(block).toContain(`incoming().get('createdAt', '') == existing().get('createdAt', '')`);
    expect(block).toContain(`allow delete: if false;`);

    // Emulator regression coverage exists in securityRules.test.ts
    expect(secTests).toContain('locks patientAccounts status/email/createdAt/link fields');
  });

  it('enforces separation of duties, role gating, and amount bounds on financialAssistanceApplications', () => {
    const block = extractMatchBlock(rules, 'match /financialAssistanceApplications/{appId}');

    expect(block).toContain(`incoming().status in ['Draft', 'Submitted']`);
    expect(block).toContain(`incoming().get('approvedAmountPaise', 0) == 0`);
    expect(block).toContain(`existing().get('submittedByUid', '') != request.auth.uid`);
    expect(block).toContain(`isAccountantOrAdmin()`);
    expect(block).toContain(`incoming().get('approvedAmountPaise', 0) <= incoming().get('requestedAmountPaise'`);
    expect(block).toContain(`incoming().status == 'Rejected' && incoming().get('approvedAmountPaise', 0) == 0`);
    expect(block).toContain(`canStaffAccessBranch(existing().get('branchId', null))`);
    expect(block).toContain(`canStaffAccessBranch(incoming().get('branchId', null))`);
    expect(block).toContain(`allow delete: if false;`);

    expect(secTests).toContain('blocks patient self-approval, Receptionist approval, invalid transitions');
  });

  it('restricts patientInsuranceProfiles verification strictly to Admin/Accountant', () => {
    const block = extractMatchBlock(rules, 'match /patientInsuranceProfiles/{profileId}');

    expect(block).toContain(`incoming().get('verificationStatus', 'Submitted') in ['Draft', 'Submitted']`);
    expect(block).toContain(`isAccountantOrAdmin()`);
    expect(block).toContain(`staffRole() in ['Doctor', 'Receptionist']`);
    expect(block).toContain(`!incoming().diff(existing()).affectedKeys().hasAny(['verifiedByUid', 'verifiedAt', 'verifiedByName'])`);
    expect(block).toContain(`canStaffAccessBranch(existing().get('branchId', null))`);
    expect(block).toContain(`canStaffAccessBranch(incoming().get('branchId', null))`);
    expect(block).toContain(`allow delete: if false;`);

    expect(secTests).toContain('blocks patients and unauthorized staff from verifying patientInsuranceProfiles');
  });

  it('enforces getAfter() atomic checks, ownership, branch isolation, and status locks on booking collections', () => {
    const aptBlock = extractMatchBlock(rules, 'match /appointments/{appointmentId}');
    const slotBlock = extractMatchBlock(rules, 'match /appointmentSlots/{slotId}');
    const counterBlock = extractMatchBlock(rules, 'match /queueCounters/{counterId}');
    const schedBlock = extractMatchBlock(rules, 'match /doctorDaySchedules/{scheduleId}');

    // appointments
    expect(aptBlock).toContain(`incoming().get('bookingSource', '') == 'Patient Portal'`);
    expect(aptBlock).toContain(`!(existing().status in ['Completed', 'Cancelled'])`);
    expect(aptBlock).toContain(`canStaffAccessBranch(existing().get('branchId', null))`);
    expect(aptBlock).toContain(`canStaffAccessBranch(incoming().get('branchId', null))`);
    expect(aptBlock).toContain(`existsAfter(`);
    expect(aptBlock).toContain(`getAfter(`);
    expect(aptBlock).toContain(`incoming().status == existing().status`); // patient cannot mutate status

    // appointmentSlots
    expect(slotBlock).toContain(`incoming().status == 'Cancelled'`);
    expect(slotBlock).toContain(`existing().status != 'Booked' || incoming().appointmentId == existing().appointmentId`);
    expect(slotBlock).toContain(`getAfter(`);

    // queueCounters
    expect(counterBlock).toContain(`incoming().nextSequence == 2`);
    expect(counterBlock).toContain(`incoming().nextSequence == existing().nextSequence + 1`);
    expect(counterBlock).toContain(`getAfter(`);
    expect(counterBlock).toContain(`allow delete: if false;`);

    // doctorDaySchedules (explicitly does NOT falsely claim arbitrary array-overlap validation)
    expect(schedBlock).toContain(`isValidScheduleIntervalHead(incoming().bookedIntervals)`);
    expect(schedBlock).toContain(`not guaranteed by Spark Rules alone`);
    expect(schedBlock).toContain(`incoming().bookedIntervals.size() >= existing().bookedIntervals.size()`);
    expect(schedBlock).toContain(`allow delete: if false;`);

    expect(secTests).toContain('blocks spoofed bookingSource, cross-branch appointment reassignment');
  });

  it('preserves default-deny catch-all and enforces append-only initiatedByUid on backupHistory', () => {
    expect(rules).toMatch(/match \/\{document=\*\*\}[\s\S]*?allow read, write: if false;/);
    expect(rules).toMatch(
      /match \/backupHistory\/\{backupId\}[\s\S]*?allow create: if isAdmin\(\) && isValidId\(backupId\) && incoming\(\)\.initiatedByUid == request\.auth\.uid;/
    );
  });
});
