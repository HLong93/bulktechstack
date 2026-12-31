import { resolvePublicRoute } from '../src/normalizeRoutePath';

export interface EventDatabase {
  prepare(sql: string): {
    bind(...values: Array<string | number>): {
      run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
      first?<T = Record<string, unknown>>(): Promise<T | null> | T | null;
    };
  };
}

export interface SyntheticFlowVerification {
  valid: boolean;
  createdAt?: number;
  clickedAt?: number;
  revoked?: boolean;
}

/**
 * Test-only synthetic fixture contract for short-lived flow verification/revocation
 * state and independent checkout attempt markers. Never bound or enabled in production.
 */
export interface SyntheticTelemetryFixture {
  recordFlowEvent?(event: {
    name: string;
    path: string;
    flowId: string;
    offerId?: string;
    surface?: string;
    probe?: boolean;
    occurredAtMs: number;
  }): void;
  verifyFlow?(
    flowId: string,
    scope: { offerId: string; surface: string; path: string },
    nowMs: number,
  ): SyntheticFlowVerification;
  isFlowRevoked?(flowId: string): boolean;
  isFlowClaimedByOther?(flowId: string, ref: string): boolean;
  claimFlow?(flowId: string, ref: string): void;
  resolveCheckoutAttemptKey?(request: Request): string | null;
  destroy?(): void;
}

export interface EventEnv {
  DB: EventDatabase;
  // Set only by the hosting runtime to this site's exact verified version origin.
  SHIPSITE_HOSTED_VERSION_ORIGIN?: string;
  SHIPSITE_ANALYTICS_MODE?: string;
  // Optional comma-separated placement codes verified by the hosting runtime.
  SHIPSITE_PLACEMENT_CODES?: string;
  SHIPSITE_VERSION_ID?: string;
  CF_VERSION_METADATA?: { id?: string };
  // Isolated synthetic test fixture only; never configured in wrangler.toml or production.
  SYNTHETIC_TELEMETRY_FIXTURE?: SyntheticTelemetryFixture;
}

type ObjectValue = Record<string, unknown>;
type SafeProps = Record<string, string | number | boolean>;

const productionOrigin = 'https://bulktechstack.com';
const maxBytes = 4096;
const eventNames = new Set([
  'page_view', 'task_start', 'task_complete', 'task_error', 'export', 'tool_job',
  'paywall_shown', 'cta_click', 'free_trial_open', 'auth_required', 'checkout_error',
]);
const funnelEvents = new Set([
  'paywall_shown', 'cta_click', 'free_trial_open', 'auth_required', 'checkout_error',
]);
const funnelSurfaces = new Set(['pricing_csv_pack', 'limit_banner']);
const funnelMoments = new Set(['page', 'limit']);
const funnelOffers = new Set(['csv']);
const funnelVariants = new Set(['bts_pack_units_v1']);
const funnelSources = new Set(['direct', 'nav', 'limit', 'external']);
const authReasons = new Set(['google_signin_required', 'sign_in_cancelled']);
const checkoutErrorReasons = new Set([
  'cookies_disabled', 'storage_blocked', 'checkout_unavailable', 'plan_unavailable', 'navigation_failed',
]);
const reasons = new Set([
  'invalid_input', 'invalid_domain', 'no_valid_domains', 'unsupported_format',
  'too_large', 'timeout', 'network_error', 'provider_error', 'resolver_error',
  'resolver_timeout', 'dns_error', 'scan_failed', 'no_results', 'parse_error',
  'file_error', 'cancelled', 'aborted', 'other',
]);

function isObject(value: unknown): value is ObjectValue {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function response(status: number): Response {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
}

function safePath(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 1024 || !value.startsWith('/') || value.startsWith('//')) {
    return null;
  }
  return resolvePublicRoute(value).path;
}

function flagged(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true';
}

export function isProbe(headers: Headers, body: ObjectValue, props: ObjectValue): boolean {
  if (headers.has('x-shipsite-probe') || headers.has('x-shipsite-qa-visit')) return true;
  if (/HeadlessChrome|Playwright|Puppeteer|Selenium|WebDriver|PhantomJS|Lighthouse|curl\/|wget\//i.test(headers.get('user-agent') ?? '')) return true;
  return ['probe', 'automation', 'automated', 'webdriver', 'is_automated', 'isAutomation', 'headless'].some(
    (key) => flagged(body[key]) || flagged(props[key])
  );
}

function privacyDisabled(input: ObjectValue): boolean {
  const denied = (value: unknown) => value === false || value === 0 ||
    (typeof value === 'string' && /^(?:0|false|denied|declined|withdrawn|none|off)$/i.test(value));
  return denied(input.consent) || denied(input.analytics_consent) || denied(input.analytics) ||
    flagged(input.dnt) || flagged(input.gpc) || flagged(input.doNotTrack) || flagged(input.globalPrivacyControl);
}

function safeVersion(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 64 &&
    /^(?:(?:sv|ver|version|site_version|v)_[a-zA-Z0-9][a-zA-Z0-9_-]{2,47}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(value);
}

function campaignLabel(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(value) &&
    !/(?:[0-9]{7}|[a-f0-9]{16}|^(?:user|uid|sid|email|customer|account)[_-])/i.test(value);
}

function safeFlowId(value: unknown): value is string {
  return typeof value === 'string' && /^fl_[a-f0-9]{16}$/.test(value);
}

function cleanProps(name: string, input: ObjectValue, probe: boolean, env: EventEnv): SafeProps {
  const props: SafeProps = {};
  if (probe) props.probe = 1;
  if (input.site_version_id !== undefined) {
    if (safeVersion(input.site_version_id)) props.site_version_id = input.site_version_id;
  } else {
    const runtimeVersion = env.SHIPSITE_VERSION_ID ??
      (env.CF_VERSION_METADATA?.id ? 'ver_' + env.CF_VERSION_METADATA.id.replace(/-/g, '').slice(0, 12) : undefined);
    if (safeVersion(runtimeVersion)) props.site_version_id = runtimeVersion;
  }

  if (name === 'page_view' && input.entrance === true) {
    props.entrance = true;
    const source = input.utm_source;
    if (campaignLabel(source) || (typeof source === 'string' && /^(?:chatgpt\.com|perplexity\.ai|claude\.ai|google\.com|bing\.com)$/i.test(source))) {
      props.utm_source = source;
    }
    for (const key of ['utm_medium', 'utm_campaign']) {
      const value = input[key];
      if (campaignLabel(value)) props[key] = value;
    }
    const placement = input.utm_content;
    if (campaignLabel(placement) && env.SHIPSITE_PLACEMENT_CODES?.split(',').some((code) => code.trim() === placement)) {
      props.utm_content = placement;
    }
    const referrer = input.referrer;
    if (typeof referrer === 'string' && referrer.length <= 80 &&
        /^(?:[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?\.){1,3}[a-z]{2,16}$/i.test(referrer) &&
        !/(?:[0-9]{7}|[a-f0-9]{16})/i.test(referrer) &&
        !/(?:^|\.)bulktechstack\.com$/i.test(referrer)) {
      props.referrer = referrer.toLowerCase();
    }
  }

  if (name === 'task_start' && input.retry === true) props.retry = true;
  if (name === 'task_error' || (name === 'tool_job' && input.outcome === 'error')) {
    props.reason = typeof input.reason === 'string' && reasons.has(input.reason) ? input.reason : 'other';
  }
  if (name === 'export' && typeof input.format === 'string' && ['csv', 'json', 'pdf', 'txt', 'clipboard'].includes(input.format)) {
    props.format = input.format;
  }
  if (name === 'tool_job') {
    if (typeof input.outcome === 'string' && ['ok', 'error', 'stopped'].includes(input.outcome)) props.outcome = input.outcome;
    if (typeof input.next === 'string' && ['play', 'download', 'adjust', 'retry', 'another', 'leave'].includes(input.next)) props.next = input.next;
    if (input.lane === 'device') props.lane = 'device';
    if (typeof input.ms === 'number' && Number.isFinite(input.ms) && input.ms >= 0 && input.ms <= 86400000) props.ms = Math.round(input.ms);
    if (typeof input.fmt === 'string' && ['csv', 'txt', 'csv+txt'].includes(input.fmt)) props.fmt = input.fmt;
  }
  if (funnelEvents.has(name)) {
    if (typeof input.surface === 'string' && funnelSurfaces.has(input.surface)) props.surface = input.surface;
    if (typeof input.moment === 'string' && funnelMoments.has(input.moment)) props.moment = input.moment;
    if (typeof input.offer_id === 'string' && funnelOffers.has(input.offer_id)) props.offer_id = input.offer_id;
    if (typeof input.variant === 'string' && funnelVariants.has(input.variant)) props.variant = input.variant;
    if (typeof input.source === 'string' && funnelSources.has(input.source)) props.source = input.source;
    if (safeFlowId(input.flow_id)) props.flow_id = input.flow_id;
    if (name === 'auth_required') {
      props.reason = typeof input.reason === 'string' && authReasons.has(input.reason)
        ? input.reason : 'google_signin_required';
    }
    if (name === 'checkout_error') {
      props.reason = typeof input.reason === 'string' && checkoutErrorReasons.has(input.reason)
        ? input.reason : 'checkout_unavailable';
    }
  }
  return props;
}

export async function readBody(request: Request, limit = maxBytes): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(limit);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > limit) {
        await reader.cancel();
        return undefined;
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)));
  } finally {
    reader.releaseLock();
  }
}

// Isolate-local burst protection. Never persist an address, QA visit, or rate key in D1.
const counters = new Map<string, number>();
let minute = -1;
let salt = '';
export async function withinLimit(headers: Headers): Promise<boolean> {
  const now = Math.floor(Date.now() / 60000);
  if (minute !== now) {
    minute = now;
    salt = crypto.randomUUID();
    counters.clear();
  }
  const qa = headers.get('x-shipsite-qa-visit');
  const visitor = qa ? `qa:${qa.slice(0, 128)}` : `ip:${headers.get('cf-connecting-ip') ?? 'unknown'}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + visitor));
  const key = Array.from(new Uint8Array(digest, 0, 12), (n) => n.toString(16).padStart(2, '0')).join('');
  const count = counters.get(key) ?? 0;
  if (count >= 120 || (count === 0 && counters.size >= 10000)) return false;
  counters.set(key, count + 1);
  return true;
}

export async function handleSiteEvent(request: Request, env: EventEnv): Promise<Response> {
  const url = new URL(request.url);
  const headers = request.headers;
  const preview = url.origin !== productionOrigin;
  if (url.protocol !== 'https:' || (headers.get('origin') !== url.origin &&
        !(!headers.has('origin') && !headers.has('sec-fetch-site') &&
          headers.get('x-shipsite-probe') === '1')) ||
      (preview && url.origin !== env.SHIPSITE_HOSTED_VERSION_ORIGIN) ||
      (headers.has('sec-fetch-site') && headers.get('sec-fetch-site') !== 'same-origin')) {
    return response(403);
  }

  // This site has no session-consent implementation. Only anonymous aggregate mode is active.
  // Fail closed if configured for another mode rather than accepting a visitor's consent claim.
  if ((env.SHIPSITE_ANALYTICS_MODE ?? 'aggregate') !== 'aggregate' ||
      headers.get('dnt') === '1' || headers.get('sec-gpc') === '1' ||
      privacyDisabled({ consent: headers.get('x-shipsite-analytics-consent') }) ||
      privacyDisabled({ consent: headers.get('x-shipsite-consent') })) {
    return response(403);
  }
  const contentType = headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json' && contentType !== 'text/plain') return response(415);
  const length = headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes)) return response(413);
  if (!(await withinLimit(headers))) return response(429);

  let body: unknown;
  try {
    body = await readBody(request);
  } catch {
    return response(400);
  }
  if (body === undefined) return response(413);
  if (!isObject(body) || typeof body.name !== 'string' || !eventNames.has(body.name) ||
      (body.sid !== undefined && typeof body.sid !== 'string') ||
      (body.props !== undefined && !isObject(body.props))) return response(400);
  const input = isObject(body.props) ? body.props : {};
  if (Object.keys(input).length > 32 || Object.keys(body).length > 20) return response(400);
  if (privacyDisabled(body) || privacyDisabled(input)) return response(403);
  const path = safePath(body.path);
  if (!path) return response(400);
  const probe = isProbe(headers, body, input);
  if (preview && !probe) return response(403);
  const props = cleanProps(body.name, input, probe, env);
  const id = 'evt_' + Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => n.toString(16).padStart(2, '0')).join('');
  const occurredAtMs = Date.now();
  const occurredAt = new Date(occurredAtMs).toISOString();
  try {
    const result = await env.DB.prepare(
      'INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(id, body.name, path, JSON.stringify(props), occurredAt, '').run();
    if (result.success) {
      const fixture = env.SYNTHETIC_TELEMETRY_FIXTURE;
      if (fixture && typeof fixture.recordFlowEvent === 'function' && typeof props.flow_id === 'string') {
        try {
          fixture.recordFlowEvent({
            name: body.name,
            path,
            flowId: props.flow_id,
            offerId: typeof props.offer_id === 'string' ? props.offer_id : undefined,
            surface: typeof props.surface === 'string' ? props.surface : undefined,
            probe,
            occurredAtMs,
          });
        } catch { /* isolated fixture errors must never affect ingestion */ }
      }
    }
    return response(result.success ? 204 : 503);
  } catch {
    return response(503);
  }
}
