// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { RunsOnWhatGuide, VERIFIABLE_BATCH_CSV } from '../components/RunsOnWhatGuide';
import { CompareArenaPage, type CompareFocusTab } from './CompareArenaPage';
import { StaticPage } from '../StaticPage';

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

    // Direct internal links to AI Prospect Sales Brief, CSV Studio, and $29 CSV Pack
    const hrefs = [...doc.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/csv-tech-stack-checker/#ai-executive-brief');
    expect(hrefs).toContain('/csv-tech-stack-checker/');
    expect(hrefs).toContain('/pricing/#csv-pack');
    expect(hrefs).toContain('/privacy/');
    expect(hrefs).toContain('/methodology/');

    // Native <details> FAQs present
    expect(doc.querySelectorAll('details')).toHaveLength(6);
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
      '/builtwith-alternative/',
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
