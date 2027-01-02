import { describe, expect, it } from 'vitest';
import shell from '../../index.html?raw';
import sitemap from '../../public/sitemap.xml?raw';
import { PAGE_TITLES, type CanonicalPath } from '../pageMeta';
import { renderPage } from './render';

const site = 'https://bulktechstack.com';
const homes = { en: '/', es: '/es/', de: '/de/' } as const;
const allHomes = { en: '/', es: '/es/', de: '/de/', fr: '/fr/', ja: '/ja/', pt: '/pt/' } as const;
const expected = Object.entries({ ...allHomes, 'x-default': '/' }).map(([lang, path]) => [lang, site + path]);
const urls = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(match => match[1]);

function links(markup: string) {
  return [...markup.matchAll(/<(?:xhtml:)?link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)]
    .map(match => match.slice(1));
}

describe('product home language cluster', () => {
  it.each(['en', 'es', 'de'] as const)('publishes an identical, self-inclusive %s cluster in source and sitemap', lang => {
    const url = site + homes[lang];
    const html = renderPage(shell, homes[lang]);
    expect(html).toContain(`<html lang="${lang}"`);
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    expect(html).toContain(`rel="canonical" href="${url}"`);
    expect(links(html)).toEqual(expected);
    const entries = urls.filter(entry => entry.includes(`<loc>${url}</loc>`));
    expect(entries).toHaveLength(1);
    expect(links(entries[0])).toEqual(expected);
    const anchors = html.match(/<a [^>]+>/gi) ?? [];
    for (const [code, path] of Object.entries(allHomes)) {
      expect(anchors.some(tag => tag.includes(`href="${path}"`) && tag.toLowerCase().includes(`hreflang="${code}"`))).toBe(true);
    }
    expect(html).not.toMatch(/http-equiv="refresh"|location\.(assign|replace)\(/i);
  });

  it('preserves all canonical app pages and does not claim translations of English-only pages', () => {
    const paths = (Object.keys(PAGE_TITLES) as CanonicalPath[]).filter(path => path !== '/404');
    expect(paths).toHaveLength(17);
    expect(urls).toHaveLength(41);
    for (const path of paths) {
      const entry = urls.find(url => url.includes(`<loc>${site + path}</loc>`));
      expect(entry).toBeDefined();
      const html = renderPage(shell, path);
      expect(html).toContain(`rel="canonical" href="${site + path}"`);
      if (path !== '/') {
        expect(links(html)).toEqual([]);
        expect(links(entry!)).toEqual([]);
      }
    }
  });

  it.each([
    ['/csv-studio/', '/csv-tech-stack-checker/'], ['/alternatives/', '/compare/'],
    ['/vs-wappalyzer/', '/wappalyzer-alternative/'],
    ['/runsonwhat-alternative/', '/vs-runsonwhat/'],
    ['/support/', '/contact/'], ['/security/', '/privacy/'], ['/refund/', '/refunds/'], ['/vendors/', '/'],
  ])('keeps %s canonicalized to %s without inheriting the home cluster', (alias, target) => {
    const html = renderPage(shell, alias);
    expect(html).toContain(`rel="canonical" href="${site + target}"`);
    expect(links(html)).toEqual([]);
    expect(sitemap).not.toContain(`<loc>${site + alias}</loc>`);
  });

  it.each(['es', 'de'] as const)('renders %s content and one schema entry per visible FAQ without JS', lang => {
    const html = renderPage(shell, homes[lang]);
    const body = html.split('<body>')[1];
    expect(html).toMatch(/<title>[^<]+<\/title>/);
    expect(html).toMatch(/<meta name="description" content="[^"]+"/);
    expect(body.match(/<h1\b/g)).toHaveLength(1);
    expect(body).toContain(lang === 'es' ? '¿Adónde llega el correo' : 'Eine Domain, mehrere Kundennummern?');
    expect(body).toContain('href="/csv-tech-stack-checker/"');
    expect(body).toContain('href="/pricing/"');
    expect(body).toContain('CSV Pack · $29');
    const schema = [...html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map(m => JSON.parse(m[1]));
    expect(schema).toHaveLength(2);
    expect(schema[0]).toMatchObject({ '@type': 'SoftwareApplication', url: site + homes[lang], offers: { price: '29', priceCurrency: 'USD' } });
    const visible = [...body.matchAll(/<article><h3>([^<]+)<\/h3><p>([^<]+)<\/p><\/article>/g)];
    expect(visible).toHaveLength(8);
    expect(schema[1]).toEqual({
      '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: lang,
      mainEntity: visible.map(([, name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })),
    });
  });

  it('strips all external Google Fonts links on /de/ (HLO-548)', () => {
    const html = renderPage(shell, '/de/');
    expect(html).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/i);
  });
});
