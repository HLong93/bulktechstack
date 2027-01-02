import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { formatPurchaseDate, formatReceiptTotal } from './expenseFormat';
import { indexArticle } from './helpSearch';
import { renderResource, resources } from './staticPages';

describe('help search', () => {
  const matches = indexArticle('DNS signals', 'Retry a DNS timeout or HTTP error. Check the résumé.');
  it('combines all words across category, question and answer', () => {
    expect(matches('All', '  SIGNALS http, resume ')).toBe(true);
    expect(matches('DNS signals', 'retry DNS')).toBe(true);
    expect(matches('Billing', 'HTTP')).toBe(false);
    expect(matches('All', 'DNS invoice')).toBe(false);
    expect(matches('All', '   ')).toBe(true);
  });
  it('handles prefixes and a transposition without fuzzy-matching short terms or prices', () => {
    expect(matches('All', 'timeo')).toBe(true);
    expect(matches('All', 'tiemout')).toBe(true);
    expect(matches('All', 'DMS')).toBe(false);
    expect(indexArticle('Billing', 'USD 29 per pack')('All', '28')).toBe(false);
    expect(matches('All', '.*[(')).toBe(false);
  });
});

describe('reimbursement formatting', () => {
  it('preserves the printed calendar day, including leap day, independent of timezone', () => {
    expect(formatPurchaseDate('2024-02-29')).toBe('February 29, 2024');
    expect(formatPurchaseDate('2026-01-01')).toBe('January 1, 2026');
    for (const value of ['', '2026-02-29', '2026-13-10', '2026-05-00', '12/03/2026']) {
      expect(formatPurchaseDate(value)).toBe('');
    }
  });
  it('prints the receipt total rather than assuming the pack list price or estimating tax', () => {
    expect(formatReceiptTotal(' 29 ').replace(/\s/g, ' ')).toBe('USD 29.00');
    expect(formatReceiptTotal('31.2').replace(/\s/g, ' ')).toBe('USD 31.20');
    for (const value of ['', '0', '-5', '2e2', '30.123', 'NaN', '<img>', '29 USD']) {
      expect(formatReceiptTotal(value)).toBe('');
    }
  });
});

describe('source HTML, before any client script runs', () => {
  it('publishes each canonical once in the sitemap and isolates the expense form from the SPA', () => {
    const sitemap = readFileSync(new URL('../../public/sitemap.xml', import.meta.url), 'utf8');
    for (const { path } of resources) {
      const url = `https://bulktechstack.com${path}`;
      const shell = readFileSync(new URL(`../..${path}index.html`, import.meta.url), 'utf8');
      expect(sitemap.split(`<loc>${url}</loc>`)).toHaveLength(2);
      expect(shell).toContain(`<link rel="canonical" href="${url}"`);
      expect(shell).toContain('<!-- resource-page -->');
      expect(shell).not.toContain('FAQPage');
      if (path === '/invoice/') {
        expect(shell.match(/<script\b/g)).toHaveLength(1);
        expect(shell).toContain('src="/src/resources/invoice.ts"');
        for (const limit of ["script-src 'self'", "connect-src 'none'", "form-action 'none'"]) {
          expect(shell).toContain(limit);
        }
      }
    }
  });
  it('has one main and one heading per resource', () => {
    for (const { path } of resources) {
      const html = renderResource(path);
      expect(html.match(/<main\b/g)).toHaveLength(1);
      expect(html.match(/<h1\b/g)).toHaveLength(1);
    }
    expect(() => renderResource('/help/unknown/')).toThrow();
  });
  it('marks up exactly the four visible SDR questions and answers in order', () => {
    const html = renderResource('/for-outbound-sdrs/');
    const details = Array.from(html.matchAll(/<details\b[^>]*>(.*?)<\/details>/gs), match => match[1]);
    expect(details).toHaveLength(4);
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)];
    expect(scripts).toHaveLength(1);
    const schema = JSON.parse(scripts[0][1]);
    expect(schema).toMatchObject({ '@context': 'https://schema.org', '@type': 'FAQPage' });
    expect(schema.mainEntity).toHaveLength(details.length);
    for (const [index, entry] of details.entries()) {
      const item = schema.mainEntity[index];
      expect(item).toMatchObject({ '@type': 'Question', acceptedAnswer: { '@type': 'Answer' } });
      const summary = entry.match(/<summary>(.*?)<\/summary>/s)?.[1].replace(/<[^>]+>/g, '');
      expect(summary).toBe(renderToStaticMarkup(item.name));
      expect(entry.match(/<p>(.*?)<\/p>/s)?.[1]).toBe(renderToStaticMarkup(item.acceptedAnswer.text));
    }
  });
  it('keeps the expense form free of FAQ markup and named inputs, with WebPage JSON-LD', () => {
    const html = renderResource('/invoice/');
    expect(html).not.toMatch(/<details\b|FAQPage/);
    expect(html).not.toMatch(/<input[^>]+\sname=/i);
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)];
    expect(scripts).toHaveLength(1);
    const schema = JSON.parse(scripts[0][1]);
    expect(schema).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      url: 'https://bulktechstack.com/invoice/',
      inLanguage: 'en',
    });
  });
  it('publishes all five OG tags on every resource HTML shell', () => {
    for (const { path } of resources) {
      const url = `https://bulktechstack.com${path}`;
      const shell = readFileSync(new URL(`../..${path}index.html`, import.meta.url), 'utf8');
      expect(shell).toMatch(/<meta property="og:title" content="[^"]+"/);
      expect(shell).toMatch(/<meta property="og:description" content="[^"]+"/);
      expect(shell).toContain('<meta property="og:type" content="website"');
      expect(shell).toContain(`<meta property="og:url" content="${url}"`);
      expect(shell).toMatch(/<meta property="og:image" content="https:\/\/bulktechstack\.com\/press\/[a-z0-9-]+\.png"/);
    }
  });
  it('provides an addressable answer for each of the ten FAQPage entries', () => {
    const html = renderResource('/help/');
    const ids = Array.from(html.matchAll(/<details[^>]+ id="([^"]+)"/g), match => match[1]);
    expect(new Set(ids).size).toBe(10);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]);
    expect(schema['@type']).toBe('FAQPage');
    expect(schema.mainEntity).toHaveLength(10);
    for (const item of schema.mainEntity) {
      expect(item['@type']).toBe('Question');
      expect(html).toContain(`<summary>${item.name}`);
      expect(item.acceptedAnswer.text.length).toBeGreaterThan(100);
    }
  });
});
