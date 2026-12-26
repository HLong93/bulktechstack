import type {
  BatchProgress,
  DmarcPolicy,
  DnsRecordType,
  DomainScanResult,
  GroupedSignal,
  RawSignal,
  ResolverEndpoint,
  SignalConfidence,
} from './types';
import { CATEGORY_META, VENDOR_CATALOG, isSelfVerificationSignal } from './vendorCatalog';

interface CompiledRule {
  name: string;
  category: (typeof VENDOR_CATALOG)[number]['category'];
  marker: RegExp;
  roots: string[];
  isSelfVerification: boolean;
}

const COMPILED_RULES: readonly CompiledRule[] = VENDOR_CATALOG.map((vendor) => {
  const keys = vendor.aliases.split('|');
  const escaped = keys.join('|').replaceAll('.', '\\.');
  const marker = new RegExp(`(?:^|[^a-z0-9])(?:${escaped})(?=$|[^a-z0-9])`, 'i');
  const roots = keys.map((key) => key.split('.')[0].toLowerCase());
  if (vendor.name.startsWith('Google')) roots.push('google');
  if (vendor.name.startsWith('AWS') || vendor.name === 'Amazon SES') {
    roots.push('amazon', 'amazonaws', 'aws');
  }
  if (vendor.name === 'Microsoft 365') roots.push('microsoft', 'outlook');
  return {
    name: vendor.name,
    category: vendor.category,
    marker,
    roots,
    isSelfVerification: Boolean(vendor.isSelfVerification),
  };
});

const DNS_TYPE_CODES: Record<'MX' | 'CNAME' | 'TXT' | 'NS', number> = {
  MX: 15,
  CNAME: 5,
  TXT: 16,
  NS: 2,
};

const CONFIDENCE_RANK: Record<SignalConfidence, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const DOH_ENDPOINTS: ReadonlyArray<{ label: 'dns.google' | 'cloudflare-dns.com'; url: string }> = [
  { label: 'dns.google', url: 'https://dns.google/resolve' },
  { label: 'cloudflare-dns.com', url: 'https://cloudflare-dns.com/dns-query' },
];

const SOURCES: readonly DnsRecordType[] = ['MX', 'CNAME', 'TXT', 'NS', '_dmarc TXT'] as const;

export function normalizeDomain(input: string): string {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return '';
  let candidate = trimmed;
  // Strip protocol if user pasted a full URL
  candidate = candidate.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  // Strip path, query, hash, and port
  candidate = candidate.split(/[/?#]/)[0] ?? '';
  // Strip userinfo if present (user@domain)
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

interface DohQueryResult {
  missing: boolean;
  records: string[];
  resolver: 'dns.google' | 'cloudflare-dns.com';
}

interface DohJsonResponse {
  Status?: number;
  TC?: boolean;
  Question?: Array<{ name: string; type: number }>;
  Answer?: Array<{ name: string; type: number; data: unknown }>;
}

const stripTrailingDot = (name: string): string => name.toLowerCase().replace(/\.$/, '');

async function queryDoh(
  name: string,
  type: 'MX' | 'CNAME' | 'TXT' | 'NS'
): Promise<DohQueryResult | null> {
  const params = new URLSearchParams({ name, type });
  for (const endpoint of DOH_ENDPOINTS) {
    try {
      const response = await fetch(`${endpoint.url}?${params.toString()}`, {
        headers: { Accept: 'application/dns-json' },
        redirect: 'error',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(4500),
      });
      if (!response.ok) continue;
      const dns = (await response.json()) as DohJsonResponse;
      if (dns.TC || (dns.Status !== 0 && dns.Status !== 3)) continue;
      if (
        dns.Question &&
        (dns.Question.length !== 1 ||
          stripTrailingDot(dns.Question[0].name) !== name ||
          dns.Question[0].type !== DNS_TYPE_CODES[type])
      ) {
        continue;
      }
      if (dns.Status === 3) {
        return { missing: true, records: [], resolver: endpoint.label };
      }
      const records = (dns.Answer ?? [])
        .filter(
          (answer) =>
            answer.type === DNS_TYPE_CODES[type] &&
            stripTrailingDot(answer.name) === name &&
            typeof answer.data === 'string'
        )
        .map((answer) => answer.data as string);
      return { missing: false, records, resolver: endpoint.label };
    } catch {
      // Automatic single fallback to the secondary fixed DoH resolver.
    }
  }
  return null;
}

export function identifySignalsInRecord(
  host: string,
  type: 'MX' | 'CNAME' | 'TXT' | 'NS',
  data: string
): RawSignal[] {
  const text = data.replace(/"\s*"/g, '').replace(/^"|"$/g, '');
  const isSpf = type === 'TXT' && /^v=spf1(?:\s|$)/i.test(text);
  const hostLabels = host.split('.').slice(0, -1).map((part) => part.toLowerCase());
  const hits: RawSignal[] = [];

  if (isSpf) {
    hits.push({
      name: 'SPF',
      category: 'auth',
      type,
      confidence: 'medium',
      excerpt: data.slice(0, 180),
      isSelfVerification: false,
    });
  }

  for (const rule of COMPILED_RULES) {
    const match = rule.marker.exec(text);
    if (!match) continue;
    const index = match.index;
    const token = text.slice(index).trimStart().split(/\s/)[0] ?? '';
    const explicit =
      type === 'TXT' &&
      !isSpf &&
      index === 0 &&
      /(?:verification|verify|^docusign|^ms)[:=_-].+/i.test(token);

    if (!explicit && rule.roots.some((root) => hostLabels.includes(root))) {
      continue;
    }

    const confidence: SignalConfidence =
      explicit || type === 'MX'
        ? 'high'
        : isSpf || type !== 'TXT'
          ? 'medium'
          : 'low';

    const start = Math.max(0, index - 32);
    hits.push({
      name: rule.name,
      category: rule.category,
      type,
      confidence,
      excerpt: data.slice(start, start + 180),
      isSelfVerification: rule.isSelfVerification,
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
      });
    } else {
      existing.matchCount += 1;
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

  // Rank strictly: third-party vendors by category (ai -> crm -> security -> cloud -> workspace),
  // then self-verification tokens, then auth policies (DMARC/SPF).
  // Within each bucket: highest confidence -> match count -> alphabetical name.
  grouped.sort((a, b) => {
    const tier = (sig: GroupedSignal): number => {
      if (sig.isPolicy) return 2;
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
      // DMARC before SPF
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

function summarizeResolvers(used: Set<'dns.google' | 'cloudflare-dns.com'>): ResolverEndpoint {
  if (used.size === 0) return 'none';
  if (used.size === 1) return Array.from(used)[0];
  return 'mixed';
}

export async function scanDomain(inputHost: string): Promise<DomainScanResult> {
  const normalizedHost = normalizeDomain(inputHost);
  const checkedUtc = new Date().toISOString();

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
      note: 'Expected a valid domain name such as stripe.com.',
    };
  }

  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const answers = await Promise.all(
    SOURCES.map((source) =>
      source === '_dmarc TXT'
        ? queryDoh(`_dmarc.${normalizedHost}`, 'TXT')
        : queryDoh(normalizedHost, source)
    )
  );
  const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const latencyMs = Math.max(1, Math.round(endedAt - startedAt));

  const rawSignals: RawSignal[] = [];
  const failedSources: DnsRecordType[] = [];
  const usedResolvers = new Set<'dns.google' | 'cloudflare-dns.com'>();
  let dmarcPolicy: DmarcPolicy = null;
  let hasSpf = false;

  answers.forEach((answer, index) => {
    const source = SOURCES[index];
    if (!answer) {
      failedSources.push(source);
      return;
    }
    usedResolvers.add(answer.resolver);
    if (answer.missing && index < 4) {
      failedSources.push(source);
      return;
    }
    if (index === 4) {
      const parsed = extractDmarcPolicy(answer.records);
      if (parsed.policy && parsed.rawExcerpt) {
        dmarcPolicy = parsed.policy;
        rawSignals.push({
          name: `DMARC ${parsed.policy}`,
          category: 'auth',
          type: '_dmarc TXT',
          confidence: 'high',
          excerpt: parsed.rawExcerpt.slice(0, 180),
          isSelfVerification: false,
        });
      }
      return;
    }
    for (const data of answer.records) {
      const hits = identifySignalsInRecord(
        normalizedHost,
        source as 'MX' | 'CNAME' | 'TXT' | 'NS',
        data
      );
      for (const hit of hits) {
        if (hit.name === 'SPF') hasSpf = true;
        rawSignals.push(hit);
      }
    }
  });

  const allPrimaryMissing = answers.slice(0, 4).every((a) => a?.missing === true);
  const status = allPrimaryMissing
    ? 'Domain not found'
    : failedSources.length > 0
      ? rawSignals.length > 0
        ? 'Partial match'
        : 'Inconclusive'
      : rawSignals.length > 0
        ? 'Match'
        : 'No signal';

  const groupedSignals = groupAndRankSignals(rawSignals);

  return {
    host: inputHost.trim(),
    normalizedHost,
    status,
    latencyMs,
    resolverUsed: summarizeResolvers(usedResolvers),
    dmarcPolicy,
    hasSpf,
    groupedSignals,
    rawSignals,
    failedSources,
    checkedUtc,
  };
}

export const getDetectedVendors = (result: DomainScanResult): GroupedSignal[] =>
  result.groupedSignals.filter((signal) => !signal.isPolicy);

export async function inspectBatchHosts(
  hosts: string[],
  options: {
    concurrency?: number;
    onProgress?: (progress: BatchProgress) => void;
    signal?: AbortSignal;
  } = {}
): Promise<Map<string, DomainScanResult>> {
  const unique = Array.from(new Set(hosts.map(normalizeDomain).filter(Boolean)));
  const concurrency = Math.max(1, Math.min(options.concurrency ?? 4, 8));
  const results = new Map<string, DomainScanResult>();
  let cursor = 0;
  let done = 0;

  async function worker() {
    while (cursor < unique.length) {
      if (options.signal?.aborted) return;
      const idx = cursor++;
      const host = unique[idx];
      const result = await scanDomain(host);
      results.set(host, result);
      done += 1;
      options.onProgress?.({ done, total: unique.length, host, result });
    }
  }

  const pool = Array.from({ length: Math.min(concurrency, unique.length) }, () => worker());
  await Promise.all(pool);
  return results;
}
