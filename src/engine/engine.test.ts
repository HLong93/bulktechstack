import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  CATEGORY_META,
  EMAIL_AUTH_POLICIES,
  TOTAL_CHECK_COUNT,
  TOTAL_VENDOR_COUNT,
  VENDOR_CATALOG,
  VENDOR_COUNTS_BY_CATEGORY,
  classifyVendor,
} from './vendorCatalog';
import {
  clearDohCache,
  combineAbortSignals,
  extractDmarcPolicy,
  getDetectedVendors,
  getDohCacheSize,
  getOwnBrandSignals,
  getResolverHealthSnapshot,
  groupAndRankSignals,
  identifySignalsInRecord,
  inspectBatchHosts,
  isApexDomain,
  isValidDomain,
  normalizeDomain,
  resetDohEngineState,
  scanDomain,
} from './domainSignals';
import {
  FILE_TOO_LARGE_ERROR,
  MAX_CSV_FILE_BYTES,
  UNSUPPORTED_FILE_ERROR,
  buildExportCsv,
  detectDomainColumn,
  hasBinaryOrPdfSignature,
  parseCsvFile,
  parseCsvText,
  parseDomainListText,
  parseUploadedFile,
  sampleAccountsCsv,
} from './csvParser';
import { PRESET_BATCHES, getPresetById } from './presets';
import {
  formatHumanUtcDate,
  formatHumanUtcDateTime,
  generateOutreachDossier,
} from './outreachTemplates';
import {
  playLockTick,
  playScanPing,
  resetAudioTelemetryState,
  setAudioTelemetryEnabled,
} from './audioTelemetry';
import {
  canvasToBlob,
  renderAccountBriefCanvas,
  renderComparisonBriefCanvas,
  wrapTextLines,
} from './briefRenderer';
import {
  VERIFIED_SNAPSHOT_CAPTURED_UTC,
  VERIFIED_SNAPSHOT_HOSTS,
  VERIFIED_SNAPSHOT_RESULTS,
  VERIFIED_SNAPSHOT_ROWS,
  VERIFIED_SNAPSHOT_SHEET,
} from './verifiedSnapshot';
import {
  computeBatchMaturityRollup,
  computeMaturityScorecard,
} from './maturityScoring';
import { compareAccounts, pickDefaultComparePair } from './stackCompare';
import {
  MAX_SAVED_SNAPSHOTS,
  SNAPSHOT_STORAGE_KEY,
  clearAllSnapshots,
  deleteSavedSnapshot,
  diffScanResults,
  exportSnapshotsJson,
  importSnapshotsJson,
  listSavedSnapshots,
  renameSnapshot,
  saveSnapshot,
  togglePinSnapshot,
} from './snapshotStore';
import {
  buildTopologyGraph,
  settleTopologyGraph,
  stepTopologyPhysics,
} from './topologyGraph';
import type { DohPacketTrace, DomainScanResult, RawSignal } from './types';

function makeMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function makeDohResponse(
  qname: string,
  qtype: string,
  answers: Array<{ data: string; TTL?: number }> = [],
  status = 0
): Response {
  const codeMap: Record<string, number> = { MX: 15, CNAME: 5, TXT: 16, NS: 2 };
  const code = codeMap[qtype] ?? 16;
  return new Response(
    JSON.stringify({
      Status: status,
      TC: false,
      Question: [{ name: qname, type: code }],
      Answer: answers.map((a) => ({
        name: qname,
        type: code,
        TTL: a.TTL ?? 300,
        data: a.data,
      })),
    }),
    { status: 200, headers: { 'Content-Type': 'application/dns-json' } }
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  resetDohEngineState();
  resetAudioTelemetryState();
  setAudioTelemetryEnabled(false);
});

describe('vendorCatalog', () => {
  it('contains exact 68 vendors partitioned 4+9+10+21+24 plus 2 auth policies (70 total)', () => {
    expect(TOTAL_VENDOR_COUNT).toBe(68);
    expect(VENDOR_CATALOG).toHaveLength(68);
    expect(VENDOR_COUNTS_BY_CATEGORY.ai).toBe(4);
    expect(VENDOR_COUNTS_BY_CATEGORY.crm).toBe(9);
    expect(VENDOR_COUNTS_BY_CATEGORY.security).toBe(10);
    expect(VENDOR_COUNTS_BY_CATEGORY.cloud).toBe(21);
    expect(VENDOR_COUNTS_BY_CATEGORY.workspace).toBe(24);
    expect(EMAIL_AUTH_POLICIES.map((p) => p.id)).toEqual(['SPF', 'DMARC']);
    expect(TOTAL_CHECK_COUNT).toBe(70);
  });

  it('uses exact v2 spectral category colors', () => {
    expect(CATEGORY_META.ai.colorObsidian).toBe('#B095FF');
    expect(CATEGORY_META.crm.colorObsidian).toBe('#E5A93C');
    expect(CATEGORY_META.security.colorObsidian).toBe('#2EC4D6');
    expect(CATEGORY_META.cloud.colorObsidian).toBe('#5AA9FF');
    expect(CATEGORY_META.workspace.colorObsidian).toBe('#A8A7A0');
  });

  it('has unique vendor names and complete metadata on every entry', () => {
    const names = new Set<string>();
    for (const vendor of VENDOR_CATALOG) {
      expect(names.has(vendor.name)).toBe(false);
      names.add(vendor.name);
      expect(vendor.aliases.length).toBeGreaterThan(0);
      expect(vendor.recordTypes.length).toBeGreaterThan(0);
      expect(vendor.signatureExample.length).toBeGreaterThan(0);
      expect(vendor.buyerPersona.length).toBeGreaterThan(0);
      expect(vendor.outreachAngle.length).toBeGreaterThan(0);
      expect(vendor.whyHiddenFromExtensions.length).toBeGreaterThan(0);
      expect(CATEGORY_META[vendor.category]).toBeDefined();
    }
  });

  it('classifies vendors and email auth policies accurately', () => {
    expect(classifyVendor('Anthropic')).toBe('ai');
    expect(classifyVendor('OpenAI')).toBe('ai');
    expect(classifyVendor('HubSpot')).toBe('crm');
    expect(classifyVendor('Stripe')).toBe('crm');
    expect(classifyVendor('Okta')).toBe('security');
    expect(classifyVendor('Proofpoint')).toBe('security');
    expect(classifyVendor('Cloudflare')).toBe('cloud');
    expect(classifyVendor('Snowflake')).toBe('cloud');
    expect(classifyVendor('Google Workspace')).toBe('workspace');
    expect(classifyVendor('Notion')).toBe('workspace');
    expect(classifyVendor('SPF')).toBe('auth');
    expect(classifyVendor('DMARC')).toBe('auth');
    expect(classifyVendor('DMARC p=reject')).toBe('auth');
  });
});

describe('domainSignals (Resilient Hedged Streaming DoH Engine)', () => {
  it('normalizes and validates domains properly and identifies apex domains', () => {
    expect(normalizeDomain('https://www.Stripe.com/pricing?x=1')).toBe('stripe.com');
    expect(normalizeDomain('user@Linear.app.')).toBe('linear.app');
    expect(isValidDomain('stripe.com')).toBe(true);
    expect(isValidDomain('not a domain')).toBe(false);
    expect(isValidDomain('127.0.0.1')).toBe(false);
    expect(isValidDomain('localhost')).toBe(false);
    expect(isApexDomain('stripe.com')).toBe(true);
    expect(isApexDomain('acme.co.uk')).toBe(true);
    expect(isApexDomain('shop.acme.io')).toBe(false);
  });

  it('extracts DMARC policy accurately', () => {
    expect(extractDmarcPolicy(['"v=DMARC1; p=reject; rua=mailto:d@e.com"']).policy).toBe('p=reject');
    expect(extractDmarcPolicy(['v=DMARC1; p=quarantine; pct=100']).policy).toBe('p=quarantine');
    expect(extractDmarcPolicy(['v=DMARC1; p=none']).policy).toBe('p=none');
    expect(extractDmarcPolicy(['not-a-dmarc-record']).policy).toBeNull();
  });

  it('marks explicit self-domain verification tokens as isOwnBrand and excludes them from getDetectedVendors', () => {
    const selfSpf = identifySignalsInRecord('stripe.com', 'TXT', 'v=spf1 include:stripe.com ~all');
    expect(selfSpf.some((h) => h.name === 'Stripe')).toBe(false);
    expect(selfSpf.some((h) => h.name === 'SPF')).toBe(true);

    const stripeOwn = identifySignalsInRecord('stripe.com', 'TXT', 'stripe-verification=abc123456');
    expect(stripeOwn.some((h) => h.name === 'Stripe' && h.confidence === 'high' && h.isOwnBrand === true)).toBe(true);

    const figmaOwn = identifySignalsInRecord('figma.com', 'TXT', 'figma-domain-verification=39be13b4');
    expect(figmaOwn.some((h) => h.name === 'Figma' && h.isOwnBrand === true)).toBe(true);

    const linearOwn = identifySignalsInRecord('linear.app', 'TXT', 'linear-domain-verification=391958');
    expect(linearOwn.some((h) => h.name === 'Linear' && h.isOwnBrand === true)).toBe(true);

    const thirdPartyStripe = identifySignalsInRecord('linear.app', 'TXT', 'stripe-verification=6EC2FC42');
    expect(thirdPartyStripe.some((h) => h.name === 'Stripe' && h.isOwnBrand === false)).toBe(true);

    const grouped = groupAndRankSignals([...stripeOwn, ...thirdPartyStripe.map((s) => ({ ...s, name: 'OpenAI', category: 'ai' as const }))]);
    const mockRes: DomainScanResult = {
      host: 'stripe.com',
      normalizedHost: 'stripe.com',
      status: 'Match',
      latencyMs: 50,
      resolverUsed: 'dns.google',
      dmarcPolicy: 'p=reject',
      hasSpf: true,
      groupedSignals: grouped,
      rawSignals: [],
      failedSources: [],
      checkedUtc: '2026-12-26T08:00:00.000Z',
    };
    expect(getDetectedVendors(mockRes).map((v) => v.name)).toEqual(['OpenAI']);
    expect(getOwnBrandSignals(mockRes).map((v) => v.name)).toEqual(['Stripe']);
  });

  it('matches expanded explicit high-confidence TXT prefixes (_github-challenge, pardot, vc-domain-verify, docusign, ms=)', () => {
    const gh = identifySignalsInRecord('acme.io', 'TXT', '_github-challenge-acme=9f8e7d6c');
    expect(gh.some((h) => h.name === 'GitHub' && h.confidence === 'high')).toBe(true);

    const pardot = identifySignalsInRecord('acme.io', 'TXT', 'pardot123456=abcdef123');
    expect(pardot.some((h) => h.name === 'Pardot' && h.confidence === 'high')).toBe(true);

    const vc = identifySignalsInRecord('acme.io', 'TXT', 'vc-domain-verify=acme.io,abcdef12345');
    expect(vc.some((h) => h.name === 'Vercel' && h.confidence === 'high')).toBe(true);

    const ds = identifySignalsInRecord('acme.io', 'TXT', 'docusign=4a93db58-af07-4632-a881');
    expect(ds.some((h) => h.name === 'DocuSign' && h.confidence === 'high')).toBe(true);

    const ms = identifySignalsInRecord('acme.io', 'TXT', 'MS=ms80697640');
    expect(ms.some((h) => h.name === 'Microsoft 365' && h.confidence === 'high')).toBe(true);
  });

  it('groups deduplicated signals and ranks ai -> crm -> security -> cloud -> workspace -> self-verify -> own-brand -> auth', () => {
    const raw: RawSignal[] = [
      { name: 'SPF', category: 'auth', type: 'TXT', confidence: 'medium', excerpt: 'v=spf1 ...' },
      { name: 'DMARC p=reject', category: 'auth', type: '_dmarc TXT', confidence: 'high', excerpt: 'v=DMARC1; p=reject' },
      { name: 'Stripe', category: 'crm', type: 'TXT', confidence: 'high', excerpt: 'stripe-verification=self', isOwnBrand: true },
      { name: 'Google site verification', category: 'workspace', type: 'TXT', confidence: 'high', excerpt: 'google-site-verification=1', isSelfVerification: true },
      { name: 'Notion', category: 'workspace', type: 'TXT', confidence: 'high', excerpt: 'notion-domain-verification=1' },
      { name: 'Cloudflare', category: 'cloud', type: 'NS', confidence: 'medium', excerpt: 'ns.cloudflare.com' },
      { name: 'Okta', category: 'security', type: 'TXT', confidence: 'high', excerpt: 'okta-verification=1' },
      { name: 'HubSpot', category: 'crm', type: 'TXT', confidence: 'high', excerpt: 'hs-domain-verification=1' },
      { name: 'HubSpot', category: 'crm', type: 'CNAME', confidence: 'medium', excerpt: 'hubspotemail.net' },
      { name: 'Anthropic', category: 'ai', type: 'TXT', confidence: 'high', excerpt: 'anthropic-domain-verification=1' },
    ];

    const grouped = groupAndRankSignals(raw);
    expect(grouped.map((g) => g.name)).toEqual([
      'Anthropic',
      'HubSpot',
      'Okta',
      'Cloudflare',
      'Notion',
      'Google site verification',
      'Stripe',
      'DMARC p=reject',
      'SPF',
    ]);
    const hubspot = grouped.find((g) => g.name === 'HubSpot');
    expect(hubspot?.matchCount).toBe(2);
    expect(hubspot?.recordTypes).toEqual(['TXT', 'CNAME']);
  });

  it('returns Invalid status without network calls for malformed domains', async () => {
    const result = await scanDomain('invalid host');
    expect(result.status).toBe('Invalid');
    expect(result.resolverUsed).toBe('none');
    expect(result.groupedSignals).toHaveLength(0);
  });

  it('falls back to cloudflare-dns.com when dns.google rejects and skips apex CNAME', async () => {
    const seenTypes = new Set<string>();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      const parsed = new URL(url);
      const qname = parsed.searchParams.get('name') ?? '';
      const qtype = parsed.searchParams.get('type') ?? 'TXT';
      seenTypes.add(qtype);
      if (url.includes('dns.google')) {
        throw new Error('primary timeout');
      }
      if (qname.startsWith('_dmarc.') && qtype === 'TXT') {
        return makeDohResponse(qname, qtype, [{ data: '"v=DMARC1; p=reject"' }]);
      }
      if (qtype === 'TXT') {
        return makeDohResponse(qname, qtype, [{ data: '"openai-domain-verification=dv-test"' }]);
      }
      return makeDohResponse(qname, qtype, []);
    });

    const result = await scanDomain('acme.io');
    expect(fetchMock).toHaveBeenCalled();
    expect(seenTypes.has('CNAME')).toBe(false);
    expect(result.status).toBe('Match');
    expect(result.resolverUsed).toBe('cloudflare-dns.com');
    expect(result.dmarcPolicy).toBe('p=reject');
    expect(result.groupedSignals.some((s) => s.name === 'OpenAI')).toBe(true);
    expect(result.traces?.find((t) => t.source === 'CNAME')?.status).toBe('skipped');
  });

  it('performs staggered hedged failover and aborts the losing primary request', async () => {
    let primarySignalAborted = false;
    let secondaryCalled = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const parsed = new URL(url);
      const qname = parsed.searchParams.get('name') ?? '';
      const qtype = parsed.searchParams.get('type') ?? 'TXT';

      if (url.includes('dns.google')) {
        // Stall primary until aborted by hedged winner
        return await new Promise<Response>((_, reject) => {
          const onAbort = () => {
            primarySignalAborted = true;
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          };
          if (init?.signal?.aborted) {
            onAbort();
          } else {
            init?.signal?.addEventListener('abort', onAbort, { once: true });
          }
        });
      }

      secondaryCalled = true;
      if (qtype === 'TXT' && !qname.startsWith('_dmarc.')) {
        return makeDohResponse(qname, qtype, [{ data: '"anthropic-domain-verification=hedge-ok"' }]);
      }
      return makeDohResponse(qname, qtype, []);
    });

    const traces: DohPacketTrace[] = [];
    const result = await scanDomain('hedged-demo.io', {
      hedgeDelayMs: 30,
      attemptTimeoutMs: 1200,
      onRecordUpdate: (t) => traces.push(t),
    });

    expect(secondaryCalled).toBe(true);
    expect(primarySignalAborted).toBe(true);
    expect(result.status).toBe('Match');
    expect(result.resolverUsed).toBe('cloudflare-dns.com');
    expect(result.groupedSignals.some((s) => s.name === 'Anthropic')).toBe(true);
    expect(traces.some((t) => t.hedged === true)).toBe(true);
  });

  it('opens adaptive circuit-breaker on HTTP 429 and routes subsequent queries directly to healthy resolver', async () => {
    let googleHits = 0;
    let cfHits = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      const parsed = new URL(url);
      const qname = parsed.searchParams.get('name') ?? '';
      const qtype = parsed.searchParams.get('type') ?? 'TXT';

      if (url.includes('dns.google')) {
        googleHits += 1;
        return new Response('rate limited', { status: 429, headers: { 'Retry-After': '30' } });
      }
      cfHits += 1;
      return makeDohResponse(qname, qtype, qtype === 'TXT' && !qname.startsWith('_dmarc.') ? [{ data: '"okta-verification=cb123"' }] : []);
    });

    const first = await scanDomain('cb-one.io');
    expect(first.resolverUsed).toBe('cloudflare-dns.com');
    expect(getResolverHealthSnapshot()['dns.google'].openUntilMs).toBeGreaterThan(Date.now());

    const googleHitsAfterFirst = googleHits;
    const second = await scanDomain('cb-two.io');
    expect(second.resolverUsed).toBe('cloudflare-dns.com');
    // Circuit breaker bypassed dns.google completely on the second scan!
    expect(googleHits).toBe(googleHitsAfterFirst);
    expect(cfHits).toBeGreaterThan(4);
  });

  it('propagates AbortController.abort() immediately into all in-flight fetch calls', async () => {
    let abortedFetches = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
      return new Promise<Response>((_, reject) => {
        const onAbort = () => {
          abortedFetches += 1;
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        };
        if (init?.signal?.aborted) {
          onAbort();
        } else {
          init?.signal?.addEventListener('abort', onAbort, { once: true });
        }
      });
    });

    const controller = new AbortController();
    const scanPromise = inspectBatchHosts(['slow-a.io', 'slow-b.io'], {
      signal: controller.signal,
      staggerMs: 0,
      hedgeDelayMs: 500,
      attemptTimeoutMs: 5000,
    });

    await new Promise((r) => setTimeout(r, 25));
    const tAbort = Date.now();
    controller.abort();
    await scanPromise;

    const abortElapsed = Date.now() - tAbort;
    expect(abortedFetches).toBeGreaterThan(0);
    expect(abortElapsed).toBeLessThan(150);

    // Also test combineAbortSignals helper directly
    const c1 = new AbortController();
    const c2 = new AbortController();
    const combined = combineAbortSignals([c1.signal, c2.signal]);
    expect(combined.signal.aborted).toBe(false);
    c2.abort();
    expect(combined.signal.aborted).toBe(true);
    combined.cleanup();
  });

  it('strictly separates NXDOMAIN from network failures and serves cached hits with forceRefresh opt-out', async () => {
    let networkCalls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      networkCalls += 1;
      const parsed = new URL(String(input));
      const qname = parsed.searchParams.get('name') ?? '';
      const qtype = parsed.searchParams.get('type') ?? 'TXT';
      if (qname.includes('missing-domain.invalid')) {
        return makeDohResponse(qname, qtype, [], 3); // NXDOMAIN
      }
      return makeDohResponse(qname, qtype, qtype === 'TXT' && !qname.startsWith('_dmarc.') ? [{ data: '"cursor-domain-verification=cache1"' }] : []);
    });

    const nx = await scanDomain('missing-domain.invalid');
    expect(nx.status).toBe('Domain not found');
    expect(nx.failedSources).toEqual([]);

    const callsBeforeCache = networkCalls;
    const hit1 = await scanDomain('cached-host.io');
    expect(hit1.status).toBe('Match');
    expect(hit1.fromCache).toBe(false);
    expect(getDohCacheSize()).toBeGreaterThan(0);

    const callsAfterFirst = networkCalls;
    expect(callsAfterFirst).toBeGreaterThan(callsBeforeCache);

    // Second scan serves straight from TTL cache (0 network calls!)
    const hit2 = await scanDomain('cached-host.io');
    expect(hit2.status).toBe('Match');
    expect(hit2.fromCache).toBe(true);
    expect(networkCalls).toBe(callsAfterFirst);
    expect(hit2.traces?.some((t) => t.resolver === 'cache')).toBe(true);

    // forceRefresh bypasses cache
    const hit3 = await scanDomain('cached-host.io', { forceRefresh: true });
    expect(hit3.fromCache).toBe(false);
    expect(networkCalls).toBeGreaterThan(callsAfterFirst);

    clearDohCache();
    expect(getDohCacheSize()).toBe(0);
  });

  it('enforces global in-flight HTTP cap <= 8 and streams progressive per-record callbacks', async () => {
    let activeNow = 0;
    let peakActive = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      activeNow += 1;
      if (activeNow > peakActive) peakActive = activeNow;
      await new Promise((r) => setTimeout(r, 15));
      activeNow -= 1;
      const parsed = new URL(String(input));
      const qname = parsed.searchParams.get('name') ?? '';
      const qtype = parsed.searchParams.get('type') ?? 'TXT';
      return makeDohResponse(qname, qtype, qtype === 'TXT' && !qname.startsWith('_dmarc.') ? [{ data: '"notion-domain-verification=stream1"' }] : []);
    });

    let recordUpdates = 0;
    let hostPartials = 0;
    let hostCompletes = 0;

    const map = await inspectBatchHosts(
      ['h1.io', 'h2.io', 'h3.io', 'h4.io'],
      {
        concurrency: 4,
        staggerMs: 5,
        onRecordUpdate: () => {
          recordUpdates += 1;
        },
        onHostPartial: () => {
          hostPartials += 1;
        },
        onHostComplete: () => {
          hostCompletes += 1;
        },
      }
    );

    expect(map.size).toBe(4);
    expect(peakActive).toBeLessThanOrEqual(8);
    expect(recordUpdates).toBeGreaterThanOrEqual(16);
    expect(hostPartials).toBeGreaterThanOrEqual(16);
    expect(hostCompletes).toBe(4);
  });
});

describe('csvParser', () => {
  it('auto-detects domain column, tracks duplicates/invalid rows, and tolerates trailing empty cells', () => {
    const csv = [
      'Account ID,Company,Website,Owner,',
      'A21,Stripe Core,stripe.com,Maya,',
      'B09,Bad Co,not-a-domain,Sam,',
      'C14,Stripe Dup,https://www.stripe.com/home,Jordan,',
    ].join('\n');

    const sheet = parseCsvText(csv, 'accounts.csv');
    expect(sheet.error).toBeNull();
    expect(sheet.headers).toEqual(['Account ID', 'Company', 'Website', 'Owner']);
    expect(sheet.domainColumn).toBe('Website');
    expect(sheet.totalRows).toBe(3);
    expect(sheet.uniqueHosts).toEqual(['stripe.com']);
    expect(sheet.duplicateRows).toBe(1);
    expect(sheet.invalidRows).toBe(1);
    expect(sheet.rows[2].isDuplicate).toBe(true);
    expect(sheet.rows[0].extraColumns['Account ID']).toBe('A21');
  });

  it('rejects files exceeding 10 MB cap cleanly before reading buffer', async () => {
    const arrayBufferSpy = vi.fn(async () => new ArrayBuffer(0));
    const hugeFile = {
      name: 'enterprise-100k.csv',
      size: MAX_CSV_FILE_BYTES + 1,
      arrayBuffer: arrayBufferSpy,
    } as unknown as File;

    const result = await parseCsvFile(hugeFile);
    expect(result.error).toBe(FILE_TOO_LARGE_ERROR);
    expect(arrayBufferSpy).not.toHaveBeenCalled();
  });

  it('rejects PDF magic bytes and binary files with exact required message', async () => {
    const pdfBytes = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj');
    expect(hasBinaryOrPdfSignature(pdfBytes)).toBe(true);

    const pdfSheet = parseCsvText('%PDF-1.4 fake content', 'report.pdf');
    expect(pdfSheet.error).toBe(UNSUPPORTED_FILE_ERROR);
    expect(pdfSheet.error).toBe(
      'Unsupported file. Use a CSV with headers and consistent columns.'
    );

    const fakeFile = {
      name: 'nist-csf-2.pdf',
      size: pdfBytes.byteLength,
      arrayBuffer: async () => pdfBytes.buffer,
    } as unknown as File;
    const uploaded = await parseUploadedFile(fakeFile);
    expect(uploaded.error).toBe(UNSUPPORTED_FILE_ERROR);
  });

  it('parses valid CSV File via dynamic papaparse import in parseCsvFile', async () => {
    const bytes = new TextEncoder().encode(sampleAccountsCsv());
    const validFile = {
      name: 'crm-accounts.csv',
      size: bytes.byteLength,
      arrayBuffer: async () => bytes.buffer,
    } as unknown as File;

    const sheet = await parseCsvFile(validFile);
    expect(sheet.error).toBeNull();
    expect(sheet.totalRows).toBe(4);
    expect(sheet.duplicateRows).toBe(1);
    expect(sheet.uniqueHosts).toEqual(['stripe.com', 'linear.app', 'figma.com']);
  });

  it('rejects inconsistent column counts with extra populated cells', () => {
    const bad = 'Domain,Company\nstripe.com,Stripe,ExtraColumn\n';
    expect(parseCsvText(bad).error).toBe(UNSUPPORTED_FILE_ERROR);
  });

  it('builds UTF-8 BOM-safe export CSV starting with Row, and human UTC Checked (UTC) without raw ISO', () => {
    const sheet = parseCsvText(sampleAccountsCsv(), 'sample.csv');
    const results = new Map<string, DomainScanResult>();
    results.set('stripe.com', {
      host: 'stripe.com',
      normalizedHost: 'stripe.com',
      status: 'Match',
      latencyMs: 84,
      resolverUsed: 'dns.google',
      dmarcPolicy: 'p=reject',
      hasSpf: true,
      groupedSignals: [
        {
          name: 'OpenAI',
          category: 'ai',
          highestConfidence: 'high',
          recordTypes: ['TXT'],
          bestExcerpt: 'openai-domain-verification=abc',
          matchCount: 1,
          excerpts: ['openai-domain-verification=abc'],
          isSelfVerification: false,
          isPolicy: false,
          isOwnBrand: false,
        },
        {
          name: 'Stripe',
          category: 'crm',
          highestConfidence: 'high',
          recordTypes: ['TXT'],
          bestExcerpt: 'stripe-verification=own',
          matchCount: 1,
          excerpts: ['stripe-verification=own'],
          isSelfVerification: false,
          isPolicy: false,
          isOwnBrand: true,
        },
      ],
      rawSignals: [],
      failedSources: [],
      checkedUtc: '2026-12-26T08:00:00.000Z',
    });

    const csv = buildExportCsv(sheet, results);
    expect(csv.startsWith('\uFEFFRow,')).toBe(true);
    expect(csv).toContain('A21');
    expect(csv).toContain('D48');
    expect(csv).toContain('OpenAI');
    expect(csv).toContain('p=reject');
    expect(csv).toContain('Dec 26, 2026 08:00 UTC');
    expect(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(csv)).toBe(false);
    // Own-brand Stripe token excluded from Detected Vendors column
    expect(csv).not.toContain('stripe-verification=own');
  });

  it('parses manual domain lists and detects columns', () => {
    const parsed = parseDomainListText('stripe.com\nlinear.app, stripe.com; figma.com');
    expect(parsed.uniqueHosts).toEqual(['stripe.com', 'linear.app', 'figma.com']);
    expect(parsed.duplicateRows).toBe(1);
    expect(detectDomainColumn(['ID', 'Company URL', 'ARR'], [])).toBe('Company URL');
  });
});

describe('presets', () => {
  it('defines 4 curated presets including CRM duplicate test with A21 and D48', () => {
    expect(PRESET_BATCHES).toHaveLength(4);
    const crmDup = getPresetById('crm-dup-test');
    expect(crmDup.kind).toBe('csv');
    expect(crmDup.csvContent).toContain('A21');
    expect(crmDup.csvContent).toContain('D48');
    const parsed = parseCsvText(crmDup.csvContent ?? '', 'crm-dup-test.csv');
    expect(parsed.totalRows).toBe(4);
    expect(parsed.duplicateRows).toBe(1);
  });
});

describe('verifiedSnapshot', () => {
  it('hydrates all 5 flagship accounts from real public DNS with zero fake 9x2k84f1 tokens and clean own-brand separation', () => {
    expect(VERIFIED_SNAPSHOT_CAPTURED_UTC).toBe('Dec 26, 2026 UTC');
    expect(VERIFIED_SNAPSHOT_ROWS).toHaveLength(5);
    expect(VERIFIED_SNAPSHOT_SHEET.uniqueHosts).toEqual([...VERIFIED_SNAPSHOT_HOSTS]);

    const serialized = JSON.stringify(VERIFIED_SNAPSHOT_RESULTS);
    expect(serialized).not.toContain('9x2k84f1');

    for (const host of VERIFIED_SNAPSHOT_HOSTS) {
      const res = VERIFIED_SNAPSHOT_RESULTS[host];
      expect(res).toBeDefined();
      expect(res.status).toBe('Match');
      expect(res.isSnapshot).toBe(true);
      expect(res.snapshotCapturedUtc).toBe('Dec 26, 2026 UTC');
      expect(getDetectedVendors(res).length).toBeGreaterThan(8);
    }

    // Own-brand tokens cleanly separated out of third-party vendors!
    expect(getDetectedVendors(VERIFIED_SNAPSHOT_RESULTS['stripe.com']).some((v) => v.name === 'Stripe')).toBe(false);
    expect(getOwnBrandSignals(VERIFIED_SNAPSHOT_RESULTS['stripe.com']).some((v) => v.name === 'Stripe')).toBe(true);

    expect(getDetectedVendors(VERIFIED_SNAPSHOT_RESULTS['linear.app']).some((v) => v.name === 'Linear')).toBe(false);
    expect(getOwnBrandSignals(VERIFIED_SNAPSHOT_RESULTS['linear.app']).some((v) => v.name === 'Linear')).toBe(true);

    expect(getDetectedVendors(VERIFIED_SNAPSHOT_RESULTS['figma.com']).some((v) => v.name === 'Figma')).toBe(false);
    expect(getOwnBrandSignals(VERIFIED_SNAPSHOT_RESULTS['figma.com']).some((v) => v.name === 'Figma')).toBe(true);

    expect(getDetectedVendors(VERIFIED_SNAPSHOT_RESULTS['hubspot.com']).some((v) => v.name === 'HubSpot')).toBe(false);
    expect(getOwnBrandSignals(VERIFIED_SNAPSHOT_RESULTS['hubspot.com']).some((v) => v.name === 'HubSpot')).toBe(true);
  });
});

describe('maturityScoring', () => {
  it('computes deterministic, auditable maturity scorecards with clickable proofItems', () => {
    const hubspotScore = computeMaturityScorecard(VERIFIED_SNAPSHOT_RESULTS['hubspot.com']);
    const figmaScore = computeMaturityScorecard(VERIFIED_SNAPSHOT_RESULTS['figma.com']);
    const stripeScore = computeMaturityScorecard(VERIFIED_SNAPSHOT_RESULTS['stripe.com']);

    expect(hubspotScore.emailAuthGrade).toBe('A');
    expect(hubspotScore.securityDepth).toBeGreaterThanOrEqual(75);
    expect(figmaScore.emailAuthGrade).toBe('C');
    expect(stripeScore.aiReadiness).toBeGreaterThanOrEqual(75);
    expect(stripeScore.proofItems.length).toBeGreaterThan(5);
    expect(stripeScore.proofItems.some((p) => p.matched && Boolean(p.excerpt))).toBe(true);

    // Proofpoint + DMARC p=reject + rua + SPF -all => A+ (100)
    const hardened: DomainScanResult = {
      host: 'bank.example',
      normalizedHost: 'bank.example',
      status: 'Match',
      latencyMs: 42,
      resolverUsed: 'dns.google',
      dmarcPolicy: 'p=reject',
      hasSpf: true,
      groupedSignals: [
        {
          name: 'Proofpoint',
          category: 'security',
          highestConfidence: 'high',
          recordTypes: ['MX'],
          bestExcerpt: 'mxa-001.pphosted.com',
          matchCount: 1,
          excerpts: ['mxa-001.pphosted.com'],
          isSelfVerification: false,
          isPolicy: false,
        },
        {
          name: 'DMARC p=reject',
          category: 'auth',
          highestConfidence: 'high',
          recordTypes: ['_dmarc TXT'],
          bestExcerpt: 'v=DMARC1; p=reject; pct=100; rua=mailto:sec@bank.example',
          matchCount: 1,
          excerpts: ['v=DMARC1; p=reject; pct=100; rua=mailto:sec@bank.example'],
          isSelfVerification: false,
          isPolicy: true,
        },
        {
          name: 'SPF',
          category: 'auth',
          highestConfidence: 'medium',
          recordTypes: ['TXT'],
          bestExcerpt: 'v=spf1 include:_spf.google.com -all',
          matchCount: 1,
          excerpts: ['v=spf1 include:_spf.google.com -all'],
          isSelfVerification: false,
          isPolicy: true,
        },
      ],
      rawSignals: [],
      failedSources: [],
      checkedUtc: '2026-12-26T08:00:00.000Z',
    };
    const hardenedCard = computeMaturityScorecard(hardened);
    expect(hardenedCard.emailAuthScore).toBe(100);
    expect(hardenedCard.emailAuthGrade).toBe('A+');

    // Empty domain => F grade, 0 scores
    const emptyRes: DomainScanResult = {
      ...hardened,
      host: 'empty.example',
      normalizedHost: 'empty.example',
      status: 'No signal',
      dmarcPolicy: null,
      hasSpf: false,
      groupedSignals: [],
    };
    const emptyCard = computeMaturityScorecard(emptyRes);
    expect(emptyCard.emailAuthGrade).toBe('F');
    expect(emptyCard.composite).toBe(0);

    // Batch rollup ignores Invalid / Inconclusive / Deferred rows
    const rollup = computeBatchMaturityRollup([
      VERIFIED_SNAPSHOT_RESULTS['stripe.com'],
      VERIFIED_SNAPSHOT_RESULTS['hubspot.com'],
      { ...emptyRes, status: 'Deferred' },
      { ...emptyRes, status: 'Inconclusive' },
    ]);
    expect(rollup.scannedCount).toBe(2);
    expect(rollup.dmarcStrictCount).toBe(2);
  });
});

describe('outreachTemplates (3-Persona Differentiated Dossier)', () => {
  it('formats human-readable UTC dates and produces 3 distinct persona variants with zero raw ISO or verification jargon', () => {
    const iso = '2026-12-26T08:34:35.123Z';
    expect(formatHumanUtcDate(iso)).toBe('Dec 26, 2026 UTC');
    expect(formatHumanUtcDateTime(iso)).toBe('Dec 26, 2026 08:34 UTC');

    const isoRegex = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/;
    const subjects = new Set<string>();
    const bodies = new Set<string>();

    for (const host of VERIFIED_SNAPSHOT_HOSTS) {
      const dossier = generateOutreachDossier(VERIFIED_SNAPSHOT_RESULTS[host]);
      expect(isoRegex.test(dossier.crmNote)).toBe(false);
      expect(isoRegex.test(dossier.markdown)).toBe(false);
      expect(dossier.variants.engineering).toBeDefined();
      expect(dossier.variants.revops).toBeDefined();
      expect(dossier.variants.security).toBeDefined();

      // Zero copy-pasted "Anthropic alongside Cursor" boilerplate
      expect(dossier.emailBody).not.toContain('Anthropic alongside Cursor');

      for (const persona of ['engineering', 'revops', 'security'] as const) {
        const v = dossier.variants[persona];
        expect(v.emailBody.split('\n')).toHaveLength(2);
        expect(/verification|txt record|dns/i.test(v.emailBody)).toBe(false);
        expect(isoRegex.test(v.emailBody)).toBe(false);
      }

      subjects.add(dossier.emailSubject);
      bodies.add(dossier.emailBody);
    }

    // All 5 flagship accounts must generate 5 distinct tailored outreach emails!
    expect(subjects.size).toBe(5);
    expect(bodies.size).toBe(5);
  });

  it('keeps vendor counts consistent via getDetectedVendors (includes self-verify, excludes SPF/DMARC & own-brand)', () => {
    const result: DomainScanResult = {
      host: 'stripe.com',
      normalizedHost: 'stripe.com',
      status: 'Match',
      latencyMs: 65,
      resolverUsed: 'dns.google',
      dmarcPolicy: 'p=reject',
      hasSpf: true,
      groupedSignals: [
        {
          name: 'OpenAI',
          category: 'ai',
          highestConfidence: 'high',
          recordTypes: ['TXT'],
          bestExcerpt: 'openai-domain-verification=abc',
          matchCount: 1,
          excerpts: ['openai-domain-verification=abc'],
          isSelfVerification: false,
          isPolicy: false,
          isOwnBrand: false,
        },
        {
          name: 'Google site verification',
          category: 'workspace',
          highestConfidence: 'high',
          recordTypes: ['TXT'],
          bestExcerpt: 'google-site-verification=xyz',
          matchCount: 1,
          excerpts: ['google-site-verification=xyz'],
          isSelfVerification: true,
          isPolicy: false,
          isOwnBrand: false,
        },
        {
          name: 'Stripe',
          category: 'crm',
          highestConfidence: 'high',
          recordTypes: ['TXT'],
          bestExcerpt: 'stripe-verification=own',
          matchCount: 1,
          excerpts: ['stripe-verification=own'],
          isSelfVerification: false,
          isPolicy: false,
          isOwnBrand: true,
        },
        {
          name: 'DMARC p=reject',
          category: 'auth',
          highestConfidence: 'high',
          recordTypes: ['_dmarc TXT'],
          bestExcerpt: 'v=DMARC1; p=reject',
          matchCount: 1,
          excerpts: ['v=DMARC1; p=reject'],
          isSelfVerification: false,
          isPolicy: true,
        },
        {
          name: 'SPF',
          category: 'auth',
          highestConfidence: 'medium',
          recordTypes: ['TXT'],
          bestExcerpt: 'v=spf1 ~all',
          matchCount: 1,
          excerpts: ['v=spf1 ~all'],
          isSelfVerification: false,
          isPolicy: true,
        },
      ],
      rawSignals: [],
      failedSources: [],
      checkedUtc: '2026-12-26T08:00:00.000Z',
    };

    const vendors = getDetectedVendors(result);
    expect(vendors.map((v) => v.name)).toEqual(['OpenAI', 'Google site verification']);

    const dossier = generateOutreachDossier(result);
    expect(dossier.crmNote).toContain('Observed vendors (2):');
    expect(dossier.markdown).toContain('## Detected Vendors (2)');
    expect(dossier.markdown).toContain('(ownership token)');
    expect(dossier.emailSubject).toContain('OpenAI');
    expect(/google site verification/i.test(dossier.emailBody)).toBe(false);
  });
});

describe('stackCompare', () => {
  it('computes shared/unique sets, Jaccard similarity, maturity deltas, and displacement angles', () => {
    const cmp = compareAccounts(
      VERIFIED_SNAPSHOT_RESULTS['stripe.com'],
      VERIFIED_SNAPSHOT_RESULTS['figma.com']
    );

    expect(cmp.hostA).toBe('stripe.com');
    expect(cmp.hostB).toBe('figma.com');
    expect(cmp.shared.some((s) => s.name === 'Anthropic')).toBe(true);
    expect(cmp.uniqueA.some((s) => s.name === 'Fastly')).toBe(true);
    expect(cmp.uniqueB.some((s) => s.name === 'Wiz')).toBe(true);
    expect(cmp.uniqueB.some((s) => s.name === '1Password')).toBe(true);
    // Own-brand Stripe must NOT appear in stripe.com's uniqueA, and Figma must NOT appear in figma.com's uniqueB
    expect(cmp.uniqueA.some((s) => s.name === 'Stripe')).toBe(false);
    expect(cmp.uniqueB.some((s) => s.name === 'Figma')).toBe(false);
    expect(cmp.jaccardPct).toBeGreaterThan(0);
    expect(cmp.jaccardPct).toBeLessThan(100);
    expect(cmp.maturityDelta.emailAuthScore).toBeGreaterThan(0); // Stripe p=reject > Figma p=quarantine
    expect(cmp.maturityDelta.securityDepth).toBeLessThan(0); // Figma Wiz+1Password > Stripe
    expect(cmp.displacementAngles.length).toBeGreaterThanOrEqual(2);
    expect(cmp.markdown).toContain('stripe.com vs figma.com');

    const defaultPair = pickDefaultComparePair(Object.values(VERIFIED_SNAPSHOT_RESULTS));
    expect(defaultPair).not.toBeNull();
    expect(defaultPair![0].normalizedHost).not.toBe(defaultPair![1].normalizedHost);
  });
});

describe('snapshotStore', () => {
  it('persists snapshots in localStorage up to MAX_SAVED_SNAPSHOTS (15), supports JSON import/export, and diffs results', () => {
    const mockStorage = makeMemoryStorage();
    vi.stubGlobal('window', { localStorage: mockStorage });
    clearAllSnapshots();

    for (let i = 0; i < MAX_SAVED_SNAPSHOTS + 3; i++) {
      saveSnapshot({
        label: `Batch #${i + 1}`,
        hosts: ['stripe.com'],
        results: { 'stripe.com': VERIFIED_SNAPSHOT_RESULTS['stripe.com'] },
      });
    }

    const saved = listSavedSnapshots();
    expect(saved).toHaveLength(MAX_SAVED_SNAPSHOTS);
    expect(mockStorage.getItem(SNAPSHOT_STORAGE_KEY)).toBeTruthy();

    const targetId = saved[0].id;
    renameSnapshot(targetId, 'Q4 Executive List');
    expect(listSavedSnapshots().find((s) => s.id === targetId)?.label).toBe('Q4 Executive List');

    togglePinSnapshot(targetId);
    expect(listSavedSnapshots().find((s) => s.id === targetId)?.pinned).toBe(true);

    const exported = exportSnapshotsJson();
    clearAllSnapshots();
    expect(listSavedSnapshots()).toHaveLength(0);

    const imported = importSnapshotsJson(exported);
    expect(imported.error).toBeNull();
    expect(imported.imported).toBe(MAX_SAVED_SNAPSHOTS);
    expect(listSavedSnapshots()).toHaveLength(MAX_SAVED_SNAPSHOTS);

    deleteSavedSnapshot(targetId);
    expect(listSavedSnapshots()).toHaveLength(MAX_SAVED_SNAPSHOTS - 1);

    // Diff scan results: simulate adding Wiz, removing Fastly, and tightening DMARC
    const prev = VERIFIED_SNAPSHOT_RESULTS['figma.com'];
    const curr: DomainScanResult = {
      ...prev,
      dmarcPolicy: 'p=reject',
      groupedSignals: [
        ...prev.groupedSignals.filter((s) => s.name !== 'Drift'),
        {
          name: 'Okta',
          category: 'security',
          highestConfidence: 'high',
          recordTypes: ['TXT'],
          bestExcerpt: 'okta-verification=new123',
          matchCount: 1,
          excerpts: ['okta-verification=new123'],
          isSelfVerification: false,
          isPolicy: false,
        },
      ],
    };

    const diff = diffScanResults([prev], [curr]);
    expect(diff.addedVendors.map((a) => a.signal.name)).toEqual(['Okta']);
    expect(diff.removedVendors.map((r) => r.signal.name)).toEqual(['Drift']);
    expect(diff.dmarcChanged).toEqual([
      { host: 'figma.com', before: 'p=quarantine', after: 'p=reject' },
    ]);
    expect(diff.summary.totalAdded).toBe(1);
    expect(diff.summary.totalRemoved).toBe(1);
    expect(diff.summary.totalDmarcChanges).toBe(1);
    expect(diff.summary.headline).toContain('+1 added');
    expect(diff.summary.headline).toContain('-1 removed');

    vi.unstubAllGlobals();
  });
});

describe('topologyGraph', () => {
  it('builds bipartite account-vendor graph and settles Verlet physics cleanly in both layout modes', () => {
    const results = Object.values(VERIFIED_SNAPSHOT_RESULTS);
    const model = buildTopologyGraph(results, { layoutMode: 'bipartite-force' });

    expect(model.accountIds).toHaveLength(5);
    expect(model.vendorIds.length).toBeGreaterThan(20);
    expect(model.edges.length).toBeGreaterThan(40);
    expect(model.sharedVendorCount).toBeGreaterThan(5);
    // Auth policies (SPF/DMARC) are never topology vendor nodes
    expect(model.nodes.some((n) => n.label === 'SPF' || n.label.startsWith('DMARC'))).toBe(false);

    // Pin one node and ensure it never moves during physics stepping
    const pinnedNode = model.nodes[0];
    pinnedNode.pinned = true;
    const origX = pinnedNode.x;
    const origY = pinnedNode.y;

    // Extreme dt (10s tab wake) must be safely clamped without NaN/Infinity explosion
    stepTopologyPhysics(model, 10, 'bipartite-force');
    expect(Number.isFinite(model.nodes[1].x)).toBe(true);
    expect(pinnedNode.x).toBe(origX);
    expect(pinnedNode.y).toBe(origY);

    pinnedNode.pinned = false;
    settleTopologyGraph(model, 'bipartite-force', 400);
    expect(model.settled).toBe(true);
    expect(model.maxSpeed).toBeLessThan(0.02);

    // Core shared vendors must stay cleanly separated (zero clumped blob in center)
    const coreVendors = model.nodes.filter((n) => n.kind === 'vendor' && n.overlapCount >= 2);
    let minCoreDist = Infinity;
    for (let i = 0; i < coreVendors.length; i++) {
      for (let j = i + 1; j < coreVendors.length; j++) {
        const d = Math.hypot(
          coreVendors[i].x - coreVendors[j].x,
          coreVendors[i].y - coreVendors[j].y
        );
        if (d < minCoreDist) minCoreDist = d;
      }
    }
    expect(minCoreDist).toBeGreaterThanOrEqual(42);

    // Category-orbit mode settles cleanly too
    const orbitModel = buildTopologyGraph(results, { layoutMode: 'category-orbit' });
    settleTopologyGraph(orbitModel, 'category-orbit', 400);
    expect(orbitModel.settled).toBe(true);
    expect(orbitModel.maxSpeed).toBeLessThan(0.02);
  });
});

describe('audioTelemetry', () => {
  it('debounces rapid cues >= 65ms, caps active voices at 3, and suspends AudioContext on visibilitychange', () => {
    const suspendSpy = vi.fn(async () => {});
    const resumeSpy = vi.fn(async () => {});
    let oscCount = 0;

    class MockAudioContext {
      state: AudioContextState = 'running';
      currentTime = 0;
      destination = {};
      suspend = suspendSpy;
      resume = resumeSpy;
      createOscillator() {
        oscCount += 1;
        return {
          type: 'sine',
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
          onended: null,
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
      }
    }

    const listeners: Record<string, Array<() => void>> = {};
    const mockDoc = {
      hidden: false,
      addEventListener: (ev: string, fn: () => void) => {
        listeners[ev] = listeners[ev] ?? [];
        listeners[ev].push(fn);
      },
    };

    vi.stubGlobal('window', {
      AudioContext: MockAudioContext,
      localStorage: makeMemoryStorage(),
      addEventListener: vi.fn(),
    });
    vi.stubGlobal('document', mockDoc);

    setAudioTelemetryEnabled(true);

    // Rapid burst of 5 identical cues within < 5ms must debounce to 1 oscillator
    for (let i = 0; i < 5; i++) {
      playLockTick();
    }
    expect(oscCount).toBe(1);

    // Triggering distinct cue works while under 3-voice cap
    playScanPing();
    expect(oscCount).toBe(2);

    // Simulate document becoming hidden -> suspends AudioContext
    mockDoc.hidden = true;
    for (const fn of listeners['visibilitychange'] ?? []) fn();
    expect(suspendSpy).toHaveBeenCalled();

    vi.unstubAllGlobals();
  });
});

describe('briefRenderer (Swiss Technical Intelligence Plate)', () => {
  it('renders 16:9 and 9:16 plates in obsidian and daylight themes with zero radial blur gradients and async canvasToBlob', async () => {
    const createRadialGradientSpy = vi.fn();
    const fillTextSpy = vi.fn();
    const fakeCtx = {
      shadowBlur: 0,
      shadowColor: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      fillText: fillTextSpy,
      measureText: (txt: string) => ({ width: txt.length * 7 }),
      createRadialGradient: createRadialGradientSpy,
    };

    const fakeBlob = new Blob(['png-bytes'], { type: 'image/png' });
    const createElementSpy = vi.fn(() => ({
      width: 0,
      height: 0,
      getContext: () => fakeCtx,
      toBlob: (cb: (b: Blob | null) => void) => cb(fakeBlob),
    }));

    vi.stubGlobal('document', { createElement: createElementSpy });

    const plate16Dark = renderAccountBriefCanvas(
      VERIFIED_SNAPSHOT_RESULTS['stripe.com'],
      '16:9',
      'obsidian'
    );
    expect(plate16Dark.width).toBe(1200);
    expect(plate16Dark.height).toBe(675);

    const plate9Light = renderAccountBriefCanvas(
      VERIFIED_SNAPSHOT_RESULTS['hubspot.com'],
      '9:16',
      'daylight'
    );
    expect(plate9Light.width).toBe(1080);
    expect(plate9Light.height).toBe(1920);

    const cmp = compareAccounts(
      VERIFIED_SNAPSHOT_RESULTS['stripe.com'],
      VERIFIED_SNAPSHOT_RESULTS['figma.com']
    );
    const cmpPlate = renderComparisonBriefCanvas(cmp, 'obsidian');
    expect(cmpPlate.width).toBe(1200);
    expect(cmpPlate.height).toBe(675);

    // Zero radial blur glow halos anywhere in v2 brief renderer!
    expect(createRadialGradientSpy).not.toHaveBeenCalled();

    const blob = await canvasToBlob(plate16Dark);
    expect(blob).toBe(fakeBlob);

    // Verify wrapTextLines packs final line cleanly, trims dangling conjunctions, and appends ellipsis
    const wrappedOverflow = wrapTextLines(
      fakeCtx,
      'Teams scaling Postman and Vercel while keeping that toolchain fast without adding ops drag or extra bottlenecks',
      245,
      2
    );
    expect(wrappedOverflow).toHaveLength(2);
    expect(wrappedOverflow[1].endsWith('…')).toBe(true);
    expect(/\b(and|or|without|with|for|to|of|the)….?$/i.test(wrappedOverflow[1])).toBe(false);

    // Full short text stays uncut with zero ellipsis
    const wrappedShort = wrapTextLines(fakeCtx, 'Short clean opener line.', 400, 3);
    expect(wrappedShort).toEqual(['Short clean opener line.']);

    vi.unstubAllGlobals();
  });
});
