import type { DomainScanResult, OutreachDossier } from './types';
import { getDetectedVendors } from './domainSignals';
import { CATEGORY_META, getVendorSpec } from './vendorCatalog';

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

function humanizeCompany(host: string): string {
  const root = host.split('.')[0] ?? host;
  return root
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function generateOutreachDossier(result: DomainScanResult): OutreachDossier {
  const host = result.normalizedHost || result.host;
  const company = humanizeCompany(host);
  const checkedDateLabel = formatHumanUtcDate(result.checkedUtc);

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

  const crmNoteLines = [
    `DNS Stack Research — ${host} (${checkedDateLabel})`,
    `Status: ${result.status} | Auth posture: ${dmarcLabel}, ${spfLabel} | Resolver: ${result.resolverUsed} (${result.latencyMs} ms)`,
    `Observed vendors (${detectedVendors.length}): ${signalSummary}.`,
    primarySpec
      ? `Suggested angle: ${primarySpec.outreachAngle}`
      : 'Suggested angle: Confirm active stack internally before pitching technical replacements.',
  ];
  const crmNote = crmNoteLines.join('\n');

  // Natural 2-line SDR email — strictly zero creepy verification-token / TXT-record jargon.
  let emailSubject: string;
  let emailBody: string;

  if (primarySignal && secondarySignal) {
    emailSubject = `Quick question on ${company}'s ${primarySignal.name} setup`;
    emailBody = `Noticed teams running ${primarySignal.name} alongside ${secondarySignal.name} often hit handoff friction as headcount scales.\nOpen to a 10-minute look at how similar ${company}-stage teams keep both workflows clean?`;
  } else if (primarySignal) {
    emailSubject = `${company} + ${primarySignal.name} workflows`;
    emailBody = `Teams scaling on ${primarySignal.name} usually start flagging visibility and governance gaps right around this stage.\nWorth comparing notes on how peer ${primaryPersona.toLowerCase()}s are streamlining that workflow this quarter?`;
  } else if (result.dmarcPolicy === 'p=none' || !result.dmarcPolicy) {
    emailSubject = `Email trust & deliverability at ${company}`;
    emailBody = `Saw ${company}'s domain still leaves room to tighten outbound trust controls before hitting enterprise inbox filters.\nHappy to share a short two-step checklist our customers use to protect reply rates without breaking campaigns?`;
  } else {
    emailSubject = `Quick note for ${company}'s ops team`;
    emailBody = `Strong security posture on ${host} already puts ${company} ahead of most peer teams we review.\nWould a quick benchmark on adjacent workflow automation be useful for this quarter's roadmap?`;
  }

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
      `Email security posture: ${result.dmarcPolicy}${result.dmarcPolicy === 'p=reject' ? ' (strict enterprise enforcement)' : result.dmarcPolicy === 'p=quarantine' ? ' (partial enforcement)' : ' (monitoring only)'}.`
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
    `## Cold Email Draft`,
    `**Subject:** ${emailSubject}`,
    ``,
    emailBody,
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
    emailSubject,
    emailBody,
    talkingPoints,
    markdown,
  };
}
