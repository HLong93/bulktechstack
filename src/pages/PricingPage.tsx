import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Minus,
  ShieldCheck,
} from 'lucide-react';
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
    pack: 'Up to 250 / file',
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
    free: 'Watermarked-free',
    pack: 'Watermarked-free',
    pro: 'Batch & QBR presets',
    agency: 'White-label header',
  },
  {
    feature: 'DoH dual-resolver failover',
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
    feature: 'Saved batch snapshots (local)',
    free: 'Current session',
    pack: '5 pack credits',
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
    pack: 'Receipt + email',
    pro: 'GST/VAT invoice + priority',
    agency: 'Consolidated billing + Slack',
  },
];

const BILLING_FAQS: ReadonlyArray<{ q: string; a: string }> = [
  {
    q: 'When will paid plans open for checkout?',
    a: 'Self-serve checkout is paused while launch billing, tax invoices, and webhook fulfillment finish QA. You can run the Free Observatory and CSV Studio right now with no account, and request a single launch notice on the contact page.',
  },
  {
    q: 'Do CSV Pack credits expire?',
    a: 'No. The $29 one-time CSV Pack is designed for occasional enrichment sweeps—quarterly QBR lists, conference CSVs, or SDR territory refreshes. Unused batch credits roll forward with no expiration date.',
  },
  {
    q: 'Can I receive a formal PDF invoice for procurement?',
    a: 'Yes. Once checkout opens, every CSV Pack, Pro, and Agency receipt will include downloadable PDF invoices supporting company name, billing address, and tax or VAT ID fields.',
  },
  {
    q: 'How do monthly and yearly renewals and cancellations work?',
    a: 'Pro and Agency renew at the end of each billing interval unless canceled inside the billing portal beforehand. Yearly billing applies 2 months free (10 months charged for 12 months of access). Canceling stops future renewals while keeping access through the paid period.',
  },
  {
    q: 'What if a paid delivery fails or fails to activate?',
    a: 'Any duplicate charge, billing error, or undelivered paid pack that cannot be provisioned promptly qualifies for a full refund back to the original payment method. See the Refund Policy for exact processing details.',
  },
];

function MatrixCell({ value }: { value: string | boolean }) {
  if (typeof value === 'boolean') {
    return value ? (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          color: 'var(--bts-emerald-bright)',
          fontWeight: 500,
        }}
      >
        <Check size={15} aria-hidden="true" />
        <span className="bts-sr-only">Included</span>
      </span>
    ) : (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          color: 'var(--bts-ink-subtle)',
        }}
      >
        <Minus size={15} aria-hidden="true" />
        <span className="bts-sr-only">Not included</span>
      </span>
    );
  }
  return <span style={{ color: 'var(--bts-ink-secondary)', fontSize: '0.84375rem' }}>{value}</span>;
}

export function PricingPage({ onNavigate, onLoadSampleCsv }: PricingPageProps) {
  const [cycle, setCycle] = useState<BillingCycle>('yearly');
  const [copiedCsv, setCopiedCsv] = useState(false);
  const [openFaq, setOpenFaq] = useState<number>(0);

  const sampleCsv = useMemo(() => sampleAccountsCsv(), []);

  const proPrice = cycle === 'yearly' ? '$40.83' : '$49';
  const proSub = cycle === 'yearly' ? 'per mo eq. · $490 billed yearly' : 'per month · cancel anytime';
  const agencyPrice = cycle === 'yearly' ? '$82.50' : '$99';
  const agencySub =
    cycle === 'yearly' ? 'per mo eq. · $990 billed yearly' : 'per month · cancel anytime';

  const handleCopyCsv = async () => {
    try {
      await navigator.clipboard.writeText(sampleCsv);
      setCopiedCsv(true);
      setTimeout(() => setCopiedCsv(false), 1800);
    } catch {
      setCopiedCsv(false);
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
    <div style={{ position: 'relative', zIndex: 10 }}>
      <section className="bts-page-hero">
        <div className="bts-container-wide">
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: '20px',
            }}
          >
            <div>
              <h1 className="bts-page-title">Transparent pricing for DNS-verified prospecting</h1>
              <p className="bts-page-lead">
                Run all {TOTAL_CHECK_COUNT} checks free right in your browser today. Paid batch packs
                and team plans are built for higher-volume RevOps sweeps.
              </p>
            </div>

            <div className="bts-segmented" role="tablist" aria-label="Billing interval">
              <button
                type="button"
                role="tab"
                aria-selected={cycle === 'monthly'}
                className={`bts-segmented-btn ${cycle === 'monthly' ? 'is-active' : ''}`}
                onClick={() => setCycle('monthly')}
              >
                Monthly
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={cycle === 'yearly'}
                className={`bts-segmented-btn ${cycle === 'yearly' ? 'is-active' : ''}`}
                onClick={() => setCycle('yearly')}
              >
                <span>Yearly</span>
                <span
                  className="bts-badge bts-badge-ok"
                  style={{ minHeight: '20px', padding: '0 6px', fontSize: '0.6875rem' }}
                >
                  2 mo free
                </span>
              </button>
            </div>
          </div>

          <div
            className="bts-alert bts-alert-warn"
            role="status"
            style={{ marginTop: '20px', maxWidth: '820px' }}
          >
            <ShieldCheck size={17} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <span>
              Paid self-serve checkout is paused while billing &amp; invoicing finalize launch QA.
              The Free Observatory and CSV Studio remain live with zero account required.
            </span>
          </div>
        </div>
      </section>

      <section className="bts-section">
        <div className="bts-container-wide">
          {/* 4-tier glass pricing grid */}
          <div className="bts-pricing-grid">
            {/* Tier 1: Free */}
            <article className="bts-pricing-card is-featured">
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <h2
                    className="bts-display"
                    style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}
                  >
                    Free
                  </h2>
                  <span className="bts-badge bts-badge-ok">Live now</span>
                </div>
                <p style={{ margin: '6px 0 0', fontSize: '0.84375rem', color: 'var(--bts-ink-muted)' }}>
                  Full browser-local observatory for single lookups and 10-domain batches.
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <div
                  className="bts-display bts-num"
                  style={{ fontSize: '2.25rem', fontWeight: 600, color: 'var(--bts-ink-primary)' }}
                >
                  $0
                </div>
                <span style={{ fontSize: '0.8125rem', color: 'var(--bts-ink-subtle)' }}>
                  No signup · runs locally via DoH
                </span>
              </div>

              <ul
                style={{
                  listStyle: 'none',
                  margin: 0,
                  padding: '12px 0 0',
                  borderTop: '1px solid var(--bts-border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '9px',
                  fontSize: '0.84375rem',
                  color: 'var(--bts-ink-secondary)',
                  flex: '1 1 auto',
                }}
              >
                {[
                  `${TOTAL_VENDOR_COUNT} vendors + SPF & DMARC`,
                  'Up to 10 domains per batch',
                  'Custom CSV column preservation',
                  'BOM-safe CSV & PNG brief export',
                ].map((line) => (
                  <li key={line} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                    <Check
                      size={15}
                      style={{ color: 'var(--bts-emerald-bright)', flexShrink: 0, marginTop: '3px' }}
                      aria-hidden="true"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              <a
                href="/"
                onClick={(e) => go(e, '/')}
                className="bts-btn bts-btn-primary"
                style={{ width: '100%' }}
              >
                Start free
              </a>
            </article>

            {/* Tier 2: CSV Pack */}
            <article className="bts-pricing-card">
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <h2
                    className="bts-display"
                    style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}
                  >
                    CSV Pack
                  </h2>
                  <span className="bts-badge bts-badge-neutral">Checkout paused</span>
                </div>
                <p style={{ margin: '6px 0 0', fontSize: '0.84375rem', color: 'var(--bts-ink-muted)' }}>
                  One-time bundle for ad-hoc territory lists and event CSV sweeps.
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <div
                  className="bts-display bts-num"
                  style={{ fontSize: '2.25rem', fontWeight: 600, color: 'var(--bts-ink-primary)' }}
                >
                  $29
                </div>
                <span style={{ fontSize: '0.8125rem', color: 'var(--bts-ink-subtle)' }}>
                  once · credits never expire
                </span>
              </div>

              <ul
                style={{
                  listStyle: 'none',
                  margin: 0,
                  padding: '12px 0 0',
                  borderTop: '1px solid var(--bts-border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '9px',
                  fontSize: '0.84375rem',
                  color: 'var(--bts-ink-secondary)',
                  flex: '1 1 auto',
                }}
              >
                {[
                  '5 enrichment packs (250 rows each)',
                  'Full duplicate-host dedupe engine',
                  'Original Account ID rejoin export',
                  'PDF receipt for expense claims',
                ].map((line) => (
                  <li key={line} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                    <Check
                      size={15}
                      style={{ color: 'var(--bts-emerald-bright)', flexShrink: 0, marginTop: '3px' }}
                      aria-hidden="true"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              <a
                href="/contact/?topic=launch"
                onClick={(e) => go(e, '/contact/?topic=launch')}
                className="bts-btn bts-btn-secondary"
                style={{ width: '100%' }}
              >
                Notify me at launch
              </a>
            </article>

            {/* Tier 3: Pro */}
            <article className="bts-pricing-card">
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <h2
                    className="bts-display"
                    style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}
                  >
                    Pro
                  </h2>
                  <span className="bts-badge bts-badge-neutral">Checkout paused</span>
                </div>
                <p style={{ margin: '6px 0 0', fontSize: '0.84375rem', color: 'var(--bts-ink-muted)' }}>
                  Recurring enrichment console for outbound SDR and RevOps teams.
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <div
                  className="bts-display bts-num"
                  style={{ fontSize: '2.25rem', fontWeight: 600, color: 'var(--bts-ink-primary)' }}
                >
                  {proPrice}
                  <span
                    style={{
                      fontSize: '0.9375rem',
                      fontWeight: 500,
                      color: 'var(--bts-ink-muted)',
                      marginLeft: '4px',
                    }}
                  >
                    /mo
                  </span>
                </div>
                <span className="bts-num" style={{ fontSize: '0.8125rem', color: 'var(--bts-ink-subtle)' }}>
                  {proSub}
                </span>
              </div>

              <ul
                style={{
                  listStyle: 'none',
                  margin: 0,
                  padding: '12px 0 0',
                  borderTop: '1px solid var(--bts-border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '9px',
                  fontSize: '0.84375rem',
                  color: 'var(--bts-ink-secondary)',
                  flex: '1 1 auto',
                }}
              >
                {[
                  'Up to 1,000 domains per run',
                  'Unlimited local scan snapshots',
                  'Up to 3 team seats included',
                  'Tax/VAT invoices & priority email',
                ].map((line) => (
                  <li key={line} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                    <Check
                      size={15}
                      style={{ color: 'var(--bts-emerald-bright)', flexShrink: 0, marginTop: '3px' }}
                      aria-hidden="true"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              <a
                href="/contact/?topic=launch"
                onClick={(e) => go(e, '/contact/?topic=launch')}
                className="bts-btn bts-btn-secondary"
                style={{ width: '100%' }}
              >
                Notify me at launch
              </a>
            </article>

            {/* Tier 4: Agency */}
            <article className="bts-pricing-card">
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <h2
                    className="bts-display"
                    style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}
                  >
                    Agency
                  </h2>
                  <span className="bts-badge bts-badge-neutral">Checkout paused</span>
                </div>
                <p style={{ margin: '6px 0 0', fontSize: '0.84375rem', color: 'var(--bts-ink-muted)' }}>
                  Multi-client workspaces and white-label brief exports for GTM agencies.
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <div
                  className="bts-display bts-num"
                  style={{ fontSize: '2.25rem', fontWeight: 600, color: 'var(--bts-ink-primary)' }}
                >
                  {agencyPrice}
                  <span
                    style={{
                      fontSize: '0.9375rem',
                      fontWeight: 500,
                      color: 'var(--bts-ink-muted)',
                      marginLeft: '4px',
                    }}
                  >
                    /mo
                  </span>
                </div>
                <span className="bts-num" style={{ fontSize: '0.8125rem', color: 'var(--bts-ink-subtle)' }}>
                  {agencySub}
                </span>
              </div>

              <ul
                style={{
                  listStyle: 'none',
                  margin: 0,
                  padding: '12px 0 0',
                  borderTop: '1px solid var(--bts-border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '9px',
                  fontSize: '0.84375rem',
                  color: 'var(--bts-ink-secondary)',
                  flex: '1 1 auto',
                }}
              >
                {[
                  'Up to 5,000 domains per run',
                  '10 seats + client folders',
                  'White-label PNG brief headers',
                  'Consolidated billing & Slack line',
                ].map((line) => (
                  <li key={line} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                    <Check
                      size={15}
                      style={{ color: 'var(--bts-emerald-bright)', flexShrink: 0, marginTop: '3px' }}
                      aria-hidden="true"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              <a
                href="/contact/?topic=launch"
                onClick={(e) => go(e, '/contact/?topic=launch')}
                className="bts-btn bts-btn-secondary"
                style={{ width: '100%' }}
              >
                Notify me at launch
              </a>
            </article>
          </div>
        </div>
      </section>

      {/* 12-row Comparison Matrix */}
      <section className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <div style={{ marginBottom: '20px' }}>
            <h2
              className="bts-display"
              style={{ margin: 0, fontSize: '1.5rem', fontWeight: 600 }}
            >
              Plan comparison matrix
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: '0.9rem', color: 'var(--bts-ink-muted)' }}>
              Every tier uses the exact same DNS-over-HTTPS detection engine and browser-local
              privacy boundary.
            </p>
          </div>

          <div className="bts-table-wrap">
            <table className="bts-table" aria-label="Pricing tier comparison matrix">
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
                    <td style={{ fontWeight: 500, color: 'var(--bts-ink-primary)' }}>
                      {row.feature}
                    </td>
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

      {/* Interactive accounts-sample.csv preview */}
      <section className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <div
            className="bts-surface"
            style={{
              padding: '22px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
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
                <h2
                  className="bts-display"
                  style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600 }}
                >
                  Inspect <span className="bts-mono">accounts-sample.csv</span>
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: '0.84375rem', color: 'var(--bts-ink-muted)' }}>
                  Test column preservation and duplicate-domain lookup savings with a real 4-row CRM
                  export before upgrading.
                </p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button
                  type="button"
                  onClick={handleCopyCsv}
                  className={`bts-btn bts-btn-secondary bts-btn-sm ${copiedCsv ? 'is-copied' : ''}`}
                >
                  {copiedCsv ? <Check size={14} /> : <Copy size={14} />}
                  {copiedCsv ? 'Copied CSV' : 'Copy CSV'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="bts-btn bts-btn-secondary bts-btn-sm"
                >
                  <Download size={14} />
                  Download .csv
                </button>
                <button
                  type="button"
                  onClick={handleOpenStudio}
                  className="bts-btn bts-btn-primary bts-btn-sm"
                >
                  <ExternalLink size={14} />
                  Open in CSV Studio
                </button>
              </div>
            </div>

            <pre className="bts-code-line" style={{ margin: 0, lineHeight: 1.65 }}>
              {sampleCsv}
            </pre>
          </div>
        </div>
      </section>

      {/* 5 Billing FAQs */}
      <section className="bts-section bts-section-rule">
        <div className="bts-container-narrow">
          <h2
            className="bts-display"
            style={{ margin: '0 0 18px', fontSize: '1.5rem', fontWeight: 600 }}
          >
            Billing questions
          </h2>

          <div
            style={{
              border: '1px solid var(--bts-border-default)',
              borderRadius: 'var(--bts-radius-md)',
              background: 'var(--bts-bg-base)',
              overflow: 'hidden',
            }}
          >
            {BILLING_FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  style={{
                    borderBottom:
                      idx < BILLING_FAQS.length - 1 ? '1px solid var(--bts-border-subtle)' : 'none',
                  }}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '16px',
                      padding: '16px 18px',
                      border: 0,
                      background: isOpen ? 'var(--bts-bg-elevated)' : 'transparent',
                      color: 'var(--bts-ink-primary)',
                      textAlign: 'left',
                      fontWeight: 500,
                      fontSize: '0.9375rem',
                    }}
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      size={17}
                      style={{
                        flexShrink: 0,
                        color: 'var(--bts-ink-muted)',
                        transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 160ms var(--bts-ease-out)',
                      }}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div
                      style={{
                        padding: '0 18px 18px',
                        fontSize: '0.9rem',
                        lineHeight: 1.62,
                        color: 'var(--bts-ink-secondary)',
                        background: 'var(--bts-bg-elevated)',
                      }}
                    >
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
