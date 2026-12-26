import type {
  AccountIcpAssessment,
  AiBridgePayload,
  AiPromptProvider,
  Category,
  DomainScanResult,
  IcpPlaybook,
  OutreachChannel,
  OutreachPersona,
  ParsedSheet,
  SpfAuditReport,
  ZeroHallucinationPrompt,
} from './types';
import { getDetectedVendors, getVendorExtensionStats } from './domainSignals';
import { getVendorSpec } from './vendorCatalog';
import { computeMaturityScorecard } from './maturityScoring';
import { auditSpfRecord } from './spfAudit';
import {
  BUILTIN_ICP_PLAYBOOKS,
  SPEND_ESTIMATE_DISCLOSURE,
  evaluateAccountIcp,
  formatUsdFloorRange,
} from './icpPlaybooks';
import { formatHumanUtcDate } from './outreachTemplates';

const MAX_DEEPLINK_PROMPT_CHARS = 3400;

const PERSONA_LABELS: Record<OutreachPersona, string> = {
  engineering: 'VP Engineering / Head of Platform',
  revops: 'VP RevOps / GTM Systems Lead',
  security: 'CISO / Head of IT Security',
};

const CHANNEL_INSTRUCTIONS: Record<OutreachChannel, { label: string; contract: string }> = {
  'cold-email': {
    label: 'Cold Email',
    contract:
      'Write a concise cold email (subject line + 2 short paragraphs, strictly <= 85 words total) grounded only in the verified signals above.',
  },
  'linkedin-dm': {
    label: 'LinkedIn DM',
    contract:
      'Write a single conversational LinkedIn DM strictly <= 280 characters total, referencing at most 2 verified vendors or auth signals.',
  },
  'pre-call-brief': {
    label: 'Pre-Call Brief',
    contract:
      'Output: (1) 1-sentence opening hypothesis, (2) 3 concrete discovery questions, and (3) 2 technical risk or governance checks tied directly to the verified DNS facts.',
  },
};

/**
 * Builds a single-account Clay / webhook-ready JSON object strictly from
 * verified public DNS signals, RFC 7208 SPF diagnostics, and optional ICP scoring.
 */
export function buildClayWebhookPayload(
  result: DomainScanResult,
  options: {
    playbook?: IcpPlaybook | null;
    extraColumns?: Record<string, string>;
  } = {}
): AiBridgePayload {
  const host = result.normalizedHost || result.host;
  const maturity = computeMaturityScorecard(result);
  const spfAudit = auditSpfRecord(result);
  const extStats = getVendorExtensionStats(result);
  const thirdParty = getDetectedVendors(result).filter((v) => !v.isSelfVerification);
  const playbook = options.playbook ?? null;
  const assessment = evaluateAccountIcp(result, playbook ?? BUILTIN_ICP_PLAYBOOKS[0]);

  const vendors = thirdParty
    .filter((v) => v.category !== 'auth')
    .map((v) => {
      const spec = getVendorSpec(v.name);
      return {
        id: spec?.id ?? v.name.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        name: v.name,
        category: v.category as Category,
        confidence: v.highestConfidence,
        recordTypes: [...v.recordTypes],
        extensionVisible: spec?.extensionVisible ?? (false as const),
        evidence: v.bestExcerpt,
      };
    });

  const payload: AiBridgePayload = {
    schema: 'bulktechstack.v3.account',
    capturedUtc: result.checkedUtc,
    host,
    status: result.status,
    resolver: result.resolverUsed,
    latencyMs: result.latencyMs,
    subProbed: Boolean(result.subProbed),
    caaIssuers: [...(result.caaIssuers ?? [])],
    emailAuth: {
      dmarcPolicy: result.dmarcPolicy,
      hasSpf: result.hasSpf,
      grade: maturity.emailAuthGrade,
      spfStatus: spfAudit.status,
      spfLookupCount: spfAudit.lookupCount,
      spfQualifier: spfAudit.qualifier,
    },
    maturity: {
      composite: maturity.composite,
      aiReadiness: maturity.aiReadiness,
      emailAuthScore: maturity.emailAuthScore,
      securityDepth: maturity.securityDepth,
    },
    blindSpot: {
      dnsOnlyCount: extStats.blindSpotCount,
      partialCount: extStats.partialCount,
      blindSpotPct: extStats.blindSpotPct,
    },
    estAnnualFootprintUsd: {
      min: assessment.estAnnualFootprintUsd[0],
      max: assessment.estAnnualFootprintUsd[1],
      disclosure: SPEND_ESTIMATE_DISCLOSURE,
    },
    vendors,
  };

  if (playbook) {
    payload.icp = {
      playbookId: playbook.id,
      playbookName: playbook.name,
      mode: playbook.mode,
      fitScore: assessment.fitScore,
      priorityTier: assessment.priorityTier,
      matchedHooks: assessment.matchedHooks.map((h) => h.label),
    };
  }

  if (options.extraColumns && Object.keys(options.extraColumns).length > 0) {
    payload.crmColumns = { ...options.extraColumns };
  }

  return payload;
}

/**
 * Serializes a full batch sheet + scan results into a Clay-ready JSON string
 * preserving all custom CRM columns alongside verified DNS intelligence.
 */
export function buildBatchClayJson(
  sheet: ParsedSheet,
  results: Record<string, DomainScanResult>,
  playbook?: IcpPlaybook | null
): string {
  const rows: AiBridgePayload[] = [];
  for (const row of sheet.rows) {
    if (row.isInvalid || !row.host) continue;
    const res = results[row.host];
    if (!res) continue;
    rows.push(
      buildClayWebhookPayload(res, {
        playbook,
        extraColumns: row.extraColumns,
      })
    );
  }
  return JSON.stringify(
    {
      schema: 'bulktechstack.v3.batch',
      sourceName: sheet.sourceName,
      count: rows.length,
      disclosure: SPEND_ESTIMATE_DISCLOSURE,
      accounts: rows,
    },
    null,
    2
  );
}

/**
 * Flexible Clay JSON serializer accepting a single DomainScanResult, an array,
 * or a host-indexed map (with optional ParsedSheet & ICP playbook).
 */
export function buildClayJsonPayload(
  input: DomainScanResult | DomainScanResult[] | Record<string, DomainScanResult>,
  options: {
    sheet?: ParsedSheet;
    playbook?: IcpPlaybook | null;
    extraColumns?: Record<string, string>;
  } = {}
): string {
  if (options.sheet && !Array.isArray(input) && !('normalizedHost' in input)) {
    return buildBatchClayJson(options.sheet, input as Record<string, DomainScanResult>, options.playbook);
  }

  if (!Array.isArray(input) && 'normalizedHost' in input) {
    return JSON.stringify(
      buildClayWebhookPayload(input as DomainScanResult, {
        playbook: options.playbook,
        extraColumns: options.extraColumns,
      }),
      null,
      2
    );
  }

  const list: DomainScanResult[] = Array.isArray(input)
    ? input
    : Object.values(input);

  const accounts = list.map((res) =>
    buildClayWebhookPayload(res, {
      playbook: options.playbook,
      extraColumns: options.extraColumns,
    })
  );

  return JSON.stringify(
    {
      schema: 'bulktechstack.v3.batch',
      count: accounts.length,
      disclosure: SPEND_ESTIMATE_DISCLOSURE,
      accounts,
    },
    null,
    2
  );
}

function buildGroundedPromptInternal(
  result: DomainScanResult,
  persona: OutreachPersona,
  channel: OutreachChannel,
  assessment: AccountIcpAssessment | null,
  playbook: IcpPlaybook | null,
  spfAudit: SpfAuditReport
): ZeroHallucinationPrompt {
  const host = result.normalizedHost || result.host;
  const dateLabel = formatHumanUtcDate(result.checkedUtc);
  const extStats = getVendorExtensionStats(result);
  const coreVendors = getDetectedVendors(result).filter(
    (v) => !v.isSelfVerification && v.category !== 'auth'
  );

  const factLines: string[] = [];
  for (const sig of coreVendors) {
    const spec = getVendorSpec(sig.name);
    const visTag = spec?.extensionVisible === 'partial' ? 'partial DOM' : 'DNS-only';
    factLines.push(
      `- ${sig.name} [${sig.recordTypes.join('/')}, ${sig.highestConfidence} confidence, ${visTag}]: ${sig.bestExcerpt}`
    );
  }

  factLines.push(
    `- DMARC Policy (_dmarc TXT): ${result.dmarcPolicy ?? 'None published'}`
  );
  factLines.push(
    `- SPF Audit (RFC 7208 TXT): ${spfAudit.status} (${spfAudit.lookupCount}/10 direct lookups, qualifier ${spfAudit.qualifier}${spfAudit.multipleSpfRecords ? `, ${spfAudit.spfRecordCount} duplicate v=spf1 records` : ''})`
  );

  if (result.caaIssuers && result.caaIssuers.length > 0) {
    factLines.push(`- PKI CAA Authorities (CAA): ${result.caaIssuers.join(', ')}`);
  }

  const subMatches = (result.subdomainProbes ?? []).filter(
    (p) => p.status === 'ok' && p.targets.length > 0
  );
  for (const probe of subMatches) {
    factLines.push(
      `- Subdomain Probe (${probe.qname} CNAME): ${probe.targets.join(', ')}${probe.matchedVendors.length > 0 ? ` [Matched: ${probe.matchedVendors.join(', ')}]` : ''}`
    );
  }

  if (assessment) {
    const motionLabel =
      assessment.mode === 'sell-against' ? 'Sell against' : 'Sell alongside';
    factLines.push(
      `- ICP Fit (${playbook?.name ?? assessment.playbookId}, ${motionLabel}): ${assessment.priorityTier} (${assessment.fitScore}/100); Est. SaaS Floor ${formatUsdFloorRange(assessment.estAnnualFootprintUsd)}`
    );
    for (const hook of assessment.matchedHooks.slice(0, 4)) {
      factLines.push(`- Playbook Cue (${hook.label}): ${hook.cue}`);
    }
  }

  const personaTitle = PERSONA_LABELS[persona];
  const channelSpec = CHANNEL_INSTRUCTIONS[channel];

  const promptText = [
    `ROLE`,
    `You are a B2B RevOps outbound writer drafting a ${channelSpec.label} for ${personaTitle} at ${host} (captured ${dateLabel} via public RFC 8484 DNS).`,
    ``,
    `VERIFIED PUBLIC DNS FACTS ONLY (${factLines.length} grounded facts; ${extStats.blindSpotPct}% DNS-only blind-spot)`,
    ...factLines,
    ``,
    `STRICT ANTI-HALLUCINATION RULES`,
    `- Use ONLY the vendors, DNS posture, and playbook cues listed above.`,
    `- NEVER invent employee counts, funding rounds, ARR, contract renewal dates, seat counts, or unverified tools.`,
    `- Treat DNS TXT verification tokens as verified workspace or infrastructure claims, never as proof of contracted seat volume.`,
    `- Avoid exclamation marks, generic buzzwords, and arrow glyphs.`,
    ``,
    `OUTPUT CONTRACT`,
    `- ${channelSpec.contract}`,
  ].join('\n');

  const estimatedTokens = Math.ceil(promptText.length / 4);
  const canDeepLink = promptText.length <= MAX_DEEPLINK_PROMPT_CHARS;
  const encoded = canDeepLink ? encodeURIComponent(promptText) : '';

  return {
    host,
    persona,
    channel,
    promptText,
    factCount: factLines.length,
    groundedVendors: coreVendors.map((v) => v.name),
    estimatedTokens,
    claudeUrl: canDeepLink ? `https://claude.ai/new?q=${encoded}` : null,
    chatgptUrl: canDeepLink ? `https://chatgpt.com/?q=${encoded}` : null,
  };
}

/**
 * Blueprint Section 3.6 primary Zero-Hallucination LLM prompt builder.
 */
export function buildZeroHallucinationPrompt(
  result: DomainScanResult,
  options: {
    persona: OutreachPersona;
    channel: OutreachChannel;
    playbook?: IcpPlaybook | null;
    provider?: AiPromptProvider;
  }
): ZeroHallucinationPrompt {
  const playbook = options.playbook ?? null;
  const assessment = playbook ? evaluateAccountIcp(result, playbook) : null;
  const spfAudit = auditSpfRecord(result);
  return buildGroundedPromptInternal(
    result,
    options.persona,
    options.channel,
    assessment,
    playbook,
    spfAudit
  );
}

/**
 * Ergonomic wrapper accepting precomputed AccountIcpAssessment and SpfAuditReport directly.
 */
export function buildZeroHallucinationLlmPrompt(
  result: DomainScanResult,
  assessment?: AccountIcpAssessment | null,
  spfAudit?: SpfAuditReport | null,
  options: {
    persona?: OutreachPersona;
    channel?: OutreachChannel;
    provider?: AiPromptProvider;
  } = {}
): ZeroHallucinationPrompt {
  const resolvedSpf = spfAudit ?? auditSpfRecord(result);
  const persona = options.persona ?? 'engineering';
  const channel = options.channel ?? 'cold-email';
  return buildGroundedPromptInternal(
    result,
    persona,
    channel,
    assessment ?? null,
    null,
    resolvedSpf
  );
}
