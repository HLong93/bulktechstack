import { FREE_ROWS } from '../credits';
import { parseCsvText } from './csvParser';
import type { ParsedSheet } from './types';

export const REVOPS_SAMPLE_120_SOURCE = 'revops-120-sample.csv';

const SAMPLE_120_UNIQUE_DOMAINS: readonly string[] = [
  // First 10 unique public domains — resolved live via RFC 8484 DoH
  'stripe.com',
  'linear.app',
  'figma.com',
  'vercel.com',
  'hubspot.com',
  'datadoghq.com',
  'cloudflare.com',
  'okta.com',
  'notion.so',
  'snowflake.com',
  // Next 95 distinct B2B public domains (105 unique total)
  'atlassian.com',
  'slack.com',
  'zoom.us',
  'airtable.com',
  'asana.com',
  'monday.com',
  'clickup.com',
  'miro.com',
  'loom.com',
  'calendly.com',
  'intercom.com',
  'zendesk.com',
  'freshworks.com',
  'helpscout.com',
  'front.com',
  'salesforce.com',
  'gong.io',
  'outreach.io',
  'salesloft.com',
  'apollo.io',
  'zoominfo.com',
  'clearbit.com',
  'segment.com',
  'amplitude.com',
  'mixpanel.com',
  'pendo.io',
  'posthog.com',
  'braze.com',
  'klaviyo.com',
  'customer.io',
  'twilio.com',
  'sendgrid.com',
  'postmarkapp.com',
  'mailgun.com',
  'resend.com',
  'anthropic.com',
  'openai.com',
  'cohere.com',
  'databricks.com',
  'mongodb.com',
  'supabase.com',
  'planetscale.com',
  'neon.tech',
  'turso.tech',
  'render.com',
  'netlify.com',
  'fastly.com',
  'akamai.com',
  'digitalocean.com',
  'linode.com',
  'github.com',
  'gitlab.com',
  'bitbucket.org',
  'sentry.io',
  'pagerduty.com',
  'launchdarkly.com',
  'snyk.io',
  'crowdstrike.com',
  'sentinelone.com',
  'zscaler.com',
  'wiz.io',
  'vanta.com',
  'drata.com',
  'onetrust.com',
  'auth0.com',
  'duo.com',
  'tailscale.com',
  '1password.com',
  'jamf.com',
  'proofpoint.com',
  'mimecast.com',
  'docusign.com',
  'pandadoc.com',
  'box.com',
  'dropbox.com',
  'webflow.com',
  'shopify.com',
  'zapier.com',
  'make.com',
  'workato.com',
  'rippling.com',
  'deel.com',
  'remote.com',
  'carta.com',
  'greenhouse.io',
  'lever.co',
  'ashbyhq.com',
  'brex.com',
  'ramp.com',
  'mercury.com',
  'plaid.com',
  'adyen.com',
  'checkout.com',
  'paddle.com',
  'chargebee.com',
] as const;

// 15 repeated domains to demonstrate automatic free deduplication (120 rows total)
const SAMPLE_120_DUPLICATE_DOMAINS: readonly string[] = [
  'stripe.com',
  'linear.app',
  'figma.com',
  'vercel.com',
  'hubspot.com',
  'atlassian.com',
  'slack.com',
  'zoom.us',
  'airtable.com',
  'asana.com',
  'monday.com',
  'clickup.com',
  'miro.com',
  'loom.com',
  'calendly.com',
] as const;

const SYNTHETIC_OWNERS = [
  'RevOps-Pod-East',
  'RevOps-Pod-West',
  'RevOps-Pod-EMEA',
  'RevOps-Pod-Strategic',
] as const;

const SYNTHETIC_SEGMENTS = [
  'Enterprise',
  'Mid-Market',
  'Growth',
  'Strategic',
] as const;

export function buildRevopsSample120Csv(): string {
  const allDomains = [...SAMPLE_120_UNIQUE_DOMAINS, ...SAMPLE_120_DUPLICATE_DOMAINS];
  const lines = ['account_id,crm_owner,segment,domain'];
  allDomains.forEach((domain, idx) => {
    const accountId = `SFDC-${String(idx + 1).padStart(3, '0')}`;
    const owner = SYNTHETIC_OWNERS[idx % SYNTHETIC_OWNERS.length];
    const segment = SYNTHETIC_SEGMENTS[idx % SYNTHETIC_SEGMENTS.length];
    lines.push(`${accountId},${owner},${segment},${domain}`);
  });
  return lines.join('\n');
}

export function buildRevopsSample120Sheet(): ParsedSheet {
  return parseCsvText(buildRevopsSample120Csv(), REVOPS_SAMPLE_120_SOURCE, 'domain');
}

export function isRevopsSample120Sheet(sheet: ParsedSheet | null | undefined): boolean {
  return Boolean(sheet && sheet.sourceName === REVOPS_SAMPLE_120_SOURCE);
}

/**
 * Formats the exact accounting line for the 120-account RevOps sample mode:
 * e.g. "105 unique domains (15 duplicates deduped free) · 10 resolved live · 95 remaining = 10 more free rounds vs. 1 credit in CSV Pack ($29 once)."
 */
export function formatSample120AccountingLine(
  uniqueCount: number,
  duplicateRows: number,
  resolvedLiveCount: number,
  remainingCount: number,
  freeRows: number = FREE_ROWS
): string {
  const safeRemaining = Math.max(0, remainingCount);
  const moreFreeRounds = Math.ceil(safeRemaining / Math.max(1, freeRows));
  const roundLabel = moreFreeRounds === 1 ? 'more free round' : 'more free rounds';
  const dupLabel = duplicateRows === 1 ? 'duplicate deduped free' : 'duplicates deduped free';
  return `${uniqueCount} unique domains (${duplicateRows} ${dupLabel}) · ${resolvedLiveCount} resolved live · ${safeRemaining} remaining = ${moreFreeRounds} ${roundLabel} vs. 1 credit in CSV Pack ($29 once).`;
}
