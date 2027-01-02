import { describe, expect, it } from 'vitest';
import {
  REVOPS_SAMPLE_120_SOURCE,
  buildRevopsSample120Csv,
  buildRevopsSample120Sheet,
  formatSample120AccountingLine,
  isRevopsSample120Sheet,
} from './revopsSample120';
import { formatDeliverablePackSummary } from './packCopy';

describe('HLO-1270 revopsSample120 & deliverable pack formulas', () => {
  it('builds a valid 120-row synthetic CRM CSV with 105 unique domains, 15 duplicates, and SFDC-001..SFDC-120', () => {
    const csv = buildRevopsSample120Csv();
    const lines = csv.split('\n');
    expect(lines[0]).toBe('account_id,crm_owner,segment,domain');
    expect(lines).toHaveLength(121);

    const sheet = buildRevopsSample120Sheet();
    expect(sheet.error).toBeNull();
    expect(sheet.sourceName).toBe(REVOPS_SAMPLE_120_SOURCE);
    expect(sheet.domainColumn).toBe('domain');
    expect(sheet.headers).toEqual(['account_id', 'crm_owner', 'segment', 'domain']);
    expect(sheet.totalRows).toBe(120);
    expect(sheet.uniqueHosts).toHaveLength(105);
    expect(sheet.duplicateRows).toBe(15);
    expect(sheet.invalidRows).toBe(0);
    expect(sheet.rows[0].extraColumns.account_id).toBe('SFDC-001');
    expect(sheet.rows[119].extraColumns.account_id).toBe('SFDC-120');
    expect(isRevopsSample120Sheet(sheet)).toBe(true);
    expect(isRevopsSample120Sheet({ ...sheet, sourceName: 'other.csv' })).toBe(false);
  });

  it('formats the exact sample 120 accounting strip copy', () => {
    expect(formatSample120AccountingLine(105, 15, 10, 95)).toBe(
      '105 unique domains (15 duplicates deduped free) · 10 resolved live · 95 remaining = 10 more free rounds vs. 1 credit in CSV Pack ($29 once).'
    );
    expect(formatSample120AccountingLine(105, 15, 105, 0)).toBe(
      '105 unique domains (15 duplicates deduped free) · 105 resolved live · 0 remaining = 0 more free rounds vs. 1 credit in CSV Pack ($29 once).'
    );
  });

  it('computes exact remaining free rounds for 11 / 37 / 250 / 251 unique domains (10 scanned)', () => {
    expect(formatDeliverablePackSummary(11, 1)).toBe(
      '11 unique domains → 1 more manual free round vs. 1 paid batch credit (up to 250/run)'
    );
    expect(formatDeliverablePackSummary(37, 27)).toBe(
      '37 unique domains → 3 more manual free rounds vs. 1 paid batch credit (up to 250/run)'
    );
    expect(formatDeliverablePackSummary(250, 240)).toBe(
      '250 unique domains → 24 more manual free rounds vs. 1 paid batch credit (up to 250/run)'
    );
    expect(formatDeliverablePackSummary(251, 241)).toBe(
      '251 unique domains → 25 more manual free rounds vs. 1 paid batch credit (250/run, 1 remaining)'
    );
  });
});
