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

type EventName = 'page_view' | 'task_start' | 'task_complete' | 'task_error' | 'export' | 'tool_job';
type Props = Record<string, string | number | boolean>;
type JobNext = 'play' | 'download' | 'adjust' | 'retry' | 'another' | 'leave';
type Outcome = 'ok' | 'error' | 'stopped';
type Failure = 'timeout' | 'provider_error';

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

function hasPrivacyBlock(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  const legacy = (window as Window & { doNotTrack?: string }).doNotTrack;
  const win = runtime();
  return !allowed || win.__shipsiteAnalyticsConsent === false || win.__SHIPSITE_ANALYTICS_CONSENT__ === false ||
    win.__btsAnalyticsChoice === false || Boolean(nav.globalPrivacyControl) ||
    [nav.doNotTrack, nav.msDoNotTrack, legacy].some((v) => /^(1|yes)$/i.test(String(v)));
}

function hasDeclinedAnalytics(): boolean {
  try {
    const choice = localStorage.getItem('analytics-choice-v3');
    if (choice === 'no') return true;
    if (choice === 'yes') return false;
    return localStorage.getItem('analytics-choice-v2') === 'no' ||
      localStorage.getItem('clarity-choice-v1') === 'no';
  } catch {
    return false;
  }
}

function eligibleForSiteEvents(): boolean {
  if (hasPrivacyBlock()) return false;
  if (isProduction()) {
    return !hasDeclinedAnalytics();
  }
  // Only an explicitly provisioned, exact HTTPS preview origin is eligible.
  const preview = import.meta.env.VITE_SHIPSITE_PREVIEW_ORIGIN;
  return typeof preview === 'string' && preview.startsWith('https://') &&
    window.location.origin === preview && isProbe();
}

function eligibleForOptInAnalytics(): boolean {
  if (!eligibleForSiteEvents() || !isProduction()) return false;
  try { return localStorage.getItem('analytics-choice-v3') === 'yes'; } catch { return false; }
}

export function eligibleForFunnel(): boolean {
  return eligibleForOptInAnalytics() && isProduction() && !isProbe();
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
  if (!eligibleForOptInAnalytics() || !isProduction() || !publicLocation() || isProbe()) return;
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
  if (!eligibleForOptInAnalytics() || !isProduction() || isProbe() || !publicLocation()) return;
  const w = runtime();
  const url = PRODUCTION_ORIGIN + path;
  // The standard Plausible script owns its automatic pageviews. Do not add a second one.
  if (name !== 'page_view') {
    try { w.plausible?.(name, { props: { ...props }, u: url }); } catch { /* optional vendor */ }
    try { w.gtag?.('event', name, { ...props, page_location: url }); } catch { /* optional vendor */ }
  }
  try {
    w.clarity?.('event', name);
    w.clarity?.('set', 'funnel_step', name);
  } catch { /* optional vendor */ }
}

// Private dispatch boundary: callers cannot supply user text, identifiers or raw paths.
function track(name: EventName, props: Props = {}, path = currentPath, leaving = false): void {
  try {
    if (!path || !PAGES.has(path) || !eligibleForSiteEvents()) return;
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
  window.addEventListener('shipsite:analytics-consent', (event) => {
    const detail: unknown = (event as CustomEvent).detail;
    if (typeof detail === 'boolean') allowMeasurement(detail);
  });
  // The site choice must not override a separate platform opt-out, or flush
  // pending actions from before consent. Only the current page may be counted.
  const choiceChanged = () => {
    if (!eligibleForSiteEvents()) {
      discardActivity();
      return;
    }
    if (eligibleForOptInAnalytics() && currentPath) {
      try { loadPlausible(); } catch { /* independent of first-party reporting */ }
      if (lastView !== currentPath) pageView(currentPath);
    }
  };
  window.addEventListener('bts:analytics-choice', choiceChanged);
  window.addEventListener('storage', (event) => {
    if (event.key === null || event.key === 'analytics-choice-v3' ||
        event.key === 'analytics-choice-v2' || event.key === 'clarity-choice-v1') choiceChanged();
  });
  window.addEventListener('pagehide', () => jobNext('leave'));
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
  if (!eligibleForSiteEvents() || lastView === path) return;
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
  const measured = Boolean(path && eligibleForSiteEvents());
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
    if (!measured || epoch !== consentEpoch || !path || !eligibleForSiteEvents()) return;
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
