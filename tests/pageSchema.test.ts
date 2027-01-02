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
const infoAndLegal = ['/pricing/', '/about/', '/contact/', '/privacy/', '/terms/', '/refunds/', '/cookies/'] as const;

function checkOg(document: Document, path: string, expectedImage = `${site}/press/bulktechstack-home.png`) {
  expect(document.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBeTruthy();
  expect(document.querySelector('meta[property="og:description"]')?.getAttribute('content')).toBeTruthy();
  expect(document.querySelector('meta[property="og:type"]')?.getAttribute('content')).toBe('website');
  expect(document.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(site + path);
  expect(document.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe(expectedImage);
}

function check(html: string, path: string, lang: string) {
  const { document } = new JSDOM(html).window;
  const url = site + path;
  expect(document.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(url);
  expect(document.documentElement.lang).toBe(lang);
  checkOg(document, path, path === '/pricing/' ? `${site}/press/bulktechstack-pricing.png` : `${site}/press/bulktechstack-home.png`);
  const name = document.querySelector('h1')!.textContent;
  const description = document.querySelector('h1 + p')!.textContent;
  const items = [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent!));
  const app = path === tool;
  expect(items).toEqual([
    app
      ? {
          '@context': context,
          '@type': 'WebApplication',
          name,
          description,
          url,
          inLanguage: lang,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web',
          offers: [
            {
              '@type': 'Offer',
              name: 'Free browser batch (up to 10 unique domains)',
              price: '0',
              priceCurrency: 'USD',
              url,
            },
            {
              '@type': 'Offer',
              name: 'CSV Pack (5 batches of up to 250 unique domains each, one-time)',
              price: '29',
              priceCurrency: 'USD',
              url: `${site}/pricing/`,
            },
          ],
        }
      : { '@context': context, '@type': 'WebPage', name, description, url, inLanguage: lang },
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

it.each(infoAndLegal)('emits WebPage JSON-LD and full OG tags on %s without app types', path => {
  const body = renderToStaticMarkup(createElement(StaticPage, { path }));
  const html = renderPage(shell, path).replace('<div id="root"></div>', () => body);
  check(html, path, 'en');
  expect(html).not.toMatch(/"@type"\s*:\s*"(?:Software|Web)Application"/);
});

it.each(['fr', 'ja', 'pt'])('matches the %s landing page without inheriting home schema', lang => {
  const path = `/${lang}/`;
  check(renderDocument(shell, path), path, lang);
});

it.each(['/', '/es/', '/de/'])('emits all 5 OG tags matching canonical on %s', path => {
  const { document } = new JSDOM(renderPage(shell, path)).window;
  checkOg(document, path);
});

it('omits canonical, og:url and route schema on /404', () => {
  const { document } = new JSDOM(renderDocument(shell, '/404.html')).window;
  expect(document.querySelector('link[rel=canonical]')).toBeNull();
  expect(document.querySelector('meta[property="og:url"]')).toBeNull();
  expect(document.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(0);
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
