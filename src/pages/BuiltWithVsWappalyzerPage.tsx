import type { MouseEvent, ReactNode } from 'react';
import { ChevronDown, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { isStaticDocumentPath } from '../normalizeRoutePath';
import { canonicalUrl, PAGE_DESCRIPTIONS } from '../pageMeta';

export const BUILTWITH_VS_WAPPALYZER_PATH = '/builtwith-vs-wappalyzer/' as const;
export const BUILTWITH_VS_WAPPALYZER_HEADING =
  'BuiltWith vs Wappalyzer: Which Fits Bulk CSV Audits?';

export const BUILTWITH_VS_WAPPALYZER_FAQS = [
  [
    'Is BuiltWith or Wappalyzer cheaper for bulk CSV lookups?',
    'Both require recurring paid plans for bulk exports. BuiltWith Basic starts around $295/month (capped at 2 technologies and 1 login) and Pro around $495/month, while Wappalyzer Pro is listed around $250/month monthly or $2,400/year on an annual commitment (always verify vendor page for current rates). If you already have your own CSV and need live DNS, SPF, DMARC, and B2B vendor signals rather than scraped frontend scripts, BulkTechStack lets you run 10 unique domains free per batch or pay $29 USD once for five batches of up to 250 unique domains each.',
  ],
  [
    'Do BulkTechStack CSV Pack credits expire like monthly SaaS lookup allowances?',
    'No. Unused CSV Pack batch credits never expire and there is no monthly subscription or auto-renewal. You pay $29 USD once for 5 batches of up to 250 unique domains each (up to 1,250 unique domains total). A confirmed paid batch uses one credit only when it finishes with more than 10 usable results; stopped or failed batches consume zero credits. Sign in with Google at checkout to save and restore your credits.',
  ],
  [
    'Can BulkTechStack replace BuiltWith or Wappalyzer for detecting Shopify apps, React, or ad pixels?',
    'No. BulkTechStack reads live public DNS records (MX, TXT, SPF, _dmarc, NS, CNAME, CAA, and opt-in subdomains) rather than scraping client-side HTML or JavaScript. Use BuiltWith or Wappalyzer when you need frontend frameworks, ecommerce checkout scripts, or historical crawl archives; use BulkTechStack when you need backend mail routing, SPF 10-lookup hygiene, DMARC policies, and 134 B2B DNS vendor signals.',
  ],
  [
    'Can BulkTechStack replace MXToolbox for ongoing DMARC RUA report monitoring?',
    'No. BulkTechStack is a point-in-time bulk snapshot and triage tool, not a continuous DMARC RUA XML aggregator or 24/7 blacklist alerting daemon. Use BulkTechStack to audit a 50-to-250-domain list fast (including RFC 7208 10-lookup SPF PermError checks), then keep a monitoring service like MXToolbox for continuous RUA reporting on priority domains.',
  ],
  [
    'Does my CSV leave my browser when I run a BulkTechStack audit?',
    'Your full CSV file, Account IDs, owner columns, and custom CRM fields stay in your browser memory and are never uploaded to BulkTechStack servers. However, live checks are not offline: your browser sends the authorized domain names directly to public DNS-over-HTTPS resolvers (dns.google and cloudflare-dns.com), so queried domain names and your IP address reach those public resolvers as with any standard DNS query. Remove unnecessary personal data and scan only authorized domains.',
  ],
  [
    'Are BulkTechStack Pro or Agency subscription tiers available yet?',
    'No. Today only two options are live: the Free tier (up to 10 unique domains per batch, no account required) and the $29 USD one-time CSV Pack (5 batches of up to 250 unique domains each, Waffo receipt provided). Pro and Agency subscription tiers are planned and are not available for checkout.',
  ],
] as const;

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: BUILTWITH_VS_WAPPALYZER_HEADING,
  mainEntityOfPage: canonicalUrl(BUILTWITH_VS_WAPPALYZER_PATH),
  description: PAGE_DESCRIPTIONS[BUILTWITH_VS_WAPPALYZER_PATH],
  author: {
    '@type': 'Organization',
    name: 'BulkTechStack',
    url: canonicalUrl('/'),
  },
  dateModified: '2027-01-02',
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'BulkTechStack', item: canonicalUrl('/') },
    { '@type': 'ListItem', position: 2, name: 'Compare', item: canonicalUrl('/compare/') },
    {
      '@type': 'ListItem',
      position: 3,
      name: 'BuiltWith vs Wappalyzer',
      item: canonicalUrl(BUILTWITH_VS_WAPPALYZER_PATH),
    },
  ],
};

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: BUILTWITH_VS_WAPPALYZER_FAQS.map(([name, text]) => ({
    '@type': 'Question',
    name,
    acceptedAnswer: { '@type': 'Answer', text },
  })),
};

interface MatrixRow {
  readonly dimension: string;
  readonly builtwith: ReactNode;
  readonly wappalyzer: ReactNode;
  readonly mxtoolbox: ReactNode;
  readonly bulktechstack: ReactNode;
}

const MATRIX_ROWS: readonly MatrixRow[] = [
  {
    dimension: 'Best starting point',
    builtwith: (
      <>
        Market discovery: <em>&ldquo;Find stores using Shopify + Klaviyo&rdquo;</em> or inspect
        single-site histories
      </>
    ),
    wappalyzer: 'Frontend inspection & ongoing CRM enrichment across an indexed web catalog',
    mxtoolbox: 'Single-domain mail diagnostics + continuous RBL & DMARC RUA monitoring',
    bulktechstack: (
      <>
        <strong>Existing CSV audit:</strong>{' '}
        <em>&ldquo;Enrich my 50–250 CRM accounts with DNS, SPF, DMARC &amp; B2B stack&rdquo;</em>
      </>
    ),
  },
  {
    dimension: 'Primary signal layer',
    builtwith:
      'Periodic server crawls of HTML, JavaScript libraries, tags, ecommerce carts & headers',
    wappalyzer: 'Live tab extension + crawled JS/DOM, CMS, cookies & HTTP headers',
    mxtoolbox: 'Single-domain DNS SuperTool, SMTP/blacklist checks & RUA XML feeds',
    bulktechstack: (
      <>
        <strong>Live RFC 8484 DoH</strong> (<code className="bts-mono">dns.google</code> +{' '}
        <code className="bts-mono">cloudflare-dns.com</code>) across{' '}
        <code className="bts-mono">MX</code>, <code className="bts-mono">TXT/SPF</code>,{' '}
        <code className="bts-mono">_dmarc</code>, <code className="bts-mono">NS</code>,{' '}
        <code className="bts-mono">CNAME</code>, <code className="bts-mono">CAA</code> + opt-in{' '}
        <code className="bts-mono">SUB</code> (<strong>134 B2B vendor rules</strong>)
      </>
    ),
  },
  {
    dimension: 'Bring-your-own CSV & 1:1 Account ID rejoin',
    builtwith: (
      <>
        Separate crawler export; manual <code className="bts-mono">VLOOKUP</code> needed to rejoin
        CRM IDs (Basic includes ~2,000 upload credits/mo — <em>verify vendor page</em>)
      </>
    ),
    wappalyzer: 'Paid bulk lookup CSV & 1 CRM integration on Pro; consumes credits per domain',
    mxtoolbox: 'Free SuperTool is single-domain; multi-domain monitoring sits on paid plans',
    bulktechstack: (
      <>
        <strong>Browser-local CSV parser:</strong> deduplicates repeat hosts (1× DoH query) and
        rejoins results <strong>1:1 beside original Account IDs &amp; custom columns</strong>
      </>
    ),
  },
  {
    dimension: 'RFC 7208 SPF 10-lookup & DMARC triage',
    builtwith: 'Not included',
    wappalyzer: 'Not included',
    mxtoolbox: (
      <>
        Deep per-domain SPF diagnostics; automated SPF flattening gated on ~$399/mo Plus (
        <em>verify vendor page</em>)
      </>
    ),
    bulktechstack: (
      <>
        <strong>Built-in bulk audit:</strong> nested 10-lookup counter, duplicate{' '}
        <code className="bts-mono">v=spf1</code>, risky <code className="bts-mono">+all</code>{' '}
        <code className="bts-mono">PermError</code> &amp; null MX (
        <code className="bts-mono">0 .</code>) vs. empty lookup flags
      </>
    ),
  },
  {
    dimension: 'Continuous monitoring / DMARC RUA XML',
    builtwith: 'Tracked technology alerts on paid plans',
    wappalyzer: 'Ongoing site alerts & CRM sync on paid plans',
    mxtoolbox: (
      <>
        <strong>Core strength:</strong> weekly 1-domain free blacklist check; Delivery Center adds
        RUA ingestion &amp; inbox tests
      </>
    ),
    bulktechstack: (
      <>
        <strong>Not included.</strong> Point-in-time snapshot &amp; triage only (plus browser-local
        Watchlist up to 50 hosts for manual 2-check drift diffs)
      </>
    ),
  },
  {
    dimension: 'Privacy & CSV upload boundary',
    builtwith: (
      <>
        Uploads, web logs &amp; lists processed on vendor servers (
        <em>verify vendor privacy policy</em>)
      </>
    ),
    wappalyzer:
      'Hosted bulk lookups & CRM sync processed by Wappalyzer; extension detects locally (optional sharing)',
    mxtoolbox: 'Hosted lookups & monitoring accounts processed on vendor servers',
    bulktechstack: (
      <>
        <strong>Full CSV &amp; Account IDs stay in browser memory</strong> (never uploaded to
        BulkTechStack). Authorized domain names &amp; caller IP query public DoH resolvers
      </>
    ),
  },
  {
    dimension: 'Free tier boundary',
    builtwith: 'Free single-site web lookups & extension; bulk exports require paid plan',
    wappalyzer: 'Free extension, single-site checks & lead count previews',
    mxtoolbox: 'Free single-domain lookups + 1-domain weekly blacklist monitor',
    bulktechstack: (
      <>
        <strong>Up to 10 unique domains/batch free</strong> — no account, no card, full 134 rules +
        SPF/DMARC + CSV rejoin
      </>
    ),
  },
  {
    dimension: 'Published paid pricing & credit expiry',
    builtwith: (
      <>
        Basic <strong>~$295/mo</strong> ($2,950/yr, capped at 2 technologies &amp; 1 login); Pro{' '}
        <strong>~$495/mo</strong>; Team <strong>~$995/mo</strong> (<em>verify vendor page</em>)
      </>
    ),
    wappalyzer: (
      <>
        Pro <strong>~$250/mo</strong> monthly (or <strong>$2,400/yr</strong> annual, ~5,000
        lookups/mo); Business <strong>~$450/mo</strong>. Monthly allowances reset without rollover;
        add-on/API monthly credits expire after <strong>60 days</strong> (
        <em>verify vendor page</em>)
      </>
    ),
    mxtoolbox: (
      <>
        Delivery Center <strong>~$129/mo</strong> (typically small domain count e.g. up to 5 domains
        + RUA reports); Plus <strong>~$399/mo</strong> (<em>verify vendor page</em>)
      </>
    ),
    bulktechstack: (
      <>
        <strong>CSV Pack: $29 USD one-time</strong> (5 batches × up to 250 unique domains = 1,250
        domains max). <strong>No monthly subscription. Unused credits never expire.</strong>{' '}
        <em>(Pro/Agency planned, not for sale)</em>
      </>
    ),
  },
];

interface RejoinProofRow {
  readonly accountId: string;
  readonly inputUrl: string;
  readonly host: string;
  readonly reused?: boolean;
  readonly queries: string;
  readonly signals: ReactNode;
}

const REJOIN_PROOF_ROWS: readonly RejoinProofRow[] = [
  {
    accountId: 'ACC-901',
    inputUrl: 'https://northstar.example/pricing',
    host: 'northstar.example',
    queries: '1',
    signals: (
      <>
        <code className="bts-mono">MX: Google Workspace</code> ·{' '}
        <code className="bts-mono">SPF: 6/10 OK</code> ·{' '}
        <code className="bts-mono">DMARC: p=reject</code>
      </>
    ),
  },
  {
    accountId: 'ACC-902',
    inputUrl: 'www.harborops.example',
    host: 'harborops.example',
    queries: '1',
    signals: (
      <>
        <code className="bts-mono">MX: Proofpoint -&gt; M365</code> ·{' '}
        <code className="bts-mono">SPF: 11/10 PermError</code> ·{' '}
        <code className="bts-mono">DMARC: p=quarantine</code>
      </>
    ),
  },
  {
    accountId: 'ACC-903',
    inputUrl: 'https://harborops.example/eu',
    host: 'harborops.example',
    reused: true,
    queries: '0',
    signals: (
      <em>
        Rejoined 1:1 from <code className="bts-mono">harborops.example</code> ·{' '}
        <code className="bts-mono">ACC-903</code> &amp; owner intact
      </em>
    ),
  },
  {
    accountId: 'ACC-904',
    inputUrl: 'parked-sub.example',
    host: 'parked-sub.example',
    queries: '1',
    signals: (
      <>
        <code className="bts-mono">MX: 0 . (Null MX — declines mail)</code> ·{' '}
        <code className="bts-mono">DMARC: none</code>
      </>
    ),
  },
];

// Rendered at build time (StaticPage) and on client navigation (App). Native links and disclosures work without JS.
export default function BuiltWithVsWappalyzerPage({
  onNavigate,
}: {
  onNavigate?: (path: string) => void;
}) {
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    const href =
      event.currentTarget.pathname + event.currentTarget.search + event.currentTarget.hash;
    if (isStaticDocumentPath(href)) return;
    if (
      !onNavigate ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    onNavigate(href);
  }

  return (
    <article className="cmp-root bw-guide bvw-page" data-builtwith-vs-wappalyzer="true">
      {[articleSchema, breadcrumbSchema, faqSchema].map((data) => (
        <script
          key={data['@type']}
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(data).replaceAll('<', '\\u003c'),
          }}
        />
      ))}

      {/* Block 01 & Block 02 · Breadcrumb Tab Bar & Hero Section */}
      <header className="cmp-hero">
        <div className="bts-container">
          <nav className="bw-crumb-bar" aria-label="Comparison guide navigation">
            <a className="cmp-tab" href="/compare/" onClick={follow}>
              All comparisons
            </a>
            <span className="cmp-tab is-active" aria-current="page">
              BuiltWith vs Wappalyzer
            </span>
            <a className="cmp-tab" href="/vs-builtwith/" onClick={follow}>
              vs BuiltWith
            </a>
            <a className="cmp-tab" href="/wappalyzer-alternative/" onClick={follow}>
              vs Wappalyzer
            </a>
            <a className="cmp-tab" href="/mxtoolbox-alternative/" onClick={follow}>
              vs MXToolbox
            </a>
          </nav>

          <div className="bw-split">
            <div className="bw-hero-copy">
              <span className="bts-badge bts-mono bvw-eyebrow">2027 BOFU BUYER&apos;S GUIDE</span>
              <h1 className="bts-page-title">{BUILTWITH_VS_WAPPALYZER_HEADING}</h1>
              <p className="bts-page-lead">
                BuiltWith (~$295/mo) and Wappalyzer Pro (~$250/mo) are built for frontend script
                discovery and ongoing lead lists. If you already have a CSV of domains to enrich
                with live DNS, SPF, and DMARC signals, you don&apos;t need a recurring subscription
                to audit it.
              </p>
              <div className="bw-actions">
                <a
                  className="bts-btn bts-btn-primary"
                  href="/csv-tech-stack-checker/"
                  onClick={follow}
                >
                  <FileSpreadsheet size={15} aria-hidden="true" />
                  <span>Audit 10 domains free in CSV Studio</span>
                </a>
                <a
                  className="bts-btn bts-btn-secondary"
                  href="/csv-tech-stack-checker/?demo=agency-120"
                  onClick={follow}
                >
                  Launch 120-account sample
                </a>
                <a
                  className="bts-btn bts-btn-secondary"
                  href="/pricing/#csv-pack"
                  onClick={follow}
                >
                  View $29 CSV Pack (5×250)
                </a>
              </div>
              <p className="bts-mono bts-subtle bvw-trust-line">
                No account for 10 unique domains · Full CSV stays in your browser · $29 USD once for
                5×250 domains · Credits never expire
              </p>
            </div>

            <aside className="bw-sample" aria-label="Public DNS wire versus browser-scraped DOM">
              <div className="bw-sample-head">
                <span className="bts-mono">Public DNS wire vs. browser-scraped DOM</span>
                <span className="bts-badge bts-mono" data-cat="security">
                  RFC 8484 DoH
                </span>
              </div>
              <div className="bw-sample-wire mx-wire-stack">
                <code>acme.example.  MX 10 aspmx.l.google.com.</code>
                <code>
                  acme.example.  TXT &quot;v=spf1 include:_spf.google.com
                  include:spf.protection.outlook.com ... (11 lookups -&gt; PermError)&quot;
                </code>
                <code>
                  _dmarc.acme.example.  TXT &quot;v=DMARC1; p=reject; rua=mailto:dmarc@acme.example&quot;
                </code>
              </div>
              <div className="bw-sample-notes">
                <p>
                  BuiltWith and Wappalyzer shine on public webpage scripts—checkout carts, pixels,
                  and JS frameworks. Live DNS exposes mail routing, SPF 10-lookup breakage, DMARC
                  enforcement, and 134 B2B vendor records behind the login wall.
                </p>
                <div className="bw-sample-boundary bts-mono">
                  <span>
                    <i className="bts-status-dot is-ok" aria-hidden="true" />
                    MX / SPF / DMARC / 134 B2B DNS rules live in browser
                  </span>
                  <span>
                    <i className="bts-status-dot is-neutral" aria-hidden="true" />
                    Frontend JS &amp; shopping carts require web crawlers
                  </span>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </header>

      <div className="bts-container">
        {/* Block 03 · Quick Verdict & AI-Citable Summary */}
        <section className="bts-section" aria-labelledby="bvw-verdict-heading">
          <div className="bw-section-head">
            <h2 id="bvw-verdict-heading" className="bts-display">
              The 30-second verdict: discovery subscriptions vs. one-time CSV triage
            </h2>
          </div>
          <div className="bw-callout bvw-verdict">
            <p>
              <strong>BuiltWith</strong> and <strong>Wappalyzer</strong> answer the same core
              question:{' '}
              <em>
                &ldquo;Which frontend scripts, ecommerce platforms, and marketing pixels run on
                public websites?&rdquo;
              </em>{' '}
              Choose <strong>BuiltWith</strong> (~$295/mo Basic, ~$495/mo Pro;{' '}
              <em>verify vendor page</em>) when you need reverse technology-to-company market lists
              or multi-year historical adoption timelines. Choose <strong>Wappalyzer</strong> (Pro
              ~$250/mo monthly or $2,400/yr annual; <em>verify vendor page</em>) when you need a
              live browser extension and continuous CRM syncing. Keep <strong>MXToolbox</strong>{' '}
              (Delivery Center ~$129/mo; <em>verify vendor page</em>) when you need 24/7 DMARC RUA
              XML ingestion and blacklist alerts. Choose <strong>BulkTechStack</strong> when you
              already have an authorized CSV of domains and need browser-local DNS, SPF/DMARC, and
              134 B2B vendor signals rejoined 1:1 to your original Account IDs—
              <strong>
                10 unique domains free per batch, or $29 USD one-time for 5 batches of up to 250
                unique domains each
              </strong>{' '}
              (no monthly fee; credits never expire).
            </p>
          </div>
        </section>

        {/* Block 04 · 4-Way Decision Matrix Table */}
        <section className="bts-section bts-section-rule" aria-labelledby="bvw-matrix-heading">
          <div className="bw-section-head">
            <h2 id="bvw-matrix-heading" className="bts-display">
              BuiltWith vs Wappalyzer vs MXToolbox vs BulkTechStack
            </h2>
            <span className="bts-badge bts-mono">
              Verified Jan 2, 2027 · Prices: verify vendor page
            </span>
          </div>
          <p className="bvw-intro">
            These four tools solve adjacent jobs at very different price points. Compare starting
            workflow, signal layer, credit expiration, and privacy boundaries before picking a
            subscription.
          </p>
          <div className="bvw-matrix-wrap">
            <table
              className="bvw-matrix"
              aria-label="BuiltWith vs Wappalyzer vs MXToolbox vs BulkTechStack decision matrix"
            >
              <thead>
                <tr>
                  <th scope="col">Dimension</th>
                  <th scope="col">BuiltWith</th>
                  <th scope="col">Wappalyzer</th>
                  <th scope="col">MXToolbox</th>
                  <th scope="col" className="is-bts">
                    BulkTechStack
                  </th>
                </tr>
              </thead>
              <tbody>
                {MATRIX_ROWS.map((row) => (
                  <tr key={row.dimension}>
                    <th scope="row">{row.dimension}</th>
                    <td>
                      <span className="bvw-col-label" aria-hidden="true">
                        BuiltWith
                      </span>
                      {row.builtwith}
                    </td>
                    <td>
                      <span className="bvw-col-label" aria-hidden="true">
                        Wappalyzer
                      </span>
                      {row.wappalyzer}
                    </td>
                    <td>
                      <span className="bvw-col-label" aria-hidden="true">
                        MXToolbox
                      </span>
                      {row.mxtoolbox}
                    </td>
                    <td className="is-bts">
                      <span className="bvw-col-label" aria-hidden="true">
                        BulkTechStack
                      </span>
                      {row.bulktechstack}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="bw-note">
            Competitor pricing and plan limits reflect publicly listed USD terms checked January 2,
            2027—always verify vendor page for current billing cycles, regional pricing, or
            promotions. These tiers cover different jobs, not identical feature sets.
          </p>
        </section>

        {/* Block 05 · The Subscription & Credit-Expiration Math */}
        <section className="bts-section bts-section-rule" aria-labelledby="bvw-pricing-wall-heading">
          <div className="bw-section-head">
            <h2 id="bvw-pricing-wall-heading" className="bts-display">
              Why teams comparing BuiltWith vs Wappalyzer hit the same pricing wall
            </h2>
          </div>

          <div className="bvw-wall-grid">
            <article className="bvw-wall-card">
              <h3>1. BuiltWith&apos;s 2-technology ceiling on Basic (~$295/mo)</h3>
              <p>
                BuiltWith&apos;s free single-site bar is great for quick spot checks. The friction
                starts when a RevOps analyst, SDR manager, or solo consultant needs a bulk list. The
                Basic tier (~$295/mo, or $2,950/yr; verify vendor page) restricts lead lists to 2
                technologies, 2 keywords, and 2 retail reports on 1 login. The moment you need
                multi-tool filtering—say, combining mail security gateways with CRM and cloud
                infrastructure—you are pushed toward BuiltWith Pro (~$495/mo; verify vendor page).
              </p>
            </article>

            <article className="bvw-wall-card">
              <h3>2. Wappalyzer&apos;s monthly reset and 60-day credit expiration</h3>
              <p>
                Wappalyzer is often the first alternative teams test, and its extension and CRM
                integrations are strong for continuous enrichment. On paid plans, however, Pro sits
                around ~$250/mo billed monthly (or $2,400/yr billed annually as $200/mo equivalent;
                verify vendor page). Standard monthly plan allowances reset on each billing cycle
                without rolling over, and per Wappalyzer&apos;s published credit rules, monthly
                API/add-on credit allocations expire after 60 days (verify vendor page). If you only
                run enrichment sweeps before a quarterly QBR, after a conference, or during client
                onboarding, you end up paying for thousands of unused lookups that vanish.
              </p>
            </article>

            <article className="bvw-wall-card">
              <h3>3. MXToolbox&apos;s per-domain monitoring gap (~$129/mo)</h3>
              <p>
                When the audit is really about deliverability—checking SPF 10-lookup limits, DMARC
                enforcement, and MX routing—teams jump to MXToolbox. Single-domain SuperTool lookups
                are free, but checking 150 prospect or client domains one tab at a time burns an
                afternoon. Paid monitoring tiers such as Delivery Center (~$129/mo; verify vendor
                page) are priced for continuous RUA reporting on a small handful of domains rather
                than one-off 250-domain CSV triage, and automated SPF flattening requires upgrading
                further (~$399/mo Plus; verify vendor page).
              </p>
            </article>
          </div>

          <div className="bw-callout bvw-verdict">
            <p>
              <strong>Bottom line on one-off sweeps:</strong> If you run 3–5 bulk domain audits a
              year—conference lists, territory refreshes, or agency client handoffs—a
              $250–$295/month subscription costs $3,000–$3,540/year for capacity that sits idle most
              weeks. BulkTechStack&apos;s $29 USD one-time CSV Pack gives you 5 batches of up to 250
              unique domains each (~$0.023 per unique domain at full capacity) with zero renewal and
              zero expiration.
            </p>
          </div>
        </section>

        {/* Block 06 · Signal Layer Reality Check */}
        <section className="bts-section bts-section-rule" aria-labelledby="bvw-signals-heading">
          <div className="bw-section-head">
            <h2 id="bvw-signals-heading" className="bts-display">
              What BuiltWith and Wappalyzer detect—and what only live DNS shows
            </h2>
          </div>
          <p className="bvw-intro">
            Neither signal layer replaces the other. Knowing where browser-scraped DOM stops and
            public DNS begins prevents bad sales targeting and false deliverability assumptions.
          </p>

          <div className="mx-decision-grid">
            <div className="mx-decision-card">
              <h3>Frontend Crawlers (BuiltWith &amp; Wappalyzer)</h3>
              <ul>
                <li>
                  JavaScript frameworks, CMS themes, and storefront carts (Shopify, WooCommerce,
                  Webflow, React, Next.js).
                </li>
                <li>
                  Client-side analytics, chat widgets, ad pixels, and tag managers (GA4, Meta Pixel,
                  Intercom, Segment JS).
                </li>
                <li>
                  Historical crawl snapshots showing when a site added or removed a public script
                  (BuiltWith specialty).
                </li>
                <li>
                  <em>Blind spot:</em> Cannot reliably see backend email routing, SPF{' '}
                  <code className="bts-mono">PermError</code> traps, DMARC enforcement (
                  <code className="bts-mono">p=reject</code>), enterprise SSO/IAM verification TXT
                  records, or CAA certificate policies behind a login wall.
                </li>
              </ul>
            </div>

            <div className="mx-decision-card is-bts">
              <h3>Live Browser-Local DNS (BulkTechStack)</h3>
              <ul>
                <li>
                  Mail infrastructure &amp; security gateways (<code className="bts-mono">MX</code>:
                  Google Workspace, Microsoft 365, Proofpoint, Mimecast, Cloudflare Email Routing)
                  plus explicit null MX (<code className="bts-mono">0 .</code>) detection.
                </li>
                <li>
                  Deliverability hygiene (<code className="bts-mono">TXT/SPF</code> recursive RFC
                  7208 10-lookup count, duplicate <code className="bts-mono">v=spf1</code> records,{' '}
                  <code className="bts-mono">+all</code> warnings,{' '}
                  <code className="bts-mono">_dmarc</code> policy{' '}
                  <code className="bts-mono">none/quarantine/reject</code>).
                </li>
                <li>
                  <strong>134 MIT-clean B2B vendor fingerprints</strong> across AI/LLMs, CRM &amp;
                  GTM, Security &amp; IAM, Cloud/CDN (<code className="bts-mono">NS</code>/
                  <code className="bts-mono">CNAME</code>/<code className="bts-mono">CAA</code>),
                  and Workspace TXT verifications—queried live in the moment via hedged{' '}
                  <code className="bts-mono">dns.google</code> +{' '}
                  <code className="bts-mono">cloudflare-dns.com</code> DoH.
                </li>
                <li>
                  <em>Blind spot:</em> Cannot reliably tell you which shopping cart, frontend JS
                  library, or ad pixel loads inside a browser page. DNS verification TXT records
                  also persist after expired trials—treat every match as a protocol clue for review,
                  never proof of active spend or a signed contract.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Block 07 · Worked Example: 210-Row CRM CSV with 1:1 Account ID Rejoin */}
        <section className="bts-section bts-section-rule" aria-labelledby="bvw-walkthrough-heading">
          <div className="bw-section-head">
            <h2 id="bvw-walkthrough-heading" className="bts-display">
              Walkthrough: auditing a 210-row CRM export without VLOOKUP
            </h2>
            <span className="bts-badge bts-mono">Illustrative 210-row CRM example</span>
          </div>

          <div className="bw-scenario">
            <dl className="bw-metrics bvw-metrics" aria-label="210-row CRM export batch metrics">
              <div>
                <dt>Free test</dt>
                <dd className="bts-mono bts-num">10 unique</dd>
              </div>
              <div>
                <dt>CRM export</dt>
                <dd className="bts-mono bts-num">210 rows · 178 unique</dd>
              </div>
              <div>
                <dt>CSV Pack</dt>
                <dd className="bts-mono bts-num">$29 once · 4 left</dd>
              </div>
            </dl>

            <p>
              Suppose your RevOps team exports 210 outbound rows from HubSpot or Salesforce.
              Thirty-two rows are multiple contacts or regional subsidiaries sharing the same
              corporate domain (for example, <code className="bts-mono">acme.example</code> appears
              on three separate Account IDs with different owners and renewal quarters).
            </p>

            <ol className="bvw-steps">
              <li>
                <strong>Step 1 — Sanity-check 10 unique domains free:</strong> Drop a slice of your
                CSV into CSV Studio (no signup). Verify that repeated rows share one DoH lookup and
                rejoin cleanly beside your original <code className="bts-mono">Account_ID</code>,{' '}
                <code className="bts-mono">Owner</code>, and{' '}
                <code className="bts-mono">Segment</code> columns.
              </li>
              <li>
                <strong>Step 2 — Run all 178 unique domains in 1 paid batch:</strong> Unlock the $29
                USD one-time CSV Pack (Google sign-in stores your credits; Waffo receipt included).
                All 210 rows resolve in a single 250-domain batch—leaving 4 unused batches on your
                account with no expiration date.
              </li>
              <li>
                <strong>Step 3 — Triage before sequencing:</strong> Filter out prospects sitting on
                broken &gt;10-lookup SPF PermError records, segment Google Workspace vs. Microsoft
                365 vs. Proofpoint accounts, and export a UTF-8 BOM-safe CSV (or Clay JSON / Claude
                prompt) back to your team. Your full CSV and Account IDs never touch BulkTechStack
                servers.
              </li>
            </ol>

            <div className="bvw-rejoin-wrap">
              <table
                className="bvw-rejoin-table"
                aria-label="Illustrative 4-row CRM Account ID rejoin proof"
              >
                <thead>
                  <tr>
                    <th scope="col">
                      <code className="bts-mono">Account_ID</code> <em>(kept local)</em>
                    </th>
                    <th scope="col">
                      Input <code className="bts-mono">Website_URL</code>
                    </th>
                    <th scope="col">
                      Deduplicated Host <em>(queried via public DoH)</em>
                    </th>
                    <th scope="col" className="bvw-num-col">
                      DoH Queries Used
                    </th>
                    <th scope="col">Appended DNS &amp; Hygiene Signals</th>
                  </tr>
                </thead>
                <tbody>
                  {REJOIN_PROOF_ROWS.map((row) => (
                    <tr key={row.accountId} className={row.reused ? 'is-reused' : undefined}>
                      <th scope="row" className="bts-mono">
                        <span className="bvw-col-label" aria-hidden="true">
                          Account_ID (kept local)
                        </span>
                        {row.accountId}
                      </th>
                      <td className="bts-mono">
                        <span className="bvw-col-label" aria-hidden="true">
                          Input Website_URL
                        </span>
                        {row.inputUrl}
                      </td>
                      <td className="bts-mono">
                        <span className="bvw-col-label" aria-hidden="true">
                          Deduplicated Host (queried via public DoH)
                        </span>
                        {row.host}
                        {row.reused && (
                          <>
                            {' '}
                            <em>(reused)</em>
                          </>
                        )}
                      </td>
                      <td className="bts-mono bts-num bvw-num-col">
                        <span className="bvw-col-label" aria-hidden="true">
                          DoH Queries Used
                        </span>
                        {row.queries}
                      </td>
                      <td>
                        <span className="bvw-col-label" aria-hidden="true">
                          Appended DNS &amp; Hygiene Signals
                        </span>
                        {row.signals}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bw-actions">
              <a
                className="bts-btn bts-btn-primary"
                href="/csv-tech-stack-checker/"
                onClick={follow}
              >
                <FileSpreadsheet size={15} aria-hidden="true" />
                <span>Open CSV Studio (10 domains free)</span>
              </a>
              <a
                className="bts-btn bts-btn-secondary"
                href="/csv-batch-capacity-planner/"
                onClick={follow}
              >
                Estimate batches in Capacity Planner
              </a>
              <a
                className="bts-btn bts-btn-secondary"
                href="/bulk-spf-dmarc-checker/"
                onClick={follow}
              >
                <ShieldCheck size={15} aria-hidden="true" />
                <span>Run Bulk SPF/DMARC Audit</span>
              </a>
            </div>
          </div>
        </section>

        {/* Block 08 · Honest 4-Way Decision Cards */}
        <section className="bts-section bts-section-rule" aria-labelledby="bvw-decision-heading">
          <div className="bw-section-head">
            <h2 id="bvw-decision-heading" className="bts-display">
              When to choose BuiltWith, Wappalyzer, MXToolbox, or BulkTechStack
            </h2>
            <span className="bts-badge bts-mono">Honest 4-way workflow split</span>
          </div>

          <div className="mx-decision-grid">
            <div className="mx-decision-card">
              <h3>Choose BuiltWith if:</h3>
              <ul>
                <li>
                  You need to <strong>discover new companies from scratch</strong> by frontend
                  technology (e.g., all US ecommerce stores running Shopify Plus + a specific
                  checkout script).
                </li>
                <li>
                  You need <strong>multi-year historical technology timelines</strong> from archived
                  web crawls.
                </li>
                <li>
                  Your team runs continuous high-volume market research that justifies ~$295–$995/mo
                  (<em>verify vendor page</em>).
                </li>
              </ul>
            </div>

            <div className="mx-decision-card">
              <h3>Choose Wappalyzer if:</h3>
              <ul>
                <li>
                  You want a <strong>live browser extension</strong> to inspect JavaScript
                  frameworks, CMS, and marketing pixels while browsing sites.
                </li>
                <li>
                  You need <strong>automated, continuous CRM syncing</strong> and ongoing
                  webhook/API enrichment across thousands of sites every month.
                </li>
                <li>
                  Your cadence consumes monthly allowances consistently so 60-day credit expiration
                  / monthly resets aren&apos;t wasted (<em>verify vendor page</em>).
                </li>
              </ul>
            </div>

            <div className="mx-decision-card">
              <h3>Keep MXToolbox if:</h3>
              <ul>
                <li>
                  You need <strong>24/7 blacklist (RBL) alerting</strong> and{' '}
                  <strong>continuous DMARC RUA XML report ingestion</strong> after a domain goes
                  live.
                </li>
                <li>
                  You run deep single-domain SMTP handshake or inbox placement tests on a dedicated
                  core set of sending domains.
                </li>
              </ul>
            </div>

            <div className="mx-decision-card is-bts">
              <h3>Choose BulkTechStack if:</h3>
              <ul>
                <li>
                  You <strong>already have an authorized CSV of 10 to 250+ domains</strong> and want
                  live DNS, MX, SPF 10-lookup, DMARC, and 134 B2B vendor fingerprints in minutes.
                </li>
                <li>
                  You want <strong>1:1 lossless CRM Account ID rejoin</strong> in your browser
                  without granting CRM OAuth or uploading customer spreadsheets to a third-party
                  SaaS database.
                </li>
                <li>
                  You run periodic audits (quarterly lists, event exports, MSP onboarding) and
                  prefer <strong>$29 USD once for 5×250 unique domains</strong> with non-expiring
                  credits over a $250–$295/mo recurring bill.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Block 09 · Frequently Asked Questions (6 Q&As matching FAQPage JSON-LD 1:1) */}
        <section className="bts-section bts-section-rule" aria-labelledby="bvw-faq-heading">
          <div className="bw-faq">
            <div className="bw-faq-head">
              <h2 id="bvw-faq-heading" className="bts-display">
                Frequently asked questions
              </h2>
              <span className="bts-mono bts-subtle">
                {BUILTWITH_VS_WAPPALYZER_FAQS.length} answers
              </span>
            </div>
            <div className="bw-faq-list">
              {BUILTWITH_VS_WAPPALYZER_FAQS.map(([question, answer]) => (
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

        {/* Block 10 · Final Conversion Band & Related Comparison Cross-Links */}
        <section className="bts-section bts-section-rule" aria-labelledby="bvw-final-cta-heading">
          <div className="bvw-cta-band">
            <h2 id="bvw-final-cta-heading" className="bts-display">
              Stop paying $250+/month just to audit one spreadsheet.
            </h2>
            <p>
              Test 10 unique domains from your own CSV free in CSV Studio—no account required. Need
              up to 250 unique domains per batch? Unlock the $29 USD one-time CSV Pack (5 batches,
              zero expiry).
            </p>
            <div className="bw-actions bvw-cta-actions">
              <a
                className="bts-btn bts-btn-primary"
                href="/csv-tech-stack-checker/"
                onClick={follow}
              >
                Audit 10 domains free
              </a>
              <a
                className="bts-btn bts-btn-secondary"
                href="/pricing/#csv-pack"
                onClick={follow}
              >
                Unlock $29 CSV Pack (5×250)
              </a>
              <a className="bvw-text-cta" href="/dns-stack-decoder/" onClick={follow}>
                Inspect a single domain in DNS Stack Decoder
              </a>
            </div>
          </div>

          <div className="bvw-related">
            <h3 className="bts-display bvw-related-head">
              Related comparison guides &amp; verification docs
            </h3>
            <div className="bvw-related-grid">
              <a className="bvw-related-link" href="/vs-builtwith/" onClick={follow}>
                BulkTechStack vs BuiltWith (deep dive)
              </a>
              <a className="bvw-related-link" href="/wappalyzer-alternative/" onClick={follow}>
                Wappalyzer Alternative for Bulk CSV Lookups
              </a>
              <a className="bvw-related-link" href="/mxtoolbox-alternative/" onClick={follow}>
                MXToolbox Alternative for Bulk SPF &amp; DMARC Audits
              </a>
              <a className="bvw-related-link" href="/compare/" onClick={follow}>
                All Tech-Stack &amp; DNS Checkers Compared
              </a>
              <a className="bvw-related-link" href="/about/" onClick={follow}>
                Methodology &amp; DNS Signal Integrity
              </a>
              <a className="bvw-related-link" href="/privacy/" onClick={follow}>
                Privacy Policy &amp; Browser-Local DoH Boundary
              </a>
            </div>
          </div>
        </section>

        <p className="bw-note bw-disclaimer bts-section-rule">
          Written by BulkTechStack. BuiltWith, Wappalyzer, and MXToolbox are trademarks of their
          respective owners, used here strictly for identification and factual comparison.
          BulkTechStack is not affiliated with, sponsored by, or endorsed by any listed vendor. Public
          DNS records are protocol-level signals, not proof of active software contracts, spend, or
          guaranteed email deliverability. Competitor pricing verified against public vendor pages
          on January 2, 2027—always verify vendor page for current terms.
        </p>
      </div>
    </article>
  );
}
