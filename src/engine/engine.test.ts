import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  CATEGORY_META,
  EMAIL_AUTH_POLICIES,
  TOTAL_CHECK_COUNT,
  TOTAL_VENDOR_COUNT,
  VENDOR_CATALOG,
  VENDOR_COUNTS_BY_CATEGORY,
  classifyVendor,
  getVendorSpec,
  getVendorSpecById,
} from './vendorCatalog';
import {
  clearDohCache,
  combineAbortSignals,
  extractCaaIssuers,
  extractDmarcPolicy,
  getDetectedVendors,
  getDohCacheSize,
  getOwnBrandSignals,
  getResolverHealthSnapshot,
  getVendorExtensionStats,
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
  buildClayExportCsv,
  buildExportCsv,
  detectDomainColumn,
  findDuplicateCsvHeaders,
  formatDuplicateHeaderError,
  hasBinaryOrPdfSignature,
  parseCsvFile,
  parseCsvText,
  parseDomainListText,
  parseUploadedFile,
  sampleAccountsCsv,
} from './csvParser';
import { PRESET_BATCHES, XRAY_QUICK_DOMAINS, getPresetById } from './presets';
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
import { SPF_SCOPE_NOTE, auditSpfFromTxtRecords, auditSpfRecord } from './spfAudit';
import {
  BUILTIN_ICP_PLAYBOOKS,
  SPEND_ESTIMATE_DISCLOSURE,
  buildCustomPlaybook,
  evaluateAccountIcp,
  evaluateBatchIcp,
  formatUsdFloorRange,
  getPlaybookById,
} from './icpPlaybooks';
import {
  buildBatchClayJson,
  buildClayJsonPayload,
  buildClayWebhookPayload,
  buildZeroHallucinationLlmPrompt,
  buildZeroHallucinationPrompt,
} from './aiBridge';
import {
  WATCHLIST_STORAGE_KEY,
  acknowledgeAllDriftEvents,
  acknowledgeDriftEvent,
  addToWatchlist,
  clearWatchlist,
  diffWatchlistSnapshots,
  exportWatchlistJson,
  importWatchlistJson,
  isHostWatched,
  loadWatchlistState,
  pinWatchlistHost,
  reconcileWatchlistBatch,
  reconcileWatchlistScan,
  recordWatchlistSweep,
  removeFromWatchlist,
  unpinWatchlistHost,
} from './watchlistStore';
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
  const codeMap: Record<string, number> = { MX: 15, CNAME: 5, TXT: 16, NS: 2, CAA: 257 };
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
  it('contains exact 134 MIT-clean vendors partitioned 12+22+20+39+41 plus 2 auth policies (136 total)', () => {
    expect(TOTAL_VENDOR_COUNT).toBe(134);
    expect(VENDOR_CATALOG).toHaveLength(134);
    expect(VENDOR_COUNTS_BY_CATEGORY.ai).toBe(12);
    expect(VENDOR_COUNTS_BY_CATEGORY.crm).toBe(22);
    expect(VENDOR_COUNTS_BY_CATEGORY.security).toBe(20);
    expect(VENDOR_COUNTS_BY_CATEGORY.cloud).toBe(39);
    expect(VENDOR_COUNTS_BY_CATEGORY.workspace).toBe(41);
    expect(EMAIL_AUTH_POLICIES.map((p) => p.id)).toEqual(['SPF', 'DMARC']);
    expect(TOTAL_CHECK_COUNT).toBe(136);
  });

  it('uses exact v2 spectral category colors', () => {
    expect(CATEGORY_META.ai.colorObsidian).toBe('#B095FF');
    expect(CATEGORY_META.crm.colorObsidian).toBe('#E5A93C');
    expect(CATEGORY_META.security.colorObsidian).toBe('#2EC4D6');
    expect(CATEGORY_META.cloud.colorObsidian).toBe('#5AA9FF');
    expect(CATEGORY_META.workspace.colorObsidian).toBe('#A8A7A0');
  });

  it('has unique IDs, unique names, valid regex patterns, extensionVisible, honest USD floors, and RevOps cues on all 134 entries', () => {
    const names = new Set<string>();
    const ids = new Set<string>();
    for (const vendor of VENDOR_CATALOG) {
      expect(ids.has(vendor.id)).toBe(false);
      expect(/^[a-z0-9_]+$/.test(vendor.id)).toBe(true);
      ids.add(vendor.id);

      expect(names.has(vendor.name)).toBe(false);
      names.add(vendor.name);

      expect(getVendorSpec(vendor.name)?.id).toBe(vendor.id);
      expect(getVendorSpecById(vendor.id)?.name).toBe(vendor.name);

      expect(vendor.aliases.length).toBeGreaterThan(0);
      if (vendor.matchPattern) {
        expect(() => new RegExp(vendor.matchPattern!, 'i')).not.toThrow();
      }
      expect(vendor.recordTypes.length).toBeGreaterThan(0);
      expect(vendor.signatureExample.length).toBeGreaterThan(0);
      expect(vendor.buyerPersona.length).toBeGreaterThan(0);
      expect(vendor.outreachAngle.length).toBeGreaterThan(0);
      expect(vendor.whyHiddenFromExtensions.length).toBeGreaterThan(0);
      expect(vendor.extensionVisible === false || vendor.extensionVisible === 'partial').toBe(true);
      expect(vendor.estAnnualTierUsd).toHaveLength(2);
      expect(vendor.estAnnualTierUsd[0]).toBeGreaterThanOrEqual(0);
      expect(vendor.estAnnualTierUsd[1]).toBeGreaterThanOrEqual(vendor.estAnnualTierUsd[0]);
      expect(vendor.displacementCue.length).toBeGreaterThan(10);
      expect(vendor.coSellCue.length).toBeGreaterThan(10);
      expect(vendor.displacementCue).not.toContain('\u2192');
      expect(vendor.coSellCue).not.toContain('\u2192');
      expect(CATEGORY_META[vendor.category]).toBeDefined();
    }
  });

  it('preserves all 68 original v2 vendor names verbatim and blocks short-word false positives', () => {
    const v2CoreNames = [
      'Anthropic', 'OpenAI', 'Cursor', 'Perplexity',
      'Stripe', 'HubSpot', 'Salesforce', 'Pardot', 'Intercom', 'Zendesk', 'Drift', 'Segment', 'Mixpanel',
      'OneTrust', 'Wiz', 'Jamf', 'HackerOne', 'Okta', 'Auth0', '1Password', 'Proofpoint', 'Mimecast', 'Duo Security',
      'Postman', 'GitHub', 'Cloudflare', 'Vercel', 'Netlify', 'Fastly', 'AWS Route 53', 'AWS CloudFront',
      'Shopify', 'Webflow', 'Wix', 'Squarespace', 'WordPress', 'WP Engine', 'Datadog', 'Sentry',
      'LaunchDarkly', 'Twilio', 'Snowflake', 'Amazon SES', 'Resend',
      'Notion', 'Miro', 'Atlassian', 'Slack', 'Figma', 'Linear', 'Zoom', 'Canva', 'Loom', 'Zapier',
      'DocuSign', 'Google Workspace', 'Google site verification', 'Microsoft 365', 'SendGrid', 'Postmark',
      'Mailgun', 'Mailchimp', 'Klaviyo', 'Braze', 'Brevo', 'Dropbox', 'Asana', 'Adobe',
    ];
    for (const name of v2CoreNames) {
      expect(getVendorSpec(name)).toBeDefined();
    }

    // Generic prose TXT record containing short vendor words MUST NOT trigger false positives
    const proseTxt =
      'v=custom note about remote box dust gamma linear lever gong snyk vanta drata deel carta wiz apple meta';
    const hits = identifySignalsInRecord('acme.io', 'TXT', proseTxt);
    expect(hits).toHaveLength(0);
  });

  it('suppresses own-brand non-explicit DNS records across new v3 vendors too', () => {
    expect(identifySignalsInRecord('zendesk.com', 'SUB', 'support.zendesk.com.', 'help')).toEqual([]);
    expect(identifySignalsInRecord('greenhouse.io', 'TXT', 'v=spf1 include:mg-spf.greenhouse.io ~all').some((h) => h.name === 'Greenhouse')).toBe(false);
    expect(identifySignalsInRecord('box.com', 'TXT', 'v=spf1 include:_spf.box.com ~all').some((h) => h.name === 'Box')).toBe(false);
    expect(identifySignalsInRecord('digicert.com', 'CAA', '0 issue "digicert.com"')).toEqual([]);
  });

  it('classifies vendors and email auth policies accurately', () => {
    expect(classifyVendor('Anthropic')).toBe('ai');
    expect(classifyVendor('Glean')).toBe('ai');
    expect(classifyVendor('HubSpot')).toBe('crm');
    expect(classifyVendor('Adobe Marketo')).toBe('crm');
    expect(classifyVendor('Okta')).toBe('security');
    expect(classifyVendor('DigiCert')).toBe('security');
    expect(classifyVendor('Cloudflare')).toBe('cloud');
    expect(classifyVendor('Databricks')).toBe('cloud');
    expect(classifyVendor('Google Workspace')).toBe('workspace');
    expect(classifyVendor('Greenhouse')).toBe('workspace');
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

  it('groups deduplicated signals and ranks ai, crm, security, cloud, workspace, self-verify, own-brand, auth', () => {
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
    for (const [, init] of fetchMock.mock.calls) {
      expect(init).toMatchObject({ cache: 'no-store', credentials: 'omit' });
    }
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

    // Verify v3 telemetry headers are rendered on the Swiss plate
    const drawnStrings = fillTextSpy.mock.calls.map((c) => String(c[0]));
    expect(drawnStrings.some((s) => s.includes('EXTENSION BLIND-SPOT'))).toBe(true);
    expect(drawnStrings.some((s) => s.includes('SPF / DMARC (RFC 7208)'))).toBe(true);
    expect(drawnStrings.some((s) => s.includes('EST. SAAS FLOOR'))).toBe(true);
    expect(drawnStrings.some((s) => s.includes('ICP FIT'))).toBe(true);

    vi.unstubAllGlobals();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BulkTechStack v3 Engine Verification Suites
// ═════════════════════════════════════════════════════════════════════════════

describe('v3 CAA PKI & Opt-In Deep Subdomain CNAME Engine', () => {
  it('parses RFC 8659 CAA certificate authorities accurately and ignores iodef/deny tags', () => {
    const issuers = extractCaaIssuers([
      '0 issue "digicert.com"',
      '0 issuewild "letsencrypt.org"',
      '0 issue "pki.goog; cansignhttpexchanges=yes"',
      '0 issue "amazon.com"',
      '0 issue "sectigo.com"',
      '0 issue ";"',
      '0 iodef "mailto:security@acme.io"',
    ]);
    expect(issuers).toEqual([
      'Amazon Trust Services',
      'DigiCert',
      'Google Trust Services',
      "Let's Encrypt",
      'Sectigo',
    ]);
  });

  it('matches CAA vendor rules strictly on CAA records without firing non-CAA rules', () => {
    const digicertHits = identifySignalsInRecord('acme.io', 'CAA', '0 issue "digicert.com"');
    expect(digicertHits.map((h) => h.name)).toEqual(['DigiCert']);
    expect(digicertHits[0].type).toBe('CAA');
    expect(digicertHits[0].confidence).toBe('high');

    const amazonCaaHits = identifySignalsInRecord('acme.io', 'CAA', '0 issue "amazon.com"');
    expect(amazonCaaHits).toEqual([]); // Amazon SES must NOT fire on CAA!

    const iodefHits = identifySignalsInRecord('acme.io', 'CAA', '0 iodef "mailto:sec@digicert.com"');
    expect(iodefHits).toEqual([]);
  });

  it('skips subdomain probes by default (deepSubdomainScan=false) and probes help/status/docs/careers when opted in', async () => {
    const queriedNames: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const parsed = new URL(String(input));
      const qname = parsed.searchParams.get('name') ?? '';
      const qtype = parsed.searchParams.get('type') ?? 'TXT';
      queriedNames.push(`${qname}:${qtype}`);

      if (qname === 'help.acme.io' && qtype === 'CNAME') {
        return makeDohResponse(qname, qtype, [{ data: 'acme.zendesk.com.' }]);
      }
      if (qname === 'status.acme.io' && qtype === 'CNAME') {
        return makeDohResponse(qname, qtype, [{ data: 'abc123.stspg-customer.com.' }]);
      }
      if (qname === 'docs.acme.io' && qtype === 'CNAME') {
        return makeDohResponse(qname, qtype, [{ data: 'cname.mintlify-dns.com.' }]);
      }
      if (qname === 'careers.acme.io' && qtype === 'CNAME') {
        return makeDohResponse(qname, qtype, [{ data: 'jobs.ashbyhq.com.' }]);
      }
      if (qname === 'acme.io' && qtype === 'CAA') {
        return makeDohResponse(qname, qtype, [
          { data: '0 issue "digicert.com"' },
          { data: '0 issue "pki.goog"' },
        ]);
      }
      if (qname === 'acme.io' && qtype === 'TXT') {
        return makeDohResponse(qname, qtype, [
          { data: '"anthropic-domain-verification=abc123"' },
          { data: '"v=spf1 include:_spf.google.com -all"' },
        ]);
      }
      return makeDohResponse(qname, qtype, []);
    });

    const standard = await scanDomain('acme.io');
    expect(standard.subProbed).toBe(false);
    expect(queriedNames.some((q) => q.startsWith('help.'))).toBe(false);
    expect(standard.caaIssuers).toEqual(['DigiCert', 'Google Trust Services']);
    expect(getDetectedVendors(standard).some((v) => v.name === 'DigiCert')).toBe(true);

    const deep = await scanDomain('acme.io', { deepSubdomains: true, forceRefresh: true });
    expect(deep.subProbed).toBe(true);
    expect(deep.subdomainProbes).toHaveLength(4);
    const names = getDetectedVendors(deep).map((v) => v.name);
    expect(names).toContain('Zendesk');
    expect(names).toContain('Atlassian Statuspage');
    expect(names).toContain('Mintlify');
    expect(names).toContain('Ashby');
    expect(deep.traces?.filter((t) => t.source === 'SUB')).toHaveLength(4);
  });

  it('strictly isolates SUB NXDOMAIN and SUB timeout errors from apex DomainStatus and failedSources', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const parsed = new URL(String(input));
      const qname = parsed.searchParams.get('name') ?? '';
      const qtype = parsed.searchParams.get('type') ?? 'TXT';

      if (qname === 'help.isolated.io' || qname === 'docs.isolated.io' || qname === 'careers.isolated.io') {
        return makeDohResponse(qname, qtype, [], 3); // NXDOMAIN on subdomains
      }
      if (qname === 'status.isolated.io') {
        return new Response('upstream error', { status: 503 }); // Error on one subdomain
      }
      if (qname === 'isolated.io' && qtype === 'TXT') {
        return makeDohResponse(qname, qtype, [{ data: '"openai-domain-verification=dv-iso1"' }]);
      }
      return makeDohResponse(qname, qtype, []);
    });

    const res = await scanDomain('isolated.io', {
      deepSubdomainScan: true,
      hedgeDelayMs: 15,
      attemptTimeoutMs: 250,
    });
    expect(res.status).toBe('Match');
    expect(res.failedSources).toEqual([]);
    expect(res.subdomainProbes?.filter((p) => p.status === 'nxdomain')).toHaveLength(3);
    expect(res.subdomainProbes?.filter((p) => p.status === 'error')).toHaveLength(1);
    expect(res.note).toContain('subdomain probe');
  });

  it('hydrates verifiedSnapshot with real CAA, SPF audits, 134-catalog matches, and >= 75% blind-spot on all 5 flagship hosts', () => {
    const stripe = VERIFIED_SNAPSHOT_RESULTS['stripe.com'];
    const figma = VERIFIED_SNAPSHOT_RESULTS['figma.com'];
    const vercel = VERIFIED_SNAPSHOT_RESULTS['vercel.com'];

    expect(stripe.caaIssuers).toContain('DigiCert');
    expect(stripe.caaIssuers).toContain('Amazon Trust Services');
    expect(getDetectedVendors(stripe).some((v) => v.name === 'Greenhouse')).toBe(true);
    expect(getDetectedVendors(stripe).some((v) => v.name === 'Qualtrics')).toBe(true);
    expect(getDetectedVendors(stripe).some((v) => v.name === 'DigiCert')).toBe(true);

    expect(figma.caaIssuers).toContain("Let's Encrypt");
    expect(figma.caaIssuers).toContain('Google Trust Services');
    expect(getDetectedVendors(figma).some((v) => v.name === 'Greenhouse')).toBe(true);
    expect(figma.spfAudit?.lookupCount).toBe(4); // 9 ip4s do not count!
    expect(figma.spfAudit?.status).toBe('safe');

    expect(vercel.caaIssuers).toContain('Sectigo');
    expect(getDetectedVendors(vercel).some((v) => v.name === 'Adobe Marketo')).toBe(true);
    expect(vercel.spfAudit?.lookupCount).toBe(8);
    expect(vercel.spfAudit?.status).toBe('warning');

    for (const host of VERIFIED_SNAPSHOT_HOSTS) {
      const stats = getVendorExtensionStats(VERIFIED_SNAPSHOT_RESULTS[host]);
      expect(stats.total).toBeGreaterThanOrEqual(12);
      expect(stats.blindSpotPct).toBeGreaterThanOrEqual(75);
    }
    expect(XRAY_QUICK_DOMAINS).toHaveLength(5);
  });
});

describe('v3 spfAudit (RFC 7208 §4.6.4 Lookup & Hygiene Auditor)', () => {
  it('flags missing SPF records cleanly and reports DMARC spoofing exposure', () => {
    const report = auditSpfFromTxtRecords(['google-site-verification=abc'], 'nospf.io', 'p=none');
    expect(report.status).toBe('missing');
    expect(report.spfRecordCount).toBe(0);
    expect(report.lookupCount).toBe(0);
    expect(report.qualifier).toBe('none');
    expect(report.dmarcSpoofExposure).toBe(true);
    expect(report.findings.some((f) => f.id === 'spf-missing')).toBe(true);
    expect(report.findings.some((f) => f.id === 'dmarc-monitoring-only')).toBe(true);
    expect(report.scopeNote).toBe(SPF_SCOPE_NOTE);
  });

  it('excludes non-counting ip4, ip6, all, and exp mechanisms while accurately counting include/a/mx/ptr/exists/redirect', () => {
    const spf =
      'v=spf1 ip4:198.51.100.1/24 ip6:2001:db8::/32 a mx ptr exists:%{i}.spf.acme.io include:_spf.google.com redirect=_spf.example.com exp=explain.acme.io -all';
    const report = auditSpfFromTxtRecords([spf], 'acme.io', 'p=reject');

    expect(report.lookupCount).toBe(6);
    expect(report.countsByMechanism).toEqual({
      include: 1,
      a: 1,
      mx: 1,
      ptr: 1,
      exists: 1,
      redirect: 1,
    });
    expect(report.mechanisms.find((m) => m.mechanism === 'ip4')?.countsTowardLimit).toBe(false);
    expect(report.mechanisms.find((m) => m.mechanism === 'ip6')?.countsTowardLimit).toBe(false);
    expect(report.mechanisms.find((m) => m.mechanism === 'all')?.countsTowardLimit).toBe(false);
    expect(report.mechanisms.find((m) => m.mechanism === 'include')?.vendorName).toBe('Google Workspace');
    // ptr triggers warning even at 6 lookups
    expect(report.status).toBe('warning');
    expect(report.findings.some((f) => f.id === 'spf-deprecated-ptr')).toBe(true);
    expect(report.dmarcSpoofExposure).toBe(false);
  });

  it('classifies safe (<=7), warning (8..10), and overflow (>10) lookup thresholds deterministically', () => {
    const makeSpf = (n: number, qual = '-all') =>
      `v=spf1 ${Array.from({ length: n }, (_, i) => `include:s${i + 1}.mail.example`).join(' ')} ${qual}`;

    expect(auditSpfFromTxtRecords([makeSpf(7)], 'a.io', 'p=reject').status).toBe('safe');
    expect(auditSpfFromTxtRecords([makeSpf(8)], 'a.io', 'p=reject').status).toBe('warning');
    expect(auditSpfFromTxtRecords([makeSpf(9)], 'a.io', 'p=reject').status).toBe('warning');
    expect(auditSpfFromTxtRecords([makeSpf(10)], 'a.io', 'p=reject').status).toBe('warning');

    const over = auditSpfFromTxtRecords([makeSpf(11)], 'a.io', 'p=reject');
    expect(over.status).toBe('overflow');
    expect(over.lookupCount).toBe(11);
    expect(over.findings.some((f) => f.id === 'spf-overflow' && f.severity === 'err')).toBe(true);
  });

  it('flags duplicate v=spf1 TXT records as RFC 7208 PermError overflow', () => {
    const dup = auditSpfFromTxtRecords(
      [
        'v=spf1 include:_spf.google.com ~all',
        'v=spf1 include:sendgrid.net -all',
      ],
      'dup.io',
      'p=reject'
    );
    expect(dup.multipleSpfRecords).toBe(true);
    expect(dup.spfRecordCount).toBe(2);
    expect(dup.status).toBe('overflow');
    expect(dup.findings.some((f) => f.id === 'spf-duplicate' && f.severity === 'err')).toBe(true);
  });

  it('flags permissive +all, neutral ?all, and missing terminal qualifier accurately', () => {
    const plusAll = auditSpfFromTxtRecords(['v=spf1 include:_spf.google.com +all'], 'open.io', 'p=none');
    expect(plusAll.qualifier).toBe('+all');
    expect(plusAll.status).toBe('warning');
    expect(plusAll.findings.some((f) => f.id === 'spf-plus-all' && f.severity === 'err')).toBe(true);

    const neutralAll = auditSpfFromTxtRecords(['v=spf1 include:_spf.google.com ?all'], 'neutral.io');
    expect(neutralAll.qualifier).toBe('?all');
    expect(neutralAll.status).toBe('warning');

    const noAll = auditSpfFromTxtRecords(['v=spf1 include:_spf.google.com'], 'noall.io');
    expect(noAll.qualifier).toBe('none');
    expect(noAll.status).toBe('warning');
  });

  it('reconstructs SPF audit from rawSignals when inspecting legacy v2 snapshots lacking spfAudit', () => {
    const legacySnapshot: DomainScanResult = {
      ...VERIFIED_SNAPSHOT_RESULTS['vercel.com'],
      spfAudit: undefined,
    };
    const derived = auditSpfRecord(legacySnapshot);
    expect(derived.lookupCount).toBe(8);
    expect(derived.status).toBe('warning');
  });
});

describe('v3 icpPlaybooks (Sell-Against / Sell-Alongside & Honest SaaS Floor)', () => {
  it('defines 4 authoritative built-in playbooks with exact modes and mandatory disclosure', () => {
    expect(BUILTIN_ICP_PLAYBOOKS).toHaveLength(4);
    expect(getPlaybookById('ai-governance-devsecops').mode).toBe('sell-alongside');
    expect(getPlaybookById('legacy-support-crm-ripout').mode).toBe('sell-against');
    expect(getPlaybookById('email-security-dmarc-hardening').mode).toBe('sell-against');
    expect(getPlaybookById('enterprise-zerotrust-expansion').mode).toBe('sell-alongside');
    expect(SPEND_ESTIMATE_DISCLOSURE).toContain('Excludes seat counts, negotiated discounts');
  });

  it('scores Hot/Warm/Monitor tiers, blind-spot %, and auditable spendBreakdown summing strictly to estAnnualFootprintUsd', () => {
    const aiPb = getPlaybookById('ai-governance-devsecops');
    const stripeAi = evaluateAccountIcp(VERIFIED_SNAPSHOT_RESULTS['stripe.com'], aiPb);

    expect(stripeAi.fitScore).toBeGreaterThanOrEqual(70);
    expect(stripeAi.priorityTier).toBe('Hot');
    expect(stripeAi.matchedHooks.some((h) => h.label === 'Anthropic')).toBe(true);
    expect(stripeAi.extensionBlindSpotPct).toBeGreaterThanOrEqual(75);
    expect(stripeAi.disclosure).toBe(SPEND_ESTIMATE_DISCLOSURE);

    const sumMin = stripeAi.spendBreakdown.reduce((acc, item) => acc + item.minUsd, 0);
    const sumMax = stripeAi.spendBreakdown.reduce((acc, item) => acc + item.maxUsd, 0);
    expect(stripeAi.estAnnualFootprintUsd).toEqual([sumMin, sumMax]);
    expect(sumMin).toBeGreaterThan(50_000);
    expect(formatUsdFloorRange([84000, 260000])).toBe('$84k–$260k/yr');
    expect(formatUsdFloorRange([0, 0])).toBe('—');
  });

  it('evaluates sell-against displacement cues, policy triggers, custom playbooks, and batch rollups', () => {
    const legacyPb = getPlaybookById('legacy-support-crm-ripout');
    const vercelLegacy = evaluateAccountIcp(VERIFIED_SNAPSHOT_RESULTS['vercel.com'], legacyPb);
    // vercel.com has Salesforce + Adobe Marketo => strong sell-against match
    expect(vercelLegacy.mode).toBe('sell-against');
    expect(vercelLegacy.matchedHooks.some((h) => h.label === 'Salesforce')).toBe(true);
    expect(vercelLegacy.matchedHooks.some((h) => h.label === 'Adobe Marketo')).toBe(true);
    expect(vercelLegacy.fitScore).toBeGreaterThanOrEqual(70);

    const emailPb = getPlaybookById('email-security-dmarc-hardening');
    const weakHost: DomainScanResult = {
      ...VERIFIED_SNAPSHOT_RESULTS['vercel.com'],
      host: 'weak.example',
      normalizedHost: 'weak.example',
      dmarcPolicy: 'p=none',
    };
    const weakEval = evaluateAccountIcp(weakHost, emailPb);
    expect(weakEval.matchedHooks.some((h) => h.kind === 'policy' && h.label.includes('DMARC p=none'))).toBe(true);
    expect(weakEval.matchedHooks.some((h) => h.kind === 'policy' && h.label.includes('SPF'))).toBe(true);
    expect(weakEval.matchedHooks.some((h) => h.kind === 'policy' && h.label.includes('SEG'))).toBe(true);

    const custom = buildCustomPlaybook('sell-against', ['Wiz', 'Okta', 'Wiz'], {
      name: 'Custom Sec Target',
    });
    expect(custom.isCustom).toBe(true);
    expect(custom.targetVendors).toEqual(['Wiz', 'Okta']);
    const figmaCustom = evaluateAccountIcp(VERIFIED_SNAPSHOT_RESULTS['figma.com'], custom);
    expect(figmaCustom.matchedHooks.map((h) => h.label)).toEqual(['Wiz']);
    expect(figmaCustom.priorityTier).toBe('Warm');

    const rollup = evaluateBatchIcp(
      [
        ...Object.values(VERIFIED_SNAPSHOT_RESULTS),
        { ...weakHost, status: 'Deferred' },
      ],
      getPlaybookById('ai-governance-devsecops')
    );
    expect(rollup.hotCount).toBe(5);
    expect(rollup.avgBlindSpotPct).toBeGreaterThanOrEqual(75);
    expect(rollup.aggregateSpendFloorUsd[0]).toBeGreaterThan(200_000);
  });
});

describe('v3 aiBridge & Multi-Channel Outreach (Zero-Hallucination & <= 300-Char LinkedIn DM)', () => {
  it('builds structured Clay webhook & batch JSON payloads with blindSpot, SPF, CAA, ICP, and preserved CRM columns', () => {
    const pb = getPlaybookById('ai-governance-devsecops');
    const single = buildClayWebhookPayload(VERIFIED_SNAPSHOT_RESULTS['stripe.com'], {
      playbook: pb,
      extraColumns: { 'Account ID': 'A21', ARR: '$420k' },
    });

    expect(single.schema).toBe('bulktechstack.v3.account');
    expect(single.host).toBe('stripe.com');
    expect(single.emailAuth.spfStatus).toBe('safe');
    expect(single.caaIssuers).toContain('DigiCert');
    expect(single.blindSpot.blindSpotPct).toBeGreaterThanOrEqual(75);
    expect(single.icp?.priorityTier).toBe('Hot');
    expect(single.estAnnualFootprintUsd.disclosure).toBe(SPEND_ESTIMATE_DISCLOSURE);
    expect(single.crmColumns?.['Account ID']).toBe('A21');
    // Own-brand Stripe must NOT appear in Clay third-party vendor array
    expect(single.vendors.some((v) => v.name === 'Stripe')).toBe(false);

    const sheet = parseCsvText(sampleAccountsCsv(), 'sample.csv');
    const batchJson = buildBatchClayJson(sheet, VERIFIED_SNAPSHOT_RESULTS, pb);
    const parsedBatch = JSON.parse(batchJson) as { schema: string; count: number; accounts: Array<{ crmColumns?: Record<string, string> }> };
    expect(parsedBatch.schema).toBe('bulktechstack.v3.batch');
    expect(parsedBatch.count).toBe(4); // Preserves duplicate stripe.com A21 & D48 rows!
    expect(parsedBatch.accounts.map((a) => a.crmColumns?.['Account ID'])).toEqual(['A21', 'B09', 'C14', 'D48']);

    const flexSingle = JSON.parse(buildClayJsonPayload(VERIFIED_SNAPSHOT_RESULTS['linear.app'], { playbook: pb })) as { host: string };
    expect(flexSingle.host).toBe('linear.app');
  });

  it('builds Zero-Hallucination LLM prompts grounded strictly in verified DNS facts with safe URL deep-links', () => {
    const pb = getPlaybookById('ai-governance-devsecops');
    const prompt = buildZeroHallucinationPrompt(VERIFIED_SNAPSHOT_RESULTS['stripe.com'], {
      persona: 'engineering',
      channel: 'cold-email',
      playbook: pb,
      provider: 'claude',
    });

    expect(prompt.host).toBe('stripe.com');
    expect(prompt.groundedVendors).toContain('Anthropic');
    expect(prompt.groundedVendors).toContain('Greenhouse');
    expect(prompt.groundedVendors).not.toContain('Stripe'); // own-brand excluded
    expect(prompt.groundedVendors).not.toContain('CrowdStrike'); // unverified excluded
    expect(prompt.promptText).toContain('STRICT ANTI-HALLUCINATION RULES');
    expect(prompt.promptText).toContain('NEVER invent employee counts');
    expect(prompt.promptText).not.toContain('CrowdStrike');
    expect(prompt.promptText).not.toContain('\u2192');
    expect(prompt.factCount).toBeGreaterThan(10);
    expect(prompt.estimatedTokens).toBeGreaterThan(50);

    // Ergonomic wrapper with precomputed assessment & spfAudit
    const assessment = evaluateAccountIcp(VERIFIED_SNAPSHOT_RESULTS['linear.app'], pb);
    const llmPrompt = buildZeroHallucinationLlmPrompt(
      VERIFIED_SNAPSHOT_RESULTS['linear.app'],
      assessment,
      VERIFIED_SNAPSHOT_RESULTS['linear.app'].spfAudit,
      { persona: 'security', channel: 'linkedin-dm' }
    );
    expect(llmPrompt.claudeUrl?.startsWith('https://claude.ai/new?q=')).toBe(true);
    expect(llmPrompt.chatgptUrl?.startsWith('https://chatgpt.com/?q=')).toBe(true);

    // Oversized prompt (>3,400 chars) returns null URLs cleanly so UI falls back to Copy
    const hugeResult: DomainScanResult = {
      ...VERIFIED_SNAPSHOT_RESULTS['figma.com'],
      groupedSignals: [
        ...VERIFIED_SNAPSHOT_RESULTS['figma.com'].groupedSignals,
        ...Array.from({ length: 30 }, (_, i) => ({
          name: `ExtraVendor${i}`,
          category: 'cloud' as const,
          highestConfidence: 'high' as const,
          recordTypes: ['TXT' as const],
          bestExcerpt: 'x'.repeat(120),
          matchCount: 1,
          excerpts: ['x'.repeat(120)],
          isSelfVerification: false,
          isPolicy: false,
        })),
      ],
    };
    const oversized = buildZeroHallucinationPrompt(hugeResult, {
      persona: 'revops',
      channel: 'pre-call-brief',
    });
    expect(oversized.promptText.length).toBeGreaterThan(3400);
    expect(oversized.claudeUrl).toBeNull();
    expect(oversized.chatgptUrl).toBeNull();
  });

  it('produces 3-Channel x 3-Persona outreach with LinkedIn DMs <= 300 chars and zero arrow glyphs', () => {
    const pb = getPlaybookById('legacy-support-crm-ripout');
    for (const host of VERIFIED_SNAPSHOT_HOSTS) {
      const dossier = generateOutreachDossier(VERIFIED_SNAPSHOT_RESULTS[host], pb);
      expect(dossier.markdown).not.toContain('\u2192');
      expect(dossier.crmNote).not.toContain('\u2192');

      for (const persona of ['engineering', 'revops', 'security'] as const) {
        const v = dossier.variants[persona];
        expect(v.emailSubject).not.toContain('\u2192');
        expect(v.emailBody).not.toContain('\u2192');
        expect(v.channels.coldEmail.subject).toBe(v.emailSubject);
        expect(v.channels.coldEmail.wordCount).toBeGreaterThan(10);

        expect(v.channels.linkedinDm.body.length).toBeLessThanOrEqual(300);
        expect(v.channels.linkedinDm.charCount).toBe(v.channels.linkedinDm.body.length);
        expect(v.channels.linkedinDm.body).not.toContain('\u2192');

        expect(v.channels.preCallBrief.openingHypothesis.length).toBeGreaterThan(15);
        expect(v.channels.preCallBrief.discoveryQuestions).toHaveLength(3);
        expect(v.channels.preCallBrief.riskFlags.length).toBeGreaterThanOrEqual(1);
        expect(v.channels.preCallBrief.anchorEvidence.length).toBeGreaterThanOrEqual(1);
      }
    }

    // Security pre-call brief references real SPF warning on vercel.com
    const vercelSec = generateOutreachDossier(VERIFIED_SNAPSHOT_RESULTS['vercel.com']).variants.security;
    expect(vercelSec.channels.preCallBrief.riskFlags.some((f) => f.includes('8/10'))).toBe(true);
  });
});

describe('v3 watchlistStore (Strict 2-Consecutive-Valid-Absence Anti-Flake State Machine)', () => {
  it('seeds baseline without spurious Added events and transitions active -> Pending 1/2 -> flake recovery -> Pending 1/2 -> Confirmed Removed', () => {
    const mockStorage = makeMemoryStorage();
    vi.stubGlobal('window', { localStorage: mockStorage });
    clearWatchlist();

    const base = VERIFIED_SNAPSHOT_RESULTS['figma.com'];
    const seeded = addToWatchlist('figma.com', base, 'Tier-1 strategic target');
    expect(seeded.entries).toHaveLength(1);
    expect(seeded.events).toHaveLength(0); // Initial baseline must NOT spam Added events!
    expect(isHostWatched('figma.com')).toBe(true);
    expect(mockStorage.getItem(WATCHLIST_STORAGE_KEY)).toBeTruthy();

    const withoutDrift: DomainScanResult = {
      ...base,
      checkedUtc: '2026-12-27T08:00:00.000Z',
      groupedSignals: base.groupedSignals.filter((s) => s.name !== 'Drift'),
    };

    // Valid Absence #1 => Pending Absence 1/2 (NOT Confirmed Removed yet!)
    const sweep1 = reconcileWatchlistScan('figma.com', withoutDrift);
    expect(sweep1.newEvents).toHaveLength(1);
    expect(sweep1.newEvents[0].kind).toBe('Pending Absence 1/2');
    expect(sweep1.newEvents[0].vendorName).toBe('Drift');
    expect(sweep1.state.entries[0].vendors['Drift'].state).toBe('pending-absence');
    expect(sweep1.state.entries[0].vendors['Drift'].consecutiveAbsences).toBe(1);

    // Flake recovery: Drift reappears on next valid scan => resets silently to active!
    const recovery = reconcileWatchlistScan('figma.com', {
      ...base,
      checkedUtc: '2026-12-27T09:00:00.000Z',
    });
    expect(recovery.newEvents).toHaveLength(0);
    expect(recovery.state.entries[0].vendors['Drift'].state).toBe('active');
    expect(recovery.state.entries[0].vendors['Drift'].consecutiveAbsences).toBe(0);

    // Real churn: 2 consecutive valid absences => Pending Absence 1/2 then Confirmed Removed!
    const miss1 = reconcileWatchlistScan('figma.com', {
      ...withoutDrift,
      checkedUtc: '2026-12-28T08:00:00.000Z',
    });
    expect(miss1.newEvents.map((e) => e.kind)).toEqual(['Pending Absence 1/2']);

    const miss2 = reconcileWatchlistScan('figma.com', {
      ...withoutDrift,
      checkedUtc: '2026-12-29T08:00:00.000Z',
    });
    expect(miss2.newEvents.map((e) => e.kind)).toEqual(['Confirmed Removed']);
    expect(miss2.state.entries[0].vendors['Drift'].state).toBe('confirmed-removed');
    expect(miss2.state.entries[0].vendors['Drift'].consecutiveAbsences).toBe(2);

    // 3rd consecutive absence MUST NOT emit duplicate Confirmed Removed event!
    const miss3 = reconcileWatchlistScan('figma.com', {
      ...withoutDrift,
      checkedUtc: '2026-12-30T08:00:00.000Z',
    });
    expect(miss3.newEvents).toHaveLength(0);

    // Re-adoption after Confirmed Removed emits Added!
    const readopt = reconcileWatchlistScan('figma.com', {
      ...base,
      checkedUtc: '2026-12-31T08:00:00.000Z',
    });
    expect(readopt.newEvents.map((e) => e.kind)).toEqual(['Added']);
    expect(readopt.state.entries[0].vendors['Drift'].state).toBe('active');

    vi.unstubAllGlobals();
  });

  it('ignores transient timeouts/Inconclusive scans and failed backing record types without incrementing absence counters', () => {
    const mockStorage = makeMemoryStorage();
    vi.stubGlobal('window', { localStorage: mockStorage });
    clearWatchlist();

    const base = VERIFIED_SNAPSHOT_RESULTS['stripe.com'];
    pinWatchlistHost('stripe.com', base);

    // 1. Host-level Inconclusive timeout => 0 events, 0 absence increments
    const timeoutRes: DomainScanResult = {
      ...base,
      status: 'Inconclusive',
      groupedSignals: [],
      failedSources: ['TXT', 'MX', 'NS'],
      checkedUtc: '2026-12-27T08:00:00.000Z',
    };
    const afterTimeout = reconcileWatchlistScan('stripe.com', timeoutRes);
    expect(afterTimeout.newEvents).toHaveLength(0);
    expect(afterTimeout.state.entries[0].vendors['Anthropic'].consecutiveAbsences).toBe(0);
    expect(afterTimeout.state.entries[0].vendors['Anthropic'].state).toBe('active');

    // 2. Partial match where TXT failed => TXT-backed Anthropic skipped, MX-backed Google Workspace still evaluated!
    const txtFailedPartial: DomainScanResult = {
      ...base,
      status: 'Partial match',
      failedSources: ['TXT'],
      groupedSignals: base.groupedSignals.filter((s) => !s.recordTypes.includes('TXT')),
      checkedUtc: '2026-12-27T09:00:00.000Z',
    };
    const afterPartial = reconcileWatchlistScan('stripe.com', txtFailedPartial);
    expect(afterPartial.newEvents.some((e) => e.vendorName === 'Anthropic')).toBe(false);
    expect(afterPartial.state.entries[0].vendors['Anthropic'].consecutiveAbsences).toBe(0);

    // 3. SUB-only vendor skipped when subProbed === false
    const entryWithSub = {
      ...loadWatchlistState().entries[0],
      subProbed: true,
      vendors: {
        ...loadWatchlistState().entries[0].vendors,
        Mintlify: {
          name: 'Mintlify',
          category: 'cloud' as const,
          recordTypes: ['SUB' as const],
          state: 'active' as const,
          consecutiveAbsences: 0,
          firstSeenUtc: '2026-12-26T00:00:00.000Z',
          lastSeenUtc: '2026-12-26T00:00:00.000Z',
          lastCheckedUtc: '2026-12-26T00:00:00.000Z',
          bestExcerpt: 'docs.stripe.com CNAME cname.mintlify-dns.com',
        },
      },
    };
    const subDiff = diffWatchlistSnapshots(entryWithSub, { ...base, subProbed: false });
    expect(subDiff.newEvents.some((e) => e.vendorName === 'Mintlify')).toBe(false);
    expect(subDiff.updatedEntry.vendors['Mintlify'].consecutiveAbsences).toBe(0);

    vi.unstubAllGlobals();
  });

  it('detects Auth Changed events, supports batch sweeps, acknowledgements, JSON import/export, and unpinning', () => {
    const mockStorage = makeMemoryStorage();
    vi.stubGlobal('window', { localStorage: mockStorage });
    clearWatchlist();

    addToWatchlist('figma.com', VERIFIED_SNAPSHOT_RESULTS['figma.com']);

    // DMARC upgrades from p=quarantine to p=reject + Okta added
    const upgraded: DomainScanResult = {
      ...VERIFIED_SNAPSHOT_RESULTS['figma.com'],
      checkedUtc: '2026-12-28T10:00:00.000Z',
      dmarcPolicy: 'p=reject',
      groupedSignals: [
        ...VERIFIED_SNAPSHOT_RESULTS['figma.com'].groupedSignals,
        {
          name: 'Okta',
          category: 'security',
          highestConfidence: 'high',
          recordTypes: ['TXT'],
          bestExcerpt: 'okta-verification=new999',
          matchCount: 1,
          excerpts: ['okta-verification=new999'],
          isSelfVerification: false,
          isPolicy: false,
        },
      ],
    };

    const batch = recordWatchlistSweep({ 'figma.com': upgraded });
    expect(batch.newEvents.some((e) => e.kind === 'Added' && e.vendorName === 'Okta')).toBe(true);
    expect(batch.newEvents.some((e) => e.kind === 'Auth Changed' && e.before === 'p=quarantine' && e.after === 'p=reject')).toBe(true);

    // Acknowledge single & all events
    const firstId = batch.newEvents[0].id;
    const afterAckOne = acknowledgeDriftEvent(firstId);
    expect(afterAckOne.events.find((e) => e.id === firstId)?.acknowledged).toBe(true);
    const afterAckAll = acknowledgeAllDriftEvents();
    expect(afterAckAll.events.every((e) => e.acknowledged)).toBe(true);

    // Export -> clear -> import round-trip
    const exported = exportWatchlistJson();
    clearWatchlist();
    expect(loadWatchlistState().entries).toHaveLength(0);

    const imported = importWatchlistJson(exported);
    expect(imported.error).toBeNull();
    expect(imported.imported).toBe(1);
    expect(reconcileWatchlistBatch({}).state.entries).toHaveLength(1);

    // Unpin removes host
    const afterUnpin = unpinWatchlistHost('figma.com');
    expect(afterUnpin.entries).toHaveLength(0);
    expect(isHostWatched('figma.com')).toBe(false);
    expect(removeFromWatchlist('figma.com').entries).toHaveLength(0);

    vi.unstubAllGlobals();
  });
});

describe('v3 CSV Clay Export & Topology Blind-Spot Metadata', () => {
  it('enriches buildClayExportCsv with SPF lookups, CAA issuers, Blind-Spot %, Est. SaaS Floor, and ICP Fit columns', () => {
    const sheet = parseCsvText(sampleAccountsCsv(), 'crm-v3.csv');
    const map = new Map<string, DomainScanResult>(Object.entries(VERIFIED_SNAPSHOT_RESULTS));
    const clayCsv = buildClayExportCsv(sheet, map, getPlaybookById('ai-governance-devsecops'));

    expect(clayCsv.startsWith('\uFEFFRow,')).toBe(true);
    expect(clayCsv).toContain('SPF Lookups');
    expect(clayCsv).toContain('CAA Issuers');
    expect(clayCsv).toContain('Extension Blind-Spot %');
    expect(clayCsv).toContain('Est. SaaS Floor (USD)');
    expect(clayCsv).toContain('ICP Fit Score');
    expect(clayCsv).toContain('DigiCert');
    expect(clayCsv).toContain('Hot');
  });

  it('attaches extensionVisible metadata onto topology vendor nodes for Blind-Spot Only canvas lens', () => {
    const graph = buildTopologyGraph(Object.values(VERIFIED_SNAPSHOT_RESULTS));
    const vendorNodes = graph.nodes.filter((n) => n.kind === 'vendor');
    expect(vendorNodes.length).toBeGreaterThan(20);
    for (const node of vendorNodes) {
      expect(node.extensionVisible === false || node.extensionVisible === 'partial').toBe(true);
    }
    expect(vendorNodes.find((n) => n.label === 'Anthropic')?.extensionVisible).toBe(false);
    expect(vendorNodes.find((n) => n.label === 'Cloudflare')?.extensionVisible).toBe('partial');
  });

  it('surfaces SPF lookup gaps and Extension Blind-Spot % in stackCompare displacement angles and markdown', () => {
    const cmp = compareAccounts(
      VERIFIED_SNAPSHOT_RESULTS['stripe.com'],
      VERIFIED_SNAPSHOT_RESULTS['vercel.com']
    );
    expect(cmp.markdown).toContain('Extension Blind-Spot:');
    expect(cmp.displacementAngles.some((a) => a.kind === 'auth-gap' && a.evidence.includes('SPF'))).toBe(true);
    expect(cmp.markdown).not.toContain('\u2192');
  });

  it('recognizes v3 SEG/Edge/Dev vendors in maturityScoring and penalizes SPF PermError overflow', () => {
    const overflowSpf =
      'v=spf1 include:a1.ex include:a2.ex include:a3.ex include:a4.ex include:a5.ex include:a6.ex include:a7.ex include:a8.ex include:a9.ex include:a10.ex include:a11.ex -all';
    const baseRes: DomainScanResult = {
      host: 'sec-v3.example',
      normalizedHost: 'sec-v3.example',
      status: 'Match',
      latencyMs: 38,
      resolverUsed: 'dns.google',
      dmarcPolicy: 'p=reject',
      hasSpf: true,
      groupedSignals: [
        {
          name: 'Barracuda Email Security',
          category: 'security',
          highestConfidence: 'high',
          recordTypes: ['MX'],
          bestExcerpt: 'd1.ess.barracudanetworks.com',
          matchCount: 1,
          excerpts: ['d1.ess.barracudanetworks.com'],
          isSelfVerification: false,
          isPolicy: false,
        },
        {
          name: 'IBM NS1',
          category: 'cloud',
          highestConfidence: 'high',
          recordTypes: ['NS'],
          bestExcerpt: 'dns1.p01.nsone.net',
          matchCount: 1,
          excerpts: ['dns1.p01.nsone.net'],
          isSelfVerification: false,
          isPolicy: false,
        },
        {
          name: 'DMARC p=reject',
          category: 'auth',
          highestConfidence: 'high',
          recordTypes: ['_dmarc TXT'],
          bestExcerpt: 'v=DMARC1; p=reject; pct=100; rua=mailto:d@sec-v3.example',
          matchCount: 1,
          excerpts: ['v=DMARC1; p=reject; pct=100; rua=mailto:d@sec-v3.example'],
          isSelfVerification: false,
          isPolicy: true,
        },
        {
          name: 'SPF',
          category: 'auth',
          highestConfidence: 'medium',
          recordTypes: ['TXT'],
          bestExcerpt: overflowSpf,
          matchCount: 1,
          excerpts: [overflowSpf],
          isSelfVerification: false,
          isPolicy: true,
        },
      ],
      rawSignals: [
        {
          name: 'SPF',
          category: 'auth',
          type: 'TXT',
          confidence: 'medium',
          excerpt: overflowSpf,
        },
      ],
      failedSources: [],
      checkedUtc: '2026-12-26T08:00:00.000Z',
    };

    const card = computeMaturityScorecard(baseRes);
    // Barracuda SEG (+10) & IBM NS1 edge (+15) recognized; SPF overflow deducts 5 pts from 100 -> 95
    expect(card.emailAuthScore).toBe(95);
    expect(card.proofItems.some((p) => p.id === 'auth-seg' && p.matched)).toBe(true);
    expect(card.proofItems.some((p) => p.id === 'sec-edge-dns' && p.matched)).toBe(true);
    expect(card.proofItems.some((p) => p.id === 'auth-spf' && p.label.includes('PermError'))).toBe(true);
  });

  it('renders custom playbook ICP Fit & Blind-Spot % cleanly on 16:9 and 9:16 brief plates across Carbon and Drafting themes', () => {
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
      createRadialGradient: vi.fn(),
    };
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx }),
    });

    const pb = getPlaybookById('legacy-support-crm-ripout');
    renderAccountBriefCanvas(VERIFIED_SNAPSHOT_RESULTS['vercel.com'], '16:9', 'obsidian', pb);
    renderAccountBriefCanvas(VERIFIED_SNAPSHOT_RESULTS['vercel.com'], '9:16', 'daylight', pb);

    const texts = fillTextSpy.mock.calls.map((c) => String(c[0]));
    expect(texts.some((t) => t.includes('SPF 8/10 WARNING'))).toBe(true);
    expect(texts.some((t) => t.includes('Legacy CRM/Support'))).toBe(true);
    expect(texts.every((t) => !t.includes('\u2192'))).toBe(true);

    vi.unstubAllGlobals();
  });
});

describe('HLO-787 duplicate CSV header protection', () => {
  it('rejects duplicate Account ID header identically in parseCsvText and parseUploadedFile', async () => {
    const csv = 'Account ID,Domain,Account ID\nA01,example.com,P99\n';
    const textSheet = parseCsvText(csv, 'dup.csv');
    const file = new File([csv], 'dup.csv', { type: 'text/csv' });
    const fileSheet = await parseUploadedFile(file);

    expect(textSheet.error).toBeTruthy();
    expect(fileSheet.error).toBe(textSheet.error);
    expect(textSheet.error).toContain('"Account ID"');
    expect(textSheet.error).toContain('columns 1 and 3');
    expect(textSheet.error?.toLowerCase()).toContain('rename');
    expect(textSheet.error?.toLowerCase()).toContain('re-select');

    for (const s of [textSheet, fileSheet]) {
      expect(s.headers).toEqual([]);
      expect(s.rows).toEqual([]);
      expect(s.uniqueHosts).toEqual([]);
      expect(s.totalRows).toBe(0);
    }
  });

  it('rejects whitespace-padded duplicate headers identically across text and file parsing', async () => {
    const csv = 'Account ID,Domain, Account ID \nA01,example.com,P99\n';
    const textSheet = parseCsvText(csv, 'dup-space.csv');
    const fileSheet = await parseUploadedFile(new File([csv], 'dup-space.csv', { type: 'text/csv' }));

    expect(textSheet.error).toBeTruthy();
    expect(fileSheet.error).toBe(textSheet.error);
    expect(textSheet.error).toContain('"Account ID"');
    expect(textSheet.error).toContain('columns 1 and 3');
  });

  it('rejects UTF-8 BOM-prefixed duplicate headers identically across text and file parsing', async () => {
    const csv = '\uFEFFAccount ID,Domain,Account ID\nA01,example.com,P99\n';
    const textSheet = parseCsvText(csv, 'dup-bom.csv');
    const fileSheet = await parseUploadedFile(new File([csv], 'dup-bom.csv', { type: 'text/csv' }));

    expect(textSheet.error).toBeTruthy();
    expect(fileSheet.error).toBe(textSheet.error);
    expect(textSheet.error).toContain('"Account ID"');
    expect(textSheet.error).toContain('columns 1 and 3');
  });

  it('rejects duplicate Domain headers and multiple conflicting header groups', async () => {
    const dupDomain = 'Account ID,Domain,Domain\nA01,example.com,other.com\n';
    const dupDomainSheet = parseCsvText(dupDomain, 'dup-domain.csv');
    const dupDomainFile = await parseUploadedFile(new File([dupDomain], 'dup-domain.csv', { type: 'text/csv' }));
    expect(dupDomainSheet.error).toBeTruthy();
    expect(dupDomainFile.error).toBe(dupDomainSheet.error);
    expect(dupDomainSheet.error).toContain('"Domain"');
    expect(dupDomainSheet.error).toContain('columns 2 and 3');

    const multi = 'Account ID,Domain,Account ID,Domain\nA01,example.com,P99,other.com\n';
    const multiSheet = parseCsvText(multi, 'multi.csv');
    expect(multiSheet.error).toContain('"Account ID" (columns 1 and 3)');
    expect(multiSheet.error).toContain('"Domain" (columns 2 and 4)');

    const conflicts = findDuplicateCsvHeaders(['A', 'B', 'A', 'A']);
    expect(conflicts).toEqual([{ name: 'A', columns: [1, 3, 4] }]);
    expect(formatDuplicateHeaderError(conflicts)).toContain('columns 1, 3, and 4');
  });

  it('accepts renamed Parent ID header and preserves A01/P99 in export without overwriting', async () => {
    const csv = 'Account ID,Domain,Parent ID\nA01,example.com,P99\n';
    const textSheet = parseCsvText(csv, 'fixed.csv');
    const fileSheet = await parseUploadedFile(new File([csv], 'fixed.csv', { type: 'text/csv' }));

    for (const sheet of [textSheet, fileSheet]) {
      expect(sheet.error).toBeNull();
      expect(sheet.headers).toEqual(['Account ID', 'Domain', 'Parent ID']);
      expect(sheet.rows[0].extraColumns['Account ID']).toBe('A01');
      expect(sheet.rows[0].extraColumns['Parent ID']).toBe('P99');

      const exported = buildExportCsv(sheet, new Map(), { includeBom: false });
      const lines = exported.split('\r\n');
      expect(lines[0]).toContain('Account ID,Parent ID');
      expect(lines[1]).toContain(',A01,P99,');
    }
  });

  it('allows legitimate shared domains, quoted commas, and custom columns in original row order', async () => {
    const csv = [
      'Account ID,Domain,Company Name,Region',
      'A01,stripe.com,"Acme, Inc.",West',
      'A02,stripe.com,"Acme EMEA, Ltd.",East',
      'B07,linear.app,"Linear, Orbit",North',
    ].join('\n');
    const sheet = await parseUploadedFile(new File([csv], 'crm-shared.csv', { type: 'text/csv' }));

    expect(sheet.error).toBeNull();
    expect(sheet.totalRows).toBe(3);
    expect(sheet.uniqueHosts).toEqual(['stripe.com', 'linear.app']);
    expect(sheet.duplicateRows).toBe(1);
    expect(sheet.rows.map((r) => r.extraColumns['Account ID'])).toEqual(['A01', 'A02', 'B07']);
    expect(sheet.rows[0].extraColumns['Company Name']).toBe('Acme, Inc.');
    expect(sheet.rows[1].extraColumns['Company Name']).toBe('Acme EMEA, Ltd.');

    const exported = buildExportCsv(sheet, new Map(), { includeBom: false });
    const lines = exported.split('\r\n');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toContain('A01,"Acme, Inc.",West');
    expect(lines[2]).toContain('A02,"Acme EMEA, Ltd.",East');
    expect(lines[3]).toContain('B07,"Linear, Orbit",North');
  });
});
