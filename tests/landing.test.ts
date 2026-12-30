import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { entryPaths, renderDocument } from '../src/landing/document';
import { aliases, PAGE_TITLES } from '../src/pageMeta';

const shell = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sitemap = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
const origin = 'https://bulktechstack.com';
const roots = { en: '/', fr: '/fr/', ja: '/ja/', pt: '/pt/' };
const allRoots = { en: '/', es: '/es/', de: '/de/', fr: '/fr/', ja: '/ja/', pt: '/pt/' };
const alternates = Object.entries({ ...allRoots, 'x-default': '/' });

// Inspect the pre-Vite documents, not a DOM that has already run the scanner.
describe('static language entries', () => {
  it.each(Object.entries(roots))('%s has a single canonical, reciprocal links and a native switcher', (lang, path) => {
    const html = renderDocument(shell, path);
    expect(html).toContain(`<html lang="${lang}"`);
    expect(html.match(/<link rel="canonical"[^>]+>/g)).toEqual([`<link rel="canonical" href="${origin}${path}" />`]);
    expect(html.match(/<link rel="alternate"[^>]+>/g)).toEqual(alternates.map(([code, url]) =>
      `<link rel="alternate" hreflang="${code}" href="${origin}${url}" />`));
    expect(html.match(/<h1>/g)).toHaveLength(1);
    expect(html).not.toMatch(/noindex|http-equiv="refresh"/i);
    expect(html).toContain('<details class="language-bar"');
    for (const url of Object.values(allRoots)) expect(html).toContain(`href="${url}"`);
    expect(sitemap.split(`<loc>${origin}${path}</loc>`)).toHaveLength(2);
  });

  it('gives each language a distinct source heading, title and description', () => {
    const pages = Object.values(roots).map(path => renderDocument(shell, path));
    for (const pattern of [/<h1>(.+?)<\/h1>/, /<title>(.+?)<\/title>/, /<meta name="description" content="([^"]+)"/]) {
      const values = pages.map(html => html.match(pattern)?.[1].replace(/<[^>]+>/g, ''));
      expect(values.every(Boolean)).toBe(true);
      expect(new Set(values).size).toBe(pages.length);
    }
  });

  it.each([['/fr/', 'sans abonnement'], ['/ja/', '買い切り'], ['/pt/', 'sem assinatura']])(
    '%s includes three steps, one-off terms and both English tools without booting them', (path, oneTime) => {
      const html = renderDocument(shell, path);
      expect(html.match(/<li>/g)).toHaveLength(3);
      for (const term of ['MX', 'CSV', '10', '29', '250', oneTime, 'href="/csv-tech-stack-checker/"', 'href="/pricing/"']) {
        expect(html).toContain(term);
      }
      expect(html).toContain('/src/landing/client.ts');
      expect(html).not.toContain('/src/main.tsx');
    });

  it('keeps English entries and aliases on the scanner, without translating unrelated pages', () => {
    for (const path of [...Object.keys(PAGE_TITLES), ...aliases.keys()]) {
      if (path === '/404') continue;
      const html = renderDocument(shell, path);
      expect(html).toContain('/src/main.tsx');
      expect(html).toContain(`<link rel="canonical" href="${origin}${aliases.get(path) ?? path}"`);
      if (path !== '/') expect(html).not.toContain('rel="alternate"');
    }
  });

  it('does not mint nested locale entries or a canonical on the not-found document', () => {
    for (const path of ['/fr/nonexistent', '/ja/nonexistent', '/pt/nonexistent', '/unknown/']) {
      expect(entryPaths.has(path)).toBe(false);
      expect(() => renderDocument(shell, path)).toThrow('Not a site entry');
    }
    const html = renderDocument(shell, '/404.html');
    expect(html).toContain('name="robots" content="noindex"');
    expect(html).not.toMatch(/rel="(?:canonical|alternate)"/);
  });
});
