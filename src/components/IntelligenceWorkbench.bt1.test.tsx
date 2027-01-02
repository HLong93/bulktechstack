// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { useBilling } from '../billing';
import { FREE_ROWS, PACK_ROWS } from '../credits';
import {
  formatWorkbenchPackHeadline,
  formatWorkbenchPackLead,
} from '../engine/packCopy';
import type { BatchRow, DomainScanResult, ParsedSheet } from '../engine/types';

type BillingState = ReturnType<typeof useBilling>;
const billingMock = vi.fn<() => BillingState>();

vi.mock('../billing', () => ({
  useBilling: () => billingMock(),
  checkout: vi.fn(),
}));

import { buildRevopsSample120Sheet } from '../engine/revopsSample120';
import { IntelligenceWorkbench } from './IntelligenceWorkbench';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function makeBilling(overrides: Partial<BillingState> = {}): BillingState {
  return {
    phase: 'loaded',
    ready: true,
    products: ['csv'],
    grants: [],
    access: [],
    credits: 0,
    mode: 'live',
    account: null,
    opening: false,
    returning: false,
    ...overrides,
  };
}

function buildSyntheticBatch(uniqueCount: number, scannedCount: number, duplicateRows = 0): {
  sheet: ParsedSheet;
  results: Record<string, DomainScanResult>;
  deferredHosts: string[];
} {
  const uniqueHosts = Array.from({ length: uniqueCount }, (_, i) => `acct-${i + 1}.example.com`);
  const dupCounts = new Map<string, number>();
  for (const host of uniqueHosts) dupCounts.set(host, 1);
  for (let d = 0; d < duplicateRows; d++) {
    const dupHost = uniqueHosts[d % uniqueHosts.length];
    dupCounts.set(dupHost, (dupCounts.get(dupHost) ?? 1) + 1);
  }

  const rows: BatchRow[] = uniqueHosts.map((host, i) => ({
    rowNumber: i + 1,
    rawDomain: host,
    host,
    isInvalid: false,
    isDuplicate: false,
    duplicateCount: dupCounts.get(host) ?? 1,
    extraColumns: { Account_ID: `A-${i + 1}` },
  }));

  for (let d = 0; d < duplicateRows; d++) {
    const dupHost = uniqueHosts[d % uniqueHosts.length];
    rows.push({
      rowNumber: uniqueCount + d + 1,
      rawDomain: dupHost,
      host: dupHost,
      isInvalid: false,
      isDuplicate: true,
      duplicateCount: dupCounts.get(dupHost) ?? 2,
      extraColumns: { Account_ID: `DUP-${d + 1}` },
    });
  }

  const results: Record<string, DomainScanResult> = {};
  for (const host of uniqueHosts.slice(0, scannedCount)) {
    results[host] = {
      host,
      normalizedHost: host,
      status: 'Match',
      latencyMs: 24,
      resolverUsed: 'cloudflare-dns.com',
      dmarcPolicy: 'p=reject',
      hasSpf: true,
      groupedSignals: [
        {
          name: 'Google Workspace',
          category: 'workspace',
          highestConfidence: 'high',
          recordTypes: ['MX'],
          bestExcerpt: 'aspmx.l.google.com',
          matchCount: 1,
          excerpts: ['aspmx.l.google.com'],
          isSelfVerification: false,
          isPolicy: false,
        },
      ],
      rawSignals: [],
      failedSources: [],
      checkedUtc: '2027-01-01T00:00:00.000Z',
    };
  }

  const deferredHosts = uniqueHosts.slice(scannedCount);
  const sheet: ParsedSheet = {
    sourceName: 'crm-accounts.csv',
    headers: ['Account_ID', 'Website'],
    domainColumn: 'Website',
    rows,
    uniqueHosts,
    totalRows: rows.length,
    duplicateRows,
    invalidRows: 0,
    error: null,
  };

  return { sheet, results, deferredHosts };
}

describe('BT1: packCopy remaining free runs and whole-list paid comparison', () => {
  it('computes remaining free runs from deferredCount (not uniqueCount) for 11, 37, 250, and 251', () => {
    // 11 unique total, 1 deferred -> 1 free run (singular), 1 paid run covers all 11
    const lead11 = formatWorkbenchPackLead(11, 1, FREE_ROWS, PACK_ROWS);
    expect(lead11).toContain('1 unscanned unique domain');
    expect(lead11).toContain('1 free run');
    expect(lead11).not.toContain('1 free runs');
    expect(lead11).not.toContain('2 free runs');
    expect(lead11).toContain('all 11 unique domains in 1 paid run');
    expect(formatWorkbenchPackHeadline(11, 1, false, PACK_ROWS)).toBe(
      'Finish all 11 unique domains in 1 paid run'
    );

    // 37 unique total, 27 deferred -> 3 free runs (NOT 4), 1 paid run covers all 37
    const lead37 = formatWorkbenchPackLead(37, 27, FREE_ROWS, PACK_ROWS);
    expect(lead37).toContain('27 unscanned unique domains');
    expect(lead37).toContain('3 free runs');
    expect(lead37).not.toContain('4 free runs');
    expect(lead37).toContain('all 37 unique domains in 1 paid run');

    // 250 unique total, 240 deferred -> 24 free runs (NOT 25), 1 paid run covers all 250
    const lead250 = formatWorkbenchPackLead(250, 240, FREE_ROWS, PACK_ROWS);
    expect(lead250).toContain('240 unscanned unique domains');
    expect(lead250).toContain('24 free runs');
    expect(lead250).not.toContain('25 free runs');
    expect(lead250).toContain('all 250 unique domains in 1 paid run');

    // 251 unique total, 241 deferred -> 25 free runs (NOT 26), explicit 1 remaining, never claims all
    const lead251 = formatWorkbenchPackLead(251, 241, FREE_ROWS, PACK_ROWS);
    expect(lead251).toContain('241 unscanned unique domains');
    expect(lead251).toContain('25 free runs');
    expect(lead251).not.toContain('26 free runs');
    expect(lead251).toContain('251 unique domains');
    expect(lead251).toContain('250 unique domains');
    expect(lead251).toContain('1 remaining');
    expect(lead251).not.toContain('all 251');
    expect(lead251).not.toContain('all 250');
  });

  it('steps down 3 -> 2 -> 1 -> done for a 37-domain batch and stops claiming remaining work at 0 deferred', () => {
    expect(formatWorkbenchPackLead(37, 27, FREE_ROWS, PACK_ROWS)).toContain('3 free runs');
    expect(formatWorkbenchPackLead(37, 17, FREE_ROWS, PACK_ROWS)).toContain('2 free runs');

    const step1 = formatWorkbenchPackLead(37, 7, FREE_ROWS, PACK_ROWS);
    expect(step1).toContain('7 unscanned unique domains');
    expect(step1).toContain('1 free run');
    expect(step1).not.toContain('1 free runs');

    const doneLead = formatWorkbenchPackLead(37, 0, FREE_ROWS, PACK_ROWS);
    expect(doneLead).not.toContain('unscanned');
    expect(doneLead).not.toContain('remaining');
    expect(doneLead).toContain('25 free runs');
    expect(doneLead).toContain('1 paid run');
    expect(formatWorkbenchPackHeadline(37, 0, false, PACK_ROWS)).not.toContain('Finish all');
  });
});

describe('BT1: IntelligenceWorkbench renders accurate deferred counts, duplicates, Scan Next, and billing gate', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    billingMock.mockReturnValue(makeBilling());
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.clearAllMocks();
  });

  it('updates deferred free runs 3 -> 2 -> 1 -> done on 37 unique hosts (40 rows incl. 3 duplicates)', async () => {
    const onScanNextSlice = vi.fn();
    const onViewPack = vi.fn();
    const onExportCsv = vi.fn();

    const renderStep = async (scannedCount: number) => {
      const batch = buildSyntheticBatch(37, scannedCount, 3);
      await act(async () => {
        root.render(
          createElement(IntelligenceWorkbench, {
            rows: batch.sheet.rows,
            results: batch.results,
            sheet: batch.sheet,
            isSnapshot: false,
            isSample: false,
            isScanning: false,
            deferredHosts: batch.deferredHosts,
            onOpenBrief: vi.fn(),
            onExportCsv,
            onViewPack,
            onScanNextSlice,
          })
        );
      });
    };

    // After first 10 unique hosts (27 deferred -> 3 free runs)
    await renderStep(10);
    expect(container.textContent).toContain('3 free runs');
    expect(container.textContent).not.toContain('4 free runs');
    expect(container.textContent).toContain('Scan Next 10');
    expect(container.textContent).toContain('Download free CSV (40 rows)');

    // After second 10 unique hosts (17 deferred -> 2 free runs)
    await renderStep(20);
    expect(container.textContent).toContain('2 free runs');
    expect(container.textContent).toContain('Scan Next 10');

    // After third 10 unique hosts (7 deferred -> 1 free run singular)
    await renderStep(30);
    expect(container.textContent).toContain('1 free run');
    expect(container.textContent).not.toContain('1 free runs');
    expect(container.textContent).toContain('Scan Next 7');

    // After final 7 unique hosts (0 deferred -> no remaining work, Scan Next hidden)
    await renderStep(37);
    expect(container.textContent).not.toContain('Scan Next');
    expect(container.textContent).not.toContain('unscanned');
    expect(container.textContent).not.toContain('deferred in this batch');
  }, 15_000);

  it('handles singular 1 deferred host (11 unique, 12 total rows incl. 1 dup) and hides pack upgrade when credits > 0', async () => {
    const batch = buildSyntheticBatch(11, 10, 1);

    await act(async () => {
      root.render(
        createElement(IntelligenceWorkbench, {
          rows: batch.sheet.rows,
          results: batch.results,
          sheet: batch.sheet,
          isSnapshot: false,
          isSample: false,
          isScanning: false,
          deferredHosts: batch.deferredHosts,
          onOpenBrief: vi.fn(),
          onExportCsv: vi.fn(),
          onViewPack: vi.fn(),
          onScanNextSlice: vi.fn(),
        })
      );
    });

    expect(container.textContent).toContain('1 additional unique host deferred');
    expect(container.textContent).toContain('1 free run');
    expect(container.textContent).not.toContain('1 free runs');
    expect(container.textContent).toContain('Scan Next 1');
    expect(container.querySelector('.wb-pack-strip')).not.toBeNull();

    // When user already holds credits, pack upgrade strip & button must stay gated off
    billingMock.mockReturnValue(makeBilling({ credits: 4 }));
    await act(async () => {
      root.render(
        createElement(IntelligenceWorkbench, {
          rows: batch.sheet.rows,
          results: batch.results,
          sheet: batch.sheet,
          isSnapshot: false,
          isSample: false,
          isScanning: false,
          deferredHosts: batch.deferredHosts,
          onOpenBrief: vi.fn(),
          onExportCsv: vi.fn(),
          onViewPack: vi.fn(),
          onScanNextSlice: vi.fn(),
        })
      );
    });

    expect(container.querySelector('.wb-pack-strip')).toBeNull();
    expect(container.textContent).toContain('Scan Next 1');
  }, 15_000);

  it('renders accurate remaining free runs and paid-batch comparisons for 250 (240 deferred) and 251 (241 deferred)', async () => {
    const batch250 = buildSyntheticBatch(250, 10, 4);
    await act(async () => {
      root.render(
        createElement(IntelligenceWorkbench, {
          rows: batch250.sheet.rows,
          results: batch250.results,
          sheet: batch250.sheet,
          isSnapshot: false,
          isSample: false,
          isScanning: false,
          deferredHosts: batch250.deferredHosts,
          onOpenBrief: vi.fn(),
          onExportCsv: vi.fn(),
          onViewPack: vi.fn(),
          onScanNextSlice: vi.fn(),
        })
      );
    });

    expect(container.textContent).toContain('240 additional unique hosts deferred');
    expect(container.textContent).toContain('24 free runs');
    expect(container.textContent).not.toContain('25 free runs');
    expect(container.textContent).toContain('Finish all 250 unique domains in 1 paid run');
    expect(container.textContent).toContain('Download free CSV (254 rows)');

    const batch251 = buildSyntheticBatch(251, 10, 2);
    await act(async () => {
      root.render(
        createElement(IntelligenceWorkbench, {
          rows: batch251.sheet.rows,
          results: batch251.results,
          sheet: batch251.sheet,
          isSnapshot: false,
          isSample: false,
          isScanning: false,
          deferredHosts: batch251.deferredHosts,
          onOpenBrief: vi.fn(),
          onExportCsv: vi.fn(),
          onViewPack: vi.fn(),
          onScanNextSlice: vi.fn(),
        })
      );
    });

    expect(container.textContent).toContain('241 additional unique hosts deferred');
    expect(container.textContent).toContain('25 free runs');
    expect(container.textContent).not.toContain('26 free runs');
    expect(container.textContent).toContain('Resolve 250 of 251 unique domains in 1 paid run (1 remaining)');
    expect(container.textContent).not.toContain('Finish all');
    expect(container.textContent).not.toContain('all 251');
  }, 15_000);

  it('HLO-1270: renders 120-account sample accounting strip and 3-tier Deliverable Preview without fabricating deferred vendors', async () => {
    const sampleSheet = buildRevopsSample120Sheet();
    const firstTen = sampleSheet.uniqueHosts.slice(0, 10);
    const deferredHosts = sampleSheet.uniqueHosts.slice(10);
    const results: Record<string, DomainScanResult> = {};
    firstTen.forEach((host) => {
      results[host] = {
        host,
        normalizedHost: host,
        status: 'Match',
        latencyMs: 24,
        resolverUsed: 'cloudflare-dns.com',
        dmarcPolicy: 'p=reject',
        hasSpf: true,
        groupedSignals: [
          {
            name: 'Google Workspace',
            category: 'workspace',
            highestConfidence: 'high',
            recordTypes: ['MX'],
            bestExcerpt: 'aspmx.l.google.com',
            matchCount: 1,
            excerpts: ['aspmx.l.google.com'],
            isSelfVerification: false,
            isPolicy: false,
          },
        ],
        rawSignals: [],
        failedSources: [],
        checkedUtc: '2027-01-01T00:00:00.000Z',
      };
    });

    const onViewPack = vi.fn();
    const onScanNextSlice = vi.fn();

    await act(async () => {
      root.render(
        createElement(IntelligenceWorkbench, {
          rows: sampleSheet.rows,
          results,
          sheet: sampleSheet,
          isSnapshot: false,
          isSample: false,
          isSample120: true,
          isScanning: false,
          deferredHosts,
          onOpenBrief: vi.fn(),
          onExportCsv: vi.fn(),
          onViewPack,
          onScanNextSlice,
        })
      );
    });

    const accounting = container.querySelector('[data-testid="sample-120-accounting"]');
    expect(accounting).not.toBeNull();
    expect(accounting?.textContent).toContain('SAMPLE · Synthetic CRM IDs');
    expect(accounting?.textContent).toContain(
      '105 unique domains (15 duplicates deduped free) · 10 resolved live · 95 remaining = 10 more free rounds vs. 1 credit in CSV Pack ($29 once).'
    );

    const preview = container.querySelector('[data-testid="executive-deliverable-preview"]');
    expect(preview).not.toBeNull();
    expect(preview?.textContent).toContain('DNS-Only Blind-Spot Signals');
    expect(preview?.textContent).toContain('Mail-Auth Spoofing Risk');
    expect(preview?.textContent).toContain('SPF RFC 7208 Overflow');
    expect(preview?.textContent).toContain('Verified Vendors Detected');
    expect(preview?.textContent).toContain('Download Free 10-Domain CSV');
    expect(preview?.textContent).toContain('Export 16:9 QBR PNG');
    expect(preview?.textContent).toContain('Replace with your own CSV anytime — credits apply to your real lists.');
    expect(preview?.textContent).toContain('Review CSV Pack — $29 once (5 × 250 domains)');
    expect(preview?.textContent).toContain('Scan the next 10 domains free');

    const deferredPreview = container.querySelector('[data-testid="deliverable-deferred-preview"]');
    expect(deferredPreview).not.toBeNull();
    const deferredRows = deferredPreview!.querySelectorAll('tbody tr');
    expect(deferredRows).toHaveLength(4);
    for (const tr of deferredRows) {
      expect(tr.textContent).toContain('Pending batch run');
      expect(tr.textContent).not.toContain('Cloudflare');
      expect(tr.textContent).not.toContain('Google Workspace');
    }
  }, 15_000);
});
