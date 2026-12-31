import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { FREE_ROWS, PACK_ROWS } from '../credits';
import { PricingPage } from '../pages/PricingPage';
import { buildExportCsv } from './csvParser';
import { getIndustryDemoBatch } from './industryDemos';
import {
  confirmSampleReplacement,
  createDemoRequestGate,
  createIndustryDemosLoader,
  hasCustomBatchWork,
} from './industryDemoFlow';
import {
  canShowPackUpgrade,
  formatPackLimitCopy,
  formatWorkbenchPackHeadline,
  formatWorkbenchPackLead,
} from './packCopy';
import { VERIFIED_SNAPSHOT_HOSTS } from './verifiedSnapshot';

describe('P1-1: edit-state batch protection and stale-request invalidation', () => {
  const defaultSample = VERIFIED_SNAPSHOT_HOSTS.join('\n');

  it('allows 1-click demo switching from untouched default sample, untouched demo, or empty batch', () => {
    expect(
      hasCustomBatchWork({
        domainsText: defaultSample,
        hasUploadedSheet: false,
        hasResults: true,
        isSampleSnapshot: true,
        isUntouchedSample: true,
        sampleBaselineText: defaultSample,
      })
    ).toBe(false);

    const aiDemo = getIndustryDemoBatch('ai-saas-10');
    expect(
      hasCustomBatchWork({
        domainsText: aiDemo.domainsText,
        hasUploadedSheet: true,
        hasResults: true,
        isSampleSnapshot: true,
        isUntouchedSample: true,
        sampleBaselineText: aiDemo.domainsText,
      })
    ).toBe(false);

    expect(
      hasCustomBatchWork({
        domainsText: '',
        hasUploadedSheet: false,
        hasResults: false,
        isSampleSnapshot: false,
        isUntouchedSample: false,
        sampleBaselineText: null,
      })
    ).toBe(false);

    // Clearing the textarea while only the sample snapshot is displayed has no custom list to lose.
    expect(
      hasCustomBatchWork({
        domainsText: '   \n  ',
        hasUploadedSheet: false,
        hasResults: true,
        isSampleSnapshot: true,
        isUntouchedSample: false,
        sampleBaselineText: null,
      })
    ).toBe(false);
  });

  it('requires confirmation when user edits textarea even while sample snapshot results remain shown', () => {
    expect(
      hasCustomBatchWork({
        domainsText: 'acme.com\nmycorp.io',
        hasUploadedSheet: false,
        hasResults: true,
        isSampleSnapshot: true,
        isUntouchedSample: false,
        sampleBaselineText: null,
      })
    ).toBe(true);

    // Defensive check even if untouched flag has not flipped yet.
    expect(
      hasCustomBatchWork({
        domainsText: `${defaultSample}\nacme.com`,
        hasUploadedSheet: false,
        hasResults: true,
        isSampleSnapshot: true,
        isUntouchedSample: true,
        sampleBaselineText: defaultSample,
      })
    ).toBe(true);
  });

  it('requires confirmation for uploaded CSVs, remapped columns, and live scan results', () => {
    expect(
      hasCustomBatchWork({
        domainsText: defaultSample,
        hasUploadedSheet: true,
        hasResults: false,
        isSampleSnapshot: false,
        isUntouchedSample: false,
        sampleBaselineText: null,
      })
    ).toBe(true);

    expect(
      hasCustomBatchWork({
        domainsText: '',
        hasUploadedSheet: false,
        hasResults: true,
        isSampleSnapshot: false,
        isUntouchedSample: false,
        sampleBaselineText: null,
      })
    ).toBe(true);
  });

  it('invalidates in-flight demo requests on subsequent edit, upload, reset, or newer demo', () => {
    const gate = createDemoRequestGate();
    const firstDemo = gate.next();
    expect(gate.isCurrent(firstDemo)).toBe(true);

    // Subsequent edit or reset invalidates firstDemo
    gate.invalidate();
    expect(gate.isCurrent(firstDemo)).toBe(false);

    // Newer demo request supersedes previous one
    const secondDemo = gate.next();
    const thirdDemo = gate.next();
    expect(gate.isCurrent(secondDemo)).toBe(false);
    expect(gate.isCurrent(thirdDemo)).toBe(true);
  });

  it('confirmSampleReplacement allows 1-click loads without custom work, prompts on custom edits/uploads, and blocks while busy', () => {
    const confirmSpy = vi.fn().mockReturnValue(false);

    // Untouched default 5-domain snapshot -> 1-click allowed without prompting
    expect(
      confirmSampleReplacement({
        busy: false,
        protection: {
          domainsText: defaultSample,
          hasUploadedSheet: false,
          hasResults: true,
          isSampleSnapshot: true,
          isUntouchedSample: true,
          sampleBaselineText: defaultSample,
        },
        confirmMessage: 'Replace the current batch with the 4-row CRM sample CSV?',
        confirm: confirmSpy,
      })
    ).toBe(true);
    expect(confirmSpy).not.toHaveBeenCalled();

    // Empty / reset batch -> 1-click allowed without prompting
    expect(
      confirmSampleReplacement({
        busy: false,
        protection: {
          domainsText: '',
          hasUploadedSheet: false,
          hasResults: false,
          isSampleSnapshot: false,
          isUntouchedSample: false,
          sampleBaselineText: null,
        },
        confirmMessage: 'Replace the current batch with the 4-row CRM sample CSV?',
        confirm: confirmSpy,
      })
    ).toBe(true);
    expect(confirmSpy).not.toHaveBeenCalled();

    // Manual edit -> cancel returns false
    expect(
      confirmSampleReplacement({
        busy: false,
        protection: {
          domainsText: 'acme.example\nglobex.example',
          hasUploadedSheet: false,
          hasResults: true,
          isSampleSnapshot: true,
          isUntouchedSample: false,
          sampleBaselineText: null,
        },
        confirmMessage: 'Replace the current batch with the 4-row CRM sample CSV?',
        confirm: confirmSpy,
      })
    ).toBe(false);
    expect(confirmSpy).toHaveBeenCalledTimes(1);

    // Uploaded CSV with Account ID & remapped column -> confirm returns true
    confirmSpy.mockReturnValueOnce(true);
    expect(
      confirmSampleReplacement({
        busy: false,
        protection: {
          domainsText: 'northstar.example',
          hasUploadedSheet: true,
          hasResults: false,
          isSampleSnapshot: false,
          isUntouchedSample: false,
          sampleBaselineText: null,
        },
        confirmMessage: 'Replace the current batch with the 4-row CRM sample CSV?',
        confirm: confirmSpy,
      })
    ).toBe(true);
    expect(confirmSpy).toHaveBeenCalledTimes(2);

    // Active scan or credit operation -> blocked without prompting
    expect(
      confirmSampleReplacement({
        busy: true,
        protection: {
          domainsText: defaultSample,
          hasUploadedSheet: false,
          hasResults: true,
          isSampleSnapshot: true,
          isUntouchedSample: true,
          sampleBaselineText: defaultSample,
        },
        confirmMessage: 'Replace the current batch with the 4-row CRM sample CSV?',
        confirm: confirmSpy,
      })
    ).toBe(false);
    expect(
      confirmSampleReplacement({
        busy: false,
        checkingCredit: true,
        protection: {
          domainsText: '',
          hasUploadedSheet: false,
          hasResults: false,
          isSampleSnapshot: false,
          isUntouchedSample: false,
          sampleBaselineText: null,
        },
        confirmMessage: 'Replace the current batch with the 4-row CRM sample CSV?',
        confirm: confirmSpy,
      })
    ).toBe(false);
    expect(confirmSpy).toHaveBeenCalledTimes(2);
  });
});

describe('P1-2: industry demo module failure recovery and CSV download readiness', () => {
  it('retries via cache-busted same-origin URL after initial dynamic import failure and recovers full CSV export', async () => {
    const chunkUrl = 'https://bulktechstack.com/assets/industryDemos-HASH.js';
    const importDefault = vi.fn().mockRejectedValueOnce(
      new TypeError(`Failed to fetch dynamically imported module: ${chunkUrl}`)
    );
    const probeUrl = vi
      .fn()
      .mockResolvedValueOnce(false) // still offline on attempt 2
      .mockResolvedValueOnce(true); // recovered on attempt 3
    const importByUrl = vi.fn().mockResolvedValue({ getIndustryDemoBatch });

    const loader = createIndustryDemosLoader({
      importDefault,
      importByUrl,
      probeUrl,
      discoverChunkUrl: (err) => (err instanceof Error && err.message.includes(chunkUrl) ? chunkUrl : null),
      now: () => 1700000000000,
    });

    // Attempt 1 fails cleanly
    await expect(loader.load()).rejects.toThrow('Failed to fetch dynamically imported module');
    expect(importDefault).toHaveBeenCalledTimes(1);
    expect(importByUrl).not.toHaveBeenCalled();

    // Attempt 2 while outage persists fails honestly without calling importByUrl
    await expect(loader.load()).rejects.toThrow('Failed to fetch dynamically imported module');
    expect(probeUrl).toHaveBeenCalledTimes(1);
    expect(importByUrl).not.toHaveBeenCalled();

    // Attempt 3 after network recovery busts negative module cache and loads real demo + CSV
    const mod = await loader.load();
    expect(probeUrl).toHaveBeenCalledTimes(2);
    expect(importByUrl).toHaveBeenCalledTimes(1);
    expect(importByUrl.mock.calls[0][0]).toBe(`${chunkUrl}?retry=1-1700000000000`);

    const demo = mod.getIndustryDemoBatch('ai-saas-10');
    const csv = buildExportCsv(demo.csvSheet, new Map(Object.entries(demo.results)), {
      includeBom: true,
    });
    expect(csv.startsWith('\uFEFFRow,')).toBe(true);
    expect(csv.trim().split(/\r?\n/)).toHaveLength(FREE_ROWS + 1);

    // Subsequent calls use cached module without re-fetching
    const cached = await loader.load();
    expect(cached).toBe(mod);
    expect(importByUrl).toHaveBeenCalledTimes(1);
  });

  it('deduplicates concurrent in-flight loads', async () => {
    let resolveLoad!: (value: { getIndustryDemoBatch: typeof getIndustryDemoBatch }) => void;
    const importDefault = vi.fn(
      () =>
        new Promise<{ getIndustryDemoBatch: typeof getIndustryDemoBatch }>((resolve) => {
          resolveLoad = resolve;
        })
    );
    const loader = createIndustryDemosLoader({ importDefault });
    const p1 = loader.load();
    const p2 = loader.load();
    expect(importDefault).toHaveBeenCalledTimes(1);
    resolveLoad({ getIndustryDemoBatch });
    const [m1, m2] = await Promise.all([p1, p2]);
    expect(m1).toBe(m2);
  });
});

describe('P1-3 & P2-1: accurate 25-vs-1 pricing copy and 251-host remainder disclosure', () => {
  it('renders PricingPage comparison as 25 free runs vs 1 paid run with 1 upload and 1 unified export', () => {
    const html = renderToStaticMarkup(
      createElement(PricingPage, {
        onNavigate: () => {},
        onLaunchIndustryDemo: () => {},
      })
    );

    expect(html).toContain('250 unique domains');
    expect(html).toContain('25 free runs vs. 1 paid run');
    expect(html).toContain('1 upload and 1 unified CSV export');
    expect(html).not.toContain('1 upload vs. 25 slices');
    expect(html).not.toContain('ten-row files');
    expect(html).not.toContain('manually stitching');
  });

  it('explicitly discloses 1 remaining for 251 unique domains across InputDock and Workbench copy', () => {
    const copy250 = formatPackLimitCopy(PACK_ROWS, FREE_ROWS, PACK_ROWS);
    expect(copy250).toContain('25 free runs');
    expect(copy250).toContain('1 upload, 1 unified export');
    expect(copy250).toContain('resolve all 250 unique domains in 1 paid run');

    const copy251 = formatPackLimitCopy(PACK_ROWS + 1, FREE_ROWS, PACK_ROWS);
    expect(copy251).toContain('26 free runs');
    expect(copy251).toContain('1 upload, 1 unified export');
    expect(copy251).toContain('resolve 250 unique domains in 1 paid run');
    expect(copy251).toContain('1 remaining');
    expect(copy251).not.toContain('all 250');
    expect(copy251).not.toContain('all 251');

    const wbHeading251 = formatWorkbenchPackHeadline(251, 241, false, PACK_ROWS);
    expect(wbHeading251).toBe('Resolve 250 of 251 unique domains in 1 paid run (1 remaining)');
    expect(wbHeading251).not.toContain('Finish all');

    const wbLead251 = formatWorkbenchPackLead(251, 241, FREE_ROWS, PACK_ROWS);
    expect(wbLead251).toContain('1 upload');
    expect(wbLead251).toContain('1 unified CSV export');
    expect(wbLead251).toContain('251 unique domains');
    expect(wbLead251).toContain('250 unique domains');
    expect(wbLead251).toContain('1 remaining');

    const wbHeading250 = formatWorkbenchPackHeadline(250, 240, false, PACK_ROWS);
    expect(wbHeading250).toBe('Finish all 250 unique domains in 1 paid run');

    const wbLeadDefault = formatWorkbenchPackLead(10, 0, FREE_ROWS, PACK_ROWS);
    expect(wbLeadDefault).toContain('25 free runs');
    expect(wbLeadDefault).toContain('1 paid run');
    expect(wbLeadDefault).toContain('1 upload');
    expect(wbLeadDefault).toContain('1 unified CSV export');
  });
});

describe('P2-2: upgrade cards require confirmed 0-credit balance', () => {
  const baseLoadedZero = {
    phase: 'loaded' as const,
    ready: true,
    products: ['csv'] as const,
    credits: 0,
    opening: false,
    returning: false,
  };

  it('shows upgrade prompts only when phase is loaded, checkout is ready, and credits are confirmed 0', () => {
    expect(canShowPackUpgrade(baseLoadedZero)).toBe(true);
  });

  it('hides upgrade prompts while loading, failed, pending payment, checkout unavailable, or holding credits', () => {
    expect(canShowPackUpgrade({ ...baseLoadedZero, phase: 'loading' })).toBe(false);
    expect(canShowPackUpgrade({ ...baseLoadedZero, phase: 'failed' })).toBe(false);
    expect(canShowPackUpgrade({ ...baseLoadedZero, credits: 5 })).toBe(false);
    expect(canShowPackUpgrade({ ...baseLoadedZero, credits: 1 })).toBe(false);
    expect(canShowPackUpgrade({ ...baseLoadedZero, ready: false })).toBe(false);
    expect(canShowPackUpgrade({ ...baseLoadedZero, products: [] })).toBe(false);
    expect(canShowPackUpgrade({ ...baseLoadedZero, opening: true })).toBe(false);
    expect(canShowPackUpgrade({ ...baseLoadedZero, returning: true })).toBe(false);
    expect(canShowPackUpgrade({ ...baseLoadedZero, receiptStatus: 'unknown' })).toBe(false);
  });
});
