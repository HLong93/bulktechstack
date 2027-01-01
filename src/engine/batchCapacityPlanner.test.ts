import { describe, expect, it } from 'vitest';
import {
  PACK_BATCH_COUNT,
  PACK_BATCH_LIMIT,
  PACK_PRICE_USD,
  analyzeCsvForCapacity,
  buildBatchPlanExportCsv,
  buildBatchPlanMarkdownSummary,
  buildSampleFixtureCsv,
  computeCapacityPlan,
  detectAccountIdColumn,
} from './batchCapacityPlanner';

describe('batchCapacityPlanner engine (B01)', () => {
  it('analyzes the 300-row B2B CRM .example fixture deterministically', () => {
    const csv = buildSampleFixtureCsv('crm-300');
    const analysis = analyzeCsvForCapacity(csv, { sourceName: 'b2b-crm-300-sample.example.csv' });

    expect(analysis.sheet.error).toBeNull();
    expect(analysis.isDomainList).toBe(false);
    expect(analysis.accountIdColumn).toBe('Account_ID');
    expect(analysis.totalRows).toBe(300);
    expect(analysis.uniqueDomains).toBe(182);
    expect(analysis.duplicateRows).toBe(112);
    expect(analysis.blankRows).toBe(3);
    expect(analysis.malformedRows).toBe(3);
    expect(analysis.invalidRows).toBe(6);
    expect(analysis.uniqueDomains + analysis.duplicateRows + analysis.invalidRows).toBe(300);
    expect(analysis.lookupSavingsPct).toBe(39);

    // Every valid host must strictly use RFC 2606 .example
    for (const host of analysis.sheet.uniqueHosts) {
      expect(host.endsWith('.example')).toBe(true);
    }

    // Business subdomains must be preserved
    expect(analysis.sheet.uniqueHosts).toContain('app.northwind-014.example');
    expect(analysis.sheet.uniqueHosts).toContain('portal.meridian-057.example');

    // Explicit 3-account shared-domain group proof
    const acme = analysis.sharedDomainGroups.find((g) => g.host === 'acme-enterprise.example');
    expect(acme).toBeDefined();
    expect(acme!.rowCount).toBe(3);
    expect(acme!.meteredUnits).toBe(1);
    expect(acme!.exportedRows).toBe(3);
    expect(acme!.accountIds).toEqual(['ACC-0001', 'ACC-0002', 'ACC-0003']);
  });

  it('analyzes the 251-unique-domain boundary fixture and computes Free / Pure Pack / Hybrid schedules', () => {
    const csv = buildSampleFixtureCsv('boundary-251');
    const analysis = analyzeCsvForCapacity(csv, { sourceName: 'boundary-251-unique.example.csv' });

    expect(analysis.totalRows).toBe(265);
    expect(analysis.uniqueDomains).toBe(251);
    expect(analysis.duplicateRows).toBe(14);
    expect(analysis.invalidRows).toBe(0);

    const shared = analysis.sharedDomainGroups.find(
      (g) => g.host === 'boundary-shared-001.example'
    );
    expect(shared?.accountIds).toEqual(['ACC-B001', 'ACC-B002', 'ACC-B003']);
    expect(shared?.meteredUnits).toBe(1);
    expect(shared?.exportedRows).toBe(3);

    // Pure Pack mode
    const pure = computeCapacityPlan({ uniqueDomains: 251, hybridFreeTail: false });
    expect(pure.freeSufficient).toBe(false);
    expect(pure.freePath.batchCount).toBe(26);
    expect(pure.freePath.batches[0]).toMatchObject({
      batchNumber: 1,
      startOrdinal: 1,
      endOrdinal: 10,
      domainCount: 10,
      tier: 'free',
    });
    expect(pure.freePath.batches[25]).toMatchObject({
      batchNumber: 26,
      startOrdinal: 251,
      endOrdinal: 251,
      domainCount: 1,
      tier: 'free',
    });
    expect(pure.packPath.paidBatchesNeeded).toBe(2);
    expect(pure.packPath.freeTailBatchesNeeded).toBe(0);
    expect(pure.packPath.packsToBuy).toBe(1);
    expect(pure.packPath.totalCostUsd).toBe(PACK_PRICE_USD);
    expect(pure.packPath.remainingCreditsAfter).toBe(3);
    expect(pure.packPath.batches.map((b) => b.domainCount)).toEqual([250, 1]);

    // Hybrid Free-Tail Split mode
    const hybrid = computeCapacityPlan({ uniqueDomains: 251, hybridFreeTail: true });
    expect(hybrid.packPath.paidBatchesNeeded).toBe(1);
    expect(hybrid.packPath.freeTailBatchesNeeded).toBe(1);
    expect(hybrid.packPath.freeTailDomains).toBe(1);
    expect(hybrid.packPath.hybridSavedCredits).toBe(1);
    expect(hybrid.packPath.packsToBuy).toBe(1);
    expect(hybrid.packPath.totalCostUsd).toBe(PACK_PRICE_USD);
    expect(hybrid.packPath.remainingCreditsAfter).toBe(4);
    expect(hybrid.packPath.batches).toEqual([
      {
        batchNumber: 1,
        startOrdinal: 1,
        endOrdinal: 250,
        domainCount: 250,
        cumulativeDomains: 250,
        tier: 'pack',
      },
      {
        batchNumber: 2,
        startOrdinal: 251,
        endOrdinal: 251,
        domainCount: 1,
        cumulativeDomains: 251,
        tier: 'free',
      },
    ]);
  });

  it('analyzes the 10-domain Free-tier pilot without forcing a paid pack', () => {
    const csv = buildSampleFixtureCsv('free-10');
    const analysis = analyzeCsvForCapacity(csv);
    expect(analysis.totalRows).toBe(15);
    expect(analysis.uniqueDomains).toBe(10);
    expect(analysis.duplicateRows).toBe(5);
    expect(analysis.invalidRows).toBe(0);

    const plan = computeCapacityPlan({ uniqueDomains: analysis.uniqueDomains });
    expect(plan.freeSufficient).toBe(true);
    expect(plan.freePath.batchCount).toBe(1);
    expect(plan.packPath.paidBatchesNeeded).toBe(0);
    expect(plan.packPath.packsToBuy).toBe(0);
    expect(plan.packPath.totalCostUsd).toBe(0);
  });

  it('handles edge cases across 0, 1, 10, 11, 250, 260, 261, 1250, 1251 domains and existing credits', () => {
    expect(PACK_BATCH_COUNT).toBe(5);
    expect(PACK_BATCH_LIMIT).toBe(250);

    expect(computeCapacityPlan({ uniqueDomains: 0 }).freePath.batchCount).toBe(0);
    expect(computeCapacityPlan({ uniqueDomains: 0 }).packPath.totalCostUsd).toBe(0);

    expect(computeCapacityPlan({ uniqueDomains: 1 }).freeSufficient).toBe(true);
    expect(computeCapacityPlan({ uniqueDomains: 10 }).freeSufficient).toBe(true);

    const eleven = computeCapacityPlan({ uniqueDomains: 11 });
    expect(eleven.freeSufficient).toBe(false);
    expect(eleven.freePath.batchCount).toBe(2);
    expect(eleven.packPath.paidBatchesNeeded).toBe(1);
    expect(eleven.packPath.remainingCreditsAfter).toBe(4);

    const exact250 = computeCapacityPlan({ uniqueDomains: 250 });
    expect(exact250.freePath.batchCount).toBe(25);
    expect(exact250.packPath.paidBatchesNeeded).toBe(1);
    expect(exact250.packPath.remainingCreditsAfter).toBe(4);

    // Hybrid split saves a credit at 260 (remainder 10 <= 10)
    const hybrid260 = computeCapacityPlan({ uniqueDomains: 260, hybridFreeTail: true });
    expect(hybrid260.packPath.paidBatchesNeeded).toBe(1);
    expect(hybrid260.packPath.freeTailBatchesNeeded).toBe(1);
    expect(hybrid260.packPath.freeTailDomains).toBe(10);
    expect(hybrid260.packPath.remainingCreditsAfter).toBe(4);

    // Hybrid split does NOT save a credit at 261 (remainder 11 > 10)
    const hybrid261 = computeCapacityPlan({ uniqueDomains: 261, hybridFreeTail: true });
    expect(hybrid261.packPath.paidBatchesNeeded).toBe(2);
    expect(hybrid261.packPath.freeTailBatchesNeeded).toBe(0);
    expect(hybrid261.packPath.remainingCreditsAfter).toBe(3);

    // 5 × 250 = 1250 uses exactly 1 pack (0 remaining)
    const exact1250 = computeCapacityPlan({ uniqueDomains: 1250 });
    expect(exact1250.packPath.paidBatchesNeeded).toBe(5);
    expect(exact1250.packPath.packsToBuy).toBe(1);
    expect(exact1250.packPath.totalCostUsd).toBe(29);
    expect(exact1250.packPath.remainingCreditsAfter).toBe(0);

    // 1251 requires 2 packs ($58) with 4 credits left
    const over1251 = computeCapacityPlan({ uniqueDomains: 1251 });
    expect(over1251.packPath.paidBatchesNeeded).toBe(6);
    expect(over1251.packPath.packsToBuy).toBe(2);
    expect(over1251.packPath.totalCostUsd).toBe(58);
    expect(over1251.packPath.remainingCreditsAfter).toBe(4);

    // Existing credits avoid unnecessary new purchase
    const withCredits = computeCapacityPlan({ uniqueDomains: 251, existingPackCredits: 3 });
    expect(withCredits.packPath.creditsFromExisting).toBe(2);
    expect(withCredits.packPath.packsToBuy).toBe(0);
    expect(withCredits.packPath.totalCostUsd).toBe(0);
    expect(withCredits.packPath.remainingCreditsAfter).toBe(1);
  });

  it('supports headerless domain lists, Account ID auto-detection, formula neutralization, and markdown summary', () => {
    expect(detectAccountIdColumn(['Company', 'CRM_ID', 'Website'])).toBe('CRM_ID');
    expect(detectAccountIdColumn(['Company', 'Website'])).toBeNull();

    const listAnalysis = analyzeCsvForCapacity(
      'alpha.example\nhttps://www.alpha.example/home\nbeta.example\ninvalid\n'
    );
    expect(listAnalysis.isDomainList).toBe(true);
    expect(listAnalysis.totalRows).toBe(4);
    expect(listAnalysis.uniqueDomains).toBe(2);
    expect(listAnalysis.duplicateRows).toBe(1);
    expect(listAnalysis.invalidRows).toBe(1);

    const trickyCsv = [
      'Account_ID,Company,Website_URL',
      '"=HYPERLINK(""http://evil.example"")",Bad Co,https://safe-one.example',
      '+CMD,Second Co,www.safe-one.example',
      '-100,Third Co,safe-two.example',
      '@SUM,Blank Co,',
      '" =CMD",Leading Space Eq,https://safe-three.example',
      '"  +SUM(A1)",Leading Spaces Plus,https://safe-four.example',
      '"\t@EVAL",Leading Tab At,https://safe-five.example',
    ].join('\n');
    const trickyAnalysis = analyzeCsvForCapacity(trickyCsv);
    const plan = computeCapacityPlan({ uniqueDomains: trickyAnalysis.uniqueDomains });
    const exported = buildBatchPlanExportCsv(trickyAnalysis, plan);

    expect(exported.startsWith('\uFEFF')).toBe(true);
    expect(exported).toContain("'=HYPERLINK");
    expect(exported).toContain("'+CMD");
    expect(exported).toContain("'-100");
    expect(exported).toContain("'@SUM");
    // parseCsvText trims leading whitespace before escapeCsvCell runs, so these also neutralize to '=CMD / '+SUM / '@EVAL
    expect(exported).toContain("'=CMD,Leading Space Eq");
    expect(exported).toContain("'+SUM(A1),Leading Spaces Plus");
    expect(exported).toContain("'@EVAL,Leading Tab At");
    expect(exported).toContain('duplicate_reuses_row_1');
    expect(exported).toContain('excluded_blank');

    // Direct untrimmed cell guard in escapeCsvCell (leading space/tab before formula char)
    const untrimmedAnalysis = {
      ...trickyAnalysis,
      sheet: {
        ...trickyAnalysis.sheet,
        rows: trickyAnalysis.sheet.rows.map((r, i) =>
          i === 0
            ? { ...r, extraColumns: { ...r.extraColumns, Company: ' =CMD' } }
            : i === 1
              ? { ...r, extraColumns: { ...r.extraColumns, Company: '  +SUM(A1)' } }
              : i === 2
                ? { ...r, extraColumns: { ...r.extraColumns, Company: '\t@EVAL' } }
                : r
        ),
      },
    };
    const untrimmedExport = buildBatchPlanExportCsv(untrimmedAnalysis, plan);
    expect(untrimmedExport).toContain("' =CMD");
    expect(untrimmedExport).toContain("'  +SUM(A1)");
    expect(untrimmedExport).toContain("'\t@EVAL");

    const md = buildBatchPlanMarkdownSummary(trickyAnalysis, plan);
    expect(md).toContain('100% offline');
    expect(md).toContain('dns.google');
    expect(md).toContain('cloudflare-dns.com');
    expect(md).toContain('$29 once');
  });
});
