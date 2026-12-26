import type {
  DomainScanResult,
  GroupedSignal,
  IcpPlaybook,
  MultiChannelOutreach,
  OutreachDossier,
  OutreachPersona,
  PersonaOutreachVariant,
  SpfAuditReport,
} from './types';
import { getDetectedVendors, getVendorExtensionStats } from './domainSignals';
import { CATEGORY_META, getVendorSpec } from './vendorCatalog';
import { computeMaturityScorecard } from './maturityScoring';
import { auditSpfRecord } from './spfAudit';
import { evaluateAccountIcp, formatUsdFloorRange } from './icpPlaybooks';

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

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function clampLinkedInDm(text: string, maxChars = 295): { body: string; charCount: number } {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxChars) {
    return { body: normalized, charCount: normalized.length };
  }
  const sliced = normalized.slice(0, maxChars - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const body = `${(lastSpace > 120 ? sliced.slice(0, lastSpace) : sliced).replace(/[,;:\s-]+$/, '')}…`;
  return { body, charCount: body.length };
}

/**
 * Prioritize distinctive, differentiating vendors over commodity defaults so
 * every account receives a genuinely specific opener rather than copy-paste boilerplate.
 */
const ENG_PRIORITY = [
  'Fastly',
  'LaunchDarkly',
  'Datadog',
  'Databricks',
  'Snowflake',
  'Twilio',
  'PagerDuty',
  'Postman',
  'Sentry',
  'GitHub',
  'GitLab',
  'MongoDB Atlas',
  'Vercel',
  'Netlify',
  'Amazon SES',
  'Resend',
  'AWS Route 53',
  'AWS CloudFront',
  'Cloudflare',
  'Perplexity',
  'Glean',
  'Linear',
  'Atlassian',
] as const;

const REVOPS_PRIORITY = [
  'Salesforce',
  'Adobe Marketo',
  'HubSpot',
  'Pardot',
  'Gong',
  'Outreach',
  'Salesloft',
  'Qualtrics',
  'Segment',
  'Amplitude',
  'Pendo',
  'Drift',
  'Mixpanel',
  'Zendesk',
  'Intercom',
  'Freshdesk',
  'Customer.io',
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
  'CrowdStrike',
  'Proofpoint',
  'Mimecast',
  'Barracuda Email Security',
  'Okta',
  'Vanta',
  'Drata',
  'Snyk',
  '1Password',
  'Jamf',
  'OneTrust',
  'Auth0',
  'HackerOne',
  'Duo Security',
  'Tailscale',
  'DigiCert',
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

function buildSharedRiskFlags(
  result: DomainScanResult,
  spfAudit: SpfAuditReport
): string[] {
  const flags: string[] = [];
  if (spfAudit.status === 'overflow') {
    flags.push(
      spfAudit.multipleSpfRecords
        ? `SPF PermError risk: ${spfAudit.spfRecordCount} separate v=spf1 records published (RFC 7208 section 3.2 violation).`
        : `SPF lookup overflow: ${spfAudit.lookupCount}/10 direct DNS lookups exceed the RFC 7208 limit.`
    );
  } else if (spfAudit.status === 'warning') {
    flags.push(
      `SPF posture warning: ${spfAudit.lookupCount}/10 direct lookups with ${spfAudit.qualifier} qualifier.`
    );
  } else if (spfAudit.status === 'missing') {
    flags.push('No SPF v=spf1 record detected at the apex domain.');
  }

  if (!result.dmarcPolicy) {
    flags.push('No _dmarc TXT policy published; domain lacks spoofing disposition.');
  } else if (result.dmarcPolicy === 'p=none') {
    flags.push('DMARC is monitoring-only (p=none); spoofing attempts are not blocked.');
  } else if (result.dmarcPolicy === 'p=quarantine') {
    flags.push('DMARC is p=quarantine; room to harden to strict p=reject.');
  }

  if (result.caaIssuers && result.caaIssuers.length > 0) {
    flags.push(`PKI CAA policy restricts issuance to: ${result.caaIssuers.join(', ')}.`);
  }

  const subHits = (result.subdomainProbes ?? []).filter(
    (p) => p.status === 'ok' && p.matchedVendors.length > 0
  );
  if (subHits.length > 0) {
    flags.push(
      `Subdomain CNAME probes verified: ${subHits.map((p) => `${p.prefix}. (${p.matchedVendors.join(', ')})`).join('; ')}.`
    );
  }

  if (flags.length === 0) {
    flags.push(
      `Baseline mail auth healthy (${result.dmarcPolicy ?? 'DMARC n/a'}, SPF ${spfAudit.lookupCount}/10 ${spfAudit.qualifier}).`
    );
  }

  return flags;
}

function buildAnchorEvidenceList(
  anchors: GroupedSignal[],
  result: DomainScanResult,
  spfAudit: SpfAuditReport
): string[] {
  const items = anchors.map(
    (sig) => `${sig.name} [${sig.recordTypes.join('/')} · ${sig.highestConfidence}]: ${sig.bestExcerpt}`
  );
  if (result.dmarcPolicy) {
    items.push(`DMARC [_dmarc TXT]: ${result.dmarcPolicy}`);
  }
  if (spfAudit.rawSpf) {
    items.push(
      `SPF [TXT · ${spfAudit.lookupCount}/10 lookups · ${spfAudit.status}]: ${spfAudit.rawSpf.slice(0, 120)}`
    );
  }
  if (result.caaIssuers && result.caaIssuers.length > 0) {
    items.push(`CAA [PKI]: ${result.caaIssuers.join(', ')}`);
  }
  return items;
}

function buildEngineeringVariant(
  company: string,
  result: DomainScanResult,
  signals: GroupedSignal[],
  aiScore: number,
  spfAudit: SpfAuditReport,
  playbook?: IcpPlaybook | null
): PersonaOutreachVariant {
  const aiSignals = signals.filter((s) => s.category === 'ai');
  const infraSignals = pickRankedByPriority(signals, ENG_PRIORITY, ['cloud', 'workspace']).filter(
    (s) => s.category !== 'ai'
  );

  const leadAi = aiSignals.find((s) => s.name === 'Perplexity' || s.name === 'Glean') ?? aiSignals[0];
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

  const subDocs = (result.subdomainProbes ?? []).find(
    (p) => (p.prefix === 'docs' || p.prefix === 'status') && p.matchedVendors.length > 0
  );
  const caaHint =
    result.caaIssuers && result.caaIssuers.length > 0
      ? ` and ${result.caaIssuers[0]} PKI controls`
      : '';
  const dmRaw =
    leadAi && primaryInfra
      ? `Hi — saw ${company} pairs ${primaryInfra.name} with ${leadAi.name}${subDocs ? ` plus ${subDocs.matchedVendors[0]} on ${subDocs.prefix}.` : ''}. Peer platform leaders run into release and AI governance drag right here. Worth a quick 2-minute benchmark note?`
      : primaryInfra
        ? `Hi — noticed ${company} runs ${primaryInfra.name}${caaHint}. Most engineering leaders at this stage are tightening release guardrails and observability handoffs. Open to comparing a short peer checklist?`
        : `Hi — sharing a concise engineering governance benchmark tailored for ${company}'s stage. Worth a quick look this week?`;

  const linkedinDm = clampLinkedInDm(dmRaw);
  const playbookContext = playbook
    ? ` Playbook motion (${playbook.mode === 'sell-against' ? 'Sell against' : 'Sell alongside'}): ${playbook.name}.`
    : '';

  const preCallBrief = {
    openingHypothesis: `${company} runs ${anchors.length > 0 ? anchors.map((a) => a.name).join(', ') : 'a lean public infrastructure stack'} (AI Readiness ${aiScore}/100).${playbookContext}`,
    discoveryQuestions: [
      leadAi
        ? `How is ${company} governing ${leadAi.name} access, prompt logging, and seat allocation across engineering squads?`
        : `Which internal AI coding or workflow platforms are currently in pilot versus company-wide rollout?`,
      primaryInfra
        ? `Where are release handoffs or telemetry gaps showing up around ${primaryInfra.name}${secondaryInfra ? ` and ${secondaryInfra.name}` : ''}?`
        : `Which cloud infrastructure or CI/CD bottlenecks are prioritized for this quarter?`,
      subDocs
        ? `How tightly is ${subDocs.matchedVendors[0]} (${subDocs.prefix}.${result.normalizedHost}) integrated into incident and developer release workflows?`
        : spfAudit.status !== 'safe'
          ? `Has platform or IT reviewed ${company}'s SPF record (${spfAudit.lookupCount}/10 lookups, ${spfAudit.status}) for transactional mail resilience?`
          : `Which engineering tools are up for consolidation before the next annual renewal window?`,
    ],
    riskFlags: buildSharedRiskFlags(result, spfAudit),
    anchorEvidence: buildAnchorEvidenceList(anchors, result, spfAudit),
  };

  const channels: MultiChannelOutreach = {
    coldEmail: {
      subject: emailSubject,
      body: emailBody,
      wordCount: countWords(`${emailSubject} ${emailBody}`),
    },
    linkedinDm,
    preCallBrief,
  };

  return {
    persona: 'engineering',
    label: 'Engineering & AI',
    targetTitle,
    anchorSignals: anchors.map((a) => a.name),
    emailSubject,
    emailBody,
    talkingPoints,
    channels,
  };
}

function buildRevopsVariant(
  company: string,
  result: DomainScanResult,
  signals: GroupedSignal[],
  spfAudit: SpfAuditReport,
  playbook?: IcpPlaybook | null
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
    emailSubject = `${company}'s ${primary.name} & ${secondary.name} revenue handoff`;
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

  const spfDeliverabilityNote =
    spfAudit.status === 'overflow' || spfAudit.status === 'warning'
      ? ` Plus ${spfAudit.lookupCount}/10 SPF lookups could pinch outbound deliverability.`
      : '';
  const dmRaw =
    primary && secondary
      ? `Hi — saw ${company} coordinates ${primary.name} and ${secondary.name}.${spfDeliverabilityNote} Peer RevOps leaders usually hit territory matching and inbox placement friction here. Open to a quick benchmark note?`
      : primary
        ? `Hi — noticed ${company} runs ${primary.name}.${spfDeliverabilityNote} Happy to share a concise playbook peer RevOps teams use to cut manual account research before outreach. Worth a look?`
        : `Hi — sharing a quick territory-qualification note tailored for ${company}'s GTM team. Open to comparing how peer RevOps teams automate pre-call research?`;

  const linkedinDm = clampLinkedInDm(dmRaw);
  const subHelp = (result.subdomainProbes ?? []).find(
    (p) => (p.prefix === 'help' || p.prefix === 'careers') && p.matchedVendors.length > 0
  );
  const playbookAngle =
    playbook && primary
      ? playbook.mode === 'sell-against'
        ? getVendorSpec(primary.name)?.displacementCue ?? ''
        : getVendorSpec(primary.name)?.coSellCue ?? ''
      : '';

  const preCallBrief = {
    openingHypothesis: `${company} runs ${anchors.length > 0 ? anchors.map((a) => a.name).join(', ') : 'minimal public CRM relays'}${subHelp ? ` with ${subHelp.matchedVendors[0]} on ${subHelp.prefix}.` : ''}.${playbookAngle ? ` ${playbookAngle}` : ''}`,
    discoveryQuestions: [
      primary && secondary
        ? `How is RevOps keeping account IDs and lifecycle stages aligned between ${primary.name} and ${secondary.name}?`
        : `Which CRM and outbound systems own territory routing and account enrichment today?`,
      spfAudit.status !== 'safe'
        ? `Are marketing and SDR senders feeling inbox placement pressure with SPF at ${spfAudit.lookupCount}/10 lookups (${spfAudit.status})?`
        : `How are reps qualifying hidden enterprise SaaS and AI budgets before calling into new territories?`,
      `Which GTM tools are slated for consolidation or co-sell integration before next quarter's pipeline plan?`,
    ],
    riskFlags: buildSharedRiskFlags(result, spfAudit),
    anchorEvidence: buildAnchorEvidenceList(anchors, result, spfAudit),
  };

  const channels: MultiChannelOutreach = {
    coldEmail: {
      subject: emailSubject,
      body: emailBody,
      wordCount: countWords(`${emailSubject} ${emailBody}`),
    },
    linkedinDm,
    preCallBrief,
  };

  return {
    persona: 'revops',
    label: 'RevOps & GTM',
    targetTitle,
    anchorSignals: anchors.map((a) => a.name),
    emailSubject,
    emailBody,
    talkingPoints,
    channels,
  };
}

function buildSecurityVariant(
  company: string,
  result: DomainScanResult,
  signals: GroupedSignal[],
  emailAuthGrade: string,
  securityDepth: number,
  spfAudit: SpfAuditReport,
  playbook?: IcpPlaybook | null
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
      `Email auth grade ${emailAuthGrade}: DMARC ${result.dmarcPolicy}${result.dmarcPolicy === 'p=reject' ? ' (strict spoofing enforcement)' : result.dmarcPolicy === 'p=quarantine' ? ' (partial enforcement — room to tighten to reject)' : ' (monitoring only)'}; SPF ${spfAudit.lookupCount}/10 (${spfAudit.status}).`
    );
  } else {
    talkingPoints.push(
      `Email auth grade ${emailAuthGrade}: no DMARC policy currently enforced; SPF ${spfAudit.lookupCount}/10 (${spfAudit.status}) — strong security and deliverability hook.`
    );
  }

  if (result.caaIssuers && result.caaIssuers.length > 0) {
    talkingPoints.push(`PKI governance: CAA restricts certificate issuance to ${result.caaIssuers.join(', ')}.`);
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

  const spfAlert =
    spfAudit.status === 'overflow'
      ? `SPF is at ${spfAudit.lookupCount}/10 lookups (PermError risk)`
      : spfAudit.status === 'warning'
        ? `SPF sits at ${spfAudit.lookupCount}/10 lookups (${spfAudit.qualifier})`
        : `DMARC is ${result.dmarcPolicy ?? 'missing'}`;
  const caaPhrase =
    result.caaIssuers && result.caaIssuers.length > 0
      ? ` and CAA pinned to ${result.caaIssuers[0]}`
      : '';
  const dmRaw = primarySec
    ? `Hi — noticed ${company} pairs ${primarySec.name}${secondarySec ? ` and ${secondarySec.name}` : ''}${caaPhrase}, while ${spfAlert}. Worth sharing a 1-page hardening benchmark peer security leads use?`
    : `Hi — noticed ${company}'s ${spfAlert}${caaPhrase}. Happy to share a concise two-step hardening checklist peer IT security teams use without disrupting marketing mail. Worth a look?`;

  const linkedinDm = clampLinkedInDm(dmRaw);
  const playbookNote = playbook ? ` Active playbook: ${playbook.name}.` : '';

  const preCallBrief = {
    openingHypothesis: `${company} scores ${securityDepth}/100 Security Depth and Email Auth Grade ${emailAuthGrade} (${result.dmarcPolicy ?? 'No DMARC'}, SPF ${spfAudit.lookupCount}/10 ${spfAudit.status}).${playbookNote}`,
    discoveryQuestions: [
      spfAudit.status === 'overflow' || spfAudit.status === 'warning'
        ? `Who owns SPF flattening and third-party sender governance now that ${company} is at ${spfAudit.lookupCount}/10 lookups?`
        : result.dmarcPolicy !== 'p=reject'
          ? `What legacy mail relays are holding ${company} back from enforcing DMARC p=reject?`
          : `How is security monitoring newly verified third-party AI and SaaS tools before renewal?`,
      primarySec
        ? `How well does ${primarySec.name}${secondarySec ? ` integrate with ${secondarySec.name}` : ''} for automated SaaS access reviews and offboarding?`
        : `Is security consolidating email defense, identity governance, and SaaS posture under one roadmap this year?`,
      result.caaIssuers && result.caaIssuers.length > 0
        ? `How is certificate lifecycle automation handled across ${result.caaIssuers.join(', ')} ahead of shorter TLS validity windows?`
        : `Does security enforce CAA certificate issuance policies across production apex domains?`,
    ],
    riskFlags: buildSharedRiskFlags(result, spfAudit),
    anchorEvidence: buildAnchorEvidenceList(anchors, result, spfAudit),
  };

  const channels: MultiChannelOutreach = {
    coldEmail: {
      subject: emailSubject,
      body: emailBody,
      wordCount: countWords(`${emailSubject} ${emailBody}`),
    },
    linkedinDm,
    preCallBrief,
  };

  return {
    persona: 'security',
    label: 'Security & IT',
    targetTitle,
    anchorSignals: anchors.map((a) => a.name),
    emailSubject,
    emailBody,
    talkingPoints,
    channels,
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

export function generateOutreachDossier(
  result: DomainScanResult,
  playbook?: IcpPlaybook | null
): OutreachDossier {
  const host = result.normalizedHost || result.host;
  const company = humanizeCompany(host);
  const checkedDateLabel = formatHumanUtcDate(result.checkedUtc);
  const maturity = computeMaturityScorecard(result);
  const spfAudit = auditSpfRecord(result);
  const extStats = getVendorExtensionStats(result);
  const assessment = playbook ? evaluateAccountIcp(result, playbook) : null;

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
  const spfLabel = result.hasSpf
    ? `SPF present (${spfAudit.lookupCount}/10 lookups, ${spfAudit.status})`
    : 'no SPF detected';

  const signalSummary =
    detectedVendors.length > 0
      ? detectedVendors
          .slice(0, 6)
          .map((s) => `${s.name} (${s.recordTypes.join('/')}, ${s.highestConfidence})`)
          .join(', ')
      : 'no third-party vendor signals matched in public DNS';

  const variants: Record<OutreachPersona, PersonaOutreachVariant> = {
    engineering: buildEngineeringVariant(
      company,
      result,
      outreachSignals,
      maturity.aiReadiness,
      spfAudit,
      playbook
    ),
    revops: buildRevopsVariant(company, result, outreachSignals, spfAudit, playbook),
    security: buildSecurityVariant(
      company,
      result,
      outreachSignals,
      maturity.emailAuthGrade,
      maturity.securityDepth,
      spfAudit,
      playbook
    ),
  };

  const defaultPersona = chooseDefaultPersona(result, outreachSignals);
  const activeVariant = variants[defaultPersona];

  const crmNoteLines = [
    `DNS Stack Research — ${host} (${checkedDateLabel})`,
    `Status: ${result.status} | Auth posture: ${dmarcLabel}, ${spfLabel} (Grade ${maturity.emailAuthGrade}) | Resolver: ${result.resolverUsed} (${result.latencyMs} ms)`,
    `Maturity: Composite ${maturity.composite}/100 · AI ${maturity.aiReadiness} · Auth ${maturity.emailAuthScore} · Security ${maturity.securityDepth} · Extension Blind-Spot ${extStats.blindSpotPct}%`,
    ...(assessment
      ? [
          `ICP Playbook (${playbook!.name}): ${assessment.priorityTier} (${assessment.fitScore}/100) · Est. SaaS Floor ${formatUsdFloorRange(assessment.estAnnualFootprintUsd)}`,
        ]
      : []),
    ...(result.caaIssuers && result.caaIssuers.length > 0
      ? [`PKI CAA Issuers: ${result.caaIssuers.join(', ')}`]
      : []),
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
      `Email security posture: ${result.dmarcPolicy} (Grade ${maturity.emailAuthGrade}${result.dmarcPolicy === 'p=reject' ? ' — strict enterprise enforcement' : result.dmarcPolicy === 'p=quarantine' ? ' — partial enforcement' : ' — monitoring only'}), SPF ${spfAudit.lookupCount}/10 (${spfAudit.status}).`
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
    `- **Extension Blind-Spot:** ${extStats.blindSpotPct}% (${extStats.blindSpotCount} of ${extStats.total} core vendors DNS-only)`,
    `- **Maturity:** Composite ${maturity.composite}/100 · AI ${maturity.aiReadiness} (${maturity.aiTier}) · Email Auth ${maturity.emailAuthGrade} (${maturity.emailAuthScore}/100) · Security ${maturity.securityDepth} (${maturity.securityTier})`,
    `- **Email Auth:** ${dmarcLabel} · ${spfLabel}`,
    ...(result.caaIssuers && result.caaIssuers.length > 0
      ? [`- **PKI CAA Authorities:** ${result.caaIssuers.join(', ')}`]
      : []),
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
    `**LinkedIn DM (${variants.engineering.channels.linkedinDm.charCount} chars):** ${variants.engineering.channels.linkedinDm.body}`,
    ``,
    `### RevOps & GTM (${variants.revops.targetTitle})`,
    `**Subject:** ${variants.revops.emailSubject}`,
    ``,
    variants.revops.emailBody,
    ``,
    `**LinkedIn DM (${variants.revops.channels.linkedinDm.charCount} chars):** ${variants.revops.channels.linkedinDm.body}`,
    ``,
    `### Security & IT (${variants.security.targetTitle})`,
    `**Subject:** ${variants.security.emailSubject}`,
    ``,
    variants.security.emailBody,
    ``,
    `**LinkedIn DM (${variants.security.channels.linkedinDm.charCount} chars):** ${variants.security.channels.linkedinDm.body}`,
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
