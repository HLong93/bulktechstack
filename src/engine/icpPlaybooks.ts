import type {
  AccountIcpAssessment,
  BatchIcpRollup,
  DomainScanResult,
  IcpMatchedHook,
  IcpPlaybook,
  PlaybookMode,
  PriorityTier,
  VendorSpendEstimate,
} from './types';
import { getDetectedVendors, getVendorExtensionStats } from './domainSignals';
import { getVendorSpec } from './vendorCatalog';
import { auditSpfRecord } from './spfAudit';

export const SPEND_ESTIMATE_DISCLOSURE =
  'Estimated from published entry-to-mid-market annual list pricing for DNS-verified third-party vendors only. Excludes seat counts, negotiated discounts, and tools without public DNS footprints.';

const SEG_VENDOR_NAMES = new Set<string>([
  'Proofpoint',
  'Mimecast',
  'Barracuda Email Security',
]);

export const BUILTIN_ICP_PLAYBOOKS: readonly IcpPlaybook[] = [
  {
    id: 'ai-governance-devsecops',
    name: 'AI Governance & DevSecOps',
    shortLabel: 'AI & DevSecOps',
    mode: 'sell-alongside',
    description:
      'Finds accounts verifying Anthropic, OpenAI, Cursor, Perplexity, or Glean alongside modern cloud engineering stacks.',
    targetVendors: [
      'Anthropic',
      'OpenAI',
      'Cursor',
      'Perplexity',
      'Glean',
      'Hugging Face',
      'Cohere',
      'Dust',
      'Mistral AI',
      'ElevenLabs',
      'Datadog',
      'Snowflake',
      'Databricks',
      'GitHub',
      'GitLab',
      'LaunchDarkly',
    ],
  },
  {
    id: 'legacy-support-crm-ripout',
    name: 'Legacy Support & CRM Rip-Out',
    shortLabel: 'Legacy CRM/Support',
    mode: 'sell-against',
    description:
      'Flags accounts routing mail or help desks through Salesforce, Pardot, Marketo, Zendesk, or Freshdesk.',
    targetVendors: [
      'Salesforce',
      'Pardot',
      'Adobe Marketo',
      'Zendesk',
      'Freshdesk',
      'Qualtrics',
      'Outreach',
      'Salesloft',
    ],
  },
  {
    id: 'email-security-dmarc-hardening',
    name: 'Email Security & DMARC Hardening',
    shortLabel: 'Email & DMARC',
    mode: 'sell-against',
    description:
      'Prioritizes accounts lacking Proofpoint/Mimecast/Barracuda or running weak DMARC (p=none/missing) and risky SPF records.',
    targetVendors: [
      'SendGrid',
      'Mailgun',
      'Mailchimp',
      'Salesforce',
      'HubSpot',
      'Zendesk',
      'Amazon SES',
    ],
    policyTriggers: {
      weakOrMissingDmarc: true,
      spfWarningOrOverflow: true,
      missingSeg: true,
    },
  },
  {
    id: 'enterprise-zerotrust-expansion',
    name: 'Enterprise Zero-Trust Expansion',
    shortLabel: 'Zero-Trust',
    mode: 'sell-alongside',
    description:
      'Surfaces high-ACV accounts verifying Okta, Wiz, 1Password, Jamf, OneTrust, Vanta, Drata, Datadog, or Snowflake.',
    targetVendors: [
      'Okta',
      'Wiz',
      '1Password',
      'Jamf',
      'OneTrust',
      'Vanta',
      'Drata',
      'CrowdStrike',
      'Snyk',
      'Tailscale',
      'Datadog',
      'Snowflake',
      'Proofpoint',
      'Mimecast',
    ],
  },
] as const;

export function getPlaybookById(id: string): IcpPlaybook {
  const found = BUILTIN_ICP_PLAYBOOKS.find((p) => p.id === id);
  return found ?? BUILTIN_ICP_PLAYBOOKS[0];
}

export function buildCustomPlaybook(
  mode: PlaybookMode,
  targetVendors: string[],
  options: {
    name?: string;
    weakOrMissingDmarc?: boolean;
    spfWarningOrOverflow?: boolean;
  } = {}
): IcpPlaybook {
  const uniqueTargets = Array.from(
    new Set(targetVendors.map((v) => v.trim()).filter(Boolean))
  ).slice(0, 12);

  const hasPolicies = Boolean(
    options.weakOrMissingDmarc || options.spfWarningOrOverflow
  );

  return {
    id: `custom-${mode}`,
    name:
      options.name?.trim() ||
      (mode === 'sell-against'
        ? `Custom Sell Against (${uniqueTargets.length})`
        : `Custom Sell Alongside (${uniqueTargets.length})`),
    shortLabel: mode === 'sell-against' ? 'Custom Displace' : 'Custom Co-Sell',
    mode,
    description:
      mode === 'sell-against'
        ? 'Custom displacement playbook scoring accounts running selected competitor or legacy vendors.'
        : 'Custom co-sell playbook scoring accounts running selected complementary ecosystem vendors.',
    targetVendors: uniqueTargets,
    policyTriggers: hasPolicies
      ? {
          weakOrMissingDmarc: Boolean(options.weakOrMissingDmarc),
          spfWarningOrOverflow: Boolean(options.spfWarningOrOverflow),
        }
      : undefined,
    isCustom: true,
  };
}

function formatUsdCompact(amount: number): string {
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    const rounded = Math.round(millions * 10) / 10;
    return `$${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}M`;
  }
  if (amount >= 1_000) {
    return `$${Math.round(amount / 1_000)}k`;
  }
  return `$${Math.round(amount)}`;
}

/** Format an annual USD tier floor range cleanly, e.g. `$84k–$260k/yr` or `—`. */
export function formatUsdFloorRange(range: readonly [number, number]): string {
  const [low, high] = range;
  if (high <= 0) return '—';
  if (low === high) return `${formatUsdCompact(low)}/yr`;
  return `${formatUsdCompact(low)}–${formatUsdCompact(high)}/yr`;
}

function classifyPriorityTier(score: number): PriorityTier {
  if (score >= 70) return 'Hot';
  if (score >= 40) return 'Warm';
  return 'Monitor';
}

/**
 * Deterministic ICP fit & honest SaaS floor assessment derived strictly from
 * verified third-party DNS signals and public entry-to-mid-market list pricing.
 */
export function evaluateAccountIcp(
  result: DomainScanResult,
  playbook: IcpPlaybook
): AccountIcpAssessment {
  const host = result.normalizedHost || result.host;
  const thirdPartyVendors = getDetectedVendors(result);
  const coreVendors = thirdPartyVendors.filter((v) => !v.isSelfVerification);
  const extStats = getVendorExtensionStats(result);
  const spfAudit = auditSpfRecord(result);

  // Build itemized honest SaaS floor across ALL priced core third-party vendors
  const spendBreakdown: VendorSpendEstimate[] = [];
  let sumMin = 0;
  let sumMax = 0;

  for (const vendor of coreVendors) {
    const spec = getVendorSpec(vendor.name);
    if (!spec) continue;
    const [minUsd, maxUsd] = spec.estAnnualTierUsd;
    if (maxUsd > 0) {
      sumMin += minUsd;
      sumMax += maxUsd;
      spendBreakdown.push({
        vendorName: spec.name,
        category: spec.category,
        minUsd,
        maxUsd,
        confidence: vendor.highestConfidence,
        extensionVisible: spec.extensionVisible,
      });
    }
  }

  spendBreakdown.sort((a, b) =>
    b.maxUsd !== a.maxUsd ? b.maxUsd - a.maxUsd : a.vendorName.localeCompare(b.vendorName)
  );

  // Score target vendor hits
  const targetSet = new Set(playbook.targetVendors.map((v) => v.toLowerCase()));
  const matchedVendorSignals = coreVendors.filter((v) =>
    targetSet.has(v.name.toLowerCase())
  );

  const matchedHooks: IcpMatchedHook[] = [];
  const hasPolicyTriggers = Boolean(
    playbook.policyTriggers &&
      (playbook.policyTriggers.weakOrMissingDmarc ||
        playbook.policyTriggers.spfWarningOrOverflow ||
        playbook.policyTriggers.missingSeg)
  );
  const vendorCap = hasPolicyTriggers ? 85 : 90;
  const slotWeights = [38, 24, 16];
  let vendorScore = 0;

  matchedVendorSignals.forEach((sig, idx) => {
    const spec = getVendorSpec(sig.name);
    const basePts = slotWeights[idx] ?? 8;
    const confBonus = idx === 0 && sig.highestConfidence === 'high' ? 4 : 0;
    const rawPts = basePts + confBonus;
    const effectivePts = Math.max(0, Math.min(vendorCap - vendorScore, rawPts));
    vendorScore += effectivePts;

    const cue =
      playbook.mode === 'sell-against'
        ? spec?.displacementCue ?? `Position replacement over verified ${sig.name} footprint.`
        : spec?.coSellCue ?? `Position ecosystem integration alongside verified ${sig.name}.`;

    matchedHooks.push({
      kind: 'vendor',
      label: sig.name,
      category: sig.category,
      recordTypes: [...sig.recordTypes],
      excerpt: sig.bestExcerpt,
      cue,
      points: effectivePts,
      extensionVisible: spec?.extensionVisible ?? false,
    });
  });

  // Score optional policy triggers
  let policyScore = 0;
  if (playbook.policyTriggers) {
    if (
      playbook.policyTriggers.weakOrMissingDmarc &&
      (result.dmarcPolicy === null || result.dmarcPolicy === 'p=none')
    ) {
      policyScore += 25;
      matchedHooks.push({
        kind: 'policy',
        label: result.dmarcPolicy ? 'DMARC p=none (monitoring only)' : 'Missing DMARC policy',
        category: 'auth',
        recordTypes: ['_dmarc TXT'],
        excerpt: result.dmarcPolicy ? `v=DMARC1; ${result.dmarcPolicy}` : 'No _dmarc TXT record published',
        cue: 'Open with brand spoofing protection and DMARC enforcement rollout.',
        points: 25,
        extensionVisible: 'dns-policy',
      });
    }

    if (playbook.policyTriggers.spfWarningOrOverflow && spfAudit.status !== 'safe') {
      policyScore += 15;
      matchedHooks.push({
        kind: 'policy',
        label:
          spfAudit.status === 'overflow'
            ? `SPF PermError risk (${spfAudit.lookupCount}/10 lookups)`
            : spfAudit.status === 'missing'
              ? 'Missing SPF record'
              : `SPF warning (${spfAudit.lookupCount}/10, ${spfAudit.qualifier})`,
        category: 'auth',
        recordTypes: ['TXT'],
        excerpt: spfAudit.rawSpf ?? 'No v=spf1 record detected',
        cue: 'Lead with RFC 7208 SPF lookup consolidation and deliverability hardening.',
        points: 15,
        extensionVisible: 'dns-policy',
      });
    }

    if (playbook.policyTriggers.missingSeg) {
      const hasSeg = coreVendors.some((v) => SEG_VENDOR_NAMES.has(v.name));
      if (!hasSeg && result.status !== 'Invalid' && result.status !== 'Deferred') {
        policyScore += 20;
        matchedHooks.push({
          kind: 'policy',
          label: 'No dedicated SEG gateway (Proofpoint/Mimecast/Barracuda)',
          category: 'auth',
          recordTypes: ['MX'],
          excerpt: 'Inbound MX routes directly to mail suite without a third-party SEG',
          cue: 'Pitch modern API-based email security without legacy MX proxy overhead.',
          points: 20,
          extensionVisible: 'dns-policy',
        });
      }
    }
  }

  // Stack depth / blind-spot confidence modifier
  const blindSpotBonus =
    extStats.blindSpotCount >= 3 && matchedHooks.length >= 1 ? 10 : 0;

  const fitScore = Math.max(
    0,
    Math.min(100, Math.round(vendorScore + policyScore + blindSpotBonus))
  );

  return {
    host,
    playbookId: playbook.id,
    mode: playbook.mode,
    fitScore,
    priorityTier: classifyPriorityTier(fitScore),
    matchedHooks,
    extensionBlindSpotCount: extStats.blindSpotCount,
    extensionPartialCount: extStats.partialCount,
    extensionBlindSpotPct: extStats.blindSpotPct,
    estAnnualFootprintUsd: [sumMin, sumMax],
    spendBreakdown,
    disclosure: SPEND_ESTIMATE_DISCLOSURE,
  };
}

/** Aggregate batch-level ICP fit, blind-spot, and SaaS floor metrics over valid scanned accounts. */
export function evaluateBatchIcp(
  results: DomainScanResult[],
  playbook: IcpPlaybook
): BatchIcpRollup {
  const valid = results.filter(
    (r) =>
      r.status !== 'Invalid' &&
      r.status !== 'Deferred' &&
      r.status !== 'Inconclusive' &&
      r.status !== 'Domain not found'
  );

  if (valid.length === 0) {
    return {
      playbookId: playbook.id,
      hotCount: 0,
      warmCount: 0,
      monitorCount: 0,
      avgFitScore: 0,
      avgBlindSpotPct: 0,
      totalBlindSpotSignals: 0,
      totalCoreSignals: 0,
      aggregateSpendFloorUsd: [0, 0],
    };
  }

  let hotCount = 0;
  let warmCount = 0;
  let monitorCount = 0;
  let sumFit = 0;
  let sumBlindPct = 0;
  let totalBlindSpotSignals = 0;
  let totalCoreSignals = 0;
  let aggMin = 0;
  let aggMax = 0;

  for (const res of valid) {
    const assessment = evaluateAccountIcp(res, playbook);
    if (assessment.priorityTier === 'Hot') hotCount += 1;
    else if (assessment.priorityTier === 'Warm') warmCount += 1;
    else monitorCount += 1;

    sumFit += assessment.fitScore;
    sumBlindPct += assessment.extensionBlindSpotPct;
    totalBlindSpotSignals += assessment.extensionBlindSpotCount;
    totalCoreSignals += assessment.extensionBlindSpotCount + assessment.extensionPartialCount;
    aggMin += assessment.estAnnualFootprintUsd[0];
    aggMax += assessment.estAnnualFootprintUsd[1];
  }

  const n = valid.length;
  return {
    playbookId: playbook.id,
    hotCount,
    warmCount,
    monitorCount,
    avgFitScore: Math.round(sumFit / n),
    avgBlindSpotPct: Math.round(sumBlindPct / n),
    totalBlindSpotSignals,
    totalCoreSignals,
    aggregateSpendFloorUsd: [aggMin, aggMax],
  };
}
