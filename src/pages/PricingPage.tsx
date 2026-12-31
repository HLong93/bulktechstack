import { useBilling, checkout, readPlan } from '../billing';
import { observeOffer, useFunnel } from '../analytics/funnel';
import {
  clearCheckoutFlow,
  eligibleForMeasurement,
  getOfferEntrySource,
  recordAuthRequired,
  recordCheckoutError,
  recordCtaClick,
  recordFreeTrialOpen,
  recordPaywallShown,
  type OfferEventContext,
} from '../analytics/measurement';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, Download, ExternalLink, ShieldCheck } from 'lucide-react';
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
    free: 'Up to 10',
    pack: 'Up to 250 unique / batch',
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
    pack: 'Waffo receipt',
    pro: 'GST/VAT invoice + priority',
    agency: 'Consolidated billing + Slack',
  },
];

const BILLING_FAQS: ReadonlyArray<{ q: string; a: string }> = [
  {
    q: 'How does CSV Pack billing work?',
    a: 'The CSV Pack is a one-time $29 purchase for five batches. Sign in with Google before payment. Use the same Google account to restore your credits. Subscription plans are not yet available.',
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

function isElementHalfVisible(el: HTMLElement | null): boolean {
  if (!el || typeof window === 'undefined') return false;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const vw = window.innerWidth || document.documentElement.clientWidth;
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const xOverlap = Math.max(0, Math.min(rect.right, vw) - Math.max(rect.left, 0));
  const yOverlap = Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0));
  return (xOverlap * yOverlap) / (rect.width * rect.height) >= 0.5;
}

export function PricingPage({ onNavigate, onLoadSampleCsv }: PricingPageProps) {
  // The lazy chunk may arrive after the router's initial hash scroll.
  useEffect(() => {
    if (window.location.hash === '#csv-pack') document.getElementById('csv-pack')?.scrollIntoView();
  }, []);
  const billing = useBilling();
  const available = billing.phase === 'loaded' && billing.ready && billing.products.includes('csv');
  const pending = billing.returning || billing.opening;
  const funnel = useFunnel('page');
  const offer = useRef<HTMLDivElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const cardVisibleRef = useRef(false);
  const clickingRef = useRef(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [retryingBilling, setRetryingBilling] = useState(false);

  const entrySource = useMemo(() => getOfferEntrySource(), []);
  const packContext = useMemo<OfferEventContext>(
    () => ({
      surface: 'pricing_csv_pack',
      moment: 'page',
      offer_id: 'csv',
      variant: 'bts_pack_units_v1',
      source: entrySource,
      path: '/pricing/',
    }),
    [entrySource],
  );

  const emitPaywallShown = useCallback(() => {
    recordPaywallShown(packContext);
    funnel.impression('page');
  }, [funnel, packContext]);

  useEffect(() => {
    if (!available || pending || billing.credits > 0 || !offer.current || !action.current) {
      cardVisibleRef.current = false;
      return;
    }
    return observeOffer(offer.current, action.current, emitPaywallShown, {
      checkPermitted: eligibleForMeasurement,
      onVisibilityChange: (visible) => {
        cardVisibleRef.current = visible;
      },
    });
  }, [available, pending, billing.credits, emitPaywallShown]);

  useEffect(() => {
    const resetClickLock = () => {
      clickingRef.current = false;
    };
    window.addEventListener('pageshow', resetClickLock);
    return () => window.removeEventListener('pageshow', resetClickLock);
  }, []);

  const buyPack = () => {
    if (!available || pending || clickingRef.current) return;
    if (
      billing.credits > 0 &&
      !window.confirm(`You have ${billing.credits} credits left. Buy another 5 for $29?`)
    ) {
      return;
    }
    clickingRef.current = true;
    setCheckoutError(null);
    if (!billing.credits) {
      if (
        cardVisibleRef.current ||
        (isElementHalfVisible(offer.current) && isElementHalfVisible(action.current))
      ) {
        emitPaywallShown();
      }
      recordCtaClick(packContext);
      funnel.buy();
    } else {
      // Top-up purchases do not emit a paywall CTA click; clear any stale tab flow.
      clearCheckoutFlow();
    }
    const needsAuth = !billing.account;
    void checkout('csv', undefined, { silent: true }).then((result) => {
      if (result.ok) {
        if (needsAuth) recordAuthRequired(packContext, 'google_signin_required');
        return;
      }
      clickingRef.current = false;
      if (result.reason !== 'busy') {
        const mappedReason =
          result.reason === 'unavailable' ? 'checkout_unavailable' : result.reason;
        recordCheckoutError(packContext, mappedReason);
        setCheckoutError(
          result.message ?? 'Could not open checkout. Try again or use free 10-domain scans.',
        );
      }
    });
  };

  const handleRetryBilling = () => {
    if (retryingBilling) return;
    setRetryingBilling(true);
    setCheckoutError(null);
    void readPlan()
      .catch(() => {
        recordCheckoutError(packContext, 'plan_unavailable');
        setCheckoutError('Checkout is still unavailable. Free 10-domain scans still work.');
      })
      .finally(() => setRetryingBilling(false));
  };

  const handleFreeTrialOpen = (event: React.MouseEvent<HTMLAnchorElement>) => {
    recordFreeTrialOpen(packContext);
    go(event, '/csv-tech-stack-checker/');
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
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') {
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
              <h1 className="bts-page-title">Scan 10 for free. Pay once for larger batches.</h1>
              <p className="bts-page-lead">
                Both options include all <span className="bts-num">{TOTAL_CHECK_COUNT}</span> live DNS
                checks and lossless CSV export. Uploaded files stay in browser memory.
              </p>
            </div>

            <a href="/api/pay/account" className="bts-btn bts-btn-secondary bts-btn-sm pricing-restore-link">
              Restore purchases with Google
            </a>
          </div>
        </div>
      </section>

      <section className="bts-section pricing-options">
        <div className="bts-container-wide">
          <div className="pricing-ledger">
            <article id="csv-pack" className="pricing-live-plate pack-card" aria-label="CSV Pack">
              <div>
                <div className="pricing-band-label is-live">
                  <span>One-time pack</span>
                  <span className="bts-mono">USD before tax</span>
                </div>

                <div className="pricing-tier-col pack-body">
                  <div ref={offer} className="pack-offer">
                    <div className="pack-head">
                      <h2 className="bts-display pack-title">CSV Pack — $29 once</h2>
                      {billing.credits > 0 && (
                        <span className="bts-badge bts-badge-signal bts-mono bts-num">
                          {billing.credits} {billing.credits === 1 ? 'batch' : 'batches'} left
                        </span>
                      )}
                    </div>

                    <p className="pack-units bts-num">
                      5 batches · up to 250 unique domains per batch
                    </p>

                    <p className="pack-lead">
                      Check each domain once. Match results back to your original rows.
                    </p>

                    {billing.credits > 0 && (
                      <div className="pack-owned-banner" role="status">
                        <span>
                          You already have <strong className="bts-num">{billing.credits}</strong>{' '}
                          paid {billing.credits === 1 ? 'batch credit' : 'batch credits'} ready to
                          use.
                        </span>
                        <a
                          href="/csv-tech-stack-checker/"
                          onClick={(e) => go(e, '/csv-tech-stack-checker/')}
                          className="bts-btn bts-btn-secondary bts-btn-sm"
                        >
                          Open CSV Studio
                        </a>
                      </div>
                    )}

                    <div className="pack-actions">
                      {available ? (
                        <button
                          ref={action}
                          type="button"
                          className="bts-btn bts-btn-primary pack-buy"
                          disabled={pending}
                          aria-busy={pending || undefined}
                          onClick={buyPack}
                        >
                          {billing.opening
                            ? 'Opening checkout…'
                            : billing.returning
                              ? 'Checking payment…'
                              : billing.credits > 0
                                ? 'Buy 5 more batches — $29'
                                : 'Continue with CSV Pack — $29'}
                        </button>
                      ) : (
                        <div role="status" className="pack-unavailable">
                          <span>
                            {billing.phase === 'loading' || retryingBilling
                              ? 'Checking checkout availability…'
                              : 'Checkout is temporarily unavailable. Free scans still work.'}
                          </span>
                          {billing.phase === 'failed' && (
                            <button
                              type="button"
                              className="bts-btn bts-btn-secondary bts-btn-sm"
                              disabled={retryingBilling}
                              onClick={handleRetryBilling}
                            >
                              {retryingBilling ? 'Checking…' : 'Retry'}
                            </button>
                          )}
                        </div>
                      )}

                      {checkoutError && (
                        <div role="alert" className="bts-alert bts-alert-error pack-checkout-error">
                          <AlertTriangle
                            size={15}
                            style={{ flexShrink: 0, marginTop: '2px' }}
                            aria-hidden="true"
                          />
                          <span>{checkoutError}</span>
                        </div>
                      )}

                      <p className="pack-trust">
                        <ShieldCheck size={14} aria-hidden="true" />
                        <span>
                          {billing.account
                            ? 'No monthly fee.'
                            : 'Sign in with Google before payment. No monthly fee.'}
                        </span>
                      </p>

                      <a
                        href="/csv-tech-stack-checker/"
                        onClick={handleFreeTrialOpen}
                        className="bts-btn bts-btn-ghost pack-free-link"
                      >
                        Try up to 10 unique domains free
                      </a>
                    </div>
                  </div>

                  <ul className="pricing-features">
                    {[
                      `All ${TOTAL_VENDOR_COUNT} vendor checks + RFC 7208 SPF & DMARC`,
                      'Preserves custom CSV columns & UTF-8 BOM export',
                      'Runs locally via browser DoH — zero server storage',
                      'Unused credits never expire · stopped or failed batches use zero credits',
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
                <strong>Expensing this for work?</strong> Save your Waffo receipt for reimbursement.
                If you need a tax invoice,{' '}
                <a href="/contact/" onClick={(e) => go(e, '/contact/')}>
                  ask us before buying
                </a>
                .
              </p>
            </article>

            <article className="pricing-live-plate pricing-free-plate" aria-label="Free Observatory tier">
              <div>
                <div className="pricing-band-label">
                  <span>Live now</span>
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
                      Full live scanner, topology graph, forensic inspector, and CSV studio.
                    </p>
                  </div>

                  <div>
                    <div className="pricing-price">$0</div>
                    <div className="bts-mono bts-subtle" style={{ fontSize: '0.75rem', marginTop: '4px' }}>
                      No account · runs locally via DoH
                    </div>
                  </div>

                  <ul className="pricing-features">
                    {[
                      `All ${TOTAL_VENDOR_COUNT} vendors + SPF & DMARC`,
                      'Up to 10 unique domains per batch',
                      'Custom CSV column & dup-ID preservation',
                      'UTF-8 BOM CSV & Plate PNG export',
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

              <div className="pricing-free-foot">
                <a
                  href="/"
                  onClick={(e) => go(e, '/')}
                  className="bts-btn bts-btn-secondary"
                  style={{ width: '100%' }}
                >
                  Open Free Observatory
                </a>
              </div>
            </article>

            <div className="pricing-upcoming-shell" aria-label="Upcoming territory tiers">
              <div className="pricing-band-label">
                <span>Planned subscriptions · Not for sale</span>
                <div className="bts-segmented" role="tablist" aria-label="Planned subscription billing interval" onKeyDown={handleCycleKeyDown}>
                  {(['monthly', 'yearly'] as const).map(interval => (
                    <button key={interval} ref={interval === 'monthly' ? monthlyRef : yearlyRef} type="button"
                      role="tab" aria-selected={cycle === interval} tabIndex={cycle === interval ? 0 : -1}
                      className={`bts-segmented-btn ${cycle === interval ? 'is-active' : ''}`}
                      onClick={() => setCycle(interval)}>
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
                  <th style={{ minWidth: '240px' }}>Capability</th>
                  <th>Free ($0)</th>
                  <th>CSV Pack ($29 once)</th>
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
                    <td>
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
