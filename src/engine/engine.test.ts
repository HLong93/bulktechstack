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
  extractDmarcPolicy,
  getDetectedVendors,
  groupAndRankSignals,
  identifySignalsInRecord,
  isValidDomain,
  normalizeDomain,
  scanDomain,
} from './domainSignals';
import {
  UNSUPPORTED_FILE_ERROR,
  buildExportCsv,
  detectDomainColumn,
  hasBinaryOrPdfSignature,
  parseCsvText,
  parseDomainListText,
  parseUploadedFile,
  sampleAccountsCsv,
} from './csvParser';
import { PRESET_BATCHES, getPresetById } from './presets';
import { formatHumanUtcDate, generateOutreachDossier } from './outreachTemplates';
import type { DomainScanResult, RawSignal } from './types';

afterEach(() => {
  vi.restoreAllMocks();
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

describe('domainSignals', () => {
  it('normalizes and validates domains properly', () => {
    expect(normalizeDomain('https://www.Stripe.com/pricing?x=1')).toBe('stripe.com');
    expect(normalizeDomain('user@Linear.app.')).toBe('linear.app');
    expect(isValidDomain('stripe.com')).toBe(true);
    expect(isValidDomain('not a domain')).toBe(false);
    expect(isValidDomain('127.0.0.1')).toBe(false);
    expect(isValidDomain('localhost')).toBe(false);
  });

  it('extracts DMARC policy accurately', () => {
    expect(extractDmarcPolicy(['"v=DMARC1; p=reject; rua=mailto:d@e.com"']).policy).toBe('p=reject');
    expect(extractDmarcPolicy(['v=DMARC1; p=quarantine; pct=100']).policy).toBe('p=quarantine');
    expect(extractDmarcPolicy(['v=DMARC1; p=none']).policy).toBe('p=none');
    expect(extractDmarcPolicy(['not-a-dmarc-record']).policy).toBeNull();
  });

  it('suppresses self-domain hits unless explicit verification token', () => {
    const selfTxt = identifySignalsInRecord('stripe.com', 'TXT', 'v=spf1 include:stripe.com ~all');
    expect(selfTxt.some((h) => h.name === 'Stripe')).toBe(false);
    expect(selfTxt.some((h) => h.name === 'SPF')).toBe(true);

    const explicitTxt = identifySignalsInRecord(
      'stripe.com',
      'TXT',
      'stripe-verification=abc123456'
    );
    expect(explicitTxt.some((h) => h.name === 'Stripe' && h.confidence === 'high')).toBe(true);
  });

  it('groups deduplicated signals and ranks ai -> crm -> security -> cloud -> workspace -> self-verify -> auth', () => {
    const raw: RawSignal[] = [
      { name: 'SPF', category: 'auth', type: 'TXT', confidence: 'medium', excerpt: 'v=spf1 ...' },
      { name: 'DMARC p=reject', category: 'auth', type: '_dmarc TXT', confidence: 'high', excerpt: 'v=DMARC1; p=reject' },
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

  it('falls back to cloudflare-dns.com when dns.google rejects', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('dns.google')) {
        throw new Error('primary timeout');
      }
      const parsed = new URL(url);
      const qname = parsed.searchParams.get('name') ?? '';
      const qtype = parsed.searchParams.get('type') ?? 'TXT';
      const codeMap: Record<string, number> = { MX: 15, CNAME: 5, TXT: 16, NS: 2 };
      const answers =
        qname.startsWith('_dmarc.') && qtype === 'TXT'
          ? [{ name: qname, type: 16, data: '"v=DMARC1; p=reject"' }]
          : qtype === 'TXT'
            ? [{ name: qname, type: 16, data: '"openai-domain-verification=dv-test"' }]
            : [];
      return new Response(
        JSON.stringify({
          Status: 0,
          TC: false,
          Question: [{ name: qname, type: codeMap[qtype] }],
          Answer: answers,
        }),
        { status: 200, headers: { 'Content-Type': 'application/dns-json' } }
      );
    });

    const result = await scanDomain('acme.io');
    expect(fetchMock).toHaveBeenCalled();
    expect(result.status).toBe('Match');
    expect(result.resolverUsed).toBe('cloudflare-dns.com');
    expect(result.dmarcPolicy).toBe('p=reject');
    expect(result.groupedSignals.some((s) => s.name === 'OpenAI')).toBe(true);
  });
});

describe('csvParser', () => {
  it('auto-detects domain column and tracks duplicates and invalid rows', () => {
    const csv = [
      'Account ID,Company,Website,Owner',
      'A21,Stripe Core,stripe.com,Maya',
      'B09,Bad Co,not-a-domain,Sam',
      'C14,Stripe Dup,https://www.stripe.com/home,Jordan',
    ].join('\n');

    const sheet = parseCsvText(csv, 'accounts.csv');
    expect(sheet.error).toBeNull();
    expect(sheet.domainColumn).toBe('Website');
    expect(sheet.totalRows).toBe(3);
    expect(sheet.uniqueHosts).toEqual(['stripe.com']);
    expect(sheet.duplicateRows).toBe(1);
    expect(sheet.invalidRows).toBe(1);
    expect(sheet.rows[2].isDuplicate).toBe(true);
    expect(sheet.rows[0].extraColumns['Account ID']).toBe('A21');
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
      arrayBuffer: async () => pdfBytes.buffer,
    } as unknown as File;
    const uploaded = await parseUploadedFile(fakeFile);
    expect(uploaded.error).toBe(UNSUPPORTED_FILE_ERROR);
  });

  it('rejects inconsistent column counts', () => {
    const bad = 'Domain,Company\nstripe.com,Stripe,ExtraColumn\n';
    expect(parseCsvText(bad).error).toBe(UNSUPPORTED_FILE_ERROR);
  });

  it('builds UTF-8 BOM-safe export CSV starting with Row,', () => {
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

describe('outreachTemplates', () => {
  it('formats human-readable UTC dates and emits zero raw ISO T..Z strings or verification jargon', () => {
    const iso = '2026-12-26T08:34:35.123Z';
    expect(formatHumanUtcDate(iso)).toBe('Dec 26, 2026 UTC');

    const result: DomainScanResult = {
      host: 'linear.app',
      normalizedHost: 'linear.app',
      status: 'Match',
      latencyMs: 92,
      resolverUsed: 'dns.google',
      dmarcPolicy: 'p=reject',
      hasSpf: true,
      groupedSignals: [
        {
          name: 'Anthropic',
          category: 'ai',
          highestConfidence: 'high',
          recordTypes: ['TXT'],
          bestExcerpt: 'anthropic-domain-verification=xyz',
          matchCount: 1,
          excerpts: ['anthropic-domain-verification=xyz'],
          isSelfVerification: false,
          isPolicy: false,
        },
        {
          name: 'HubSpot',
          category: 'crm',
          highestConfidence: 'high',
          recordTypes: ['TXT'],
          bestExcerpt: 'hs-domain-verification=123',
          matchCount: 1,
          excerpts: ['hs-domain-verification=123'],
          isSelfVerification: false,
          isPolicy: false,
        },
      ],
      rawSignals: [],
      failedSources: [],
      checkedUtc: iso,
    };

    const dossier = generateOutreachDossier(result);
    const isoRegex = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/;
    expect(isoRegex.test(dossier.crmNote)).toBe(false);
    expect(isoRegex.test(dossier.markdown)).toBe(false);
    expect(isoRegex.test(dossier.emailBody)).toBe(false);
    expect(dossier.crmNote).toContain('Dec 26, 2026 UTC');
    expect(dossier.emailBody.split('\n')).toHaveLength(2);
    expect(/verification|txt record|dns/i.test(dossier.emailBody)).toBe(false);
  });

  it('keeps vendor counts consistent via getDetectedVendors (includes self-verify, excludes SPF/DMARC)', () => {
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
    // Cold email stays anchored on OpenAI, never creepy ownership verification token
    expect(dossier.emailSubject).toContain('OpenAI');
    expect(/google site verification/i.test(dossier.emailBody)).toBe(false);
  });
});
