import type { MouseEvent } from 'react';
import { ChevronDown, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { isStaticDocumentPath } from '../normalizeRoutePath';
import { canonicalUrl, PAGE_DESCRIPTIONS } from '../pageMeta';
import { TOTAL_VENDOR_COUNT } from '../engine/vendorCatalog';

const heading = 'A dmarcian alternative for one-off bulk CSV domain triage';
const path = '/dmarcian-alternative/';

const questions = [
  [
    'Does BulkTechStack ingest DMARC RUA or RUF XML reports like dmarcian?',
    'No. BulkTechStack performs point-in-time public DNS lookups from your browser to check MX routes, SPF records (including RFC 7208 10-lookup counts), DMARC policies, and 134 B2B vendor fingerprints across a CSV. It does not collect or parse ongoing RUA/RUF XML reports. Keep dmarcian or MXToolbox for continuous monitoring on domains you actively manage.',
  ],
  [
    'How does the $29 CSV Pack compare to $129+/mo monitoring subscriptions?',
    'Monitoring tools charge every month for a small set of continuously tracked domains (MXToolbox Delivery Center lists at $129/mo for 5 domains; dmarcian Plus lists at $240/mo for 8 domains — verify vendor pages). BulkTechStack CSV Pack is a single $29 one-time payment for 5 batches of up to 250 unique domains each (1,250 unique domains total). Credits never expire, there is no recurring subscription, and credits are not deducted if a batch times out partway through.',
  ],
  [
    'Does my client or CRM CSV leave my browser?',
    'Your spreadsheet is parsed locally in your browser, and your Account IDs and extra CRM columns stay on your device. To run live checks, the browser sends the authorized domain names to public RFC 8484 DNS-over-HTTPS resolvers (dns.google and cloudflare-dns.com), so lookups are not offline. Remove personal data you do not need and query only authorized domains.',
  ],
  [
    'What happens when multiple CRM rows share the same domain?',
    'BulkTechStack deduplicates repeated hostnames before querying public DNS so duplicate accounts do not waste batch capacity, then rejoins the enriched MX, SPF, DMARC, and vendor columns 1:1 back to every original Account ID row in exact order.',
  ],
  [
    'Can BulkTechStack prove a company still pays for a tool listed in its SPF record?',
    'No. Teams often leave legacy include: entries in SPF or old TXT verification tokens in DNS long after cancelling a vendor. Treat DNS fingerprints as verifiable clues to check before outreach, never as proof of an active contract or spend.',
  ],
  [
    'When should I choose dmarcian or MXToolbox instead of BulkTechStack?',
    'Choose dmarcian or MXToolbox when you need continuous DMARC XML telemetry to move owned domains from p=none to p=reject safely, 24/7 blacklist monitoring, inbox placement tests, or automated SPF flattening. Choose BulkTechStack when you need a fast, low-cost DNS posture snapshot across a large CSV list without signing up for a monthly plan.',
  ],
] as const;

const article = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: heading,
  mainEntityOfPage: canonicalUrl(path),
  description: PAGE_DESCRIPTIONS[path],
  author: { '@type': 'Organization', name: 'BulkTechStack', url: canonicalUrl('/') },
  dateModified: '2027-01-02',
};

const breadcrumb = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'BulkTechStack', item: canonicalUrl('/') },
    { '@type': 'ListItem', position: 2, name: 'Compare', item: canonicalUrl('/compare/') },
    { '@type': 'ListItem', position: 3, name: 'dmarcian Alternative', item: canonicalUrl(path) },
  ],
};

const faq = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: questions.map(([name, text]) => ({
    '@type': 'Question',
    name,
    acceptedAnswer: { '@type': 'Answer', text },
  })),
};

const rows = [
  [
    'Core job',
    `2-minute point-in-time CSV snapshot triage (MX, SPF, DMARC, CAA + ${TOTAL_VENDOR_COUNT} B2B vendor DNS signals)`,
    'Continuous DMARC RUA/RUF XML report monitoring, source classification, and enforcement rollout',
    'Continuous DMARC/blacklist monitoring, inbox placement tests, and single-domain diagnostics',
  ],
  [
    'Pricing model (Jan 2027)',
    'Free up to 10 unique domains/batch (no signup). CSV Pack: $29 USD one-time for 5 batches × up to 250 unique domains (no subscription; credits never expire)',
    'Personal free (non-business, 2 domains); Basic $24/mo (2 domains), Plus $240/mo (8 domains), Enterprise $600/mo (15 domains) — verify vendor page',
    'Free single lookups (1 domain weekly monitor); Delivery Center $129/mo (5 domains), Plus $399/mo (5 domains + SPF flattening) — verify vendor page',
  ],
  [
    'Bring-your-own CSV & Account ID rejoin',
    'Yes: browser-local CSV parsing, duplicate-host dedupe, and lossless 1:1 rejoin to original Account IDs',
    'Built around onboarding owned sending domains rather than ad-hoc CRM CSV enrichment',
    'Built around single lookups and monitored domain dashboards rather than 1:1 CRM CSV rejoin',
  ],
  [
    'Continuous RUA / RUF XML monitoring',
    'Not included (snapshot triage only)',
    'Core strength (aggregate RUA, forensic RUF, TLS-RPT, change alerts)',
    'Core strength (aggregate/forensic DMARC, 100+ blacklists, inbox placement)',
  ],
  [
    'RFC 7208 SPF 10-lookup & B2B stack check',
    `Included in every CSV run (MX, TXT, SPF lookup count, _dmarc, NS, CAA, CNAME + ${TOTAL_VENDOR_COUNT} vendor fingerprints)`,
    'SPF Surveyor and DMARC source inspection for monitored domains',
    'Email configuration diagnostics; automated SPF flattening on Plus tier',
  ],
  [
    'Data & CSV privacy boundary',
    'Full CSV and Account IDs stay in browser memory; domain names query public RFC 8484 DoH resolvers (dns.google / cloudflare-dns.com)',
    'Hosted cloud platform ingesting DNS and RUA/RUF mail reports',
    'Hosted cloud platform ingesting DNS, blacklist, and mailflow data',
  ],
  [
    'Failed-batch billing protection',
    'Timed-out or interrupted batches do not deduct CSV Pack credits',
    'Recurring monthly or annual subscription',
    'Recurring monthly subscription',
  ],
] as const;

const painCards = [
  {
    tag: 'Per-domain billing',
    title: 'MSP onboarding and prospect lists break per-domain monthly tiers',
    body: 'Continuous DMARC platforms price by active domains monitored every month. Public listings put MXToolbox Delivery Center at $129/mo for 5 domains ($399/mo Plus) and dmarcian Basic at $24/mo for 2 domains, jumping to $240/mo Plus for 8 domains and $600/mo Enterprise for 15 domains (verify vendor pages for live rates). When an MSP audits 180 prospect domains before a pitch, monthly per-domain billing makes no sense.',
  },
  {
    tag: 'RFC 7208 at scale',
    title: 'Single-domain green checks hide RFC 7208 SPF overflows at scale',
    body: 'A quick manual lookup catches a missing DMARC record on one client. It rarely scales when SaaS sprawl across Marketing, Billing, and Support pushes dozens of customer domains past the RFC 7208 10-DNS-lookup limit into silent SPF PermError, or leaves 70%+ parked on p=none. BulkTechStack audits SPF lookup depth and DMARC enforcement across up to 250 unique domains in one browser pass.',
  },
  {
    tag: 'Lossless CRM rejoin',
    title: 'Keep original Account IDs intact without uploading CRM exports',
    body: 'Most bulk lookup scripts strip duplicate domains and break your spreadsheet row order, leaving you fixing broken VLOOKUPs before a meeting. BulkTechStack parses your CSV inside your browser tab, queries each unique hostname once via public DoH, and writes every MX, SPF, DMARC, and vendor column cleanly back onto every original Account ID row in a UTF-8 BOM-safe export.',
  },
] as const;

export default function DmarcianAlternativePage({ onNavigate }: { onNavigate?: (path: string) => void }) {
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    const href = event.currentTarget.pathname + event.currentTarget.search + event.currentTarget.hash;
    if (isStaticDocumentPath(href)) return;
    if (!onNavigate || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(href);
  }

  return (
    <article className="cmp-root bw-guide dmarc-guide">
      {[article, breadcrumb, faq].map((data) => (
        <script
          key={data['@type']}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replaceAll('<', '\\u003c') }}
        />
      ))}

      <header className="cmp-hero">
        <div className="bts-container">
          <div className="bw-crumb-bar">
            <a className="cmp-tab" href="/compare/" onClick={follow}>All comparisons</a>
            <a className="cmp-tab" href="/vs-builtwith/" onClick={follow}>vs BuiltWith</a>
            <a className="cmp-tab" href="/mxtoolbox-alternative/" onClick={follow}>vs MXToolbox</a>
            <a className="cmp-tab" href="/wappalyzer-alternative/" onClick={follow}>vs Wappalyzer</a>
            <span className="cmp-tab is-active" aria-current="page">dmarcian Alternative</span>
          </div>

          <div className="bw-split">
            <div className="bw-hero-copy">
              <h1 className="bts-page-title">{heading}</h1>
              <p className="bts-page-lead">
                If you manage five sending domains and need 24/7 RUA XML report ingestion, keep dmarcian or
                MXToolbox Delivery Center. If you are an MSP, sysadmin, or RevOps analyst staring at a
                200-domain client or prospect CSV and need a two-minute MX, SPF, and DMARC posture check
                before onboarding or outreach, paying $129+/mo for continuous monitoring buys the wrong tool.
              </p>
              <div className="bw-actions">
                <a className="bts-btn bts-btn-primary bts-btn-lg" href="/csv-tech-stack-checker/" onClick={follow}>
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>Audit 10 domains free</span>
                </a>
                <a className="bts-btn bts-btn-secondary bts-btn-lg" href="/pricing/#csv-pack" onClick={follow}>
                  <FileSpreadsheet size={16} aria-hidden="true" />
                  <span>Get CSV Pack · $29 once</span>
                </a>
              </div>
              <ul className="dmarc-trust-strip" aria-label="Plan and privacy summary">
                <li>Free up to 10 unique domains/batch</li>
                <li>CSV Pack $29 one-time (5 × 250 domains)</li>
                <li>Browser-local CSV parsing, Account IDs preserved</li>
              </ul>
            </div>

            <aside className="bw-sample" aria-label="Illustrative DNS wire record">
              <div className="bw-sample-head">
                <span className="bts-mono">Illustrative DNS wire record</span>
                <span className="bts-badge bts-mono" data-cat="security">DMARC / SPF</span>
              </div>
              <div className="bw-sample-wire mx-wire-stack">
                <code>_dmarc.prospect.example. TXT &quot;v=DMARC1; p=none; rua=mailto:dmarc@prospect.example&quot;</code>
                <code>
                  prospect.example. TXT &quot;v=spf1 include:_spf.google.com include:spf.protection.outlook.com ... (11 DNS lookups -&gt; PermError)&quot;
                </code>
              </div>
              <div className="bw-sample-notes">
                <p>
                  Public DNS exposes <code className="bts-mono">p=none</code> and an{' '}
                  <strong>RFC 7208 SPF 10-lookup overflow</strong> in seconds. BulkTechStack flags both across
                  your entire CSV without touching mailbox traffic or waiting for daily RUA XML digests.
                </p>
                <div className="bw-sample-boundary bts-mono">
                  <span>
                    <i className="bts-status-dot is-ok" aria-hidden="true" />
                    Live MX, SPF 10-lookup count &amp; DMARC policy visible in public DNS
                  </span>
                  <span>
                    <i className="bts-status-dot is-neutral" aria-hidden="true" />
                    Continuous RUA/RUF XML ingestion requires a dedicated monitor
                  </span>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </header>

      <div className="bts-container">
        <section className="bts-section" aria-labelledby="dmarc-boundary-heading">
          <div className="bw-section-head">
            <h2 id="dmarc-boundary-heading" className="bts-display">
              Honest boundary: what BulkTechStack replaces (and what it never replaces)
            </h2>
            <span className="bts-badge bts-mono">One-time CSV triage</span>
          </div>
          <p className="dmarc-section-lead">
            BulkTechStack is a point-in-time CSV snapshot and triage tool, not a continuous DMARC monitoring
            platform.
          </p>
          <div className="mx-decision-grid">
            <div className="mx-decision-card">
              <h3>What BulkTechStack does NOT replace</h3>
              <ul>
                <li>Ongoing DMARC RUA (aggregate) and RUF (forensic) XML report collection and parsing.</li>
                <li>24/7 domain blacklist alerts, inbox placement seed tests, or automated SPF record flattening.</li>
                <li>Continuous sender-IP spoofing alerts on production domains you own.</li>
              </ul>
            </div>
            <div className="mx-decision-card is-bts">
              <h3>What BulkTechStack DOES solve in two minutes</h3>
              <ul>
                <li>Pre-send and pre-onboarding triage on an existing CSV of 10 to 250 unique domains per batch.</li>
                <li>
                  Live public DNS lookups (MX, TXT, RFC 7208 SPF lookup counts,{' '}
                  <code className="bts-mono">_dmarc</code> policy, NS, CAA, CNAME) plus {TOTAL_VENDOR_COUNT} B2B
                  vendor fingerprints run straight from your browser via RFC 8484 DoH.
                </li>
                <li>
                  Lossless 1:1 rejoin to your original CRM Account IDs and row order, with zero server CSV
                  storage and zero monthly subscription.
                </li>
              </ul>
            </div>
          </div>
          <div className="bw-callout">
            <p>
              Use BulkTechStack to clean and segment a client or prospect spreadsheet in two minutes. Put only
              the active production domains that genuinely need ongoing XML telemetry onto dmarcian or
              MXToolbox afterward.
            </p>
          </div>
        </section>

        <section className="bts-section bts-section-rule" aria-labelledby="dmarc-pain-heading">
          <div className="bw-section-head">
            <h2 id="dmarc-pain-heading" className="bts-display">
              Why sysadmins, MSPs, and RevOps teams avoid monthly DMARC suites for CSV triage
            </h2>
            <span className="bts-badge bts-mono">Sysadmin · MSP · RevOps</span>
          </div>
          <ul className="mx-pain-grid">
            {painCards.map((card) => (
              <li key={card.title} className="mx-pain-card">
                <span className="bts-mono mx-pain-num">{card.tag}</span>
                <h3>{card.title}</h3>
                <p>{card.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="bts-section bts-section-rule" aria-labelledby="dmarc-table-heading">
          <div className="bw-section-head">
            <h2 id="dmarc-table-heading" className="bts-display">
              BulkTechStack vs. dmarcian vs. MXToolbox Delivery Center
            </h2>
            <span className="bts-badge bts-mono">Checked Jan 2027</span>
          </div>
          <p className="dmarc-section-lead">
            Public pricing and limits checked January 2027. Always verify vendor pages directly before buying,
            as active-domain tiers and message caps change. These tools serve different jobs rather than
            equivalent subscriptions.
          </p>
          <div className="bw-table-wrap">
            <table
              className="bw-table dmarc-table"
              aria-label="BulkTechStack, dmarcian, and MXToolbox Delivery Center comparison"
            >
              <thead>
                <tr>
                  <th scope="col">Dimension</th>
                  <th scope="col" className="is-bts">BulkTechStack (bulktechstack.com)</th>
                  <th scope="col">dmarcian</th>
                  <th scope="col">MXToolbox Delivery Center</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, bts, dmarcian, mxtoolbox]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td className="is-bts">
                      <span aria-hidden="true">BulkTechStack</span>
                      {bts}
                    </td>
                    <td>
                      <span aria-hidden="true">dmarcian</span>
                      {dmarcian}
                    </td>
                    <td>
                      <span aria-hidden="true">MXToolbox Delivery Center</span>
                      {mxtoolbox}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="bw-note">
            Prices in USD as observed January 2027. Verify live vendor pages at{' '}
            <a href="https://dmarcian.com/pricing/" rel="noopener noreferrer">dmarcian.com/pricing/</a> and{' '}
            <a href="https://mxtoolbox.com/services/deliverycenter" rel="noopener noreferrer">
              mxtoolbox.com/services/deliverycenter
            </a>
            . BulkTechStack Pro and Agency tiers are planned and are not available for checkout. Comparing
            strictly against MXToolbox? See our{' '}
            <a href="/mxtoolbox-alternative/" onClick={follow}>MXToolbox Alternative guide</a>.
          </p>
        </section>

        <section className="bts-section bts-section-rule bw-split bw-lower" aria-labelledby="dmarc-scenario-heading">
          <div className="bw-scenario">
            <h2 id="dmarc-scenario-heading" className="bts-display">Take a 210-domain client triage CSV</h2>
            <dl className="bw-metrics" aria-label="210-domain client triage CSV sizing">
              <div>
                <dt>Free sanity check</dt>
                <dd className="bts-mono bts-num">10 unique ($0)</dd>
              </div>
              <div>
                <dt>Full client list</dt>
                <dd className="bts-mono bts-num">210 / 250 hosts</dd>
              </div>
              <div>
                <dt>CSV Pack cost</dt>
                <dd className="bts-mono bts-num">$29 · 4 left</dd>
              </div>
            </dl>
            <p>
              Suppose you run an MSP security review or a Q1 RevOps outbound prep on 210 prospect companies.
              Some parent organizations appear twice under different regional Account IDs.
            </p>
            <ol className="dmarc-steps">
              <li>
                <strong>Test 10 rows free first.</strong> Drop 10 representative rows into{' '}
                <a href="/csv-tech-stack-checker/" onClick={follow}>CSV Studio</a> free (no account required).
                Include two accounts sharing one domain so you can verify that BulkTechStack queries the host
                once and rejoins both Account IDs cleanly in order.
              </li>
              <li>
                <strong>Run all 210 unique domains in one CSV Pack batch ($29 one-time).</strong> Within
                roughly two minutes, filter your exported UTF-8 CSV into three immediate buckets:
                <ul className="dmarc-buckets">
                  <li>
                    Missing <code className="bts-mono">_dmarc</code> or stuck on{' '}
                    <code className="bts-mono">p=none</code> (high-priority remediation pitch or careful
                    outbound throttling)
                  </li>
                  <li>
                    <code className="bts-mono">SPF &gt; 10</code> DNS lookups (PermError risk breaking
                    legitimate mail delivery)
                  </li>
                  <li>
                    Strict enterprise mail gateways (Proofpoint, Mimecast, Google Workspace, Microsoft 365)
                    matched alongside {TOTAL_VENDOR_COUNT} DNS vendor fingerprints
                  </li>
                </ul>
              </li>
              <li>
                <strong>Keep your remaining 4 batches ready with zero monthly bill.</strong> Up to 1,000 more
                unique domains sit ready in your account with zero expiration date. When five of those
                prospects sign on as managed clients, put those five owned domains on dmarcian or MXToolbox
                for ongoing RUA XML monitoring.
              </li>
            </ol>
            <p className="dmarc-inline-links">
              Need quick 10-domain spot checks? Try{' '}
              <a href="/bulk-spf-dmarc-checker/" onClick={follow}>Bulk SPF &amp; DMARC Checker</a>,{' '}
              <a href="/bulk-dmarc-checker/" onClick={follow}>Bulk DMARC Checker</a>,{' '}
              <a href="/bulk-spf-lookup/" onClick={follow}>Bulk SPF Lookup</a>, or{' '}
              <a href="/bulk-dkim-checker/" onClick={follow}>Bulk DKIM Checker</a>.
            </p>
            <div className="bw-scenario-cta">
              <a className="bts-btn bts-btn-secondary" href="/csv-tech-stack-checker/" onClick={follow}>
                Test 10 domains free in CSV Studio
              </a>
            </div>
          </div>

          <div className="bw-faq">
            <div className="bw-faq-head">
              <h2 className="bts-display">Frequently asked questions</h2>
              <span className="bts-mono bts-subtle">{questions.length} answers</span>
            </div>
            <div className="bw-faq-list">
              {questions.map(([question, answer]) => (
                <details key={question}>
                  <summary>
                    <span>{question}</span>
                    <ChevronDown size={16} aria-hidden="true" />
                  </summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bts-section bts-section-rule" aria-labelledby="dmarc-closing-cta-heading">
          <div className="dmarc-cta-band">
            <div className="dmarc-cta-copy">
              <h2 id="dmarc-closing-cta-heading" className="bts-display">
                Triage your domain CSV in two minutes without a $129+/mo subscription
              </h2>
              <p>
                Check up to 10 unique domains free right now with zero signup. Need full client or prospect
                lists? Unlock five 250-domain batches for $29 once — credits never expire, no auto-renewal.
              </p>
              <p className="dmarc-cta-micro bts-mono">
                Pro and Agency plans are planned and are not available for checkout.
              </p>
            </div>
            <div className="bw-actions dmarc-cta-actions">
              <a className="bts-btn bts-btn-primary bts-btn-lg" href="/csv-tech-stack-checker/" onClick={follow}>
                <ShieldCheck size={16} aria-hidden="true" />
                <span>Audit 10 domains free</span>
              </a>
              <a className="bts-btn bts-btn-secondary bts-btn-lg" href="/pricing/#csv-pack" onClick={follow}>
                <FileSpreadsheet size={16} aria-hidden="true" />
                <span>Buy CSV Pack · $29 once</span>
              </a>
            </div>
          </div>
        </section>

        <p className="bw-note bw-disclaimer bts-section-rule">
          Written by BulkTechStack. dmarcian and MXToolbox are trademarks of their respective owners, used
          strictly for identification and comparison. BulkTechStack is not affiliated with, sponsored by, or
          endorsed by dmarcian or MXToolbox.
        </p>
      </div>
    </article>
  );
}
