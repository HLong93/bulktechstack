import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Copy, Info, Radar, Search, X } from 'lucide-react';
import type {
  Category,
  DnsRecordType,
  SignalConfidence,
  SubdomainProbePrefix,
} from '../engine/types';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  EMAIL_AUTH_POLICIES,
  TOTAL_CHECK_COUNT,
  TOTAL_VENDOR_COUNT,
  VENDOR_CATALOG,
  VENDOR_COUNTS_BY_CATEGORY,
} from '../engine/vendorCatalog';
import {
  SPEND_ESTIMATE_DISCLOSURE,
  formatUsdFloorRange,
} from '../engine/icpPlaybooks';
import { copyTextReliable } from './workbench/clipboard';

export interface SpecimenAtlasProps {
  /** Triggered when clicking "Probe <sampleHost> Live" on the active Specimen Plate. */
  onProbeDomain?: (domain: string) => void;
  /** Optional external vendor or policy name to highlight and inspect (e.g. from CommandPalette). */
  selectedVendorName?: string | null;
  /** Optional callback when selection changes. */
  onSelectVendor?: (name: string) => void;
}

type AtlasFilter = 'all' | Category | 'auth';
type DissectorSegmentId = 'record' | 'prefix' | 'token';
type DissectorExampleMode = 'specimen' | 'caa' | 'sub';

interface AtlasSpecimen {
  id: string;
  name: string;
  kind: 'vendor' | 'policy';
  category: Category | 'auth';
  aliases: string;
  recordTypes: DnsRecordType[];
  signatureExample: string;
  confidenceTypical: SignalConfidence;
  buyerPersona: string;
  outreachAngle: string;
  whyHiddenFromExtensions: string;
  extensionVisible: false | 'partial';
  estAnnualTierUsd: readonly [number, number];
  subdomainHints?: readonly SubdomainProbePrefix[];
  sampleHost: string;
  isSelfVerification?: boolean;
}

interface DissectorParts {
  recordToken: string;
  prefixToken: string;
  maskedToken: string;
  recordExplanation: string;
  prefixExplanation: string;
  tokenExplanation: string;
}

const DNS_BLIND_SPOTS: ReadonlyArray<{
  id: string;
  label: string;
  badgeClass: string;
  detail: string;
}> = [
  {
    id: 'personal-seat',
    label: 'Personal seat',
    badgeClass: 'bts-badge bts-badge-warn',
    detail:
      'Individual credit-card trials rarely require corporate domain verification, so shadow usage stays invisible in apex DNS.',
  },
  {
    id: 'stale-config',
    label: 'Stale config',
    badgeClass: 'bts-badge bts-badge-warn',
    detail:
      'Old TXT verification tokens or SPF includes can linger after a contract ends until IT prunes the zone file.',
  },
  {
    id: 'non-dns-js',
    label: 'Non-DNS JS',
    badgeClass: 'bts-badge bts-badge-neutral',
    detail:
      'Purely client-side scripts (ad pixels, cookie widgets, A/B snippets) without DNS authorization do not appear in DNS lookups.',
  },
  {
    id: 'invalid',
    label: 'Invalid',
    badgeClass: 'bts-badge bts-badge-err',
    detail:
      'Malformed hostnames, bare company names, or raw IPv4 strings are rejected locally without firing wasted DoH calls.',
  },
  {
    id: 'retry-timeout',
    label: 'Timeout / Retry',
    badgeClass: 'bts-badge bts-badge-err',
    detail:
      'Slow resolvers automatically hedge across dns.google and cloudflare-dns.com; unresolved timeouts stay marked Inconclusive.',
  },
  {
    id: 'no-match',
    label: 'No match',
    badgeClass: 'bts-badge bts-badge-neutral',
    detail: `A clean No signal status means the domain resolved normally in public DNS but publishes none of the ${TOTAL_VENDOR_COUNT} tracked signatures.`,
  },
];

const SAMPLE_HOST_BY_VENDOR: Record<string, string> = {
  Anthropic: 'stripe.com',
  OpenAI: 'linear.app',
  Cursor: 'figma.com',
  Perplexity: 'hubspot.com',
  Stripe: 'linear.app',
  HubSpot: 'linear.app',
  Salesforce: 'vercel.com',
  'Adobe Marketo': 'vercel.com',
  Qualtrics: 'stripe.com',
  Intercom: 'linear.app',
  Zendesk: 'figma.com',
  Drift: 'figma.com',
  Segment: 'figma.com',
  Mixpanel: 'vercel.com',
  OneTrust: 'hubspot.com',
  Wiz: 'figma.com',
  Jamf: 'hubspot.com',
  Okta: 'hubspot.com',
  '1Password': 'figma.com',
  Proofpoint: 'okta.com',
  DigiCert: 'stripe.com',
  "Let's Encrypt": 'linear.app',
  Sectigo: 'hubspot.com',
  Postman: 'stripe.com',
  GitHub: 'stripe.com',
  Cloudflare: 'linear.app',
  Vercel: 'stripe.com',
  Fastly: 'stripe.com',
  'AWS Route 53': 'stripe.com',
  'Atlassian Statuspage': 'figma.com',
  Mintlify: 'vercel.com',
  Shopify: 'figma.com',
  Datadog: 'datadoghq.com',
  LaunchDarkly: 'figma.com',
  Twilio: 'figma.com',
  'Amazon SES': 'linear.app',
  Greenhouse: 'stripe.com',
  Notion: 'stripe.com',
  Atlassian: 'stripe.com',
  Slack: 'linear.app',
  Figma: 'hubspot.com',
  Linear: 'stripe.com',
  Zoom: 'linear.app',
  Canva: 'stripe.com',
  Loom: 'vercel.com',
  Zapier: 'figma.com',
  DocuSign: 'stripe.com',
  'Google Workspace': 'stripe.com',
  'Microsoft 365': 'stripe.com',
  SendGrid: 'vercel.com',
  Postmark: 'linear.app',
  Dropbox: 'figma.com',
  Adobe: 'figma.com',
  SPF: 'stripe.com',
  DMARC: 'stripe.com',
};

const SAMPLE_HOST_BY_CATEGORY: Record<Category | 'auth', string> = {
  ai: 'linear.app',
  crm: 'figma.com',
  security: 'hubspot.com',
  cloud: 'stripe.com',
  workspace: 'vercel.com',
  auth: 'stripe.com',
};

const CAA_DISSECTOR_EXAMPLE: DissectorParts = {
  recordToken: 'CAA',
  prefixToken: '0 issue',
  maskedToken: '"digicert.com"',
  recordExplanation:
    'RFC 8659 Certificate Authority Authorization (DNS type 257) queried live via DoH at the domain apex. Exposes enterprise PKI governance invisible to browser extensions.',
  prefixExplanation:
    'Flags byte (0) and property tag (issue or issuewild) instructing public Certificate Authorities which issuers are authorized to mint TLS certificates for this zone.',
  tokenExplanation:
    'Authorized PKI issuer domain (for example digicert.com, letsencrypt.org, sectigo.com, or pki.goog). Used to map enterprise certificate programs and PKI renewal complexity.',
};

const SUB_CNAME_DISSECTOR_EXAMPLE: DissectorParts = {
  recordToken: 'SUB CNAME',
  prefixToken: 'help.acme.com',
  maskedToken: 'acme.zendesk.com',
  recordExplanation:
    'Opt-in Deep Subdomain CNAME probe across help., status., docs., and careers. inside the bounded 8-slot DoH pool. NXDOMAIN answers are isolated and never poison apex status.',
  prefixExplanation:
    'Functional subdomain label published by GTM, support, engineering, or recruiting teams (help., status., docs., or careers.) to host branded portals.',
  tokenExplanation:
    'Authoritative CNAME target resolving directly to the underlying SaaS platform (such as Zendesk, Atlassian Statuspage, Mintlify, or Greenhouse) without scraping HTML.',
};

function shortRecordTag(recordType: DnsRecordType): string {
  if (recordType === '_dmarc TXT') return '_dm';
  return recordType;
}

function shortConfidenceTag(conf: SignalConfidence): 'H' | 'M' | 'L' {
  if (conf === 'high') return 'H';
  if (conf === 'medium') return 'M';
  return 'L';
}

function confBadgeClass(conf: SignalConfidence): string {
  if (conf === 'high') return 'wb-conf-badge wb-conf-high';
  if (conf === 'medium') return 'wb-conf-badge wb-conf-medium';
  return 'wb-conf-badge wb-conf-low';
}

function dissectSpecimenSignature(specimen: AtlasSpecimen): DissectorParts {
  const primaryRecord = specimen.recordTypes[0] ?? 'TXT';
  const raw = specimen.signatureExample.trim();

  if (primaryRecord === 'CAA') {
    const caaMatch = /^(\d+\s+(?:issue|issuewild|iodef))\s+(.+)$/i.exec(raw);
    return {
      recordToken: 'CAA',
      prefixToken: caaMatch ? caaMatch[1] : '0 issue',
      maskedToken: caaMatch ? caaMatch[2] : raw,
      recordExplanation: CAA_DISSECTOR_EXAMPLE.recordExplanation,
      prefixExplanation: CAA_DISSECTOR_EXAMPLE.prefixExplanation,
      tokenExplanation: `Authorized CA target mapped to ${specimen.name} (${specimen.aliases}). Confirms enterprise PKI certificate governance directly from apex DNS.`,
    };
  }

  if (primaryRecord === 'SUB' || specimen.recordTypes.includes('SUB')) {
    const hint = specimen.subdomainHints?.[0] ?? 'help';
    if (primaryRecord === 'SUB') {
      return {
        recordToken: 'SUB CNAME',
        prefixToken: `${hint}.example.com`,
        maskedToken: raw,
        recordExplanation: SUB_CNAME_DISSECTOR_EXAMPLE.recordExplanation,
        prefixExplanation: `Opt-in subdomain prefix (${hint}.) probed via DoH CNAME to surface branded ${specimen.name} portals.`,
        tokenExplanation: `CNAME target matching ${specimen.name} aliases (${specimen.aliases}), captured verbatim without loading remote webpages.`,
      };
    }
  }

  let prefixToken = raw;
  let maskedToken = 'verified-zone-value';

  if (raw.includes('=')) {
    const idx = raw.indexOf('=');
    prefixToken = raw.slice(0, idx + 1);
    const tail = raw.slice(idx + 1).trim();
    maskedToken = tail && tail !== '...' ? tail : '9x4k••••••••2m8p';
  } else if (raw.includes(':')) {
    const idx = raw.indexOf(':');
    prefixToken = raw.slice(0, idx + 1);
    const tail = raw.slice(idx + 1).trim();
    maskedToken = tail || '9x4k••••••••2m8p';
  } else if (raw.endsWith('...')) {
    prefixToken = raw.slice(0, -3);
    maskedToken = '9x4k••••••••2m8p';
  } else if (raw.includes('.')) {
    const firstDot = raw.indexOf('.');
    prefixToken = raw.slice(0, firstDot);
    maskedToken = raw.slice(firstDot);
  }

  return {
    recordToken: primaryRecord,
    prefixToken,
    maskedToken,
    recordExplanation: `Queried directly from your browser via RFC 8484 DNS-over-HTTPS (${primaryRecord} against dns.google with automatic cloudflare-dns.com failover). Zero server storage and zero webpage scraping.`,
    prefixExplanation:
      specimen.kind === 'policy'
        ? `Deterministic RFC email authentication header (${specimen.name}) published by domain administrators to declare authorized mail relays or anti-spoofing enforcement.`
        : `Deterministic vendor ownership namespace matched against ${specimen.name} aliases (${specimen.aliases}). Published by IT admins when enabling SSO, domain claims, or enterprise billing.`,
    tokenExplanation:
      specimen.kind === 'policy'
        ? `Directive parameters parsed for exact policy strictness (such as p=reject, p=quarantine, rua=, or -all / ~all) and combined into the deterministic Email Auth grade and RFC 7208 lookup audit.`
        : `Challenge payload or routed infrastructure target confirming corporate zone authority. BulkTechStack preserves the trimmed wire excerpt verbatim for CRM audit trails.`,
  };
}

const ALL_SPECIMENS: readonly AtlasSpecimen[] = [
  ...VENDOR_CATALOG.map((spec) => ({
    id: `vendor:${spec.id}`,
    name: spec.name,
    kind: 'vendor' as const,
    category: spec.category,
    aliases: spec.aliases,
    recordTypes: spec.recordTypes,
    signatureExample: spec.signatureExample,
    confidenceTypical: spec.confidenceTypical,
    buyerPersona: spec.buyerPersona,
    outreachAngle: spec.outreachAngle,
    whyHiddenFromExtensions: spec.whyHiddenFromExtensions,
    extensionVisible: spec.extensionVisible,
    estAnnualTierUsd: spec.estAnnualTierUsd,
    subdomainHints: spec.subdomainHints,
    sampleHost:
      SAMPLE_HOST_BY_VENDOR[spec.name] ?? SAMPLE_HOST_BY_CATEGORY[spec.category],
    isSelfVerification: spec.isSelfVerification,
  })),
  ...EMAIL_AUTH_POLICIES.map((pol) => ({
    id: `policy:${pol.id.toLowerCase()}`,
    name: pol.name,
    kind: 'policy' as const,
    category: 'auth' as const,
    aliases:
      pol.id === 'SPF'
        ? 'v=spf1|include:|redirect='
        : 'v=DMARC1|p=reject|p=quarantine|p=none',
    recordTypes: pol.recordTypes,
    signatureExample: pol.signatureExample,
    confidenceTypical: (pol.id === 'DMARC'
      ? 'high'
      : 'medium') as SignalConfidence,
    buyerPersona: pol.buyerPersona,
    outreachAngle: pol.outreachAngle,
    whyHiddenFromExtensions:
      'Apex email authentication policies (SPF TXT and _dmarc TXT) live solely in authoritative DNS records and never render inside website HTML or browser extensions.',
    extensionVisible: false as const,
    estAnnualTierUsd: [0, 0] as readonly [number, number],
    sampleHost: SAMPLE_HOST_BY_VENDOR[pol.id] ?? 'stripe.com',
  })),
];

const DISSECTOR_TABS: ReadonlyArray<{ id: DissectorSegmentId; label: string }> = [
  { id: 'record', label: '1 Record Type' },
  { id: 'prefix', label: '2 Verification Prefix' },
  { id: 'token', label: '3 Masked Token' },
];

export function SpecimenAtlas({
  onProbeDomain,
  selectedVendorName,
  onSelectVendor,
}: SpecimenAtlasProps) {
  const atlasId = useId();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<AtlasFilter>('all');
  const [selectedId, setSelectedId] = useState<string>(ALL_SPECIMENS[0].id);
  const [activeSegment, setActiveSegment] =
    useState<DissectorSegmentId>('prefix');
  const [dissectorMode, setDissectorMode] =
    useState<DissectorExampleMode>('specimen');
  const [activeBlindSpotId, setActiveBlindSpotId] = useState<string | null>(
    null
  );
  const [copiedSig, setCopiedSig] = useState(false);

  const dissectorTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!selectedVendorName) return;
    const target = selectedVendorName.trim().toLowerCase();
    const hit = ALL_SPECIMENS.find((item) => item.name.toLowerCase() === target);
    if (hit) {
      setSelectedId(hit.id);
      setDissectorMode('specimen');
      setCategoryFilter('all');
      setSearchQuery('');
    }
  }, [selectedVendorName]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const filteredSpecimens = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ALL_SPECIMENS.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.aliases.toLowerCase().includes(q) ||
        item.buyerPersona.toLowerCase().includes(q) ||
        item.signatureExample.toLowerCase().includes(q) ||
        item.recordTypes.some((rt) => rt.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, categoryFilter]);

  const groupedDirectory = useMemo(() => {
    const groups: Array<{
      id: Category | 'auth';
      label: string;
      items: AtlasSpecimen[];
    }> = [];

    for (const cat of CATEGORY_ORDER) {
      const items = filteredSpecimens.filter((s) => s.category === cat);
      if (items.length > 0) {
        groups.push({
          id: cat,
          label: CATEGORY_META[cat].label,
          items,
        });
      }
    }

    const authItems = filteredSpecimens.filter((s) => s.category === 'auth');
    if (authItems.length > 0) {
      groups.push({
        id: 'auth',
        label: 'Email Auth Policies',
        items: authItems,
      });
    }

    return groups;
  }, [filteredSpecimens]);

  const activeSpecimen = useMemo(() => {
    const direct = filteredSpecimens.find((s) => s.id === selectedId);
    if (direct) return direct;
    return filteredSpecimens[0] ?? ALL_SPECIMENS[0];
  }, [filteredSpecimens, selectedId]);

  const dissector = useMemo(() => {
    if (dissectorMode === 'caa') return CAA_DISSECTOR_EXAMPLE;
    if (dissectorMode === 'sub') return SUB_CNAME_DISSECTOR_EXAMPLE;
    return dissectSpecimenSignature(activeSpecimen);
  }, [activeSpecimen, dissectorMode]);

  const handleSelectItem = useCallback(
    (item: AtlasSpecimen) => {
      setSelectedId(item.id);
      setDissectorMode('specimen');
      onSelectVendor?.(item.name);
    },
    [onSelectVendor]
  );

  const handleCopySignature = useCallback(async () => {
    const ok = await copyTextReliable(activeSpecimen.signatureExample);
    if (ok) {
      setCopiedSig(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedSig(false), 1800);
    }
  }, [activeSpecimen.signatureExample]);

  const handleDissectorTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    let nextIdx = idx;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % DISSECTOR_TABS.length;
    else if (event.key === 'ArrowLeft')
      nextIdx = (idx - 1 + DISSECTOR_TABS.length) % DISSECTOR_TABS.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = DISSECTOR_TABS.length - 1;
    else return;

    event.preventDefault();
    setActiveSegment(DISSECTOR_TABS[nextIdx].id);
    dissectorTabRefs.current[nextIdx]?.focus();
  };

  const activeBlindSpot = useMemo(
    () => DNS_BLIND_SPOTS.find((b) => b.id === activeBlindSpotId) ?? null,
    [activeBlindSpotId]
  );

  const dissectorNarrative =
    activeSegment === 'record'
      ? dissector.recordExplanation
      : activeSegment === 'prefix'
        ? dissector.prefixExplanation
        : dissector.tokenExplanation;

  const searchPlaceholder = `Search ${TOTAL_VENDOR_COUNT} vendors or aliases`;
  const estListTierLabel =
    activeSpecimen.kind === 'policy'
      ? 'DNS Policy'
      : activeSpecimen.estAnnualTierUsd[1] > 0
        ? formatUsdFloorRange(activeSpecimen.estAnnualTierUsd)
        : 'Free / Utility';

  return (
    <section
      id="signals"
      className="atlas-root"
      aria-labelledby={`${atlasId}-title`}
    >
      {/* Top Bar */}
      <div className="atlas-bar">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <h2 id={`${atlasId}-title`} className="atlas-title">
            {TOTAL_VENDOR_COUNT} B2B vendor fingerprints and{' '}
            {EMAIL_AUTH_POLICIES.length} email auth policies
          </h2>
          <div className="bts-mono bts-subtle" style={{ fontSize: '0.75rem' }}>
            {TOTAL_CHECK_COUNT} deterministic public DNS checks · Showing{' '}
            {filteredSpecimens.length} of {TOTAL_CHECK_COUNT}
          </div>
        </div>

        <div className="atlas-controls">
          <div className="wb-search-wrap">
            <div className="bts-input-wrap">
              <span className="bts-input-icon" aria-hidden="true">
                <Search size={14} />
              </span>
              <input
                type="text"
                className="bts-input has-icon has-clear"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="bts-input-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear atlas search"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div
            className="wb-cat-filters"
            role="group"
            aria-label="Filter specimen directory by category"
          >
            <button
              type="button"
              className={`bts-chip${categoryFilter === 'all' ? ' is-active' : ''}`}
              aria-pressed={categoryFilter === 'all'}
              onClick={() => setCategoryFilter('all')}
            >
              All
              <span className="bts-mono bts-subtle">{TOTAL_CHECK_COUNT}</span>
            </button>
            {CATEGORY_ORDER.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  className={`bts-chip${active ? ' is-active' : ''}`}
                  data-cat={cat}
                  aria-pressed={active}
                  onClick={() => setCategoryFilter(active ? 'all' : cat)}
                >
                  <span
                    className="bts-cat-dot"
                    data-cat={cat}
                    aria-hidden="true"
                  />
                  {CATEGORY_META[cat].shortLabel}
                  <span className="bts-mono bts-subtle">
                    {VENDOR_COUNTS_BY_CATEGORY[cat]}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              className={`bts-chip${categoryFilter === 'auth' ? ' is-active' : ''}`}
              aria-pressed={categoryFilter === 'auth'}
              onClick={() =>
                setCategoryFilter(categoryFilter === 'auth' ? 'all' : 'auth')
              }
            >
              Auth
              <span className="bts-mono bts-subtle">
                {EMAIL_AUTH_POLICIES.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Master-Detail Specimen Layout */}
      <div className="atlas-layout">
        {/* Left Column: Balanced Hairline Directory */}
        <div
          className="atlas-directory"
          role="region"
          aria-label="Vendor and policy specimen directory"
        >
          {groupedDirectory.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', padding: '24px' }}>
              <div className="bts-empty">
                <div style={{ fontWeight: 600 }}>No matching DNS signatures</div>
                <div className="bts-muted" style={{ fontSize: '0.84rem' }}>
                  No vendors or email auth policies matched "{searchQuery}".
                </div>
                <button
                  type="button"
                  className="bts-btn bts-btn-secondary bts-btn-sm"
                  onClick={() => {
                    setSearchQuery('');
                    setCategoryFilter('all');
                  }}
                >
                  Reset filters
                </button>
              </div>
            </div>
          ) : (
            groupedDirectory.map((group) => (
              <div key={group.id} className="atlas-group">
                <div className="atlas-group-head">
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    {group.id !== 'auth' ? (
                      <span
                        className="bts-cat-dot"
                        data-cat={group.id}
                        aria-hidden="true"
                      />
                    ) : (
                      <span className="bts-status-dot" aria-hidden="true" />
                    )}
                    <span>{group.label.toUpperCase()}</span>
                  </span>
                  <span className="bts-mono">{group.items.length}</span>
                </div>

                {group.items.map((item) => {
                  const isActive = activeSpecimen.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`atlas-item${isActive ? ' is-active' : ''}`}
                      aria-current={isActive ? 'true' : undefined}
                      onClick={() => handleSelectItem(item)}
                    >
                      <span
                        className="bts-truncate"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '7px',
                          minWidth: 0,
                        }}
                      >
                        {item.category !== 'auth' ? (
                          <span
                            className="bts-cat-dot"
                            data-cat={item.category}
                            aria-hidden="true"
                          />
                        ) : (
                          <span className="bts-status-dot" aria-hidden="true" />
                        )}
                        <span className="bts-truncate">{item.name}</span>
                      </span>
                      <span
                        className="bts-mono bts-subtle"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontSize: '0.69rem',
                          flexShrink: 0,
                        }}
                      >
                        <span>{shortRecordTag(item.recordTypes[0])}</span>
                        <span
                          title={`Typical confidence: ${item.confidenceTypical}`}
                          style={{
                            color:
                              item.confidenceTypical === 'high'
                                ? 'var(--bts-status-ok)'
                                : item.confidenceTypical === 'medium'
                                  ? 'var(--bts-status-warn)'
                                  : 'var(--bts-ink-subtle)',
                          }}
                        >
                          {shortConfidenceTag(item.confidenceTypical)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Right Sticky Specimen Plate */}
        <aside
          className="atlas-plate"
          aria-label={`Specimen plate for ${activeSpecimen.name}`}
        >
          <div className="atlas-plate-head">
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              {activeSpecimen.category !== 'auth' ? (
                <span className="bts-badge" data-cat={activeSpecimen.category}>
                  {CATEGORY_META[activeSpecimen.category].label}
                </span>
              ) : (
                <span className="bts-badge bts-badge-signal">
                  Email Auth Policy
                </span>
              )}
              {activeSpecimen.recordTypes.map((rt) => (
                <span key={rt} className="bts-badge bts-badge-neutral bts-mono">
                  {rt}
                </span>
              ))}
              <span className={confBadgeClass(activeSpecimen.confidenceTypical)}>
                Typical {activeSpecimen.confidenceTypical.toUpperCase()}
              </span>
              {activeSpecimen.isSelfVerification && (
                <span className="bts-badge bts-badge-neutral">
                  Ownership token
                </span>
              )}
            </div>
            <h3>{activeSpecimen.name}</h3>

            {/* v3 Visibility & Est. List Tier Badges */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '6px',
                paddingTop: '2px',
              }}
            >
              {activeSpecimen.extensionVisible === false ? (
                <span className="wb-blindspot-chip">
                  DNS-Only · Hidden from extensions
                </span>
              ) : (
                <span className="bts-badge bts-badge-neutral">
                  Partial DOM/Script
                </span>
              )}
              <span
                className="wb-spend-chip"
                title={SPEND_ESTIMATE_DISCLOSURE}
              >
                Est. list tier: {estListTierLabel}
              </span>
              {activeSpecimen.subdomainHints &&
                activeSpecimen.subdomainHints.length > 0 && (
                  <span className="bts-badge bts-badge-neutral bts-mono">
                    {activeSpecimen.subdomainHints
                      .map((p) => `${p}.`)
                      .join(' / ')}
                  </span>
                )}
            </div>
          </div>

          {/* Wire Signature Pattern */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
              }}
            >
              <span
                className="bts-mono bts-muted"
                style={{ fontSize: '0.69rem', letterSpacing: '0.04em' }}
              >
                WIRE SIGNATURE PATTERN
              </span>
              <button
                type="button"
                className={`bts-btn bts-btn-ghost bts-btn-sm${copiedSig ? ' is-copied' : ''}`}
                onClick={() => void handleCopySignature()}
              >
                {copiedSig ? (
                  <>
                    <Check size={12} aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy size={12} aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <code className="wb-wire-code">
              {activeSpecimen.signatureExample}
            </code>
            <div className="bts-mono bts-subtle" style={{ fontSize: '0.7rem' }}>
              Match tokens: {activeSpecimen.aliases}
            </div>
          </div>

          {/* Integrated Interactive Packet Anatomy Dissector (including CAA & Subdomain CNAME) */}
          <div className="atlas-dissector">
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
              }}
            >
              <span
                className="bts-mono bts-muted"
                style={{ fontSize: '0.69rem', letterSpacing: '0.04em' }}
              >
                PACKET ANATOMY DISSECTOR
              </span>
              <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px' }}>
                <button
                  type="button"
                  className={`bts-chip${dissectorMode === 'specimen' ? ' is-active' : ''}`}
                  aria-pressed={dissectorMode === 'specimen'}
                  onClick={() => setDissectorMode('specimen')}
                >
                  Specimen
                </button>
                <button
                  type="button"
                  className={`bts-chip${dissectorMode === 'caa' ? ' is-active' : ''}`}
                  aria-pressed={dissectorMode === 'caa'}
                  onClick={() => setDissectorMode('caa')}
                >
                  CAA Example
                </button>
                <button
                  type="button"
                  className={`bts-chip${dissectorMode === 'sub' ? ' is-active' : ''}`}
                  aria-pressed={dissectorMode === 'sub'}
                  onClick={() => setDissectorMode('sub')}
                >
                  Subdomain CNAME
                </button>
              </div>
            </div>

            <div className="atlas-dissector-wire">
              <button
                type="button"
                className={`atlas-dissector-seg${activeSegment === 'record' ? ' is-active' : ''}`}
                onClick={() => setActiveSegment('record')}
              >
                {dissector.recordToken}
              </button>
              <button
                type="button"
                className={`atlas-dissector-seg${activeSegment === 'prefix' ? ' is-active' : ''}`}
                onClick={() => setActiveSegment('prefix')}
              >
                {dissector.prefixToken}
              </button>
              <button
                type="button"
                className={`atlas-dissector-seg${activeSegment === 'token' ? ' is-active' : ''}`}
                onClick={() => setActiveSegment('token')}
              >
                {dissector.maskedToken}
              </button>
            </div>

            <div
              className="atlas-dissector-tabs"
              role="tablist"
              aria-label="Packet anatomy segments"
            >
              {DISSECTOR_TABS.map((tab, idx) => {
                const selected = activeSegment === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      dissectorTabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`${atlasId}-seg-${tab.id}`}
                    aria-selected={selected}
                    aria-controls={`${atlasId}-seg-panel`}
                    tabIndex={selected ? 0 : -1}
                    className={`bts-chip${selected ? ' is-active' : ''}`}
                    onClick={() => setActiveSegment(tab.id)}
                    onKeyDown={(e) => handleDissectorTabKeyDown(e, idx)}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div
              id={`${atlasId}-seg-panel`}
              role="tabpanel"
              aria-labelledby={`${atlasId}-seg-${activeSegment}`}
              style={{
                fontSize: '0.78rem',
                lineHeight: 1.5,
                color: 'var(--bts-ink-secondary)',
              }}
            >
              {dissectorNarrative}
            </div>

            {/* Compact Expandable 6 Honest DNS Blind-Spot Badges */}
            <div
              style={{
                paddingTop: '8px',
                borderTop: 'var(--bds)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div
                className="bts-mono bts-subtle"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '0.69rem',
                }}
              >
                <Info size={12} aria-hidden="true" />
                <span>6 HONEST DNS BLIND SPOTS (CLICK TO INSPECT)</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                {DNS_BLIND_SPOTS.map((spot) => {
                  const open = activeBlindSpotId === spot.id;
                  return (
                    <button
                      key={spot.id}
                      type="button"
                      className={`bts-chip${open ? ' is-active' : ''}`}
                      aria-expanded={open}
                      onClick={() =>
                        setActiveBlindSpotId((prev) =>
                          prev === spot.id ? null : spot.id
                        )
                      }
                    >
                      {spot.label}
                    </button>
                  );
                })}
              </div>
              {activeBlindSpot && (
                <div
                  style={{
                    padding: '7px 9px',
                    border: 'var(--bds)',
                    background: 'var(--bts-bg-base)',
                    fontSize: '0.76rem',
                    lineHeight: 1.45,
                    color: 'var(--bts-ink-secondary)',
                  }}
                >
                  <span
                    className={activeBlindSpot.badgeClass}
                    style={{ marginRight: '6px' }}
                  >
                    {activeBlindSpot.label}
                  </span>
                  {activeBlindSpot.detail}
                </div>
              )}
            </div>
          </div>

          {/* Buyer Persona / Why Extensions Miss It / RevOps Angle */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div
              style={{
                paddingTop: '10px',
                borderTop: 'var(--bds)',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px',
              }}
            >
              <span
                className="bts-mono bts-muted"
                style={{ fontSize: '0.69rem', letterSpacing: '0.04em' }}
              >
                BUYER PERSONA
              </span>
              <span
                style={{
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: 'var(--bts-ink-primary)',
                }}
              >
                {activeSpecimen.buyerPersona}
              </span>
            </div>

            <div
              style={{
                paddingTop: '10px',
                borderTop: 'var(--bds)',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px',
              }}
            >
              <span
                className="bts-mono bts-muted"
                style={{ fontSize: '0.69rem', letterSpacing: '0.04em' }}
              >
                WHY BROWSER EXTENSIONS MISS IT
              </span>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.8125rem',
                  lineHeight: 1.5,
                  color: 'var(--bts-ink-secondary)',
                }}
              >
                {activeSpecimen.whyHiddenFromExtensions}
              </p>
            </div>

            <div
              style={{
                paddingTop: '10px',
                borderTop: 'var(--bds)',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px',
              }}
            >
              <span
                className="bts-mono bts-muted"
                style={{ fontSize: '0.69rem', letterSpacing: '0.04em' }}
              >
                REVOPS ANGLE
              </span>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.8125rem',
                  lineHeight: 1.5,
                  color: 'var(--bts-ink-secondary)',
                }}
              >
                {activeSpecimen.outreachAngle}
              </p>
            </div>
          </div>

          {/* Live Probe Trigger */}
          <div style={{ paddingTop: '6px' }}>
            <button
              type="button"
              className="bts-btn bts-btn-primary"
              style={{ width: '100%' }}
              onClick={() => onProbeDomain?.(activeSpecimen.sampleHost)}
            >
              <Radar size={15} aria-hidden="true" />
              Probe {activeSpecimen.sampleHost} Live
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
}

export default SpecimenAtlas;
