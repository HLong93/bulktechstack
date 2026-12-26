import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileSpreadsheet,
  Info,
  Mail,
  Search,
  ShieldCheck,
  Terminal,
  UserCheck,
  X,
} from 'lucide-react';
import type { Category, DnsRecordType, RoutePath, SignalConfidence } from '../engine/types';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  EMAIL_AUTH_POLICIES,
  TOTAL_CHECK_COUNT,
  TOTAL_VENDOR_COUNT,
  VENDOR_CATALOG,
  VENDOR_COUNTS_BY_CATEGORY,
} from '../engine/vendorCatalog';

export interface StorySectionsProps {
  onInspectSampleDomain?: (domain: string) => void;
  onLoadSampleCsv?: () => void;
  onNavigate?: (path: RoutePath) => void;
}

type AtlasFilter = 'all' | Category;

interface AtlasItemDetail {
  id: string;
  name: string;
  kind: 'vendor' | 'policy';
  category?: Category;
  recordTypes: DnsRecordType[];
  signatureExample: string;
  confidenceTypical: SignalConfidence;
  buyerPersona: string;
  outreachAngle: string;
  whyHiddenFromExtensions: string;
  isSelfVerification?: boolean;
}

const SIM_ROWS = [
  {
    id: 'A21',
    rowNumber: 1,
    contact: 'Maya Lin',
    role: 'VP Engineering',
    domain: 'stripe.com',
    arr: '$420k',
  },
  {
    id: 'B31',
    rowNumber: 2,
    contact: 'Devon Park',
    role: 'Head of Security',
    domain: 'stripe.com',
    arr: '$420k',
  },
  {
    id: 'C42',
    rowNumber: 3,
    contact: 'Priya Nair',
    role: 'RevOps Lead',
    domain: 'stripe.com',
    arr: '$420k',
  },
] as const;

const PACKET_SEGMENTS = [
  {
    id: 'record-type',
    step: '1',
    label: 'Record Type',
    token: 'TXT',
    accent: 'var(--bts-cat-cloud-fg)',
    bg: 'var(--bts-cat-cloud-bg)',
    border: 'var(--bts-cat-cloud-border)',
    title: 'Authoritative Apex DNS Record (RFC 8484 DoH)',
    detail:
      'Queried directly from your browser over encrypted DNS-over-HTTPS (dns.google with automatic cloudflare-dns.com fallback). Zero HTML scraping, zero bot blockers, and zero server-side domain logging.',
  },
  {
    id: 'prefix',
    step: '2',
    label: 'Verification Prefix',
    token: 'anthropic-domain-verification=',
    accent: 'var(--bts-cat-ai-fg)',
    bg: 'var(--bts-cat-ai-bg)',
    border: 'var(--bts-cat-ai-border)',
    title: 'Deterministic Vendor Ownership Namespace',
    detail:
      'Published by IT administrators when claiming corporate SSO, workspace seat governance, or API billing controls. Browser extensions cannot read DNS TXT records because they never render inside homepage markup.',
  },
  {
    id: 'masked-token',
    step: '3',
    label: 'Masked Token',
    token: 'v9k4••••••••8m2p',
    accent: 'var(--bts-cat-crm-fg)',
    bg: 'var(--bts-cat-crm-bg)',
    border: 'var(--bts-cat-crm-border)',
    title: 'Proof-of-Control Challenge Payload',
    detail:
      'High-entropy verification string confirming active domain authority rather than an individual personal signup. BulkTechStack matches the deterministic prefix and trims wire excerpts cleanly for audit trails.',
  },
  {
    id: 'utc-time',
    step: '4',
    label: 'Human UTC Check Time',
    token: 'Dec 26, 2026 UTC',
    accent: 'var(--bts-cat-security-fg)',
    bg: 'var(--bts-cat-security-bg)',
    border: 'var(--bts-cat-security-border)',
    title: 'Point-in-Time CRM Audit Stamp',
    detail:
      'Every lookup records an exact human-readable UTC date (never raw ISO T..Z strings in briefs or notes), and duplicate CSV rows inherit the exact same timestamp from the single deduplicated DoH query.',
  },
] as const;

const DNS_LIMIT_BADGES = [
  {
    id: 'personal-seat',
    label: 'Personal seat',
    tone: 'warn' as const,
    summary:
      'Individual credit-card trials rarely require corporate domain verification, so shadow usage stays invisible in apex DNS.',
  },
  {
    id: 'stale-config',
    label: 'Stale config',
    tone: 'warn' as const,
    summary:
      'Old TXT verification strings or SPF includes can linger after a contract ends until IT prunes the zone file.',
  },
  {
    id: 'non-dns-js',
    label: 'Non-DNS JS',
    tone: 'neutral' as const,
    summary:
      'Purely client-side scripts (cookie widgets, ad pixels, A/B snippets) without DNS auth do not appear in DNS lookups.',
  },
  {
    id: 'invalid',
    label: 'Invalid',
    tone: 'err' as const,
    summary:
      'Malformed strings, bare company names, or raw IPv4 addresses are flagged immediately without firing wasted DoH calls.',
  },
  {
    id: 'retry',
    label: 'Retry',
    tone: 'warn' as const,
    summary:
      'If dns.google times out, BulkTechStack automatically retries once against cloudflare-dns.com before marking Inconclusive.',
  },
  {
    id: 'no-match',
    label: 'No match',
    tone: 'slate' as const,
    summary:
      'The domain resolved cleanly in public DNS, but publishes none of the 68 tracked vendor signatures right now.',
  },
] as const;

interface RecordRoutingScenario {
  id: string;
  tabLabel: string;
  recordType: DnsRecordType;
  host: string;
  liveDemoHost: string;
  vendorName: string;
  category: Category | 'auth';
  confidence: SignalConfidence;
  wireSnippet: string;
  primaryBuyer: string;
  secondaryBuyer: string;
  whyItMatters: string;
  crmNote: string;
  emailSubject: string;
  emailBody: string;
}

const ROUTING_SCENARIOS: readonly RecordRoutingScenario[] = [
  {
    id: 'txt-verify',
    tabLabel: 'TXT (Verify)',
    recordType: 'TXT',
    host: 'acme-cloud.io',
    liveDemoHost: 'anthropic.com',
    vendorName: 'Anthropic',
    category: 'ai',
    confidence: 'high',
    wireSnippet: '"anthropic-domain-verification=v9k4••••••••8m2p"',
    primaryBuyer: 'VP Engineering / Head of AI',
    secondaryBuyer: 'CTO / Platform Lead',
    whyItMatters:
      'Enterprise AI workspace verification confirms executive budget and central seat governance rather than ad-hoc developer trials.',
    crmNote:
      'DNS Stack Research — acme-cloud.io (Dec 26, 2026 UTC)\nObserved: Anthropic (TXT, high) alongside Okta & Datadog.\nRouting: Prioritize VP Engineering on AI workflow governance and eval speed.',
    emailSubject: 'Quick question on Acme Cloud’s AI engineering workflows',
    emailBody:
      'Noticed engineering orgs scaling Claude across product teams usually hit prompt governance and review bottlenecks right around this stage.\nOpen to a 10-minute look at how peer teams keep rollout velocity high without manual policy checks?',
  },
  {
    id: 'mx',
    tabLabel: 'MX',
    recordType: 'MX',
    host: 'northstar-fin.com',
    liveDemoHost: 'okta.com',
    vendorName: 'Proofpoint',
    category: 'security',
    confidence: 'high',
    wireSnippet: '10 mxa-00481901.gslb.pphosted.com.',
    primaryBuyer: 'CISO / Email Security Architect',
    secondaryBuyer: 'IT Infrastructure Director',
    whyItMatters:
      'Inbound MX gateways like Proofpoint or Mimecast correlate tightly with enterprise ACVs, formal security review, and dedicated SecOps staffing.',
    crmNote:
      'DNS Stack Research — northstar-fin.com (Dec 26, 2026 UTC)\nObserved: Proofpoint (MX, high), DMARC p=reject.\nRouting: Enterprise security buyer — lead with SOC 2, SAML SSO, and audit logs.',
    emailSubject: 'Security review readiness for Northstar Fin',
    emailBody:
      'Teams running dedicated enterprise mail security gateways usually expect clean SSO and audit exports from day one of evaluation.\nHappy to send our 2-page architecture brief ahead of next quarter’s vendor review?',
  },
  {
    id: 'txt-spf',
    tabLabel: 'TXT (SPF)',
    recordType: 'TXT',
    host: 'velox-crm.com',
    liveDemoHost: 'stripe.com',
    vendorName: 'Salesforce',
    category: 'crm',
    confidence: 'medium',
    wireSnippet: '"v=spf1 include:_spf.google.com include:_spf.salesforce.com include:sendgrid.net ~all"',
    primaryBuyer: 'VP Sales / RevOps Director',
    secondaryBuyer: 'Marketing Operations Manager',
    whyItMatters:
      'Authorized SPF senders uncover back-office CRM and transactional mail stacks that never drop JavaScript tags onto marketing pages.',
    crmNote:
      'DNS Stack Research — velox-crm.com (Dec 26, 2026 UTC)\nObserved: Salesforce + SendGrid in apex SPF alongside Google Workspace.\nRouting: RevOps Director — pitch bi-directional CRM enrichment with strict row-ID parity.',
    emailSubject: 'Keeping Velox’s CRM enrichment row-safe',
    emailBody:
      'RevOps teams running Salesforce alongside separate lifecycle senders often lose hours reconciling duplicate domains after list exports.\nWorth comparing notes on a row-preserving enrichment flow that keeps Account IDs untouched?',
  },
  {
    id: 'dmarc',
    tabLabel: '_dmarc',
    recordType: '_dmarc TXT',
    host: 'harbor-health.org',
    liveDemoHost: 'cloudflare.com',
    vendorName: 'DMARC p=reject',
    category: 'auth',
    confidence: 'high',
    wireSnippet: '"v=DMARC1; p=reject; pct=100; rua=mailto:dmarc@harbor-health.org"',
    primaryBuyer: 'Head of Security / IT Director',
    secondaryBuyer: 'Compliance & GRC Lead',
    whyItMatters:
      'Strict p=reject enforcement separates mature, security-gated buyers from early-stage domains still running p=none monitoring.',
    crmNote:
      'DNS Stack Research — harbor-health.org (Dec 26, 2026 UTC)\nPosture: DMARC p=reject (strict enforcement), SPF present.\nRouting: High-maturity IT/Security team — skip basic hygiene pitches and focus on zero-trust compliance.',
    emailSubject: 'Zero-trust posture benchmark for Harbor Health',
    emailBody:
      'Strong domain enforcement on harbor-health.org already puts your security team ahead of most peer healthcare orgs we review.\nWould a quick benchmark on automating third-party vendor posture checks fit this quarter’s roadmap?',
  },
  {
    id: 'ns',
    tabLabel: 'NS',
    recordType: 'NS',
    host: 'kestrel-data.io',
    liveDemoHost: 'datadoghq.com',
    vendorName: 'AWS Route 53',
    category: 'cloud',
    confidence: 'medium',
    wireSnippet: 'ns-1024.awsdns-00.org. / ns-512.awsdns-00.net.',
    primaryBuyer: 'Cloud Architect / DevOps Manager',
    secondaryBuyer: 'VP Infrastructure',
    whyItMatters:
      'Authoritative nameservers reveal AWS Route 53 or Cloudflare edge ownership even when public HTTP response headers are stripped.',
    crmNote:
      'DNS Stack Research — kestrel-data.io (Dec 26, 2026 UTC)\nObserved: AWS Route 53 (NS, medium) + Datadog (TXT, high).\nRouting: Cloud Infrastructure Lead — emphasize AWS Marketplace procurement and Terraform workflows.',
    emailSubject: 'AWS workflow consolidation at Kestrel Data',
    emailBody:
      'Infrastructure teams standardized on AWS usually prefer tools that drop straight into Terraform and existing cloud billing.\nOpen to a quick walkthrough of how peer DevOps teams automate DNS posture monitoring across accounts?',
  },
  {
    id: 'cname',
    tabLabel: 'CNAME',
    recordType: 'CNAME',
    host: 'shop.lumen-goods.com',
    liveDemoHost: 'shopify.com',
    vendorName: 'Shopify',
    category: 'cloud',
    confidence: 'medium',
    wireSnippet: 'shops.myshopify.com.',
    primaryBuyer: 'VP Ecommerce / Head of Digital',
    secondaryBuyer: 'Retention Marketing Lead',
    whyItMatters:
      'CNAME targets expose commerce platforms, managed hosting, and custom auth domains cleanly without launching headless browsers.',
    crmNote:
      'DNS Stack Research — shop.lumen-goods.com (Dec 26, 2026 UTC)\nObserved: Shopify (CNAME, medium) + Klaviyo (TXT, high).\nRouting: VP Ecommerce — highlight checkout conversion and lifecycle sync speed.',
    emailSubject: 'Lumen Goods storefront + retention stack',
    emailBody:
      'Ecommerce teams pairing Shopify with high-cadence retention campaigns usually look for cleaner ways to unify checkout and audience data.\nWorth sharing a 3-minute breakdown of how peer brands cut latency across both workflows?',
  },
] as const;

const STORY_SCOPED_CSS = `
.story-stack {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
}

.story-band {
  padding-block: 56px;
  border-top: 1px solid var(--bts-border-subtle);
  scroll-margin-top: 72px;
}

.story-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px 28px;
  margin-bottom: 24px;
}

.story-title {
  margin: 0;
  font-family: var(--bts-font-serif);
  font-size: clamp(1.85rem, 2.9vw, 2.55rem);
  font-weight: 400;
  line-height: 1.07;
  letter-spacing: -0.02em;
  color: var(--bts-ink-primary);
  max-width: 26ch;
}

.story-lead {
  margin: 8px 0 0;
  font-size: 0.9375rem;
  color: var(--bts-ink-secondary);
  max-width: 62ch;
}

/* Section 1: Interactive CRM Row-Integrity Simulator */
.story-sim-shell {
  border: 1px solid var(--bts-border-default);
  border-radius: var(--bts-radius-lg);
  background: var(--bts-bg-base);
  box-shadow: var(--bts-specular-top), var(--bts-shadow-md);
  overflow: hidden;
}

.story-sim-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 12px 18px;
  background: var(--bts-bg-elevated);
  border-bottom: 1px solid var(--bts-border-subtle);
}

.story-sim-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 230px minmax(0, 1.1fr);
  align-items: stretch;
}

.story-sim-col {
  display: flex;
  flex-direction: column;
  padding: 16px;
  gap: 10px;
}

.story-sim-col-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.78125rem;
  font-weight: 600;
  color: var(--bts-ink-muted);
  padding-bottom: 6px;
  border-bottom: 1px solid var(--bts-border-subtle);
}

.story-sim-row {
  width: 100%;
  text-align: left;
  padding: 11px 13px;
  border-radius: var(--bts-radius-sm);
  border: 1px solid var(--bts-border-subtle);
  background: var(--bts-bg-elevated);
  display: flex;
  flex-direction: column;
  gap: 5px;
  transition:
    border-color var(--bts-dur-fast) var(--bts-ease-snappy),
    background-color var(--bts-dur-fast) var(--bts-ease-snappy);
}

.story-sim-row:hover {
  border-color: var(--bts-border-strong);
  background: var(--bts-bg-hover);
}

.story-sim-row.is-active {
  border-color: var(--bts-emerald);
  background: var(--bts-bg-active);
}

.story-sim-center {
  position: relative;
  background: var(--bts-bg-void);
  border-left: 1px solid var(--bts-border-subtle);
  border-right: 1px solid var(--bts-border-subtle);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 18px 14px;
}

.story-sim-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.story-sim-hub {
  position: relative;
  z-index: 2;
  width: 100%;
  padding: 14px 12px;
  border-radius: var(--bts-radius-md);
  border: 1px solid var(--bts-emerald-border);
  background: var(--bts-bg-glass-strong);
  box-shadow: var(--bts-specular-top), var(--bts-shadow-md);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 5px;
}

/* Section 2: Searchable 68+2 Fingerprint Atlas */
.story-atlas-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  padding: 12px 14px;
  border-radius: var(--bts-radius-md);
  border: 1px solid var(--bts-border-default);
  background: var(--bts-bg-elevated);
  margin-bottom: 16px;
}

.story-atlas-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 0.85fr) minmax(0, 1.1fr) minmax(0, 1.15fr);
  gap: 12px;
  align-items: start;
}

.story-atlas-grid.is-single {
  grid-template-columns: 1fr;
}

.story-atlas-col-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.story-atlas-group {
  border: 1px solid var(--bts-border-default);
  border-radius: var(--bts-radius-md);
  background: var(--bts-bg-base);
  box-shadow: var(--bts-specular-top);
  overflow: hidden;
}

.story-atlas-group-head {
  padding: 10px 13px;
  background: var(--bts-bg-elevated);
  border-bottom: 1px solid var(--bts-border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.story-atlas-group-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: var(--bts-font-display);
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--bts-ink-primary);
}

.story-atlas-chips {
  padding: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.story-vendor-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 9px;
  border-radius: var(--bts-radius-xs);
  border: 1px solid var(--bts-border-subtle);
  background: var(--bts-bg-elevated);
  color: var(--bts-ink-secondary);
  font-size: 0.78125rem;
  font-weight: 500;
  transition:
    border-color var(--bts-dur-fast) var(--bts-ease-snappy),
    background-color var(--bts-dur-fast) var(--bts-ease-snappy),
    color var(--bts-dur-fast) var(--bts-ease-snappy);
}

.story-vendor-pill:hover {
  border-color: var(--bts-border-strong);
  background: var(--bts-bg-hover);
  color: var(--bts-ink-primary);
}

.story-vendor-pill.is-selected {
  border-color: var(--bts-emerald);
  background: var(--bts-emerald-dim);
  color: var(--bts-emerald-bright);
}

.story-auth-bar {
  margin-top: 12px;
  padding: 12px 16px;
  border-radius: var(--bts-radius-md);
  border: 1px solid var(--bts-border-default);
  background: var(--bts-bg-elevated);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

.story-dossier-panel {
  margin-top: 16px;
  border: 1px solid var(--bts-border-default);
  border-radius: var(--bts-radius-md);
  background: var(--bts-bg-elevated);
  box-shadow: var(--bts-specular-top), var(--bts-shadow-md);
  overflow: hidden;
}

.story-dossier-top {
  padding: 14px 18px;
  border-bottom: 1px solid var(--bts-border-subtle);
  background: var(--bts-bg-base);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

.story-dossier-grid {
  padding: 16px 18px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.story-dossier-cell {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.story-dossier-k {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--bts-ink-muted);
}

.story-dossier-v {
  margin: 0;
  font-size: 0.84375rem;
  line-height: 1.55;
  color: var(--bts-ink-secondary);
}

/* Section 3: Interactive DNS Packet Anatomy Dissector */
.story-packet-stage {
  border: 1px solid var(--bts-border-default);
  border-radius: var(--bts-radius-lg);
  background: var(--bts-bg-base);
  box-shadow: var(--bts-specular-top), var(--bts-shadow-md);
  overflow: hidden;
}

.story-packet-wire {
  padding: 20px 22px;
  background: var(--bts-bg-void);
  border-bottom: 1px solid var(--bts-border-subtle);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.story-packet-tokens {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-family: var(--bts-font-mono);
  font-size: 0.9rem;
}

.story-token-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 11px;
  border-radius: var(--bts-radius-sm);
  border: 1px solid var(--bts-border-default);
  background: var(--bts-bg-elevated);
  color: var(--bts-ink-primary);
  font-family: var(--bts-font-mono);
  font-size: 0.84375rem;
  transition:
    border-color var(--bts-dur-fast) var(--bts-ease-snappy),
    background-color var(--bts-dur-fast) var(--bts-ease-snappy),
    transform var(--bts-dur-fast) var(--bts-ease-snappy);
}

.story-token-btn:hover {
  border-color: var(--bts-border-strong);
}

.story-token-step {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  font-size: 0.6875rem;
  font-weight: 700;
  border: 1px solid currentColor;
}

.story-packet-body {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
}

.story-packet-explain {
  padding: 18px 22px;
  border-right: 1px solid var(--bts-border-subtle);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.story-limits-pane {
  padding: 18px 22px;
  background: var(--bts-bg-elevated);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.story-limit-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.story-limit-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: var(--bts-radius-xs);
  border: 1px solid var(--bts-border-default);
  background: var(--bts-bg-base);
  color: var(--bts-ink-secondary);
  font-size: 0.78125rem;
  font-weight: 500;
}

.story-limit-btn.is-active {
  border-color: var(--bts-emerald);
  background: var(--bts-emerald-dim);
  color: var(--bts-emerald-bright);
}

.story-limit-btn.is-slate.is-active {
  border-color: var(--bts-status-neutral-border);
  background: var(--bts-status-neutral-bg);
  color: var(--bts-ink-primary);
}

/* Section 4: Interactive Signal -> Buyer -> CRM Note -> SDR Email Switcher */
.story-routing-shell {
  border: 1px solid var(--bts-border-default);
  border-radius: var(--bts-radius-lg);
  background: var(--bts-bg-base);
  box-shadow: var(--bts-specular-top), var(--bts-shadow-md);
  overflow: hidden;
}

.story-routing-tabs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 12px 18px;
  background: var(--bts-bg-elevated);
  border-bottom: 1px solid var(--bts-border-subtle);
}

.story-routing-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.15fr);
}

.story-routing-signal {
  padding: 20px;
  border-right: 1px solid var(--bts-border-subtle);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.story-routing-composer {
  padding: 20px;
  background: var(--bts-bg-void);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.story-drawer-card {
  padding: 14px 16px;
  border-radius: var(--bts-radius-md);
  border: 1px solid var(--bts-border-default);
  background: var(--bts-bg-elevated);
  box-shadow: var(--bts-specular-top);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

@media (max-width: 1120px) {
  .story-atlas-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .story-dossier-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 960px) {
  .story-sim-grid {
    grid-template-columns: 1fr;
  }
  .story-sim-center {
    border-left: 0;
    border-right: 0;
    border-top: 1px solid var(--bts-border-subtle);
    border-bottom: 1px solid var(--bts-border-subtle);
  }
  .story-sim-svg {
    display: none;
  }
  .story-packet-body,
  .story-routing-grid {
    grid-template-columns: 1fr;
  }
  .story-packet-explain,
  .story-routing-signal {
    border-right: 0;
    border-bottom: 1px solid var(--bts-border-subtle);
  }
}

@media (max-width: 640px) {
  .story-band {
    padding-block: 40px;
  }
  .story-atlas-grid {
    grid-template-columns: 1fr;
  }
}
`;

function fallbackCopy(text: string): boolean {
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.top = '0';
    el.style.left = '-9999px';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.focus();
    el.select();
    el.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

export function StorySections({
  onInspectSampleDomain,
  onLoadSampleCsv,
}: StorySectionsProps) {
  // Section 1 state: CRM Row-Integrity Simulator
  const [activeSimRow, setActiveSimRow] = useState<string>('A21');

  // Section 2 state: Searchable 68+2 Fingerprint Atlas
  const [atlasSearch, setAtlasSearch] = useState('');
  const [atlasFilter, setAtlasFilter] = useState<AtlasFilter>('all');
  const [selectedAtlasId, setSelectedAtlasId] = useState<string>('vendor:Anthropic');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Section 3 state: DNS Packet Dissector & Honest Limits
  const [activeSegmentId, setActiveSegmentId] = useState<string>(PACKET_SEGMENTS[1].id);
  const [activeLimitId, setActiveLimitId] = useState<string>(DNS_LIMIT_BADGES[0].id);

  // Section 4 state: Signal -> Buyer -> CRM Note -> SDR Email Switcher
  const [activeScenarioId, setActiveScenarioId] = useState<string>(ROUTING_SCENARIOS[0].id);

  const handleCopy = async (key: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(key);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === key ? null : prev));
      }, 1800);
    }
  };

  // Build unified lookup for all 68 vendors + 2 auth policies
  const atlasItemsById = useMemo(() => {
    const map = new Map<string, AtlasItemDetail>();
    for (const v of VENDOR_CATALOG) {
      map.set(`vendor:${v.name}`, {
        id: `vendor:${v.name}`,
        name: v.name,
        kind: 'vendor',
        category: v.category,
        recordTypes: v.recordTypes,
        signatureExample: v.signatureExample,
        confidenceTypical: v.confidenceTypical,
        buyerPersona: v.buyerPersona,
        outreachAngle: v.outreachAngle,
        whyHiddenFromExtensions: v.whyHiddenFromExtensions,
        isSelfVerification: v.isSelfVerification,
      });
    }
    for (const p of EMAIL_AUTH_POLICIES) {
      map.set(`policy:${p.id}`, {
        id: `policy:${p.id}`,
        name: p.name,
        kind: 'policy',
        recordTypes: p.recordTypes,
        signatureExample: p.signatureExample,
        confidenceTypical: p.id === 'DMARC' ? 'high' : 'medium',
        buyerPersona: p.buyerPersona,
        outreachAngle: p.outreachAngle,
        whyHiddenFromExtensions:
          'Email authentication records live exclusively in DNS TXT / _dmarc zones and never appear in webpage HTML or browser network tabs.',
      });
    }
    return map;
  }, []);

  const filteredVendorsByCategory = useMemo(() => {
    const q = atlasSearch.trim().toLowerCase();
    const grouped: Record<Category, typeof VENDOR_CATALOG[number][]> = {
      ai: [],
      crm: [],
      security: [],
      cloud: [],
      workspace: [],
    };
    for (const v of VENDOR_CATALOG) {
      if (atlasFilter !== 'all' && v.category !== atlasFilter) continue;
      if (q) {
        const hay = `${v.name} ${v.aliases} ${v.buyerPersona} ${v.recordTypes.join(' ')} ${CATEGORY_META[v.category].label}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      grouped[v.category].push(v);
    }
    return grouped;
  }, [atlasSearch, atlasFilter]);

  const totalFilteredVendors = useMemo(
    () =>
      CATEGORY_ORDER.reduce((sum, cat) => sum + filteredVendorsByCategory[cat].length, 0),
    [filteredVendorsByCategory]
  );

  const selectedAtlasItem =
    atlasItemsById.get(selectedAtlasId) ?? atlasItemsById.get('vendor:Anthropic')!;

  const activeSegment =
    PACKET_SEGMENTS.find((seg) => seg.id === activeSegmentId) ?? PACKET_SEGMENTS[0];
  const activeLimit =
    DNS_LIMIT_BADGES.find((lim) => lim.id === activeLimitId) ?? DNS_LIMIT_BADGES[0];
  const activeScenario =
    ROUTING_SCENARIOS.find((sc) => sc.id === activeScenarioId) ?? ROUTING_SCENARIOS[0];

  const renderCategoryGroup = (cat: Category) => {
    const items = filteredVendorsByCategory[cat];
    if (atlasFilter !== 'all' && atlasFilter !== cat) return null;
    if (atlasSearch.trim() && items.length === 0) return null;
    const meta = CATEGORY_META[cat];

    return (
      <div key={cat} className="story-atlas-group">
        <div className="story-atlas-group-head">
          <span className="story-atlas-group-title">
            <span className="bts-cat-dot" data-cat={cat} />
            <span>{meta.label}</span>
          </span>
          <span className="bts-mono bts-subtle" style={{ fontSize: '0.75rem' }}>
            {items.length}
            {atlasSearch.trim() ? ` / ${VENDOR_COUNTS_BY_CATEGORY[cat]}` : ''}
          </span>
        </div>
        <div className="story-atlas-chips">
          {items.map((vendor) => {
            const itemId = `vendor:${vendor.name}`;
            const isSelected = selectedAtlasId === itemId;
            return (
              <button
                key={vendor.name}
                type="button"
                className={`story-vendor-pill${isSelected ? ' is-selected' : ''}`}
                aria-pressed={isSelected}
                onClick={() => setSelectedAtlasId(itemId)}
              >
                <span>{vendor.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="story-stack">
      <style>{STORY_SCOPED_CSS}</style>

      {/* =====================================================================
          SECTION 1: INTERACTIVE CRM ROW-INTEGRITY SIMULATOR
          ===================================================================== */}
      <section className="story-band" aria-labelledby="story-rejoin-heading">
        <div className="bts-container-wide">
          <div className="story-head">
            <div>
              <h2 id="story-rejoin-heading" className="story-title">
                Deduplicated lookups, zero shifted CRM rows
              </h2>
              <p className="story-lead">
                Contact-level CRM exports repeat the same company domain across dozens of owners.
                Hover or select any row below to trace how BulkTechStack runs one DoH lookup and
                writes identical UTC signals back to every original Account ID.
              </p>
            </div>
            {onLoadSampleCsv && (
              <button
                type="button"
                className="bts-btn bts-btn-secondary"
                onClick={onLoadSampleCsv}
              >
                <FileSpreadsheet size={15} aria-hidden="true" />
                <span>Load 4-Row Duplicate CSV Live</span>
              </button>
            )}
          </div>

          <div className="story-sim-shell">
            <div className="story-sim-bar">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.8125rem', color: 'var(--bts-ink-muted)' }}>
                  Trace contact path:
                </span>
                {SIM_ROWS.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    className={`bts-chip${activeSimRow === row.id ? ' is-active' : ''}`}
                    aria-pressed={activeSimRow === row.id}
                    onClick={() => setActiveSimRow(row.id)}
                  >
                    <span className="bts-mono">{row.id}</span>
                    <span>{row.domain}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className={`bts-chip${activeSimRow === 'ALL' ? ' is-active' : ''}`}
                  aria-pressed={activeSimRow === 'ALL'}
                  onClick={() => setActiveSimRow('ALL')}
                >
                  All 3 Rows
                </button>
              </div>
              <span className="bts-badge bts-badge-ok">
                <ShieldCheck size={13} aria-hidden="true" />
                <span>2 duplicate lookups saved</span>
              </span>
            </div>

            <div className="story-sim-grid">
              {/* Left: 3 Input CRM Rows */}
              <div className="story-sim-col">
                <div className="story-sim-col-head">
                  <span>3 Input CRM Rows</span>
                  <span className="bts-mono">accounts-export.csv</span>
                </div>
                {SIM_ROWS.map((row) => {
                  const isActive = activeSimRow === 'ALL' || activeSimRow === row.id;
                  return (
                    <button
                      key={`sim-in-${row.id}`}
                      type="button"
                      className={`story-sim-row${isActive ? ' is-active' : ''}`}
                      onMouseEnter={() => setActiveSimRow(row.id)}
                      onClick={() => setActiveSimRow(row.id)}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          width: '100%',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          <span className="bts-mono bts-subtle" style={{ fontSize: '0.75rem' }}>
                            Row {row.rowNumber}
                          </span>
                          <span className="bts-badge bts-badge-neutral bts-mono">{row.id}</span>
                          <span className="bts-host-cell">{row.domain}</span>
                        </span>
                        <span className="bts-mono bts-subtle" style={{ fontSize: '0.75rem' }}>
                          {row.arr}
                        </span>
                      </div>
                      <span style={{ fontSize: '0.78125rem', color: 'var(--bts-ink-muted)' }}>
                        {row.contact} — {row.role}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Center: 1 DoH Lookup Deduplication Hub */}
              <div className="story-sim-center">
                <svg
                  className="story-sim-svg"
                  viewBox="0 0 230 290"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {SIM_ROWS.map((row, idx) => {
                    const y = 78 + idx * 82;
                    const isActive = activeSimRow === 'ALL' || activeSimRow === row.id;
                    const stroke = isActive ? 'var(--bts-emerald)' : 'var(--bts-border-default)';
                    return (
                      <g key={`sim-path-${row.id}`}>
                        <path
                          d={`M 0 ${y} C 55 ${y}, 55 145, 115 145`}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={isActive ? 2 : 1.25}
                          strokeOpacity={isActive ? 0.95 : 0.4}
                        />
                        <path
                          d={`M 115 145 C 175 145, 175 ${y}, 230 ${y}`}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={isActive ? 2 : 1.25}
                          strokeOpacity={isActive ? 0.95 : 0.4}
                        />
                      </g>
                    );
                  })}
                </svg>

                <div className="story-sim-hub">
                  <span className="bts-badge bts-badge-ok">1 DoH Lookup</span>
                  <span className="bts-host-cell" style={{ fontSize: '0.9375rem' }}>
                    stripe.com
                  </span>
                  <span className="bts-mono bts-subtle" style={{ fontSize: '0.71875rem' }}>
                    dns.google (34 ms)
                  </span>
                  <span
                    style={{
                      fontSize: '0.71875rem',
                      color: 'var(--bts-ink-muted)',
                      paddingTop: '4px',
                      borderTop: '1px solid var(--bts-border-subtle)',
                      width: '100%',
                    }}
                  >
                    Dec 26, 2026 UTC
                  </span>
                </div>
              </div>

              {/* Right: 3 Exported Rows with Original IDs & Same UTC */}
              <div className="story-sim-col">
                <div className="story-sim-col-head">
                  <span>3 Exported Rows (Exact Rejoin)</span>
                  <span className="bts-mono">Row,1..3</span>
                </div>
                {SIM_ROWS.map((row) => {
                  const isActive = activeSimRow === 'ALL' || activeSimRow === row.id;
                  return (
                    <button
                      key={`sim-out-${row.id}`}
                      type="button"
                      className={`story-sim-row${isActive ? ' is-active' : ''}`}
                      onMouseEnter={() => setActiveSimRow(row.id)}
                      onClick={() => setActiveSimRow(row.id)}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          width: '100%',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          <span className="bts-mono bts-subtle" style={{ fontSize: '0.75rem' }}>
                            Row {row.rowNumber}
                          </span>
                          <span className="bts-badge bts-badge-neutral bts-mono">{row.id}</span>
                          <span className="bts-host-cell">{row.domain}</span>
                        </span>
                        <span className="bts-badge bts-badge-ok" style={{ fontSize: '0.6875rem' }}>
                          Same UTC
                        </span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '6px',
                          width: '100%',
                        }}
                      >
                        <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px' }}>
                          <span className="bts-badge" data-cat="ai">
                            OpenAI
                          </span>
                          <span className="bts-badge" data-cat="security">
                            Okta
                          </span>
                          <span className="bts-badge" data-cat="cloud">
                            Cloudflare
                          </span>
                        </span>
                        <span className="bts-mono bts-subtle" style={{ fontSize: '0.71875rem' }}>
                          Dec 26, 2026 UTC
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: SEARCHABLE INTERACTIVE 68+2 FINGERPRINT ATLAS (id="signals")
          ===================================================================== */}
      <section id="signals" className="story-band" aria-labelledby="story-atlas-heading">
        <div className="bts-container-wide">
          <div className="story-head">
            <div>
              <h2 id="story-atlas-heading" className="story-title">
                {TOTAL_VENDOR_COUNT} B2B vendor fingerprints and 2 email auth policies
              </h2>
              <p className="story-lead">
                Every check runs deterministically against live apex DNS records ({TOTAL_CHECK_COUNT}{' '}
                total checks). Select any vendor or auth policy below to inspect its wire signature,
                routed buyer persona, and why browser extensions miss it.
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <span className="bts-badge">
                <span className="bts-mono">{TOTAL_VENDOR_COUNT}</span> Vendors
              </span>
              <span className="bts-badge bts-badge-ok">
                <span className="bts-mono">+{EMAIL_AUTH_POLICIES.length}</span> Auth Policies
              </span>
              <span className="bts-badge bts-badge-neutral">
                <span className="bts-mono">{TOTAL_CHECK_COUNT}</span> Total Checks
              </span>
            </div>
          </div>

          {/* Search + Category Filter Bar */}
          <div className="story-atlas-controls">
            <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '380px' }}>
              <span className="bts-input-icon" aria-hidden="true">
                <Search size={15} />
              </span>
              <input
                type="text"
                className="bts-input has-icon"
                placeholder="Search 68 vendors, aliases, or personas"
                value={atlasSearch}
                onChange={(e) => setAtlasSearch(e.target.value)}
                aria-label="Search 68 tracked DNS vendor fingerprints"
                style={{ paddingRight: atlasSearch ? '34px' : '12px' }}
              />
              {atlasSearch && (
                <button
                  type="button"
                  onClick={() => setAtlasSearch('')}
                  aria-label="Clear vendor search"
                  style={{
                    position: 'absolute',
                    right: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: '24px',
                    height: '24px',
                    border: 0,
                    background: 'transparent',
                    color: 'var(--bts-ink-muted)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              <button
                type="button"
                className={`bts-chip${atlasFilter === 'all' ? ' is-active' : ''}`}
                aria-pressed={atlasFilter === 'all'}
                onClick={() => setAtlasFilter('all')}
              >
                <span>All</span>
                <span className="bts-mono" style={{ fontSize: '0.71875rem' }}>
                  {TOTAL_VENDOR_COUNT}
                </span>
              </button>
              {CATEGORY_ORDER.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  data-cat={cat}
                  className={`bts-chip${atlasFilter === cat ? ' is-active' : ''}`}
                  aria-pressed={atlasFilter === cat}
                  onClick={() => setAtlasFilter(atlasFilter === cat ? 'all' : cat)}
                >
                  <span className="bts-cat-dot" data-cat={cat} />
                  <span>{CATEGORY_META[cat].label}</span>
                  <span className="bts-mono" style={{ fontSize: '0.71875rem' }}>
                    {VENDOR_COUNTS_BY_CATEGORY[cat]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Balanced 4-Column Architectural Vendor Grid: (AI 4 + CRM 9) | (Security 10 + 2 Auth Policies) | Cloud 21 | Workspace 24 */}
          {totalFilteredVendors === 0 ? (
            <div className="bts-empty">
              <strong style={{ color: 'var(--bts-ink-primary)' }}>
                No vendors matched "{atlasSearch}"
              </strong>
              <button
                type="button"
                className="bts-btn bts-btn-secondary bts-btn-sm"
                onClick={() => {
                  setAtlasSearch('');
                  setAtlasFilter('all');
                }}
              >
                Show all 68 vendors
              </button>
            </div>
          ) : atlasFilter === 'all' ? (
            <div className="story-atlas-grid">
              <div className="story-atlas-col-stack">
                {renderCategoryGroup('ai')}
                {renderCategoryGroup('crm')}
              </div>
              <div className="story-atlas-col-stack">
                {renderCategoryGroup('security')}
                <div
                  className="story-atlas-group"
                  aria-label="Email authentication policy checks"
                >
                  <div className="story-atlas-group-head">
                    <span className="story-atlas-group-title">
                      <ShieldCheck
                        size={14}
                        style={{ color: 'var(--bts-emerald)' }}
                        aria-hidden="true"
                      />
                      <span>+2 Email Auth Policies</span>
                    </span>
                    <span className="bts-mono bts-subtle" style={{ fontSize: '0.75rem' }}>
                      {TOTAL_CHECK_COUNT} total
                    </span>
                  </div>
                  <div
                    style={{
                      padding: '12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {EMAIL_AUTH_POLICIES.map((pol) => {
                        const itemId = `policy:${pol.id}`;
                        const isSelected = selectedAtlasId === itemId;
                        return (
                          <button
                            key={pol.id}
                            type="button"
                            className={`story-vendor-pill${isSelected ? ' is-selected' : ''}`}
                            aria-pressed={isSelected}
                            onClick={() => setSelectedAtlasId(itemId)}
                          >
                            <ShieldCheck size={13} aria-hidden="true" />
                            <span className="bts-mono">{pol.name}</span>
                          </button>
                        );
                      })}
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: '0.78125rem',
                        lineHeight: 1.5,
                        color: 'var(--bts-ink-muted)',
                      }}
                    >
                      Tracked separately from the 68 B2B vendors for security posture scoring
                      (SPF authorized relays and DMARC p=reject / p=quarantine enforcement).
                    </p>
                  </div>
                </div>
              </div>
              <div>{renderCategoryGroup('cloud')}</div>
              <div>{renderCategoryGroup('workspace')}</div>
            </div>
          ) : (
            <>
              <div className="story-atlas-grid is-single">{renderCategoryGroup(atlasFilter)}</div>
              <div className="story-auth-bar" aria-label="Email authentication policy checks">
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
                  <span
                    style={{
                      fontFamily: 'var(--bts-font-display)',
                      fontWeight: 600,
                      fontSize: '0.875rem',
                      color: 'var(--bts-ink-primary)',
                    }}
                  >
                    +2 Email Auth Policies
                  </span>
                  <span className="bts-muted" style={{ fontSize: '0.8125rem' }}>
                    Tracked separately from the 68 B2B vendors ({TOTAL_CHECK_COUNT} total checks):
                  </span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                  {EMAIL_AUTH_POLICIES.map((pol) => {
                    const itemId = `policy:${pol.id}`;
                    const isSelected = selectedAtlasId === itemId;
                    return (
                      <button
                        key={pol.id}
                        type="button"
                        className={`story-vendor-pill${isSelected ? ' is-selected' : ''}`}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedAtlasId(itemId)}
                      >
                        <ShieldCheck size={13} aria-hidden="true" />
                        <span className="bts-mono">{pol.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Live Inline Vendor / Policy Dossier Inspector */}
          <div
            className="story-dossier-panel"
            role="region"
            aria-label={`Fingerprint dossier for ${selectedAtlasItem.name}`}
          >
            <div className="story-dossier-top">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
                <strong
                  className="bts-display"
                  style={{ fontSize: '1.125rem', color: 'var(--bts-ink-primary)' }}
                >
                  {selectedAtlasItem.name}
                </strong>
                {selectedAtlasItem.category ? (
                  <span className="bts-badge" data-cat={selectedAtlasItem.category}>
                    <span className="bts-cat-dot" data-cat={selectedAtlasItem.category} />
                    <span>{CATEGORY_META[selectedAtlasItem.category].label}</span>
                  </span>
                ) : (
                  <span className="bts-badge bts-badge-ok">Email Auth Policy</span>
                )}
                {selectedAtlasItem.recordTypes.map((rt) => (
                  <span key={rt} className="bts-badge bts-mono">
                    {rt}
                  </span>
                ))}
                <span
                  className={`bts-badge ${
                    selectedAtlasItem.confidenceTypical === 'high'
                      ? 'bts-badge-ok'
                      : selectedAtlasItem.confidenceTypical === 'medium'
                        ? 'bts-badge-warn'
                        : 'bts-badge-neutral'
                  }`}
                >
                  Typical: {selectedAtlasItem.confidenceTypical.toUpperCase()}
                </span>
                {selectedAtlasItem.isSelfVerification && (
                  <span className="bts-badge bts-badge-neutral">De-prioritized in ranking</span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', maxWidth: '100%' }}>
                <code
                  className="bts-code-line"
                  style={{
                    padding: '5px 10px',
                    whiteSpace: 'nowrap',
                    maxWidth: '360px',
                    overflowX: 'auto',
                  }}
                >
                  {selectedAtlasItem.signatureExample}
                </code>
                <button
                  type="button"
                  className={`bts-btn bts-btn-secondary bts-btn-sm${
                    copiedId === selectedAtlasItem.id ? ' is-copied' : ''
                  }`}
                  onClick={() =>
                    handleCopy(selectedAtlasItem.id, selectedAtlasItem.signatureExample)
                  }
                >
                  {copiedId === selectedAtlasItem.id ? (
                    <Check size={13} aria-hidden="true" />
                  ) : (
                    <Copy size={13} aria-hidden="true" />
                  )}
                  <span>{copiedId === selectedAtlasItem.id ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <div className="story-dossier-grid">
              <div className="story-dossier-cell">
                <span className="story-dossier-k">Target Buyer Persona</span>
                <p
                  className="story-dossier-v"
                  style={{ color: 'var(--bts-ink-primary)', fontWeight: 600 }}
                >
                  {selectedAtlasItem.buyerPersona}
                </p>
              </div>
              <div className="story-dossier-cell">
                <span className="story-dossier-k">Why Browser Extensions Miss It</span>
                <p className="story-dossier-v">{selectedAtlasItem.whyHiddenFromExtensions}</p>
              </div>
              <div className="story-dossier-cell">
                <span className="story-dossier-k">RevOps Outreach Angle</span>
                <p className="story-dossier-v">{selectedAtlasItem.outreachAngle}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: INTERACTIVE DNS PACKET ANATOMY DISSECTOR
          ===================================================================== */}
      <section className="story-band" aria-labelledby="story-packet-heading">
        <div className="bts-container-wide">
          <div className="story-head">
            <div>
              <h2 id="story-packet-heading" className="story-title">
                Inside a single verifiable DNS signal
              </h2>
              <p className="story-lead">
                Every vendor pill in BulkTechStack traces back to a raw DNS record and a strict
                confidence tier. Select any segment of the packet below to inspect how evidence is
                parsed — and review the six honest boundaries of DNS-only detection.
              </p>
            </div>
          </div>

          <div className="story-packet-stage">
            <div className="story-packet-wire">
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                <span
                  className="bts-mono"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    fontSize: '0.78125rem',
                    color: 'var(--bts-ink-muted)',
                  }}
                >
                  <Terminal size={14} aria-hidden="true" />
                  <span>GET dns.google/resolve?name=acme-cloud.io&amp;type=TXT</span>
                </span>
                <span className="bts-badge bts-badge-ok bts-mono">200 OK (29 ms)</span>
              </div>

              <div className="story-packet-tokens" role="tablist" aria-label="DNS packet segments">
                {PACKET_SEGMENTS.map((seg) => {
                  const isActive = activeSegment.id === seg.id;
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className="story-token-btn"
                      onClick={() => setActiveSegmentId(seg.id)}
                      style={
                        isActive
                          ? {
                              color: seg.accent,
                              background: seg.bg,
                              borderColor: seg.border,
                            }
                          : undefined
                      }
                    >
                      <span className="story-token-step">{seg.step}</span>
                      <span>{seg.token}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="story-packet-body">
              {/* Active Segment Explanation */}
              <div className="story-packet-explain" role="tabpanel">
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                  <span
                    className="bts-badge bts-mono"
                    style={{
                      color: activeSegment.accent,
                      background: activeSegment.bg,
                      borderColor: activeSegment.border,
                    }}
                  >
                    {activeSegment.step} {activeSegment.label}
                  </span>
                  <span className="bts-mono bts-subtle" style={{ fontSize: '0.78125rem' }}>
                    {activeSegment.token}
                  </span>
                </div>
                <h3
                  className="bts-display"
                  style={{ margin: 0, fontSize: '1.125rem', color: 'var(--bts-ink-primary)' }}
                >
                  {activeSegment.title}
                </h3>
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.875rem',
                    lineHeight: 1.6,
                    color: 'var(--bts-ink-secondary)',
                  }}
                >
                  {activeSegment.detail}
                </p>
              </div>

              {/* Honest DNS Limit Badges */}
              <div className="story-limits-pane">
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <Info size={15} style={{ color: 'var(--bts-ink-muted)' }} aria-hidden="true" />
                  <span
                    style={{
                      fontFamily: 'var(--bts-font-display)',
                      fontSize: '0.9rem',
                      fontWeight: 600,
                      color: 'var(--bts-ink-primary)',
                    }}
                  >
                    Honest DNS Blind Spots &amp; Status Boundaries
                  </span>
                </div>

                <div className="story-limit-pills">
                  {DNS_LIMIT_BADGES.map((lim) => {
                    const isActive = activeLimit.id === lim.id;
                    return (
                      <button
                        key={lim.id}
                        type="button"
                        className={`story-limit-btn${lim.tone === 'slate' ? ' is-slate' : ''}${
                          isActive ? ' is-active' : ''
                        }`}
                        aria-pressed={isActive}
                        onClick={() => setActiveLimitId(lim.id)}
                      >
                        <span
                          className={`bts-status-dot${
                            lim.tone === 'warn'
                              ? ' is-warn'
                              : lim.tone === 'err'
                                ? ' is-err'
                                : ' is-neutral'
                          }`}
                        />
                        <span>{lim.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--bts-radius-sm)',
                    border: '1px solid var(--bts-border-subtle)',
                    background: 'var(--bts-bg-base)',
                    fontSize: '0.8125rem',
                    lineHeight: 1.55,
                    color: 'var(--bts-ink-secondary)',
                  }}
                >
                  <strong style={{ color: 'var(--bts-ink-primary)' }}>{activeLimit.label}:</strong>{' '}
                  {activeLimit.summary}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: INTERACTIVE SIGNAL -> BUYER -> CRM NOTE -> SDR EMAIL SWITCHER
          ===================================================================== */}
      <section className="story-band" aria-labelledby="story-routing-heading">
        <div className="bts-container-wide">
          <div className="story-head">
            <div>
              <h2 id="story-routing-heading" className="story-title">
                Turn raw DNS records into buyer routing and natural outreach
              </h2>
              <p className="story-lead">
                Switch between all six DNS record types to see how each public infrastructure signal
                maps to the right stakeholder, writes a clean CRM research note, and drafts a
                human 2-line cold email with zero verification-token jargon.
              </p>
            </div>
          </div>

          <div className="story-routing-shell">
            <div
              className="story-routing-tabs"
              role="tablist"
              aria-label="DNS record type routing examples"
            >
              {ROUTING_SCENARIOS.map((sc) => {
                const isSelected = sc.id === activeScenario.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`bts-chip${isSelected ? ' is-active' : ''}`}
                    onClick={() => setActiveScenarioId(sc.id)}
                  >
                    <span className="bts-mono">{sc.tabLabel}</span>
                    <span className="bts-subtle" style={{ fontSize: '0.75rem' }}>
                      {sc.vendorName}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="story-routing-grid" role="tabpanel">
              {/* Left: Signal & Buyer Routing */}
              <div className="story-routing-signal">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="bts-host-cell">{activeScenario.host}</span>
                    {activeScenario.category !== 'auth' ? (
                      <span className="bts-badge" data-cat={activeScenario.category}>
                        <span className="bts-cat-dot" data-cat={activeScenario.category} />
                        <span>{activeScenario.vendorName}</span>
                      </span>
                    ) : (
                      <span className="bts-badge bts-badge-ok">{activeScenario.vendorName}</span>
                    )}
                  </div>
                  <span
                    className={`bts-badge ${
                      activeScenario.confidence === 'high' ? 'bts-badge-ok' : 'bts-badge-warn'
                    }`}
                  >
                    {activeScenario.recordType} ({activeScenario.confidence.toUpperCase()})
                  </span>
                </div>

                <code className="bts-code-line">{activeScenario.wireSnippet}</code>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: '10px',
                  }}
                >
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--bts-radius-sm)',
                      border: '1px solid var(--bts-border-subtle)',
                      background: 'var(--bts-bg-elevated)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '0.71875rem',
                        color: 'var(--bts-ink-subtle)',
                        marginBottom: '3px',
                      }}
                    >
                      <UserCheck size={13} aria-hidden="true" />
                      <span>Primary Buyer</span>
                    </div>
                    <strong style={{ fontSize: '0.84375rem', color: 'var(--bts-ink-primary)' }}>
                      {activeScenario.primaryBuyer}
                    </strong>
                  </div>

                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--bts-radius-sm)',
                      border: '1px solid var(--bts-border-subtle)',
                      background: 'var(--bts-bg-elevated)',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '0.71875rem',
                        color: 'var(--bts-ink-subtle)',
                        marginBottom: '3px',
                      }}
                    >
                      Secondary Stakeholder
                    </div>
                    <strong style={{ fontSize: '0.84375rem', color: 'var(--bts-ink-primary)' }}>
                      {activeScenario.secondaryBuyer}
                    </strong>
                  </div>
                </div>

                <p
                  style={{
                    margin: 0,
                    fontSize: '0.84375rem',
                    lineHeight: 1.6,
                    color: 'var(--bts-ink-secondary)',
                  }}
                >
                  {activeScenario.whyItMatters}
                </p>

                {onInspectSampleDomain && (
                  <div style={{ marginTop: 'auto' }}>
                    <button
                      type="button"
                      className="bts-btn bts-btn-secondary bts-btn-sm"
                      onClick={() => onInspectSampleDomain(activeScenario.liveDemoHost)}
                    >
                      <span>Inspect {activeScenario.liveDemoHost} Live</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Right: Overlapping CRM Research Drawer + Natural Cold Email Composer */}
              <div className="story-routing-composer">
                <div className="story-drawer-card">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.78125rem',
                        fontWeight: 600,
                        color: 'var(--bts-ink-muted)',
                      }}
                    >
                      CRM Research Note
                    </span>
                    <button
                      type="button"
                      className={`bts-btn bts-btn-ghost bts-btn-sm${
                        copiedId === `crm-${activeScenario.id}` ? ' is-copied' : ''
                      }`}
                      onClick={() =>
                        handleCopy(`crm-${activeScenario.id}`, activeScenario.crmNote)
                      }
                    >
                      {copiedId === `crm-${activeScenario.id}` ? (
                        <Check size={13} aria-hidden="true" />
                      ) : (
                        <Copy size={13} aria-hidden="true" />
                      )}
                      <span>
                        {copiedId === `crm-${activeScenario.id}` ? 'Copied' : 'Copy CRM Note'}
                      </span>
                    </button>
                  </div>
                  <p
                    className="bts-mono"
                    style={{
                      margin: 0,
                      fontSize: '0.75rem',
                      lineHeight: 1.55,
                      color: 'var(--bts-ink-secondary)',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {activeScenario.crmNote}
                  </p>
                </div>

                <div className="story-drawer-card">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '0.78125rem',
                        fontWeight: 600,
                        color: 'var(--bts-ink-muted)',
                      }}
                    >
                      <Mail size={13} aria-hidden="true" />
                      <span>Natural 2-Line SDR Composer</span>
                    </span>
                    <button
                      type="button"
                      className={`bts-btn bts-btn-secondary bts-btn-sm${
                        copiedId === `mail-${activeScenario.id}` ? ' is-copied' : ''
                      }`}
                      onClick={() =>
                        handleCopy(
                          `mail-${activeScenario.id}`,
                          `Subject: ${activeScenario.emailSubject}\n\n${activeScenario.emailBody}`
                        )
                      }
                    >
                      {copiedId === `mail-${activeScenario.id}` ? (
                        <Check size={13} aria-hidden="true" />
                      ) : (
                        <Copy size={13} aria-hidden="true" />
                      )}
                      <span>
                        {copiedId === `mail-${activeScenario.id}` ? 'Email Copied' : 'Copy Email'}
                      </span>
                    </button>
                  </div>
                  <div
                    style={{
                      fontSize: '0.84375rem',
                      fontWeight: 600,
                      color: 'var(--bts-ink-primary)',
                      paddingBottom: '6px',
                      borderBottom: '1px solid var(--bts-border-subtle)',
                    }}
                  >
                    Subject: {activeScenario.emailSubject}
                  </div>
                  <p
                    style={{
                      margin: 0,
                      fontSize: '0.84375rem',
                      lineHeight: 1.6,
                      color: 'var(--bts-ink-secondary)',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {activeScenario.emailBody}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default StorySections;
