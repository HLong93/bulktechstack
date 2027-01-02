// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  RUNSONWHAT_REJOIN_EXAMPLE,
  RunsOnWhatRejoinExample,
} from '../components/RunsOnWhatRejoinExample';
import { CompareArenaPage, type CompareFocusTab } from './CompareArenaPage';
import { StaticPage } from '../StaticPage';

function parseHtml(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

function extractRejoinSection(html: string): string | null {
  const doc = parseHtml(html);
  const sections = doc.querySelectorAll('[data-rejoin-example="runsonwhat"]');
  expect(sections.length).toBeLessThanOrEqual(1);
  return sections[0]?.outerHTML ?? null;
}

describe('HLO-773 /vs-runsonwhat/ three-row, two-domain CSV rejoin walkthrough', () => {
  it('renders identical single-instance walkthrough markup in initial StaticPage HTML and JS CompareArenaPage', () => {
    const staticHtml = renderToStaticMarkup(createElement(StaticPage, { path: '/vs-runsonwhat/' }));
    const spaHtml = renderToStaticMarkup(
      createElement(CompareArenaPage, {
        focusTab: 'runsonwhat',
        onNavigate: vi.fn(),
        onProbeDomain: vi.fn(),
      })
    );

    const staticDoc = parseHtml(staticHtml);
    expect(staticDoc.querySelectorAll('main')).toHaveLength(1);
    expect(staticDoc.querySelectorAll('h1')).toHaveLength(1);
    expect(staticDoc.querySelectorAll('[data-rejoin-example="runsonwhat"]')).toHaveLength(1);

    const spaDoc = parseHtml(spaHtml);
    expect(spaDoc.querySelectorAll('[data-rejoin-example="runsonwhat"]')).toHaveLength(1);

    const staticSection = extractRejoinSection(staticHtml);
    const spaSection = extractRejoinSection(spaHtml);
    expect(staticSection).not.toBeNull();
    expect(spaSection).toBe(staticSection);
  });

  it('includes exact illustrative label, 3-row/2-domain mapping, order preservation, disclosures, and Studio link', () => {
    const html = renderToStaticMarkup(createElement(RunsOnWhatRejoinExample));
    const doc = parseHtml(html);
    const text = (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();

    // Exact illustrative disclaimer (single occurrence, no duplication)
    expect(text.split(RUNSONWHAT_REJOIN_EXAMPLE.illustrativeLabel)).toHaveLength(2);

    // Exact input, mapping, and flow summary
    expect(text).toContain('A01/example.com, A02/example.org, A03/example.com');
    expect(text).toContain('A01→1, A02→2, A03→1');
    expect(text).toContain('3 account rows → 2 unique domains → 3 export rows');

    // Table preserves original 3-row order and Account IDs
    const rows = [...doc.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(3);
    expect(rows.map((tr) => tr.querySelector('.cmp-rejoin-id')?.textContent)).toEqual([
      'A01',
      'A02',
      'A03',
    ]);
    expect(rows.map((tr) => tr.querySelector('.cmp-rejoin-domain')?.textContent)).toEqual([
      'example.com',
      'example.org',
      'example.com',
    ]);
    expect(rows.map((tr) => tr.querySelector('.cmp-rejoin-group-pill')?.textContent)).toEqual([
      'A01→1',
      'A02→2',
      'A03→1',
    ]);

    // Group-number clarification (not DNS packet counts or detected vendors)
    expect(text).toMatch(/unique-domain groups.*not DNS packet counts or live detected vendors/i);

    // Pricing/allowance redlines & both risk boundaries
    expect(text).toMatch(/up to 10 unique domains per batch/i);
    expect(text).toMatch(/\$29 one-time for 5 batches of up to 250 unique domains each, with no subscription/i);
    expect(text).toMatch(/count unique domains rather than total CSV rows/i);
    expect(text).toMatch(/not proof of an active contract|never proof of an active contract/i);

    // Audience boundary: has list -> Open CSV Studio; no list -> does not generate prospect database
    expect(text).toMatch(/does not generate a prospect database/i);
    expect(text).toMatch(/without signing in/i);
    expect(text).toMatch(/does not run a lookup, send this example, or overwrite a list you already loaded/i);

    // Plain link to /csv-tech-stack-checker/ without sample attrs or query params
    const links = [...doc.querySelectorAll('a[href]')];
    expect(links).toHaveLength(1);
    const studioLink = links[0];
    expect(studioLink.getAttribute('href')).toBe('/csv-tech-stack-checker/');
    expect(studioLink.textContent?.trim()).toBe('Open CSV Studio');
    expect(studioLink.hasAttribute('data-shipsite-sample')).toBe(false);

    // Zero new competitor pricing, privacy, or provider assertions inside the example
    expect(text).not.toMatch(/runsonwhat|builtwith|wappalyzer|technologychecker|\$199|\$299/i);
  });

  it('does not leak onto adjacent comparison tabs or their static initial HTML', () => {
    const adjacentTabs: CompareFocusTab[] = ['overview', 'builtwith', 'wappalyzer'];
    for (const focusTab of adjacentTabs) {
      const spaHtml = renderToStaticMarkup(
        createElement(CompareArenaPage, {
          focusTab,
          onNavigate: vi.fn(),
          onProbeDomain: vi.fn(),
        })
      );
      expect(spaHtml).not.toContain('data-rejoin-example');
      expect(spaHtml).not.toContain(RUNSONWHAT_REJOIN_EXAMPLE.illustrativeLabel);
      expect(spaHtml).not.toContain('A01→1');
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
      expect(staticHtml).not.toContain('data-rejoin-example');
      expect(staticHtml).not.toContain(RUNSONWHAT_REJOIN_EXAMPLE.illustrativeLabel);
      expect(staticHtml).not.toContain('A01→1');
    }
  });
});
