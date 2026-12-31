import { isFunnelHit } from '../src/analytics/funnelContract';
import { isProbe, readBody, withinLimit, type EventEnv, type SyntheticTelemetryFixture } from './siteEvents';

const release = 'csv-pack-v1';
const origin = 'https://bulktechstack.com';
export const FLOW_TTL_MS = 30 * 60 * 1000;
const FLOW_ID_RE = /^fl_[a-f0-9]{16}$/;
const observedUnavailableRequests = new WeakMap<Request, string>();
const reply = (status: number) => new Response(null, {
  status, headers: { 'Cache-Control': 'no-store', ...(status === 405 ? { Allow: 'POST' } : {}) },
});

function getSyntheticFixture(env: EventEnv): SyntheticTelemetryFixture | undefined {
  const candidate = env.SYNTHETIC_TELEMETRY_FIXTURE;
  return candidate && typeof candidate === 'object' ? candidate : undefined;
}

function runtimeVersionId(env: EventEnv): string | null {
  const rawVersion = env.SHIPSITE_VERSION_ID ??
    (env.CF_VERSION_METADATA?.id ? 'ver_' + env.CF_VERSION_METADATA.id.replace(/-/g, '').slice(0, 12) : undefined);
  return typeof rawVersion === 'string' &&
    /^(?:(?:sv|ver|version|site_version|v)_[a-zA-Z0-9][a-zA-Z0-9_-]{2,47})$/.test(rawVersion)
    ? rawVersion : null;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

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

// Verify X-Shipsite-Flow-Id server-side before attaching it to checkout telemetry:
// requires valid format, explicit consent, prior CSV pricing CTA click in scope,
// fixed non-renewing 30-minute window from first flow event, single-use (no reuse
// across distinct checkouts), and not revoked. Fails closed when unverifiable.
export async function verifyCheckoutFlowId(
  request: Request,
  env: EventEnv,
  options: { ref?: string; nowMs: number },
): Promise<string | null> {
  const rawFlow = request.headers.get('x-shipsite-flow-id');
  if (!rawFlow || !FLOW_ID_RE.test(rawFlow)) return null;
  if (!allowed(request, env) || isProbe(request.headers, {}, {})) return null;
  if (!Number.isFinite(options.nowMs) || options.nowMs <= 0) return null;

  const fixture = getSyntheticFixture(env);
  if (fixture) {
    try {
      if (fixture.isFlowRevoked?.(rawFlow)) return null;
      if (options.ref && fixture.isFlowClaimedByOther?.(rawFlow, options.ref)) return null;
      if (typeof fixture.verifyFlow === 'function') {
        const verdict = fixture.verifyFlow(
          rawFlow,
          { offerId: 'csv', surface: 'pricing_csv_pack', path: '/pricing/' },
          options.nowMs,
        );
        if (!verdict || !verdict.valid || verdict.revoked) return null;
        if (typeof verdict.createdAt === 'number') {
          if (
            !Number.isFinite(verdict.createdAt) ||
            options.nowMs < verdict.createdAt ||
            options.nowMs - verdict.createdAt > FLOW_TTL_MS
          ) {
            return null;
          }
        }
        if (typeof verdict.clickedAt === 'number') {
          if (
            !Number.isFinite(verdict.clickedAt) ||
            verdict.clickedAt > options.nowMs ||
            (typeof verdict.createdAt === 'number' && verdict.clickedAt < verdict.createdAt)
          ) {
            return null;
          }
        }
      }
    } catch {
      return null;
    }
  }

  try {
    const selfId = options.ref
      ? 'evt_waffo_checkout_started_' + options.ref.replaceAll('-', '')
      : '';
    const bound = env.DB.prepare(`SELECT
        MIN(occurred_at) AS first_at,
        MAX(CASE
          WHEN name = 'cta_click'
           AND path = '/pricing/'
           AND json_extract(props, '$.offer_id') = 'csv'
           AND json_extract(props, '$.surface') = 'pricing_csv_pack'
           AND json_extract(props, '$.probe') IS NULL
          THEN occurred_at
        END) AS click_at,
        MAX(CASE
          WHEN name = 'checkout_started'
           AND (? = '' OR id != ?)
          THEN 1 ELSE 0
        END) AS already_used
      FROM shipsite_events
      WHERE json_extract(props, '$.flow_id') = ?`)
      .bind(selfId, selfId, rawFlow);
    if (typeof bound.first !== 'function') return null;
    const row = await bound.first<{
      first_at?: string | null;
      click_at?: string | null;
      already_used?: number | null;
    }>();
    if (!row || !row.first_at || !row.click_at) return null;
    if (Number(row.already_used ?? 0) > 0) return null;
    const firstMs = Date.parse(String(row.first_at));
    const clickMs = Date.parse(String(row.click_at));
    if (!Number.isFinite(firstMs) || !Number.isFinite(clickMs)) return null;
    if (options.nowMs < firstMs || options.nowMs - firstMs > FLOW_TTL_MS) return null;
    if (clickMs < firstMs || clickMs > options.nowMs) return null;
    return rawFlow;
  } catch {
    return null;
  }
}

// Called only by the server after authenticated session creation and provider
// URL validation, never from /_funnel. A successful JSON reply is NOT evidence
// of a redirect. Never infer a redirect from a receipt check or paid webhook.
export async function countCheckout(request: Request, env: EventEnv, ref: string, issued303: boolean) {
  if (request.method !== 'POST' || !/^\/api\/pay\/checkout\/*$/.test(new URL(request.url).pathname) ||
      !allowed(request, env) || isProbe(request.headers, {}, {})) return;
  let aggregateOk = false;
  try {
    const result = await env.DB.prepare(`INSERT OR IGNORE INTO waffo_checkout_steps(ref,step,release)
      SELECT i.ref,s.step,? FROM waffo_intents i CROSS JOIN
      (SELECT 'checkout_started' AS step UNION ALL SELECT 'checkout_redirect' WHERE ?='1') s
      WHERE i.ref=? AND i.sku='csv' AND i.scope LIKE 'bulktechstack.com|prod|%'`)
      .bind(release, issued303 ? '1' : '0', ref).run();
    aggregateOk = Boolean(result.success);
  } catch { /* The checkout must succeed independently of aggregate storage. */ }
  if (!aggregateOk) console.warn('csv_funnel_write_failed');

  // Mirror server-verified checkout session creation into shipsite_events idempotently.
  // Keeps private order references out of props while deduplicating strictly per intent.
  try {
    let intentCreatedMs = Number.NaN;
    const intentBound = env.DB.prepare(
      `SELECT created FROM waffo_intents WHERE ref=? AND sku='csv' AND scope LIKE 'bulktechstack.com|prod|%'`
    ).bind(ref);
    if (typeof intentBound.first === 'function') {
      const intentRow = await intentBound.first<{ created?: number }>();
      if (!intentRow || typeof intentRow.created !== 'number') return;
      intentCreatedMs = intentRow.created;
    }

    const version = runtimeVersionId(env);
    const verifiedFlowId = Number.isFinite(intentCreatedMs)
      ? await verifyCheckoutFlowId(request, env, { ref, nowMs: intentCreatedMs })
      : null;
    const extra: Record<string, string> = {};
    if (version) extra.site_version_id = version;
    if (verifiedFlowId) extra.flow_id = verifiedFlowId;
    const insertResult = await env.DB.prepare(`INSERT OR IGNORE INTO shipsite_events(id,name,path,props,occurred_at,sid)
      SELECT
        'evt_waffo_checkout_started_' || replace(i.ref,'-',''),
        'checkout_started',
        '/api/pay/checkout',
        json_patch(
          json_object('provider','waffo','plan_id',i.sku,'offer_id',i.sku,'surface','pricing_csv_pack'),
          ?
        ),
        strftime('%Y-%m-%dT%H:%M:%fZ',i.created/1000.0,'unixepoch'),
        ''
      FROM waffo_intents i
      WHERE i.ref=? AND i.sku='csv' AND i.scope LIKE 'bulktechstack.com|prod|%'`)
      .bind(JSON.stringify(extra), ref).run();
    if (insertResult.success && verifiedFlowId) {
      try { getSyntheticFixture(env)?.claimFlow?.(verifiedFlowId, ref); } catch { /* ignore */ }
    }
  } catch { /* Independent of checkout and daily aggregate table. */ }
}

// Single-point Worker observer for HTTP 503 responses on POST /api/pay/checkout.
// Records 1 checkout_error(checkout_unavailable) and 0 checkout_started per attempt.
// Same-attempt replays deduplicate via deterministic event ID; active retries stay independent.
// 401 (sign_in_required) and user cancellation are never routed here.
export async function countCheckoutUnavailable(
  request: Request,
  env: EventEnv,
  options?: { sku?: string; nowMs?: number },
): Promise<void> {
  if (request.method !== 'POST' || !/^\/api\/pay\/checkout\/*$/.test(new URL(request.url).pathname) ||
      !allowed(request, env) || isProbe(request.headers, {}, {})) return;
  if (options?.sku !== undefined && options.sku !== 'csv') return;

  try {
    const nowMs = typeof options?.nowMs === 'number' && Number.isFinite(options.nowMs)
      ? options.nowMs : Date.now();
    const fixture = getSyntheticFixture(env);
    let attemptKey: string | null = null;
    if (fixture && typeof fixture.resolveCheckoutAttemptKey === 'function') {
      const resolved = fixture.resolveCheckoutAttemptKey(request);
      if (typeof resolved === 'string' && resolved.length > 0 && resolved.length <= 128) {
        attemptKey = 'fixture:' + resolved;
      }
    }
    if (!attemptKey) {
      const cfRay = request.headers.get('cf-ray')?.trim();
      if (cfRay && cfRay.length >= 8 && cfRay.length <= 64) {
        attemptKey = 'ray:' + cfRay;
      } else {
        let token = observedUnavailableRequests.get(request);
        if (!token) {
          token = 'req:' + crypto.randomUUID();
          observedUnavailableRequests.set(request, token);
        }
        attemptKey = token;
      }
    }

    const digest = await sha256Hex(attemptKey);
    const eventId = 'evt_waffo_checkout_err_' + digest.slice(0, 24);
    const version = runtimeVersionId(env);
    const verifiedFlowId = await verifyCheckoutFlowId(request, env, { nowMs });
    const props: Record<string, string> = {
      provider: 'waffo',
      plan_id: 'csv',
      offer_id: 'csv',
      surface: 'pricing_csv_pack',
      moment: 'page',
      reason: 'checkout_unavailable',
    };
    if (version) props.site_version_id = version;
    if (verifiedFlowId) props.flow_id = verifiedFlowId;

    await env.DB.prepare(
      `INSERT OR IGNORE INTO shipsite_events(id,name,path,props,occurred_at,sid)
       VALUES(?,'checkout_error','/api/pay/checkout',?,?, '')`
    ).bind(eventId, JSON.stringify(props), new Date(nowMs).toISOString()).run();
  } catch { /* Never alters or blocks the checkout response. */ }
}
