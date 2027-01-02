// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { useBilling } from '../../billing';
import type {
  BatchRow,
  DomainScanResult,
  ParsedSheet,
  WatchlistEntry,
  WatchlistState,
} from '../../engine/types';
import { clearWatchlist, loadWatchlistState, MAX_WATCHLIST_HOSTS } from '../../engine/watchlistStore';
import * as watchlistCalendar from '../../engine/watchlistCalendar';

type BillingState = ReturnType<typeof useBilling>;
const billingMock = vi.fn<() => BillingState>();

vi.mock('../../billing', () => ({
  useBilling: () => billingMock(),
  checkout: vi.fn(),
}));

import { IntelligenceWorkbench } from '../IntelligenceWorkbench';
import { WatchlistView } from './WatchlistView';
import { RejoinDiffView } from './RejoinDiffView';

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

function makeBatch(count: number, scannedCount = count): {
  sheet: ParsedSheet;
  results: Record<string, DomainScanResult>;
  deferredHosts: string[];
} {
  const uniqueHosts = Array.from({ length: count }, (_, i) => `acct-${i + 1}.example.com`);
  const rows: BatchRow[] = uniqueHosts.map((host, i) => ({
    rowNumber: i + 1,
    rawDomain: host,
    host,
    isInvalid: false,
    isDuplicate: false,
    duplicateCount: 1,
    extraColumns: { Account_ID: `SFDC-${String(i + 1).padStart(3, '0')}` },
  }));
  const results: Record<string, DomainScanResult> = {};
  for (const host of uniqueHosts.slice(0, scannedCount)) {
    results[host] = {
      host,
      normalizedHost: host,
      status: 'Match',
      latencyMs: 22,
      resolverUsed: 'dns.google',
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
      checkedUtc: '2027-01-02T00:00:00.000Z',
    };
  }
  return {
    sheet: {
      sourceName: 'territory.csv',
      headers: ['Account_ID', 'Domain'],
      domainColumn: 'Domain',
      rows,
      uniqueHosts,
      totalRows: rows.length,
      duplicateRows: 0,
      invalidRows: 0,
      error: null,
    },
    results,
    deferredHosts: uniqueHosts.slice(scannedCount),
  };
}

function makeWatchlistState(entryCount: number): WatchlistState {
  const entries: WatchlistEntry[] = Array.from({ length: entryCount }, (_, i) => ({
    host: `watched-${i + 1}.example.com`,
    addedUtc: '2027-01-02T00:00:00.000Z',
    lastCheckedUtc: '2027-01-02T00:00:00.000Z',
    lastCheckedLabel: '2027-01-02 00:00 UTC',
    lastStatus: 'Match',
    dmarcPolicy: 'p=reject',
    hasSpf: true,
    spfStatus: 'safe',
    subProbed: false,
    vendors: {},
  }));
  return { version: 3, entries, events: [] };
}

describe('HLO-1271: Post-scan Watchlist Pin + .ics + >10 Watchlist & RejoinDiff $29 Bridges', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    billingMock.mockReturnValue(makeBilling());
    clearWatchlist();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    clearWatchlist();
    vi.restoreAllMocks();
  });

  it('pins 10 scanned hosts on click, reveals .wb-pin-confirm-strip only after gesture, and triggers local .ics', async () => {
    const icsSpy = vi
      .spyOn(watchlistCalendar, 'downloadWatchlistResweepIcs')
      .mockReturnValue(true);
    const batch = makeBatch(10, 10);

    await act(async () => {
      root.render(
        createElement(IntelligenceWorkbench, {
          rows: batch.sheet.rows,
          results: batch.results,
          sheet: batch.sheet,
          isScanning: false,
          deferredHosts: [],
          onOpenBrief: vi.fn(),
        })
      );
    });

    // Confirmation strip MUST NOT render on initial load (CLS = 0)
    expect(container.querySelector('[data-testid="pin-confirm-strip"]')).toBeNull();

    const pinBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="pin-batch-watchlist-btn"]'
    );
    expect(pinBtn).not.toBeNull();
    expect(pinBtn?.textContent).toContain(
      'Track Stack Changes (Pin these 10 to local Watchlist)'
    );

    await act(async () => {
      pinBtn!.click();
    });

    // Persisted atomically to local Watchlist
    expect(loadWatchlistState().entries).toHaveLength(10);

    // Strip expanded with honest local copy and .ics button
    const strip = container.querySelector('[data-testid="pin-confirm-strip"]');
    expect(strip).not.toBeNull();
    expect(strip?.textContent).toContain('Pinned 10 accounts to local Watchlist');
    expect(strip?.textContent).toContain('10/50');
    expect(strip?.textContent).toContain('no account, no cloud crawler, no alert emails');

    const icsBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="pin-confirm-ics-btn"]'
    );
    expect(icsBtn?.textContent).toContain('Add 30-Day Re-Sweep Reminder (.ics)');

    await act(async () => {
      icsBtn!.click();
    });
    expect(icsSpy).toHaveBeenCalledWith(10);
    expect(icsBtn?.textContent).toContain('Reminder .ics downloaded');
  }, 15_000);

  it('handles 50/50 Watchlist cap cleanly without evicting existing entries', async () => {
    const full = makeWatchlistState(MAX_WATCHLIST_HOSTS);
    window.localStorage.setItem('bts_watchlist_v3', JSON.stringify(full));

    const batch = makeBatch(3, 3);
    await act(async () => {
      root.render(
        createElement(IntelligenceWorkbench, {
          rows: batch.sheet.rows,
          results: batch.results,
          sheet: batch.sheet,
          isScanning: false,
          deferredHosts: [],
          onOpenBrief: vi.fn(),
        })
      );
    });

    const pinBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="pin-batch-watchlist-btn"]'
    );
    await act(async () => {
      pinBtn!.click();
    });

    expect(loadWatchlistState().entries).toHaveLength(50);
    expect(loadWatchlistState().entries[0].host).toBe('watched-1.example.com');
    const strip = container.querySelector('[data-testid="pin-confirm-strip"]');
    expect(strip?.textContent).toContain(
      'Local Watchlist is full (50/50 hosts). Remove older entries in Watchlist to pin new accounts.'
    );
  });

  it('gates WatchlistView >10 $29 re-sweep bridge strictly via canShowPackUpgrade and never blocks free actions', async () => {
    const onViewPack = vi.fn();
    const onResweepWatchlist = vi.fn();
    const icsSpy = vi
      .spyOn(watchlistCalendar, 'downloadWatchlistResweepIcs')
      .mockReturnValue(true);

    // 1. <=10 watched accounts -> bridge hidden
    await act(async () => {
      root.render(
        createElement(WatchlistView, {
          watchlistState: makeWatchlistState(10),
          rows: [],
          results: {},
          isScanning: false,
          inspectedHost: null,
          onInspectHost: vi.fn(),
          onPinHosts: vi.fn(),
          onRemoveHost: vi.fn(),
          onResweepWatchlist,
          onAcknowledgeDrift: vi.fn(),
          onViewPack,
        })
      );
    });
    expect(container.querySelector('[data-testid="watchlist-resweep-bridge"]')).toBeNull();
    expect(container.querySelector('[data-testid="watchlist-ics-btn"]')).not.toBeNull();

    // 2. 24 watched accounts & credits=0 -> bridge visible with 3 rounds + 4 trust items
    await act(async () => {
      root.render(
        createElement(WatchlistView, {
          watchlistState: makeWatchlistState(24),
          rows: [],
          results: {},
          isScanning: false,
          inspectedHost: null,
          onInspectHost: vi.fn(),
          onPinHosts: vi.fn(),
          onRemoveHost: vi.fn(),
          onResweepWatchlist,
          onAcknowledgeDrift: vi.fn(),
          onViewPack,
        })
      );
    });

    const bridge = container.querySelector('[data-testid="watchlist-resweep-bridge"]');
    expect(bridge).not.toBeNull();
    expect(bridge?.textContent).toContain(
      'Monitoring 24 target accounts for vendor churn or DMARC breaks? Free re-sweeps 10 at a time (3 rounds). Re-sweep up to 250 accounts in 1 click with CSV Pack — $29 once (5 batches, never expire).'
    );
    expect(bridge?.textContent).toContain('Review CSV Pack — $29 once (5 × 250 domains)');
    expect(bridge?.textContent).toContain('Re-sweep next 10 free');
    expect(bridge?.textContent).toContain('Preview 120-row sample');
    expect(bridge?.textContent).toContain('Zero server storage');

    // Clicking primary CTA & free fallback work cleanly
    const buyBtn = Array.from(bridge!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Review CSV Pack')
    )!;
    const freeBtn = Array.from(bridge!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Re-sweep next 10 free')
    )!;
    await act(async () => {
      buyBtn.click();
      freeBtn.click();
    });
    expect(onViewPack).toHaveBeenCalledTimes(1);
    expect(onResweepWatchlist).toHaveBeenCalledWith(
      Array.from({ length: 10 }, (_, i) => `watched-${i + 1}.example.com`)
    );

    // Watchlist header .ics button works too
    const icsBtn = container.querySelector<HTMLButtonElement>('[data-testid="watchlist-ics-btn"]')!;
    await act(async () => {
      icsBtn.click();
    });
    expect(icsSpy).toHaveBeenCalledWith(24);

    // 3. Billing gate blocks bridge when credits > 0, loading, returning, or not ready
    for (const gated of [
      makeBilling({ credits: 2 }),
      makeBilling({ phase: 'loading' }),
      makeBilling({ returning: true }),
      makeBilling({ ready: false }),
    ]) {
      billingMock.mockReturnValue(gated);
      await act(async () => {
        root.render(
          createElement(WatchlistView, {
            watchlistState: makeWatchlistState(24),
            rows: [],
            results: {},
            isScanning: false,
            inspectedHost: null,
            onInspectHost: vi.fn(),
            onPinHosts: vi.fn(),
            onRemoveHost: vi.fn(),
            onResweepWatchlist,
            onAcknowledgeDrift: vi.fn(),
            onViewPack,
          })
        );
      });
      expect(container.querySelector('[data-testid="watchlist-resweep-bridge"]')).toBeNull();
    }
  });

  it('shows RejoinDiffView $29 bridge only when >10 unique hosts (or deferred) and canShowPackUpgrade is true', async () => {
    const smallBatch = makeBatch(10, 10);
    await act(async () => {
      root.render(
        createElement(RejoinDiffView, {
          filteredRows: smallBatch.sheet.rows,
          results: smallBatch.results,
          sheet: smallBatch.sheet,
          scannedCount: 10,
          deferredSet: new Set<string>(),
          isScanning: false,
          hasAnyResults: true,
          extraCsvHeaders: ['Account_ID'],
          inspectedHost: null,
          onInspectHost: vi.fn(),
        })
      );
    });
    expect(container.querySelector('[data-testid="rejoin-resweep-bridge"]')).toBeNull();

    const largeBatch = makeBatch(24, 10);
    const onViewPack = vi.fn();
    const onScanNextSlice = vi.fn();
    await act(async () => {
      root.render(
        createElement(RejoinDiffView, {
          filteredRows: largeBatch.sheet.rows,
          results: largeBatch.results,
          sheet: largeBatch.sheet,
          scannedCount: 10,
          deferredSet: new Set(largeBatch.deferredHosts),
          isScanning: false,
          hasAnyResults: true,
          extraCsvHeaders: ['Account_ID'],
          inspectedHost: null,
          onInspectHost: vi.fn(),
          onViewPack,
          onScanNextSlice,
        })
      );
    });

    const bridge = container.querySelector('[data-testid="rejoin-resweep-bridge"]');
    expect(bridge).not.toBeNull();
    expect(bridge?.textContent).toContain(
      'Comparing 24 target accounts across snapshots? Free re-sweeps 10 at a time (3 rounds). Re-sweep up to 250 accounts in 1 click with CSV Pack — $29 once (5 batches, never expire).'
    );

    const freeBtn = Array.from(bridge!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Re-sweep next 10 free')
    )!;
    await act(async () => {
      freeBtn.click();
    });
    expect(onScanNextSlice).toHaveBeenCalledTimes(1);

    // Gated off when credits > 0
    billingMock.mockReturnValue(makeBilling({ credits: 3 }));
    await act(async () => {
      root.render(
        createElement(RejoinDiffView, {
          filteredRows: largeBatch.sheet.rows,
          results: largeBatch.results,
          sheet: largeBatch.sheet,
          scannedCount: 10,
          deferredSet: new Set(largeBatch.deferredHosts),
          isScanning: false,
          hasAnyResults: true,
          extraCsvHeaders: ['Account_ID'],
          inspectedHost: null,
          onInspectHost: vi.fn(),
          onViewPack,
          onScanNextSlice,
        })
      );
    });
    expect(container.querySelector('[data-testid="rejoin-resweep-bridge"]')).toBeNull();
  });
});
