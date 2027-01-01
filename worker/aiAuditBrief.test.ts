import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  handleAiAuditBrief,
  resetAiAuditRateLimiter,
  type AiAuditBriefResponse,
  type AiAuditDomainInput,
} from './aiAuditBrief';
import worker from './index';

const ORIGIN = 'https://bulktechstack.com';

const SAMPLE_DOMAINS: AiAuditDomainInput[] = [
  {
    host: 'stripe.com',
    vendors: ['Anthropic', 'Cursor', 'OpenAI', 'Google Workspace', 'AWS Route 53', 'Cloudflare', 'DocuSign'],
    dmarcPolicy: 'p=reject',
    hasSpf: true,
    spfLookupCount: 3,
    spfStatus: 'safe',
    caaIssuers: ['Amazon Trust Services', 'DigiCert'],
    blindSpotPct: 86,
    maturityComposite: 91,
  },
  {
    host: 'vercel.com',
    vendors: ['Anthropic', 'Cursor', 'Salesforce', 'Adobe Marketo', 'SendGrid', 'Postmark'],
    dmarcPolicy: 'p=quarantine',
    hasSpf: true,
    spfLookupCount: 8,
    spfStatus: 'warning',
    caaIssuers: ['Sectigo', "Let's Encrypt"],
    blindSpotPct: 80,
    maturityComposite: 74,
  },
];

function makePost(
  body: unknown,
  headers: Record<string, string> = {},
  method = 'POST'
): Request {
  return new Request(`${ORIGIN}/api/ai-audit-brief`, {
    method,
    headers: {
      origin: ORIGIN,
      'content-type': 'application/json',
      ...headers,
    },
    body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
}

beforeEach(() => {
  resetAiAuditRateLimiter();
});

describe('POST /api/ai-audit-brief', () => {
  it('returns deterministic executive brief when no LLM key is configured, with private no-store security headers', async () => {
    const res = await handleAiAuditBrief(
      makePost({
        domains: SAMPLE_DOMAINS,
        persona: 'revops',
        goal: 'Prioritize enterprise AI adopters with outbound deliverability gaps',
      }),
      {}
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');

    const data = (await res.json()) as AiAuditBriefResponse;
    expect(data.mode).toBe('deterministic');
    expect(data.persona).toBe('revops');
    expect(data.domainCount).toBe(2);
    expect(data.privacyGuarantee).toMatch(/Zero-PII/i);
    expect(data.executiveSummary.stackHealthScore).toBeGreaterThanOrEqual(0);
    expect(data.executiveSummary.stackHealthScore).toBeLessThanOrEqual(100);
    expect(data.executiveSummary.extensionBlindSpotEdge).toMatch(/83%|DNS/);
    expect(data.securityGapCard.discoveryQuestions).toHaveLength(2);
    expect(data.securityGapCard.spfRisk).toContain('vercel.com');
    expect(data.pitchAngles).toHaveLength(3);
    for (const angle of data.pitchAngles) {
      expect(angle.evidenceCited.length).toBeGreaterThan(0);
      expect(angle.angleCopy.length).toBeGreaterThan(20);
      expect(angle.talkTrack.length).toBeGreaterThan(20);
    }
    expect(data.outreachPack.coldEmail.wordCount).toBeLessThanOrEqual(85);
    expect(data.outreachPack.linkedinDm.charCount).toBeLessThanOrEqual(280);
    expect(data.outreachPack.linkedinDm.body.length).toBeLessThanOrEqual(280);
    expect(data.outreachPack.preCallBrief.length).toBeGreaterThanOrEqual(4);

    // Host-faithful attribution check: vercel.com talk track must cite vercel.com vendors, not stripe-only vendors
    expect(data.pitchAngles[0].talkTrack).toContain('vercel.com');
    expect(data.pitchAngles[0].talkTrack).toContain('Salesforce');
    expect(data.pitchAngles[0].talkTrack).not.toContain('Qualtrics');
  });

  it('uses pluggable OpenAI-compatible LLM when configured and validates strict JSON output', async () => {
    const llmPayload = {
      executiveSummary: {
        headline: 'Vercel 8/10 SPF caution and p=quarantine create an immediate CISO wedge',
        stackHealthScore: 81,
        extensionBlindSpotEdge: '83% of verified vendors (Anthropic, Cursor, Salesforce) live only in DNS records.',
        topRiskLevel: 'Elevated',
      },
      securityGapCard: {
        dmarcRisk: 'vercel.com sits at p=quarantine while stripe.com enforces p=reject.',
        spfRisk: 'vercel.com uses 8/10 direct RFC 7208 lookups and risks PermError on nested includes.',
        urgentFinding: 'vercel.com SPF budget is 2 hops from PermError failure.',
        discoveryQuestions: [
          'Who owns SPF flattening on vercel.com before adding another GTM sender?',
          'What prevents moving vercel.com from DMARC p=quarantine to p=reject?',
        ],
      },
      pitchAngles: [
        {
          title: 'Eliminate SPF PermError risk on vercel.com',
          personaFit: 'CISO / Security · Email Auth',
          evidenceCited: ['vercel.com · SPF 8/10 (warning)', 'vercel.com · _dmarc p=quarantine'],
          angleCopy: 'Direct RFC 7208 evidence gives security teams an undeniable reason to respond.',
          talkTrack: 'We noticed vercel.com is at 8/10 SPF lookups alongside p=quarantine.',
        },
        {
          title: 'Govern verified AI workspaces across stripe.com and vercel.com',
          personaFit: 'Head of Security · AI Governance',
          evidenceCited: ['stripe.com · TXT Anthropic, Cursor, OpenAI', 'vercel.com · TXT Anthropic, Cursor'],
          angleCopy: 'Public TXT tokens confirm enterprise AI deployments invisible to extensions.',
          talkTrack: 'Both domains verify Anthropic and Cursor in DNS TXT — how are access reviews automated?',
        },
        {
          title: 'Benchmark PKI CAA issuer controls across peers',
          personaFit: 'Security Architecture · PKI',
          evidenceCited: ['stripe.com · CAA DigiCert, Amazon Trust Services', 'vercel.com · CAA Sectigo'],
          angleCopy: 'Contrasting CAA authorities surfaces TLS governance priorities quickly.',
          talkTrack: 'Are you consolidating certificate issuance policies across production domains this half?',
        },
      ],
      outreachPack: {
        coldEmail: {
          subject: 'Vercel SPF 8/10 and DMARC quarantine review',
          body: 'Public DNS on vercel.com shows 8/10 direct SPF lookups alongside DMARC p=quarantine and verified Anthropic and Cursor tokens.\n\nHappy to share the 1-page RFC 7208 breakdown before another sender trips PermError?',
        },
        linkedinDm: {
          body: 'Hi — noticed vercel.com sits at 8/10 SPF lookups with DMARC p=quarantine while verifying Anthropic and Cursor in DNS. Worth sharing a concise 1-page DNS audit breakdown?',
        },
        preCallBrief: [
          'Lead with vercel.com SPF 8/10 caution and p=quarantine gap.',
          'Contrast against stripe.com strict p=reject and 3/10 SPF baseline.',
          'Explore AI workspace governance for Anthropic and Cursor TXT verifications.',
          'Confirm CAA certificate automation ownership.',
        ],
      },
    };

    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(llmPayload) } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'security' }),
      {
        DEEPSEEK_API_KEY: 'sk-test-deepseek',
        AI_MODEL: 'deepseek-chat',
      },
      mockFetch as unknown as typeof fetch
    );

    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(calledUrl).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(String((calledInit.headers as Record<string, string>).Authorization)).toBe('Bearer sk-test-deepseek');

    const data = (await res.json()) as AiAuditBriefResponse;
    expect(data.mode).toBe('ai');
    expect(data.executiveSummary.headline).toContain('Vercel 8/10 SPF');
    expect(data.outreachPack.coldEmail.wordCount).toBeLessThanOrEqual(85);
    expect(data.outreachPack.linkedinDm.charCount).toBeLessThanOrEqual(280);
  });

  it('falls back cleanly to deterministic mode when LLM returns malformed JSON or HTTP 500', async () => {
    const brokenFetch = vi.fn(async () => new Response('upstream failure', { status: 502 }));
    const res = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'engineering' }),
      { AI_API_KEY: 'sk-test', AI_BASE_URL: 'https://llm.example.test/v1' },
      brokenFetch as unknown as typeof fetch
    );

    expect(res.status).toBe(200);
    const data = (await res.json()) as AiAuditBriefResponse;
    expect(data.mode).toBe('deterministic');
    expect(data.persona).toBe('engineering');
    expect(data.pitchAngles).toHaveLength(3);
  });

  it('rejects PII/CRM fields and email hosts with 400 PII_REJECTED, and strips incidental PII from goal and vendors', async () => {
    // 1. Reject CRM Account ID field on domain object
    const crmRes = await handleAiAuditBrief(
      makePost({
        domains: [{ ...SAMPLE_DOMAINS[0], accountId: '001Dn000003AbCdE' }],
        persona: 'revops',
      }),
      {}
    );
    expect(crmRes.status).toBe(400);
    expect((await crmRes.json()) as { error: string }).toMatchObject({ error: 'PII_REJECTED' });

    // 2. Reject top-level email / owner field
    const emailFieldRes = await handleAiAuditBrief(
      makePost({
        domains: SAMPLE_DOMAINS,
        persona: 'revops',
        email: 'maya@stripe.com',
      }),
      {}
    );
    expect(emailFieldRes.status).toBe(400);
    expect((await emailFieldRes.json()) as { error: string }).toMatchObject({ error: 'PII_REJECTED' });

    // 3. Reject email address in host field
    const hostEmailRes = await handleAiAuditBrief(
      makePost({
        domains: [{ ...SAMPLE_DOMAINS[0], host: 'ceo@stripe.com' }],
        persona: 'security',
      }),
      {}
    );
    expect(hostEmailRes.status).toBe(400);
    expect((await hostEmailRes.json()) as { error: string }).toMatchObject({ error: 'PII_REJECTED' });

    // 4. Strip incidental email, phone, CRM ID, and personal name from free-text goal & vendors
    const strippedRes = await handleAiAuditBrief(
      makePost({
        domains: [
          {
            ...SAMPLE_DOMAINS[0],
            vendors: ['Anthropic', 'alice@example.com', 'acct_998877', 'Cloudflare'],
          },
        ],
        persona: 'revops',
        goal: 'Pitch to Sarah Jenkins at sarah.jenkins@acme.io or 415-555-0192 for Account ID: 001Dn000003AbCdE on DMARC hardening',
      }),
      {}
    );
    expect(strippedRes.status).toBe(200);
    const bodyText = await strippedRes.text();
    const parsed = JSON.parse(bodyText) as AiAuditBriefResponse;
    expect(parsed.strippedPiiCount).toBeGreaterThanOrEqual(5);
    expect(bodyText).not.toContain('sarah.jenkins@acme.io');
    expect(bodyText).not.toContain('Sarah Jenkins');
    expect(bodyText).not.toContain('415-555-0192');
    expect(bodyText).not.toContain('001Dn000003AbCdE');
    expect(bodyText).not.toContain('alice@example.com');
    expect(bodyText).not.toContain('acct_998877');
  });

  it('enforces method guard, same-origin check, max 10 domains, 24KB payload cap, and rate limiting', async () => {
    // Method guard via main Worker router
    const env = {
      ASSETS: { fetch: vi.fn(async () => new Response('ok')) },
      DB: { prepare: vi.fn() },
    };
    const getRes = await worker.fetch(makePost(null, {}, 'GET'), env as never);
    expect(getRes.status).toBe(405);
    expect(getRes.headers.get('allow')).toBe('POST');
    expect(getRes.headers.get('cache-control')).toBe('private, no-store');

    // Cross-origin rejection
    const corsRes = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }, { origin: 'https://evil.example' }),
      {}
    );
    expect(corsRes.status).toBe(403);
    expect((await corsRes.json()) as { error: string }).toMatchObject({ error: 'INVALID_ORIGIN' });

    // > 10 domains rejection
    const elevenDomains = Array.from({ length: 11 }, (_, idx) => ({
      ...SAMPLE_DOMAINS[0],
      host: `acct-${idx}.example.com`,
    }));
    const tooManyRes = await handleAiAuditBrief(
      makePost({ domains: elevenDomains, persona: 'revops' }),
      {}
    );
    expect(tooManyRes.status).toBe(400);
    expect((await tooManyRes.json()) as { error: string }).toMatchObject({ error: 'TOO_MANY_DOMAINS' });

    // > 24KB payload rejection
    const hugeBody = JSON.stringify({
      domains: SAMPLE_DOMAINS,
      persona: 'revops',
      goal: 'x'.repeat(25_000),
    });
    const bigRes = await handleAiAuditBrief(makePost(hugeBody), {});
    expect(bigRes.status).toBe(413);
    expect((await bigRes.json()) as { error: string }).toMatchObject({ error: 'PAYLOAD_TOO_LARGE' });

    // In-memory rate limit (20 allowed per IP, 21st returns 429)
    for (let i = 0; i < 20; i++) {
      const ok = await handleAiAuditBrief(
        makePost({ domains: [SAMPLE_DOMAINS[0]], persona: 'revops' }, { 'cf-connecting-ip': '203.0.113.42' }),
        {}
      );
      expect(ok.status).toBe(200);
    }
    const limited = await handleAiAuditBrief(
      makePost({ domains: [SAMPLE_DOMAINS[0]], persona: 'revops' }, { 'cf-connecting-ip': '203.0.113.42' }),
      {}
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBeTruthy();
  });
});
