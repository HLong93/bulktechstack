import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import shell from '../index.html?raw';
import { StaticPage } from '../src/StaticPage';
import { renderPage } from '../src/i18n/render';
import { PAGE_DESCRIPTIONS, PAGE_TITLES } from '../src/pageMeta';

const route = '/dmarcian-alternative/' as const;
const canonical = 'https://bulktechstack.com/dmarcian-alternative/';

describe('/dmarcian-alternative/ BOFU comparison page', () => {
  it('enforces SERP title/description budgets and emits matching Article, BreadcrumbList & 6-item FAQPage JSON-LD', () => {
    expect(PAGE_TITLES[route]).toBe('dmarcian Alternative for Bulk CSV Audits | BulkTechStack');
    expect(PAGE_TITLES[route].length).toBeLessThanOrEqual(60);
    expect(PAGE_DESCRIPTIONS[route].length).toBeLessThanOrEqual(150);

    const body = renderToStaticMarkup(createElement(StaticPage, { path: route }));
    const html = renderPage(shell, route).replace('<div id="root"></div>', () => body);
    const { document } = new JSDOM(html).window;

    expect(document.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(canonical);
    expect(document.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(canonical);

    const h1 = document.querySelector('main h1')?.textContent?.trim();
    expect(h1).toBe('A dmarcian alternative for one-off bulk CSV domain triage');

    const schemas = [...document.querySelectorAll('script[type="application/ld+json"]')].map((node) =>
      JSON.parse(node.textContent!)
    );
    const article = schemas.find((s) => s['@type'] === 'Article');
    const breadcrumb = schemas.find((s) => s['@type'] === 'BreadcrumbList');
    const faq = schemas.find((s) => s['@type'] === 'FAQPage');

    expect(article).toBeDefined();
    expect(article.headline).toBe(h1);
    expect(article.mainEntityOfPage).toBe(canonical);

    expect(breadcrumb).toBeDefined();
    expect(breadcrumb.itemListElement).toHaveLength(3);

    const visibleFaqs = [...document.querySelectorAll('main details')].map((details) => ({
      '@type': 'Question',
      name: details.querySelector('summary')?.textContent?.trim() ?? '',
      acceptedAnswer: {
        '@type': 'Answer',
        text: details.querySelector('p')?.textContent?.trim() ?? '',
      },
    }));
    expect(visibleFaqs).toHaveLength(6);
    expect(faq?.mainEntity).toEqual(visibleFaqs);
  });

  it('preserves honest boundary, live pricing truth, verify-vendor-page notes, and direct conversion CTAs', () => {
    const html = renderToStaticMarkup(createElement(StaticPage, { path: route }));
    const { document } = new JSDOM(html).window;
    const text = document.body.textContent ?? '';

    expect(text).toContain('not a continuous DMARC monitoring platform');
    expect(text).toContain('Free up to 10 unique domains/batch');
    expect(text).toContain('$29');
    expect(text).toContain('5 × 250');
    expect(text).toContain('verify vendor page');
    expect(text).toContain('Pro and Agency tiers are planned and are not available for checkout');
    expect(text).toContain('Take a 210-domain client triage CSV');
    expect(text).toContain('BulkTechStack is not affiliated with, sponsored by, or endorsed by dmarcian or MXToolbox');

    const rows = document.querySelectorAll('table.dmarc-table tbody tr');
    expect(rows).toHaveLength(7);

    const primaryCta = document.querySelector('article a[href="/csv-tech-stack-checker/"]');
    const packCta = document.querySelector('article a[href="/pricing/#csv-pack"]');
    expect(primaryCta).not.toBeNull();
    expect(packCta?.textContent).toContain('$29');
  });
});
