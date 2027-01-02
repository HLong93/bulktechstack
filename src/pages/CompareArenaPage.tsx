import React, { useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, Radar, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { GlassSelect, type GlassSelectOption } from '../components/GlassSelect';
import { RunsOnWhatRejoinExample } from '../components/RunsOnWhatRejoinExample';
import { RunsOnWhatGuide } from '../components/RunsOnWhatGuide';
import { WappalyzerGuide } from '../components/WappalyzerGuide';
import { getDetectedVendors, getVendorExtensionStats } from '../engine/domainSignals';
import { TOTAL_CHECK_COUNT, TOTAL_VENDOR_COUNT, getVendorSpec } from '../engine/vendorCatalog';
import { VERIFIED_SNAPSHOT_RESULTS } from '../engine/verifiedSnapshot';

export type CompareFocusTab = 'overview' | 'builtwith' | 'wappalyzer' | 'runsonwhat';

export interface CompareArenaPageProps {
  focusTab: CompareFocusTab;
  onNavigate: (path: string) => void;
  onProbeDomain: (domain: string) => void;
  onLaunchXRayBatch?: (domains: string[]) => void;
}

interface HeroCopy {
  path: string;
  tabLabel: string;
  title: string;
  h1: string;
  subhead: string;
  spotlightTitle: string;
  spotlightBody: string;
  defaultIncumbentId: IncumbentId;
}

type IncumbentId =
  | 'builtwith-basic'
  | 'builtwith-pro'
  | 'wappalyzer-pro'
  | 'wappalyzer-business'
  | 'whatruns-enterprise'
  | 'runsonwhat-starter'
  | 'technologychecker-pro';

interface IncumbentPlan {
  id: IncumbentId;
  label: string;
  meta: string;
  monthlyUsd: number;
  annualUsd: number;
  includedSeats: number;
  limitNote: string;
}

interface CompareRow {
  criterion: string;
  bulktechstack: string;
  builtwith: string;
  wappalyzer: string;
  whatruns: string;
  runsonwhat: string;
  technologychecker: string;
}

const HERO_BY_TAB: Record<CompareFocusTab, HeroCopy> = {
  overview: {
    path: '/compare/',
    tabLabel: 'Overview',
    title: 'DNS Stack Checkers Compared — BulkTechStack',
    h1: 'DNS truth vs browser scrapers.',
    subhead:
      'Browser extensions only see what loads on a public webpage. Public DNS exposes the AI, IAM, security, and mail stack behind the login wall.',
    spotlightTitle: 'Why protocol-level DNS beats client-side scraping for B2B RevOps',
    spotlightBody:
      'BulkTechStack queries live RFC 8484 DNS-over-HTTPS directly from your browser with zero cached crawler lag and zero server storage, exposing enterprise AI, SSO, PKI, and mail routing signals invisible to DOM extensions.',
    defaultIncumbentId: 'builtwith-basic',
  },
  builtwith: {
    path: '/vs-builtwith/',
    tabLabel: 'vs BuiltWith',
    title: 'BuiltWith Alternative for Bulk DNS Enrichment — BulkTechStack',
    h1: 'The transparent BuiltWith alternative for RevOps.',
    subhead:
      'Skip $295/month crawler exports and stale script guesses. Enrich CRM CSVs with live RFC 8484 DNS records, zero column loss, and zero server storage.',
    spotlightTitle: 'Key operational delta vs BuiltWith ($295–$995/mo)',
    spotlightBody:
      'BuiltWith Basic ($295/mo) caps exports at 2 technologies and 1 login, relying on periodic server crawls. BulkTechStack inspects all 134 B2B vendor fingerprints live in your browser with full raw DNS wire receipts and 1:1 CRM column preservation.',
    defaultIncumbentId: 'builtwith-basic',
  },
  wappalyzer: {
    path: '/wappalyzer-alternative/',
    tabLabel: 'vs Wappalyzer',
    title: 'Wappalyzer Alternative for Bulk CSV Lookups — BulkTechStack',
    h1: 'See the enterprise stack Wappalyzer cannot scrape.',
    subhead:
      'Skip $2,400/year annual CRM syncs just to check one spreadsheet. BulkTechStack reads live public DNS records in your browser—10 unique domains free or 5×250 for $29 once.',
    spotlightTitle: 'Key operational delta vs Wappalyzer Pro ($2,400/yr annual)',
    spotlightBody:
      'Wappalyzer offers free single-site lookups and excels at frontend scripts and ongoing CRM syncing. Pro is billed annually at $2,400/year ($200/mo equivalent, not cancel-anytime monthly) with 5,000 bulk lookups/mo and 1 CRM integration—ideal for continuous sync, heavy for a one-off CSV check.',
    defaultIncumbentId: 'wappalyzer-pro',
  },
  runsonwhat: {
    path: '/vs-runsonwhat/',
    tabLabel: 'vs RunsOnWhat',
    title: 'BulkTechStack vs RunsOnWhat — DNS Observatory Comparison',
    h1: 'Beyond single-domain lookups: bulk CSVs, SPF audits, and ICP scoring.',
    subhead: `Both tools respect public DNS signals. BulkTechStack adds lossless CRM CSV rejoin, ${TOTAL_VENDOR_COUNT} MIT-clean rules, RFC 7208 SPF audits, anti-flake watchlists, and Clay/LLM export.`,
    spotlightTitle: 'Key operational delta vs RunsOnWhat ($199–$299/mo)',
    spotlightBody:
      'RunsOnWhat is built for reverse tool-to-company lists ($199/mo for 3 tools). BulkTechStack is built for enriching your existing CRM territory CSVs live in the browser with RFC 7208 SPF 10-lookup diagnostics, ICP fit scoring, and zero-server privacy.',
    defaultIncumbentId: 'runsonwhat-starter',
  },
};

const ROUTE_TABS: readonly CompareFocusTab[] = ['overview', 'builtwith', 'wappalyzer', 'runsonwhat'];

const INCUMBENT_PLANS: readonly IncumbentPlan[] = [
  {
    id: 'builtwith-basic',
    label: 'BuiltWith Basic ($295/mo)',
    meta: '2 technologies · 1 login · $3,540/yr list',
    monthlyUsd: 295,
    annualUsd: 295 * 12,
    includedSeats: 1,
    limitNote: 'BuiltWith Basic includes 1 login and caps exports at 2 technologies; multi-seat teams require Team ($995/mo).',
  },
  {
    id: 'builtwith-pro',
    label: 'BuiltWith Pro ($495/mo)',
    meta: 'Unlimited reports · 1 login · $5,940/yr list',
    monthlyUsd: 495,
    annualUsd: 495 * 12,
    includedSeats: 1,
    limitNote: 'BuiltWith Pro includes 1 login; multi-seat teams require BuiltWith Team ($995/mo).',
  },
  {
    id: 'wappalyzer-pro',
    label: 'Wappalyzer Pro ($2,400/yr)',
    meta: '$200/mo billed annually · 5K bulk/mo · 1 CRM',
    monthlyUsd: 200,
    annualUsd: 2400,
    includedSeats: 1,
    limitNote: 'Wappalyzer Pro is billed annually at $2,400/year ($200/mo equivalent, not monthly), including 5,000 bulk lookups/month and 1 CRM integration.',
  },
  {
    id: 'wappalyzer-business',
    label: 'Wappalyzer Business ($450/mo)',
    meta: 'Unlimited techs · 5 seats · $5,400/yr list',
    monthlyUsd: 450,
    annualUsd: 450 * 12,
    includedSeats: 5,
    limitNote: 'Wappalyzer Business includes up to 5 seats and 20K bulk lookups/month.',
  },
  {
    id: 'whatruns-enterprise',
    label: 'WhatRuns Enterprise ($999/mo)',
    meta: 'Bulk/enterprise leads · $11,988/yr list (free plugin has no bulk CSV)',
    monthlyUsd: 999,
    annualUsd: 999 * 12,
    includedSeats: 1,
    limitNote:
      'WhatRuns offers a free single-tab Chrome extension with no bulk CSV or DNS/MX/DMARC checks; enterprise bulk access is listed up to $999/mo.',
  },
  {
    id: 'runsonwhat-starter',
    label: 'RunsOnWhat Starter ($199/mo)',
    meta: '3 tools · reverse lists · $2,388/yr list',
    monthlyUsd: 199,
    annualUsd: 199 * 12,
    includedSeats: 1,
    limitNote: 'RunsOnWhat Starter covers 3 reverse-lookup tools (Pro is $299/mo for 6 tools; API billed separately).',
  },
  {
    id: 'technologychecker-pro',
    label: 'TechnologyChecker Pro ($89/mo)',
    meta: '10K lookups/mo · contacts · $1,068/yr list',
    monthlyUsd: 89,
    annualUsd: 89 * 12,
    includedSeats: 1,
    limitNote: 'TechnologyChecker Pro covers 10,000 lookups/month on server-crawled data; Scale is $249/mo.',
  },
];

const COMPARE_ROWS: readonly CompareRow[] = [
  {
    criterion: 'Live RFC 8484 DoH vs Cached Crawl',
    bulktechstack: 'Live browser DoH (dns.google + cloudflare-dns.com) with 750 ms failover',
    builtwith: 'Server-side periodic web crawl cache',
    wappalyzer: 'Server crawl index + live tab extension',
    whatruns: 'Free Chrome extension inspects active browser tab DOM; no live bulk DoH',
    runsonwhat: 'Scheduled server DNS & web crawler',
    technologychecker: 'Server crawl index + third-party feeds',
  },
  {
    criterion: 'DNS / AI / CAA / Subdomain Evidence',
    bulktechstack: `${TOTAL_VENDOR_COUNT} MIT-clean rules across MX, TXT, NS, CNAME, CAA, _dmarc + opt-in SUB`,
    builtwith: 'Frontend scripts & HTTP headers primary; raw DNS receipts not exposed',
    wappalyzer: 'Frontend JS/DOM & headers; misses most DNS-only AI/IAM tools',
    whatruns: 'Browser-tab frontend scripts & widgets only; zero DNS, MX, SPF, or DMARC',
    runsonwhat: 'DNS + subdomain + script receipts focused on reverse tool lists',
    technologychecker: 'Broad crawled signatures; no raw DNS packet receipts pre-signup',
  },
  {
    criterion: 'RFC 7208 SPF 10-Lookup Audit',
    bulktechstack: 'Built-in 10-lookup gauge, duplicate v=spf1 & +all PermError diagnostics',
    builtwith: 'Not included',
    wappalyzer: 'Not included',
    whatruns: 'Not included',
    runsonwhat: 'Basic SPF vendor matching only',
    technologychecker: 'Not included',
  },
  {
    criterion: 'Lossless CRM CSV Rejoin',
    bulktechstack: 'Preserves 100% of custom columns, Account IDs & duplicate rows (1× DoH)',
    builtwith: 'Exports separate crawler CSV; manual VLOOKUP required',
    wappalyzer: 'Bulk lookup CSV; requires paid Pro/Business credits',
    whatruns: 'No bulk CSV upload in free extension; paid tiers lack lossless CRM ID rejoin',
    runsonwhat: 'Reverse tool-to-company CSV only; no bring-your-own-CSV rejoin',
    technologychecker: 'Bulk CSV on paid plans; consumes 1 credit per domain',
  },
  {
    criterion: 'Zero-Server Privacy Boundary',
    bulktechstack: 'CSV stays in browser memory; public DoH queries reach dns.google / cloudflare-dns.com',
    builtwith: 'Uploads & lists stored on vendor servers',
    wappalyzer: 'Hosted lookups/CRM processed by Wappalyzer; extension detects locally (optional sharing)',
    whatruns: 'Extension inspects current tab locally; paid lead exports hosted on vendor servers',
    runsonwhat: 'Account lists stored on vendor servers',
    technologychecker: 'Uploads & lists stored on vendor servers',
  },
  {
    criterion: 'Anti-Flake Watchlist',
    bulktechstack: 'Browser-local Watchlist (up to 50 hosts) with 2-consecutive-valid-absence guard',
    builtwith: 'Usage alerts on paid tiers',
    wappalyzer: 'Ongoing monitoring & CRM updates on Pro ($2,400/yr annual)',
    whatruns: 'Single-site Follow alerts in browser extension; no bulk drift CSV export',
    runsonwhat: 'Weekly start/stop emails with 2-check verification',
    technologychecker: 'Subscriber & churn alerts on Pro/Scale ($89–$249/mo)',
  },
  {
    criterion: 'Clay / Claude AI Bridge',
    bulktechstack: '1-click Clay JSON, Clay CSV & zero-hallucination Claude/ChatGPT prompts',
    builtwith: 'API / MCP SDK on paid tiers',
    wappalyzer: 'Native Clay, Claude & ChatGPT integrations on paid plans',
    whatruns: 'Basic technology tags only; no sales brief or Clay/LLM export',
    runsonwhat: 'CSV exports & separate paid API ($99–$699/mo)',
    technologychecker: 'API & webhook integrations on paid plans',
  },
  {
    criterion: 'Published Pricing (Dec 2026)',
    bulktechstack: 'Free up to 10 unique domains/batch · CSV Pack $29 once (5 × 250 unique domains, no monthly fee)',
    builtwith: 'Basic $295/mo · Pro $495/mo · Team $995/mo',
    wappalyzer: 'Free single-site · Pro $2,400/yr ($200/mo annual) · Business $450/mo',
    whatruns: 'Free single-tab Chrome extension · Paid lead tiers up to Enterprise ($999/mo)',
    runsonwhat: 'Starter $199/mo · Pro $299/mo · API $99–$699/mo',
    technologychecker: 'Free 100/mo · Pro $89/mo · Scale $249/mo',
  },
];

const WHEN_TO_CHOOSE_THEM: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: 'Multi-year historical crawl archives',
    body: 'Choose BuiltWith or TechnologyChecker.io when you need multi-year archived adoption timelines from past web crawls. BulkTechStack only compares live public DNS and snapshots you save locally.',
  },
  {
    title: 'Verified email and phone contact databases',
    body: 'Choose Wappalyzer Plus/Pro or TechnologyChecker.io when you want bundled decision-maker emails, phone numbers, and social profiles alongside technographics.',
  },
  {
    title: 'Reverse full-web company discovery',
    body: 'Choose BuiltWith, Wappalyzer, or RunsOnWhat when you have no target account list yet and need to query millions of indexed domains by a single technology.',
  },
  {
    title: 'Client-side DOM scripts and browser-tab widgets',
    body: 'Choose Wappalyzer or WhatRuns Chrome extensions or HTML crawlers when you specifically need frontend CSS frameworks, analytics pixels, or tag managers that leave zero DNS records.',
  },
];

function formatUsd(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = `$${abs.toLocaleString('en-US')}`;
  return amount < 0 ? `-${formatted}` : formatted;
}

function resolveBtsPlan(monthlyAccounts: number, seats: number): {
  tierName: string;
  annualUsd: number;
  detailLine: string;
  isPreLaunch: boolean;
} {
  if (seats > 3 || monthlyAccounts > 1000) {
    return {
      tierName: 'Agency (Annual)',
      annualUsd: 990,
      detailLine: '$82.50/mo billed yearly ($99/mo monthly) · up to 10 seats & 5,000 domains/run',
      isPreLaunch: true,
    };
  }
  if (seats > 1 || monthlyAccounts > 250) {
    return {
      tierName: 'Pro (Annual)',
      annualUsd: 490,
      detailLine: '$40.83/mo billed yearly ($49/mo monthly) · up to 3 seats & 1,000 domains/run',
      isPreLaunch: true,
    };
  }
  if (monthlyAccounts <= 100 && seats === 1) {
    return {
      tierName: 'Free Observatory',
      annualUsd: 0,
      detailLine: '$0 forever (live today, 10 domains/batch) or $29 once CSV Pack',
      isPreLaunch: false,
    };
  }
  const packsNeededPerYear = Math.max(1, Math.ceil((monthlyAccounts * 12) / 1250));
  const packAnnual = packsNeededPerYear * 29;
  return {
    tierName: `CSV Pack (${packsNeededPerYear}× $29 once)`,
    annualUsd: packAnnual,
    detailLine: `$29 one-time per 5×250 unique-domain pack · live today, no monthly fee, credits never expire`,
    isPreLaunch: false,
  };
}

export function CompareArenaPage({
  focusTab,
  onNavigate,
  onProbeDomain,
  onLaunchXRayBatch,
}: CompareArenaPageProps) {
  const hero = HERO_BY_TAB[focusTab] ?? HERO_BY_TAB.overview;

  const [monthlyAccounts, setMonthlyAccounts] = useState<number>(1000);
  const [seats, setSeats] = useState<number>(2);
  const [incumbentId, setIncumbentId] = useState<IncumbentId>(hero.defaultIncumbentId);

  useEffect(() => {
    setIncumbentId(hero.defaultIncumbentId);
  }, [hero.defaultIncumbentId]);

  const incumbentOptions = useMemo<GlassSelectOption[]>(
    () =>
      INCUMBENT_PLANS.map((plan) => ({
        value: plan.id,
        label: plan.label,
        meta: plan.meta,
      })),
    []
  );

  const selectedIncumbent = useMemo(
    () => INCUMBENT_PLANS.find((p) => p.id === incumbentId) ?? INCUMBENT_PLANS[0],
    [incumbentId]
  );

  const btsEstimate = useMemo(
    () => resolveBtsPlan(monthlyAccounts, seats),
    [monthlyAccounts, seats]
  );

  const annualDifference = selectedIncumbent.annualUsd - btsEstimate.annualUsd;

  // Real verified DNS proof from stripe.com snapshot (0 fabricated signals)
  const stripeProof = useMemo(() => {
    const res = VERIFIED_SNAPSHOT_RESULTS['stripe.com'];
    if (!res) {
      return {
        blindSpotPct: 0,
        dnsOnly: [] as string[],
        partialDom: [] as string[],
        total: 0,
      };
    }
    const stats = getVendorExtensionStats(res);
    const vendors = getDetectedVendors(res).filter((v) => !v.isSelfVerification);
    const dnsOnly: string[] = [];
    const partialDom: string[] = [];
    for (const sig of vendors) {
      const spec = getVendorSpec(sig.name);
      if (spec?.extensionVisible === 'partial') {
        partialDom.push(sig.name);
      } else {
        dnsOnly.push(sig.name);
      }
    }
    return {
      blindSpotPct: stats.blindSpotPct,
      dnsOnly,
      partialDom,
      total: stats.total,
    };
  }, []);

  const go = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onNavigate(path);
  };

  const handleRunDemoBatch = () => {
    if (onLaunchXRayBatch) {
      onLaunchXRayBatch(['stripe.com', 'linear.app', 'figma.com', 'hubspot.com', 'okta.com']);
    } else {
      onNavigate('/');
    }
  };

  return (
    <div className="cmp-root">
      {/* Hero + Swiss Route Tabs */}
      <section className="cmp-hero">
        <div className="bts-container-wide">
          <nav className="cmp-tabs" aria-label="Competitor comparison views">
            {ROUTE_TABS.map((tabKey) => {
              const cfg = HERO_BY_TAB[tabKey];
              const isActive = tabKey === focusTab;
              return (
                <a
                  key={tabKey}
                  href={cfg.path}
                  onClick={(e) => go(e, cfg.path)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`cmp-tab ${isActive ? 'is-active' : ''}`}
                >
                  {cfg.tabLabel}
                </a>
              );
            })}
            <a
              href="/builtwith-vs-wappalyzer/"
              onClick={(e) => go(e, '/builtwith-vs-wappalyzer/')}
              className="cmp-tab"
            >
              BuiltWith vs Wappalyzer
            </a>
            <a
              href="/mxtoolbox-alternative/"
              onClick={(e) => go(e, '/mxtoolbox-alternative/')}
              className="cmp-tab"
            >
              vs MXToolbox
            </a>
          </nav>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: '16px 24px',
              marginTop: '18px',
            }}
          >
            <div style={{ maxWidth: '68ch' }}>
              <h1 className="bts-page-title">{hero.h1}</h1>
              <p className="bts-page-lead">{hero.subhead}</p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="bts-btn bts-btn-primary"
                data-shipsite-sample=""
                onClick={() => onProbeDomain('stripe.com')}
              >
                <Radar size={15} aria-hidden="true" />
                Run live X-Ray on stripe.com
              </button>
              <a
                href="/csv-tech-stack-checker/"
                onClick={(e) => go(e, '/csv-tech-stack-checker/')}
                className="bts-btn bts-btn-secondary"
              >
                Open CSV Studio
              </a>
              {focusTab === 'wappalyzer' && (
                <a
                  href="/csv-tech-stack-checker/?demo=agency-120"
                  onClick={(e) => go(e, '/csv-tech-stack-checker/?demo=agency-120')}
                  className="bts-btn bts-btn-secondary"
                >
                  Launch 120-account sample
                </a>
              )}
            </div>
          </div>

          <div className="cmp-caveat-strip" style={{ marginTop: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck
                size={15}
                style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }}
                aria-hidden="true"
              />
              <strong style={{ color: 'var(--bts-ink-primary)', fontSize: '0.84rem' }}>
                {hero.spotlightTitle}
              </strong>
            </div>
            <p style={{ margin: 0, lineHeight: 1.55 }}>{hero.spotlightBody}</p>
          </div>
        </div>
      </section>

      {focusTab === 'runsonwhat' && (
        <>
          <RunsOnWhatRejoinExample onNavigate={onNavigate} />
          <RunsOnWhatGuide onNavigate={onNavigate} />
        </>
      )}

      {focusTab === 'wappalyzer' && (
        <WappalyzerGuide onNavigate={onNavigate} />
      )}

      {/* Live Verified Proof Split: Browser Extension vs Live DNS */}
      <section className="bts-section">
        <div className="bts-container-wide">
          <div style={{ marginBottom: '16px' }}>
            <h2 className="bts-display" style={{ margin: 0, fontSize: '1.5rem' }}>
              Verified proof on <span className="bts-mono">stripe.com</span> ({stripeProof.blindSpotPct}% invisible to extensions)
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: '0.875rem', color: 'var(--bts-ink-muted)' }}>
              Computed directly from live public DNS records captured via RFC 8484 DoH — click
              below to re-verify live in your browser.
            </p>
          </div>

          <div className="cmp-proof-grid">
            <article className="cmp-proof-col">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span className="bts-mono bts-subtle" style={{ fontSize: '0.72rem' }}>
                  BROWSER EXTENSION SURFACE
                </span>
                <span className="bts-badge bts-badge-neutral bts-mono">
                  {stripeProof.partialDom.length} / {stripeProof.total} visible
                </span>
              </div>
              <h3 className="bts-display" style={{ margin: 0, fontSize: '1.125rem' }}>
                Partial DOM and script footprint only
              </h3>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--bts-ink-secondary)', lineHeight: 1.55 }}>
                Extensions inspect HTML tags, cookies, and public JavaScript. Vendors that verify
                via apex TXT, MX, or SPF records behind the login wall leave zero frontend markup.
              </p>
              <div className="wb-stack-list">
                {stripeProof.partialDom.map((name) => (
                  <span key={`dom-${name}`} className="wb-vendor-tick">
                    {name}
                  </span>
                ))}
              </div>
            </article>

            <article className="cmp-proof-col">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span className="bts-mono" style={{ fontSize: '0.72rem', color: 'var(--bts-signal-bright)' }}>
                  BULKTECHSTACK LIVE DNS SURFACE
                </span>
                <span className="bts-badge bts-badge-signal bts-mono">
                  {stripeProof.dnsOnly.length} / {stripeProof.total} DNS-only ({stripeProof.blindSpotPct}%)
                </span>
              </div>
              <h3 className="bts-display" style={{ margin: 0, fontSize: '1.125rem' }}>
                Back-office AI, IAM, recruiting, and security caught via DNS
              </h3>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--bts-ink-secondary)', lineHeight: 1.55 }}>
                Every vendor below is backed by an inspectable raw TXT, MX, NS, CAA, or _dmarc wire
                record verified in browser memory.
              </p>
              <div className="wb-stack-list">
                {stripeProof.dnsOnly.map((name) => (
                  <span key={`dns-${name}`} className="wb-vendor-tick">
                    {name}
                  </span>
                ))}
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 6-Way Factual Comparison Ledger (Desktop/Tablet Table + Mobile Cards <= 768px) */}
      <section className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: '10px 18px',
              marginBottom: '16px',
            }}
          >
            <div>
              <h2 className="bts-display" style={{ margin: 0, fontSize: '1.5rem' }}>
                Six-way factual comparison ledger
              </h2>
              <p style={{ margin: '6px 0 0', fontSize: '0.875rem', color: 'var(--bts-ink-muted)' }}>
                Published public list pricing as of Dec 2026. All {TOTAL_CHECK_COUNT} BulkTechStack
                checks run identically on every tier.
              </p>
            </div>
            <span className="bts-badge bts-mono">Published public list pricing as of Dec 2026</span>
          </div>

          <span className="cmp-scroll-hint bts-mono">
            Swipe table horizontally to compare all 6 tools →
          </span>

          <div className="cmp-matrix-wrap">
            <table className="cmp-matrix" aria-label="Six-way technographic tool comparison">
              <thead>
                <tr>
                  <th style={{ minWidth: '175px' }}>Dimension</th>
                  <th className="is-bts">BulkTechStack</th>
                  <th>BuiltWith ($295–$995/mo)</th>
                  <th>Wappalyzer ($2,400/yr Pro)</th>
                  <th>WhatRuns (Free plugin · up to $999/mo)</th>
                  <th>RunsOnWhat ($199–$299/mo)</th>
                  <th>TechnologyChecker.io ($89–$249/mo)</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE_ROWS.map((row) => (
                  <tr key={row.criterion}>
                    <td>{row.criterion}</td>
                    <td className="is-bts">{row.bulktechstack}</td>
                    <td>{row.builtwith}</td>
                    <td>{row.wappalyzer}</td>
                    <td>{row.whatruns}</td>
                    <td>{row.runsonwhat}</td>
                    <td>{row.technologychecker}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Auto-swapped mobile comparison cards on <= 768px */}
          <div className="cmp-cards" aria-label="Six-way comparison cards">
            {COMPARE_ROWS.map((row) => (
              <article key={`card-${row.criterion}`} className="cmp-card">
                <h3 className="bts-display" style={{ margin: 0, fontSize: '1rem' }}>
                  {row.criterion}
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.8125rem' }}>
                  <div
                    style={{
                      padding: '8px 10px',
                      border: '1px solid var(--bts-signal-border)',
                      background: 'var(--bts-signal-dim)',
                    }}
                  >
                    <div className="bts-mono" style={{ fontSize: '0.69rem', color: 'var(--bts-signal-bright)' }}>
                      BULKTECHSTACK
                    </div>
                    <div style={{ color: 'var(--bts-ink-primary)', marginTop: '2px' }}>
                      {row.bulktechstack}
                    </div>
                  </div>
                  <div>
                    <strong className="bts-mono" style={{ fontSize: '0.7rem' }}>BuiltWith: </strong>
                    <span style={{ color: 'var(--bts-ink-secondary)' }}>{row.builtwith}</span>
                  </div>
                  <div>
                    <strong className="bts-mono" style={{ fontSize: '0.7rem' }}>Wappalyzer: </strong>
                    <span style={{ color: 'var(--bts-ink-secondary)' }}>{row.wappalyzer}</span>
                  </div>
                  <div>
                    <strong className="bts-mono" style={{ fontSize: '0.7rem' }}>WhatRuns: </strong>
                    <span style={{ color: 'var(--bts-ink-secondary)' }}>{row.whatruns}</span>
                  </div>
                  <div>
                    <strong className="bts-mono" style={{ fontSize: '0.7rem' }}>RunsOnWhat: </strong>
                    <span style={{ color: 'var(--bts-ink-secondary)' }}>{row.runsonwhat}</span>
                  </div>
                  <div>
                    <strong className="bts-mono" style={{ fontSize: '0.7rem' }}>TechnologyChecker.io: </strong>
                    <span style={{ color: 'var(--bts-ink-secondary)' }}>{row.technologychecker}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <p className="cmp-trademark-note">
            BuiltWith, Wappalyzer, WhatRuns, RunsOnWhat, and TechnologyChecker are trademarks of
            their respective owners. BulkTechStack is independent and not affiliated with or
            endorsed by them. Pricing reflects public list ranges verified as of Dec 2026.
          </p>
        </div>
      </section>

      {/* Interactive Annual Spend & ROI Savings Calculator */}
      <section id="roi" className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <div style={{ marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <SlidersHorizontal
                size={16}
                style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }}
                aria-hidden="true"
              />
              <h2 className="bts-display" style={{ margin: 0, fontSize: '1.5rem' }}>
                Annual Enrichment Cost Comparison
              </h2>
            </div>
            <p style={{ margin: '6px 0 0', fontSize: '0.875rem', color: 'var(--bts-ink-muted)' }}>
              Model annual list-price spend across your monthly enrichment volume and team seat
              count.
            </p>
          </div>

          <div className="roi-shell">
            <div className="roi-grid">
              <div className="roi-inputs">
                <div className="roi-field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                    <label htmlFor="roi-accounts" style={{ fontWeight: 500, color: 'var(--bts-ink-primary)' }}>
                      Monthly accounts enriched
                    </label>
                    <span className="bts-mono bts-num" style={{ color: 'var(--bts-signal-bright)', fontWeight: 600 }}>
                      {monthlyAccounts.toLocaleString('en-US')} / mo
                    </span>
                  </div>
                  <input
                    id="roi-accounts"
                    type="range"
                    min={100}
                    max={10000}
                    step={100}
                    value={monthlyAccounts}
                    onChange={(e) => setMonthlyAccounts(Number(e.target.value))}
                    className="roi-slider"
                  />
                  <div
                    className="bts-mono bts-subtle"
                    style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.69rem' }}
                  >
                    <span>100</span>
                    <span>5,000</span>
                    <span>10,000</span>
                  </div>
                </div>

                <div className="roi-field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                    <label htmlFor="roi-seats" style={{ fontWeight: 500, color: 'var(--bts-ink-primary)' }}>
                      Team seats
                    </label>
                    <span className="bts-mono bts-num" style={{ color: 'var(--bts-signal-bright)', fontWeight: 600 }}>
                      {seats} {seats === 1 ? 'seat' : 'seats'}
                    </span>
                  </div>
                  <input
                    id="roi-seats"
                    type="range"
                    min={1}
                    max={10}
                    step={1}
                    value={seats}
                    onChange={(e) => setSeats(Number(e.target.value))}
                    className="roi-slider"
                  />
                  <div
                    className="bts-mono bts-subtle"
                    style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.69rem' }}
                  >
                    <span>1 seat</span>
                    <span>5 seats</span>
                    <span>10 seats</span>
                  </div>
                </div>

                <div className="roi-field">
                  <label
                    id="roi-compare-label"
                    style={{ fontWeight: 500, color: 'var(--bts-ink-primary)' }}
                  >
                    Compare against
                  </label>
                  <GlassSelect
                    options={incumbentOptions}
                    value={incumbentId}
                    onChange={(val) => setIncumbentId(val as IncumbentId)}
                    ariaLabelledBy="roi-compare-label"
                    fullWidth={true}
                  />
                  {seats > selectedIncumbent.includedSeats && (
                    <span className="bts-mono" style={{ fontSize: '0.7rem', color: 'var(--bts-status-warn)' }}>
                      Note: {selectedIncumbent.limitNote}
                    </span>
                  )}
                </div>
              </div>

              <div className="roi-ledger" aria-live="polite">
                <div className="roi-stat">
                  <span className="bts-mono bts-subtle" style={{ fontSize: '0.7rem' }}>
                    INCUMBENT ANNUAL LIST COST
                  </span>
                  <div className="roi-stat-val bts-num">
                    {formatUsd(selectedIncumbent.annualUsd)}
                    <span className="bts-muted" style={{ fontSize: '0.8125rem', fontWeight: 400 }}>
                      /yr
                    </span>
                  </div>
                  <span style={{ fontSize: '0.78rem', color: 'var(--bts-ink-muted)', lineHeight: 1.45 }}>
                    {selectedIncumbent.label} × 12 months
                  </span>
                </div>

                <div className="roi-stat">
                  <span className="bts-mono bts-subtle" style={{ fontSize: '0.7rem' }}>
                    BULKTECHSTACK EST. ANNUAL COST
                  </span>
                  <div className="roi-stat-val bts-num">
                    {formatUsd(btsEstimate.annualUsd)}
                    <span className="bts-muted" style={{ fontSize: '0.8125rem', fontWeight: 400 }}>
                      /yr
                    </span>
                  </div>
                  <span style={{ fontSize: '0.78rem', color: 'var(--bts-ink-secondary)', lineHeight: 1.45 }}>
                    {btsEstimate.tierName}
                    {btsEstimate.isPreLaunch ? ' · Pre-launch planned tier' : ' · Live today'}
                  </span>
                  <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem', lineHeight: 1.4 }}>
                    {btsEstimate.detailLine}
                  </span>
                </div>

                <div className="roi-stat">
                  <span className="bts-mono bts-subtle" style={{ fontSize: '0.7rem' }}>
                    ESTIMATED ANNUAL DIFFERENCE
                  </span>
                  <div
                    className={`roi-stat-val bts-num ${annualDifference > 0 ? 'is-savings' : ''}`}
                  >
                    {formatUsd(annualDifference)}
                    <span className="bts-muted" style={{ fontSize: '0.8125rem', fontWeight: 400 }}>
                      /yr
                    </span>
                  </div>
                  <span style={{ fontSize: '0.78rem', color: 'var(--bts-ink-muted)', lineHeight: 1.45 }}>
                    {annualDifference > 0
                      ? `${Math.round((annualDifference / selectedIncumbent.annualUsd) * 100)}% lower annual list spend`
                      : 'Comparable annual list spend at this volume'}
                  </span>
                </div>
              </div>
            </div>

            <p className="roi-footnote">
              Published public list pricing as of Dec 2026 (BuiltWith Basic $295/mo, Pro $495/mo;
              Wappalyzer Pro $2,400/yr ($200/mo billed annually), Business $450/mo; WhatRuns
              Enterprise up to $999/mo (free single-tab Chrome extension has no bulk CSV);
              RunsOnWhat Starter $199/mo; TechnologyChecker.io Pro $89/mo; BulkTechStack Free up
              to 10 unique domains/batch, CSV Pack $29 once for 5 × 250 unique domains with no
              monthly fee; planned Pro $49/mo or $490/yr, Agency $99/mo or $990/yr). BulkTechStack
              Free and the $29 CSV Pack are live today; Pro and Agency subscriptions are planned
              and not yet available for checkout.
            </p>
          </div>
        </div>
      </section>

      {/* Honest "When to choose them instead" Band */}
      <section className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <div style={{ marginBottom: '16px' }}>
            <h2 className="bts-display" style={{ margin: 0, fontSize: '1.5rem' }}>
              When to choose a server-side crawler instead
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: '0.875rem', color: 'var(--bts-ink-muted)' }}>
              Public DNS solves live back-office verification and private CSV enrichment. Other
              tools remain the right choice for four distinct workflows:
            </p>
          </div>

          <div className="cmp-choose-band">
            <div className="cmp-choose-grid">
              {WHEN_TO_CHOOSE_THEM.map((item) => (
                <article key={item.title} className="cmp-choose-item">
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </article>
              ))}
            </div>

            <div
              style={{
                padding: '16px 18px',
                borderTop: 'var(--bd)',
                background: 'var(--bts-bg-elevated)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', color: 'var(--bts-ink-secondary)' }}>
                <Check size={15} style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }} aria-hidden="true" />
                <span>
                  Need live DNS truth, RFC 7208 SPF audits, and lossless CRM CSV enrichment today?
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button
                  type="button"
                  className="bts-btn bts-btn-primary"
                  onClick={() => onNavigate('/')}
                >
                  <ExternalLink size={14} aria-hidden="true" />
                  Launch Live Observatory
                </button>
                <button
                  type="button"
                  className="bts-btn bts-btn-secondary"
                  data-shipsite-sample=""
                  onClick={handleRunDemoBatch}
                >
                  Run 5-account X-Ray batch
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
