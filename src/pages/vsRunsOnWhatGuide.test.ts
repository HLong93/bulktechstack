// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { RunsOnWhatGuide, VERIFIABLE_BATCH_CSV } from '../components/RunsOnWhatGuide';
import * as csvParser from '../engine/csvParser';
import { CompareArenaPage, type CompareFocusTab } from './CompareArenaPage';
import { StaticPage } from '../StaticPage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function parseHtml(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((token) => /[a-zA-Z0-9]/.test(token)).length;
}

function extractMainContentWords(html: string): number {
  const doc = parseHtml(html);
  const main = doc.querySelector('main');
  expect(main).not.toBeNull();
  main!.querySelectorAll('script,style,nav,aside,footer,noscript,[hidden]').forEach((node) => node.remove());
  return countWords(main!.textContent ?? '');
}

describe('HLO-1065 /vs-runsonwhat/ long-form B2B comparison guide', () => {
  it('expands /vs-runsonwhat/ static and SPA content to >= 1,000 real B2B words with identical guide markup', () => {
    const staticHtml = renderToStaticMarkup(createElement(StaticPage, { path: '/vs-runsonwhat/' }));
    const spaHtml = renderToStaticMarkup(
      createElement(CompareArenaPage, {
        focusTab: 'runsonwhat',
        onNavigate: vi.fn(),
        onProbeDomain: vi.fn(),
      })
    );

    const staticDoc = parseHtml(staticHtml);
    const spaDoc = parseHtml(spaHtml);

    const staticGuides = staticDoc.querySelectorAll('[data-runsonwhat-guide="true"]');
    const spaGuides = spaDoc.querySelectorAll('[data-runsonwhat-guide="true"]');
    expect(staticGuides).toHaveLength(1);
    expect(spaGuides).toHaveLength(1);
    expect(spaGuides[0].outerHTML).toBe(staticGuides[0].outerHTML);

    // Both standalone guide and static <main> (excluding nav/footer/noscript) exceed 1,000 words
    const guideWords = countWords(staticGuides[0].textContent ?? '');
    const mainWords = extractMainContentWords(staticHtml);
    expect(guideWords).toBeGreaterThanOrEqual(1000);
    expect(mainWords).toBeGreaterThanOrEqual(1000);
  });

  it('includes verifiable CSV input specimen, zero-upload privacy boundary, comparison table, pricing truth, and AI brief/Studio links', () => {
    const html = renderToStaticMarkup(createElement(RunsOnWhatGuide));
    const doc = parseHtml(html);
    const text = (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();

    // Verifiable 6-row / 5-unique-domain batch CSV input specimen
    const pre = doc.querySelector('pre code');
    expect(pre?.textContent).toBe(VERIFIABLE_BATCH_CSV);
    expect(text).toContain('ACC-1041');
    expect(text).toContain('ACC-1044');
    expect(text).toMatch(/6 account rows.*5 unique domains/i);

    // Zero-upload privacy & DoH network boundary
    expect(text).toContain('dns.google');
    expect(text).toContain('cloudflare-dns.com');
    expect(text).toMatch(/0 bytes uploaded/i);
    expect(text).toMatch(/DevTools/i);

    // 8-dimension comparison table
    const tableRows = doc.querySelectorAll('.rowg-table tbody tr');
    expect(tableRows).toHaveLength(8);

    // Pricing redline truth: 10 unique domains free + $29 one-time CSV Pack (5 x 250, no monthly fee)
    expect(text).toMatch(/10 unique domains per batch/i);
    expect(text).toMatch(/\$29 once/i);
    expect(text).toMatch(/5 batches.*250 unique domains/i);
    expect(text).toMatch(/no monthly fee/i);

    // Direct internal links to AI Prospect Sales Brief, CSV Studio, standalone tools, and $29 CSV Pack
    const hrefs = [...doc.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/csv-tech-stack-checker/#ai-executive-brief');
    expect(hrefs).toContain('/csv-tech-stack-checker/');
    expect(hrefs).toContain('/pricing/#csv-pack');
    expect(hrefs).toContain('/privacy/');
    expect(hrefs).toContain('/methodology/');
    expect(hrefs).toContain('/bulk-spf-lookup/');
    expect(hrefs).toContain('/bulk-dmarc-checker/');

    // Native <details> FAQs present
    expect(doc.querySelectorAll('details')).toHaveLength(6);
  });

  it('P1-1: lets standalone static links (/bulk-spf-lookup/, /bulk-dmarc-checker/, /methodology/) navigate natively without calling onNavigate', () => {
    const onNavigate = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    // Silence jsdom's unimplemented navigation while observing whether React prevented default
    const observedDefaults = new Map<string, boolean>();
    const bubbleListener = (event: Event) => {
      const target = (event.target as Element | null)?.closest('a[href]');
      const href = target?.getAttribute('href');
      if (href) {
        observedDefaults.set(href, event.defaultPrevented);
        event.preventDefault();
      }
    };
    container.addEventListener('click', bubbleListener);

    try {
      act(() => {
        root.render(createElement(RunsOnWhatGuide, { onNavigate }));
      });

      const staticHrefs = ['/bulk-spf-lookup/', '/bulk-dmarc-checker/', '/methodology/'] as const;
      for (const href of staticHrefs) {
        const anchor = container.querySelector<HTMLAnchorElement>(`a[href="${href}"]`);
        expect(anchor, `Missing anchor for ${href}`).not.toBeNull();
        act(() => {
          anchor!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
        });
        expect(observedDefaults.get(href), `${href} must use native document load`).toBe(false);
      }
      expect(onNavigate).not.toHaveBeenCalled();

      // SPA route links still route through onNavigate
      const spaAnchor = container.querySelector<HTMLAnchorElement>('a[href="/csv-tech-stack-checker/"]');
      expect(spaAnchor).not.toBeNull();
      act(() => {
        spaAnchor!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
      });
      expect(observedDefaults.get('/csv-tech-stack-checker/')).toBe(true);
      expect(onNavigate).toHaveBeenCalledWith('/csv-tech-stack-checker/');
    } finally {
      container.removeEventListener('click', bubbleListener);
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });

  it('P1-2: provides one-click Download sample .csv alongside Copy CSV input and guides users to upload via Drop CRM CSV or click to browse', () => {
    const downloadSpy = vi
      .spyOn(csvParser, 'triggerCsvDownload')
      .mockImplementation(() => undefined);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => {
        root.render(createElement(RunsOnWhatGuide));
      });

      const actionsWrap = container.querySelector('.rowg-specimen-bar .rowg-specimen-actions');
      expect(actionsWrap).not.toBeNull();

      const buttons = [...actionsWrap!.querySelectorAll('button')];
      const downloadBtn = buttons.find((btn) => /Download sample \.csv/i.test(btn.textContent ?? ''));
      const copyBtn = buttons.find((btn) => /Copy CSV input/i.test(btn.textContent ?? ''));
      expect(downloadBtn, 'Missing Download sample .csv button').toBeDefined();
      expect(copyBtn, 'Missing Copy CSV input button').toBeDefined();

      act(() => {
        downloadBtn!.click();
      });
      expect(downloadSpy).toHaveBeenCalledTimes(1);
      expect(downloadSpy).toHaveBeenCalledWith(VERIFIABLE_BATCH_CSV, 'q1-territory-sample.csv');

      // Downloaded CSV parses losslessly through CSV Studio's file parser (6 rows / 5 unique hosts / 0 invalid)
      const parsed = csvParser.parseCsvText(VERIFIABLE_BATCH_CSV, 'q1-territory-sample.csv');
      expect(parsed.error).toBeNull();
      expect(parsed.domainColumn).toBe('Website_URL');
      expect(parsed.totalRows).toBe(6);
      expect(parsed.uniqueHosts).toHaveLength(5);
      expect(parsed.duplicateRows).toBe(1);
      expect(parsed.invalidRows).toBe(0);

      // Section 3 and Section 4 guidance explicitly directs users to download & upload rather than pasting CSV into the plain domain textbox
      const text = (container.textContent ?? '').replace(/\s+/g, ' ').trim();
      expect(text).toContain('Download sample .csv');
      expect(text).toContain('Drop CRM CSV or click to browse');
      expect(text).not.toMatch(/Copy the six-row Q1 territory export below directly into CSV Studio/i);
      expect(text).not.toMatch(/paste the six-row CSV specimen into CSV Studio/i);
    } finally {
      downloadSpy.mockRestore();
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });

  it('does not leak onto adjacent comparison tabs or static routes', () => {
    const adjacentTabs: CompareFocusTab[] = ['overview', 'builtwith', 'wappalyzer'];
    for (const focusTab of adjacentTabs) {
      const spaHtml = renderToStaticMarkup(
        createElement(CompareArenaPage, {
          focusTab,
          onNavigate: vi.fn(),
          onProbeDomain: vi.fn(),
        })
      );
      expect(spaHtml).not.toContain('data-runsonwhat-guide');
      expect(spaHtml).not.toContain('ACC-1041');
    }

    const adjacentStaticPaths = [
      '/compare/',
      '/builtwith-vs-wappalyzer/',
      '/mxtoolbox-alternative/',
      '/wappalyzer-alternative/',
      '/vs-builtwith/',
      '/csv-tech-stack-checker/',
    ] as const;
    for (const path of adjacentStaticPaths) {
      const staticHtml = renderToStaticMarkup(createElement(StaticPage, { path }));
      expect(staticHtml).not.toContain('data-runsonwhat-guide');
      expect(staticHtml).not.toContain('ACC-1041');
    }
  });
});
