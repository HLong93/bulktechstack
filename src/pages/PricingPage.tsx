import {useBilling, checkout, claimRecovery} from '../billing';
import { useOffer } from '../analytics/funnel';
import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, ExternalLink, ShieldCheck } from 'lucide-react';
import { sampleAccountsCsv, triggerCsvDownload } from '../engine/csvParser';
import { TOTAL_CHECK_COUNT } from '../engine/vendorCatalog';
import { FREE_ROWS, PACK_ROWS } from '../credits';
import type { IndustryDemoId } from '../engine/types';
import {
  ANNUAL_BENCHMARK_ROWS,
  BILLING_FAQS,
  COMPARISON_ROWS,
  FREE_HIGHLIGHTS,
  PACK_HIGHLIGHTS,
} from './pricingData';

export interface PricingPageProps {
  onNavigate: (path: string) => void;
  onLoadSampleCsv?: () => boolean | void;
  onLaunchIndustryDemo?: (demoId: IndustryDemoId) => void;
}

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

export function PricingPage({ onNavigate, onLoadSampleCsv, onLaunchIndustryDemo }: PricingPageProps) {
  // The lazy chunk may arrive after the router's initial hash scroll.
  React.useEffect(() => {
    if (window.location.hash === '#csv-pack') {
      document.getElementById('csv-pack')?.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'start' });
    }
  }, []);
  const billing = useBilling();
  const available = billing.phase === 'loaded' && billing.ready && billing.products.includes('csv');
  const pending = billing.returning || billing.opening;
  const [guestEmail, setGuestEmail] = useState('');
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreCode, setRestoreCode] = useState('');
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState<string | null>(null);
  const { offer, action, funnel } = useOffer('page', available && !pending && billing.credits === 0);
  const buyPack = () => {
    if (!available || pending) return;
    if (billing.credits > 0 && !window.confirm(`You have ${billing.credits} credits left. Buy another 5 for $29?`)) return;
    if (!billing.credits) funnel.buy();
    const email = !billing.account ? guestEmail.trim() : '';
    void checkout('csv', email ? { email } : undefined);
  };
  const handleRestoreCode = async (event: React.FormEvent) => {
    event.preventDefault();
    const code = restoreCode.trim();
    if (!code || restoreBusy) return;
    setRestoreBusy(true);
    setRestoreMsg(null);
    const result = await claimRecovery({ code });
    setRestoreBusy(false);
    if (result.ok) {
      setRestoreCode('');
      setRestoreMsg(`Restored ${result.credits ?? 0} CSV batch credit${result.credits === 1 ? '' : 's'} to this browser.`);
    } else {
      setRestoreMsg('Recovery code not found or no active credits remain for that purchase.');
    }
  };
  const [copiedCsv, setCopiedCsv] = useState(false);

  const sampleCsv = useMemo(() => sampleAccountsCsv(), []);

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
    if (onLoadSampleCsv) {
      const loaded = onLoadSampleCsv();
      if (loaded === false || loaded === true) return;
    }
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

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                className="bts-btn bts-btn-secondary bts-btn-sm"
                aria-expanded={restoreOpen}
                onClick={() => setRestoreOpen((open) => !open)}
              >
                Restore purchase
              </button>
              <a href="/api/pay/account" className="bts-btn bts-btn-secondary bts-btn-sm pricing-restore-link">
                Restore with Google
              </a>
            </div>
          </div>
          {restoreOpen && (
            <form
              onSubmit={handleRestoreCode}
              style={{
                marginTop: '14px',
                padding: '12px 14px',
                border: 'var(--bd)',
                background: 'var(--bts-bg-base)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <label htmlFor="bts-restore-code" style={{ fontSize: '0.84rem', color: 'var(--bts-ink-secondary)' }}>
                Recovery code
              </label>
              <input
                id="bts-restore-code"
                type="text"
                className="bts-input bts-mono"
                value={restoreCode}
                onChange={(e) => setRestoreCode(e.target.value)}
                placeholder="BTS-XXXX-XXXX-XXXX"
                autoComplete="off"
                style={{ width: '210px', maxWidth: '100%' }}
              />
              <button
                type="submit"
                className="bts-btn bts-btn-primary bts-btn-sm"
                disabled={restoreBusy || !restoreCode.trim()}
              >
                {restoreBusy ? 'Checking…' : 'Restore credits'}
              </button>
              <a href="/api/pay/account" style={{ fontSize: '0.8125rem', color: 'var(--bts-signal-bright)', textDecoration: 'underline' }}>
                Or restore with Google
              </a>
              {restoreMsg && (
                <p role="status" style={{ margin: 0, width: '100%', fontSize: '0.8125rem', color: 'var(--bts-ink-secondary)' }}>
                  {restoreMsg}
                </p>
              )}
            </form>
          )}
        </div>
      </section>

      <section className="bts-section pricing-options">
        <div className="bts-container-wide">
          <div className="pricing-ledger">
            <article id="csv-pack" className="pricing-live-plate pack-card" aria-label="CSV Pack">
              <div>
                <div className="pricing-band-label is-live">
                  <span>One-time pack · No subscription</span>
                  <span className="bts-num">5 × 250 unique hosts</span>
                </div>

                <div className="pricing-tier-col pack-body">
                  <div ref={offer} className="pack-offer">
                    <div className="pack-head">
                      <div>
                        <h2 className="bts-display">CSV Pack</h2>
                        <p className="pack-lead">
                          Prepaid enrichment credits for event exports, QBR lists, and territory sweeps.
                        </p>
                      </div>
                    </div>

                    <div className="pack-price-row">
                      <div className="pricing-price bts-num">$29</div>
                      <div className="pack-price-meta">
                        <span className="bts-mono">USD once, before tax · ~$0.023/host</span>
                        <span>No subscription or auto-renewal. Credits never expire.</span>
                      </div>
                    </div>

                    <dl className="pack-specs" aria-label="CSV Pack specifications">
                      <div>
                        <dt>Credits</dt>
                        <dd className="bts-mono bts-num">5 batches</dd>
                      </div>
                      <div>
                        <dt>Per batch</dt>
                        <dd className="bts-mono bts-num">{PACK_ROWS} hosts</dd>
                      </div>
                      <div>
                        <dt>Total cap</dt>
                        <dd className="bts-mono bts-num">1,250 hosts</dd>
                      </div>
                    </dl>

                    {available && !billing.account && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginBottom: '10px' }}>
                        <label
                          htmlFor="bts-guest-email"
                          style={{ fontSize: '0.78rem', color: 'var(--bts-ink-secondary)' }}
                        >
                          Optional backup email (for recovery link after payment)
                        </label>
                        <input
                          id="bts-guest-email"
                          type="email"
                          className="bts-input"
                          value={guestEmail}
                          onChange={(e) => setGuestEmail(e.target.value)}
                          placeholder="you@company.com"
                          autoComplete="email"
                          style={{ width: '100%' }}
                        />
                      </div>
                    )}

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
                              ? 'Buy 5 more batches · $29 once'
                              : 'Buy CSV Pack · $29 once'}
                      </button>
                    ) : (
                      <p role="status" className="pack-unavailable">
                        {billing.phase === 'loading'
                          ? 'Checking checkout availability…'
                          : 'Checkout is temporarily unavailable. Free scans still work.'}
                      </p>
                    )}

                    <p
                      className="pack-trust"
                      style={{
                        padding: '9px 11px',
                        border: 'var(--bds)',
                        borderLeft: '2px solid var(--bts-signal)',
                        background: 'var(--bts-bg-base)',
                        color: 'var(--bts-ink-secondary)',
                      }}
                    >
                      <span>
                        Keep your CSV file handy. Your CRM columns stay in this browser. Re-select
                        the file when you return.
                      </span>
                    </p>

                    <p className="pack-trust">
                      <ShieldCheck size={14} aria-hidden="true" />
                      <span>
                        No account required — pay directly via Waffo. Activates instantly in this
                        browser; optional email recovery link or Google restore available.
                      </span>
                    </p>
                  </div>

                  <ul className="pricing-features">
                    {PACK_HIGHLIGHTS.map((line) => (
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
                    {FREE_HIGHLIGHTS.map((line) => (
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
                {onLaunchIndustryDemo && (
                  <button
                    type="button"
                    data-shipsite-sample=""
                    className="bts-btn bts-btn-ghost bts-btn-sm"
                    style={{ width: '100%', marginTop: '6px' }}
                    onClick={() => onLaunchIndustryDemo('ai-saas-10')}
                  >
                    Try 10-domain AI SaaS demo first
                  </button>
                )}
              </div>
            </article>

            {/* Free vs CSV Pack Value & Time-Saved Anchor Strip */}
            <section
              className="pricing-anchor-strip"
              aria-label="Free tier versus CSV Pack time and batch comparison"
            >
              <div className="pricing-band-label">
                <span>Why teams pick 1 paid run over 25 free runs</span>
                <span className="bts-num">Free ≤ {FREE_ROWS} vs. CSV Pack 5 × {PACK_ROWS}</span>
              </div>
              <div className="pricing-anchor-grid">
                <div className="pricing-anchor-cell">
                  <span className="pricing-anchor-k">Batch throughput</span>
                  <div className="pricing-anchor-v bts-mono bts-num">25× per run</div>
                  <p className="pricing-anchor-note">
                    Free resolves up to {FREE_ROWS} unique domains per run. CSV Pack resolves up to{' '}
                    {PACK_ROWS} unique domains in 1 paid run.
                  </p>
                </div>
                <div className="pricing-anchor-cell">
                  <span className="pricing-anchor-k">{PACK_ROWS} unique domains</span>
                  <div className="pricing-anchor-v bts-mono bts-num">25 free runs vs. 1 paid run</div>
                  <p className="pricing-anchor-note">
                    Both tiers use 1 upload and 1 unified CSV export. CSV Pack finishes all{' '}
                    {PACK_ROWS} unique domains in 1 paid run instead of 25 free 10-domain runs.
                  </p>
                </div>
                <div className="pricing-anchor-cell">
                  <span className="pricing-anchor-k">Effective cost</span>
                  <div className="pricing-anchor-v bts-mono bts-num">~$0.023 / unique host</div>
                  <p className="pricing-anchor-note">
                    $29 covers 5 × {PACK_ROWS} = 1,250 unique domains total. Duplicate CRM rows
                    sharing a domain reuse 1 lookup at no extra cost.
                  </p>
                </div>
                <div className="pricing-anchor-cell">
                  <span className="pricing-anchor-k">Zero subscription lock-in</span>
                  <div className="pricing-anchor-v bts-mono">No expiry · 0-risk credits</div>
                  <p className="pricing-anchor-note">
                    Pay once before tax with no auto-renewal. Credits never expire, and stopped or
                    failed runs consume zero credits.
                  </p>
                </div>
              </div>
            </section>

            <div
              className="pricing-waitlist-bar"
              role="note"
              aria-label="Higher-volume plan waitlist"
              style={{
                gridColumn: '1 / -1',
                border: 'var(--bd)',
                background: 'var(--bts-bg-base)',
                padding: '12px 16px',
                gap: '8px 16px',
              }}
            >
              <p
                style={{
                  margin: 0,
                  fontSize: '0.84rem',
                  lineHeight: 1.5,
                  color: 'var(--bts-ink-secondary)',
                  minWidth: 0,
                  overflowWrap: 'anywhere',
                }}
              >
                <span>Need 1,000+ domains/run? </span>
                <a
                  href="/contact/?topic=launch"
                  onClick={(e) => go(e, '/contact/?topic=launch')}
                  style={{
                    color: 'var(--bts-signal-bright)',
                    fontWeight: 600,
                    textDecoration: 'underline',
                  }}
                >
                  Join waitlist
                </a>
                <span style={{ color: 'var(--bts-ink-muted)' }}>
                  {' '}
                  — Pro and Agency plans are not yet on sale.
                </span>
              </p>
              <a
                href="/compare/#roi"
                onClick={(e) => go(e, '/compare/#roi')}
                style={{
                  fontSize: '0.8125rem',
                  color: 'var(--bts-ink-muted)',
                  textDecoration: 'underline',
                  whiteSpace: 'normal',
                }}
              >
                Compare annual spend vs BuiltWith, Wappalyzer, WhatRuns &amp; RunsOnWhat
              </a>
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
            <table
              className="pricing-matrix"
              aria-label="Pricing tier capability matrix"
              style={{ minWidth: 0, width: '100%' }}
            >
              <thead>
                <tr>
                  <th style={{ width: '44%', whiteSpace: 'normal' }}>Capability</th>
                  <th style={{ width: '26%', whiteSpace: 'normal' }}>Free ($0)</th>
                  <th className="is-pack-col" style={{ width: '30%', whiteSpace: 'normal' }}>
                    CSV Pack ($29 once)
                  </th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td>{row.feature}</td>
                    <td>
                      <MatrixCell value={row.free} />
                    </td>
                    <td className="is-pack-col">
                      <MatrixCell value={row.pack} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Annual Competitor Spend Benchmark (strictly annual pricing — zero /mo substrings) */}
      <section
        className="bts-section bts-section-rule"
        aria-labelledby="pricing-annual-benchmark-heading"
      >
        <div className="bts-container-wide">
          <div style={{ marginBottom: '16px' }}>
            <h2
              id="pricing-annual-benchmark-heading"
              className="bts-display"
              style={{ margin: 0, fontSize: '1.5rem' }}
            >
              Annual competitor spend benchmark
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: '0.875rem', color: 'var(--bts-ink-muted)' }}>
              Public list ranges billed annually compared with a single $29 one-time CSV Pack.
            </p>
          </div>

          <div className="pricing-annual-compare" data-testid="pricing-annual-compare">
            <div className="pricing-annual-table-wrap">
              <table
                className="pricing-annual-table"
                aria-label="Annual competitor spend benchmark"
              >
                <thead>
                  <tr>
                    <th>Tool</th>
                    <th>Published annual spend</th>
                    <th>Primary scope</th>
                  </tr>
                </thead>
                <tbody>
                  {ANNUAL_BENCHMARK_ROWS.map((row) => (
                    <tr key={row.tool} className={row.highlight ? 'is-bts-row' : undefined}>
                      <td data-label="Tool">{row.tool}</td>
                      <td className="bts-mono bts-num" data-label="Published annual spend">
                        {row.annualSpend}
                      </td>
                      <td data-label="Primary scope">{row.scope}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pricing-annual-foot">
              <p className="cmp-trademark-note">
                Competitor names are trademarks of their respective owners; annual ranges reflect
                public list pricing verified Dec 2026.
              </p>
              <a
                href="/csv-tech-stack-checker/?demo=agency-120"
                onClick={(e) => go(e, '/csv-tech-stack-checker/?demo=agency-120')}
                className="bts-btn bts-btn-secondary bts-btn-sm"
                data-shipsite-sample=""
              >
                Preview 120-row sample
              </a>
            </div>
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
