/// <reference types="vite/client" />
import { PAGE_TITLES } from '../pageMeta';
import { STATIC_DOCUMENT_PATHS } from '../normalizeRoutePath';

const analyticsTags = {
  plausible: {
    src: 'https://plausible.shipsolo.io/js/script.js',
    domain: 'bulktechstack.com',
  },
} as const;

const EVENT_PATH = '/api/_site/events';
const PRODUCTION_ORIGIN = `https://${analyticsTags.plausible.domain}`;
const PAGES = new Set([...Object.keys(PAGE_TITLES), ...STATIC_DOCUMENT_PATHS]);
export const FLOW_ID_KEY = 'bts_funnel_flow_v1';
const FLOW_SEEN_KEY = 'bts_funnel_seen_v1';
const FLOW_SOURCE_KEY = 'bts_funnel_source_v1';
export const FLOW_TTL_MS = 30 * 60 * 1000;
const FLOW_CHANNEL_NAME = 'bts-flow-lock-v1';
const OFFER_SOURCES = new Set<OfferSource>(['direct', 'nav', 'limit', 'external']);

export interface StoredFlowRecord {
  v: 1;
  id: string;
  createdAt: number;
  expiresAt: number;
  csvClickAt?: number;
  offerId?: 'csv';
  surface?: 'pricing_csv_pack';
}

type EventName =
  | 'page_view'
  | 'task_start'
  | 'task_complete'
  | 'task_error'
  | 'export'
  | 'tool_job'
  | 'paywall_shown'
  | 'cta_click'
  | 'free_trial_open'
  | 'auth_required'
  | 'checkout_error';
type Props = Record<string, string | number | boolean>;
type JobNext = 'play' | 'download' | 'adjust' | 'retry' | 'another' | 'leave';
type Outcome = 'ok' | 'error' | 'stopped';
type Failure = 'timeout' | 'provider_error';

export type OfferSurface = 'pricing_csv_pack' | 'limit_banner';
export type OfferMoment = 'page' | 'limit';
export type OfferId = 'csv';
export type OfferVariant = 'bts_pack_units_v1';
export type OfferSource = 'direct' | 'nav' | 'limit' | 'external';
export type AuthRequiredReason = 'google_signin_required' | 'sign_in_cancelled';
export type CheckoutErrorReason =
  | 'cookies_disabled'
  | 'storage_blocked'
  | 'checkout_unavailable'
  | 'plan_unavailable'
  | 'navigation_failed';

export interface OfferEventContext {
  surface: OfferSurface;
  moment: OfferMoment;
  offer_id: OfferId;
  variant: OfferVariant;
  source?: OfferSource;
  path?: string;
}

type MeasurementWindow = Window & {
  __shipsiteEvents?: Array<{ name: EventName; path: string; at: string }>;
  __SHIPSITE_EVENT_VERSION__?: string;
  __shipsiteAnalyticsConsent?: boolean;
  __SHIPSITE_ANALYTICS_CONSENT__?: boolean;
  __btsAnalyticsChoice?: boolean;
  __shipsiteProbe?: boolean | number;
  gtag?: (...args: unknown[]) => void;
  plausible?: (name: string, options: { props: Props; u: string }) => void;
  clarity?: (...args: string[]) => void;
};

let installed = false;
let allowed = true;
let currentPath: string | null = null;
let lastView: string | null = null;
let firstNavigation = true;
let startedBefore = false;
let consentEpoch = 0;
let pendingJob: { path: string; props: Props } | null = null;
let spaOfferSource: OfferSource | null = null;
let memoryFlow: StoredFlowRecord | null = null;
let flowDuplicated = false;
let flowChannel: BroadcastChannel | null = null;
let flowChannelId: string | null = null;
const tabInstanceId = `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
const memorySeen = new Set<string>();

function runtime(): MeasurementWindow {
  return window as MeasurementWindow;
}

function isProbe(): boolean {
  const marker = runtime().__shipsiteProbe;
  return navigator.webdriver === true || marker === true || marker === 1 ||
    /HeadlessChrome|Playwright|Puppeteer/i.test(navigator.userAgent || '');
}

function isProduction(): boolean {
  return window.location.origin === PRODUCTION_ORIGIN &&
    window.location.hostname === analyticsTags.plausible.domain;
}

export function eligibleForFunnel(): boolean {
  return eligible() && isProduction() && !isProbe();
}

export function eligibleForMeasurement(): boolean {
  return eligible();
}

function eligible(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  const legacy = (window as Window & { doNotTrack?: string }).doNotTrack;
  const win = runtime();
  if (!allowed || win.__shipsiteAnalyticsConsent === false || win.__SHIPSITE_ANALYTICS_CONSENT__ === false ||
      win.__btsAnalyticsChoice === false || nav.globalPrivacyControl ||
      [nav.doNotTrack, nav.msDoNotTrack, legacy].some((v) => /^(1|yes)$/i.test(String(v)))) return false;
  if (isProduction()) {
    try { return localStorage.getItem('analytics-choice-v3') === 'yes'; } catch { return false; }
  }
  // Only an explicitly provisioned, exact HTTPS preview origin is eligible.
  const preview = import.meta.env.VITE_SHIPSITE_PREVIEW_ORIGIN;
  return typeof preview === 'string' && preview.startsWith('https://') &&
    window.location.origin === preview && isProbe();
}

function randomFlowId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return 'fl_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function closeFlowChannel(): void {
  try {
    flowChannel?.close();
  } catch { /* ignore */ }
  flowChannel = null;
  flowChannelId = null;
}

function bindFlowChannel(flowId: string): void {
  if (typeof BroadcastChannel !== 'function') return;
  if (flowChannel && flowChannelId === flowId) return;
  closeFlowChannel();
  try {
    const channel = new BroadcastChannel(FLOW_CHANNEL_NAME);
    flowChannel = channel;
    flowChannelId = flowId;
    channel.onmessage = (event: MessageEvent) => {
      const msg = event.data as { type?: string; id?: string; from?: string } | null;
      if (!msg || msg.from === tabInstanceId || msg.id !== flowId) return;
      if (msg.type === 'probe') {
        try { channel.postMessage({ type: 'occupied', id: flowId, from: tabInstanceId }); } catch { /* ignore */ }
      } else if (msg.type === 'occupied') {
        flowDuplicated = true;
        clearFlowState();
      }
    };
    channel.postMessage({ type: 'probe', id: flowId, from: tabInstanceId });
  } catch { /* BroadcastChannel unavailable */ }
}

function parseFlowRecord(raw: string | null, now: number): StoredFlowRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredFlowRecord> | null;
    if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) return null;
    if (typeof parsed.id !== 'string' || !/^fl_[a-f0-9]{16}$/.test(parsed.id)) return null;
    if (
      typeof parsed.createdAt !== 'number' || !Number.isFinite(parsed.createdAt) ||
      typeof parsed.expiresAt !== 'number' || !Number.isFinite(parsed.expiresAt) ||
      parsed.expiresAt - parsed.createdAt !== FLOW_TTL_MS ||
      now < parsed.createdAt || now > parsed.expiresAt
    ) {
      return null;
    }
    const record: StoredFlowRecord = {
      v: 1,
      id: parsed.id,
      createdAt: parsed.createdAt,
      expiresAt: parsed.expiresAt,
    };
    if (parsed.csvClickAt !== undefined) {
      if (
        typeof parsed.csvClickAt !== 'number' || !Number.isFinite(parsed.csvClickAt) ||
        parsed.csvClickAt < parsed.createdAt || parsed.csvClickAt > parsed.expiresAt ||
        parsed.csvClickAt > now || parsed.offerId !== 'csv' || parsed.surface !== 'pricing_csv_pack'
      ) {
        return null;
      }
      record.csvClickAt = parsed.csvClickAt;
      record.offerId = 'csv';
      record.surface = 'pricing_csv_pack';
    }
    return record;
  } catch {
    return null;
  }
}

function persistFlowRecord(record: StoredFlowRecord): void {
  try {
    sessionStorage.setItem(FLOW_ID_KEY, JSON.stringify(record));
  } catch { /* sessionStorage unavailable */ }
}

function readValidFlowRecord(now = Date.now()): StoredFlowRecord | null {
  if (!eligible()) {
    clearFlowState();
    return null;
  }
  if (memoryFlow) {
    if (
      memoryFlow.expiresAt - memoryFlow.createdAt === FLOW_TTL_MS &&
      now >= memoryFlow.createdAt &&
      now <= memoryFlow.expiresAt
    ) {
      return memoryFlow;
    }
    clearFlowState();
    return null;
  }
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(FLOW_ID_KEY);
  } catch { /* sessionStorage unavailable */ }
  if (!raw) return null;
  const parsed = parseFlowRecord(raw, now);
  if (!parsed) {
    clearFlowState();
    return null;
  }
  memoryFlow = parsed;
  bindFlowChannel(parsed.id);
  return parsed;
}

function getOrCreateFlowRecord(now = Date.now()): StoredFlowRecord | null {
  if (!eligible()) {
    clearFlowState();
    return null;
  }
  const existing = readValidFlowRecord(now);
  if (existing && !flowDuplicated) return existing;
  // Fixed 30-minute window from creation, never extended or renewed.
  flowDuplicated = false;
  memorySeen.clear();
  try { sessionStorage.removeItem(FLOW_SEEN_KEY); } catch { /* ignore */ }
  const created: StoredFlowRecord = {
    v: 1,
    id: randomFlowId(),
    createdAt: now,
    expiresAt: now + FLOW_TTL_MS,
  };
  memoryFlow = created;
  persistFlowRecord(created);
  bindFlowChannel(created.id);
  return created;
}

function readSeenKeys(): Set<string> {
  const keys = new Set<string>(memorySeen);
  try {
    const raw = sessionStorage.getItem(FLOW_SEEN_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === 'string' && item.length <= 96) keys.add(item);
        }
      }
    }
  } catch { /* sessionStorage unavailable */ }
  return keys;
}

function markSeenKey(key: string): boolean {
  const keys = readSeenKeys();
  if (keys.has(key)) {
    memorySeen.add(key);
    return false;
  }
  keys.add(key);
  memorySeen.add(key);
  try {
    sessionStorage.setItem(FLOW_SEEN_KEY, JSON.stringify([...keys].slice(-32)));
  } catch { /* sessionStorage unavailable */ }
  return true;
}

function clearFlowState(): void {
  memoryFlow = null;
  memorySeen.clear();
  spaOfferSource = null;
  closeFlowChannel();
  try {
    sessionStorage.removeItem(FLOW_ID_KEY);
    sessionStorage.removeItem(FLOW_SEEN_KEY);
    sessionStorage.removeItem(FLOW_SOURCE_KEY);
  } catch { /* sessionStorage unavailable */ }
}

export function clearCheckoutFlow(): void {
  clearFlowState();
}

export function getCheckoutFlowId(sku = 'csv', now = Date.now()): string | null {
  if (sku !== 'csv' || flowDuplicated || !eligibleForFunnel()) {
    if (!eligible()) clearFlowState();
    return null;
  }
  const record = readValidFlowRecord(now);
  if (
    !record ||
    typeof record.csvClickAt !== 'number' ||
    record.offerId !== 'csv' ||
    record.surface !== 'pricing_csv_pack'
  ) {
    return null;
  }
  return record.id;
}

export function setOfferEntrySource(source: OfferSource): void {
  spaOfferSource = source;
  if (eligible()) {
    try { sessionStorage.setItem(FLOW_SOURCE_KEY, source); } catch { /* ignore */ }
  }
}

export function getOfferEntrySource(): OfferSource {
  if (spaOfferSource) return spaOfferSource;
  if (eligible()) {
    try {
      const saved = sessionStorage.getItem(FLOW_SOURCE_KEY) as OfferSource | null;
      if (saved && OFFER_SOURCES.has(saved)) return saved;
    } catch { /* ignore */ }
  }
  let resolved: OfferSource = 'direct';
  if (typeof document !== 'undefined' && document.referrer) {
    try {
      const ref = new URL(document.referrer);
      if (ref.hostname === window.location.hostname) resolved = 'nav';
      else if (ref.protocol === 'https:' || ref.protocol === 'http:') resolved = 'external';
    } catch { /* ignore malformed referrer */ }
  }
  if (eligible()) {
    try { sessionStorage.setItem(FLOW_SOURCE_KEY, resolved); } catch { /* ignore */ }
  }
  return resolved;
}

function versionId(): string | undefined {
  const value = runtime().__SHIPSITE_EVENT_VERSION__ ??
    document.documentElement?.dataset?.shipsiteVersionId ??
    document.querySelector<HTMLMetaElement>('meta[name="shipsite-event-version"]')?.content ??
    import.meta.env.VITE_SHIPSITE_EVENT_VERSION;
  return typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value)
    ? value : undefined;
}

// An automatic SDK pageview could include a shared scan URL even if its script
// request omits the referrer. Never load or call it on arbitrary locations.
function publicLocation(): boolean {
  const { pathname, search, hash } = window.location;
  return !search && !hash && PAGES.has(pathname);
}

function loadPlausible(): void {
  if (!eligible() || !isProduction() || !publicLocation() || isProbe()) return;
  const { src, domain } = analyticsTags.plausible;
  if (document.querySelector(`script[src="${src}"]`) ||
      document.querySelector(`script[data-domain="${domain}"][src*="plausible"]`)) return;
  const script = document.createElement('script');
  script.src = src;
  script.defer = true;
  script.setAttribute('data-domain', domain);
  script.referrerPolicy = 'no-referrer';
  document.head.appendChild(script);
}

function entranceProps(): Props {
  try {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (navigation?.type === 'reload' || navigation?.type === 'back_forward') return {};
    if (document.referrer) {
      const referrer = new URL(document.referrer);
      if (!['https:', 'http:'].includes(referrer.protocol) ||
          referrer.hostname === window.location.hostname) return {};
    }
    const props: Props = { entrance: true };
    const query = new URLSearchParams(window.location.search);
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign']) {
      const values = query.getAll(key);
      const value = values[0];
      if (values.length === 1 && /^[a-z][a-z0-9_-]{0,39}$/i.test(value) &&
          !/[0-9]{7,}|[a-f0-9]{16,}/i.test(value)) {
        props[key] = value;
      } else if (key === 'utm_source' && values.length === 1 && value === 'chatgpt.com') {
        props[key] = value;
      }
    }
    // No arbitrary utm_content text: accept only owner-configured placement codes.
    const content = query.getAll('utm_content');
    const placements = String(import.meta.env.VITE_SHIPSITE_PLACEMENT_CODES ?? '').split(',');
    if (content.length === 1 && /^[a-z][a-z0-9_-]{0,39}$/.test(content[0]) &&
        placements.includes(content[0])) props.utm_content = content[0];
    return props;
  } catch {
    return {};
  }
}

function sendToVendors(name: EventName, path: string, props: Props): void {
  if (!isProduction() || isProbe() || !publicLocation()) return;
  const w = runtime();
  const url = PRODUCTION_ORIGIN + path;
  const vendorProps: Props = {};
  for (const [k, v] of Object.entries(props)) {
    if (k !== 'flow_id') vendorProps[k] = v;
  }
  // The standard Plausible script owns its automatic pageviews. Do not add a second one.
  if (name !== 'page_view') {
    try { w.plausible?.(name, { props: vendorProps, u: url }); } catch { /* optional vendor */ }
    try { w.gtag?.('event', name, { ...vendorProps, page_location: url }); } catch { /* optional vendor */ }
  }
  try {
    w.clarity?.('event', name);
    w.clarity?.('set', 'funnel_step', name);
  } catch { /* optional vendor */ }
}

// Private dispatch boundary: callers cannot supply user text, identifiers or raw paths.
function track(name: EventName, props: Props = {}, path = currentPath, leaving = false): void {
  try {
    if (!path || !PAGES.has(path) || !eligible()) return;
    const firstParty = { ...props };
    if (isProbe()) firstParty.probe = 1;
    const version = versionId();
    if (version) firstParty.site_version_id = version;
    const w = runtime();
    (w.__shipsiteEvents ??= []).push({ name, path, at: new Date().toISOString() });
    const body = JSON.stringify({ name, path, props: firstParty, sid: '' });
    // sendBeacon cannot override the Referer header. Use keepalive instead on URLs
    // containing a query, a fragment or an unrecognized/aliased pathname.
    const safeBeacon = !window.location.search && !window.location.hash &&
      window.location.pathname === path;
    let queued = false;
    if (leaving && safeBeacon && typeof navigator.sendBeacon === 'function') {
      try {
        queued = navigator.sendBeacon(EVENT_PATH, new Blob([body], { type: 'application/json' }));
      } catch { /* fall through to credential-free keepalive */ }
    }
    if (!queued) {
      try {
        void fetch(EVENT_PATH, {
          method: 'POST', mode: 'same-origin', credentials: 'omit', redirect: 'error',
          referrerPolicy: 'no-referrer', keepalive: true,
          headers: { 'Content-Type': 'application/json' }, body,
        }).catch(() => {});
      } catch { /* measurement never blocks the application */ }
    }
    sendToVendors(name, path, props);
  } catch { /* unavailable browser APIs must not interrupt a scan */ }
}

function discardActivity(): void {
  // A scan may finish after consent is withdrawn and granted again.
  consentEpoch++;
  pendingJob = null;
  startedBefore = false;
  clearFlowState();
}

export function allowMeasurement(value: boolean): void {
  allowed = value === true;
  if (!allowed) {
    discardActivity();
    return;
  }
  if (currentPath) pageView(currentPath);
}

export function installMeasurement(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  if (!eligible()) clearFlowState();
  else readValidFlowRecord();
  window.addEventListener('shipsite:analytics-consent', (event) => {
    const detail: unknown = (event as CustomEvent).detail;
    if (typeof detail === 'boolean') allowMeasurement(detail);
  });
  // The site choice must not override a separate platform opt-out, or flush
  // pending actions from before consent. Only the current page may be counted.
  const choiceChanged = () => {
    if (!eligible()) discardActivity();
    else if (currentPath) pageView(currentPath);
  };
  window.addEventListener('bts:analytics-choice', choiceChanged);
  window.addEventListener('storage', (event) => {
    if (event.key === null || event.key === 'analytics-choice-v3') choiceChanged();
  });
  window.addEventListener('pagehide', () => {
    closeFlowChannel();
    jobNext('leave');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') jobNext('leave');
  });
}

export function pageView(path: string): void {
  if (!PAGES.has(path)) return;
  const changed = currentPath !== path;
  if (changed && currentPath !== null) {
    firstNavigation = false;
    lastView = null;
  }
  currentPath = path;
  if (!eligible() || lastView === path) return;
  lastView = path;
  try { loadPlausible(); } catch { /* independent of first-party reporting */ }
  track('page_view', firstNavigation ? entranceProps() : {}, path);
  firstNavigation = false;
}

export function jobNext(next: JobNext): void {
  const job = pendingJob;
  if (!job) return;
  pendingJob = null;
  track('tool_job', { ...job.props, next }, job.path, next === 'leave');
}

export function beginScan(signal: AbortSignal, next: 'retry' | 'adjust' | 'another' = 'another') {
  jobNext(next);
  const path = currentPath;
  const measured = Boolean(path && eligible());
  const epoch = consentEpoch;
  const started = Date.now();
  let finished = false;
  if (measured) {
    track('task_start', startedBefore ? { retry: true } : {}, path);
    startedBefore = true;
  }
  const stop = () => finish('stopped');
  function finish(outcome: Outcome, reason: Failure = 'provider_error'): void {
    if (finished) return;
    finished = true;
    signal.removeEventListener('abort', stop);
    if (!measured || epoch !== consentEpoch || !path || !eligible()) return;
    if (outcome === 'ok') track('task_complete', {}, path);
    if (outcome === 'error') track('task_error', { reason }, path);
    pendingJob = {
      path,
      props: {
        outcome, lane: 'device', ms: Math.max(0, Math.round(Date.now() - started)),
        ...(outcome === 'error' ? { reason } : {}),
      },
    };
  }
  signal.addEventListener('abort', stop, { once: true });
  return finish;
}

export function recordExport(): void {
  jobNext('download');
  track('export');
}

function recordOfferEvent(
  name: 'paywall_shown' | 'cta_click' | 'free_trial_open' | 'auth_required' | 'checkout_error',
  ctx: OfferEventContext,
  dedupeSuffix = '',
  extra: Props = {},
): boolean {
  if (!eligible()) {
    clearFlowState();
    return false;
  }
  const now = Date.now();
  const flow = getOrCreateFlowRecord(now);
  if (!flow) return false;
  const dedupeKey = `${name}:${ctx.surface}:${ctx.offer_id}${dedupeSuffix ? ':' + dedupeSuffix : ''}`;
  if (!markSeenKey(dedupeKey)) return false;
  if (name === 'cta_click' && ctx.offer_id === 'csv' && ctx.surface === 'pricing_csv_pack') {
    // Stamp same-tab CSV click without extending the fixed 30-minute expiry.
    flow.csvClickAt = now;
    flow.offerId = 'csv';
    flow.surface = 'pricing_csv_pack';
    persistFlowRecord(flow);
  }
  const props: Props = {
    surface: ctx.surface,
    moment: ctx.moment,
    offer_id: ctx.offer_id,
    variant: ctx.variant,
    source: ctx.source ?? getOfferEntrySource(),
    ...extra,
    flow_id: flow.id,
  };
  const targetPath = ctx.path ?? currentPath ?? '/pricing/';
  track(name, props, targetPath);
  return true;
}

export function recordPaywallShown(ctx: OfferEventContext): boolean {
  return recordOfferEvent('paywall_shown', ctx);
}

export function recordCtaClick(ctx: OfferEventContext): boolean {
  return recordOfferEvent('cta_click', ctx);
}

export function recordFreeTrialOpen(ctx: OfferEventContext): boolean {
  return recordOfferEvent('free_trial_open', ctx);
}

export function recordAuthRequired(
  ctx: OfferEventContext,
  reason: AuthRequiredReason = 'google_signin_required',
): boolean {
  return recordOfferEvent('auth_required', ctx, reason, { reason });
}

export function recordCheckoutError(
  ctx: OfferEventContext,
  reason: CheckoutErrorReason,
): boolean {
  return recordOfferEvent('checkout_error', ctx, reason, { reason });
}
