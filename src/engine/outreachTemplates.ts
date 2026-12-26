import type {
  DomainScanResult,
  GroupedSignal,
  OutreachDossier,
  OutreachPersona,
  PersonaOutreachVariant,
} from './types';
import { getDetectedVendors } from './domainSignals';
import { CATEGORY_META, getVendorSpec } from './vendorCatalog';
import { computeMaturityScorecard } from './maturityScoring';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

/** Format ISO timestamp into human-readable UTC date (no raw ISO T..Z string). */
export function formatHumanUtcDate(isoUtc: string): string {
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) return 'Unknown date UTC';
  const day = parsed.getUTCDate();
  const month = MONTH_NAMES[parsed.getUTCMonth()];
  const year = parsed.getUTCFullYear();
  return `${month} ${day}, ${year} UTC`;
}

/** Format ISO timestamp into human-readable UTC date + HH:MM (zero raw ISO T..Z string). */
export function formatHumanUtcDateTime(isoUtc: string): string {
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) return 'Unknown date UTC';
  const day = parsed.getUTCDate();
  const month = MONTH_NAMES[parsed.getUTCMonth()];
  const year = parsed.getUTCFullYear();
  const hh = String(parsed.getUTCHours()).padStart(2, '0');
  const mm = String(parsed.getUTCMinutes()).padStart(2, '0');
  return `${month} ${day}, ${year} ${hh}:${mm} UTC`;
}

function humanizeCompany(host: string): string {
  const root = host.split('.')[0] ?? host;
  return root
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * Prioritize distinctive, differentiating vendors over commodity defaults so
 * every account receives a genuinely specific opener rather than copy-paste boilerplate.
 */
const ENG_PRIORITY = [
  'Fastly',
  'LaunchDarkly',
  'Datadog',
  'Snowflake',
  'Twilio',
  'Postman',
  'Sentry',
  'GitHub',
  'Vercel',
  'Netlify',
  'Amazon SES',
  'Resend',
  'AWS Route 53',
  'AWS CloudFront',
  'Cloudflare',
  'Perplexity',
  'Linear',
  'Atlassian',
] as const;

const REVOPS_PRIORITY = [
  'Salesforce',
  'HubSpot',
  'Pardot',
  'Segment',
  'Drift',
  'Mixpanel',
  'Zendesk',
  'Intercom',
  'Klaviyo',
  'Braze',
  'Postmark',
  'SendGrid',
  'Mailgun',
  'Mailchimp',
  'Stripe',
  'DocuSign',
  'Zapier',
  'Loom',
  'Canva',
] as const;

const SEC_PRIORITY = [
  'Wiz',
  'Proofpoint',
  'Mimecast',
  'Okta',
  '1Password',
  'Jamf',
  'OneTrust',
  'Auth0',
  'HackerOne',
  'Duo Security',
  'Cloudflare',
  'AWS Route 53',
  'Fastly',
] as const;

function pickRankedByPriority(
  signals: GroupedSignal[],
  priorityNames: readonly string[],
  fallbackCategories: readonly string[]
): GroupedSignal[] {
  const byName = new Map(signals.map((s) => [s.name, s]));
  const picked: GroupedSignal[] = [];
  const seen = new Set<string>();

  for (const name of priorityNames) {
    const found = byName.get(name);
    if (found && !seen.has(found.name)) {
      picked.push(found);
      seen.add(found.name);
    }
  }
  for (const sig of signals) {
    if (!seen.has(sig.name) && fallbackCategories.includes(sig.category)) {
      picked.push(sig);
      seen.add(sig.name);
    }
  }
  return picked;
}

function buildEngineeringVariant(
  company: string,
  signals: GroupedSignal[],
  aiScore: number
): PersonaOutreachVariant {
  const aiSignals = signals.filter((s) => s.category === 'ai');
  const infraSignals = pickRankedByPriority(signals, ENG_PRIORITY, ['cloud', 'workspace']).filter(
    (s) => s.category !== 'ai'
  );

  // Prefer differentiating AI platform (e.g. Perplexity) or pair AI lead with the strongest unique cloud/dev tool
  const leadAi = aiSignals.find((s) => s.name === 'Perplexity') ?? aiSignals[0];
  const primaryInfra = infraSignals[0];
  const secondaryInfra = infraSignals[1];

  const anchors = [primaryInfra, leadAi, secondaryInfra]
    .filter((s): s is GroupedSignal => Boolean(s))
    .slice(0, 3);

  const talkingPoints = anchors
    .map((sig) => {
      const spec = getVendorSpec(sig.name);
      return spec ? `${sig.name} (${CATEGORY_META[spec.category].shortLabel}): ${spec.outreachAngle}` : '';
    })
    .filter(Boolean);

  let emailSubject: string;
  let emailBody: string;
  let targetTitle = 'VP Engineering / Head of Platform';

  if (leadAi && primaryInfra && secondaryInfra) {
    targetTitle = getVendorSpec(primaryInfra.name)?.buyerPersona ?? targetTitle;
    emailSubject = `${company}'s ${primaryInfra.name} + ${leadAi.name} delivery stack`;
    emailBody = `Teams scaling ${primaryInfra.name} and ${secondaryInfra.name} while rolling out ${leadAi.name} usually hit governance and release-coordination bottlenecks first.\nOpen to a 10-minute look at how peer ${company}-stage engineering leaders keep that toolchain fast without adding ops drag?`;
  } else if (leadAi && primaryInfra) {
    targetTitle = getVendorSpec(primaryInfra.name)?.buyerPersona ?? targetTitle;
    emailSubject = `${company} + ${primaryInfra.name} and ${leadAi.name} workflows`;
    emailBody = `Engineering teams pairing ${primaryInfra.name} with ${leadAi.name} often start flagging workflow handoff and environment parity gaps at this scale.\nWorth comparing notes on how peer platform teams keep both running cleanly this quarter?`;
  } else if (leadAi) {
    targetTitle = getVendorSpec(leadAi.name)?.buyerPersona ?? 'VP Engineering / Head of AI';
    emailSubject = `${company} + ${leadAi.name} engineering workflows`;
    emailBody = `Teams scaling on ${leadAi.name} usually start flagging seat visibility and review governance gaps right around this stage.\nWorth comparing notes on how peer engineering leaders are streamlining that rollout this quarter?`;
  } else if (primaryInfra && secondaryInfra) {
    targetTitle = getVendorSpec(primaryInfra.name)?.buyerPersona ?? targetTitle;
    emailSubject = `Quick question on ${company}'s ${primaryInfra.name} stack`;
    emailBody = `Noticed teams running ${primaryInfra.name} alongside ${secondaryInfra.name} often spend extra cycles stitching telemetry and deployments together.\nOpen to a short benchmark on how similar engineering teams cut that overhead?`;
  } else if (primaryInfra) {
    targetTitle = getVendorSpec(primaryInfra.name)?.buyerPersona ?? targetTitle;
    emailSubject = `${company} + ${primaryInfra.name} platform setup`;
    emailBody = `Teams standardizing on ${primaryInfra.name} usually look for cleaner observability and rollout guardrails as release cadence grows.\nWould a concise 10-minute walkthrough of peer patterns be useful for your roadmap?`;
  } else {
    emailSubject = `Engineering velocity benchmark for ${company}`;
    emailBody = `We work with product engineering teams tightening release reliability and internal tool governance across distributed squads.\nWould a quick benchmark against peer teams at ${company}'s stage be useful this quarter?`;
  }

  if (talkingPoints.length === 0) {
    talkingPoints.push(
      `AI Readiness index sits at ${aiScore}/100 based on public domain footprints; open with discovery around internal developer tooling.`
    );
  }

  return {
    persona: 'engineering',
    label: 'Engineering & AI',
    targetTitle,
    anchorSignals: anchors.map((a) => a.name),
    emailSubject,
    emailBody,
    talkingPoints,
  };
}

function buildRevopsVariant(
  company: string,
  signals: GroupedSignal[]
): PersonaOutreachVariant {
  const gtmSignals = pickRankedByPriority(signals, REVOPS_PRIORITY, ['crm', 'workspace']);
  const primary = gtmSignals[0];
  const secondary = gtmSignals[1];
  const tertiary = gtmSignals[2];
  const anchors = [primary, secondary, tertiary].filter((s): s is GroupedSignal => Boolean(s));

  const talkingPoints = anchors
    .map((sig) => {
      const spec = getVendorSpec(sig.name);
      return spec ? `${sig.name} (${CATEGORY_META[spec.category].shortLabel}): ${spec.outreachAngle}` : '';
    })
    .filter(Boolean);

  let emailSubject: string;
  let emailBody: string;
  let targetTitle = 'VP RevOps / GTM Systems Lead';

  if (primary && secondary && tertiary) {
    targetTitle = getVendorSpec(primary.name)?.buyerPersona ?? targetTitle;
    emailSubject = `${company}'s ${primary.name} → ${secondary.name} revenue handoff`;
    emailBody = `RevOps teams coordinating ${primary.name}, ${secondary.name}, and ${tertiary.name} often hit attribution drift and duplicate account records across territories.\nOpen to a 10-minute look at how peer GTM teams keep pipeline routing and billing signals aligned?`;
  } else if (primary && secondary) {
    targetTitle = getVendorSpec(primary.name)?.buyerPersona ?? targetTitle;
    emailSubject = `Keeping ${primary.name} and ${secondary.name} synced at ${company}`;
    emailBody = `Teams connecting ${primary.name} with ${secondary.name} usually start running into account-matching and lifecycle handoff friction as outbound scales.\nWorth a brief look at how peer revenue ops leads keep both systems clean without manual CSV cleanup?`;
  } else if (primary) {
    targetTitle = getVendorSpec(primary.name)?.buyerPersona ?? targetTitle;
    emailSubject = `${company} + ${primary.name} revenue workflows`;
    emailBody = `RevOps leads scaling on ${primary.name} often tell us territory prioritization and clean account enrichment become the biggest leverage points.\nHappy to share a short playbook peer GTM teams use to lift conversion without adding headcount?`;
  } else {
    emailSubject = `Account prioritization for ${company}'s GTM team`;
    emailBody = `Most revenue teams we speak with are trying to cut manual account research before reps ever touch outbound sequences.\nWould a quick look at how peer GTM teams automate territory qualification be helpful this quarter?`;
  }

  if (talkingPoints.length === 0) {
    talkingPoints.push(
      'Minimal public CRM/GTM infrastructure surfaced on the apex domain; qualify CRM and outbound stack on discovery.'
    );
  }

  return {
    persona: 'revops',
    label: 'RevOps & GTM',
    targetTitle,
    anchorSignals: anchors.map((a) => a.name),
    emailSubject,
    emailBody,
    talkingPoints,
  };
}

function buildSecurityVariant(
  company: string,
  result: DomainScanResult,
  signals: GroupedSignal[],
  emailAuthGrade: string,
  securityDepth: number
): PersonaOutreachVariant {
  const secSignals = pickRankedByPriority(signals, SEC_PRIORITY, ['security']);
  const trueSec = secSignals.filter((s) => s.category === 'security');
  const primarySec = trueSec[0];
  const secondarySec = trueSec[1];
  const edgeSec = secSignals.find((s) => s.category === 'cloud');
  const anchors = [primarySec, secondarySec, edgeSec].filter((s): s is GroupedSignal => Boolean(s));

  const talkingPoints = anchors
    .map((sig) => {
      const spec = getVendorSpec(sig.name);
      return spec ? `${sig.name} (${CATEGORY_META[spec.category].shortLabel}): ${spec.outreachAngle}` : '';
    })
    .filter(Boolean);

  if (result.dmarcPolicy) {
    talkingPoints.push(
      `Email auth grade ${emailAuthGrade}: DMARC ${result.dmarcPolicy}${result.dmarcPolicy === 'p=reject' ? ' (strict spoofing enforcement)' : result.dmarcPolicy === 'p=quarantine' ? ' (partial enforcement — room to tighten to reject)' : ' (monitoring only)'}.`
    );
  } else {
    talkingPoints.push(
      `Email auth grade ${emailAuthGrade}: no DMARC policy currently enforced; strong security & deliverability hook.`
    );
  }

  let emailSubject: string;
  let emailBody: string;
  let targetTitle = 'CISO / Head of IT Security';

  if (primarySec && secondarySec) {
    targetTitle = getVendorSpec(primarySec.name)?.buyerPersona ?? targetTitle;
    if (result.dmarcPolicy !== 'p=reject') {
      emailSubject = `${company}'s ${primarySec.name} + ${secondarySec.name} posture & mail hardening`;
      emailBody = `Teams investing in ${primarySec.name} and ${secondarySec.name} clearly run a serious security program, yet outbound mail controls still leave room to move from partial filtering to full rejection.\nOpen to comparing a short hardening checklist peer security teams use to close that last gap cleanly?`;
    } else {
      emailSubject = `${company}'s ${primarySec.name} + ${secondarySec.name} security architecture`;
      emailBody = `Combining ${primarySec.name} and ${secondarySec.name} alongside strict domain mail enforcement puts ${company} well ahead of peer security baselines.\nWorth a 10-minute exchange on how similar CISO teams consolidate posture visibility across fast-growing SaaS tools?`;
    }
  } else if (primarySec) {
    targetTitle = getVendorSpec(primarySec.name)?.buyerPersona ?? targetTitle;
    emailSubject = `${company} + ${primarySec.name} security governance`;
    emailBody = `Security teams standardizing on ${primarySec.name} usually focus next on closing shadow-SaaS gaps and tightening third-party sender trust.\nWould a quick walkthrough of how peer IT security leads automate that audit be useful this quarter?`;
  } else if (!result.dmarcPolicy || result.dmarcPolicy === 'p=none') {
    emailSubject = `Closing email spoofing gaps for ${company}`;
    emailBody = `Saw ${company}'s outbound mail posture still leaves room to enforce strict anti-spoofing controls before hitting enterprise inbox filters.\nHappy to share a short two-step rollout plan peer IT leaders use to reach full protection without breaking legitimate campaigns?`;
  } else if (result.dmarcPolicy === 'p=quarantine') {
    emailSubject = `Moving ${company} from quarantine to full mail protection`;
    emailBody = `${company} already enforces quarantine-level mail controls, which puts your team one step away from full spoofing rejection across every sender.\nWorth a quick look at how peer security leads complete that final transition without disrupting marketing or billing mail?`;
  } else {
    emailSubject = `Hardened mail posture & shadow-SaaS visibility at ${company}`;
    emailBody = `Strict anti-spoofing controls${edgeSec ? ` paired with ${edgeSec.name}` : ''} already put ${company} ahead of most peer teams we review (Security Depth ${securityDepth}/100).\nWould a concise benchmark on governing new AI and SaaS tools across teams be relevant for this quarter's roadmap?`;
  }

  return {
    persona: 'security',
    label: 'Security & IT',
    targetTitle,
    anchorSignals: anchors.map((a) => a.name),
    emailSubject,
    emailBody,
    talkingPoints,
  };
}

function chooseDefaultPersona(
  result: DomainScanResult,
  signals: GroupedSignal[]
): OutreachPersona {
  const aiCount = signals.filter((s) => s.category === 'ai').length;
  const crmCount = signals.filter((s) => s.category === 'crm').length;
  const secCount = signals.filter((s) => s.category === 'security').length;

  if (signals.length === 0) {
    return 'security';
  }
  if (secCount >= 2 && aiCount === 0) return 'security';
  if (aiCount > 0) return 'engineering';
  if (crmCount > 0) return 'revops';
  if (secCount > 0 || !result.dmarcPolicy) return 'security';
  return 'engineering';
}

export function generateOutreachDossier(result: DomainScanResult): OutreachDossier {
  const host = result.normalizedHost || result.host;
  const company = humanizeCompany(host);
  const checkedDateLabel = formatHumanUtcDate(result.checkedUtc);
  const maturity = computeMaturityScorecard(result);

  // Strictly excludes policies AND own-brand tokens
  const detectedVendors = getDetectedVendors(result);
  const outreachSignals = detectedVendors.filter((s) => !s.isSelfVerification);
  const topSignals = outreachSignals.slice(0, 3);
  const primarySignal = topSignals[0];
  const secondarySignal = topSignals[1];

  const primarySpec = primarySignal ? getVendorSpec(primarySignal.name) : undefined;
  const secondarySpec = secondarySignal ? getVendorSpec(secondarySignal.name) : undefined;

  const primaryPersona =
    primarySpec?.buyerPersona ??
    (result.dmarcPolicy ? 'IT Director / Head of Security' : 'RevOps / Systems Lead');
  const secondaryPersona =
    secondarySpec?.buyerPersona ??
    (result.hasSpf ? 'Email Infrastructure Lead' : 'VP Operations');

  const dmarcLabel = result.dmarcPolicy
    ? `DMARC ${result.dmarcPolicy}`
    : 'no published DMARC policy';
  const spfLabel = result.hasSpf ? 'SPF present' : 'no SPF detected';

  const signalSummary =
    detectedVendors.length > 0
      ? detectedVendors
          .slice(0, 6)
          .map((s) => `${s.name} (${s.recordTypes.join('/')}, ${s.highestConfidence})`)
          .join(', ')
      : 'no third-party vendor signals matched in public DNS';

  const variants: Record<OutreachPersona, PersonaOutreachVariant> = {
    engineering: buildEngineeringVariant(company, outreachSignals, maturity.aiReadiness),
    revops: buildRevopsVariant(company, outreachSignals),
    security: buildSecurityVariant(
      company,
      result,
      outreachSignals,
      maturity.emailAuthGrade,
      maturity.securityDepth
    ),
  };

  const defaultPersona = chooseDefaultPersona(result, outreachSignals);
  const activeVariant = variants[defaultPersona];

  const crmNoteLines = [
    `DNS Stack Research — ${host} (${checkedDateLabel})`,
    `Status: ${result.status} | Auth posture: ${dmarcLabel}, ${spfLabel} (Grade ${maturity.emailAuthGrade}) | Resolver: ${result.resolverUsed} (${result.latencyMs} ms)`,
    `Maturity: Composite ${maturity.composite}/100 · AI ${maturity.aiReadiness} · Auth ${maturity.emailAuthScore} · Security ${maturity.securityDepth}`,
    `Observed vendors (${detectedVendors.length}): ${signalSummary}.`,
    primarySpec
      ? `Suggested angle: ${primarySpec.outreachAngle}`
      : 'Suggested angle: Confirm active stack internally before pitching technical replacements.',
  ];
  const crmNote = crmNoteLines.join('\n');

  const talkingPoints: string[] = [];
  for (const sig of topSignals) {
    const spec = getVendorSpec(sig.name);
    if (spec) {
      talkingPoints.push(
        `${sig.name} (${CATEGORY_META[spec.category].shortLabel}): ${spec.outreachAngle}`
      );
    }
  }
  if (result.dmarcPolicy) {
    talkingPoints.push(
      `Email security posture: ${result.dmarcPolicy} (Grade ${maturity.emailAuthGrade}${result.dmarcPolicy === 'p=reject' ? ' — strict enterprise enforcement' : result.dmarcPolicy === 'p=quarantine' ? ' — partial enforcement' : ' — monitoring only'}).`
    );
  }
  if (talkingPoints.length === 0) {
    talkingPoints.push(
      'Public DNS returned minimal third-party vendor signals; treat this account as discovery-first.'
    );
  }

  const markdown = [
    `# Account Intelligence Brief — ${host}`,
    ``,
    `- **Checked:** ${checkedDateLabel}`,
    `- **Status:** ${result.status}`,
    `- **Latency / Resolver:** ${result.latencyMs} ms via ${result.resolverUsed}`,
    `- **Maturity:** Composite ${maturity.composite}/100 · AI ${maturity.aiReadiness} (${maturity.aiTier}) · Email Auth ${maturity.emailAuthGrade} (${maturity.emailAuthScore}/100) · Security ${maturity.securityDepth} (${maturity.securityTier})`,
    `- **Email Auth:** ${dmarcLabel} · ${spfLabel}`,
    `- **Primary Buyer Persona:** ${primaryPersona}`,
    `- **Secondary Stakeholder:** ${secondaryPersona}`,
    ``,
    `## Detected Vendors (${detectedVendors.length})`,
    ...(detectedVendors.length > 0
      ? detectedVendors.map(
          (s) =>
            `- **${s.name}** — ${s.category === 'auth' ? 'Email Auth' : CATEGORY_META[s.category].label} · \`${s.recordTypes.join(', ')}\` · ${s.highestConfidence} confidence${s.isSelfVerification ? ' (ownership token)' : ''}`
        )
      : ['- No third-party vendor fingerprints detected.']),
    ``,
    `## CRM Research Note`,
    crmNote,
    ``,
    `## Outreach Variants`,
    `### Engineering & AI (${variants.engineering.targetTitle})`,
    `**Subject:** ${variants.engineering.emailSubject}`,
    ``,
    variants.engineering.emailBody,
    ``,
    `### RevOps & GTM (${variants.revops.targetTitle})`,
    `**Subject:** ${variants.revops.emailSubject}`,
    ``,
    variants.revops.emailBody,
    ``,
    `### Security & IT (${variants.security.targetTitle})`,
    `**Subject:** ${variants.security.emailSubject}`,
    ``,
    variants.security.emailBody,
    ``,
    `## Talking Points`,
    ...talkingPoints.map((pt) => `- ${pt}`),
  ].join('\n');

  return {
    host,
    checkedDateLabel,
    primaryPersona,
    secondaryPersona,
    crmNote,
    emailSubject: activeVariant.emailSubject,
    emailBody: activeVariant.emailBody,
    talkingPoints,
    markdown,
    defaultPersona,
    variants,
  };
}
