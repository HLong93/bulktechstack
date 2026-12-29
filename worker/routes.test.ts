import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { embedHtml, endpoint, widgetPath } from '../src/embed/contract';
import { PAGE_TITLES } from '../src/pageMeta';
import worker from './index';

const origin = 'https://bulktechstack.com';
const methodology = '/methodology/';
const read = (file: string) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const pages = Object.keys(PAGE_TITLES).filter(path => path !== '/404');
function fixture() {
  const assets = vi.fn(async (request: Request) => {
    const path = new URL(request.url).pathname;
    const headers = { 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'" };
    if (path === widgetPath) return new Response(read('src/embed/widget.html'), { headers });
    if (pages.includes(path) || path === methodology) return new Response(path, { headers });
    return new Response(null, { status: 404 });
  });
  const env = { ASSETS: { fetch: assets }, DB: { prepare: vi.fn() } };
  const get = (path: string, init?: RequestInit) => worker.fetch(new Request(origin + path, init), env);
  return { assets, get };
}

describe('standalone pages and existing routes', () => {
  it('keeps 13 canonical app pages, promoting the tenth legacy alias to an indexable document', async () => {
    const { get } = fixture();
    expect(pages).toHaveLength(13);
    const locations = [...read('public/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    expect(locations.sort()).toEqual([...pages, methodology].map(path => origin + path).sort());
    for (const path of [...pages, methodology]) {
      const response = await get(path);
      expect(response.headers.get('x-frame-options')).toBe('DENY');
      expect(await response.text()).toBe(path);
    }
    const source = read('src/embed/methodology.html');
    expect(source.match(/<h1>/g)).toHaveLength(1);
    const schema = JSON.parse(source.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
    expect(schema).toMatchObject({ '@type': 'AboutPage', url: origin + methodology, name: source.match(/<h1>([^<]*)<\/h1>/)![1] });
    expect(source).toContain(`rel="canonical" href="${schema.url}"`);
  });

  it('redirects old names directly without losing query strings or the vendors fragment', async () => {
    const { get, assets } = fixture();
    for (const [old, target] of Object.entries({
      'csv-studio': '/csv-tech-stack-checker/', alternatives: '/compare/', 'vs-builtwith': '/builtwith-alternative/',
      'vs-wappalyzer': '/wappalyzer-alternative/', 'runsonwhat-alternative': '/vs-runsonwhat/',
      support: '/contact/', security: '/privacy/', refund: '/refunds/', vendors: '/',
    })) {
      const response = await get(`/${old}/?v=1`);
      expect(response.status).toBe(308);
      expect(response.headers.get('location')).toBe(origin + target + '?v=1' + (old === 'vendors' ? '#signals' : ''));
    }
    expect(assets).not.toHaveBeenCalled();
  });

  it('does not open up unknown paths, website APIs or adjacent prefixes', async () => {
    const { get } = fixture();
    for (const path of ['/unknown/', '/methodology/other', widgetPath + 'extra', endpoint + '/extra', '/api/not-here']) {
      const response = await get(path);
      expect(response.status).toBe(404);
      expect(response.headers.get('x-frame-options')).toBe('DENY');
      expect(response.headers.get('x-robots-tag')).toBe('noindex');
    }
    for (const path of ['/api/pay/checkout', '/api/_site/events', endpoint]) {
      const response = await get(path);
      expect(response.status).toBe(405);
      expect(response.headers.has('access-control-allow-origin')).toBe(path === endpoint);
    }
  });

  it('only relaxes framing for the widget; discards incoming headers and pins script, style and API', async () => {
    const { get, assets } = fixture();
    const response = await get(widgetPath + '?input=ignored', { headers: { Cookie: 'fixture=1', Authorization: 'ignored' } });
    const [request] = assets.mock.calls[0];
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
    expect(await (await get(widgetPath, { method: 'HEAD' })).text()).toBe('');
    assets.mockResolvedValueOnce(new Response('Not the widget'));
    const unavailable = await get(widgetPath);
    expect(unavailable.status).toBe(503);
    expect(unavailable.headers.get('x-frame-options')).toBe('DENY');
  });
});
