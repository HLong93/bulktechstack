import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { renderPage } from '../src/i18n/render';
import { renderDocument } from '../src/landing/document';
import worker from './index';

const origin = 'https://bulktechstack.com';
const read = (rel: string) => readFileSync(new URL('../' + rel, import.meta.url), 'utf8');

const expectedFounderSameAs = [
  'https://www.youtube.com/@jamiehubuilds',
  'https://bsky.app/profile/jamiehubuilds.bsky.social',
  'https://x.com/jamiehubuilds',
  'https://dev.to/jamiehubuilds',
  'https://www.pinterest.com/jamiehubuilds/',
  'https://github.com/HLong93',
];

const expectedOrgSameAs = [
  ...expectedFounderSameAs,
  'https://hlongstudio.hashnode.dev/',
];

describe('GEO sameAs entity graph, llms-full.txt, and pricing.md (HLO-1401)', () => {
  it('embeds unified Organization + Person (@jamiehubuilds) sameAs graph with data-home-schema on / only', () => {
    const shell = read('index.html');
    expect(shell).toMatch(/<script type="application\/ld\+json" data-home-schema>/);

    const homeHtml = renderPage(shell, '/');
    const homeMatches = [...homeHtml.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
    expect(homeMatches).toHaveLength(1);

    const parsed = JSON.parse(homeMatches[0][1]) as {
      '@context': string;
      '@graph': Array<Record<string, unknown>>;
    };
    expect(parsed['@context']).toBe('https://schema.org');
    expect(parsed['@graph'].map((n) => n['@type'])).toEqual(['WebApplication', 'Organization', 'WebSite']);

    const org = parsed['@graph'][1] as Record<string, unknown>;
    expect(org['@id']).toBe('https://bulktechstack.com/#organization');
    expect(org.sameAs).toEqual(expectedOrgSameAs);
    expect(org.founder).toEqual({
      '@type': 'Person',
      '@id': 'https://bulktechstack.com/#founder',
      name: 'Jamie Hu',
      alternateName: '@jamiehubuilds',
      sameAs: expectedFounderSameAs,
    });
    expect(org.parentOrganization).toEqual({
      '@type': 'Organization',
      name: 'HLong Studio',
      alternateName: '@jamiehubuilds',
      sameAs: expectedOrgSameAs,
    });
    expect(JSON.stringify(parsed)).not.toMatch(/hlongwebstudio|aggregateRating|ratingValue/i);

    for (const nonHome of ['/csv-tech-stack-checker/', '/pricing/', '/privacy/', '/about/', '/es/', '/de/']) {
      const rendered = renderPage(shell, nonHome);
      expect(rendered).not.toContain('data-home-schema');
      expect(rendered).not.toContain('bulktechstack.com/#organization');
    }
    for (const staticLocale of ['/fr/', '/ja/', '/pt/']) {
      const rendered = renderDocument(shell, staticLocale);
      expect(rendered).not.toContain('data-home-schema');
      expect(rendered).not.toContain('bulktechstack.com/#organization');
    }
  });

  it('serves /llms-full.txt and /pricing.md with UTF-8 content types and public CDN caching', async () => {
    const llmsFull = read('public/llms-full.txt');
    const pricingMd = read('public/pricing.md');

    const env = {
      ASSETS: {
        fetch: vi.fn(async (req: Request) => {
          const p = new URL(req.url).pathname;
          if (p === '/llms-full.txt') {
            return new Response(llmsFull, { status: 200, headers: { 'Content-Type': 'text/plain' } });
          }
          if (p === '/pricing.md') {
            return new Response(pricingMd, { status: 200, headers: { 'Content-Type': 'application/octet-stream' } });
          }
          return new Response('<html>404</html>', { status: 404, headers: { 'Content-Type': 'text/html' } });
        }),
      },
      DB: { prepare: vi.fn() },
    };

    const llmsRes = await worker.fetch(new Request(origin + '/llms-full.txt'), env as never);
    expect(llmsRes.status).toBe(200);
    expect(llmsRes.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    expect(llmsRes.headers.get('Cache-Control')).toBe('public, max-age=0, must-revalidate');
    expect(llmsRes.headers.get('Cloudflare-CDN-Cache-Control')).toBe('public, max-age=300');
    expect(await llmsRes.text()).toBe(llmsFull);

    const pricingRes = await worker.fetch(new Request(origin + '/pricing.md'), env as never);
    expect(pricingRes.status).toBe(200);
    expect(pricingRes.headers.get('Content-Type')).toBe('text/markdown; charset=utf-8');
    expect(pricingRes.headers.get('Cache-Control')).toBe('public, max-age=0, must-revalidate');
    expect(pricingRes.headers.get('Cloudflare-CDN-Cache-Control')).toBe('public, max-age=300');
    expect(await pricingRes.text()).toBe(pricingMd);

    const pricingHead = await worker.fetch(new Request(origin + '/pricing.md', { method: 'HEAD' }), env as never);
    expect(pricingHead.status).toBe(200);
    expect(pricingHead.body).toBeNull();
    expect(pricingHead.headers.get('Content-Type')).toBe('text/markdown; charset=utf-8');
  });

  it('keeps public/llms-full.txt and public/pricing.md aligned with sitemap, pricing truth, and entity links', () => {
    const sitemap = read('public/sitemap.xml');
    const sitemapPages = new Set(Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => new URL(m[1]).pathname));
    const allowedStaticRefs = new Set(['/pricing.md', '/llms.txt', '/llms-full.txt']);

    const llmsFull = read('public/llms-full.txt');
    const pricingMd = read('public/pricing.md');

    expect(llmsFull.trim().length).toBeGreaterThanOrEqual(400);
    expect(pricingMd.trim().length).toBeGreaterThanOrEqual(80);
    expect(llmsFull).not.toMatch(/^\s*<!doctype\s+html/i);
    expect(pricingMd).not.toMatch(/^\s*<!doctype\s+html/i);

    for (const url of expectedOrgSameAs) {
      expect(llmsFull).toContain(url);
    }
    expect(llmsFull).not.toMatch(/hlongwebstudio/i);
    expect(pricingMd).not.toMatch(/hlongwebstudio/i);
    expect(llmsFull).toContain('No Google sign-in is required before payment');
    expect(pricingMd).toContain('No Google sign-in is required before payment');
    expect(llmsFull).not.toMatch(/(?:^|[.\n]\s*)(?:Sign in with Google before payment|Google sign-in is required before payment)/i);
    expect(pricingMd).not.toMatch(/(?:^|[.\n]\s*)(?:Sign in with Google before payment|Google sign-in is required before payment)/i);

    expect(llmsFull).toContain('US$29 CSV Pack');
    expect(llmsFull).toContain('up to 10 unique domains');
    expect(llmsFull).toContain('up to 250 unique domains');
    expect(llmsFull).toContain('https://bulktechstack.com/mxtoolbox-alternative/');
    expect(llmsFull).toContain('https://bulktechstack.com/csv-batch-capacity-planner/');
    expect(llmsFull).toContain('https://bulktechstack.com/vs-builtwith/');
    expect(llmsFull).toContain('https://bulktechstack.com/wappalyzer-alternative/');

    expect(pricingMd).toContain('$0');
    expect(pricingMd).toContain('Up to 10 unique domains');
    expect(pricingMd).toContain('$29 USD one-time');
    expect(pricingMd).toContain('5 batches of up to 250 unique domains each');
    expect(pricingMd).toContain('Pro and Agency tiers are planned and are not available for checkout');

    const extractOwnUrls = (text: string) =>
      Array.from(text.matchAll(/https:\/\/bulktechstack\.com\/[^\s)>`"]*/g), (m) => m[0].replace(/[.,;:]+$/, ''));

    const llmsPaths = new Set<string>();
    for (const rawUrl of extractOwnUrls(llmsFull)) {
      const p = new URL(rawUrl).pathname;
      expect(sitemapPages.has(p) || allowedStaticRefs.has(p), `Unexpected URL in llms-full.txt: ${rawUrl}`).toBe(true);
      llmsPaths.add(p);
    }
    // Every canonical page in sitemap.xml must be referenced in llms-full.txt.
    const missingFromLlmsFull = [...sitemapPages].filter((p) => !llmsPaths.has(p));
    expect(missingFromLlmsFull).toEqual([]);

    for (const rawUrl of extractOwnUrls(pricingMd)) {
      const p = new URL(rawUrl).pathname;
      expect(sitemapPages.has(p) || allowedStaticRefs.has(p), `Unexpected URL in pricing.md: ${rawUrl}`).toBe(true);
    }
  });
});
