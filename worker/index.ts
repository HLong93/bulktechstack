import { googleGateway } from '../analytics/gateway.mjs';
import { payment } from '../billing/payment.mjs';
import { handleSiteEvent, type EventEnv } from './siteEvents';
import { countCheckout, handleFunnel } from './funnel';

interface Env extends EventEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env, ctx?: { waitUntil(task: Promise<void>): void }): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path.startsWith('/metrics/')) return googleGateway(request);
    if (path.startsWith('/api/pay/')) return payment(request, env, (ref: string, issued303: boolean) => {
      ctx?.waitUntil(countCheckout(request, env, ref, issued303));
    });
    if (path === '/_funnel') return handleFunnel(request, env);
    // Assets' automatic HTML normalization would otherwise serve /404 as 200.
    if (['/404', '/404/', '/404.html'].includes(path)) {
      const page = await env.ASSETS.fetch(new Request(new URL('/404', url)));
      const headers = new Headers(page.headers);
      headers.set('Cache-Control', 'no-store');
      headers.set('X-Robots-Tag', 'noindex');
      return new Response(request.method === 'HEAD' ? null : page.body, { status: 404, headers });
    }
    if (path !== '/api/_site/events') {
      return env.ASSETS.fetch(request);
    }
    if (request.method !== 'POST') {
      return new Response(null, {
        status: 405,
        headers: { Allow: 'POST', 'Cache-Control': 'no-store' },
      });
    }
    return handleSiteEvent(request, env);
  },
};
