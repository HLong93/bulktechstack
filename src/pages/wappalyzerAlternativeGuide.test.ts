// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { WappalyzerGuide, WAPPALYZER_BATCH_CSV } from '../components/WappalyzerGuide';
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

describe('HLO-1138 /wappalyzer-alternative/ long-form B2B comparison guide', () => {
  it('renders identical single-instance guide markup in StaticPage and CompareArenaPage with >= 1,500 real English words', () => {
    const staticHtml = renderToStaticMarkup(createElement(StaticPage, { path: '/wappalyzer-alternative/' }));
    const spaHtml = renderToStaticMarkup(
      createElement(CompareArenaPage, {
        focusTab: 'wappalyzer',
        onNavigate: vi.fn(),
        onProbeDomain: vi.fn(),
      })
    );

    const staticDoc = parseHtml(staticHtml);
    const spaDoc = parseHtml(spaHtml);

    const staticGuides = staticDoc.querySelectorAll('[data-wappalyzer-guide="true"]');
    const spaGuides = spaDoc.querySelectorAll('[data-wappalyzer-guide="true"]');
    expect(staticGuides).toHaveLength(1);
    expect(spaGuides).toHaveLength(1);
    expect(spaGuides[0].outerHTML).toBe(staticGuides[0].outerHTML);

    const guideWords = countWords(staticGuides[0].textContent ?? '');
    const mainWords = extractMainContentWords(staticHtml);
    expect(guideWords).toBeGreaterThanOrEqual(1500);
    expect(mainWords).toBeGreaterThanOrEqual(1500);
  });

  it('includes Battlecard 02 pricing/privacy accuracy, 8-dimension table, 6 FAQs, and honest retention boundaries', () => {
    const html = renderToStaticMarkup(createElement(WappalyzerGuide));
    const doc = parseHtml(html);
    const text = (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();

    // Wappalyzer Pro annual billing truth (not cancel-anytime monthly)
    expect(text).toMatch(/\$2,400\/year/i);
    expect(text).toMatch(/\$200\/month.*billed annually/i);
    expect(text).toMatch(/5,000 bulk lookups/i);
    expect(text).toMatch(/1 CRM integration/i);

    // Honest privacy boundary (NO FUD)
    expect(text).toMatch(/detects locally/i);
    expect(text).toMatch(/optional sharing/i);
    expect(text).not.toMatch(/always uploads (?:your )?browsing history/i);
    expect(text).not.toMatch(/unconditionally uploads/i);

    // BulkTechStack live pricing & DoH non-offline boundary
    expect(text).toMatch(/10 unique domains/i);
    expect(text).toMatch(/\$29 once/i);
    expect(text).toMatch(/5 batches.*250 unique domains/i);
    expect(text).toMatch(/no monthly fee/i);
    expect(text).not.toMatch(/\$12\b/);
    expect(text).toContain('dns.google');
    expect(text).toContain('cloudflare-dns.com');
    expect(text).toMatch(/not offline/i);

    // 8-dimension comparison table & 6 native <details> FAQs
    expect(doc.querySelectorAll('.wapg-table tbody tr')).toHaveLength(8);
    expect(doc.querySelectorAll('details')).toHaveLength(6);

    // Sample CSV code specimen matches exported constant
    expect(doc.querySelector('pre code')?.textContent).toBe(WAPPALYZER_BATCH_CSV);

    // Internal links present
    const hrefs = [...doc.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/csv-tech-stack-checker/');
    expect(hrefs).toContain('/csv-tech-stack-checker/#ai-executive-brief');
    expect(hrefs).toContain('/pricing/#csv-pack');
    expect(hrefs).toContain('/dns-stack-decoder/');
    expect(hrefs).toContain('/builtwith-vs-wappalyzer/');
    expect(hrefs).toContain('/vs-builtwith/');
    expect(hrefs).toContain('/vs-runsonwhat/');
    expect(hrefs).toContain('/bulk-mx-lookup/');
    expect(hrefs).toContain('/bulk-spf-lookup/');
    expect(hrefs).toContain('/bulk-dmarc-checker/');
    expect(hrefs).toContain('/cli-and-extension/');
    expect(hrefs).toContain('/methodology/');
    expect(hrefs).toContain('/privacy/');
  });

  it('switches the interactive CRM sync vs local CSV row rejoin demo cleanly', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => {
        root.render(createElement(WappalyzerGuide));
      });

      const demo = container.querySelector('[data-wappalyzer-demo="true"]');
      expect(demo).not.toBeNull();

      const localTab = container.querySelector<HTMLButtonElement>('#wapg-tab-local')!;
      const crmTab = container.querySelector<HTMLButtonElement>('#wapg-tab-crm')!;
      expect(localTab.getAttribute('aria-selected')).toBe('true');
      expect(crmTab.getAttribute('aria-selected')).toBe('false');
      expect(container.querySelectorAll('.wapg-demo-table tbody tr')).toHaveLength(4);

      // Filter to shared domain (2 -> 1)
      const sharedBtn = [...container.querySelectorAll<HTMLButtonElement>('.wapg-filter-btn')]
        .find((btn) => /Shared domain/i.test(btn.textContent ?? ''))!;
      act(() => {
        sharedBtn.click();
      });
      expect(sharedBtn.getAttribute('aria-pressed')).toBe('true');
      expect(container.querySelectorAll('.wapg-demo-table tbody tr')).toHaveLength(2);

      // Switch to network boundary view
      const wireBtn = [...container.querySelectorAll<HTMLButtonElement>('.wapg-filter-btn')]
        .find((btn) => /Network boundary/i.test(btn.textContent ?? ''))!;
      act(() => {
        wireBtn.click();
      });
      expect(container.querySelector('[data-demo-view="wire"]')).not.toBeNull();
      expect(container.textContent).toContain('0 bytes to BTS');

      // Switch to Wappalyzer CRM Sync tab
      act(() => {
        crmTab.click();
      });
      expect(crmTab.getAttribute('aria-selected')).toBe('true');
      expect(localTab.getAttribute('aria-selected')).toBe('false');
      expect(container.querySelector('#wapg-panel-crm')).not.toBeNull();
      expect(container.querySelector('#wapg-panel-crm')?.textContent).toMatch(/\$2,400 \/ year/);
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });

  it('downloads a lossless 6-row / 5-unique-host sample CSV and routes static vs SPA links properly', () => {
    const downloadSpy = vi
      .spyOn(csvParser, 'triggerCsvDownload')
      .mockImplementation(() => undefined);
    const onNavigate = vi.fn();

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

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
        root.render(createElement(WappalyzerGuide, { onNavigate }));
      });

      const downloadBtn = [...container.querySelectorAll<HTMLButtonElement>('.wapg-specimen-actions button')]
        .find((btn) => /Download sample \.csv/i.test(btn.textContent ?? ''))!;
      act(() => {
        downloadBtn.click();
      });
      expect(downloadSpy).toHaveBeenCalledTimes(1);
      expect(downloadSpy).toHaveBeenCalledWith(WAPPALYZER_BATCH_CSV, 'wappalyzer-compare-sample.csv');

      const parsed = csvParser.parseCsvText(WAPPALYZER_BATCH_CSV, 'wappalyzer-compare-sample.csv');
      expect(parsed.error).toBeNull();
      expect(parsed.domainColumn).toBe('Website_URL');
      expect(parsed.totalRows).toBe(6);
      expect(parsed.uniqueHosts).toHaveLength(5);
      expect(parsed.duplicateRows).toBe(1);
      expect(parsed.invalidRows).toBe(0);

      // Standalone static HTML documents must load natively
      const staticHrefs = [
        '/bulk-mx-lookup/',
        '/bulk-spf-lookup/',
        '/bulk-dmarc-checker/',
        '/cli-and-extension/',
        '/methodology/',
      ] as const;
      for (const href of staticHrefs) {
        const anchor = container.querySelector<HTMLAnchorElement>(`a[href="${href}"]`);
        expect(anchor, `Missing anchor for ${href}`).not.toBeNull();
        act(() => {
          anchor!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
        });
        expect(observedDefaults.get(href), `${href} must navigate natively`).toBe(false);
      }
      expect(onNavigate).not.toHaveBeenCalled();

      // SPA routes call onNavigate
      const spaHrefs = ['/csv-tech-stack-checker/', '/pricing/#csv-pack', '/vs-builtwith/', '/vs-runsonwhat/'] as const;
      for (const href of spaHrefs) {
        const anchor = container.querySelector<HTMLAnchorElement>(`a[href="${href}"]`);
        expect(anchor, `Missing anchor for ${href}`).not.toBeNull();
        act(() => {
          anchor!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
        });
        expect(observedDefaults.get(href)).toBe(true);
        expect(onNavigate).toHaveBeenCalledWith(href);
      }
    } finally {
      downloadSpy.mockRestore();
      container.removeEventListener('click', bubbleListener);
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });

  it('does not leak onto adjacent comparison tabs or static routes', () => {
    const adjacentTabs: CompareFocusTab[] = ['overview', 'builtwith', 'runsonwhat'];
    for (const focusTab of adjacentTabs) {
      const spaHtml = renderToStaticMarkup(
        createElement(CompareArenaPage, {
          focusTab,
          onNavigate: vi.fn(),
          onProbeDomain: vi.fn(),
        })
      );
      expect(spaHtml).not.toContain('data-wappalyzer-guide');
      expect(spaHtml).not.toContain('ACC-2041');
    }

    const adjacentStaticPaths = [
      '/compare/',
      '/builtwith-vs-wappalyzer/',
      '/mxtoolbox-alternative/',
      '/vs-runsonwhat/',
      '/vs-builtwith/',
      '/csv-tech-stack-checker/',
    ] as const;
    for (const path of adjacentStaticPaths) {
      const staticHtml = renderToStaticMarkup(createElement(StaticPage, { path }));
      expect(staticHtml).not.toContain('data-wappalyzer-guide');
      expect(staticHtml).not.toContain('ACC-2041');
    }
  });
});
