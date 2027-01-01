import type { DomainScanResult } from '../engine/types';
import { getDetectedVendors, getVendorExtensionStats } from '../engine/domainSignals';
import { computeMaturityScorecard } from '../engine/maturityScoring';
import { auditSpfRecord } from '../engine/spfAudit';
import {
  buildPrivacyGuaranteeText,
  generateDeterministicAuditBrief,
  sanitizeAndValidateAuditRequest,
  sanitizeFreeTextPii,
  type AiAuditBriefRequest,
  type AiAuditBriefResponse,
  type AiAuditDomainInput,
  type AuditPersona,
  type AuditRiskLevel,
  type PitchAngleItem,
} from '../../worker/aiAuditBrief';

export type {
  AiAuditBriefRequest,
  AiAuditBriefResponse,
  AiAuditDomainInput,
  AuditPersona,
  AuditRiskLevel,
  PitchAngleItem,
};

export type SampleAuditPresetId = 'enterprise-saas' | 'fintech-security' | 'ai-devtools';

export interface SampleAuditPreset {
  id: SampleAuditPresetId;
  label: string;
  shortLabel: string;
  defaultPersona: AuditPersona;
  tagline: string;
  domains: AiAuditDomainInput[];
}

export const SAMPLE_AUDIT_PRESETS: readonly SampleAuditPreset[] = [
  {
    id: 'enterprise-saas',
    label: 'Enterprise SaaS Stack',
    shortLabel: 'Enterprise SaaS',
    defaultPersona: 'revops',
    tagline: '4 enterprise SaaS domains · AI TXT tokens, SPF 8/10 caution & mixed DMARC',
    domains: [
      {
        host: 'stripe.com',
        vendors: ['Anthropic', 'Cursor', 'OpenAI', 'Google Workspace', 'AWS Route 53', 'Cloudflare', 'Fastly', 'DocuSign', 'Qualtrics', 'Greenhouse'],
        dmarcPolicy: 'p=reject',
        hasSpf: true,
        spfLookupCount: 3,
        spfStatus: 'safe',
        caaIssuers: ['Amazon Trust Services', 'DigiCert'],
        blindSpotPct: 86,
        maturityComposite: 91,
      },
      {
        host: 'figma.com',
        vendors: ['Anthropic', 'Cursor', 'OpenAI', 'Wiz', '1Password', 'LaunchDarkly', 'Segment', 'Drift', 'Zendesk', 'AWS Route 53'],
        dmarcPolicy: 'p=quarantine',
        hasSpf: true,
        spfLookupCount: 4,
        spfStatus: 'safe',
        caaIssuers: ['Amazon Trust Services', 'Google Trust Services', "Let's Encrypt"],
        blindSpotPct: 81,
        maturityComposite: 82,
      },
      {
        host: 'vercel.com',
        vendors: ['Anthropic', 'Cursor', 'OpenAI', 'Salesforce', 'Adobe Marketo', 'Amazon SES', 'SendGrid', 'Postmark', 'Mixpanel', 'DocuSign'],
        dmarcPolicy: 'p=quarantine',
        hasSpf: true,
        spfLookupCount: 8,
        spfStatus: 'warning',
        caaIssuers: ['GlobalSign', 'Google Trust Services', "Let's Encrypt", 'Sectigo'],
        blindSpotPct: 80,
        maturityComposite: 74,
      },
      {
        host: 'hubspot.com',
        vendors: ['Cursor', 'OpenAI', 'Perplexity', 'Okta', 'Jamf', 'OneTrust', 'Cloudflare', 'Atlassian', 'DocuSign', 'Zapier'],
        dmarcPolicy: 'p=reject',
        hasSpf: true,
        spfLookupCount: 1,
        spfStatus: 'safe',
        caaIssuers: [],
        blindSpotPct: 88,
        maturityComposite: 87,
      },
    ],
  },
  {
    id: 'fintech-security',
    label: 'FinTech Security Audit',
    shortLabel: 'FinTech Security',
    defaultPersona: 'security',
    tagline: '4 fintech domains · SPF PermError risk, DMARC enforcement gaps & PKI CAA contrast',
    domains: [
      {
        host: 'northstar-pay.io',
        vendors: ['Okta', 'Proofpoint', 'Salesforce', 'Adobe Marketo', 'SendGrid', 'Zendesk', 'HubSpot', 'AWS Route 53', 'Cloudflare'],
        dmarcPolicy: 'p=none',
        hasSpf: true,
        spfLookupCount: 11,
        spfStatus: 'overflow',
        caaIssuers: [],
        blindSpotPct: 85,
        maturityComposite: 48,
      },
      {
        host: 'ledgerflow.com',
        vendors: ['Wiz', '1Password', 'Okta', 'Anthropic', 'Google Workspace', 'Postmark', 'Stripe', 'Datadog'],
        dmarcPolicy: 'p=quarantine',
        hasSpf: true,
        spfLookupCount: 8,
        spfStatus: 'warning',
        caaIssuers: ['DigiCert'],
        blindSpotPct: 82,
        maturityComposite: 73,
      },
      {
        host: 'clearvault.io',
        vendors: ['CrowdStrike', 'Proofpoint', 'Vanta', 'Microsoft 365', 'AWS Route 53', 'DocuSign', 'Snowflake'],
        dmarcPolicy: 'p=reject',
        hasSpf: true,
        spfLookupCount: 5,
        spfStatus: 'safe',
        caaIssuers: ['DigiCert', 'Amazon Trust Services'],
        blindSpotPct: 91,
        maturityComposite: 89,
      },
      {
        host: 'meridian-treasury.com',
        vendors: ['Google Workspace', 'HubSpot', 'Intercom', 'Mailgun', 'DocuSign', 'Cloudflare'],
        dmarcPolicy: null,
        hasSpf: true,
        spfLookupCount: 6,
        spfStatus: 'safe',
        caaIssuers: [],
        blindSpotPct: 75,
        maturityComposite: 42,
      },
    ],
  },
  {
    id: 'ai-devtools',
    label: 'AI-First DevTools',
    shortLabel: 'AI-First DevTools',
    defaultPersona: 'engineering',
    tagline: '4 developer-first domains · Anthropic/OpenAI/Cursor TXT tokens & 84% extension blind-spot',
    domains: [
      {
        host: 'linear.app',
        vendors: ['Anthropic', 'Cursor', 'OpenAI', 'LaunchDarkly', 'Cloudflare', 'Google Workspace', 'Postmark', 'HubSpot', 'Amazon SES', 'Slack'],
        dmarcPolicy: 'p=reject',
        hasSpf: true,
        spfLookupCount: 4,
        spfStatus: 'safe',
        caaIssuers: [],
        blindSpotPct: 86,
        maturityComposite: 85,
      },
      {
        host: 'raycast-dev.io',
        vendors: ['Anthropic', 'OpenAI', 'GitHub', 'Vercel', 'Cloudflare', 'Sentry', 'Resend', 'Linear'],
        dmarcPolicy: 'p=quarantine',
        hasSpf: true,
        spfLookupCount: 5,
        spfStatus: 'safe',
        caaIssuers: ["Let's Encrypt", 'Google Trust Services'],
        blindSpotPct: 84,
        maturityComposite: 80,
      },
      {
        host: 'vectorpipe.dev',
        vendors: ['Anthropic', 'Cursor', 'Datadog', 'GitHub', 'AWS Route 53', 'PostHog', 'SendGrid', 'Stripe'],
        dmarcPolicy: 'p=none',
        hasSpf: true,
        spfLookupCount: 9,
        spfStatus: 'warning',
        caaIssuers: ['Amazon Trust Services'],
        blindSpotPct: 81,
        maturityComposite: 68,
      },
      {
        host: 'buildgrid.ai',
        vendors: ['OpenAI', 'Perplexity', 'Vercel', 'GitHub', 'Cloudflare', 'Postman', 'Notion', 'Amazon SES'],
        dmarcPolicy: 'p=reject',
        hasSpf: true,
        spfLookupCount: 3,
        spfStatus: 'safe',
        caaIssuers: ['DigiCert', "Let's Encrypt"],
        blindSpotPct: 87,
        maturityComposite: 88,
      },
    ],
  },
];

export const PERSONA_OPTIONS: ReadonlyArray<{
  id: AuditPersona;
  label: string;
  title: string;
  focus: string;
}> = [
  {
    id: 'revops',
    label: 'VP RevOps',
    title: 'VP RevOps / GTM Systems',
    focus: 'Territory tiering, GTM stack sprawl & outbound deliverability',
  },
  {
    id: 'security',
    label: 'CISO / Security',
    title: 'CISO / Head of Security',
    focus: 'DMARC enforcement, RFC 7208 SPF overflow, CAA PKI & shadow SaaS',
  },
  {
    id: 'engineering',
    label: 'VP Engineering',
    title: 'VP Engineering / Platform',
    focus: 'AI workspace governance, cloud edge & transactional reliability',
  },
];

export class AiAuditBriefError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'AiAuditBriefError';
    this.code = code;
    this.status = status;
  }
}

/**
 * Extracts strictly Zero-PII public DNS signals from BulkTechStack scan results.
 * Never reads or forwards CRM Account IDs, custom CSV columns, emails, or names.
 */
export function mapScanResultsToAuditDomains(
  results: Record<string, DomainScanResult>,
  limit = 10
): AiAuditDomainInput[] {
  const valid = Object.values(results).filter(
    (res) =>
      res.status !== 'Invalid' &&
      res.status !== 'Deferred' &&
      res.status !== 'Inconclusive' &&
      res.status !== 'Domain not found'
  );

  return valid.slice(0, Math.max(1, Math.min(10, limit))).map((res) => {
    const vendors = getDetectedVendors(res)
      .filter((sig) => !sig.isSelfVerification)
      .map((sig) => sig.name)
      .slice(0, 32);
    const spf = auditSpfRecord(res);
    const ext = getVendorExtensionStats(res);
    const maturity = computeMaturityScorecard(res);

    return {
      host: res.normalizedHost || res.host,
      vendors,
      dmarcPolicy: res.dmarcPolicy,
      hasSpf: res.hasSpf,
      spfLookupCount: spf.lookupCount,
      spfStatus: spf.status,
      caaIssuers: [...(res.caaIssuers ?? [])],
      blindSpotPct: ext.blindSpotPct,
      maturityComposite: maturity.composite,
    };
  });
}

export function buildInstantLocalAuditBrief(
  request: AiAuditBriefRequest
): AiAuditBriefResponse {
  const validated = sanitizeAndValidateAuditRequest(request);
  if (!validated.ok) {
    throw new AiAuditBriefError(validated.error, validated.message, validated.status);
  }
  return generateDeterministicAuditBrief(validated.data, validated.strippedPiiCount);
}

export interface FetchAiAuditBriefResult {
  brief: AiAuditBriefResponse;
  source: 'api' | 'local-fallback';
  notice?: string;
}

/**
 * Calls POST /api/ai-audit-brief with Zero-PII pre-sanitization and seamless
 * client-side deterministic fallback when running offline or in static preview.
 */
export async function fetchAiAuditBrief(
  request: AiAuditBriefRequest,
  options: { fetchImpl?: typeof fetch; signal?: AbortSignal } = {}
): Promise<FetchAiAuditBriefResult> {
  const cleanGoal = request.goal ? sanitizeFreeTextPii(request.goal) : { text: '', strippedCount: 0 };
  const preCleaned: AiAuditBriefRequest = {
    domains: request.domains.slice(0, 10),
    persona: request.persona,
    ...(cleanGoal.text ? { goal: cleanGoal.text } : {}),
  };

  const validated = sanitizeAndValidateAuditRequest(preCleaned);
  if (!validated.ok) {
    throw new AiAuditBriefError(validated.error, validated.message, validated.status);
  }

  const totalLocalStripped = validated.strippedPiiCount + cleanGoal.strippedCount;
  const fetchFn = options.fetchImpl ?? fetch;

  try {
    const response = await fetchFn('/api/ai-audit-brief', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validated.data),
      signal: options.signal,
    });

    if (options.signal?.aborted) {
      throw Object.assign(new Error('Request aborted'), { name: 'AbortError' });
    }

    if (response.ok) {
      const payload = (await response.json()) as AiAuditBriefResponse;
      if (options.signal?.aborted) {
        throw Object.assign(new Error('Request aborted'), { name: 'AbortError' });
      }
      if (
        payload &&
        payload.executiveSummary &&
        payload.securityGapCard &&
        Array.isArray(payload.pitchAngles) &&
        payload.pitchAngles.length === 3 &&
        payload.outreachPack
      ) {
        const serverStripped = payload.strippedPiiCount ?? 0;
        const mergedStripped = serverStripped + totalLocalStripped;
        return {
          brief: {
            ...payload,
            strippedPiiCount: mergedStripped,
            ...(mergedStripped > serverStripped
              ? { privacyGuarantee: buildPrivacyGuaranteeText(mergedStripped) }
              : {}),
          },
          source: 'api',
        };
      }
    }

    if (response.status === 400 || response.status === 413 || response.status === 429) {
      const errBody = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (errBody?.error === 'PII_REJECTED') {
        throw new AiAuditBriefError(
          'PII_REJECTED',
          errBody.message ?? 'Personal or CRM identifier fields are blocked by Zero-PII policy.',
          400
        );
      }
      if (response.status === 429) {
        const fallback = generateDeterministicAuditBrief(validated.data, totalLocalStripped);
        return {
          brief: fallback,
          source: 'local-fallback',
          notice: 'API rate limit reached — rendered instantaneously via local deterministic DNS engine.',
        };
      }
    }
  } catch (err) {
    if (err instanceof AiAuditBriefError) throw err;
    if (options.signal?.aborted || (err instanceof Error && err.name === 'AbortError')) throw err;
  }

  const fallbackBrief = generateDeterministicAuditBrief(validated.data, totalLocalStripped);
  return {
    brief: fallbackBrief,
    source: 'local-fallback',
    notice: 'Generated locally via deterministic DNS brief engine (offline/static preview compatible).',
  };
}

export function formatAuditBriefMarkdown(
  brief: AiAuditBriefResponse,
  domains: readonly AiAuditDomainInput[],
  batchLabel: string
): string {
  const personaOption = PERSONA_OPTIONS.find((p) => p.id === brief.persona);
  const lines: string[] = [
    `# BulkTechStack AI Prospect Tech-Audit & Pitch Brief`,
    ``,
    `- **Batch:** ${batchLabel} (${brief.domainCount} domain${brief.domainCount === 1 ? '' : 's'})`,
    `- **Target Persona:** ${personaOption?.title ?? brief.persona}`,
    `- **Engine Mode:** ${brief.mode === 'ai' ? 'AI Verified Synthesis' : 'Deterministic DNS Engine'}`,
    `- **Stack Health Score:** ${brief.executiveSummary.stackHealthScore}/100 · **Risk Level:** ${brief.executiveSummary.topRiskLevel}`,
    `- **Generated:** ${brief.generatedAt}`,
    `- **Privacy:** ${brief.privacyGuarantee}`,
    ``,
    `## Executive Summary`,
    `**${brief.executiveSummary.headline}**`,
    ``,
    `> ${brief.executiveSummary.extensionBlindSpotEdge}`,
    ``,
    `## DMARC & RFC 7208 SPF Security Gap`,
    `- **Urgent Finding:** ${brief.securityGapCard.urgentFinding}`,
    `- **DMARC Risk:** ${brief.securityGapCard.dmarcRisk}`,
    `- **SPF Risk:** ${brief.securityGapCard.spfRisk}`,
    `- **Discovery Questions:**`,
    ...brief.securityGapCard.discoveryQuestions.map((q, idx) => `  ${idx + 1}. ${q}`),
    ``,
    `## Evidence-Anchored Pitch Angles`,
  ];

  brief.pitchAngles.forEach((angle, idx) => {
    lines.push(
      `### ${idx + 1}. ${angle.title}`,
      `- **Persona Fit:** ${angle.personaFit}`,
      `- **DNS Evidence Cited:** ${angle.evidenceCited.map((e) => `\`${e}\``).join(' · ')}`,
      `- **Strategic Rationale:** ${angle.angleCopy}`,
      `- **Live Talk Track:** ${angle.talkTrack}`,
      ``
    );
  });

  lines.push(
    `## Multi-Channel Outreach Pack`,
    `### Cold Email (${brief.outreachPack.coldEmail.wordCount} words)`,
    `**Subject:** ${brief.outreachPack.coldEmail.subject}`,
    ``,
    brief.outreachPack.coldEmail.body,
    ``,
    `### LinkedIn DM (${brief.outreachPack.linkedinDm.charCount} chars)`,
    brief.outreachPack.linkedinDm.body,
    ``,
    `### Pre-Call Brief`,
    ...brief.outreachPack.preCallBrief.map((bullet) => `- ${bullet}`),
    ``,
    `## Audited Domains (Zero-PII Public DNS Snapshot)`,
    ...domains.map(
      (d) =>
        `- **${d.host}** — DMARC: \`${d.dmarcPolicy ?? 'missing'}\` · SPF: \`${d.spfLookupCount}/10 (${d.spfStatus})\` · Vendors: ${d.vendors.slice(0, 8).join(', ') || 'None'}`
    ),
  );

  return lines.join('\n');
}
