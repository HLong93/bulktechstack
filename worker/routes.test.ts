import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { normalizeRoutePath, STATIC_DOCUMENT_PATHS } from '../src/normalizeRoutePath';
import { PAGE_TITLES } from '../src/pageMeta';
import worker from './index';

const origin = 'https://bulktechstack.com';
const errorPage = readFileSync(new URL('../public/404.html', import.meta.url), 'utf8');
const sitemap = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
const pages = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), m => new URL(m[1]).pathname);
const aliases = {
  '/csv-studio': '/csv-tech-stack-checker/', '/alternatives': '/compare/',
  '/vs-wappalyzer': '/wappalyzer-alternative/',
  '/runsonwhat-alternative': '/vs-runsonwhat/', '/methodology': '/about/',
  '/support': '/contact/', '/security': '/privacy/', '/refund': '/refunds/', '/vendors': '/#signals',
};

function fixture(asset?: () => Response) {
  const fetch = vi.fn(async (req: Request) => {
    if (asset) return asset();
    const path = new URL(req.url).pathname;
    if (path === '/404') return new Response(errorPage);
    if (pages.includes(path)) return new Response(path, { headers: { 'Content-Type': 'text/html' } });
    return new Response(errorPage, { status: 404 });
  });
  const env = { ASSETS: { fetch }, DB: { prepare: vi.fn() } };
  const send = (path: string, init?: RequestInit) => worker.fetch(new Request(origin + path, init), env);
  return { fetch, send };
}

function expectPrivate(response: Response) {
  expect(response.headers.get('Cache-Control')).toContain('no-store');
  expect(response.headers.has('Cloudflare-CDN-Cache-Control')).toBe(false);
  expect(response.headers.has('CDN-Cache-Control')).toBe(false);
}

describe('public route contract', () => {
  it('keeps the sitemap, build and page normalizer aligned', async () => {
    expect(pages).toHaveLength(18);
    expect(pages.slice().sort()).toEqual([
      ...Object.keys(PAGE_TITLES).filter(p => p !== '/404'),
      ...STATIC_DOCUMENT_PATHS,
    ].sort());
    const { send } = fixture();
    for (const path of pages) {
      const res = await send(path);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe(path);
      expect(res.headers.get('Cloudflare-CDN-Cache-Control')).toBe('public, max-age=300');
      if (path !== '/') expect((await send(path.slice(0, -1).toUpperCase())).headers.get('Location')).toBe(path);
    }
  });

  it.each(Object.entries(aliases))('redirects %s once, preserving query and client anchors', async (alias, target) => {
    const { fetch, send } = fixture();
    const [path, hash] = target.split('#');
    const search = '?topic=csv%2Bpack&x=2';
    const res = await send(alias.toUpperCase() + '/' + search, { method: 'HEAD' });
    expect(res.status).toBe(308);
    expect(res.headers.get('Location')).toBe(path + search + (hash ? '#' + hash : ''));
    expect(res.body).toBeNull();
    expectPrivate(res);
    expect(fetch).not.toHaveBeenCalled();
    expect(normalizeRoutePath(alias + search + '#section')).toEqual({ path, search, hash: hash ? '#' + hash : '#section' });
    expect((await send(path + search)).status).toBe(200);
  });

  it.each(['/404', '/404.html', '/unknown', '/pricing/missing/', '/missing.html', '/assets/missing.js'])
    ('returns a non-indexable standalone 404 for %s', async path => {
      const { send } = fixture();
      const res = await send(path + '?secret=redact', { headers: { 'Sec-Fetch-Mode': 'navigate' } });
      expect(res.status).toBe(404);
      expect(res.headers.get('X-Robots-Tag')).toContain('noindex');
      expectPrivate(res);
      const body = await res.text();
      expect(body).toContain('<h1>Page not found</h1>');
      expect(body).not.toMatch(/canonical|<script|redact/i);
      const head = await send(path, { method: 'HEAD' });
      expect(head.status).toBe(404);
      expect(head.body).toBeNull();
    });

  it('does not turn an error page validator into a successful asset revalidation', async () => {
    const { send, fetch } = fixture();
    fetch.mockResolvedValueOnce(new Response(null, { status: 304, headers: { 'Content-Type': 'text/html' } }));
    const res = await send('/assets/missing-AbCd0123.js', { headers: { 'If-None-Match': '"error"' } });
    expect(res.status).toBe(404);
    expectPrivate(res);
    expect(await res.text()).toBe(errorPage);
    expect(fetch.mock.calls[1][0].headers.has('If-None-Match')).toBe(false);
  });

  it('does not redirect writes or deindex a missing canonical build artifact', async () => {
    const { send, fetch } = fixture(() => new Response(null, { status: 404 }));
    const post = await send('/support', { method: 'POST' });
    expect(post.status).toBe(405);
    expectPrivate(post);
    expect(fetch).not.toHaveBeenCalled();
    const unavailable = await send('/contact/');
    expect(unavailable.status).toBe(503);
    expectPrivate(unavailable);
  });
});

describe('cache isolation', () => {
  it('only gives immutable caching to successful versioned assets, never misses or private responses', async () => {
    const path = '/assets/index-Ab12_x-Y.js';
    const { send } = fixture(() => new Response('ok', { headers: { ETag: '"asset"' } }));
    const ok = await send(path);
    expect(ok.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(ok.headers.get('ETag')).toBe('"asset"');
    for (const file of ['/indexnow-key.txt', '/BingSiteAuth.xml', '/assets/app.js']) expectPrivate(await send(file));
    for (const url of [path, '/pricing/']) {
      expectPrivate(await send(url + '?waffo=return'));
      expectPrivate(await send(url, { headers: { Cookie: 'fixture=1' } }));
      expectPrivate(await send(url, { headers: { Authorization: 'fixture' } }));
    }
    for (const status of [200, 404, 503]) {
      const { send } = fixture(() => new Response(null, { status, headers: {
        'CDN-Cache-Control': 'public', 'Cloudflare-CDN-Cache-Control': 'public',
        'Cache-Control': 'public, immutable', ...(status === 200 ? { 'Set-Cookie': 'fixture=1' } : {}),
      } }));
      const res = await send(path);
      expectPrivate(res);
      if (status === 200) expect(res.headers.has('Set-Cookie')).toBe(true);
    }
  });

  it('never promotes a restricted, varying or non-HTML response to public page caching', async () => {
    for (const [name, value] of [
      ['Cache-Control', 'no-store'], ['CDN-Cache-Control', 'private'],
      ['Cloudflare-CDN-Cache-Control', 'no-store'], ['Content-Type', 'application/json'],
      ['Vary', '*'], ['Vary', 'Cookie'], ['Vary', 'Accept-Encoding, Authorization'],
    ]) {
      const { send } = fixture(() => new Response('ok', { headers: { 'Content-Type': 'text/html', [name]: value } }));
      expectPrivate(await send('/pricing/'));
    }
  });

  it('preserves account headers and never caches the sign-in page or session changes', async () => {
    const { fetch } = fixture();
    const env = {
      ASSETS: { fetch }, DB: { prepare: vi.fn() },
      WAFFO_CHECKOUT: JSON.stringify({ origin, mode: 'prod', store: 'fixture', merchant: 'fixture' }),
    };
    const account = await worker.fetch(new Request(origin + '/api/pay/account'), env);
    expect(account.status).toBe(200);
    expect(account.headers.get('Content-Security-Policy')).toContain("'nonce-");
    const logout = await worker.fetch(new Request(origin + '/api/pay/logout', {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}',
    }), env);
    expect(logout.status).toBe(200);
    for (const res of [account, logout]) {
      expectPrivate(res);
      expect(res.headers.has('Set-Cookie')).toBe(true);
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(env.DB.prepare).not.toHaveBeenCalled();
  });

  it('sends plan, checkout and webhook requests to billing, never to assets', async () => {
    const { send, fetch } = fixture();
    const plan = await send('/api/pay/plan');
    expect(plan.status).toBe(200);
    expect(await plan.json()).toMatchObject({ ready: false, plan: 'free' });
    const checkout = await send('/api/pay/checkout', {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}',
    });
    expect(checkout.status).toBe(401);
    const webhook = await send('/api/pay/webhook');
    expect(webhook.status).toBe(405);
    for (const res of [plan, checkout, webhook]) expectPrivate(res);
    expect(fetch).not.toHaveBeenCalled();
  });
});
