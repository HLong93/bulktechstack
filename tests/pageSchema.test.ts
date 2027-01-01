import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { expect, it } from 'vitest';
import shell from '../index.html?raw';
import { StaticPage } from '../src/StaticPage';
import { pageSchema, syncPageSchema } from '../src/pageSchema';
import { renderPage } from '../src/i18n/render';
import { renderDocument } from '../src/landing/document';

it('reuses matching scripts, repairs duplicates and preserves other publishers', () => {
  const { document } = new JSDOM(renderPage(shell, '/compare/')).window;
  const owned = 'script[data-bts-page-schema]';
  const initial = document.querySelector(owned)!;
  const other = document.createElement('script');
  other.type = 'application/ld+json';
  other.textContent = '{}';
  document.head.append(other);
  syncPageSchema(document, '/compare/');
  expect(document.querySelector(owned)).toBe(initial);
  document.head.append(initial.cloneNode(true));
  syncPageSchema(document, '/compare/');
  expect(document.querySelectorAll(owned)).toHaveLength(1);
  syncPageSchema(document, '/csv-tech-stack-checker/');
  expect(document.querySelectorAll(owned)).toHaveLength(2);
  syncPageSchema(document, '/404');
  expect([...document.head.querySelectorAll('script[type="application/ld+json"]')]).toEqual([other]);
  expect(other.textContent).toBe('{}');
});

it('escapes script terminators in structured copy', () => {
  const name = '</script><script>alert(1)</script>';
  const { document } = new JSDOM(pageSchema('/compare/', 'en', name, 'test')).window;
  expect(document.scripts).toHaveLength(1);
  expect(JSON.parse(document.scripts[0].textContent!).name).toBe(name);
});

const site = 'https://bulktechstack.com';
const context = 'https://schema.org';
const tool = '/csv-tech-stack-checker/';
const comparisons = ['/compare/', '/builtwith-alternative/', '/wappalyzer-alternative/', '/vs-runsonwhat/'] as const;

function check(html: string, path: string, lang: string) {
  const { document } = new JSDOM(html).window;
  const url = site + path;
  expect(document.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(url);
  expect(document.documentElement.lang).toBe(lang);
  const name = document.querySelector('h1')!.textContent;
  const description = document.querySelector('h1 + p')!.textContent;
  const items = [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent!));
  const app = path === tool;
  expect(items).toEqual([
    { '@context': context, '@type': app ? 'WebApplication' : 'WebPage', name, description, url, inLanguage: lang },
    ...(app ? [{ '@context': context, '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'BulkTechStack', item: site + '/' },
      { '@type': 'ListItem', position: 2, name, item: url },
    ] }] : []),
  ]);
}

it.each([tool, ...comparisons] as const)('matches the static English copy on %s', path => {
  const body = renderToStaticMarkup(createElement(StaticPage, { path }));
  check(renderPage(shell, path).replace('<div id="root"></div>', () => body), path, 'en');
});

it.each(['fr', 'ja', 'pt'])('matches the %s landing page without inheriting home schema', lang => {
  const path = `/${lang}/`;
  check(renderDocument(shell, path), path, lang);
});

it('leaves unrelated English routes alone', () => {
  expect(renderPage(shell, '/about/')).not.toContain('application/ld+json');
});

it('emits WebApplication, 3-step BreadcrumbList, and FAQPage JSON-LD for /csv-batch-capacity-planner/', () => {
  const path = '/csv-batch-capacity-planner/' as const;
  const body = renderToStaticMarkup(createElement(StaticPage, { path }));
  const { document } = new JSDOM(
    renderPage(shell, path).replace('<div id="root"></div>', () => body)
  ).window;
  const items = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) =>
    JSON.parse(s.textContent!)
  );
  expect(items.map((item) => item['@type'])).toEqual([
    'WebApplication',
    'BreadcrumbList',
    'FAQPage',
  ]);
  expect(items[0].name).toBe(document.querySelector('h1')!.textContent);
  expect(items[0].description).toBe(document.querySelector('h1 + p')!.textContent);
  expect(items[1].itemListElement).toHaveLength(3);
  expect(items[2].mainEntity).toHaveLength(6);
});
