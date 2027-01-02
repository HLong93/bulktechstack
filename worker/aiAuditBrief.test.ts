import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AI_AUDIT_SYSTEM_PROMPT_V2,
  AI_FALLBACK_REASON_HEADER,
  BANNED_AI_WORDS_RE,
  FALLBACK_ATTEMPT_TIMEOUT_MS,
  LLM_MAX_TOKENS,
  PRIMARY_ATTEMPT_TIMEOUT_MS,
  TOTAL_LLM_BUDGET_MS,
  WORKERS_AI_LLAMA_MODEL,
  WORKERS_AI_MISTRAL_MODEL,
  extractJsonObject,
  extractUpstreamLlmPayload,
  handleAiAuditBrief,
  resetAiAuditRateLimiter,
  resolveLlmConfig,
  sanitizeFreeTextPii,
  sanitizeSoftB2bWords,
  trimAtWordBoundary,
  validateAndNormalizeLlmBriefWithReason,
  type AiAuditBriefResponse,
  type AiAuditDomainInput,
} from './aiAuditBrief';
import { formatAuditBriefMarkdown, SAMPLE_AUDIT_PRESETS } from '../src/lib/aiAuditBrief';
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

  it('P0: Worker independently scrubs "Contact Avery Example about DMARC", contact/ALL-CAPS prefixes, and natural sentences before mock LLM call while preserving DMARC', async () => {
    const aiDevtools = SAMPLE_AUDIT_PRESETS.find((p) => p.id === 'ai-devtools')!;
    const syntheticGoals = [
      'Contact Avery Example about DMARC',
      'contact Avery Example about DMARC',
      'CONTACT: Avery Example about DMARC',
      'CONTACT AVERY EXAMPLE ABOUT DMARC',
      'ATTN: Avery Example — DMARC and SPF review',
      'TO: Avery Example on DMARC enforcement',
      'Follow up with Avery Example about DMARC',
      'Reach out to Avery Example regarding DMARC',
      'Avery Example asked about DMARC hardening',
      "Avery Example's team needs DMARC enforcement",
      'Avery Example (CISO) cares about DMARC',
      'Contacted Avery Example about DMARC and SPF',
      "Contact Avery O'Connor about DMARC",
      'Contact Mary-Jane Example about DMARC',
    ];

    for (const rawGoal of syntheticGoals) {
      const llmInputs: string[] = [];
      const mockLlmFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const reqBody = String(init?.body ?? '');
        llmInputs.push(reqBody);
        const parsedOuter = JSON.parse(reqBody) as {
          messages: Array<{ role: string; content: string }>;
        };
        const userMsg = JSON.parse(parsedOuter.messages[1].content) as { campaignGoal?: string };
        const goalEcho = userMsg.campaignGoal ?? 'DMARC hardening';
        const llmJson = {
          executiveSummary: {
            headline: `Security audit aligned with ${goalEcho}`,
            stackHealthScore: 78,
            extensionBlindSpotEdge: '85% of DNS stack signals stay invisible to browser extensions.',
            topRiskLevel: 'Elevated',
          },
          securityGapCard: {
            dmarcRisk: 'vectorpipe.dev runs monitor-only p=none while peers enforce p=reject.',
            spfRisk: 'vectorpipe.dev uses 9/10 direct SPF lookups near the RFC 7208 cap.',
            urgentFinding: `Close DMARC gap (${goalEcho}).`,
            discoveryQuestions: [
              'Who owns moving vectorpipe.dev from DMARC p=none to p=reject?',
              'How are verified AI workspaces governed alongside DMARC controls?',
            ],
          },
          pitchAngles: [
            {
              title: 'Close DMARC p=none exposure on vectorpipe.dev',
              personaFit: 'CISO / Security · Email Auth',
              evidenceCited: ['vectorpipe.dev · _dmarc p=none · SPF 9/10'],
              angleCopy: `Lead with DMARC enforcement (${goalEcho}).`,
              talkTrack: 'vectorpipe.dev currently runs DMARC p=none at 9/10 SPF lookups.',
            },
            {
              title: 'Govern verified Anthropic and Cursor DNS TXT footprints',
              personaFit: 'Head of Security · AI Governance',
              evidenceCited: ['linear.app · TXT Anthropic, Cursor, OpenAI'],
              angleCopy: 'Public TXT tokens verify active enterprise AI workspaces.',
              talkTrack: 'How does security govern Anthropic and Cursor across developer domains?',
            },
            {
              title: 'Close CAA certificate issuance gap on linear.app',
              personaFit: 'Security Architecture · PKI',
              evidenceCited: ['buildgrid.ai · CAA DigiCert', 'linear.app · no CAA'],
              angleCopy: 'Contrast peer CAA pinning against linear.app.',
              talkTrack: 'Are CAA certificate restrictions planned for linear.app this quarter?',
            },
          ],
          outreachPack: {
            coldEmail: {
              subject: 'Vectorpipe DMARC p=none and 9/10 SPF review',
              body: `Public DNS on vectorpipe.dev shows DMARC p=none and 9/10 SPF lookups (${goalEcho}).\n\nOpen to reviewing the 1-page DNS breakdown?`,
            },
            linkedinDm: {
              body: 'Hi — saw vectorpipe.dev sits at DMARC p=none with 9/10 SPF lookups alongside Anthropic and Cursor TXT records. Worth sharing a 1-page DNS summary?',
            },
            preCallBrief: [
              `Campaign goal: ${goalEcho}.`,
              'vectorpipe.dev holds DMARC p=none and 9/10 SPF lookups.',
              'linear.app verifies Anthropic, Cursor, OpenAI in DNS TXT.',
              'buildgrid.ai pins DigiCert CAA while linear.app has no CAA.',
            ],
          },
        };
        return new Response(
          JSON.stringify({ choices: [{ message: { content: JSON.stringify(llmJson) } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });

      const res = await handleAiAuditBrief(
        makePost({
          domains: aiDevtools.domains,
          persona: 'security',
          goal: rawGoal,
        }),
        { AI_API_KEY: 'sk-synthetic-mock', AI_BASE_URL: 'https://mock-llm.invalid/v1' },
        mockLlmFetch as unknown as typeof fetch
      );

      expect(res.status, `expected 200 for "${rawGoal}"`).toBe(200);
      expect(mockLlmFetch, `mock LLM must be invoked for "${rawGoal}"`).toHaveBeenCalledTimes(1);

      // 1. Mock LLM input must have 0 name hits and retain DMARC
      expect(llmInputs[0], `LLM input leaked Avery for "${rawGoal}"`).not.toMatch(/avery|o'connor|mary-jane/i);
      expect(llmInputs[0], `LLM input leaked Example for "${rawGoal}"`).not.toMatch(/example/i);
      expect(llmInputs[0], `LLM input dropped DMARC for "${rawGoal}"`).toContain('DMARC');

      // 2. Worker response must have 0 name hits and retain DMARC
      const resText = await res.text();
      expect(resText, `Response leaked Avery for "${rawGoal}"`).not.toMatch(/avery|o'connor|mary-jane/i);
      expect(resText, `Response leaked Example for "${rawGoal}"`).not.toMatch(/example/i);
      expect(resText, `Response dropped DMARC for "${rawGoal}"`).toContain('DMARC');

      const parsed = JSON.parse(resText) as AiAuditBriefResponse;
      expect(parsed.mode).toBe('ai');
      expect(parsed.strippedPiiCount).toBeGreaterThanOrEqual(1);

      // 3. Markdown export must have 0 name hits and retain DMARC
      const md = formatAuditBriefMarkdown(parsed, aiDevtools.domains, aiDevtools.label);
      expect(md, `Markdown leaked Avery for "${rawGoal}"`).not.toMatch(/avery|o'connor|mary-jane/i);
      expect(md, `Markdown leaked Example for "${rawGoal}"`).not.toMatch(/example/i);
      expect(md, `Markdown dropped DMARC for "${rawGoal}"`).toContain('DMARC');
    }

    // Normal business terms must be preserved untouched (0 false positives)
    const safeGoals = [
      'Prioritize DMARC and RFC 7208 SPF flattening for Enterprise SaaS',
      'Focus on Google Workspace and Microsoft 365 DMARC enforcement',
      'Pitch Cloud Security and Zero Trust to Security Team',
      'Target AI-First DevTools and FinTech Security for CISO / Security and VP Engineering',
    ];
    for (const safeGoal of safeGoals) {
      const cleaned = sanitizeFreeTextPii(safeGoal);
      expect(cleaned.strippedCount, `false positive scrubbing on "${safeGoal}" -> "${cleaned.text}"`).toBe(0);
      expect(cleaned.text).toBe(safeGoal);
    }

    // Rejection path (PII_REJECTED) must never invoke mock LLM
    const rejectMockLlm = vi.fn();
    const piiRejectRes = await handleAiAuditBrief(
      makePost({
        domains: [{ ...aiDevtools.domains[0], accountId: '001Dn000003AbCdE' }],
        persona: 'security',
      }),
      { AI_API_KEY: 'sk-synthetic-mock', AI_BASE_URL: 'https://mock-llm.invalid/v1' },
      rejectMockLlm as unknown as typeof fetch
    );
    expect(piiRejectRes.status).toBe(400);
    expect((await piiRejectRes.json()) as { error: string }).toMatchObject({ error: 'PII_REJECTED' });
    expect(piiRejectRes.headers.get('cache-control')).toBe('private, no-store');
    expect(piiRejectRes.headers.get('x-robots-tag')).toBe('noindex');
    expect(rejectMockLlm).not.toHaveBeenCalled();
  });

  it('P1: enforces strict same-origin (200 same-origin; 403 INVALID_ORIGIN for cross-origin, missing Origin, and null Origin with 0 LLM calls)', async () => {
    const mockLlmFetch = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: 'invalid' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const llmEnv = { AI_API_KEY: 'sk-synthetic-mock', AI_BASE_URL: 'https://mock-llm.invalid/v1' };
    const validBody = JSON.stringify({ domains: SAMPLE_DOMAINS, persona: 'security' });

    // 1. Missing Origin header -> 403 INVALID_ORIGIN, 0 LLM calls
    const missingOriginReq = new Request(`${ORIGIN}/api/ai-audit-brief`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: validBody,
    });
    const missingRes = await handleAiAuditBrief(missingOriginReq, llmEnv, mockLlmFetch as unknown as typeof fetch);
    expect(missingRes.status).toBe(403);
    expect((await missingRes.json()) as { error: string }).toMatchObject({ error: 'INVALID_ORIGIN' });
    expect(missingRes.headers.get('cache-control')).toBe('private, no-store');
    expect(missingRes.headers.get('x-robots-tag')).toBe('noindex');
    expect(mockLlmFetch).not.toHaveBeenCalled();

    // 2. Origin: null -> 403 INVALID_ORIGIN, 0 LLM calls
    const nullOriginReq = new Request(`${ORIGIN}/api/ai-audit-brief`, {
      method: 'POST',
      headers: { origin: 'null', 'content-type': 'application/json' },
      body: validBody,
    });
    const nullRes = await handleAiAuditBrief(nullOriginReq, llmEnv, mockLlmFetch as unknown as typeof fetch);
    expect(nullRes.status).toBe(403);
    expect((await nullRes.json()) as { error: string }).toMatchObject({ error: 'INVALID_ORIGIN' });
    expect(nullRes.headers.get('cache-control')).toBe('private, no-store');
    expect(nullRes.headers.get('x-robots-tag')).toBe('noindex');
    expect(mockLlmFetch).not.toHaveBeenCalled();

    // 3. Cross-origin (and scheme mismatch) -> 403 INVALID_ORIGIN, 0 LLM calls
    for (const badOrigin of ['https://evil.example', 'http://bulktechstack.com', 'https://sub.bulktechstack.com', '']) {
      const badReq = new Request(`${ORIGIN}/api/ai-audit-brief`, {
        method: 'POST',
        headers: { origin: badOrigin, 'content-type': 'application/json' },
        body: validBody,
      });
      const badRes = await handleAiAuditBrief(badReq, llmEnv, mockLlmFetch as unknown as typeof fetch);
      expect(badRes.status, `origin="${badOrigin}" must be 403`).toBe(403);
      expect((await badRes.json()) as { error: string }).toMatchObject({ error: 'INVALID_ORIGIN' });
      expect(badRes.headers.get('cache-control')).toBe('private, no-store');
      expect(badRes.headers.get('x-robots-tag')).toBe('noindex');
    }
    expect(mockLlmFetch).not.toHaveBeenCalled();

    // 4. Valid same-origin -> 200, LLM called once, private/no-store & noindex preserved
    const validRes = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'security' }),
      llmEnv,
      mockLlmFetch as unknown as typeof fetch
    );
    expect(validRes.status).toBe(200);
    expect(validRes.headers.get('cache-control')).toBe('private, no-store');
    expect(validRes.headers.get('x-robots-tag')).toBe('noindex');
    expect(mockLlmFetch).toHaveBeenCalledTimes(1);

    // 5. Through main Worker router: missing Origin & Origin: null also return 403 INVALID_ORIGIN
    const routerEnv = {
      ASSETS: { fetch: vi.fn(async () => new Response('ok')) },
      DB: { prepare: vi.fn() },
    };
    const routerMissing = await worker.fetch(
      new Request(`${ORIGIN}/api/ai-audit-brief`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: validBody,
      }),
      routerEnv as never
    );
    expect(routerMissing.status).toBe(403);
    expect((await routerMissing.json()) as { error: string }).toMatchObject({ error: 'INVALID_ORIGIN' });
    expect(routerMissing.headers.get('cache-control')).toBe('private, no-store');
    expect(routerMissing.headers.get('x-robots-tag')).toBe('noindex');

    const routerNull = await worker.fetch(
      new Request(`${ORIGIN}/api/ai-audit-brief`, {
        method: 'POST',
        headers: { origin: 'null', 'content-type': 'application/json' },
        body: validBody,
      }),
      routerEnv as never
    );
    expect(routerNull.status).toBe(403);
    expect((await routerNull.json()) as { error: string }).toMatchObject({ error: 'INVALID_ORIGIN' });
  });

  it('HLO-1270: enforces Content-Type: application/json with 415 and 0 LLM calls', async () => {
    const mockLlmFetch = vi.fn();
    const llmEnv = { AI_API_KEY: 'sk-synthetic-mock', AI_BASE_URL: 'https://mock-llm.invalid/v1' };
    const body = JSON.stringify({ domains: SAMPLE_DOMAINS, persona: 'revops' });

    for (const badHeaders of [
      { origin: ORIGIN, 'content-type': 'text/plain' },
      { origin: ORIGIN, 'content-type': 'text/html; charset=utf-8' },
      { origin: ORIGIN },
    ] as Array<Record<string, string>>) {
      const req = new Request(`${ORIGIN}/api/ai-audit-brief`, {
        method: 'POST',
        headers: badHeaders,
        body,
      });
      const res = await handleAiAuditBrief(req, llmEnv, mockLlmFetch as unknown as typeof fetch);
      expect(res.status).toBe(415);
      expect((await res.json()) as { error: string }).toMatchObject({ error: 'UNSUPPORTED_MEDIA_TYPE' });
      expect(res.headers.get('cache-control')).toBe('private, no-store');
      expect(res.headers.get('x-robots-tag')).toBe('noindex');
    }
    expect(mockLlmFetch).not.toHaveBeenCalled();
  });

  it('HLO-1270: trims goal at word boundary without mid-word truncation and strips banned AI cliches across all 3 personas', async () => {
    const longGoal = 'Prioritize enterprise AI adopters with outbound deliverability consolidation';
    expect(trimAtWordBoundary(longGoal, 55)).toBe('Prioritize enterprise AI adopters with outbound');
    expect(trimAtWordBoundary(longGoal, 55)).not.toContain('consolidati');

    for (const persona of ['revops', 'security', 'engineering'] as const) {
      const res = await handleAiAuditBrief(
        makePost({ domains: SAMPLE_DOMAINS, persona, goal: longGoal }),
        {}
      );
      expect(res.status).toBe(200);
      const data = (await res.json()) as AiAuditBriefResponse;
      const prose = [
        data.executiveSummary.headline,
        data.executiveSummary.extensionBlindSpotEdge,
        data.securityGapCard.dmarcRisk,
        data.securityGapCard.spfRisk,
        data.securityGapCard.urgentFinding,
        ...data.securityGapCard.discoveryQuestions,
        ...data.pitchAngles.flatMap((a) => [a.title, a.angleCopy, a.talkTrack]),
        data.outreachPack.coldEmail.subject,
        data.outreachPack.coldEmail.body,
        data.outreachPack.linkedinDm.body,
        ...data.outreachPack.preCallBrief,
      ].join('\n');

      expect(data.outreachPack.coldEmail.body, `mid-word cut on ${persona}`).not.toContain('consolidati');
      expect(BANNED_AI_WORDS_RE.test(prose), `banned AI word on ${persona}: ${prose.match(BANNED_AI_WORDS_RE)?.[0]}`).toBe(false);
      expect(prose, `weak Unlock cliche on ${persona}`).not.toMatch(/\bUnlock\b/);
    }
  });

  it('HLO-1270 / HLO-1388: sends max_tokens: 1350 and static AI_AUDIT_SYSTEM_PROMPT_V2, and rejects hard-banned words or unverified vendors', async () => {
    const baseValidLlm = {
      executiveSummary: {
        headline: 'Vercel 8/10 SPF caution and p=quarantine create an immediate RevOps wedge',
        stackHealthScore: 81,
        extensionBlindSpotEdge: '83% of verified vendors (Anthropic, Cursor, Salesforce) live only in DNS records.',
        topRiskLevel: 'Elevated',
      },
      securityGapCard: {
        dmarcRisk: 'vercel.com sits at p=quarantine while stripe.com enforces p=reject.',
        spfRisk: 'vercel.com uses 8/10 direct RFC 7208 lookups and risks PermError on nested includes.',
        urgentFinding: 'vercel.com SPF budget is 2 hops from PermError failure.',
        discoveryQuestions: [
          'Who owns SPF flattening on vercel.com before adding another sender?',
          'What prevents moving vercel.com from DMARC p=quarantine to p=reject?',
        ],
      },
      pitchAngles: [
        {
          title: 'Eliminate SPF PermError risk on vercel.com',
          personaFit: 'VP RevOps · Deliverability',
          evidenceCited: ['vercel.com · SPF 8/10 (warning)', 'vercel.com · _dmarc p=quarantine'],
          angleCopy: 'Direct RFC 7208 evidence gives teams a measurable reason to reply.',
          talkTrack: 'We noticed vercel.com is at 8/10 SPF lookups alongside p=quarantine.',
        },
        {
          title: 'Align verified AI workspaces across stripe.com and vercel.com',
          personaFit: 'RevOps Systems · AI Governance',
          evidenceCited: ['stripe.com · TXT Anthropic, Cursor, OpenAI', 'vercel.com · TXT Anthropic, Cursor'],
          angleCopy: 'Public TXT tokens confirm enterprise AI deployments invisible to extensions.',
          talkTrack: 'Both domains verify Anthropic and Cursor in DNS TXT — how are renewals governed?',
        },
        {
          title: 'Benchmark PKI CAA issuer controls across peers',
          personaFit: 'GTM Ops · Trust',
          evidenceCited: ['stripe.com · CAA DigiCert, Amazon Trust Services', 'vercel.com · CAA Sectigo'],
          angleCopy: 'Contrasting CAA authorities surfaces TLS governance priorities quickly.',
          talkTrack: 'Are you consolidating certificate issuance policies across production domains this half?',
        },
      ],
      outreachPack: {
        coldEmail: {
          subject: 'Vercel SPF 8/10 and DMARC quarantine review',
          body: 'Public DNS on vercel.com shows 8/10 direct SPF lookups alongside DMARC p=quarantine and verified Anthropic and Cursor tokens.\n\nOpen to a 1-page RFC 7208 breakdown before another sender trips PermError?',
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

    const capturedBodies: Array<Record<string, unknown>> = [];
    const okFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      capturedBodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
      return new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify(baseValidLlm) } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const okRes = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
      { AI_API_KEY: 'sk-synthetic', AI_BASE_URL: 'https://mock-llm.invalid/v1' },
      okFetch as unknown as typeof fetch
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('none');
    expect(((await okRes.json()) as AiAuditBriefResponse).mode).toBe('ai');
    expect(capturedBodies[0].max_tokens).toBe(1350);
    const sentMessages = capturedBodies[0].messages as Array<{ role: string; content: string }>;
    expect(sentMessages[0].role).toBe('system');
    expect(sentMessages[0].content).toBe(AI_AUDIT_SYSTEM_PROMPT_V2);

    // Hard-banned AI word ("Seamlessly") -> deterministic fallback with X-AI-Fallback-Reason: banned_word
    const bannedLlm = structuredClone(baseValidLlm);
    bannedLlm.executiveSummary.headline = 'Seamlessly streamline Vercel SPF risk';
    const bannedFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify(bannedLlm) } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const bannedRes = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
      { AI_API_KEY: 'sk-synthetic', AI_BASE_URL: 'https://mock-llm.invalid/v1' },
      bannedFetch as unknown as typeof fetch
    );
    expect(bannedRes.status).toBe(200);
    expect(bannedRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('banned_word');
    expect(((await bannedRes.json()) as AiAuditBriefResponse).mode).toBe('deterministic');

    // Unverified vendor hallucination (Klaviyo / Mimecast not in SAMPLE_DOMAINS) -> deterministic fallback
    for (const fakeVendor of ['Klaviyo', 'Mimecast']) {
      const hallucinatedLlm = structuredClone(baseValidLlm);
      hallucinatedLlm.pitchAngles[0].angleCopy = `Detected ${fakeVendor} mail gateway on vercel.com.`;
      const hallFetch = vi.fn(async () =>
        new Response(
          JSON.stringify({ choices: [{ message: { content: JSON.stringify(hallucinatedLlm) } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      const hallRes = await handleAiAuditBrief(
        makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
        { AI_API_KEY: 'sk-synthetic', AI_BASE_URL: 'https://mock-llm.invalid/v1' },
        hallFetch as unknown as typeof fetch
      );
      expect(hallRes.status).toBe(200);
      expect(hallRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('unverified_vendor');
      expect(((await hallRes.json()) as AiAuditBriefResponse).mode, `hallucinated ${fakeVendor} must fall back`).toBe('deterministic');
    }
  });

  // ── HLO-1388: 21s+14s Dual-Model Failover, Robust Parsing & Diagnostic Header ──

  const makeValidLlmFixture = () => ({
    executiveSummary: {
      headline: 'Vercel 8/10 SPF caution and p=quarantine create an immediate RevOps wedge',
      stackHealthScore: 81,
      extensionBlindSpotEdge: '83% of verified vendors (Anthropic, Cursor, Salesforce) live only in DNS records.',
      topRiskLevel: 'Elevated',
    },
    securityGapCard: {
      dmarcRisk: 'vercel.com sits at p=quarantine while stripe.com enforces p=reject.',
      spfRisk: 'vercel.com uses 8/10 direct RFC 7208 lookups and risks PermError on nested includes.',
      urgentFinding: 'vercel.com SPF budget is 2 hops from PermError failure.',
      discoveryQuestions: [
        'Who owns SPF flattening on vercel.com before adding another sender?',
        'What prevents moving vercel.com from DMARC p=quarantine to p=reject?',
      ],
    },
    pitchAngles: [
      {
        title: 'Eliminate SPF PermError risk on vercel.com',
        personaFit: 'VP RevOps · Deliverability',
        evidenceCited: ['vercel.com · SPF 8/10 (warning)', 'vercel.com · _dmarc p=quarantine'],
        angleCopy: 'Direct RFC 7208 evidence gives teams a measurable reason to reply.',
        talkTrack: 'We noticed vercel.com is at 8/10 SPF lookups alongside p=quarantine.',
      },
      {
        title: 'Align verified AI workspaces across stripe.com and vercel.com',
        personaFit: 'RevOps Systems · AI Governance',
        evidenceCited: ['stripe.com · TXT Anthropic, Cursor, OpenAI', 'vercel.com · TXT Anthropic, Cursor'],
        angleCopy: 'Public TXT tokens confirm enterprise AI deployments invisible to extensions.',
        talkTrack: 'Both domains verify Anthropic and Cursor in DNS TXT — how are renewals governed?',
      },
      {
        title: 'Benchmark PKI CAA issuer controls across peers',
        personaFit: 'GTM Ops · Trust',
        evidenceCited: ['stripe.com · CAA DigiCert, Amazon Trust Services', 'vercel.com · CAA Sectigo'],
        angleCopy: 'Contrasting CAA authorities surfaces TLS governance priorities quickly.',
        talkTrack: 'Are you consolidating certificate issuance policies across production domains this half?',
      },
    ],
    outreachPack: {
      coldEmail: {
        subject: 'Vercel SPF 8/10 and DMARC quarantine review',
        body: 'Public DNS on vercel.com shows 8/10 direct SPF lookups alongside DMARC p=quarantine and verified Anthropic and Cursor tokens.\n\nOpen to a 1-page RFC 7208 breakdown before another sender trips PermError?',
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
  });

  it('HLO-1388: enforces 21s primary + 14s fallback (35s total) timeouts and LLM_MAX_TOKENS=1350', async () => {
    expect(PRIMARY_ATTEMPT_TIMEOUT_MS).toBe(21_000);
    expect(FALLBACK_ATTEMPT_TIMEOUT_MS).toBe(14_000);
    expect(TOTAL_LLM_BUDGET_MS).toBe(35_000);
    expect(LLM_MAX_TOKENS).toBe(1350);

    const validReply = makeValidLlmFixture();
    const cfEnv = {
      AI_API_KEY: 'cf-test-key',
      AI_API_BASE_URL: 'https://api.cloudflare.com/client/v4/accounts/acc123/ai/v1',
      AI_MODEL: WORKERS_AI_LLAMA_MODEL,
    };

    const timeoutsOk: number[] = [];
    const origSetTimeout = globalThis.setTimeout;
    globalThis.setTimeout = ((fn: TimerHandler, ms?: number, ...args: unknown[]) => {
      if (typeof ms === 'number') timeoutsOk.push(ms);
      return origSetTimeout(fn, ms, ...args);
    }) as typeof setTimeout;
    try {
      const res = await handleAiAuditBrief(
        makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
        cfEnv,
        vi.fn(async () =>
          Response.json({ choices: [{ message: { content: JSON.stringify(validReply) } }] })
        ) as unknown as typeof fetch
      );
      expect(res.status).toBe(200);
      expect(res.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('none');
      expect(((await res.json()) as AiAuditBriefResponse).mode).toBe('ai');
    } finally {
      globalThis.setTimeout = origSetTimeout;
    }
    expect(timeoutsOk).toEqual([21_000]);

    const timeoutsFailover: number[] = [];
    globalThis.setTimeout = ((fn: TimerHandler, ms?: number, ...args: unknown[]) => {
      if (typeof ms === 'number') timeoutsFailover.push(ms);
      return origSetTimeout(fn, ms, ...args);
    }) as typeof setTimeout;
    try {
      let call = 0;
      const res = await handleAiAuditBrief(
        makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
        cfEnv,
        vi.fn(async () => {
          call += 1;
          if (call === 1) return new Response('gateway timeout', { status: 504 });
          return Response.json({ choices: [{ message: { content: JSON.stringify(validReply) } }] });
        }) as unknown as typeof fetch
      );
      expect(res.status).toBe(200);
      expect(res.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('none');
      expect(((await res.json()) as AiAuditBriefResponse).mode).toBe('ai');
      expect(call).toBe(2);
    } finally {
      globalThis.setTimeout = origSetTimeout;
    }
    expect(timeoutsFailover).toEqual([21_000, 14_000]);
  });

  it('HLO-1388: resolveLlmConfig supports AI_API_BASE_URL alias, Workers AI auto-pairing, short aliases, and explicit AI_FALLBACK_MODEL control', () => {
    const cfBase = 'https://api.cloudflare.com/client/v4/accounts/acc123/ai/v1';
    const gwBase = 'https://gateway.ai.cloudflare.com/v1/acc123/gw/workers-ai/v1';

    // AI_API_BASE_URL alias + trailing slashes + Llama -> Mistral auto-pair
    const cfg1 = resolveLlmConfig({
      AI_API_KEY: 'cf-key',
      AI_API_BASE_URL: `${cfBase}///`,
      AI_MODEL: WORKERS_AI_LLAMA_MODEL,
    });
    expect(cfg1).toMatchObject({
      baseUrl: cfBase,
      endpoint: `${cfBase}/chat/completions`,
      model: WORKERS_AI_LLAMA_MODEL,
      fallbackModel: WORKERS_AI_MISTRAL_MODEL,
    });

    // AI_BASE_URL takes precedence over AI_API_BASE_URL + Mistral -> Llama auto-pair
    const cfg2 = resolveLlmConfig({
      AI_API_KEY: 'cf-key',
      AI_BASE_URL: `${gwBase}/chat/completions`,
      AI_API_BASE_URL: 'https://ignored.example/v1',
      AI_MODEL: WORKERS_AI_MISTRAL_MODEL,
    });
    expect(cfg2).toMatchObject({
      endpoint: `${gwBase}/chat/completions`,
      model: WORKERS_AI_MISTRAL_MODEL,
      fallbackModel: WORKERS_AI_LLAMA_MODEL,
    });

    // Short Workers AI model aliases normalize and auto-pair in both directions
    expect(
      resolveLlmConfig({
        AI_API_KEY: 'cf-key',
        AI_API_BASE_URL: cfBase,
        AI_MODEL: 'llama-3.3-70b-instruct-fp8-fast',
      })
    ).toMatchObject({
      model: WORKERS_AI_LLAMA_MODEL,
      fallbackModel: WORKERS_AI_MISTRAL_MODEL,
    });
    expect(
      resolveLlmConfig({
        AI_API_KEY: 'cf-key',
        AI_API_BASE_URL: cfBase,
        AI_MODEL: 'mistral-small-3.1-24b-instruct',
      })
    ).toMatchObject({
      model: WORKERS_AI_MISTRAL_MODEL,
      fallbackModel: WORKERS_AI_LLAMA_MODEL,
    });

    // Default model on Workers AI URL is Llama 3.3 70B with Mistral fallback
    expect(
      resolveLlmConfig({
        AI_API_KEY: 'cf-key',
        AI_API_BASE_URL: cfBase,
      })
    ).toMatchObject({
      model: WORKERS_AI_LLAMA_MODEL,
      fallbackModel: WORKERS_AI_MISTRAL_MODEL,
    });

    // Explicit AI_FALLBACK_MODEL disable values
    for (const off of ['none', 'NONE', 'off', 'false', 'disabled']) {
      const cfgOff = resolveLlmConfig({
        AI_API_KEY: 'cf-key',
        AI_API_BASE_URL: cfBase,
        AI_MODEL: WORKERS_AI_LLAMA_MODEL,
        AI_FALLBACK_MODEL: off,
      });
      expect(cfgOff?.fallbackModel, `fallback should be disabled for "${off}"`).toBeUndefined();
    }

    // Explicit custom AI_FALLBACK_MODEL works even on non-Workers-AI base URLs; identical model dedupes
    expect(
      resolveLlmConfig({
        AI_API_KEY: 'sk-key',
        AI_BASE_URL: 'https://api.openai.com/v1',
        AI_MODEL: 'gpt-4o-mini',
        AI_FALLBACK_MODEL: 'gpt-4.1-mini',
      })?.fallbackModel
    ).toBe('gpt-4.1-mini');
    expect(
      resolveLlmConfig({
        AI_API_KEY: 'cf-key',
        AI_API_BASE_URL: cfBase,
        AI_MODEL: WORKERS_AI_LLAMA_MODEL,
        AI_FALLBACK_MODEL: `  ${WORKERS_AI_LLAMA_MODEL}  `,
      })?.fallbackModel
    ).toBeUndefined();
    expect(
      resolveLlmConfig({
        AI_API_KEY: 'sk-key',
        AI_BASE_URL: 'https://api.openai.com/v1',
        AI_MODEL: 'gpt-4o-mini',
      })?.fallbackModel
    ).toBeUndefined();
  });

  it('HLO-1388: dual-model failover recovers from AbortError timeout, HTTP 500, bad JSON, banned word, and unverified vendor', async () => {
    const cfEnv = {
      AI_API_KEY: 'cf-key',
      AI_API_BASE_URL: 'https://api.cloudflare.com/client/v4/accounts/acc123/ai/v1',
      AI_MODEL: WORKERS_AI_LLAMA_MODEL,
    };
    const validReply = makeValidLlmFixture();

    const scenarios: Array<{
      name: string;
      primaryFail: () => Promise<Response>;
    }> = [
      {
        name: 'AbortError timeout',
        primaryFail: async () => {
          throw new DOMException('Aborted', 'AbortError');
        },
      },
      {
        name: 'HTTP 500',
        primaryFail: async () => new Response('server error', { status: 500 }),
      },
      {
        name: 'malformed JSON',
        primaryFail: async () => Response.json({ choices: [{ message: { content: '{broken' } }] }),
      },
      {
        name: 'hard banned word',
        primaryFail: async () => {
          const bad = makeValidLlmFixture();
          bad.executiveSummary.headline = 'Delve into vercel.com SPF tapestry';
          return Response.json({ choices: [{ message: { content: JSON.stringify(bad) } }] });
        },
      },
      {
        name: 'unverified vendor',
        primaryFail: async () => {
          const bad = makeValidLlmFixture();
          bad.pitchAngles[0].angleCopy = 'Detected Klaviyo on vercel.com.';
          return Response.json({ choices: [{ message: { content: JSON.stringify(bad) } }] });
        },
      },
    ];

    for (const sc of scenarios) {
      const modelsCalled: string[] = [];
      const res = await handleAiAuditBrief(
        makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
        cfEnv,
        vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
          const model = (JSON.parse(String(init?.body ?? '{}')) as { model: string }).model;
          modelsCalled.push(model);
          if (model === WORKERS_AI_LLAMA_MODEL) return sc.primaryFail();
          return Response.json({ choices: [{ message: { content: JSON.stringify(validReply) } }] });
        }) as unknown as typeof fetch
      );
      expect(res.status, sc.name).toBe(200);
      expect(res.headers.get(AI_FALLBACK_REASON_HEADER), sc.name).toBe('none');
      expect(((await res.json()) as AiAuditBriefResponse).mode, sc.name).toBe('ai');
      expect(modelsCalled, sc.name).toEqual([WORKERS_AI_LLAMA_MODEL, WORKERS_AI_MISTRAL_MODEL]);
    }

    // AI_FALLBACK_MODEL=none disables fallback on Workers AI URL
    const noFbModels: string[] = [];
    const noFbRes = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
      { ...cfEnv, AI_FALLBACK_MODEL: 'none' },
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        noFbModels.push((JSON.parse(String(init?.body ?? '{}')) as { model: string }).model);
        return new Response('down', { status: 503 });
      }) as unknown as typeof fetch
    );
    expect(noFbRes.status).toBe(200);
    expect(noFbRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('upstream_http');
    expect(((await noFbRes.json()) as AiAuditBriefResponse).mode).toBe('deterministic');
    expect(noFbModels).toEqual([WORKERS_AI_LLAMA_MODEL]);
  });

  it('HLO-1388: extractJsonObject & extractUpstreamLlmPayload handle prose wrappers, braces in prose, fences, and Cloudflare native {result:{response}}', async () => {
    const validReply = makeValidLlmFixture();
    const jsonStr = JSON.stringify(validReply);

    // Prose before & after markdown fence (even when trailing prose has braces)
    expect(
      extractJsonObject(`Here is the executive brief:\n\`\`\`json\n${jsonStr}\n\`\`\`\nNote: verify {host} DNS.`)
    ).toEqual(validReply);

    // Unfenced prose with leading non-JSON brace token and trailing brace note
    expect(
      extractJsonObject(`Context for {revops}: ${jsonStr} Follow-up {next-step} done.`)
    ).toEqual(validReply);

    // JSON containing escaped quotes & braces inside string fields
    const withBraces = makeValidLlmFixture();
    withBraces.executiveSummary.headline = 'Review "vercel.com" {SPF 8/10} posture cleanly';
    expect(
      extractJsonObject(`Summary:\n${JSON.stringify(withBraces)}\nEnd {ok}`)
    ).toEqual(withBraces);

    // Cloudflare native { result: { response } } object, string, and wrapped array
    expect(extractUpstreamLlmPayload({ result: { response: validReply } })).toEqual(validReply);
    expect(extractUpstreamLlmPayload({ result: { response: [validReply] } })).toEqual(validReply);
    expect(
      extractUpstreamLlmPayload({
        result: { response: `Brief below:\n\`\`\`json\n${jsonStr}\n\`\`\`\nDone.` },
      })
    ).toEqual(validReply);
    expect(
      extractUpstreamLlmPayload({
        choices: [{ message: { content: [{ type: 'text', text: jsonStr }] } }],
      })
    ).toEqual(validReply);

    // End-to-end Cloudflare native { result: { response: object } } through handleAiAuditBrief
    const resCf = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
      { AI_API_KEY: 'cf-key', AI_API_BASE_URL: 'https://api.cloudflare.com/client/v4/accounts/a/ai/v1' },
      vi.fn(async () => Response.json({ result: { response: validReply } })) as unknown as typeof fetch
    );
    expect(resCf.status).toBe(200);
    expect(resCf.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('none');
    expect(((await resCf.json()) as AiAuditBriefResponse).mode).toBe('ai');
  });

  it('HLO-1388: normalizes Mistral ["..."] arrays, string stackHealthScore, case-insensitive topRiskLevel (high->Elevated), and pads/truncates discoveryQuestions & pitchAngles', async () => {
    const base = makeValidLlmFixture();

    // Mistral single-element string arrays + string score "135" -> 100 + "high" -> "Elevated"
    // + 1 discoveryQuestion (padded to 2) + 2 pitchAngles (padded to 3)
    const mistralPadded = {
      executiveSummary: {
        headline: [base.executiveSummary.headline],
        stackHealthScore: '135',
        extensionBlindSpotEdge: [base.executiveSummary.extensionBlindSpotEdge],
        topRiskLevel: ['high'],
      },
      securityGapCard: {
        dmarcRisk: [base.securityGapCard.dmarcRisk],
        spfRisk: [base.securityGapCard.spfRisk],
        urgentFinding: [base.securityGapCard.urgentFinding],
        discoveryQuestions: [[base.securityGapCard.discoveryQuestions[0]]],
      },
      pitchAngles: [
        {
          title: [base.pitchAngles[0].title],
          personaFit: [base.pitchAngles[0].personaFit],
          evidenceCited: [[base.pitchAngles[0].evidenceCited[0]]],
          angleCopy: [base.pitchAngles[0].angleCopy],
          talkTrack: [base.pitchAngles[0].talkTrack],
        },
        base.pitchAngles[1],
      ],
      outreachPack: {
        coldEmail: {
          subject: [base.outreachPack.coldEmail.subject],
          body: [base.outreachPack.coldEmail.body],
        },
        linkedinDm: {
          body: [base.outreachPack.linkedinDm.body],
        },
        preCallBrief: [
          [base.outreachPack.preCallBrief[0]],
          base.outreachPack.preCallBrief[1],
        ],
      },
    };

    const resPadded = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
      { AI_API_KEY: 'cf-key', AI_BASE_URL: 'https://mock-llm.invalid/v1' },
      vi.fn(async () =>
        Response.json({ choices: [{ message: { content: JSON.stringify(mistralPadded) } }] })
      ) as unknown as typeof fetch
    );
    expect(resPadded.status).toBe(200);
    expect(resPadded.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('none');
    const paddedData = (await resPadded.json()) as AiAuditBriefResponse;
    expect(paddedData.mode).toBe('ai');
    expect(paddedData.executiveSummary.stackHealthScore).toBe(100);
    expect(paddedData.executiveSummary.topRiskLevel).toBe('Elevated');
    expect(paddedData.securityGapCard.discoveryQuestions).toHaveLength(2);
    expect(paddedData.securityGapCard.discoveryQuestions[0]).toBe(base.securityGapCard.discoveryQuestions[0]);
    expect(paddedData.securityGapCard.discoveryQuestions[1].length).toBeGreaterThan(15);
    expect(paddedData.pitchAngles).toHaveLength(3);
    expect(paddedData.pitchAngles[0].title).toBe(base.pitchAngles[0].title);
    expect(paddedData.pitchAngles[2].title.length).toBeGreaterThan(10);

    // 4 pitchAngles truncated to 3 + string score "74" + negative clamp "-5" -> 0 + lowercase/synonym risk levels
    const fourAngles = structuredClone(base);
    fourAngles.executiveSummary.stackHealthScore = '74' as unknown as number;
    fourAngles.executiveSummary.topRiskLevel = 'medium';
    fourAngles.pitchAngles.push({
      title: 'Fourth extra angle to truncate',
      personaFit: 'Extra',
      evidenceCited: ['stripe.com · p=reject'],
      angleCopy: 'Extra copy that should be truncated cleanly.',
      talkTrack: 'Extra opener.',
    });
    const resTrunc = validateAndNormalizeLlmBriefWithReason(
      fourAngles,
      { domains: SAMPLE_DOMAINS, persona: 'revops' },
      0
    );
    expect(resTrunc.ok).toBe(true);
    if (resTrunc.ok) {
      expect(resTrunc.brief.executiveSummary.stackHealthScore).toBe(74);
      expect(resTrunc.brief.executiveSummary.topRiskLevel).toBe('Moderate');
      expect(resTrunc.brief.pitchAngles).toHaveLength(3);
      expect(resTrunc.brief.pitchAngles.some((a) => a.title.includes('Fourth extra'))).toBe(false);
    }

    const negScore = structuredClone(base);
    negScore.executiveSummary.stackHealthScore = '-12' as unknown as number;
    negScore.executiveSummary.topRiskLevel = 'CRITICAL';
    const resNeg = validateAndNormalizeLlmBriefWithReason(
      negScore,
      { domains: SAMPLE_DOMAINS, persona: 'revops' },
      0
    );
    expect(resNeg.ok).toBe(true);
    if (resNeg.ok) {
      expect(resNeg.brief.executiveSummary.stackHealthScore).toBe(0);
      expect(resNeg.brief.executiveSummary.topRiskLevel).toBe('Critical');
    }

    // Reject invalid schema variants: < 2 pitchAngles, 0 discoveryQuestions, non-numeric score, multi-element scalar array
    const oneAngle = structuredClone(base);
    oneAngle.pitchAngles = [base.pitchAngles[0]];
    expect(
      validateAndNormalizeLlmBriefWithReason(oneAngle, { domains: SAMPLE_DOMAINS, persona: 'revops' }, 0)
    ).toEqual({ ok: false, reason: 'schema' });

    const zeroQuestions = structuredClone(base);
    zeroQuestions.securityGapCard.discoveryQuestions = [];
    expect(
      validateAndNormalizeLlmBriefWithReason(zeroQuestions, { domains: SAMPLE_DOMAINS, persona: 'revops' }, 0)
    ).toEqual({ ok: false, reason: 'schema' });

    const badMultiArray = structuredClone(base) as Record<string, unknown>;
    (badMultiArray.executiveSummary as Record<string, unknown>).headline = ['part one', 'part two'];
    expect(
      validateAndNormalizeLlmBriefWithReason(badMultiArray, { domains: SAMPLE_DOMAINS, persona: 'revops' }, 0)
    ).toEqual({ ok: false, reason: 'schema' });
  });

  it('HLO-1388: replaces benign B2B soft words (leverage/streamline) cleanly while hard-blocking strong AI cliches', async () => {
    expect(
      sanitizeSoftB2bWords(
        'Leverage DNS telemetry by leveraging SPF counts to streamline, streamlined, and streamlining STREAMLINE workflows.'
      )
    ).toBe(
      'Use DNS telemetry by using SPF counts to simplify, simplified, and simplifying SIMPLIFY workflows.'
    );

    const softLlm = makeValidLlmFixture();
    softLlm.executiveSummary.headline = 'Leverage Vercel 8/10 SPF caution to streamline RevOps outreach';
    softLlm.pitchAngles[0].angleCopy = 'Teams leveraging RFC 7208 proof get streamlined reviews while streamlining handoffs.';
    softLlm.outreachPack.coldEmail.body =
      'Public DNS on vercel.com shows 8/10 SPF lookups and Anthropic TXT records.\n\nWorth leveraging this breakdown to streamline your review?';

    const softRes = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
      { AI_API_KEY: 'sk-test', AI_BASE_URL: 'https://mock-llm.invalid/v1' },
      vi.fn(async () =>
        Response.json({ choices: [{ message: { content: JSON.stringify(softLlm) } }] })
      ) as unknown as typeof fetch
    );
    expect(softRes.status).toBe(200);
    expect(softRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('none');
    const softData = (await softRes.json()) as AiAuditBriefResponse;
    expect(softData.mode).toBe('ai');
    expect(softData.executiveSummary.headline).toBe('Use Vercel 8/10 SPF caution to simplify RevOps outreach');
    expect(softData.pitchAngles[0].angleCopy).toBe('Teams using RFC 7208 proof get simplified reviews while simplifying handoffs.');
    expect(softData.outreachPack.coldEmail.body).toContain('using this breakdown to simplify your review?');
    expect(BANNED_AI_WORDS_RE.test(JSON.stringify(softData))).toBe(false);

    // Hard AI cliches must STILL trigger deterministic fallback with X-AI-Fallback-Reason: banned_word
    for (const cliche of ['delve', 'tapestry', 'seamlessly', 'game-changer', 'unlock the power']) {
      const bad = makeValidLlmFixture();
      bad.executiveSummary.headline = `How teams ${cliche} on vercel.com DNS posture`;
      const res = await handleAiAuditBrief(
        makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
        { AI_API_KEY: 'sk-test', AI_BASE_URL: 'https://mock-llm.invalid/v1' },
        vi.fn(async () =>
          Response.json({ choices: [{ message: { content: JSON.stringify(bad) } }] })
        ) as unknown as typeof fetch
      );
      expect(res.status, cliche).toBe(200);
      expect(res.headers.get(AI_FALLBACK_REASON_HEADER), cliche).toBe('banned_word');
      expect(((await res.json()) as AiAuditBriefResponse).mode, cliche).toBe('deterministic');
    }
  });

  it('HLO-1388: emits all 9 fixed X-AI-Fallback-Reason enum values with zero PII/secret leakage and 100% hard PII block', async () => {
    const validReply = makeValidLlmFixture();
    const env = { AI_API_KEY: 'sk-secret-never-leak-999', AI_BASE_URL: 'https://mock-llm.invalid/v1' };

    // 1. no_key
    const noKeyRes = await handleAiAuditBrief(makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }), {});
    expect(noKeyRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('no_key');
    expect(((await noKeyRes.json()) as AiAuditBriefResponse).mode).toBe('deterministic');

    // 2. none
    const noneRes = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
      env,
      vi.fn(async () => Response.json({ choices: [{ message: { content: JSON.stringify(validReply) } }] })) as unknown as typeof fetch
    );
    expect(noneRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('none');
    expect(((await noneRes.json()) as AiAuditBriefResponse).mode).toBe('ai');

    // 3. timeout
    const timeoutRes = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
      env,
      vi.fn(async () => {
        throw new DOMException('Timed out', 'AbortError');
      }) as unknown as typeof fetch
    );
    expect(timeoutRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('timeout');
    expect(((await timeoutRes.json()) as AiAuditBriefResponse).mode).toBe('deterministic');

    // 4. upstream_http
    const httpRes = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
      env,
      vi.fn(async () => new Response('secret upstream body', { status: 502 })) as unknown as typeof fetch
    );
    expect(httpRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('upstream_http');
    expect(((await httpRes.json()) as AiAuditBriefResponse).mode).toBe('deterministic');

    // 5. json_parse
    const jsonParseRes = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
      env,
      vi.fn(async () => Response.json({ choices: [{ message: { content: 'Not JSON at all' } }] })) as unknown as typeof fetch
    );
    expect(jsonParseRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('json_parse');
    expect(((await jsonParseRes.json()) as AiAuditBriefResponse).mode).toBe('deterministic');

    // 6. schema
    const schemaRes = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
      env,
      vi.fn(async () => Response.json({ choices: [{ message: { content: JSON.stringify({ executiveSummary: {} }) } }] })) as unknown as typeof fetch
    );
    expect(schemaRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('schema');
    expect(((await schemaRes.json()) as AiAuditBriefResponse).mode).toBe('deterministic');

    // 7. pii (email, phone, CRM ID — 100% hard block even in long body tail)
    for (const leakedPii of [
      'Reach maya@stripe.com directly about vercel.com.',
      'Call 415-555-0192 regarding vercel.com SPF.',
      'Reference Salesforce record 001Dn000003AbCdE on vercel.com.',
    ]) {
      const piiLlm = makeValidLlmFixture();
      piiLlm.outreachPack.coldEmail.body = `${'Public DNS signal review for vercel.com. '.repeat(14)}${leakedPii}`;
      const piiRes = await handleAiAuditBrief(
        makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
        env,
        vi.fn(async () => Response.json({ choices: [{ message: { content: JSON.stringify(piiLlm) } }] })) as unknown as typeof fetch
      );
      expect(piiRes.status).toBe(200);
      expect(piiRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('pii');
      const piiText = await piiRes.text();
      expect(piiText).not.toContain('maya@stripe.com');
      expect(piiText).not.toContain('415-555-0192');
      expect(piiText).not.toContain('001Dn000003AbCdE');
      expect(piiText).not.toContain('sk-secret-never-leak-999');
      expect((JSON.parse(piiText) as AiAuditBriefResponse).mode).toBe('deterministic');
    }

    // 8. banned_word
    const bannedLlm = makeValidLlmFixture();
    bannedLlm.securityGapCard.urgentFinding = 'This tapestry of DNS gaps needs attention.';
    const bannedRes = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
      env,
      vi.fn(async () => Response.json({ choices: [{ message: { content: JSON.stringify(bannedLlm) } }] })) as unknown as typeof fetch
    );
    expect(bannedRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('banned_word');
    expect(((await bannedRes.json()) as AiAuditBriefResponse).mode).toBe('deterministic');

    // 9. unverified_vendor
    const vendorLlm = makeValidLlmFixture();
    vendorLlm.securityGapCard.dmarcRisk = 'Detected Mimecast gateway on vercel.com.';
    const vendorRes = await handleAiAuditBrief(
      makePost({ domains: SAMPLE_DOMAINS, persona: 'revops' }),
      env,
      vi.fn(async () => Response.json({ choices: [{ message: { content: JSON.stringify(vendorLlm) } }] })) as unknown as typeof fetch
    );
    expect(vendorRes.headers.get(AI_FALLBACK_REASON_HEADER)).toBe('unverified_vendor');
    expect(((await vendorRes.json()) as AiAuditBriefResponse).mode).toBe('deterministic');
  });
});
