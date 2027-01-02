import { FREE_ROWS, PACK_ROWS } from '../credits';
import { parseCsvText, parseDomainListText } from './csvParser';
import { isValidDomain, normalizeDomain } from './domainSignals';
import type { BatchRow, ParsedSheet } from './types';

export const PACK_BATCH_COUNT = 5;
export const PACK_PRICE_USD = 29;
export const FREE_BATCH_LIMIT = FREE_ROWS;
export const PACK_BATCH_LIMIT = PACK_ROWS;

export const PLANNER_PATH = '/csv-batch-capacity-planner/' as const;
export const PLANNER_H1 = 'CSV Batch Capacity Planner & Credit Calculator';
export const PLANNER_LEAD =
  'Audit any authorized CSV offline in your browser before running live DNS lookups. Deduplicate domains, inspect shared-domain account rows, and compare Free (10/batch) vs $29 once CSV Pack (5 × 250) schedules with zero uploads.';

export interface PlannerFaqItem {
  readonly q: string;
  readonly a: string;
}

export const PLANNER_FAQS: ReadonlyArray<PlannerFaqItem> = [
  {
    q: 'How does BulkTechStack count domains from a CSV with duplicate rows?',
    a: 'BulkTechStack meters normalized unique domains, not total spreadsheet rows. If a 300-row CRM export collapses to 182 distinct valid hostnames after stripping protocols, paths, trailing dots, and leading www., only those 182 unique domains count toward batch limits. Duplicate and shared-domain rows are still preserved and rejoined on export.',
  },
  {
    q: 'Is the $29 once CSV Pack one batch of 1,250 domains or five batches of 250?',
    a: 'The $29 once CSV Pack (USD, before tax, no subscription or auto-renewal) gives you 5 separate batch credits, each allowing up to 250 unique domains per run. It is not a single 1,250-domain batch. For example, 251 unique domains require 2 paid batches (250 + 1) leaving 3 unused credits—or 1 paid batch of 250 plus 1 free batch of 1 leaving 4 credits if you split the remainder.',
  },
  {
    q: 'What happens when multiple Account IDs share one website domain?',
    a: 'When 3 separate Account IDs share a single corporate domain such as acme-enterprise.example, BulkTechStack queries DNS once and charges 1 metered unique domain unit. On export, all 3 original Account ID rows remain intact in the output CSV with the same DNS evidence rejoined to each row.',
  },
  {
    q: 'Does this capacity planner send DNS queries or upload my CSV?',
    a: 'No. The CSV Batch Capacity Planner runs 100% offline inside your browser tab with zero external DNS requests and zero CSV uploads. By contrast, when you move to CSV Tech Stack Studio (/csv-tech-stack-checker/), your CSV columns remain in the browser, but the browser sends each deduplicated unique hostname over HTTPS to public RFC 8484 DoH resolvers (dns.google and cloudflare-dns.com) to retrieve live records. CSV Tech Stack Studio is online, not offline.',
  },
  {
    q: 'Do unused CSV Pack credits expire, and what if a batch stops midway?',
    a: 'Unused CSV Pack batch credits do not expire, making the one-time $29 pack suitable for quarterly territory sweeps or event lists. No Google sign-in required before payment — credits activate in this browser, and you can save an optional backup email recovery link or redeem code anytime. A paid credit is only consumed when a confirmed batch above 10 unique domains completes with more than 10 usable results; stopped or failed runs consume 0 credits.',
  },
  {
    q: 'When should I choose BuiltWith or Wappalyzer instead of BulkTechStack?',
    a: 'Choose BuiltWith Basic ($295/mo) or Wappalyzer Pro ($2,400/yr billed annually) if you need to discover new prospect lists by website frontend stack, JavaScript frameworks, CMS plugins, or continuous CRM syncs. Choose BulkTechStack when you already hold an authorized CSV and want fast public DNS verification (MX, SPF, DMARC, NS, CNAME, CAA) with lossless row rejoin starting at $0 or $29 once.',
  },
];

export type PlannerFixtureId = 'crm-300' | 'boundary-251' | 'free-10';

export interface PlannerFixtureMeta {
  readonly id: PlannerFixtureId;
  readonly label: string;
  readonly shortLabel: string;
  readonly fileName: string;
  readonly description: string;
}

export const PLANNER_FIXTURES: ReadonlyArray<PlannerFixtureMeta> = [
  {
    id: 'crm-300',
    label: '300-row B2B CRM (.example)',
    shortLabel: '300-Row CRM',
    fileName: 'b2b-crm-300-sample.example.csv',
    description:
      '300 rows with 4 shared-domain account clusters (including 3 Account IDs sharing acme-enterprise.example), varied URL casing/paths, 112 duplicate rows saved, and 6 blank/invalid rows.',
  },
  {
    id: 'boundary-251',
    label: '251-domain boundary (.example)',
    shortLabel: '251 Boundary',
    fileName: 'boundary-251-unique.example.csv',
    description:
      '265 rows resolving to exactly 251 unique domains (including 3 Account IDs on boundary-shared-001.example) to compare 26 Free batches vs 2 Pack batches vs 1 Pack + 1 Free split.',
  },
  {
    id: 'free-10',
    label: '10-domain Free pilot (.example)',
    shortLabel: '10-Domain Pilot',
    fileName: 'free-pilot-10-unique.example.csv',
    description:
      '15 rows resolving to exactly 10 unique domains (including 3 Account IDs on pilot-hq.example). Completes inside a single $0 Free batch with zero purchase required.',
  },
];

export interface SharedDomainGroup {
  readonly host: string;
  readonly rowCount: number;
  readonly accountIds: readonly string[];
  readonly rawSamples: readonly string[];
  readonly meteredUnits: 1;
  readonly exportedRows: number;
}

export interface CsvCapacityAnalysis {
  readonly sourceName: string;
  readonly isDomainList: boolean;
  readonly sheet: ParsedSheet;
  readonly headers: readonly string[];
  readonly domainColumn: string;
  readonly accountIdColumn: string | null;
  readonly totalRows: number;
  readonly validRows: number;
  readonly uniqueDomains: number;
  readonly duplicateRows: number;
  readonly blankRows: number;
  readonly malformedRows: number;
  readonly invalidRows: number;
  readonly lookupSavingsPct: number;
  readonly sharedDomainGroups: readonly SharedDomainGroup[];
  readonly sharedDomainCount: number;
  readonly sharedAccountRowCount: number;
  readonly firstSeenRowByHost: ReadonlyMap<string, number>;
  readonly uniqueIndexByHost: ReadonlyMap<string, number>;
}

export interface BatchSlice {
  readonly batchNumber: number;
  readonly startOrdinal: number;
  readonly endOrdinal: number;
  readonly domainCount: number;
  readonly cumulativeDomains: number;
  readonly tier: 'free' | 'pack';
}

export interface BatchCapacityPlan {
  readonly uniqueDomains: number;
  readonly existingPackCredits: number;
  readonly hybridFreeTail: boolean;
  readonly freeSufficient: boolean;
  readonly freePath: {
    readonly batchLimit: number;
    readonly batchCount: number;
    readonly totalCostUsd: 0;
    readonly batches: readonly BatchSlice[];
  };
  readonly packPath: {
    readonly batchLimit: number;
    readonly packBatchCount: number;
    readonly packPriceUsd: number;
    readonly purePaidBatchesNeeded: number;
    readonly paidBatchesNeeded: number;
    readonly freeTailBatchesNeeded: number;
    readonly freeTailDomains: number;
    readonly hybridSavedCredits: number;
    readonly creditsFromExisting: number;
    readonly additionalCreditsNeeded: number;
    readonly packsToBuy: number;
    readonly totalCreditsAvailable: number;
    readonly remainingCreditsAfter: number;
    readonly totalCostUsd: number;
    readonly batches: readonly BatchSlice[];
  };
}

function escapeCsvCell(raw: string): string {
  const safe = /^[ \t]*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

const OWNERS = ['M. Chen', 'J. Rivera', 'A. Patel', 'L. Brooks', 'S. Kim'] as const;
const SEGMENTS = ['Enterprise', 'Mid-Market', 'Growth'] as const;

function crmRow(
  id: string,
  company: string,
  url: string,
  idx: number
): string {
  return [
    id,
    company,
    url,
    OWNERS[idx % OWNERS.length],
    SEGMENTS[idx % SEGMENTS.length],
  ]
    .map(escapeCsvCell)
    .join(',');
}

export function buildSampleFixtureCsv(fixtureId: PlannerFixtureId): string {
  const header = 'Account_ID,Company,Website_URL,Owner,Segment';
  const rows: string[] = [header];

  if (fixtureId === 'free-10') {
    rows.push(crmRow('ACC-F001', 'Pilot HQ North', 'https://pilot-hq.example/sales', 0));
    rows.push(crmRow('ACC-F002', 'Pilot HQ EMEA', 'www.pilot-hq.example', 1));
    rows.push(crmRow('ACC-F003', 'Pilot HQ Billing', 'PILOT-HQ.EXAMPLE/billing', 2));
    for (let i = 2; i <= 10; i += 1) {
      const padded = String(i).padStart(2, '0');
      const host = `pilot-${padded}.example`;
      const url = i % 3 === 0 ? `https://www.${host}/about` : i % 2 === 0 ? `https://${host}` : host;
      rows.push(crmRow(`ACC-F0${String(i + 2).padStart(2, '0')}`, `Pilot Co ${padded}`, url, i));
    }
    rows.push(crmRow('ACC-F013', 'Pilot 02 Subsidiary', 'https://pilot-02.example/emea', 3));
    rows.push(crmRow('ACC-F014', 'Pilot 03 Ops', 'www.pilot-03.example/team', 4));
    rows.push(crmRow('ACC-F015', 'Pilot 04 Regional', 'PILOT-04.EXAMPLE/', 0));
    return rows.join('\n');
  }

  if (fixtureId === 'boundary-251') {
    rows.push(
      crmRow('ACC-B001', 'Boundary Shared HQ', 'https://boundary-shared-001.example/sales', 0)
    );
    rows.push(crmRow('ACC-B002', 'Boundary Shared West', 'www.boundary-shared-001.example', 1));
    rows.push(
      crmRow('ACC-B003', 'Boundary Shared Finance', 'BOUNDARY-SHARED-001.EXAMPLE/billing', 2)
    );
    for (let i = 2; i <= 251; i += 1) {
      const padded = String(i).padStart(3, '0');
      const host = `boundary-${padded}.example`;
      const url =
        i % 4 === 0
          ? `https://www.${host}/pricing`
          : i % 3 === 0
            ? `${host.toUpperCase()}/platform`
            : i % 2 === 0
              ? `https://${host}`
              : host;
      rows.push(
        crmRow(
          `ACC-B${String(i + 2).padStart(3, '0')}`,
          `Boundary Account ${padded}`,
          url,
          i
        )
      );
    }
    for (let d = 2; d <= 13; d += 1) {
      const padded = String(d).padStart(3, '0');
      rows.push(
        crmRow(
          `ACC-B${String(252 + d).padStart(3, '0')}`,
          `Boundary Account ${padded} Division`,
          `https://www.boundary-${padded}.example/division`,
          d
        )
      );
    }
    return rows.join('\n');
  }

  // Default: 'crm-300' — exactly 300 data rows, 182 unique domains, 112 duplicate rows, 6 invalid rows
  // 1) Explicit 3-account shared-domain group (3 rows, 1 unique, 2 duplicates)
  rows.push(crmRow('ACC-0001', 'Acme Enterprise Core', 'https://acme-enterprise.example/sales', 0));
  rows.push(crmRow('ACC-0002', 'Acme Enterprise EMEA', 'www.acme-enterprise.example', 1));
  rows.push(crmRow('ACC-0003', 'Acme Enterprise Billing', 'ACME-ENTERPRISE.EXAMPLE/billing', 2));

  // 2) Three more 3-account shared-domain groups (9 rows, 3 unique, 6 duplicates)
  const sharedClusters = [
    ['northwind-group.example', 'Northwind Group'],
    ['contoso-industrial.example', 'Contoso Industrial'],
    ['fabrikam-labs.example', 'Fabrikam Labs'],
  ] as const;
  let seq = 4;
  for (const [host, name] of sharedClusters) {
    rows.push(crmRow(`ACC-${String(seq).padStart(4, '0')}`, `${name} HQ`, `https://${host}/`, seq));
    seq += 1;
    rows.push(crmRow(`ACC-${String(seq).padStart(4, '0')}`, `${name} US`, `www.${host}/contact`, seq));
    seq += 1;
    rows.push(crmRow(`ACC-${String(seq).padStart(4, '0')}`, `${name} EU`, `${host.toUpperCase()}/eu`, seq));
    seq += 1;
  }

  // 3) 178 unique domains (178 rows, 178 unique, 0 duplicates), preserving business subdomains
  const accountHosts: string[] = [];
  for (let i = 1; i <= 178; i += 1) {
    const padded = String(i).padStart(3, '0');
    const host =
      i === 14
        ? 'app.northwind-014.example'
        : i === 57
          ? 'portal.meridian-057.example'
          : `account-${padded}.example`;
    accountHosts.push(host);
    const url =
      i % 5 === 0
        ? `https://www.${host}/product`
        : i % 3 === 0
          ? `${host.toUpperCase()}/overview`
          : i % 2 === 0
            ? `https://${host}`
            : host;
    rows.push(
      crmRow(
        `ACC-${String(seq).padStart(4, '0')}`,
        `Account ${padded} Inc`,
        url,
        seq
      )
    );
    seq += 1;
  }

  // 4) 104 repeat rows reusing accountHosts[0..103] (104 rows, 0 unique, 104 duplicates)
  for (let i = 0; i < 104; i += 1) {
    const host = accountHosts[i];
    const url =
      i % 3 === 0
        ? `https://www.${host}/enterprise`
        : i % 2 === 0
          ? `${host.toUpperCase()}/subsidiary`
          : `https://${host}/renewal`;
    rows.push(
      crmRow(
        `ACC-${String(seq).padStart(4, '0')}`,
        `Account ${String(i + 1).padStart(3, '0')} Branch`,
        url,
        seq
      )
    );
    seq += 1;
  }

  // 5) 6 blank / invalid rows (3 blank, 3 malformed)
  const badValues = ['', '', '', 'N/A', 'not-a-domain', 'pending-review'] as const;
  for (const bad of badValues) {
    rows.push(
      crmRow(
        `ACC-${String(seq).padStart(4, '0')}`,
        bad ? `Unverified Record ${seq}` : `Missing URL Record ${seq}`,
        bad,
        seq
      )
    );
    seq += 1;
  }

  return rows.join('\n');
}

export function detectAccountIdColumn(headers: readonly string[]): string | null {
  const patterns: readonly RegExp[] = [
    /^account[\s_-]*id$/i,
    /^crm[\s_-]*id$/i,
    /^company[\s_-]*id$/i,
    /^record[\s_-]*id$/i,
    /^org[\s_-]*id$/i,
    /^id$/i,
  ];
  for (const pattern of patterns) {
    const match = headers.find((header) => pattern.test(header.trim()));
    if (match) return match;
  }
  return null;
}

function isHeaderlessDomainList(rawText: string): boolean {
  const clean = rawText.replace(/^\uFEFF/, '').trim();
  if (!clean) return false;
  const firstLine = clean.split(/\r?\n/, 1)[0]?.trim() ?? '';
  if (!firstLine) return false;
  if (/[,;\t]/.test(firstLine)) return false;
  return isValidDomain(normalizeDomain(firstLine));
}

export function analyzeCsvForCapacity(
  rawText: string,
  options?: {
    sourceName?: string;
    domainColumn?: string;
    accountIdColumn?: string | null;
  }
): CsvCapacityAnalysis {
  const sourceName = options?.sourceName ?? 'pasted-input.csv';
  const domainListMode = isHeaderlessDomainList(rawText);
  const sheet = domainListMode
    ? parseDomainListText(rawText, sourceName)
    : parseCsvText(rawText, sourceName, options?.domainColumn);

  const accountIdColumn =
    options?.accountIdColumn !== undefined
      ? options.accountIdColumn && sheet.headers.includes(options.accountIdColumn)
        ? options.accountIdColumn
        : null
      : domainListMode
        ? null
        : detectAccountIdColumn(sheet.headers);

  let blankRows = 0;
  let malformedRows = 0;
  const firstSeenRowByHost = new Map<string, number>();
  const uniqueIndexByHost = new Map<string, number>();
  const grouped = new Map<
    string,
    { rowCount: number; accountIds: string[]; rawSamples: string[] }
  >();

  let nextUniqueOrdinal = 1;
  for (const row of sheet.rows) {
    if (row.isInvalid) {
      if (row.rawDomain.trim() === '') blankRows += 1;
      else malformedRows += 1;
      continue;
    }

    if (!firstSeenRowByHost.has(row.host)) {
      firstSeenRowByHost.set(row.host, row.rowNumber);
      uniqueIndexByHost.set(row.host, nextUniqueOrdinal);
      nextUniqueOrdinal += 1;
    }

    const bucket = grouped.get(row.host) ?? {
      rowCount: 0,
      accountIds: [],
      rawSamples: [],
    };
    bucket.rowCount += 1;

    const idValue =
      accountIdColumn === sheet.domainColumn
        ? row.rawDomain
        : accountIdColumn
          ? (row.extraColumns[accountIdColumn] ?? '').trim()
          : '';
    bucket.accountIds.push(idValue || `Row #${row.rowNumber}`);
    if (row.rawDomain && !bucket.rawSamples.includes(row.rawDomain) && bucket.rawSamples.length < 3) {
      bucket.rawSamples.push(row.rawDomain);
    }
    grouped.set(row.host, bucket);
  }

  const sharedDomainGroups: SharedDomainGroup[] = [];
  let sharedAccountRowCount = 0;
  for (const [host, entry] of grouped.entries()) {
    if (entry.rowCount < 2) continue;
    sharedAccountRowCount += entry.rowCount;
    sharedDomainGroups.push({
      host,
      rowCount: entry.rowCount,
      accountIds: entry.accountIds,
      rawSamples: entry.rawSamples,
      meteredUnits: 1,
      exportedRows: entry.rowCount,
    });
  }

  sharedDomainGroups.sort((a, b) => b.rowCount - a.rowCount || a.host.localeCompare(b.host));

  const totalRows = sheet.totalRows;
  const uniqueDomains = sheet.uniqueHosts.length;
  const duplicateRows = sheet.duplicateRows;
  const invalidRows = blankRows + malformedRows;
  const validRows = uniqueDomains + duplicateRows;
  const lookupSavingsPct =
    totalRows > 0 ? Math.round(((totalRows - uniqueDomains) / totalRows) * 100) : 0;

  return {
    sourceName,
    isDomainList: domainListMode,
    sheet,
    headers: sheet.headers,
    domainColumn: sheet.domainColumn,
    accountIdColumn,
    totalRows,
    validRows,
    uniqueDomains,
    duplicateRows,
    blankRows,
    malformedRows,
    invalidRows,
    lookupSavingsPct,
    sharedDomainGroups,
    sharedDomainCount: sharedDomainGroups.length,
    sharedAccountRowCount,
    firstSeenRowByHost,
    uniqueIndexByHost,
  };
}

function clampInt(value: number | undefined, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.floor(value as number)));
}

function buildUniformBatches(
  totalDomains: number,
  batchSize: number,
  tier: 'free' | 'pack'
): BatchSlice[] {
  if (totalDomains <= 0) return [];
  const batches: BatchSlice[] = [];
  let start = 1;
  let batchNumber = 1;
  while (start <= totalDomains) {
    const end = Math.min(totalDomains, start + batchSize - 1);
    batches.push({
      batchNumber,
      startOrdinal: start,
      endOrdinal: end,
      domainCount: end - start + 1,
      cumulativeDomains: end,
      tier,
    });
    start = end + 1;
    batchNumber += 1;
  }
  return batches;
}

export function computeCapacityPlan(input: {
  uniqueDomains: number;
  existingPackCredits?: number;
  hybridFreeTail?: boolean;
}): BatchCapacityPlan {
  const uniqueDomains = clampInt(input.uniqueDomains, 0, 100000);
  const existingPackCredits = clampInt(input.existingPackCredits ?? 0, 0, 1000);
  const hybridFreeTail = Boolean(input.hybridFreeTail);
  const freeSufficient = uniqueDomains <= FREE_BATCH_LIMIT;

  const freeBatches = buildUniformBatches(uniqueDomains, FREE_BATCH_LIMIT, 'free');
  const purePaidBatchesNeeded =
    uniqueDomains === 0 ? 0 : Math.ceil(uniqueDomains / PACK_BATCH_LIMIT);

  let paidBatchesNeeded = 0;
  let freeTailBatchesNeeded = 0;
  let freeTailDomains = 0;
  let packBatches: BatchSlice[] = [];

  if (uniqueDomains === 0 || freeSufficient) {
    paidBatchesNeeded = 0;
    freeTailBatchesNeeded = freeBatches.length;
    freeTailDomains = uniqueDomains;
    packBatches = freeBatches;
  } else {
    const fullPaid = Math.floor(uniqueDomains / PACK_BATCH_LIMIT);
    const remainder = uniqueDomains % PACK_BATCH_LIMIT;
    if (hybridFreeTail && remainder > 0 && remainder <= FREE_BATCH_LIMIT) {
      paidBatchesNeeded = fullPaid;
      freeTailBatchesNeeded = 1;
      freeTailDomains = remainder;
      packBatches = buildUniformBatches(fullPaid * PACK_BATCH_LIMIT, PACK_BATCH_LIMIT, 'pack');
      packBatches.push({
        batchNumber: packBatches.length + 1,
        startOrdinal: fullPaid * PACK_BATCH_LIMIT + 1,
        endOrdinal: uniqueDomains,
        domainCount: remainder,
        cumulativeDomains: uniqueDomains,
        tier: 'free',
      });
    } else {
      paidBatchesNeeded = purePaidBatchesNeeded;
      freeTailBatchesNeeded = 0;
      freeTailDomains = 0;
      packBatches = buildUniformBatches(uniqueDomains, PACK_BATCH_LIMIT, 'pack');
    }
  }

  const hybridSavedCredits =
    uniqueDomains > FREE_BATCH_LIMIT ? purePaidBatchesNeeded - paidBatchesNeeded : 0;
  const creditsFromExisting = Math.min(existingPackCredits, paidBatchesNeeded);
  const additionalCreditsNeeded = Math.max(0, paidBatchesNeeded - existingPackCredits);
  const packsToBuy =
    additionalCreditsNeeded === 0 ? 0 : Math.ceil(additionalCreditsNeeded / PACK_BATCH_COUNT);
  const totalCreditsAvailable = existingPackCredits + packsToBuy * PACK_BATCH_COUNT;
  const remainingCreditsAfter = totalCreditsAvailable - paidBatchesNeeded;
  const totalCostUsd = packsToBuy * PACK_PRICE_USD;

  return {
    uniqueDomains,
    existingPackCredits,
    hybridFreeTail,
    freeSufficient,
    freePath: {
      batchLimit: FREE_BATCH_LIMIT,
      batchCount: freeBatches.length,
      totalCostUsd: 0,
      batches: freeBatches,
    },
    packPath: {
      batchLimit: PACK_BATCH_LIMIT,
      packBatchCount: PACK_BATCH_COUNT,
      packPriceUsd: PACK_PRICE_USD,
      purePaidBatchesNeeded,
      paidBatchesNeeded,
      freeTailBatchesNeeded,
      freeTailDomains,
      hybridSavedCredits,
      creditsFromExisting,
      additionalCreditsNeeded,
      packsToBuy,
      totalCreditsAvailable,
      remainingCreditsAfter,
      totalCostUsd,
      batches: packBatches,
    },
  };
}

function getRowCellValue(row: BatchRow, header: string, domainColumn: string): string {
  if (header === domainColumn) return row.rawDomain;
  return row.extraColumns[header] ?? '';
}

export function buildBatchPlanExportCsv(
  analysis: CsvCapacityAnalysis,
  plan: BatchCapacityPlan
): string {
  const appendedHeaders = [
    'BTS_Normalized_Domain',
    'BTS_Metering_Status',
    'BTS_Free_Batch',
    'BTS_Pack_Batch',
  ];
  const lines: string[] = [
    [...analysis.headers, ...appendedHeaders].map(escapeCsvCell).join(','),
  ];

  const fullPaidLimit =
    plan.hybridFreeTail && plan.packPath.freeTailBatchesNeeded > 0
      ? plan.packPath.paidBatchesNeeded * PACK_BATCH_LIMIT
      : null;

  for (const row of analysis.sheet.rows) {
    const originalCells = analysis.headers.map((header) =>
      getRowCellValue(row, header, analysis.domainColumn)
    );

    if (row.isInvalid) {
      const reason = row.rawDomain.trim() === '' ? 'excluded_blank' : 'excluded_invalid';
      lines.push([...originalCells, '', reason, '', ''].map(escapeCsvCell).join(','));
      continue;
    }

    const firstRow = analysis.firstSeenRowByHost.get(row.host) ?? row.rowNumber;
    const ordinal = analysis.uniqueIndexByHost.get(row.host) ?? 1;
    const freeBatch = `free_${Math.ceil(ordinal / FREE_BATCH_LIMIT)}`;
    const packBatch =
      plan.uniqueDomains <= FREE_BATCH_LIMIT
        ? freeBatch
        : fullPaidLimit !== null && ordinal > fullPaidLimit
          ? 'free_tail_1'
          : `pack_${Math.ceil(ordinal / PACK_BATCH_LIMIT)}`;
    const status = row.isDuplicate
      ? `duplicate_reuses_row_${firstRow}`
      : row.duplicateCount > 1
        ? `primary_shared_${row.duplicateCount}_rows`
        : 'primary_unique';

    lines.push(
      [...originalCells, row.host, status, freeBatch, packBatch].map(escapeCsvCell).join(',')
    );
  }

  return '\uFEFF' + lines.join('\r\n');
}

export function buildBatchPlanMarkdownSummary(
  analysis: CsvCapacityAnalysis | null,
  plan: BatchCapacityPlan
): string {
  const lines: string[] = [
    '## BulkTechStack Offline CSV Batch Capacity Plan',
    '',
    `- **Unique domains metered**: ${plan.uniqueDomains.toLocaleString('en-US')}`,
  ];

  if (analysis) {
    lines.push(`- **Source**: ${analysis.sourceName} (parsed locally, 0 uploads, 0 DNS queries)`);
    lines.push(`- **Total CSV rows**: ${analysis.totalRows.toLocaleString('en-US')}`);
    lines.push(
      `- **Duplicate rows saved**: ${analysis.duplicateRows.toLocaleString('en-US')} (${analysis.lookupSavingsPct}% fewer lookups vs total rows)`
    );
    lines.push(
      `- **Shared-domain clusters**: ${analysis.sharedDomainCount} domains covering ${analysis.sharedAccountRowCount} account rows`
    );
    lines.push(
      `- **Excluded blank / invalid rows**: ${analysis.invalidRows} (${analysis.blankRows} blank, ${analysis.malformedRows} malformed)`
    );
  }

  lines.push(
    '',
    '### Schedule Comparison',
    `- **Free path ($0, ${FREE_BATCH_LIMIT} unique/batch)**: ${plan.freePath.batchCount} ${plan.freePath.batchCount === 1 ? 'batch' : 'batches'}`,
    `- **CSV Pack path ($${PACK_PRICE_USD} once, ${PACK_BATCH_COUNT} × up to ${PACK_BATCH_LIMIT} unique/batch)**: ${plan.packPath.paidBatchesNeeded} paid ${plan.packPath.paidBatchesNeeded === 1 ? 'batch' : 'batches'}${plan.packPath.freeTailBatchesNeeded > 0 ? ` + ${plan.packPath.freeTailBatchesNeeded} free tail batch (${plan.packPath.freeTailDomains} unique)` : ''}, ${plan.packPath.packsToBuy} ${plan.packPath.packsToBuy === 1 ? 'pack' : 'packs'} to buy ($${plan.packPath.totalCostUsd} once before tax), ${plan.packPath.remainingCreditsAfter} unused credits left`,
    '',
    'Privacy boundary: This pre-flight plan ran 100% offline. Live lookups run at https://bulktechstack.com/csv-tech-stack-checker/ and send only deduplicated unique hostnames to public DoH resolvers (dns.google and cloudflare-dns.com).'
  );

  return lines.join('\n');
}
