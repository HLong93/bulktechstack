import type {
  DmarcPolicy,
  DomainScanResult,
  SpfAuditReport,
  SpfAuditStatus,
  SpfFinding,
  SpfMechanismEntry,
  SpfQualifier,
} from './types';

export const SPF_SCOPE_NOTE =
  'Counts direct top-level RFC 7208 section 4.6.4 DNS-querying mechanisms only (include, a, mx, ptr, exists, redirect; ip4/ip6/all do not count). Nested includes on third-party zones may increase effective hops.';

const KNOWN_SPF_VENDORS: ReadonlyArray<{ pattern: RegExp; vendorName: string }> = [
  { pattern: /(?:_spf|_netblocks\d*)\.google\.com$/i, vendorName: 'Google Workspace' },
  { pattern: /spf\.protection\.outlook\.com$/i, vendorName: 'Microsoft 365' },
  { pattern: /amazonses\.com$/i, vendorName: 'Amazon SES' },
  { pattern: /sendgrid\.net$/i, vendorName: 'SendGrid' },
  { pattern: /spf\.mtasv\.net$/i, vendorName: 'Postmark' },
  { pattern: /mailgun\.org$/i, vendorName: 'Mailgun' },
  { pattern: /(?:servers\.mcsv\.net|spf\.mandrillapp\.com)$/i, vendorName: 'Mailchimp' },
  { pattern: /hubspotemail\.net$/i, vendorName: 'HubSpot' },
  { pattern: /(?:_spf\.salesforce\.com|exacttarget\.com)$/i, vendorName: 'Salesforce' },
  { pattern: /aspmx\.pardot\.com$/i, vendorName: 'Pardot' },
  { pattern: /mktomail\.com$/i, vendorName: 'Adobe Marketo' },
  { pattern: /mail\.zendesk\.com$/i, vendorName: 'Zendesk' },
  { pattern: /(?:_?spf\.)?intercom\.io$/i, vendorName: 'Intercom' },
  { pattern: /email\.freshdesk\.com$/i, vendorName: 'Freshdesk' },
  { pattern: /helpscoutemail\.com$/i, vendorName: 'Help Scout' },
  { pattern: /(?:greenhouse\.io|greenhouse-outbound-mail)/i, vendorName: 'Greenhouse' },
  { pattern: /qualtrics\.com$/i, vendorName: 'Qualtrics' },
  { pattern: /(?:pphosted\.com|ppe-hosted\.com|proofpoint\.com)$/i, vendorName: 'Proofpoint' },
  { pattern: /mimecast\.com$/i, vendorName: 'Mimecast' },
  { pattern: /barracudanetworks\.com$/i, vendorName: 'Barracuda Email Security' },
  { pattern: /klaviyomail\.com$/i, vendorName: 'Klaviyo' },
  { pattern: /braze\.com$/i, vendorName: 'Braze' },
  { pattern: /(?:brevo|sendinblue)\.com$/i, vendorName: 'Brevo' },
  { pattern: /resend\.com$/i, vendorName: 'Resend' },
  { pattern: /(?:customer\.io|customeriomail\.com)$/i, vendorName: 'Customer.io' },
  { pattern: /(?:emsd1\.com|activecampaign\.com)$/i, vendorName: 'ActiveCampaign' },
  { pattern: /createsend\.com$/i, vendorName: 'Campaign Monitor' },
  { pattern: /mailjet\.com$/i, vendorName: 'Mailjet' },
  { pattern: /docusign\.(?:com|net)$/i, vendorName: 'DocuSign' },
  { pattern: /messagingengine\.com$/i, vendorName: 'Fastmail' },
  { pattern: /protonmail\.ch$/i, vendorName: 'Proton Mail' },
  { pattern: /zoho(?:mail)?\.(?:com|eu|in)$/i, vendorName: 'Zoho' },
  { pattern: /spf\.stripe\.com$/i, vendorName: 'Stripe' },
  { pattern: /gong\.io$/i, vendorName: 'Gong' },
  { pattern: /outreach\.io$/i, vendorName: 'Outreach' },
  { pattern: /salesloft\.com$/i, vendorName: 'Salesloft' },
  { pattern: /pagerduty\.com$/i, vendorName: 'PagerDuty' },
  { pattern: /lever\.co$/i, vendorName: 'Lever' },
  { pattern: /box\.com$/i, vendorName: 'Box' },
  { pattern: /webex\.com$/i, vendorName: 'Cisco Webex' },
];

function cleanTxtRecord(raw: string): string {
  return raw.replace(/"\s*"/g, '').replace(/^"|"$/g, '').trim();
}

function mapSpfVendor(domainValue: string): string | undefined {
  const clean = domainValue.trim().toLowerCase().replace(/\.$/, '');
  if (!clean) return undefined;
  for (const item of KNOWN_SPF_VENDORS) {
    if (item.pattern.test(clean)) return item.vendorName;
  }
  return undefined;
}

/**
 * Deterministic RFC 7208 section 4.6.4 SPF 10-lookup & hygiene auditor.
 * Counts DNS-querying mechanisms (include, a, mx, ptr, exists, redirect) while
 * strictly excluding non-counting mechanisms (ip4, ip6, all, exp).
 */
export function auditSpfFromTxtRecords(
  txtRecords: readonly string[],
  host = '',
  dmarcPolicy?: DmarcPolicy
): SpfAuditReport {
  const cleaned = txtRecords.map(cleanTxtRecord).filter(Boolean);
  const spfRecords = cleaned.filter((rec) => /^v=spf1(?:\s|$)/i.test(rec));
  const spfRecordCount = spfRecords.length;
  const multipleSpfRecords = spfRecordCount > 1;

  const countsByMechanism = {
    include: 0,
    a: 0,
    mx: 0,
    ptr: 0,
    exists: 0,
    redirect: 0,
  };

  const mechanisms: SpfMechanismEntry[] = [];
  const findings: SpfFinding[] = [];
  const dmarcSpoofExposure =
    dmarcPolicy === undefined ? undefined : dmarcPolicy === null || dmarcPolicy === 'p=none';

  if (spfRecordCount === 0) {
    findings.push({
      id: 'spf-missing',
      severity: 'err',
      title: 'No SPF TXT record published',
      detail: 'No v=spf1 record was returned at the domain apex; receivers cannot verify authorized SMTP relays.',
      rfcRef: 'RFC 7208 §3.1',
    });
    if (dmarcPolicy === 'p=none') {
      findings.push({
        id: 'dmarc-monitoring-only',
        severity: 'warn',
        title: 'DMARC p=none leaves domain exposed to spoofing',
        detail: 'DMARC is set to monitoring mode (p=none) without SPF authorization.',
        rfcRef: 'RFC 7489 §6.3',
      });
    } else if (dmarcPolicy === null) {
      findings.push({
        id: 'dmarc-missing',
        severity: 'warn',
        title: 'No DMARC policy published at _dmarc',
        detail: 'Without SPF or DMARC, unauthorized senders face no published policy enforcement.',
        rfcRef: 'RFC 7489 §6.3',
      });
    }

    return {
      host,
      rawSpf: null,
      spfRecordCount: 0,
      multipleSpfRecords: false,
      lookupCount: 0,
      maxLookups: 10,
      countsByMechanism,
      mechanisms,
      qualifier: 'none',
      status: 'missing',
      dmarcSpoofExposure,
      findings,
      scopeNote: SPF_SCOPE_NOTE,
    };
  }

  const rawSpf = spfRecords[0];
  const tokens = rawSpf.split(/\s+/).slice(1).filter(Boolean);
  let allQualifier: '-all' | '~all' | '?all' | '+all' | null = null;
  let hasRedirect = false;

  for (const token of tokens) {
    const lower = token.toLowerCase();

    if (/^redirect=/i.test(lower)) {
      const value = token.slice(token.indexOf('=') + 1);
      hasRedirect = true;
      countsByMechanism.redirect += 1;
      mechanisms.push({
        mechanism: 'redirect',
        raw: token,
        value,
        countsTowardLimit: true,
        vendorName: mapSpfVendor(value),
      });
      continue;
    }

    if (/^exp=/i.test(lower)) {
      const value = token.slice(token.indexOf('=') + 1);
      mechanisms.push({
        mechanism: 'exp',
        raw: token,
        value,
        countsTowardLimit: false,
      });
      continue;
    }

    const stripped = token.replace(/^[+\-~?]/, '');
    const strippedLower = stripped.toLowerCase();

    if (strippedLower === 'all') {
      const prefix = /^[+\-~?]/.test(token) ? token[0] : '+';
      allQualifier = `${prefix}all` as '-all' | '~all' | '?all' | '+all';
      mechanisms.push({
        mechanism: 'all',
        raw: token,
        value: allQualifier,
        countsTowardLimit: false,
      });
      continue;
    }

    if (/^include:/i.test(strippedLower)) {
      const value = stripped.slice(8);
      countsByMechanism.include += 1;
      mechanisms.push({
        mechanism: 'include',
        raw: token,
        value,
        countsTowardLimit: true,
        vendorName: mapSpfVendor(value),
      });
      continue;
    }

    if (/^a(?:[:/].*)?$/i.test(strippedLower)) {
      const value = stripped.includes(':') ? stripped.slice(2) : host || 'apex';
      countsByMechanism.a += 1;
      mechanisms.push({
        mechanism: 'a',
        raw: token,
        value,
        countsTowardLimit: true,
      });
      continue;
    }

    if (/^mx(?:[:/].*)?$/i.test(strippedLower)) {
      const value = stripped.includes(':') ? stripped.slice(3) : host || 'apex';
      countsByMechanism.mx += 1;
      mechanisms.push({
        mechanism: 'mx',
        raw: token,
        value,
        countsTowardLimit: true,
      });
      continue;
    }

    if (/^ptr(?::.*)?$/i.test(strippedLower)) {
      const value = stripped.includes(':') ? stripped.slice(4) : host || 'apex';
      countsByMechanism.ptr += 1;
      mechanisms.push({
        mechanism: 'ptr',
        raw: token,
        value,
        countsTowardLimit: true,
      });
      continue;
    }

    if (/^exists:/i.test(strippedLower)) {
      const value = stripped.slice(7);
      countsByMechanism.exists += 1;
      mechanisms.push({
        mechanism: 'exists',
        raw: token,
        value,
        countsTowardLimit: true,
      });
      continue;
    }

    if (/^ip4:/i.test(strippedLower)) {
      const value = stripped.slice(4);
      mechanisms.push({
        mechanism: 'ip4',
        raw: token,
        value,
        countsTowardLimit: false,
      });
      continue;
    }

    if (/^ip6:/i.test(strippedLower)) {
      const value = stripped.slice(4);
      mechanisms.push({
        mechanism: 'ip6',
        raw: token,
        value,
        countsTowardLimit: false,
      });
      continue;
    }
  }

  const qualifier: SpfQualifier = allQualifier ?? (hasRedirect ? 'redirect' : 'none');
  const lookupCount =
    countsByMechanism.include +
    countsByMechanism.a +
    countsByMechanism.mx +
    countsByMechanism.ptr +
    countsByMechanism.exists +
    countsByMechanism.redirect;

  let status: SpfAuditStatus;
  if (multipleSpfRecords || lookupCount > 10) {
    status = 'overflow';
  } else if (
    lookupCount >= 8 ||
    qualifier === '+all' ||
    qualifier === '?all' ||
    qualifier === 'none' ||
    countsByMechanism.ptr > 0
  ) {
    status = 'warning';
  } else {
    status = 'safe';
  }

  if (multipleSpfRecords) {
    findings.push({
      id: 'spf-duplicate',
      severity: 'err',
      title: `Duplicate v=spf1 TXT records (${spfRecordCount} published)`,
      detail: 'RFC 7208 section 3.2 requires a single v=spf1 record per domain; multiple records trigger PermError at receiving mail servers.',
      rfcRef: 'RFC 7208 §3.2',
    });
  }

  if (lookupCount > 10) {
    findings.push({
      id: 'spf-overflow',
      severity: 'err',
      title: `SPF lookup limit exceeded (${lookupCount}/10)`,
      detail: `Direct DNS-querying mechanisms exceed the 10-lookup cap by ${lookupCount - 10}, causing RFC 7208 PermError delivery failures.`,
      rfcRef: 'RFC 7208 §4.6.4',
    });
  } else if (lookupCount >= 8) {
    const remaining = 10 - lookupCount;
    findings.push({
      id: 'spf-near-limit',
      severity: 'warn',
      title: `High SPF lookup utilization (${lookupCount}/10)`,
      detail:
        remaining === 0
          ? 'At the exact 10-lookup cap before accounting for nested includes; adding one more mail vendor risks PermError.'
          : `Only ${remaining} direct lookup slot${remaining === 1 ? '' : 's'} remaining before the RFC 7208 10-lookup PermError ceiling.`,
      rfcRef: 'RFC 7208 §4.6.4',
    });
  } else if (!multipleSpfRecords) {
    findings.push({
      id: 'spf-lookups-ok',
      severity: 'ok',
      title: `Direct lookups within RFC 7208 cap (${lookupCount}/10)`,
      detail: `${lookupCount} of 10 direct DNS-querying mechanisms used (ip4, ip6, and all do not count toward the limit).`,
      rfcRef: 'RFC 7208 §4.6.4',
    });
  }

  if (qualifier === '+all') {
    findings.push({
      id: 'spf-plus-all',
      severity: 'err',
      title: 'Open +all permits any IP to spoof domain',
      detail: 'The +all mechanism authorizes every host on the internet to send mail on behalf of this domain.',
      rfcRef: 'RFC 7208 §5.1',
    });
  } else if (qualifier === '?all') {
    findings.push({
      id: 'spf-neutral-all',
      severity: 'warn',
      title: 'Neutral ?all provides no spoofing enforcement',
      detail: 'Receiving mail servers treat ?all as neutral rather than softfail (~all) or hardfail (-all).',
      rfcRef: 'RFC 7208 §5.1',
    });
  } else if (qualifier === 'none') {
    findings.push({
      id: 'spf-no-all',
      severity: 'warn',
      title: 'Missing terminal all or redirect mechanism',
      detail: 'An SPF policy without a closing -all, ~all, or redirect= defaults to neutral handling.',
      rfcRef: 'RFC 7208 §5.1',
    });
  }

  if (countsByMechanism.ptr > 0) {
    findings.push({
      id: 'spf-deprecated-ptr',
      severity: 'warn',
      title: 'Deprecated ptr mechanism detected',
      detail: 'RFC 7208 section 5.5 strongly discourages ptr lookups because they are slow and unreliable.',
      rfcRef: 'RFC 7208 §5.5',
    });
  }

  if (dmarcPolicy === 'p=none') {
    findings.push({
      id: 'dmarc-monitoring-only',
      severity: 'warn',
      title: 'DMARC p=none leaves domain exposed to spoofing',
      detail: 'DMARC is published in monitor-only mode (p=none); fraudulent senders are neither quarantined nor rejected.',
      rfcRef: 'RFC 7489 §6.3',
    });
  } else if (dmarcPolicy === null) {
    findings.push({
      id: 'dmarc-missing',
      severity: 'warn',
      title: 'No DMARC policy published at _dmarc',
      detail: 'No _dmarc TXT policy was detected, leaving spoofing disposition unconfigured.',
      rfcRef: 'RFC 7489 §6.3',
    });
  }

  return {
    host,
    rawSpf,
    spfRecordCount,
    multipleSpfRecords,
    lookupCount,
    maxLookups: 10,
    countsByMechanism,
    mechanisms,
    qualifier,
    status,
    dmarcSpoofExposure,
    findings,
    scopeNote: SPF_SCOPE_NOTE,
  };
}

/**
 * Returns the attached SpfAuditReport from a DomainScanResult when available,
 * or deterministically derives it from stored raw/grouped SPF excerpts for v2 snapshots.
 */
export function auditSpfRecord(result: DomainScanResult): SpfAuditReport {
  const host = result.normalizedHost || result.host;
  if (result.spfAudit) {
    if (result.spfAudit.dmarcSpoofExposure === undefined) {
      return {
        ...result.spfAudit,
        dmarcSpoofExposure: result.dmarcPolicy === null || result.dmarcPolicy === 'p=none',
      };
    }
    return result.spfAudit;
  }

  const spfTexts: string[] = [];

  // Prefer canonical name === 'SPF' rawSignals (one emitted per actual v=spf1 TXT record)
  for (const sig of result.rawSignals) {
    if (sig.name === 'SPF') {
      const cleaned = cleanTxtRecord(sig.excerpt);
      if (cleaned) spfTexts.push(cleaned);
    }
  }

  if (spfTexts.length === 0) {
    const groupedSpf = result.groupedSignals.find((s) => s.isPolicy && s.name === 'SPF');
    if (groupedSpf) {
      for (const ex of groupedSpf.excerpts) {
        const cleaned = cleanTxtRecord(ex);
        if (cleaned) spfTexts.push(cleaned);
      }
    }
  }

  if (spfTexts.length === 0) {
    const seen = new Set<string>();
    for (const sig of result.rawSignals) {
      if (sig.type === 'TXT' && /^"?v=spf1(?:\s|$)/i.test(sig.excerpt.trim())) {
        const cleaned = cleanTxtRecord(sig.excerpt);
        if (cleaned && !seen.has(cleaned)) {
          seen.add(cleaned);
          spfTexts.push(cleaned);
        }
      }
    }
  }

  return auditSpfFromTxtRecords(spfTexts, host, result.dmarcPolicy);
}
