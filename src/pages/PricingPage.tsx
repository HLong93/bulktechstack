import { useBilling, checkout } from '../billing';
import { useOffer } from '../analytics/funnel';
import React, { useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Lock, ShieldCheck } from 'lucide-react';
import { sampleAccountsCsv, triggerCsvDownload } from '../engine/csvParser';
import { TOTAL_CHECK_COUNT, TOTAL_VENDOR_COUNT } from '../engine/vendorCatalog';

export interface PricingPageProps {
  onNavigate: (path: string) => void;
  onLoadSampleCsv?: () => void;
}

type BillingCycle = 'monthly' | 'yearly';

interface MatrixRow {
  feature: string;
  free: string | boolean;
  pack: string | boolean;
  pro: string | boolean;
  agency: string | boolean;
}

const COMPARISON_ROWS: readonly MatrixRow[] = [
  {
    feature: 'Domains per browser batch',
    free: 'Up to 10 unique',
    pack: 'Up to 250 unique / batch (×5)',
    pro: 'Up to 1,000 / run',
    agency: 'Up to 5,000 / run',
  },
  {
    feature: 'Vendor & auth checks',
    free: `${TOTAL_VENDOR_COUNT} + SPF/DMARC`,
    pack: `${TOTAL_VENDOR_COUNT} + SPF/DMARC`,
    pro: `${TOTAL_VENDOR_COUNT} + SPF/DMARC`,
    agency: `${TOTAL_VENDOR_COUNT} + SPF/DMARC`,
  },
  {
    feature: 'Duplicate-host lookup dedupe',
    free: true,
    pack: true,
    pro: true,
    agency: true,
  },
  {
    feature: 'Custom CSV column preservation',
    free: true,
    pack: true,
    pro: true,
    agency: true,
  },
  {
    feature: 'UTF-8 BOM-safe CSV export',
    free: true,
    pack: true,
    pro: true,
    agency: true,
  },
  {
    feature: 'Account Brief PNG (16:9 & 9:16)',
    free: 'Watermark-free',
    pack: 'Watermark-free',
    pro: 'Batch & QBR presets',
    agency: 'White-label header',
  },
  {
    feature: 'Hedged DoH dual-resolver failover',
    free: true,
    pack: true,
    pro: true,
    agency: true,
  },
  {
    feature: 'Zero server domain storage',
    free: true,
    pack: true,
    pro: true,
    agency: true,
  },
  {
    feature: 'DNS record coverage & RFC 7208 SPF audit',
    free: 'MX, TXT, NS, CNAME, CAA, _dmarc + SUB',
    pack: 'MX, TXT, NS, CNAME, CAA, _dmarc + SUB',
    pro: 'MX, TXT, NS, CNAME, CAA, _dmarc + SUB',
    agency: 'MX, TXT, NS, CNAME, CAA, _dmarc + SUB',
  },
  {
    feature: 'ICP Playbooks & Clay / Claude AI Bridge',
    free: true,
    pack: true,
    pro: true,
    agency: true,
  },
  {
    feature: 'Anti-flake Watchlist (local drift)',
    free: 'Up to 50 local hosts',
    pack: 'Up to 50 local hosts',
    pro: 'Unlimited + scheduled',
    agency: 'Unlimited + client folders',
  },
  {
    feature: 'Saved batch snapshots (local)',
    free: 'Up to 15 local',
    pack: 'Up to 15 local',
    pro: 'Unlimited history',
    agency: 'Unlimited + folders',
  },
  {
    feature: 'Scheduled re-check reminders',
    free: false,
    pack: false,
    pro: true,
    agency: true,
  },
  {
    feature: 'Client workspaces & seats',
    free: '1 seat',
    pack: '1 seat',
    pro: 'Up to 3 seats',
    agency: 'Up to 10 seats',
  },
  {
    feature: 'Commercial invoices & support',
    free: 'Self-serve docs',
    pack: 'Waffo receipt + A4 sheet',
    pro: 'GST/VAT invoice + priority',
    agency: 'Consolidated billing + Slack',
  },
];

const BILLING_FAQS: ReadonlyArray<{ q: string; a: string }> = [
  {
    q: 'How does CSV Pack billing work?',
    a: 'The CSV Pack is a one-time $29 purchase for five batches of up to 250 unique domains each (1,250 unique hosts total). Free 10-domain scans require zero login; you sign in with Google before payment so the same account can restore credits across browsers.',
  },
  {
    q: 'Do CSV Pack credits expire?',
    a: 'No. The $29 one-time CSV Pack is built for occasional enrichment sweeps — quarterly QBR lists, conference CSVs, or SDR territory refreshes. Unused batch credits roll forward with no expiration date. A confirmed paid batch uses one credit only when it finishes with more than 10 usable results. Stopped or failed batches use zero credits.',
  },
  {
    q: 'Can I receive a formal PDF invoice or expense sheet for reimbursement?',
    a: 'Keep your Waffo receipt for accounting and generate a private A4 reimbursement attachment locally at /invoice/. If your procurement team requires a specific tax invoice format, contact hello@bulktechstack.com before purchasing.',
  },
  {
    q: 'How do monthly and yearly renewals and cancellations work?',
    a: 'CSV Pack is a one-time purchase with zero auto-renewal and no monthly fee. Pro and Agency subscriptions are planned and are not available for checkout.',
  },
  {
    q: 'What if a paid delivery fails or fails to activate?',
    a: 'Any duplicate charge, billing error, or undelivered paid pack that cannot be provisioned promptly qualifies for a full refund back to the original payment method. See the Refund Policy for exact processing details.',
  },
  {
    q: 'Does upgrading change how DNS records or privacy are handled?',
    a: 'No. Every tier runs the exact same browser-local RFC 8484 DoH engine against dns.google and cloudflare-dns.com. Uploaded CSV files, Account IDs, and enriched exports remain strictly in browser memory with zero server domain storage.',
  },
];

const PRIVACY_SPECS: ReadonlyArray<{ label: string; value: string }> = [
  { label: 'Account required (Free)', value: 'Zero login' },
  { label: 'CSV rows & Account IDs', value: 'Browser RAM only' },
  { label: 'DNS transport', value: 'Direct DoH (Google + 1.1.1.1)' },
  { label: 'Server list retention', value: '0 rows stored' },
];

function fallbackCopyText(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function MatrixCell({ value }: { value: string | boolean }) {
  if (typeof value === 'boolean') {
    return value ? (
      <>
        <span className="pricing-dot-yes" aria-hidden="true">
          ●
        </span>
        <span className="bts-sr-only">Included</span>
      </>
    ) : (
      <>
        <span className="pricing-dot-no" aria-hidden="true">
          —
        </span>
        <span className="bts-sr-only">Not included</span>
      </>
    );
  }
  return <span style={{ color: 'var(--bts-ink-secondary)', fontSize: '0.8125rem' }}>{value}</span>;
}

export function PricingPage({ onNavigate, onLoadSampleCsv }: PricingPageProps) {
  // The lazy chunk may arrive after the router's initial hash scroll.
  React.useEffect(() => {
    if (window.location.hash === '#csv-pack') {
      document.getElementById('csv-pack')?.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }, []);
  const billing = useBilling();
  const available = billing.phase === 'loaded' && billing.ready && billing.products.includes('csv');
  const pending = billing.returning || billing.opening;
  const { offer, action, funnel } = useOffer('page', available && !pending && billing.credits === 0);
  const buyPack = () => {
    if (!available || pending) return;
    if (
      billing.credits > 0 &&
      !window.confirm(`You have ${billing.credits} credits left. Buy another 5 for $29?`)
    ) {
      return;
    }
    if (!billing.credits) funnel.buy();
    void checkout('csv');
  };
  const [cycle, setCycle] = useState<BillingCycle>('yearly');
  const [copiedCsv, setCopiedCsv] = useState(false);
  const monthlyRef = useRef<HTMLButtonElement>(null);
  const yearlyRef = useRef<HTMLButtonElement>(null);

  const sampleCsv = useMemo(() => sampleAccountsCsv(), []);

  const proPrice = cycle === 'yearly' ? '$40.83' : '$49';
  const proSub = cycle === 'yearly' ? '$490 billed yearly' : 'billed monthly · cancel anytime';
  const agencyPrice = cycle === 'yearly' ? '$82.50' : '$99';
  const agencySub = cycle === 'yearly' ? '$990 billed yearly' : 'billed monthly · cancel anytime';

  const handleCycleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'Home' ||
      event.key === 'End'
    ) {
      event.preventDefault();
      const next: BillingCycle =
        event.key === 'Home'
          ? 'monthly'
          : event.key === 'End'
            ? 'yearly'
            : cycle === 'monthly'
              ? 'yearly'
              : 'monthly';
      setCycle(next);
      (next === 'monthly' ? monthlyRef.current : yearlyRef.current)?.focus();
    }
  };

  const handleCopyCsv = async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(sampleCsv);
      ok = true;
    } catch {
      ok = fallbackCopyText(sampleCsv);
    }
    if (ok) {
      setCopiedCsv(true);
      window.setTimeout(() => setCopiedCsv(false), 1800);
    }
  };

  const handleDownloadCsv = () => {
    triggerCsvDownload(`\uFEFF${sampleCsv}`, 'accounts-sample.csv');
  };

  const handleOpenStudio = () => {
    onLoadSampleCsv?.();
    onNavigate('/csv-tech-stack-checker/');
  };

  const go = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="pricing-root">
      <section className="bts-page-head">
        <div className="bts-container-wide">
          <div className="pricing-head-row">
            <div>
              <h1 className="bts-page-title">
                Pay $29 once for territory CSVs. Skip $295/mo crawler contracts.
              </h1>
              <p className="bts-page-lead">
                Run all <span className="bts-num">{TOTAL_VENDOR_COUNT}</span> B2B vendor
                fingerprints plus RFC 7208 SPF and DMARC checks (<span className="bts-num">{TOTAL_CHECK_COUNT}</span>{' '}
                live DNS signals) directly in your browser. Zero login for 10-host batches, zero
                server storage of your account lists.
              </p>
            </div>

            <div className="pricing-head-actions">
              <a
                href="/api/pay/account"
                className="bts-btn bts-btn-secondary bts-btn-sm pricing-restore-link"
              >
                Restore purchases with Google
              </a>
              <span className="bts-mono pricing-head-note">
                Free 10-domain scans require zero login
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="bts-section pricing-options">
        <div className="bts-container-wide">
          {/* Swiss Proportional Cost-Scale Ledger */}
          <div className="tariff-ledger" aria-label="B2B pricing benchmark against recurring crawler tools">
            <div className="tariff-ledger-grid">
              <div className="tariff-scale-pane">
                <div className="tariff-pane-head">
                  <span>First-month territory enrichment outlay</span>
                  <span className="bts-badge bts-badge-signal bts-mono">10× lower outlay</span>
                </div>

                <div className="tariff-scale-rows">
                  <div className="tariff-bar-row is-bts">
                    <div className="tariff-bar-top">
                      <span className="tariff-bar-title">BulkTechStack CSV Pack</span>
                      <span className="tariff-bar-val bts-num">
                        $29 <small className="bts-mono">once</small>
                      </span>
                    </div>
                    <div className="tariff-bar-track" aria-hidden="true">
                      <div className="tariff-bar-fill is-bts" style={{ ['--ratio' as string]: '0.0983' }} />
                    </div>
                    <p className="tariff-bar-sub">
                      5 large batches of up to 250 unique domains each (1,250 unique hosts total,
                      about $0.023 per domain). Zero monthly fee and unused credits never expire.
                    </p>
                  </div>

                  <div className="tariff-bar-row">
                    <div className="tariff-bar-top">
                      <span className="tariff-bar-title">BuiltWith Basic (published list)</span>
                      <span className="tariff-bar-val bts-num">
                        $295 <small className="bts-mono">/mo ($3,540/yr)</small>
                      </span>
                    </div>
                    <div className="tariff-bar-track" aria-hidden="true">
                      <div className="tariff-bar-fill is-ref" style={{ ['--ratio' as string]: '1' }} />
                    </div>
                    <p className="tariff-bar-sub">
                      Recurring monthly subscription built for reverse website script discovery and
                      server-crawled technology reports.
                    </p>
                  </div>
                </div>
              </div>

              <div className="tariff-spec-pane">
                <div className="tariff-pane-head">
                  <span>Signal &amp; privacy boundary</span>
                  <span>RFC 8484 DoH</span>
                </div>
                <dl className="tariff-spec-list">
                  <div>
                    <dt>B2B vendor fingerprints</dt>
                    <dd className="bts-mono bts-num">{TOTAL_VENDOR_COUNT} + SPF/DMARC</dd>
                  </div>
                  <div>
                    <dt>Free test access</dt>
                    <dd className="bts-mono">Zero login (10 hosts)</dd>
                  </div>
                  <div>
                    <dt>Server list retention</dt>
                    <dd className="bts-mono bts-num">0 rows stored</dd>
                  </div>
                </dl>
                <p className="tariff-spec-note">
                  Catch back-office AI, IAM, security, and mail stacks browser extensions miss while
                  CRM Account IDs stay in local browser RAM.
                </p>
              </div>
            </div>

            <div className="tariff-ledger-foot">
              <span>USD list rates checked Dec 30, 2026. BuiltWith and BulkTechStack serve different workflows.</span>
              <a href="/vs-builtwith/" onClick={(e) => go(e, '/vs-builtwith/')}>
                Read the factual BulkTechStack vs BuiltWith breakdown
              </a>
            </div>
          </div>

          <div className="pricing-ledger">
            <article id="csv-pack" className="pricing-live-plate pack-card" aria-label="CSV Pack">
              <div>
                <div className="pricing-band-label is-live">
                  <span>One-time buyout, zero subscription</span>
                  <span className="bts-num">5 × 250 unique hosts (1,250 total)</span>
                </div>

                <div className="pricing-tier-col pack-body">
                  <div ref={offer} className="pack-offer">
                    <div className="pack-head">
                      <div>
                        <h2 className="bts-display">CSV Pack</h2>
                        <p className="pack-lead">
                          Prepaid territory credits for conference exports, QBR account sweeps, and
                          outbound SDR list qualification.
                        </p>
                      </div>
                      <span className="bts-badge bts-badge-signal bts-mono">$5.80 / batch</span>
                    </div>

                    <div className="pack-price-row">
                      <div className="pricing-price bts-num">$29</div>
                      <div className="pack-price-meta">
                        <span className="bts-mono">USD once, before tax (~2.3¢ per unique host)</span>
                        <span>No monthly fee. No auto-renewal. Unused credits never expire.</span>
                      </div>
                    </div>

                    <dl className="pack-specs" aria-label="CSV Pack specifications">
                      <div>
                        <dt>Batches</dt>
                        <dd className="bts-mono bts-num">5 credits</dd>
                      </div>
                      <div>
                        <dt>Per batch</dt>
                        <dd className="bts-mono bts-num">250 unique</dd>
                      </div>
                      <div>
                        <dt>Total capacity</dt>
                        <dd className="bts-mono bts-num">1,250 hosts</dd>
                      </div>
                      <div>
                        <dt>Fingerprints</dt>
                        <dd className="bts-mono bts-num">{TOTAL_VENDOR_COUNT} + 2 auth</dd>
                      </div>
                    </dl>

                    <div className="pack-anchor-note">
                      <span>
                        Less than <strong>1/10th of a single month</strong> of BuiltWith Basic
                        ($295/mo) — pay once and spend batches across quarters.
                      </span>
                    </div>

                    {available ? (
                      <button
                        ref={action}
                        type="button"
                        className="bts-btn bts-btn-primary pack-buy"
                        disabled={pending}
                        onClick={buyPack}
                      >
                        {billing.opening
                          ? 'Opening checkout…'
                          : billing.returning
                            ? 'Checking payment…'
                            : billing.credits
                              ? 'Buy 5 more CSV batches ($29 once)'
                              : 'Buy CSV Pack ($29 once)'}
                      </button>
                    ) : (
                      <p role="status" className="pack-unavailable">
                        {billing.phase === 'loading'
                          ? 'Checking checkout availability…'
                          : 'Checkout is temporarily unavailable. Free scans still work.'}
                      </p>
                    )}

                    <p className="pack-trust">
                      <ShieldCheck size={14} aria-hidden="true" />
                      <span>
                        Sign in with Google before paying via Waffo so your credits stay recoverable
                        across browsers.
                      </span>
                    </p>
                  </div>

                  <ul className="pricing-features">
                    {[
                      `All ${TOTAL_VENDOR_COUNT} B2B vendor fingerprints (AI, IAM, Security, Cloud, CRM) + RFC 7208 SPF & DMARC`,
                      'Lossless CRM Account ID & custom-column rejoin — duplicate domains resolved once',
                      'Browser-local DoH execution — zero server storage of uploaded CSVs or outputs',
                      'Fair credit protection: stopped or failed batches consume zero credits',
                    ].map((line) => (
                      <li key={line}>
                        <Check
                          size={14}
                          style={{ color: 'var(--bts-signal-bright)', flexShrink: 0, marginTop: '3px' }}
                          aria-hidden="true"
                        />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <p className="pack-expense">
                <strong>Expensing this for work?</strong> Keep your Waffo receipt and create a
                local <a href="/invoice/">A4 reimbursement attachment</a>, or{' '}
                <a href="/contact/" onClick={(e) => go(e, '/contact/')}>
                  ask for a tax invoice before buying
                </a>
                .
              </p>
            </article>

            <article className="pricing-live-plate pricing-free-plate" aria-label="Free Observatory tier">
              <div>
                <div className="pricing-band-label">
                  <span>Live now, zero login</span>
                  <span>Browser-local DoH</span>
                </div>

                <div className="pricing-tier-col" style={{ borderRight: 0 }}>
                  <div>
                    <h2
                      className="bts-display"
                      style={{ margin: 0, fontSize: '1.375rem', fontWeight: 600 }}
                    >
                      Free Observatory
                    </h2>
                    <p style={{ margin: '6px 0 0', fontSize: '0.84rem', color: 'var(--bts-ink-muted)' }}>
                      Verify raw DNS wire receipts, duplicate-ID CSV rejoin, and ICP scoring before
                      spending a dollar.
                    </p>
                  </div>

                  <div>
                    <div className="pricing-price">$0</div>
                    <div className="bts-mono bts-subtle" style={{ fontSize: '0.75rem', marginTop: '4px' }}>
                      No account required, up to 10 unique domains per batch
                    </div>
                  </div>

                  <ul className="pricing-features">
                    {[
                      `Full ${TOTAL_VENDOR_COUNT} B2B vendor fingerprints + SPF & DMARC`,
                      'Up to 10 unique domains per browser batch',
                      'Custom CSV column & duplicate Account ID rejoin',
                      'UTF-8 BOM CSV, Clay JSON & watermark-free Plate PNG',
                    ].map((line) => (
                      <li key={line}>
                        <Check
                          size={14}
                          style={{ color: 'var(--bts-signal-bright)', flexShrink: 0, marginTop: '3px' }}
                          aria-hidden="true"
                        />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="pricing-privacy-box" aria-label="Zero-retention privacy specification">
                    <div className="pricing-privacy-head">
                      <Lock size={13} aria-hidden="true" />
                      <span>Zero-login &amp; zero-retention architecture</span>
                    </div>
                    <dl className="pricing-privacy-spec">
                      {PRIVACY_SPECS.map((item) => (
                        <div key={item.label}>
                          <dt>{item.label}</dt>
                          <dd className="bts-mono">{item.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>
              </div>

              <div className="pricing-free-foot">
                <a
                  href="/"
                  onClick={(e) => go(e, '/')}
                  className="bts-btn bts-btn-secondary"
                >
                  Open Free Observatory
                </a>
                <a
                  href="/csv-tech-stack-checker/"
                  onClick={(e) => go(e, '/csv-tech-stack-checker/')}
                  className="bts-btn bts-btn-signal"
                >
                  Test 10 hosts in CSV Studio
                </a>
              </div>
            </article>

            <div className="pricing-upcoming-shell" aria-label="Upcoming territory tiers">
              <div className="pricing-band-label">
                <span>Planned subscriptions · Not yet for sale</span>
                <div
                  className="bts-segmented"
                  role="tablist"
                  aria-label="Planned subscription billing interval"
                  onKeyDown={handleCycleKeyDown}
                >
                  {(['monthly', 'yearly'] as const).map((interval) => (
                    <button
                      key={interval}
                      ref={interval === 'monthly' ? monthlyRef : yearlyRef}
                      type="button"
                      role="tab"
                      aria-selected={cycle === interval}
                      tabIndex={cycle === interval ? 0 : -1}
                      className={`bts-segmented-btn ${cycle === interval ? 'is-active' : ''}`}
                      onClick={() => setCycle(interval)}
                    >
                      {interval === 'monthly' ? 'Monthly' : 'Yearly · 2 mo free'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="pricing-planned">
                <article className="pricing-tier-col">
                  <div>
                    <h3>Pro</h3>
                    <p style={{ margin: '4px 0 0', fontSize: '0.8125rem', color: 'var(--bts-ink-muted)' }}>
                      Recurring territory console for outbound SDR and RevOps teams.
                    </p>
                  </div>
                  <div>
                    <div className="pricing-price">
                      {proPrice}{' '}
                      <span className="bts-muted" style={{ fontSize: '0.8125rem', fontWeight: 400 }}>
                        /mo
                      </span>
                    </div>
                    <div className="bts-mono bts-subtle" style={{ fontSize: '0.72rem', marginTop: '4px' }}>
                      {proSub}
                    </div>
                  </div>
                  <ul className="pricing-features">
                    {[
                      'Up to 1,000 domains per run',
                      'Unlimited local scan history',
                      'Up to 3 team seats included',
                      'Tax/VAT invoice & priority email',
                    ].map((line) => (
                      <li key={line}>
                        <span className="pricing-dot-yes" aria-hidden="true">
                          ●
                        </span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </article>

                <article className="pricing-tier-col">
                  <div>
                    <h3>Agency</h3>
                    <p style={{ margin: '4px 0 0', fontSize: '0.8125rem', color: 'var(--bts-ink-muted)' }}>
                      Multi-client workspaces and white-label briefs for GTM agencies.
                    </p>
                  </div>
                  <div>
                    <div className="pricing-price">
                      {agencyPrice}{' '}
                      <span className="bts-muted" style={{ fontSize: '0.8125rem', fontWeight: 400 }}>
                        /mo
                      </span>
                    </div>
                    <div className="bts-mono bts-subtle" style={{ fontSize: '0.72rem', marginTop: '4px' }}>
                      {agencySub}
                    </div>
                  </div>
                  <ul className="pricing-features">
                    {[
                      'Up to 5,000 domains per run',
                      'Up to 10 seats & client folders',
                      'White-label Plate PNG headers',
                      'Consolidated billing & Slack line',
                    ].map((line) => (
                      <li key={line}>
                        <span className="pricing-dot-yes" aria-hidden="true">
                          ●
                        </span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              </div>

              <div className="pricing-waitlist-bar">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--bts-ink-primary)' }}>
                    Pro and Agency are planned
                  </span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--bts-ink-muted)' }}>
                    Receive a single notification when subscriptions open, or{' '}
                    <a href="/compare/#roi" onClick={(e) => go(e, '/compare/#roi')}>
                      compare annual spend vs BuiltWith, Wappalyzer &amp; RunsOnWhat
                    </a>
                    .
                  </span>
                </div>
                <a
                  href="/contact/?topic=launch"
                  onClick={(e) => go(e, '/contact/?topic=launch')}
                  className="bts-btn bts-btn-secondary"
                >
                  Request launch email
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Hairline Comparison Matrix */}
      <section className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <div style={{ marginBottom: '18px' }}>
            <h2 className="bts-display" style={{ margin: 0, fontSize: '1.5rem' }}>
              Capability matrix
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: '0.875rem', color: 'var(--bts-ink-muted)' }}>
              Every tier uses the same hedged DoH engine and browser-local privacy boundary.
            </p>
          </div>

          <div className="pricing-matrix-wrap">
            <table className="pricing-matrix" aria-label="Pricing tier capability matrix">
              <thead>
                <tr>
                  <th className="pricing-matrix-cap">Capability</th>
                  <th>Free ($0)</th>
                  <th className="is-bts">CSV Pack ($29)</th>
                  <th>Pro ({proPrice}/mo)</th>
                  <th>Agency ({agencyPrice}/mo)</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td>{row.feature}</td>
                    <td>
                      <MatrixCell value={row.free} />
                    </td>
                    <td className="is-bts">
                      <MatrixCell value={row.pack} />
                    </td>
                    <td>
                      <MatrixCell value={row.pro} />
                    </td>
                    <td>
                      <MatrixCell value={row.agency} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="pricing-matrix-hint">Swipe horizontally to inspect planned Pro and Agency tiers.</p>
        </div>
      </section>

      {/* Interactive Sample CSV Inspection */}
      <section className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <div
            style={{
              border: 'var(--bd)',
              background: 'var(--bts-bg-base)',
              padding: '20px 22px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div>
                <h2 className="bts-display" style={{ margin: 0, fontSize: '1.25rem' }}>
                  Inspect <span className="bts-mono">accounts-sample.csv</span>
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--bts-ink-muted)' }}>
                  Verify custom-column preservation and duplicate-host dedupe on a 4-row CRM export.
                </p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button
                  type="button"
                  data-shipsite-sample=""
                  onClick={handleCopyCsv}
                  className={`bts-btn bts-btn-secondary bts-btn-sm ${copiedCsv ? 'is-copied' : ''}`}
                >
                  {copiedCsv ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  {copiedCsv ? 'Copied CSV' : 'Copy CSV'}
                </button>
                <button
                  type="button"
                  data-shipsite-sample=""
                  onClick={handleDownloadCsv}
                  className="bts-btn bts-btn-secondary bts-btn-sm"
                >
                  <Download size={14} aria-hidden="true" />
                  Download .csv
                </button>
                <button
                  type="button"
                  data-shipsite-sample=""
                  onClick={handleOpenStudio}
                  className="bts-btn bts-btn-primary bts-btn-sm"
                >
                  <ExternalLink size={14} aria-hidden="true" />
                  Open in CSV Studio
                </button>
              </div>
            </div>

            <pre className="meth-wire-block">{sampleCsv}</pre>
          </div>
        </div>
      </section>

      {/* Hairline Editorial FAQ */}
      <section className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <h2 className="bts-display" style={{ margin: '0 0 20px', fontSize: '1.5rem' }}>
            Billing questions
          </h2>

          <div className="pricing-faq">
            {BILLING_FAQS.map((item) => (
              <article key={item.q} className="pricing-faq-item">
                <h3>{item.q}</h3>
                <p>{item.a}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
