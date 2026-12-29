import { googleGateway } from '../analytics/gateway.mjs';
import { payment } from '../billing/payment.mjs';
import { normalizeRoutePath } from '../src/normalizeRoutePath';
import { handleSiteEvent, type EventEnv } from './siteEvents';

interface Env extends EventEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname, search } = new URL(request.url);
    if (pathname.startsWith('/metrics/')) return googleGateway(request);
    if (/^\/api\/pay\/[^/]+\/?$/.test(pathname)) return payment(request, env);
    if (pathname === '/api/_site/events') {
      if (request.method !== 'POST') {
        return new Response(null, {
          status: 405,
          headers: { Allow: 'POST', 'Cache-Control': 'no-store' },
        });
      }
      return handleSiteEvent(request, env);
    }
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }

    // Static Assets serves canonical files first. Resolve only known legacy paths on a miss.
    const route = normalizeRoutePath(pathname);
    if (route.path !== '/404' && route.path !== pathname && ['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, {
        status: 308,
        headers: { Location: route.path + search + route.hash, 'Cache-Control': 'no-store' },
      });
    }
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return asset;
    return new Response(request.method === 'HEAD' ? null : `<!doctype html>
      <html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Page not found — BulkTechStack</title><main><h1>404 · Page not found</h1>
      <a href="/">Return to the DNS Observatory</a></main></html>`, {
      status: 404,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, follow', 'Cache-Control': 'no-store' },
    });
  },
};
