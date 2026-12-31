import { googleGateway } from '../analytics/gateway.mjs';
import { payment } from '../billing/payment.mjs';
import { endpoint, widgetPath } from '../src/embed/contract';
import { resolvePublicRoute } from '../src/normalizeRoutePath';
import { handleDns, type DnsEnv } from './dnsCheck';
import { countCheckout, countCheckoutUnavailable, handleFunnel } from './funnel';
import { handleSiteEvent, readBody, type EventEnv } from './siteEvents';
import { serveWidget } from './widget';
export { DnsCheck } from './dnsCheck';

interface Env extends EventEnv, DnsEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const noStore = { 'Cache-Control': 'private, no-store' };
const publicFiles = new Set(['/robots.txt', '/sitemap.xml', '/llms.txt', '/favicon.svg', '/clarity-consent.js', '/brand/logo.svg']);
const publicPress = /^\/press\/[a-z0-9-]+\.png$/;
const fingerprinted = /^\/assets\/[^/]+-[\w-]{8}\.(?:js|css)$/;

function canShare(request: Request, url: URL, headers: Headers): boolean {
  if (url.search || request.headers.has('Cookie') || request.headers.has('Authorization') ||
      headers.has('Set-Cookie')) return false;
  // Only compression may vary on a public build artifact. Never loosen an
  // origin restriction, including one addressed only to a CDN.
  const vary = headers.get('Vary');
  if (vary && vary.trim().toLowerCase() !== 'accept-encoding') return false;
  return !['Cache-Control', 'CDN-Cache-Control', 'Cloudflare-CDN-Cache-Control']
    .some(name => /\b(private|no-store)\b/i.test(headers.get(name) ?? ''));
}

async function serveStatic(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { ...noStore, Allow: 'GET, HEAD' } });
  }

  const { pathname } = url;
  if (pathname === widgetPath.slice(0, -1)) {
    return new Response(null, {
      status: 308, headers: { ...noStore, Location: widgetPath + url.search },
    });
  }
  const directory = pathname.replace(/\/index\.html$/, '/');
  const route = resolvePublicRoute(directory);
  // Only actual build directories have an index.html, not legacy aliases.
  const page = route.path !== '/404' && (directory === pathname || directory === route.path);
  if (page && route.path !== pathname) {
    return new Response(null, {
      status: 308, headers: { ...noStore, Location: route.path + url.search + route.hash },
    });
  }

  // Keep Assets' HTML redirects (including /404.html → /404 → 200) out of
  // the document router. Static files still resolve through the build manifest.
  const file = /\.[^/]+$/.test(pathname) && !/\.html?$/i.test(pathname);
  let asset = page || file ? await env.ASSETS.fetch(request) : null;
  if (page && asset?.status === 404) {
    // A missing build artifact is a temporary outage, not a deleted canonical URL.
    return new Response(null, { status: 503, headers: { ...noStore, 'Retry-After': '60' } });
  }

  // A validator matching the 404 document can turn a file miss into a 304.
  // Read the clean error page without forwarding query, cookies or validators.
  let status = asset?.status ?? 404;
  const html = /^text\/html\b/i.test(asset?.headers.get('Content-Type') ?? '');
  if (!asset || (!page && (asset.headers.has('Location') || (html && (status === 200 || status === 304))))) {
    asset = await env.ASSETS.fetch(new Request(new URL('/404', url), { method: request.method }));
    status = 404;
  }
  const headers = new Headers(asset.headers);
  headers.set('Cache-Control', noStore['Cache-Control']);
  headers.delete('Cloudflare-CDN-Cache-Control');
  headers.delete('CDN-Cache-Control');
  if (status === 404) {
    headers.set('X-Robots-Tag', 'noindex, follow');
    headers.set('X-Frame-Options', 'DENY');
    headers.delete('ETag');
    headers.delete('Last-Modified');
  } else if ((status === 200 || status === 304) && canShare(request, url, asset.headers)) {
    if (fingerprinted.test(pathname)) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (publicPress.test(pathname) || pathname === '/brand/logo.svg') {
      headers.set('Content-Type', pathname.endsWith('.svg') ? 'image/svg+xml; charset=utf-8' : 'image/png');
      headers.set('Cache-Control', 'public, max-age=86400');
      headers.set('Cloudflare-CDN-Cache-Control', 'public, max-age=86400');
    } else if ((page && html) || publicFiles.has(pathname)) {
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
      headers.set('Cloudflare-CDN-Cache-Control', 'public, max-age=300');
    }
  }
  return new Response(request.method === 'HEAD' ? null : asset.body, { status, headers });
}

export default {
  async fetch(request: Request, env: Env, ctx?: { waitUntil(task: Promise<void>): void }): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname.startsWith('/metrics/')) return googleGateway(request);
    if (/^\/api\/pay\/[^/]+\/*$/.test(pathname)) {
      const isCheckoutPost = request.method === 'POST' && /^\/api\/pay\/checkout\/*$/.test(pathname);
      const checkoutCopy = isCheckoutPost ? request.clone() : null;
      let started = false;
      const response = await payment(request, env, (ref: string, issued303: boolean) => {
        started = true;
        ctx?.waitUntil(countCheckout(request, env, ref, issued303));
      });
      if (isCheckoutPost && response.status === 503 && !started) {
        const observe503 = (async () => {
          let sku: string | undefined;
          try {
            const parsed = await readBody(checkoutCopy!, 4096);
            if (
              parsed &&
              typeof parsed === 'object' &&
              !Array.isArray(parsed) &&
              typeof (parsed as { sku?: unknown }).sku === 'string'
            ) {
              sku = (parsed as { sku: string }).sku;
            }
          } catch { /* unreadable/invalid JSON */ }
          if (sku === 'csv') {
            await countCheckoutUnavailable(request, env, { sku });
          }
        })().catch(() => {});
        if (ctx) ctx.waitUntil(observe503);
        else await observe503;
      } else if (checkoutCopy) {
        void checkoutCopy.body?.cancel().catch(() => {});
      }
      return response;
    }
    if (pathname === '/_funnel') return handleFunnel(request, env);
    if (pathname === endpoint) return handleDns(request, env);
    if (pathname === widgetPath) return serveWidget(request, env.ASSETS);
    if (pathname === '/api/_site/events') {
      if (request.method !== 'POST') {
        return new Response(null, { status: 405, headers: { ...noStore, Allow: 'POST' } });
      }
      return handleSiteEvent(request, env);
    }
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return Response.json({ error: 'NOT_FOUND' }, { status: 404, headers: { ...noStore, 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex' } });
    }
    return serveStatic(request, env, url);
  },
};
