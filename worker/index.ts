import { googleGateway } from '../analytics/gateway.mjs';
import { payment } from '../billing/payment.mjs';
import { handleSiteEvent, type EventEnv } from './siteEvents';
import { missingTranslation } from '../src/i18n/home';

interface Env extends EventEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/metrics/')) return googleGateway(request);
    if (pathname.startsWith('/api/pay/')) return payment(request, env);
    if (missingTranslation(pathname)) {
      return new Response(request.method === 'HEAD' ? null : 'Not found', {
        status: 404, headers: { 'X-Robots-Tag': 'noindex', 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
    if (pathname !== '/api/_site/events') {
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
