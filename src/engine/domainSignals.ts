import type {
  BatchProgress,
  DmarcPolicy,
  DnsRecordType,
  DohErrorKind,
  DohPacketTrace,
  DohQueryType,
  DomainScanResult,
  DomainStatus,
  GroupedSignal,
  ProgressiveDomainUpdate,
  RawSignal,
  ResolverEndpoint,
  SignalConfidence,
  SubdomainProbePrefix,
  SubdomainProbeResult,
  VendorExtensionStats,
} from './types';
import {
  CATEGORY_META,
  VENDOR_CATALOG,
  getVendorSpec,
  isSelfVerificationSignal,
} from './vendorCatalog';
import { auditSpfFromTxtRecords } from './spfAudit';

type DohResolverName = 'dns.google' | 'cloudflare-dns.com';
type QueryRecordType = DohQueryType;

interface CompiledRule {
  id: string;
  name: string;
  category: (typeof VENDOR_CATALOG)[number]['category'];
  marker: RegExp;
  recordTypes: readonly DnsRecordType[];
  roots: string[];
  excludeDomains: readonly string[];
  isSelfVerification: boolean;
}

const GENERIC_ROOT_STOPWORDS = new Set<string>([
  'com',
  'net',
  'org',
  'io',
  'app',
  'dev',
  'ai',
  'co',
  'mail',
  'email',
  'spf',
  'dns',
  'cdn',
  'cloud',
  'site',
  'domain',
  'verify',
  'verification',
  'jobs',
  'docs',
  'help',
  'status',
]);

function extractDomainStem(domain: string): string {
  const clean = domain.toLowerCase().replace(/^\.+|\.+$/g, '');
  const parts = clean.split('.').filter(Boolean);
  if (parts.length < 2) return clean;
  if (parts.length >= 3 && MULTI_PART_PUBLIC_SUFFIXES.has(`${parts[parts.length - 2]}.${parts[parts.length - 1]}`)) {
    return parts[parts.length - 3] ?? '';
  }
  return parts[parts.length - 2] ?? '';
}

/** Common 2-part public suffixes so 3-label apexes like acme.co.uk skip invalid apex CNAME. */
const MULTI_PART_PUBLIC_SUFFIXES = new Set<string>([
  'co.uk',
  'org.uk',
  'gov.uk',
  'ac.uk',
  'com.au',
  'net.au',
  'org.au',
  'co.jp',
  'ne.jp',
  'or.jp',
  'com.br',
  'com.cn',
  'com.sg',
  'co.nz',
  'co.in',
  'com.mx',
  'co.kr',
  'com.tw',
  'com.hk',
  'co.za',
]);

const COMPILED_RULES: readonly CompiledRule[] = VENDOR_CATALOG.map((vendor) => {
  let marker: RegExp;
  if (vendor.matchPattern) {
    marker = new RegExp(vendor.matchPattern, 'i');
  } else {
    const keys = vendor.aliases.split('|');
    const escaped = keys.join('|').replaceAll('.', '\\.');
    marker = new RegExp(`(?:^|[^a-z0-9])(?:${escaped})(?=$|[^a-z0-9])`, 'i');
  }

  const excludeDomains = (vendor.excludeDomains ?? []).map((d) => d.toLowerCase());
  const rootSet = new Set<string>();
  for (const excl of excludeDomains) {
    const stem = extractDomainStem(excl);
    if (stem.length >= 3 && !GENERIC_ROOT_STOPWORDS.has(stem)) {
      rootSet.add(stem);
    }
  }
  if (vendor.name.startsWith('Google')) rootSet.add('google');
  if (vendor.name.startsWith('AWS') || vendor.name === 'Amazon SES') {
    rootSet.add('amazon');
    rootSet.add('amazonaws');
    rootSet.add('aws');
  }
  if (vendor.name === 'Microsoft 365') {
    rootSet.add('microsoft');
    rootSet.add('outlook');
  }

  return {
    id: vendor.id,
    name: vendor.name,
    category: vendor.category,
    marker,
    recordTypes: vendor.recordTypes,
    roots: Array.from(rootSet),
    excludeDomains,
    isSelfVerification: Boolean(vendor.isSelfVerification),
  };
});

export const DNS_TYPE_CODES: Record<QueryRecordType, number> = {
  MX: 15,
  CNAME: 5,
  TXT: 16,
  NS: 2,
  CAA: 257,
};

const CONFIDENCE_RANK: Record<SignalConfidence, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const DOH_ENDPOINTS: ReadonlyArray<{ label: DohResolverName; url: string }> = [
  { label: 'dns.google', url: 'https://dns.google/resolve' },
  { label: 'cloudflare-dns.com', url: 'https://cloudflare-dns.com/dns-query' },
];

/** Priority-ordered DNS sources: high-signal TXT/MX/_dmarc first, NS/CAA next, CNAME last. */
export const PRIORITIZED_SOURCES: readonly DnsRecordType[] = [
  'TXT',
  'MX',
  '_dmarc TXT',
  'NS',
  'CAA',
  'CNAME',
] as const;

export const SUBDOMAIN_PROBE_PREFIXES: readonly SubdomainProbePrefix[] = [
  'help',
  'status',
  'docs',
  'careers',
] as const;

const CAA_AUTHORITY_MAP: ReadonlyArray<{ pattern: RegExp; issuer: string }> = [
  { pattern: /\b(?:digicert\.com|symantec\.com|thawte\.com|geotrust\.com)\b/i, issuer: 'DigiCert' },
  { pattern: /\b(?:sectigo\.com|comodoca\.com|usertrust\.com)\b/i, issuer: 'Sectigo' },
  { pattern: /\bpki\.goog\b/i, issuer: 'Google Trust Services' },
  { pattern: /\b(?:amazon\.com|amazonaws\.com|amazontrust\.com|awstrust\.com)\b/i, issuer: 'Amazon Trust Services' },
  { pattern: /\bletsencrypt\.org\b/i, issuer: "Let's Encrypt" },
  { pattern: /\bglobalsign\.com\b/i, issuer: 'GlobalSign' },
  { pattern: /\bentrust\.net\b/i, issuer: 'Entrust' },
  { pattern: /\bzerossl\.com\b/i, issuer: 'ZeroSSL' },
  { pattern: /\bssl\.com\b/i, issuer: 'SSL.com' },
  { pattern: /\bbuypass\.com\b/i, issuer: 'Buypass' },
  { pattern: /\b(?:godaddy\.com|starfieldtech\.com)\b/i, issuer: 'GoDaddy PKI' },
];

/** Explicit high-confidence TXT verification prefix regex. */
const EXPLICIT_TXT_PREFIX_RE =
  /^(?:_?github-challenge[\w-]*=.+|vc-domain-verify=.+|pardot\d+[:=_-].+|docusign[:=_-].+|ms=ms\d+|brevo-code:.+|sendinblue-code:.+|zoom_verify_.+|notion_verify_.+|cloudflare_dashboard_sso=.+|fastly-domain-delegation[-=].+|webexdomainverification\.[a-z0-9]+=.+|h1-domain-verification=.+|kb4-domain-verification=.+|wpe-verification=.+|directfedauthurl=.+)|(?:verification|verify|challenge)(?:-[a-z0-9]+)?[:=_-].+/i;

const GLOBAL_MAX_IN_FLIGHT = 8;
const DEFAULT_HEDGE_DELAY_MS = 750;
const DEFAULT_ATTEMPT_TIMEOUT_MS = 2600;
const CIRCUIT_OPEN_MS = 30_000;
const CACHE_MIN_TTL_SEC = 30;
const CACHE_MAX_TTL_SEC = 300;
const CACHE_MAX_ENTRIES = 500;

export interface ResolverHealth {
  resolver: DohResolverName;
  ewmaMs: number;
  consecutiveFailures: number;
  openUntilMs: number;
  rateLimitedUntilMs?: number;
}

interface CacheEntry {
  missing: boolean;
  records: string[];
  dnsStatus: number;
  minTtlSec: number;
  expiresAtMs: number;
  originalResolver: DohResolverName;
}

interface SingleAttemptResult {
  ok: boolean;
  missing: boolean;
  records: string[];
  resolver: DohResolverName;
  recordTtls?: (number | null)[];
  httpStatus?: number;
  dnsStatus?: number;
  minTtlSec?: number;
  errorKind?: DohErrorKind;
  retryAfterMs?: number;
  durationMs: number;
}

interface HedgedQueryResult {
  ok: boolean;
  missing: boolean;
  records: string[];
  resolver: ResolverEndpoint | 'cache';
  authoritativeResolver: DohResolverName | 'none';
  hedged: boolean;
  winner: 'primary' | 'secondary' | 'cache' | 'none';
  httpStatus?: number;
  dnsStatus?: number;
  minTtlSec?: number;
  errorKind?: DohErrorKind;
  durationMs: number;
}

export interface ScanDomainOptions {
  signal?: AbortSignal;
  forceRefresh?: boolean;
  /** Opt-in CNAME probes on help., status., docs., careers. (default false). */
  deepSubdomainScan?: boolean;
  /** Alias for deepSubdomainScan for ergonomic callers. */
  deepSubdomains?: boolean;
  batchStartMs?: number;
  hedgeDelayMs?: number;
  attemptTimeoutMs?: number;
  onRecordUpdate?: (trace: DohPacketTrace) => void;
  onHostPartial?: (host: string, partial: DomainScanResult) => void;
  onUpdate?: (update: ProgressiveDomainUpdate) => void;
}

export interface BatchScanOptions {
  concurrency?: number;
  staggerMs?: number;
  signal?: AbortSignal;
  forceRefresh?: boolean;
  deepSubdomainScan?: boolean;
  deepSubdomains?: boolean;
  hedgeDelayMs?: number;
  attemptTimeoutMs?: number;
  onProgress?: (progress: BatchProgress) => void;
  onRecordUpdate?: (trace: DohPacketTrace) => void;
  onHostPartial?: (host: string, partial: DomainScanResult) => void;
  onHostComplete?: (progress: BatchProgress) => void;
  onUpdate?: (update: ProgressiveDomainUpdate) => void;
}

const nowMs = (): number =>
  typeof performance !== 'undefined' ? performance.now() : Date.now();

const wallNowMs = (): number => Date.now();

function createAbortError(): Error {
  const err = new Error('Operation aborted');
  err.name = 'AbortError';
  return err;
}

/** Combine multiple AbortSignals via native AbortSignal.any with leak-free fallback. */
export function combineAbortSignals(signals: Array<AbortSignal | undefined>): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const active = signals.filter((s): s is AbortSignal => Boolean(s));
  if (active.length === 0) {
    const ctrl = new AbortController();
    return { signal: ctrl.signal, cleanup: () => {} };
  }
  if (active.length === 1) {
    return { signal: active[0], cleanup: () => {} };
  }
  const abortSignalWithAny = AbortSignal as typeof AbortSignal & {
    any?: (items: AbortSignal[]) => AbortSignal;
  };
  if (typeof abortSignalWithAny.any === 'function') {
    return {
      signal: abortSignalWithAny.any(active),
      cleanup: () => {},
    };
  }
  const controller = new AbortController();
  const listeners: Array<() => void> = [];
  const onAbort = () => {
    if (!controller.signal.aborted) {
      controller.abort();
    }
  };
  for (const sig of active) {
    if (sig.aborted) {
      controller.abort();
      return { signal: controller.signal, cleanup: () => {} };
    }
    sig.addEventListener('abort', onAbort, { once: true });
    listeners.push(() => sig.removeEventListener('abort', onAbort));
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      for (const unsub of listeners) unsub();
    },
  };
}

function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  if (signal?.aborted) return Promise.reject(createAbortError());
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

class AsyncSemaphore {
  private active = 0;
  private readonly queue: Array<{
    resolve: (release: () => void) => void;
    reject: (err: Error) => void;
    signal?: AbortSignal;
    onAbort?: () => void;
  }> = [];

  constructor(private readonly limit: number) {}

  get inFlightCount(): number {
    return this.active;
  }

  acquire(signal?: AbortSignal): Promise<() => void> {
    if (signal?.aborted) {
      return Promise.reject(createAbortError());
    }
    if (this.active < this.limit) {
      this.active += 1;
      return Promise.resolve(this.makeRelease());
    }
    return new Promise<() => void>((resolve, reject) => {
      const waiter: {
        resolve: (release: () => void) => void;
        reject: (err: Error) => void;
        signal?: AbortSignal;
        onAbort?: () => void;
      } = { resolve, reject, signal };

      if (signal) {
        const onAbort = () => {
          const idx = this.queue.indexOf(waiter);
          if (idx >= 0) this.queue.splice(idx, 1);
          reject(createAbortError());
        };
        waiter.onAbort = onAbort;
        signal.addEventListener('abort', onAbort, { once: true });
      }
      this.queue.push(waiter);
    });
  }

  private makeRelease(): () => void {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.active = Math.max(0, this.active - 1);
      while (this.queue.length > 0) {
        const next = this.queue.shift()!;
        if (next.signal && next.onAbort) {
          next.signal.removeEventListener('abort', next.onAbort);
        }
        if (next.signal?.aborted) {
          next.reject(createAbortError());
          continue;
        }
        this.active += 1;
        next.resolve(this.makeRelease());
        return;
      }
    };
  }
}

const globalHttpSemaphore = new AsyncSemaphore(GLOBAL_MAX_IN_FLIGHT);

const resolverHealth: Record<DohResolverName, ResolverHealth> = {
  'dns.google': {
    resolver: 'dns.google',
    ewmaMs: 350,
    consecutiveFailures: 0,
    openUntilMs: 0,
  },
  'cloudflare-dns.com': {
    resolver: 'cloudflare-dns.com',
    ewmaMs: 350,
    consecutiveFailures: 0,
    openUntilMs: 0,
  },
};

const dohCache = new Map<string, CacheEntry>();

export function clearDohCache(): void {
  dohCache.clear();
}

export function getDohCacheSize(): number {
  return dohCache.size;
}

export function getGlobalDohInFlightCount(): number {
  return globalHttpSemaphore.inFlightCount;
}

export function getResolverHealthSnapshot(): Record<DohResolverName, ResolverHealth> {
  return {
    'dns.google': { ...resolverHealth['dns.google'] },
    'cloudflare-dns.com': { ...resolverHealth['cloudflare-dns.com'] },
  };
}

/** Reset DoH cache and resolver circuit-breakers (useful for tests & forced clean sweeps). */
export function resetDohEngineState(): void {
  dohCache.clear();
  resolverHealth['dns.google'] = {
    resolver: 'dns.google',
    ewmaMs: 350,
    consecutiveFailures: 0,
    openUntilMs: 0,
  };
  resolverHealth['cloudflare-dns.com'] = {
    resolver: 'cloudflare-dns.com',
    ewmaMs: 350,
    consecutiveFailures: 0,
    openUntilMs: 0,
  };
}

function getCachedAnswer(qname: string, qtype: QueryRecordType): CacheEntry | null {
  const key = `${qname.toLowerCase()}:${qtype}`;
  const entry = dohCache.get(key);
  if (!entry) return null;
  if (wallNowMs() >= entry.expiresAtMs) {
    dohCache.delete(key);
    return null;
  }
  dohCache.delete(key);
  dohCache.set(key, entry);
  return entry;
}

function setCachedAnswer(
  qname: string,
  qtype: QueryRecordType,
  entry: Omit<CacheEntry, 'expiresAtMs'>
): void {
  const key = `${qname.toLowerCase()}:${qtype}`;
  const clampedTtlSec = Math.max(
    CACHE_MIN_TTL_SEC,
    Math.min(CACHE_MAX_TTL_SEC, Math.round(entry.minTtlSec || 120))
  );
  if (dohCache.has(key)) {
    dohCache.delete(key);
  } else if (dohCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = dohCache.keys().next().value;
    if (oldestKey !== undefined) {
      dohCache.delete(oldestKey);
    }
  }
  dohCache.set(key, {
    ...entry,
    minTtlSec: clampedTtlSec,
    expiresAtMs: wallNowMs() + clampedTtlSec * 1000,
  });
}

function recordResolverSuccess(resolver: DohResolverName, durationMs: number): void {
  const h = resolverHealth[resolver];
  h.ewmaMs = Math.round(h.ewmaMs * 0.7 + durationMs * 0.3);
  h.consecutiveFailures = 0;
  // A response already in flight must not cancel a concurrent 429.
  h.openUntilMs = Math.max(0, h.rateLimitedUntilMs ?? 0);
}

function recordResolverFailure(
  resolver: DohResolverName,
  errorKind: DohErrorKind,
  retryAfterMs?: number
): void {
  if (errorKind === 'aborted') return;
  const h = resolverHealth[resolver];
  h.consecutiveFailures += 1;
  const now = wallNowMs();
  if (errorKind === 'http_429') {
    h.rateLimitedUntilMs = Math.max(h.rateLimitedUntilMs ?? 0, now + Math.max(CIRCUIT_OPEN_MS, retryAfterMs ?? 0));
    h.openUntilMs = h.rateLimitedUntilMs;
  } else if (errorKind === 'http_5xx' || (errorKind === 'timeout' && h.consecutiveFailures >= 2) || h.consecutiveFailures >= 3) {
    h.openUntilMs = Math.max(h.openUntilMs, now + CIRCUIT_OPEN_MS);
  }
}

function chooseOrderedEndpoints(): ReadonlyArray<{ label: DohResolverName; url: string }> {
  const now = wallNowMs();
  const google = DOH_ENDPOINTS[0];
  const cf = DOH_ENDPOINTS[1];
  const googleOpen = resolverHealth['dns.google'].openUntilMs > now;
  const cfOpen = resolverHealth['cloudflare-dns.com'].openUntilMs > now;

  if (googleOpen && !cfOpen) return [cf, google];
  if (cfOpen && !googleOpen) return [google, cf];
  if (googleOpen && cfOpen) {
    return resolverHealth['dns.google'].openUntilMs <= resolverHealth['cloudflare-dns.com'].openUntilMs
      ? [google, cf]
      : [cf, google];
  }
  return [google, cf];
}

export function normalizeDomain(input: string): string {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return '';
  let candidate = trimmed;
  candidate = candidate.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  candidate = candidate.split(/[/?#]/)[0] ?? '';
  if (candidate.includes('@')) {
    candidate = candidate.split('@').pop() ?? '';
  }
  candidate = candidate.replace(/:\d+$/, '');
  candidate = candidate.replace(/^\.+|\.+$/g, '');
  candidate = candidate.replace(/^www\./, '');
  return candidate;
}

export function isValidDomain(host: string): boolean {
  if (!host || host.length > 253) return false;
  if (!host.includes('.')) return false;
  if (/\s/.test(host)) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
  const labels = host.split('.');
  if (labels.some((label) => label.length === 0 || label.length > 63)) return false;
  if (labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label))) return false;
  const tld = labels[labels.length - 1];
  return tld.length >= 2 && /[a-z]/i.test(tld);
}

/** True for 2-label zone apexes (and common 2-part public-suffix apexes) where RFC 1034 forbids CNAME. */
export function isApexDomain(host: string): boolean {
  const labels = host.toLowerCase().split('.').filter(Boolean);
  if (labels.length <= 2) return true;
  if (labels.length === 3) {
    const suffix = `${labels[1]}.${labels[2]}`;
    if (MULTI_PART_PUBLIC_SUFFIXES.has(suffix)) return true;
  }
  return false;
}

/** Parse normalized PKI certificate authority names from RFC 8659 CAA records (issue/issuewild only). */
export function extractCaaIssuers(records: readonly string[]): string[] {
  const issuers = new Set<string>();
  for (const raw of records) {
    const trimmed = raw.trim();
    const match = /^\d+\s+(issue|issuewild)\s+"?([^"]*)"?/i.exec(trimmed);
    if (!match) continue;
    const value = match[2].trim();
    if (!value || value === ';') continue;

    let matchedKnown = false;
    for (const entry of CAA_AUTHORITY_MAP) {
      if (entry.pattern.test(value)) {
        issuers.add(entry.issuer);
        matchedKnown = true;
      }
    }
    if (!matchedKnown) {
      const caDomain = value.split(';')[0]?.trim().toLowerCase();
      if (caDomain && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(caDomain)) {
        issuers.add(caDomain);
      }
    }
  }
  return Array.from(issuers).sort((a, b) => a.localeCompare(b));
}

interface DohJsonResponse {
  Status?: number;
  TC?: boolean;
  Question?: Array<{ name: string; type: number }>;
  Answer?: Array<{ name: string; type: number; TTL?: number; data: unknown }>;
}

const stripTrailingDot = (name: string): string => name.toLowerCase().replace(/\.$/, '');

function parseRetryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const secs = Number(header.trim());
  if (Number.isFinite(secs) && secs >= 0) return Math.min(8e15, Math.ceil(secs * 1000));
  const date = Date.parse(header);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}

async function executeSingleDohAttempt(
  endpoint: { label: DohResolverName; url: string },
  qname: string,
  qtype: QueryRecordType,
  timeoutMs: number,
  parentSignal?: AbortSignal,
  fresh = false
): Promise<SingleAttemptResult> {
  const started = nowMs();
  if (parentSignal?.aborted) {
    return {
      ok: false,
      missing: false,
      records: [],
      resolver: endpoint.label,
      errorKind: 'aborted',
      durationMs: 0,
    };
  }

  let release: (() => void) | null = null;
  try {
    release = await globalHttpSemaphore.acquire(parentSignal);
  } catch {
    return {
      ok: false,
      missing: false,
      records: [],
      resolver: endpoint.label,
      errorKind: 'aborted',
      durationMs: Math.max(0, Math.round(nowMs() - started)),
    };
  }

  const timeoutController = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, timeoutMs);

  const combined = combineAbortSignals([parentSignal, timeoutController.signal]);

  try {
    const params = new URLSearchParams({ name: qname, type: qtype });
    const response = await fetch(`${endpoint.url}?${params.toString()}`, {
      headers: { Accept: 'application/dns-json' },
      ...(fresh ? { cache: 'no-store' } : {}),
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: combined.signal,
    });

    const elapsed = Math.max(1, Math.round(nowMs() - started));

    if (!response.ok) {
      const errorKind: DohErrorKind =
        response.status === 429
          ? 'http_429'
          : response.status >= 500
            ? 'http_5xx'
            : 'network';
      const retryAfterMs =
        response.status === 429
          ? parseRetryAfterMs(response.headers?.get?.('Retry-After') ?? null)
          : undefined;
      recordResolverFailure(endpoint.label, errorKind, retryAfterMs);
      return {
        ok: false,
        missing: false,
        records: [],
        resolver: endpoint.label,
        httpStatus: response.status,
        errorKind,
        retryAfterMs,
        durationMs: elapsed,
      };
    }

    const dns = (await response.json()) as DohJsonResponse;

    if (dns.TC) {
      recordResolverFailure(endpoint.label, 'truncated');
      return {
        ok: false,
        missing: false,
        records: [],
        resolver: endpoint.label,
        httpStatus: response.status,
        dnsStatus: dns.Status,
        errorKind: 'truncated',
        durationMs: elapsed,
      };
    }

    if (dns.Status !== 0 && dns.Status !== 3) {
      recordResolverFailure(endpoint.label, 'servfail');
      return {
        ok: false,
        missing: false,
        records: [],
        resolver: endpoint.label,
        httpStatus: response.status,
        dnsStatus: dns.Status,
        errorKind: 'servfail',
        durationMs: elapsed,
      };
    }

    if (
      dns.Question &&
      (dns.Question.length !== 1 ||
        stripTrailingDot(dns.Question[0].name) !== qname.toLowerCase() ||
        dns.Question[0].type !== DNS_TYPE_CODES[qtype])
    ) {
      recordResolverFailure(endpoint.label, 'question_mismatch');
      return {
        ok: false,
        missing: false,
        records: [],
        resolver: endpoint.label,
        httpStatus: response.status,
        dnsStatus: dns.Status,
        errorKind: 'question_mismatch',
        durationMs: elapsed,
      };
    }

    if (dns.Status === 3) {
      recordResolverSuccess(endpoint.label, elapsed);
      return {
        ok: true,
        missing: true,
        records: [],
        resolver: endpoint.label,
        httpStatus: response.status,
        dnsStatus: 3,
        minTtlSec: 60,
        durationMs: elapsed,
      };
    }

    const matchingAnswers = (dns.Answer ?? []).filter(
      (answer) =>
        answer.type === DNS_TYPE_CODES[qtype] &&
        stripTrailingDot(answer.name) === qname.toLowerCase() &&
        typeof answer.data === 'string'
    );
    const records = matchingAnswers.map((answer) => answer.data as string);
    const ttls = matchingAnswers
      .map((answer) => (typeof answer.TTL === 'number' && answer.TTL > 0 ? answer.TTL : null))
      .filter((t): t is number => t !== null);
    const minTtlSec = ttls.length > 0 ? Math.min(...ttls) : 120;

    recordResolverSuccess(endpoint.label, elapsed);
    return {
      ok: true,
      missing: false,
      records,
      recordTtls: matchingAnswers.map(({ TTL }) => typeof TTL === 'number' && TTL >= 0 ? TTL : null),
      resolver: endpoint.label,
      httpStatus: response.status,
      dnsStatus: 0,
      minTtlSec,
      durationMs: elapsed,
    };
  } catch (err) {
    const elapsed = Math.max(1, Math.round(nowMs() - started));
    const isParentAborted = Boolean(parentSignal?.aborted);
    const errName = err instanceof Error ? err.name : '';
    const errorKind: DohErrorKind = isParentAborted
      ? 'aborted'
      : timedOut || errName === 'TimeoutError'
        ? 'timeout'
        : errName === 'AbortError'
          ? 'aborted'
          : 'network';
    recordResolverFailure(endpoint.label, errorKind);
    return {
      ok: false,
      missing: false,
      records: [],
      resolver: endpoint.label,
      errorKind,
      durationMs: elapsed,
    };
  } finally {
    clearTimeout(timeoutId);
    combined.cleanup();
    release?.();
  }
}

/** Decoder: only the three requested RRsets, no scan cache, subdomain fan-out or target HTTP. */
export async function queryMailRecord(domain: string, source: 'MX' | 'TXT' | '_dmarc TXT', signal: AbortSignal) {
  if (!isValidDomain(domain)) throw new Error('Invalid domain');
  const name = source === '_dmarc TXT' ? `_dmarc.${domain}` : domain;
  const type = source === 'MX' ? 'MX' : 'TXT';
  let result: SingleAttemptResult | undefined;
  for (const endpoint of chooseOrderedEndpoints()) {
    if (signal.aborted || resolverHealth[endpoint.label].openUntilMs > wallNowMs()) continue;
    result = await executeSingleDohAttempt(endpoint, name, type, 4800, signal, true);
    if (result.ok || result.errorKind === 'http_429') break;
  }
  const retryAt = result?.errorKind === 'http_429' ? resolverHealth[result.resolver].openUntilMs
    : Math.min(...DOH_ENDPOINTS.map(({ label }) => resolverHealth[label].openUntilMs));
  return { result, retryAt: retryAt > wallNowMs() ? retryAt : null };
}

async function runHedgedPass(
  endpoints: ReadonlyArray<{ label: DohResolverName; url: string }>,
  qname: string,
  qtype: QueryRecordType,
  hedgeDelayMs: number,
  timeoutMs: number,
  parentSignal?: AbortSignal,
  onHedged?: (secondaryResolver: DohResolverName) => void
): Promise<HedgedQueryResult> {
  const started = nowMs();
  if (parentSignal?.aborted) {
    return {
      ok: false,
      missing: false,
      records: [],
      resolver: 'none',
      authoritativeResolver: 'none',
      hedged: false,
      winner: 'none',
      errorKind: 'aborted',
      durationMs: 0,
    };
  }

  const [primary, secondary] = endpoints;

  return new Promise<HedgedQueryResult>((resolve) => {
    let settled = false;
    let primaryDone = false;
    let secondaryStarted = false;
    let secondaryDone = false;
    let hedged = false;
    let lastFailure: SingleAttemptResult | null = null;
    let hedgeTimer: ReturnType<typeof setTimeout> | null = null;

    const primaryCtrl = new AbortController();
    const secondaryCtrl = new AbortController();

    const cleanupAndResolve = (outcome: HedgedQueryResult) => {
      if (settled) return;
      settled = true;
      if (hedgeTimer !== null) {
        clearTimeout(hedgeTimer);
        hedgeTimer = null;
      }
      parentSignal?.removeEventListener('abort', onParentAbort);
      resolve(outcome);
    };

    const onParentAbort = () => {
      primaryCtrl.abort();
      secondaryCtrl.abort();
      cleanupAndResolve({
        ok: false,
        missing: false,
        records: [],
        resolver: 'none',
        authoritativeResolver: 'none',
        hedged,
        winner: 'none',
        errorKind: 'aborted',
        durationMs: Math.max(0, Math.round(nowMs() - started)),
      });
    };

    if (parentSignal) {
      if (parentSignal.aborted) {
        onParentAbort();
        return;
      }
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }

    const startSecondary = (isHedge: boolean) => {
      if (settled || secondaryStarted || !secondary) return;
      secondaryStarted = true;
      if (isHedge) {
        hedged = true;
        onHedged?.(secondary.label);
      }

      const secCombined = combineAbortSignals([parentSignal, secondaryCtrl.signal]);
      void executeSingleDohAttempt(
        secondary,
        qname,
        qtype,
        timeoutMs,
        secCombined.signal
      ).then((res) => {
        secCombined.cleanup();
        secondaryDone = true;
        if (settled) return;
        if (res.ok) {
          primaryCtrl.abort();
          cleanupAndResolve({
            ok: true,
            missing: res.missing,
            records: res.records,
            resolver: res.resolver,
            authoritativeResolver: res.resolver,
            hedged,
            winner: 'secondary',
            httpStatus: res.httpStatus,
            dnsStatus: res.dnsStatus,
            minTtlSec: res.minTtlSec,
            durationMs: Math.max(1, Math.round(nowMs() - started)),
          });
          return;
        }
        lastFailure = res;
        if (primaryDone) {
          cleanupAndResolve({
            ok: false,
            missing: false,
            records: [],
            resolver: 'none',
            authoritativeResolver: 'none',
            hedged,
            winner: 'none',
            httpStatus: res.httpStatus,
            dnsStatus: res.dnsStatus,
            errorKind: res.errorKind ?? 'network',
            durationMs: Math.max(1, Math.round(nowMs() - started)),
          });
        }
      });
    };

    const primCombined = combineAbortSignals([parentSignal, primaryCtrl.signal]);
    void executeSingleDohAttempt(
      primary,
      qname,
      qtype,
      timeoutMs,
      primCombined.signal
    ).then((res) => {
      primCombined.cleanup();
      primaryDone = true;
      if (settled) return;
      if (res.ok) {
        if (hedgeTimer !== null) {
          clearTimeout(hedgeTimer);
          hedgeTimer = null;
        }
        if (secondaryStarted && !secondaryDone) {
          secondaryCtrl.abort();
        }
        cleanupAndResolve({
          ok: true,
          missing: res.missing,
          records: res.records,
          resolver: res.resolver,
          authoritativeResolver: res.resolver,
          hedged,
          winner: 'primary',
          httpStatus: res.httpStatus,
          dnsStatus: res.dnsStatus,
          minTtlSec: res.minTtlSec,
          durationMs: Math.max(1, Math.round(nowMs() - started)),
        });
        return;
      }

      lastFailure = res;
      if (hedgeTimer !== null) {
        clearTimeout(hedgeTimer);
        hedgeTimer = null;
      }
      if (!secondaryStarted && secondary) {
        startSecondary(false);
      } else if (secondaryDone || !secondary) {
        cleanupAndResolve({
          ok: false,
          missing: false,
          records: [],
          resolver: 'none',
          authoritativeResolver: 'none',
          hedged,
          winner: 'none',
          httpStatus: lastFailure.httpStatus,
          dnsStatus: lastFailure.dnsStatus,
          errorKind: lastFailure.errorKind ?? 'network',
          durationMs: Math.max(1, Math.round(nowMs() - started)),
        });
      }
    });

    if (secondary) {
      hedgeTimer = setTimeout(() => {
        hedgeTimer = null;
        if (!settled && !primaryDone && !secondaryStarted) {
          startSecondary(true);
        }
      }, Math.max(10, hedgeDelayMs));
    }
  });
}

async function queryDohResilient(
  qname: string,
  qtype: QueryRecordType,
  options: {
    signal?: AbortSignal;
    forceRefresh?: boolean;
    hedgeDelayMs?: number;
    attemptTimeoutMs?: number;
    onHedged?: (secondaryResolver: DohResolverName) => void;
  }
): Promise<HedgedQueryResult> {
  if (!options.forceRefresh) {
    const cached = getCachedAnswer(qname, qtype);
    if (cached) {
      return {
        ok: true,
        missing: cached.missing,
        records: cached.records,
        resolver: 'cache',
        authoritativeResolver: cached.originalResolver,
        hedged: false,
        winner: 'cache',
        dnsStatus: cached.dnsStatus,
        minTtlSec: cached.minTtlSec,
        durationMs: 0,
      };
    }
  }

  const hedgeDelayMs = options.hedgeDelayMs ?? DEFAULT_HEDGE_DELAY_MS;
  const timeoutMs = options.attemptTimeoutMs ?? DEFAULT_ATTEMPT_TIMEOUT_MS;
  const endpoints = chooseOrderedEndpoints();

  let outcome = await runHedgedPass(
    endpoints,
    qname,
    qtype,
    hedgeDelayMs,
    timeoutMs,
    options.signal,
    options.onHedged
  );

  const retryable =
    outcome.errorKind === 'timeout' ||
    outcome.errorKind === 'http_5xx' ||
    outcome.errorKind === 'servfail';

  if (!outcome.ok && retryable && !options.signal?.aborted) {
    const backoffMs = Math.min(280, Math.max(40, Math.round(hedgeDelayMs * 0.35)));
    try {
      await abortableDelay(backoffMs, options.signal);
      const retryEndpoints = chooseOrderedEndpoints();
      const retryAttempt = await executeSingleDohAttempt(
        retryEndpoints[0],
        qname,
        qtype,
        Math.min(timeoutMs, 1400),
        options.signal
      );
      if (retryAttempt.ok) {
        outcome = {
          ok: true,
          missing: retryAttempt.missing,
          records: retryAttempt.records,
          resolver: retryAttempt.resolver,
          authoritativeResolver: retryAttempt.resolver,
          hedged: true,
          winner: 'secondary',
          httpStatus: retryAttempt.httpStatus,
          dnsStatus: retryAttempt.dnsStatus,
          minTtlSec: retryAttempt.minTtlSec,
          durationMs: outcome.durationMs + backoffMs + retryAttempt.durationMs,
        };
      }
    } catch {
      outcome = {
        ...outcome,
        errorKind: 'aborted',
      };
    }
  }

  if (outcome.ok && outcome.authoritativeResolver !== 'none') {
    setCachedAnswer(qname, qtype, {
      missing: outcome.missing,
      records: outcome.records,
      dnsStatus: outcome.dnsStatus ?? (outcome.missing ? 3 : 0),
      minTtlSec: outcome.minTtlSec ?? 120,
      originalResolver: outcome.authoritativeResolver,
    });
  }

  return outcome;
}

function matchesOwnBrandHost(
  normalizedHost: string,
  apexBrandLabel: string,
  rule: CompiledRule
): boolean {
  const lowerHost = normalizedHost.toLowerCase();
  for (const excl of rule.excludeDomains) {
    if (lowerHost === excl || lowerHost.endsWith(`.${excl}`)) {
      return true;
    }
  }
  if (apexBrandLabel && rule.roots.includes(apexBrandLabel)) {
    return true;
  }
  return false;
}

function ruleAppliesToRecordType(
  rule: CompiledRule,
  type: QueryRecordType | 'SUB'
): boolean {
  if (type === 'CAA') {
    return rule.recordTypes.includes('CAA');
  }
  if (type === 'SUB') {
    return rule.recordTypes.includes('SUB') || rule.recordTypes.includes('CNAME');
  }
  return rule.recordTypes.includes(type);
}

export function identifySignalsInRecord(
  host: string,
  type: QueryRecordType | 'SUB',
  data: string,
  subdomainPrefix?: SubdomainProbePrefix,
  evidence?: 'exchange' | 'include' | 'verification'
): RawSignal[] {
  const text = data.replace(/"\s*"/g, '').replace(/^"|"$/g, '');
  const isSpf = type === 'TXT' && /^v=spf1(?:\s|$)/i.test(text);
  const normalizedHost = normalizeDomain(host) || host.toLowerCase();
  const apexBrandLabel = extractDomainStem(normalizedHost);
  const firstToken = text.trimStart().split(/\s/)[0] ?? '';
  const hits: RawSignal[] = [];

  if (isSpf) {
    hits.push({
      name: 'SPF',
      category: 'auth',
      type: 'TXT',
      confidence: 'medium',
      excerpt: data.slice(0, 512),
      isSelfVerification: false,
      isOwnBrand: false,
    });
  }

  // For CAA, only evaluate issue / issuewild directives (skip iodef mailto URIs)
  if (type === 'CAA' && !/^\d+\s+issue(?:wild)?\s+/i.test(text.trim())) {
    return hits;
  }

  for (const rule of COMPILED_RULES) {
    if (!ruleAppliesToRecordType(rule, type)) continue;

    const match = rule.marker.exec(text);
    if (!match) continue;
    const index = match.index;
    // The single-domain report attributes a specific token, not a whole free-form TXT value.
    if (evidence === 'exchange' && (index + match[0].length !== text.length ||
      (index > 0 && match[0][0] !== '.' && text[index - 1] !== '.'))) continue;
    if (evidence === 'include' && (index !== 0 || !/^include:/i.test(match[0]) || match[0].length !== text.length)) continue;
    if (evidence === 'verification' && (index !== 0 || !/[=:]|^fastly-domain-delegation-/i.test(match[0]))) continue;
    const token = text.slice(index).trimStart().split(/\s/)[0] ?? '';
    const explicit =
      type === 'TXT' &&
      !isSpf &&
      index <= 1 &&
      (EXPLICIT_TXT_PREFIX_RE.test(token) || EXPLICIT_TXT_PREFIX_RE.test(firstToken));

    const matchesOwnBrand = matchesOwnBrandHost(normalizedHost, apexBrandLabel, rule);

    // Suppress non-explicit self-domain mentions (e.g. include:spf1.stripe.com or ns1.vercel-dns.com)
    if (!explicit && matchesOwnBrand) {
      continue;
    }

    const confidence: SignalConfidence =
      explicit || type === 'MX' || type === 'CAA' || type === 'SUB'
        ? 'high'
        : isSpf || type !== 'TXT'
          ? 'medium'
          : 'low';

    const start = Math.max(0, index - 32);
    const rawExcerpt =
      type === 'SUB' && subdomainPrefix
        ? `${subdomainPrefix}.${normalizedHost} CNAME ${text.replace(/\.$/, '')}`.slice(0, 180)
        : data.slice(start, start + 180);

    hits.push({
      name: rule.name,
      category: rule.category,
      type,
      confidence,
      excerpt: rawExcerpt,
      isSelfVerification: rule.isSelfVerification,
      isOwnBrand: matchesOwnBrand,
    });
  }

  return hits;
}

export function groupAndRankSignals(rawSignals: RawSignal[]): GroupedSignal[] {
  const map = new Map<string, GroupedSignal>();

  for (const sig of rawSignals) {
    const isPolicy = sig.category === 'auth';
    const key = isPolicy && sig.name.startsWith('DMARC') ? 'DMARC' : sig.name;
    const existing = map.get(key);
    const selfVerify = Boolean(sig.isSelfVerification || isSelfVerificationSignal(sig.name));
    const ownBrand = Boolean(sig.isOwnBrand);

    if (!existing) {
      map.set(key, {
        name: sig.name,
        category: sig.category,
        highestConfidence: sig.confidence,
        recordTypes: [sig.type],
        bestExcerpt: sig.excerpt,
        matchCount: 1,
        excerpts: [sig.excerpt],
        isSelfVerification: selfVerify,
        isPolicy,
        isOwnBrand: ownBrand,
      });
    } else {
      existing.matchCount += 1;
      existing.isOwnBrand = Boolean(existing.isOwnBrand || ownBrand);
      if (!existing.recordTypes.includes(sig.type)) {
        existing.recordTypes.push(sig.type);
      }
      if (!existing.excerpts.includes(sig.excerpt)) {
        existing.excerpts.push(sig.excerpt);
      }
      if (CONFIDENCE_RANK[sig.confidence] < CONFIDENCE_RANK[existing.highestConfidence]) {
        existing.highestConfidence = sig.confidence;
        existing.bestExcerpt = sig.excerpt;
      }
    }
  }

  const grouped = Array.from(map.values());

  // Rank strictly:
  // 0: third-party vendors by category (ai, crm, security, cloud, workspace)
  // 1: low-intent ownership tokens (e.g. Google site verification)
  // 2: own-brand verification tokens (e.g. stripe-verification on stripe.com)
  // 3: auth policies (DMARC then SPF)
  grouped.sort((a, b) => {
    const tier = (sig: GroupedSignal): number => {
      if (sig.isPolicy) return 3;
      if (sig.isOwnBrand) return 2;
      if (sig.isSelfVerification) return 1;
      return 0;
    };
    const tierDiff = tier(a) - tier(b);
    if (tierDiff !== 0) return tierDiff;

    if (!a.isPolicy && !b.isPolicy) {
      const catA = a.category === 'auth' ? 99 : CATEGORY_META[a.category].rank;
      const catB = b.category === 'auth' ? 99 : CATEGORY_META[b.category].rank;
      if (catA !== catB) return catA - catB;
    } else if (a.isPolicy && b.isPolicy) {
      const dmarcA = a.name.startsWith('DMARC') ? 0 : 1;
      const dmarcB = b.name.startsWith('DMARC') ? 0 : 1;
      if (dmarcA !== dmarcB) return dmarcA - dmarcB;
    }

    const confDiff =
      CONFIDENCE_RANK[a.highestConfidence] - CONFIDENCE_RANK[b.highestConfidence];
    if (confDiff !== 0) return confDiff;

    if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
    return a.name.localeCompare(b.name);
  });

  return grouped;
}

export function extractDmarcPolicy(records: string[]): {
  policy: DmarcPolicy;
  rawExcerpt: string | null;
} {
  for (const data of records) {
    const cleaned = data.replace(/"\s*"/g, '').replace(/^"|"$/g, '');
    const match = /(?:^|;)\s*p\s*=\s*(reject|quarantine|none)\s*(?:;|$)/i.exec(cleaned);
    if (/^v=DMARC1\s*;/i.test(cleaned) && match) {
      const value = match[1].toLowerCase() as 'reject' | 'quarantine' | 'none';
      return { policy: `p=${value}`, rawExcerpt: data };
    }
  }
  return { policy: null, rawExcerpt: null };
}

function summarizeResolvers(used: Set<DohResolverName>): ResolverEndpoint {
  if (used.size === 0) return 'none';
  if (used.size === 1) return Array.from(used)[0];
  return 'mixed';
}

function computeStatus(
  primaryQueriedCount: number,
  primaryNxdomainCount: number,
  failedSources: DnsRecordType[],
  rawSignals: RawSignal[]
): DomainStatus {
  if (primaryQueriedCount > 0 && primaryNxdomainCount === primaryQueriedCount) {
    return 'Domain not found';
  }
  if (failedSources.length > 0) {
    return rawSignals.length > 0 ? 'Partial match' : 'Inconclusive';
  }
  return rawSignals.length > 0 ? 'Match' : 'No signal';
}

export async function scanDomain(
  inputHost: string,
  options: ScanDomainOptions = {}
): Promise<DomainScanResult> {
  const normalizedHost = normalizeDomain(inputHost);
  const checkedUtc = new Date().toISOString();
  const runDeepSub = Boolean(options.deepSubdomainScan ?? options.deepSubdomains);

  if (!isValidDomain(normalizedHost)) {
    return {
      host: inputHost.trim(),
      normalizedHost,
      status: 'Invalid',
      latencyMs: 0,
      resolverUsed: 'none',
      dmarcPolicy: null,
      hasSpf: false,
      groupedSignals: [],
      rawSignals: [],
      failedSources: [],
      checkedUtc,
      traces: [],
      subProbed: false,
      caaIssuers: [],
      note: 'Expected a valid domain name such as stripe.com.',
    };
  }

  const hostStartedAt = nowMs();
  const batchT0 = options.batchStartMs ?? hostStartedAt;
  const skipApexCname = isApexDomain(normalizedHost);
  const activeSources: DnsRecordType[] = skipApexCname
    ? PRIORITIZED_SOURCES.filter((s) => s !== 'CNAME')
    : [...PRIORITIZED_SOURCES];

  const totalTasks = activeSources.length + (runDeepSub ? SUBDOMAIN_PROBE_PREFIXES.length : 0);

  const rawSignals: RawSignal[] = [];
  const failedSources: DnsRecordType[] = [];
  const txtRecords: string[] = [];
  const caaRecords: string[] = [];
  const subdomainProbes: SubdomainProbeResult[] = [];
  const usedResolvers = new Set<DohResolverName>();
  const tracesByKey = new Map<string, DohPacketTrace>();
  let dmarcPolicy: DmarcPolicy = null;
  let hasSpf = false;
  let primaryQueriedCount = 0;
  let primaryNxdomainCount = 0;
  let completedSources = 0;
  let cacheHits = 0;
  let subErrorCount = 0;

  if (skipApexCname) {
    const skippedTrace: DohPacketTrace = {
      id: `${normalizedHost}:CNAME`,
      host: normalizedHost,
      source: 'CNAME',
      qname: normalizedHost,
      qtype: 'CNAME',
      status: 'skipped',
      startedAtMs: Math.max(0, Math.round(hostStartedAt - batchT0)),
      endedAtMs: Math.max(0, Math.round(hostStartedAt - batchT0)),
      durationMs: 0,
      resolver: 'none',
      hedged: false,
      winner: 'none',
      answerCount: 0,
    };
    tracesByKey.set('CNAME', skippedTrace);
  }

  const buildSnapshotResult = (final: boolean): DomainScanResult => {
    const elapsed = Math.max(1, Math.round(nowMs() - hostStartedAt));
    const groupedSignals = groupAndRankSignals(rawSignals);
    const orderedTraces: DohPacketTrace[] = [];
    for (const s of PRIORITIZED_SOURCES) {
      const tr = tracesByKey.get(s);
      if (tr) orderedTraces.push(tr);
    }
    if (runDeepSub) {
      for (const prefix of SUBDOMAIN_PROBE_PREFIXES) {
        const tr = tracesByKey.get(`SUB:${prefix}`);
        if (tr) orderedTraces.push(tr);
      }
    }
    const status = computeStatus(
      primaryQueriedCount,
      primaryNxdomainCount,
      failedSources,
      rawSignals
    );
    const allFromCache =
      final && completedSources > 0 && cacheHits === completedSources;
    const caaIssuers = extractCaaIssuers(caaRecords);
    const spfAudit = auditSpfFromTxtRecords(txtRecords, normalizedHost, dmarcPolicy);

    return {
      host: inputHost.trim(),
      normalizedHost,
      status,
      latencyMs: allFromCache ? 1 : elapsed,
      resolverUsed: summarizeResolvers(usedResolvers),
      dmarcPolicy,
      hasSpf,
      groupedSignals,
      rawSignals: [...rawSignals],
      failedSources: [...failedSources],
      checkedUtc,
      traces: orderedTraces,
      fromCache: allFromCache,
      subProbed: runDeepSub,
      subdomainProbes: runDeepSub ? [...subdomainProbes] : undefined,
      caaIssuers,
      spfAudit,
      note:
        subErrorCount > 0
          ? `${subErrorCount} optional subdomain probe${subErrorCount === 1 ? '' : 's'} timed out; apex results unaffected.`
          : undefined,
    };
  };

  options.onUpdate?.({
    host: normalizedHost,
    phase: 'started',
    completedSources: 0,
    totalSources: totalTasks,
    partialResult: buildSnapshotResult(false),
  });

  const primaryTasks = activeSources.map(async (source) => {
    const qname = source === '_dmarc TXT' ? `_dmarc.${normalizedHost}` : normalizedHost;
    const qtype: QueryRecordType = source === '_dmarc TXT' ? 'TXT' : (source as QueryRecordType);
    const queryStartRel = Math.max(0, Math.round(nowMs() - batchT0));
    const isPrimary = source !== '_dmarc TXT' && source !== 'CAA' && source !== 'SUB';

    const inFlightTrace: DohPacketTrace = {
      id: `${normalizedHost}:${source}`,
      host: normalizedHost,
      source,
      qname,
      qtype,
      status: 'in_flight',
      startedAtMs: queryStartRel,
      endedAtMs: queryStartRel,
      durationMs: 0,
      resolver: chooseOrderedEndpoints()[0].label,
      hedged: false,
      winner: 'none',
      answerCount: 0,
    };
    tracesByKey.set(source, inFlightTrace);
    options.onRecordUpdate?.({ ...inFlightTrace });

    const answer = await queryDohResilient(qname, qtype, {
      signal: options.signal,
      forceRefresh: options.forceRefresh,
      hedgeDelayMs: options.hedgeDelayMs,
      attemptTimeoutMs: options.attemptTimeoutMs,
      onHedged: (secondaryResolver) => {
        const hedgedTrace: DohPacketTrace = {
          ...inFlightTrace,
          status: 'hedged',
          hedged: true,
          resolver: secondaryResolver,
          endedAtMs: Math.max(queryStartRel, Math.round(nowMs() - batchT0)),
          durationMs: Math.max(1, Math.round(nowMs() - batchT0) - queryStartRel),
        };
        tracesByKey.set(source, hedgedTrace);
        options.onRecordUpdate?.({ ...hedgedTrace });
      },
    });

    const queryEndRel = Math.max(queryStartRel, Math.round(nowMs() - batchT0));
    const matchedNames: string[] = [];

    if (isPrimary) {
      primaryQueriedCount += 1;
    }

    if (!answer.ok) {
      // Only primary sources & _dmarc TXT fail the host scan; optional CAA errors stay isolated.
      if (source !== 'CAA') {
        failedSources.push(source);
      }
    } else {
      if (answer.resolver === 'cache') {
        cacheHits += 1;
      }
      if (answer.authoritativeResolver !== 'none') {
        usedResolvers.add(answer.authoritativeResolver);
      }

      if (answer.missing) {
        // Strict NXDOMAIN separation: CAA/SUB/_dmarc NXDOMAIN never marks apex as missing.
        if (isPrimary) {
          primaryNxdomainCount += 1;
        }
      } else if (source === '_dmarc TXT') {
        const parsed = extractDmarcPolicy(answer.records);
        if (parsed.policy && parsed.rawExcerpt) {
          dmarcPolicy = parsed.policy;
          const sigName = `DMARC ${parsed.policy}`;
          matchedNames.push(sigName);
          rawSignals.push({
            name: sigName,
            category: 'auth',
            type: '_dmarc TXT',
            confidence: 'high',
            excerpt: parsed.rawExcerpt.slice(0, 180),
            isSelfVerification: false,
            isOwnBrand: false,
          });
        }
      } else {
        if (source === 'TXT') {
          txtRecords.push(...answer.records);
        } else if (source === 'CAA') {
          caaRecords.push(...answer.records);
        }
        for (const data of answer.records) {
          const hits = identifySignalsInRecord(normalizedHost, qtype, data);
          for (const hit of hits) {
            if (hit.name === 'SPF') hasSpf = true;
            if (!matchedNames.includes(hit.name) && !hit.isOwnBrand) {
              matchedNames.push(hit.name);
            }
            rawSignals.push(hit);
          }
        }
      }
    }

    completedSources += 1;

    const finalTrace: DohPacketTrace = {
      id: `${normalizedHost}:${source}`,
      host: normalizedHost,
      source,
      qname,
      qtype,
      status: !answer.ok ? 'error' : answer.missing ? 'nxdomain' : 'ok',
      startedAtMs: queryStartRel,
      endedAtMs: queryEndRel,
      durationMs: answer.durationMs,
      resolver: answer.resolver,
      hedged: answer.hedged,
      winner: answer.winner,
      httpStatus: answer.httpStatus,
      dnsStatus: answer.dnsStatus,
      answerCount: answer.records.length,
      minTtlSec: answer.minTtlSec,
      matchedVendorNames: matchedNames,
      errorKind: answer.errorKind,
    };

    tracesByKey.set(source, finalTrace);
    options.onRecordUpdate?.({ ...finalTrace });

    const partial = buildSnapshotResult(false);
    options.onHostPartial?.(normalizedHost, partial);
    options.onUpdate?.({
      host: normalizedHost,
      phase: 'record',
      completedSources,
      totalSources: totalTasks,
      trace: finalTrace,
      partialResult: partial,
    });
  });

  const subTasks = runDeepSub
    ? SUBDOMAIN_PROBE_PREFIXES.map(async (prefix) => {
        const qname = `${prefix}.${normalizedHost}`;
        const traceKey = `SUB:${prefix}`;
        const queryStartRel = Math.max(0, Math.round(nowMs() - batchT0));

        const inFlightTrace: DohPacketTrace = {
          id: `${normalizedHost}:SUB:${prefix}`,
          host: normalizedHost,
          source: 'SUB',
          qname,
          qtype: 'CNAME',
          subdomainPrefix: prefix,
          status: 'in_flight',
          startedAtMs: queryStartRel,
          endedAtMs: queryStartRel,
          durationMs: 0,
          resolver: chooseOrderedEndpoints()[0].label,
          hedged: false,
          winner: 'none',
          answerCount: 0,
        };
        tracesByKey.set(traceKey, inFlightTrace);
        options.onRecordUpdate?.({ ...inFlightTrace });

        const answer = await queryDohResilient(qname, 'CNAME', {
          signal: options.signal,
          forceRefresh: options.forceRefresh,
          hedgeDelayMs: options.hedgeDelayMs,
          attemptTimeoutMs: options.attemptTimeoutMs,
          onHedged: (secondaryResolver) => {
            const hedgedTrace: DohPacketTrace = {
              ...inFlightTrace,
              status: 'hedged',
              hedged: true,
              resolver: secondaryResolver,
              endedAtMs: Math.max(queryStartRel, Math.round(nowMs() - batchT0)),
              durationMs: Math.max(1, Math.round(nowMs() - batchT0) - queryStartRel),
            };
            tracesByKey.set(traceKey, hedgedTrace);
            options.onRecordUpdate?.({ ...hedgedTrace });
          },
        });

        const queryEndRel = Math.max(queryStartRel, Math.round(nowMs() - batchT0));
        const matchedNames: string[] = [];

        if (!answer.ok) {
          // Strict SUB isolation: never push into failedSources or mark apex Inconclusive.
          subErrorCount += 1;
          subdomainProbes.push({
            prefix,
            qname,
            status: 'error',
            targets: [],
            matchedVendors: [],
            latencyMs: answer.durationMs,
            resolver: answer.resolver,
          });
        } else {
          if (answer.resolver === 'cache') {
            cacheHits += 1;
          }
          if (answer.authoritativeResolver !== 'none') {
            usedResolvers.add(answer.authoritativeResolver);
          }

          if (answer.missing) {
            // Strict NXDOMAIN isolation: never increments primaryNxdomainCount.
            subdomainProbes.push({
              prefix,
              qname,
              status: 'nxdomain',
              targets: [],
              matchedVendors: [],
              latencyMs: answer.durationMs,
              resolver: answer.resolver,
            });
          } else {
            for (const data of answer.records) {
              const hits = identifySignalsInRecord(normalizedHost, 'SUB', data, prefix);
              for (const hit of hits) {
                if (!matchedNames.includes(hit.name) && !hit.isOwnBrand) {
                  matchedNames.push(hit.name);
                }
                rawSignals.push(hit);
              }
            }
            subdomainProbes.push({
              prefix,
              qname,
              status: 'ok',
              targets: answer.records.map((r) => r.replace(/\.$/, '')),
              matchedVendors: [...matchedNames],
              latencyMs: answer.durationMs,
              resolver: answer.resolver,
            });
          }
        }

        completedSources += 1;

        const finalTrace: DohPacketTrace = {
          id: `${normalizedHost}:SUB:${prefix}`,
          host: normalizedHost,
          source: 'SUB',
          qname,
          qtype: 'CNAME',
          subdomainPrefix: prefix,
          status: !answer.ok ? 'error' : answer.missing ? 'nxdomain' : 'ok',
          startedAtMs: queryStartRel,
          endedAtMs: queryEndRel,
          durationMs: answer.durationMs,
          resolver: answer.resolver,
          hedged: answer.hedged,
          winner: answer.winner,
          httpStatus: answer.httpStatus,
          dnsStatus: answer.dnsStatus,
          answerCount: answer.records.length,
          minTtlSec: answer.minTtlSec,
          matchedVendorNames: matchedNames,
          errorKind: answer.errorKind,
        };

        tracesByKey.set(traceKey, finalTrace);
        options.onRecordUpdate?.({ ...finalTrace });

        const partial = buildSnapshotResult(false);
        options.onHostPartial?.(normalizedHost, partial);
        options.onUpdate?.({
          host: normalizedHost,
          phase: 'record',
          completedSources,
          totalSources: totalTasks,
          trace: finalTrace,
          partialResult: partial,
        });
      })
    : [];

  await Promise.all([...primaryTasks, ...subTasks]);

  const finalResult = buildSnapshotResult(true);
  options.onUpdate?.({
    host: normalizedHost,
    phase: 'completed',
    completedSources,
    totalSources: totalTasks,
    partialResult: finalResult,
  });

  return finalResult;
}

/** Third-party detected vendors (strictly excludes SPF/DMARC policies AND own-brand tokens). */
export const getDetectedVendors = (result: DomainScanResult): GroupedSignal[] =>
  result.groupedSignals.filter((signal) => !signal.isPolicy && !signal.isOwnBrand);

/** Own-brand verification tokens (e.g. stripe-verification on stripe.com) for Forensic Inspector display. */
export const getOwnBrandSignals = (result: DomainScanResult): GroupedSignal[] =>
  result.groupedSignals.filter((signal) => !signal.isPolicy && Boolean(signal.isOwnBrand));

/**
 * Canonical Extension Blind-Spot metric shared across Observatory, Workbench,
 * ICP Playbooks, AI Bridge, and Brief Renderer.
 */
export function getVendorExtensionStats(result: DomainScanResult): VendorExtensionStats {
  const coreVendors = getDetectedVendors(result).filter((v) => !v.isSelfVerification);
  let blindSpotCount = 0;
  let partialCount = 0;

  for (const vendor of coreVendors) {
    const spec = getVendorSpec(vendor.name);
    if (spec?.extensionVisible === 'partial') {
      partialCount += 1;
    } else {
      blindSpotCount += 1;
    }
  }

  const total = coreVendors.length;
  const blindSpotPct = total > 0 ? Math.round((blindSpotCount / total) * 100) : 0;
  return { total, blindSpotCount, partialCount, blindSpotPct };
}

export async function inspectBatchHosts(
  hosts: string[],
  options: BatchScanOptions = {}
): Promise<Map<string, DomainScanResult>> {
  const unique = Array.from(new Set(hosts.map(normalizeDomain).filter(Boolean)));
  const concurrency = Math.max(1, Math.min(options.concurrency ?? 3, 4));
  const staggerMs = options.staggerMs ?? 50;
  const batchStartMs = nowMs();
  const results = new Map<string, DomainScanResult>();
  let cursor = 0;
  let done = 0;

  async function worker(workerIndex: number) {
    if (workerIndex > 0 && staggerMs > 0) {
      try {
        await abortableDelay(workerIndex * staggerMs, options.signal);
      } catch {
        return;
      }
    }
    while (cursor < unique.length) {
      if (options.signal?.aborted) return;
      const idx = cursor++;
      const host = unique[idx];
      const result = await scanDomain(host, {
        signal: options.signal,
        forceRefresh: options.forceRefresh,
        deepSubdomainScan: options.deepSubdomainScan,
        deepSubdomains: options.deepSubdomains,
        batchStartMs,
        hedgeDelayMs: options.hedgeDelayMs,
        attemptTimeoutMs: options.attemptTimeoutMs,
        onRecordUpdate: options.onRecordUpdate,
        onHostPartial: options.onHostPartial,
        onUpdate: options.onUpdate,
      });
      if (options.signal?.aborted) return;
      results.set(host, result);
      done += 1;
      const progress: BatchProgress = { done, total: unique.length, host, result };
      options.onProgress?.(progress);
      options.onHostComplete?.(progress);
    }
  }

  const workerCount = Math.min(concurrency, unique.length);
  const pool = Array.from({ length: workerCount }, (_, idx) => worker(idx));
  await Promise.all(pool);
  return results;
}
