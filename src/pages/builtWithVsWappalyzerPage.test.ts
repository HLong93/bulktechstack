// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import BuiltWithVsWappalyzerPage, {
  BUILTWITH_VS_WAPPALYZER_FAQS,
  BUILTWITH_VS_WAPPALYZER_HEADING,
  BUILTWITH_VS_WAPPALYZER_PATH,
} from './BuiltWithVsWappalyzerPage';
import { PAGE_DESCRIPTIONS, PAGE_TITLES } from '../pageMeta';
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

describe('HLO-1549 /builtwith-vs-wappalyzer/ BOFU comparison page', () => {
  it('matches frozen SEO metadata lengths and renders full static SSR parity with >= 1,800 words', () => {
    const title = PAGE_TITLES[BUILTWITH_VS_WAPPALYZER_PATH];
    const description = PAGE_DESCRIPTIONS[BUILTWITH_VS_WAPPALYZER_PATH];
    expect(title).toBe('BuiltWith vs Wappalyzer: Cost & CSV Guide — BulkTechStack');
    expect(title).toHaveLength(57);
    expect(description).toBe(
      'BuiltWith (~$295/mo) vs Wappalyzer (~$250/mo) for bulk domain checks. Already have a CSV? Audit SPF, DMARC & 134 DNS signals locally—10 free, $29 once.'
    );
    expect(description).toHaveLength(151);

    const staticHtml = renderToStaticMarkup(
      createElement(StaticPage, { path: BUILTWITH_VS_WAPPALYZER_PATH })
    );
    const spaHtml = renderToStaticMarkup(
      createElement(BuiltWithVsWappalyzerPage, { onNavigate: vi.fn() })
    );

    const staticDoc = parseHtml(staticHtml);
    const spaDoc = parseHtml(spaHtml);

    expect(staticDoc.querySelectorAll('main')).toHaveLength(1);
    expect(staticDoc.querySelectorAll('h1')).toHaveLength(1);
    expect(staticDoc.querySelector('h1')?.textContent?.trim()).toBe(
      BUILTWITH_VS_WAPPALYZER_HEADING
    );

    const staticArticle = staticDoc.querySelector('[data-builtwith-vs-wappalyzer="true"]');
    const spaArticle = spaDoc.querySelector('[data-builtwith-vs-wappalyzer="true"]');
    expect(staticArticle).not.toBeNull();
    expect(spaArticle).not.toBeNull();
    expect(spaArticle!.outerHTML).toBe(staticArticle!.outerHTML);

    const articleClone = staticArticle!.cloneNode(true) as HTMLElement;
    articleClone.querySelectorAll('script,style,nav').forEach((n) => n.remove());
    expect(countWords(articleClone.textContent ?? '')).toBeGreaterThanOrEqual(1800);
  });

  it('emits valid Article, BreadcrumbList, and 6-question FAQPage JSON-LD matching visible <details> verbatim with zero aggregateRating', () => {
    const html = renderToStaticMarkup(
      createElement(StaticPage, { path: BUILTWITH_VS_WAPPALYZER_PATH })
    );
    const doc = parseHtml(html);

    const schemas = [...doc.querySelectorAll('script[type="application/ld+json"]')].map((node) =>
      JSON.parse(node.textContent ?? '')
    );
    expect(schemas.map((s) => s['@type'])).toEqual(['Article', 'BreadcrumbList', 'FAQPage']);

    const rawSchemas = JSON.stringify(schemas);
    expect(rawSchemas).not.toMatch(/aggregateRating|ratingValue|reviewRating/i);

    const [article, breadcrumb, faq] = schemas;
    expect(article).toMatchObject({
      '@type': 'Article',
      headline: BUILTWITH_VS_WAPPALYZER_HEADING,
      mainEntityOfPage: 'https://bulktechstack.com/builtwith-vs-wappalyzer/',
      description: PAGE_DESCRIPTIONS[BUILTWITH_VS_WAPPALYZER_PATH],
      dateModified: '2027-01-02',
    });
    expect(breadcrumb.itemListElement).toHaveLength(3);
    expect(breadcrumb.itemListElement[2].item).toBe(
      'https://bulktechstack.com/builtwith-vs-wappalyzer/'
    );

    const detailsNodes = [...doc.querySelectorAll('main details')];
    expect(detailsNodes).toHaveLength(6);
    expect(BUILTWITH_VS_WAPPALYZER_FAQS).toHaveLength(6);

    const visibleFaqs = detailsNodes.map((details) => ({
      '@type': 'Question',
      name: details.querySelector('summary')?.textContent?.trim().replace(/\s+/g, ' '),
      acceptedAnswer: {
        '@type': 'Answer',
        text: details.querySelector('p')?.textContent?.trim().replace(/\s+/g, ' '),
      },
    }));
    expect(faq.mainEntity).toEqual(visibleFaqs);
  });

  it('enforces frozen pricing, competitor qualifiers, 4-way matrix, 210-row CRM rejoin proof, and three honest disclaimers', () => {
    const html = renderToStaticMarkup(createElement(BuiltWithVsWappalyzerPage));
    const doc = parseHtml(html);
    const text = (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();

    // 4-way matrix (8 rows, 5 columns) + 4-row rejoin proof table
    expect(doc.querySelectorAll('.bvw-matrix tbody tr')).toHaveLength(8);
    expect(doc.querySelectorAll('.bvw-matrix thead th')).toHaveLength(5);
    expect(doc.querySelectorAll('.bvw-rejoin-table tbody tr')).toHaveLength(4);
    expect(text).toContain('ACC-901');
    expect(text).toContain('ACC-902');
    expect(text).toContain('ACC-903');
    expect(text).toContain('ACC-904');
    expect(text).toContain('210 rows · 178 unique');

    // Exact live pricing redlines
    expect(text).toMatch(/10 unique domains/i);
    expect(text).toMatch(/\$29 USD one-time/i);
    expect(text).toMatch(/5 batches of up to 250 unique domains each/i);
    expect(text).toMatch(/Credits never expire/i);

    // Competitor pricing qualifiers
    expect(text).toMatch(/verify vendor page/i);
    expect(text).toMatch(/~\$295\/mo/);
    expect(text).toMatch(/~\$250\/mo/);
    expect(text).toMatch(/\$2,400\/yr/);
    expect(text).toMatch(/~\$129\/mo/);

    // Three mandatory honesty & privacy boundaries
    expect(text).toContain('dns.google');
    expect(text).toContain('cloudflare-dns.com');
    expect(text).toMatch(/not offline/i);
    expect(text).toMatch(/not a continuous DMARC RUA XML aggregator/i);
    expect(text).toMatch(/rather than scraping client-side HTML or JavaScript/i);
    expect(text).toMatch(/Pro and Agency subscription tiers are planned and are not available for checkout/i);

    // Required outbound links (>= 12)
    const hrefs = [...doc.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
    for (const requiredHref of [
      '/compare/',
      '/vs-builtwith/',
      '/wappalyzer-alternative/',
      '/mxtoolbox-alternative/',
      '/csv-tech-stack-checker/',
      '/csv-tech-stack-checker/?demo=agency-120',
      '/pricing/#csv-pack',
      '/bulk-spf-dmarc-checker/',
      '/dns-stack-decoder/',
      '/csv-batch-capacity-planner/',
      '/about/',
      '/privacy/',
    ]) {
      expect(hrefs, `Missing required outbound link ${requiredHref}`).toContain(requiredHref);
    }
  });

  it('handles native static document links vs SPA links (preserving query & hash) correctly', () => {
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
        root.render(createElement(BuiltWithVsWappalyzerPage, { onNavigate }));
      });

      // Standalone static HTML tool must navigate natively without onNavigate
      const staticAnchor = container.querySelector<HTMLAnchorElement>(
        'a[href="/bulk-spf-dmarc-checker/"]'
      );
      expect(staticAnchor).not.toBeNull();
      act(() => {
        staticAnchor!.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
        );
      });
      expect(observedDefaults.get('/bulk-spf-dmarc-checker/')).toBe(false);
      expect(onNavigate).not.toHaveBeenCalled();

      // SPA links preserve query and hash
      for (const href of [
        '/csv-tech-stack-checker/?demo=agency-120',
        '/pricing/#csv-pack',
        '/vs-builtwith/',
      ]) {
        const anchor = container.querySelector<HTMLAnchorElement>(`a[href="${href}"]`);
        expect(anchor, `Missing SPA anchor for ${href}`).not.toBeNull();
        act(() => {
          anchor!.dispatchEvent(
            new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
          );
        });
        expect(observedDefaults.get(href)).toBe(true);
        expect(onNavigate).toHaveBeenCalledWith(href);
      }
    } finally {
      container.removeEventListener('click', bubbleListener);
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });

  it('receives >= 3 static inbound links from comparison cluster pages', () => {
    const inboundSources = [
      '/compare/',
      '/vs-builtwith/',
      '/wappalyzer-alternative/',
      '/mxtoolbox-alternative/',
    ] as const;

    let count = 0;
    for (const source of inboundSources) {
      const html = renderToStaticMarkup(createElement(StaticPage, { path: source }));
      if (html.includes('href="/builtwith-vs-wappalyzer/"')) {
        count += 1;
      }
    }
    expect(count).toBe(4);
  });
});
