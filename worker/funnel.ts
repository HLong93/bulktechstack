import { isFunnelHit } from '../src/analytics/funnelContract';
import { isProbe, readBody, withinLimit, type EventEnv } from './siteEvents';

const release = 'csv-pack-v1';
const origin = 'https://bulktechstack.com';
const reply = (status: number) => new Response(null, {
  status, headers: { 'Cache-Control': 'no-store', ...(status === 405 ? { Allow: 'POST' } : {}) },
});

function allowed(request: Request, env: EventEnv) {
  const h = request.headers;
  return new URL(request.url).origin === origin && h.get('origin') === origin &&
    (!h.has('sec-fetch-site') || h.get('sec-fetch-site') === 'same-origin') &&
    (env.SHIPSITE_ANALYTICS_MODE ?? 'aggregate') === 'aggregate' &&
    !['dnt', 'sec-gpc'].some(key => /^(1|yes)$/i.test(h.get(key) ?? '')) &&
    h.get('x-shipsite-analytics-consent') === '1' &&
    (!h.has('x-shipsite-consent') || /^(1|true|yes|granted)$/i.test(h.get('x-shipsite-consent') ?? ''));
}

export async function handleFunnel(request: Request, env: EventEnv) {
  if (request.method !== 'POST') return reply(405);
  if (!allowed(request, env) || new URL(request.url).search) return reply(403);
  if (!(await withinLimit(request.headers))) return reply(429);
  const probe = isProbe(request.headers, {}, {});
  async function count(event: string, surface: string, kind = '') {
    if (probe) return true;
    try {
      const result = await env.DB.prepare(`INSERT INTO csv_funnel_daily(day,release,event,surface,cta_kind)
        VALUES(date('now','+8 hours'),?,?,?,?) ON CONFLICT(day,release,event,surface,cta_kind)
        DO UPDATE SET hits=hits+1`).bind(release, event, surface, kind).run();
      if (result.success) return true;
    } catch { /* No payload or error details in logs. */ }
    console.warn('csv_funnel_write_failed');
    return false;
  }
  async function reject(status: number) {
    await count('rejected', 'collector');
    return reply(status);
  }
  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'text/plain' && type !== 'application/json') return reject(415);
  const length = request.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > 256)) return reject(413);
  let hit: unknown;
  try { hit = await readBody(request, 256); } catch { return reject(400); }
  if (hit === undefined) return reject(413);
  if (!isFunnelHit(hit)) return reject(400);
  return reply(await count(hit.event, hit.surface, 'cta_kind' in hit ? hit.cta_kind : '') ? 204 : 503);
}

// Called only by the server after authenticated session creation and provider
// URL validation, never from /_funnel. A successful JSON reply is NOT evidence
// of a redirect. Never infer a redirect from a receipt check or paid webhook.
export async function countCheckout(request: Request, env: EventEnv, ref: string, issued303: boolean) {
  if (request.method !== 'POST' || new URL(request.url).pathname !== '/api/pay/checkout' ||
      !allowed(request, env) || isProbe(request.headers, {}, {})) return;
  try {
    const result = await env.DB.prepare(`INSERT OR IGNORE INTO waffo_checkout_steps(ref,step,release)
      SELECT i.ref,s.step,? FROM waffo_intents i CROSS JOIN
      (SELECT 'checkout_started' AS step UNION ALL SELECT 'checkout_redirect' WHERE ?='1') s
      WHERE i.ref=? AND i.sku='csv' AND i.scope LIKE 'bulktechstack.com|prod|%'`)
      .bind(release, issued303 ? '1' : '0', ref).run();
    if (result.success) return;
  } catch { /* The checkout must succeed independently of aggregate storage. */ }
  console.warn('csv_funnel_write_failed');
}
