import { googleGateway } from '../analytics/gateway.mjs';
import { payment } from '../billing/payment.mjs';
import { handleSiteEvent, type EventEnv } from './siteEvents';

interface Env extends EventEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname.startsWith('/metrics/')) return googleGateway(request);
    if (new URL(request.url).pathname.startsWith('/api/pay/')) return payment(request, env);
    if (new URL(request.url).pathname !== '/api/_site/events') {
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
