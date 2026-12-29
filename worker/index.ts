import { googleGateway } from '../analytics/gateway.mjs';
import { payment } from '../billing/payment.mjs';
import { handleSiteEvent, type EventEnv } from './siteEvents';

import { endpoint, widgetPath } from '../src/embed/contract';
import { appPath } from '../src/routes';
import { handleDns, type DnsEnv } from './dnsCheck';
import { serveWidget } from './widget';
export { DnsCheck } from './dnsCheck';

interface Env extends EventEnv, DnsEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname.startsWith('/metrics/')) return googleGateway(request);
    if (pathname.startsWith('/api/pay/')) return payment(request, env);
    if (pathname === endpoint) return handleDns(request, env);
    if (pathname === widgetPath) return serveWidget(request, env.ASSETS);
    if (pathname !== '/api/_site/events') {
      if (request.method === 'GET' || request.method === 'HEAD') {
        const page = appPath(pathname);
        const target = /^\/methodology\/?$/i.test(pathname) ? '/methodology/' :
          pathname === widgetPath.slice(0, -1) ? widgetPath : page;
        if (target !== '/404' && target !== pathname) {
          url.pathname = target;
          if (/^\/vendors\/*$/i.test(pathname)) url.hash = 'signals';
          return Response.redirect(url.href, 308);
        }
      }
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
      return new Response(request.method === 'HEAD' ? null : 'Page not found', {
        status: 404, headers: {
          'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Frame-Options': 'DENY',
          'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
        },
      });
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
