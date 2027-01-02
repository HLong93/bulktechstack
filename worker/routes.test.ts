import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { embedHtml, endpoint, widgetPath } from '../src/embed/contract';
import { normalizeRoutePath, STATIC_DOCUMENT_PATHS } from '../src/normalizeRoutePath';
import { PAGE_TITLES } from '../src/pageMeta';
import worker from './index';

const origin = 'https://bulktechstack.com';
const read = (file: string) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const errorPage = read('public/404.html');
const sitemap = read('public/sitemap.xml');
const pages = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), m => new URL(m[1]).pathname);
const aliases = {
  '/csv-studio': '/csv-tech-stack-checker/', '/alternatives': '/compare/',
  '/builtwith-alternative': '/vs-builtwith/',
  '/vs-wappalyzer': '/wappalyzer-alternative/',
  '/runsonwhat-alternative': '/vs-runsonwhat/',
  '/support': '/contact/', '/security': '/privacy/', '/refund': '/refunds/', '/vendors': '/#signals',
};

function fixture(asset?: () => Response) {
  const fetch = vi.fn(async (req: Request) => {
    if (asset) return asset();
    const path = new URL(req.url).pathname;
    const secHeaders = { 'Content-Type': 'text/html', 'X-Frame-Options': 'DENY' };
    if (path === widgetPath) return new Response(read('src/embed/widget.html'), { headers: secHeaders });
    if (path === '/404') return new Response(errorPage, { headers: secHeaders });
    if (pages.includes(path)) return new Response(path, { headers: secHeaders });
    return new Response(errorPage, { status: 404, headers: secHeaders });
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
    expect(pages).toHaveLength(41);
    const lastmods = Array.from(sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g), m => m[1]);
    expect(lastmods).toHaveLength(41);
    const today = new Date().toISOString().slice(0, 10);
    for (const value of lastmods) {
      expect(value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const parsed = new Date(`${value}T00:00:00Z`);
      expect(Number.isNaN(parsed.getTime())).toBe(false);
      expect(parsed.toISOString().slice(0, 10)).toBe(value);
      expect(value <= today).toBe(true);
    }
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
      expect(res.headers.get('X-Frame-Options')).toBe('DENY');
      if (path !== '/') expect((await send(path.slice(0, -1).toUpperCase())).headers.get('Location')).toBe(path);
    }
  });

  it.each(['/bulk-mx-lookup', '/bulk-spf-dmarc-checker', '/bulk-nameserver-lookup', '/cli-and-extension',
    '/bulk-dmarc-checker', '/bulk-spf-lookup', '/agency-tech-stack-audit',
    '/bulk-dkim-checker', '/bulk-caa-dnssec-checker', '/bulk-security-headers-guide'])('canonicalizes %s without swallowing unknown children', async path => {
    const { send } = fixture();
    const response = await send(path + '?source=test');
    expect(response.status).toBe(308);
    expect(response.headers.get('Location')).toBe(path + '/?source=test');
    expect((await send(path + '/missing/')).status).toBe(404);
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

  it.each(['/404', '/404.html', '/unknown', '/pricing/missing/', '/missing.html', '/assets/missing.js', '/methodology/other', widgetPath + 'extra'])
    ('returns a non-indexable standalone 404 for %s', async path => {
      const { send } = fixture();
      const res = await send(path + '?secret=redact', { headers: { 'Sec-Fetch-Mode': 'navigate' } });
      expect(res.status).toBe(404);
      expect(res.headers.get('X-Robots-Tag')).toContain('noindex');
      expect(res.headers.get('X-Frame-Options')).toBe('DENY');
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

describe('standalone methodology and embed widget', () => {
  it('publishes /methodology/ with AboutPage JSON-LD and canonical metadata', () => {
    const source = read('src/embed/methodology.html');
    expect(source.match(/<h1>/g)).toHaveLength(1);
    const schema = JSON.parse(source.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
    expect(schema).toMatchObject({
      '@type': 'AboutPage',
      url: origin + '/methodology/',
      name: source.match(/<h1>([^<]*)<\/h1>/)![1],
    });
    expect(source).toContain(`rel="canonical" href="${schema.url}"`);
  });

  it('protects unknown embed/API prefixes and method boundaries', async () => {
    const { send } = fixture();
    for (const path of [endpoint + '/extra', '/api/not-here']) {
      const response = await send(path);
      expect(response.status).toBe(404);
      expect(response.headers.get('X-Frame-Options')).toBe('DENY');
      expect(response.headers.get('X-Robots-Tag')).toContain('noindex');
    }
    for (const path of ['/api/pay/checkout', '/api/_site/events', endpoint]) {
      const response = await send(path);
      expect(response.status).toBe(405);
      expect(response.headers.has('access-control-allow-origin')).toBe(path === endpoint);
    }
  });

  it('only relaxes framing for the widget; discards incoming headers and pins script, style and API', async () => {
    const { send, fetch } = fixture();
    const response = await send(widgetPath + '?input=ignored', { headers: { Cookie: 'fixture=1', Authorization: 'ignored' } });
    const [request] = fetch.mock.calls[0];
    expect(request.url).toBe(origin + widgetPath);
    expect([...request.headers]).toEqual([]);
    expect(response.headers.has('set-cookie')).toBe(false);
    expect(response.headers.has('x-frame-options')).toBe(false);
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('x-robots-tag')).toContain('noindex');
    const csp = response.headers.get('content-security-policy')!;
    expect(csp).toContain('frame-ancestors *; sandbox allow-scripts;');
    expect(csp).toContain(`connect-src ${origin + endpoint};`);
    expect(csp).not.toMatch(/unsafe-|allow-same-origin|allow-forms|allow-popups/);
    const html = await response.text();
    for (const tag of ['script', 'style']) {
      const content = html.split(`<${tag}>`)[1].split(`</${tag}>`)[0];
      expect(csp).toContain(`${tag}-src 'sha256-${createHash('sha256').update(content).digest('base64')}'`);
    }
    expect(embedHtml).toContain(`src="${origin + widgetPath}"`);
    expect(embedHtml).toContain('sandbox="allow-scripts" credentialless');
    expect(embedHtml).toContain('rel="nofollow noopener noreferrer">bulktechstack.com</a>');
    expect(await (await send(widgetPath, { method: 'HEAD' })).text()).toBe('');
    fetch.mockResolvedValueOnce(new Response('Not the widget'));
    const unavailable = await send(widgetPath);
    expect(unavailable.status).toBe(503);
    expect(unavailable.headers.get('x-frame-options')).toBe('DENY');
  });
});

describe('/llms.txt response headers', () => {
  const headers = { 'Content-Type': 'text/plain', ETag: '"llms"', 'Last-Modified': 'Thu, 31 Dec 2026 12:00:00 GMT' };
  const bytes = new TextEncoder().encode('BulkTechStack — CSV\r\n');

  it.each(['GET', 'HEAD'])('declares UTF-8 for %s without changing bytes, validators or caching', async method => {
    const { send } = fixture(() => new Response(bytes, { headers }));
    for (const path of ['/llms.txt', '/llms.txt?source=test']) {
      const res = await send(path, { method });
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
      expect(res.headers.get('ETag')).toBe(headers.ETag);
      expect(res.headers.get('Last-Modified')).toBe(headers['Last-Modified']);
      if (method === 'HEAD') expect(res.body).toBeNull();
      else expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
      if (path === '/llms.txt') {
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=0, must-revalidate');
        expect(res.headers.get('Cloudflare-CDN-Cache-Control')).toBe('public, max-age=300');
      } else expectPrivate(res);
    }
  });

  it.each([304, 404])('preserves the original type and validator policy on %i', async status => {
    const { send } = fixture(() => new Response(null, { status, headers }));
    const res = await send('/llms.txt');
    expect(res.status).toBe(status);
    expect(res.headers.get('Content-Type')).toBe('text/plain');
    expect(res.headers.get('ETag')).toBe(status === 304 ? headers.ETag : null);
    if (status === 404) expectPrivate(res);
  });

  it.each(['/robots.txt', '/other/llms.txt', '/LLMS.txt'])('leaves %s untouched', async path => {
    const { send } = fixture(() => new Response(bytes, { headers }));
    expect((await send(path)).headers.get('Content-Type')).toBe('text/plain');
  });

  it.each(['POST', 'OPTIONS'])('rejects %s before fetching assets', async method => {
    const { send, fetch } = fixture();
    const res = await send('/llms.txt', { method });
    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('GET, HEAD');
    expect(res.headers.has('Content-Type')).toBe(false);
    expectPrivate(res);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('cache isolation', () => {
  it('only gives immutable caching to successful versioned assets, never misses or private responses', async () => {
    const path = '/assets/index-Ab12_x-Y.js';
    const { send } = fixture(() => new Response('ok', { headers: { ETag: '"asset"' } }));
    const ok = await send(path);
    expect(ok.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(ok.headers.get('ETag')).toBe('"asset"');
    for (const file of ['/4e8a1c6d9b2f5a73c0e4d8b1f6a39c52.txt', '/BingSiteAuth.xml', '/assets/app.js']) expectPrivate(await send(file));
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

  it('serves /brand/logo.svg and /press/*.png with explicit image MIME and public cache, while missing press files return 404', async () => {
    const fetch = vi.fn(async (req: Request) => {
      const path = new URL(req.url).pathname;
      if (path === '/brand/logo.svg') return new Response('<svg/>', { headers: { 'Content-Type': 'image/svg+xml' } });
      if (path === '/press/bulktechstack-home.png') return new Response('png', { headers: { 'Content-Type': 'image/png' } });
      if (path === '/404') return new Response(errorPage, { headers: { 'Content-Type': 'text/html', 'X-Frame-Options': 'DENY' } });
      return new Response(errorPage, { status: 404, headers: { 'Content-Type': 'text/html', 'X-Frame-Options': 'DENY' } });
    });
    const env = { ASSETS: { fetch }, DB: { prepare: vi.fn() } };
    const logo = await worker.fetch(new Request(origin + '/brand/logo.svg'), env);
    expect(logo.status).toBe(200);
    expect(logo.headers.get('Content-Type')).toMatch(/^image\/svg\+xml\b/i);
    expect(logo.headers.get('Cache-Control')).toBe('public, max-age=86400');
    const shot = await worker.fetch(new Request(origin + '/press/bulktechstack-home.png'), env);
    expect(shot.status).toBe(200);
    expect(shot.headers.get('Content-Type')).toBe('image/png');
    expect(shot.headers.get('Cache-Control')).toBe('public, max-age=86400');
    const miss = await worker.fetch(new Request(origin + '/press/missing.png'), env);
    expect(miss.status).toBe(404);
  });

  it('sends plan, checkout and webhook requests to billing, never to assets', async () => {
    const { send, fetch } = fixture();
    const plan = await send('/api/pay/plan');
    expect(plan.status).toBe(200);
    expect(await plan.json()).toMatchObject({ ready: false, plan: 'free' });
    const checkout = await send('/api/pay/checkout', {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}',
    });
    expect(checkout.status).toBe(503);
    const recoveryGet = await send('/api/pay/recovery');
    expect(recoveryGet.status).toBe(405);
    const claimGet = await send('/api/pay/claim');
    expect(claimGet.status).toBe(405);
    const webhook = await send('/api/pay/webhook');
    expect(webhook.status).toBe(405);
    for (const res of [plan, checkout, recoveryGet, claimGet, webhook]) expectPrivate(res);
    expect(fetch).not.toHaveBeenCalled();
  });
});
