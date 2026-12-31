import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { expect, it } from 'vitest';
import shell from '../index.html?raw';
import { StaticPage } from '../src/StaticPage';
import { renderPage } from '../src/i18n/render';
import { renderDocument } from '../src/landing/document';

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
