// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { useBilling } from '../billing';

type BillingState = ReturnType<typeof useBilling>;
const billingMock = vi.fn<() => BillingState>();

vi.mock('../billing', () => ({
  useBilling: () => billingMock(),
  checkout: vi.fn(),
  claimRecovery: vi.fn(async () => ({ ok: false })),
}));

import { CompareArenaPage } from './CompareArenaPage';
import { PricingPage } from './PricingPage';
import BuiltWithPage from './BuiltWithPage';
import { WappalyzerGuide } from '../components/WappalyzerGuide';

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

describe('HLO-1271: WhatRuns comparison, /pricing/ annual benchmark, and ?demo=agency-120 entries', () => {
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

  it('/compare/ renders 6-way table with WhatRuns column, ROI option, and trademark attribution', async () => {
    await act(async () => {
      root.render(
        createElement(CompareArenaPage, {
          focusTab: 'overview',
          onNavigate: vi.fn(),
          onProbeDomain: vi.fn(),
        })
      );
    });

    const headers = Array.from(container.querySelectorAll('.cmp-matrix thead th')).map((th) =>
      th.textContent?.trim()
    );
    expect(headers).toHaveLength(7);
    expect(headers[1]).toBe('BulkTechStack');
    expect(headers[4]).toContain('WhatRuns');
    expect(headers[5]).toContain('RunsOnWhat');

    const tableText = container.querySelector('.cmp-matrix')?.textContent ?? '';
    expect(tableText).toContain(
      'Free Chrome extension inspects active browser tab DOM; no live bulk DoH'
    );
    expect(tableText).toContain(
      'Free single-tab Chrome extension · Paid lead tiers up to Enterprise ($999/mo)'
    );

    const cardsText = container.querySelector('.cmp-cards')?.textContent ?? '';
    expect(cardsText).toContain('WhatRuns:');

    const trademark = container.querySelector('.cmp-trademark-note')?.textContent ?? '';
    expect(trademark).toContain(
      'BuiltWith, Wappalyzer, WhatRuns, RunsOnWhat, and TechnologyChecker are trademarks of their respective owners.'
    );

    expect(container.textContent).toContain('Choose Wappalyzer or WhatRuns Chrome extensions');
  });

  it('/pricing/ renders annual competitor benchmark with WhatRuns and ?demo=agency-120 without forbidden monthly strings', async () => {
    const onNavigate = vi.fn();
    await act(async () => {
      root.render(createElement(PricingPage, { onNavigate }));
    });

    const text = container.textContent ?? '';
    expect(text).not.toContain('/mo');
    expect(text).not.toContain('$99');
    expect(text).not.toContain('$49');
    expect(text).not.toContain('$490');
    expect(text).not.toContain('$990');
    expect(text).not.toContain('$40.83');
    expect(text).not.toContain('$82.50');

    // Original 3-column capability matrix intact
    const matrixHeaders = Array.from(
      container.querySelectorAll('.pricing-matrix thead th')
    ).map((th) => th.textContent?.trim());
    expect(matrixHeaders).toEqual(['Capability', 'Free ($0)', 'CSV Pack ($29 once)']);

    const annualBlock = container.querySelector('[data-testid="pricing-annual-compare"]');
    expect(annualBlock).not.toBeNull();
    expect(annualBlock?.textContent).toContain('WhatRuns');
    expect(annualBlock?.textContent).toContain('Enterprise ~$12,000 / year');
    expect(annualBlock?.textContent).toContain('trademarks of their respective owners');

    expect(text).toContain('Compare annual spend vs BuiltWith, Wappalyzer, WhatRuns & RunsOnWhat');

    const sampleLink = annualBlock?.querySelector<HTMLAnchorElement>(
      'a[href="/csv-tech-stack-checker/?demo=agency-120"]'
    );
    expect(sampleLink).not.toBeNull();
    expect(sampleLink?.textContent?.trim()).toBe('Preview 120-row sample');
    await act(async () => {
      sampleLink!.click();
    });
    expect(onNavigate).toHaveBeenCalledWith('/csv-tech-stack-checker/?demo=agency-120');
  });

  it('/vs-builtwith/ and /wappalyzer-alternative/ preserve H1 and navigate with ?demo=agency-120', async () => {
    const onNavigateBuiltWith = vi.fn();
    await act(async () => {
      root.render(createElement(BuiltWithPage, { onNavigate: onNavigateBuiltWith }));
    });
    expect(container.querySelector('h1')?.textContent?.trim()).toBe('BulkTechStack vs BuiltWith');
    const bwSample = container.querySelector<HTMLAnchorElement>(
      '.bw-actions a[href="/csv-tech-stack-checker/?demo=agency-120"]'
    );
    expect(bwSample).not.toBeNull();
    expect(bwSample?.textContent?.trim()).toBe('Launch 120-account sample');
    await act(async () => {
      bwSample!.click();
    });
    expect(onNavigateBuiltWith).toHaveBeenCalledWith('/csv-tech-stack-checker/?demo=agency-120');

    const onNavigateWap = vi.fn();
    await act(async () => {
      root.render(createElement(WappalyzerGuide, { onNavigate: onNavigateWap }));
    });
    const wapSamples = container.querySelectorAll<HTMLAnchorElement>(
      'a[href="/csv-tech-stack-checker/?demo=agency-120"]'
    );
    expect(wapSamples.length).toBeGreaterThanOrEqual(2);
    await act(async () => {
      wapSamples[0].click();
    });
    expect(onNavigateWap).toHaveBeenCalledWith('/csv-tech-stack-checker/?demo=agency-120');
  });
});
