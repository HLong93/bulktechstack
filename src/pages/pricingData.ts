import { FREE_ROWS, PACK_ROWS } from '../credits';
import { TOTAL_VENDOR_COUNT } from '../engine/vendorCatalog';

export interface MatrixRow {
  feature: string;
  free: string | boolean;
  pack: string | boolean;
}

export const PACK_HIGHLIGHTS: readonly string[] = [
  `Resolve ${PACK_ROWS} unique domains in 1 paid run instead of 25 free runs`,
  `All ${TOTAL_VENDOR_COUNT} vendors + RFC 7208 SPF & DMARC`,
  'Duplicate-host lookup dedupe with Account ID rejoin',
  'Runs locally via browser DoH — zero server storage',
  'Stopped or failed batches use zero credits',
];

export const FREE_HIGHLIGHTS: readonly string[] = [
  `All ${TOTAL_VENDOR_COUNT} vendors + SPF & DMARC`,
  `Up to ${FREE_ROWS} unique domains per batch (free CSV export)`,
  '3 instant 10-domain industry demos ready to test',
  'Custom CSV column & dup-ID preservation',
  'UTF-8 BOM CSV & Plate PNG export',
];

export const COMPARISON_ROWS: readonly MatrixRow[] = [
  {
    feature: 'Domains per browser batch',
    free: 'Up to 10',
    pack: 'Up to 250 unique / batch',
  },
  {
    feature: 'Vendor & auth checks',
    free: `${TOTAL_VENDOR_COUNT} + SPF/DMARC`,
    pack: `${TOTAL_VENDOR_COUNT} + SPF/DMARC`,
  },
  {
    feature: 'Duplicate-host lookup dedupe',
    free: true,
    pack: true,
  },
  {
    feature: 'Custom CSV column preservation',
    free: true,
    pack: true,
  },
  {
    feature: 'UTF-8 BOM-safe CSV export',
    free: true,
    pack: true,
  },
  {
    feature: 'Account Brief PNG (16:9 & 9:16)',
    free: 'Watermark-free',
    pack: 'Watermark-free',
  },
  {
    feature: 'Hedged DoH dual-resolver failover',
    free: true,
    pack: true,
  },
  {
    feature: 'Zero server domain storage',
    free: true,
    pack: true,
  },
  {
    feature: 'DNS record coverage & RFC 7208 SPF audit',
    free: 'MX, TXT, NS, CNAME, CAA, _dmarc + SUB',
    pack: 'MX, TXT, NS, CNAME, CAA, _dmarc + SUB',
  },
  {
    feature: 'ICP Playbooks & Clay / Claude AI Bridge',
    free: true,
    pack: true,
  },
  {
    feature: 'Anti-flake Watchlist (local drift)',
    free: 'Up to 50 local hosts',
    pack: 'Up to 50 local hosts',
  },
  {
    feature: 'Saved batch snapshots (local)',
    free: 'Up to 15 local',
    pack: 'Up to 15 local',
  },
  {
    feature: 'Client workspaces & seats',
    free: '1 seat',
    pack: '1 seat',
  },
  {
    feature: 'Commercial invoices & support',
    free: 'Self-serve docs',
    pack: 'Waffo receipt',
  },
];

export const ANNUAL_BENCHMARK_ROWS: ReadonlyArray<{
  tool: string;
  annualSpend: string;
  scope: string;
  highlight?: boolean;
}> = [
  {
    tool: 'BulkTechStack CSV Pack',
    annualSpend: '$29 once (no annual renewal)',
    scope: '5 × 250 unique domains · Live DoH DNS + SPF/DMARC · Lossless CRM IDs',
    highlight: true,
  },
  {
    tool: 'BuiltWith',
    annualSpend: '$3,540 – $11,940 / year',
    scope: 'Periodic server crawl · Basic caps at 2 technologies & 1 login',
  },
  {
    tool: 'Wappalyzer',
    annualSpend: '$2,400 – $5,400 / year',
    scope: 'Frontend DOM & CRM sync · Annual Pro commitment',
  },
  {
    tool: 'WhatRuns',
    annualSpend: 'Free tab plugin · Enterprise ~$12,000 / year',
    scope: 'Browser-tab DOM only · No bulk CSV in free plugin · No DNS/SPF/DMARC',
  },
  {
    tool: 'RunsOnWhat',
    annualSpend: '$2,388 – $3,588 / year',
    scope: 'Reverse tool-to-company lists · No bring-your-own-CSV rejoin',
  },
];

export const BILLING_FAQS: ReadonlyArray<{ q: string; a: string }> = [
  {
    q: 'How does CSV Pack billing work?',
    a: 'The CSV Pack is a one-time $29 purchase for five batches. No Google sign-in is required before checkout — credits activate immediately in this browser after payment. Optionally add a backup email to receive a permanent recovery link and redeem code, or sign in with Google anytime to restore Google-linked orders. Subscription plans are not yet available.',
  },
  {
    q: 'Do CSV Pack credits expire?',
    a: 'No. The $29 one-time CSV Pack is built for occasional enrichment sweeps — quarterly QBR lists, conference CSVs, or SDR territory refreshes. Unused batch credits roll forward with no expiration date. A confirmed paid batch uses one credit when it finishes with more than 10 usable results. Stopped or failed batches use no credit.',
  },
  {
    q: 'Can I receive a formal PDF invoice for procurement?',
    a: 'Keep your Waffo receipt for reimbursement. If you need a specific invoice format, contact hello@bulktechstack.com before purchasing.',
  },
  {
    q: 'How do monthly and yearly renewals and cancellations work?',
    a: 'CSV Pack is a one-time purchase. Pro and Agency are planned and are not available for checkout.',
  },
  {
    q: 'What if a paid delivery fails or fails to activate?',
    a: 'Any duplicate charge, billing error, or undelivered paid pack that cannot be provisioned promptly qualifies for a full refund back to the original payment method. See the Refund Policy for exact processing details.',
  },
  {
    q: 'Does upgrading change how DNS records are queried?',
    a: 'No. Every tier runs the exact same browser-local DoH engine against dns.google and cloudflare-dns.com with zero server-side domain storage.',
  },
];
