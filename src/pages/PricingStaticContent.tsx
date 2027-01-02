import { FREE_ROWS, PACK_ROWS } from '../credits';
import { sampleAccountsCsv } from '../engine/csvParser';
import {
  ANNUAL_BENCHMARK_ROWS,
  BILLING_FAQS,
  COMPARISON_ROWS,
  FREE_HIGHLIGHTS,
  PACK_HIGHLIGHTS,
} from './pricingData';

function StaticMatrixCell({ value }: { value: string | boolean }) {
  if (typeof value === 'boolean') {
    return value ? (
      <>
        <span className="pricing-dot-yes" aria-hidden="true">●</span>
        <span className="bts-sr-only">Included</span>
      </>
    ) : (
      <>
        <span className="pricing-dot-no" aria-hidden="true">—</span>
        <span className="bts-sr-only">Not included</span>
      </>
    );
  }
  return <span>{value}</span>;
}

export function PricingStaticContent() {
  const sampleCsv = sampleAccountsCsv();

  return (
    <div className="pricing-root">
      <section className="bts-section pricing-options">
        <div className="bts-container-wide">
          <div className="pricing-ledger">
            <article id="csv-pack" className="pricing-live-plate pack-card" aria-label="CSV Pack">
              <div>
                <div className="pricing-band-label is-live">
                  <span>One-time pack · No subscription</span>
                  <span className="bts-num">5 × {PACK_ROWS} unique hosts</span>
                </div>
                <div className="pricing-tier-col pack-body">
                  <div className="pack-offer">
                    <h2 className="bts-display">CSV Pack</h2>
                    <p className="pack-lead">
                      Prepaid enrichment credits for event exports, QBR lists, and territory sweeps.
                    </p>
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
                    <p className="pack-trust">
                      No Google sign-in required — pay directly via Waffo. Activates instantly in
                      this browser; optional backup email recovery link or Google restore available.
                    </p>
                  </div>
                  <ul className="pricing-features">
                    {PACK_HIGHLIGHTS.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <p className="pack-expense">
                <strong>Expensing this for work?</strong> Save your Waffo receipt for reimbursement.
                If you need a tax invoice, <a href="/contact/">ask us before buying</a>.
              </p>
            </article>

            <article className="pricing-live-plate pricing-free-plate" aria-label="Free Observatory tier">
              <div>
                <div className="pricing-band-label">
                  <span>Live now</span>
                  <span>Browser-local DoH</span>
                </div>
                <div className="pricing-tier-col" style={{ borderRight: 0 }}>
                  <h2 className="bts-display">Free Observatory</h2>
                  <p>Full live scanner, topology graph, forensic inspector, and CSV studio.</p>
                  <div className="pricing-price">$0</div>
                  <p className="bts-mono bts-subtle">No account · runs locally via DoH</p>
                  <ul className="pricing-features">
                    {FREE_HIGHLIGHTS.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="pricing-free-foot">
                <a href="/" className="bts-btn bts-btn-secondary">Open Free Observatory</a>
              </div>
            </article>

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
                  <span className="pricing-anchor-k">Effective cost</span>
                  <div className="pricing-anchor-v bts-mono bts-num">~$0.023 / unique host</div>
                  <p className="pricing-anchor-note">
                    $29 covers 5 × {PACK_ROWS} = 1,250 unique domains total. Duplicate CRM rows
                    sharing a domain reuse 1 lookup at no extra cost.
                  </p>
                </div>
              </div>
            </section>

            <div className="pricing-waitlist-bar" role="note" aria-label="Higher-volume plan waitlist">
              <p>
                Need 1,000+ domains/run? <a href="/contact/?topic=launch">Join waitlist</a> — Pro
                and Agency plans are not yet on sale.
              </p>
              <a href="/compare/#roi">
                Compare annual spend vs BuiltWith, Wappalyzer, WhatRuns &amp; RunsOnWhat
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <h2 className="bts-display">Capability matrix</h2>
          <p>Every tier uses the same hedged DoH engine and browser-local privacy boundary.</p>
          <div className="pricing-matrix-wrap">
            <table className="pricing-matrix" aria-label="Pricing tier capability matrix">
              <thead>
                <tr>
                  <th>Capability</th>
                  <th>Free ($0)</th>
                  <th className="is-pack-col">CSV Pack ($29 once)</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td>{row.feature}</td>
                    <td><StaticMatrixCell value={row.free} /></td>
                    <td className="is-pack-col"><StaticMatrixCell value={row.pack} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <h2 className="bts-display">Annual competitor spend benchmark</h2>
          <p>Public list ranges billed annually compared with a single $29 one-time CSV Pack.</p>
          <div className="pricing-annual-compare">
            <div className="pricing-annual-table-wrap">
              <table className="pricing-annual-table" aria-label="Annual competitor spend benchmark">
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
                      <td>{row.tool}</td>
                      <td className="bts-mono bts-num">{row.annualSpend}</td>
                      <td>{row.scope}</td>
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
                className="bts-btn bts-btn-secondary bts-btn-sm"
              >
                Preview 120-row sample
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <h2 className="bts-display">
            Watermark-free sample preview: <span className="bts-mono">accounts-sample.csv</span>
          </h2>
          <p>
            Every Free and CSV Pack run exports UTF-8 BOM-safe CSVs preserving Account ID, Company,
            Owner, and ARR columns alongside watermark-free 16:9 and 9:16 Account Brief PNGs.
            Duplicate hostnames reuse one DNS lookup automatically.
          </p>
          <pre className="meth-wire-block">{sampleCsv}</pre>
          <p>
            <a href="/csv-tech-stack-checker/">Open CSV Tech Stack Studio</a> ·{' '}
            <a href="/api/pay/account">Restore Google-linked purchases</a>
          </p>
        </div>
      </section>

      <section className="bts-section bts-section-rule">
        <div className="bts-container-wide">
          <h2 className="bts-display">Billing questions</h2>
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
