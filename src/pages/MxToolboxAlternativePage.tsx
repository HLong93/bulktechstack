import type { MouseEvent } from 'react';
import { ChevronDown, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { isStaticDocumentPath } from '../normalizeRoutePath';
import { canonicalUrl, PAGE_DESCRIPTIONS } from '../pageMeta';
import { TOTAL_VENDOR_COUNT } from '../engine/vendorCatalog';

const heading = 'The MXToolbox Alternative Built for Bulk CSV Audits (Not Single-Domain Clicking)';
const path = '/mxtoolbox-alternative/';

const questions = [
  [
    'Can BulkTechStack replace MXToolbox for ongoing DMARC RUA report monitoring?',
    'No. BulkTechStack inspects live public DNS records (MX, TXT, SPF, _dmarc, NS, CAA, CNAME) at the moment you run a batch. Use it for fast bulk triage and CSV enrichment, and keep a dedicated monitoring platform like MXToolbox for continuous RUA XML ingestion and blacklist alerts.',
  ],
  [
    'Does my CSV file get uploaded to BulkTechStack servers?',
    'No. CSV Studio parses your spreadsheet, deduplicates domains, and rejoins your Account IDs locally in your browser. Live domain lookups are sent directly from your browser to public DNS-over-HTTPS resolvers (dns.google and cloudflare-dns.com), so domain names and your IP reach those resolvers as with any DNS query.',
  ],
  [
    'How much does BulkTechStack cost for bulk lists?',
    'You can scan up to 10 unique domains per batch for free — no credit card required. For larger audits, the CSV Pack is $29 one-time and gives you 5 batches of up to 250 unique domains each (no monthly subscription or auto-renewal; Google sign-in is used at checkout to save your pack).',
  ],
  [
    'Does BulkTechStack catch the RFC 7208 10-DNS-lookup SPF limit?',
    'Yes. BulkTechStack evaluates nested SPF lookup counts, flags records exceeding the 10-lookup ceiling, and highlights duplicate v=spf1 TXT records and risky +all directives across the whole batch.',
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
    { '@type': 'ListItem', position: 3, name: 'MXToolbox Alternative', item: canonicalUrl(path) },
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
    'Primary strength',
    `Point-in-time bulk CSV snapshots combining SPF/DMARC/MX hygiene with ${TOTAL_VENDOR_COUNT} B2B vendor DNS fingerprints.`,
    'Single-domain diagnostics plus continuous blacklist monitoring, DMARC RUA report processing, and inbox delivery analytics.',
  ],
  [
    'Bring-your-own CSV rejoin',
    'Yes — parses CSV in browser, deduplicates repeated domains, and rejoins results 1:1 next to your original Account IDs & custom columns.',
    'Free tier is built around single-domain lookups; bulk/continuous management sits on paid plans.',
  ],
  [
    'RFC 7208 SPF 10-lookup check',
    'Built-in 10-lookup gauge, duplicate v=spf1 detection, and +all PermError flags across your whole batch.',
    'Deep single-domain SPF & SuperTool diagnostics per query.',
  ],
  [
    'Continuous blacklist & RUA alerts',
    'Not included. BulkTechStack is a snapshot & triage tool, not a 24/7 RUA XML aggregator or RBL alerting daemon.',
    'Core strength — free weekly 1-domain blacklist monitor; Delivery Center ($129/mo) adds DMARC reporting & monthly inbox placement tests.',
  ],
  [
    'Privacy boundary',
    'Your full CSV and Account IDs stay in your browser; live public DoH queries (dns.google / cloudflare-dns.com) resolve the authorized domains.',
    'Web lookups and monitoring accounts processed via MXToolbox servers (see vendor privacy policy).',
  ],
  [
    'Pricing model (Jan 2027)',
    'Free: up to 10 unique domains per batch. CSV Pack: $29 one-time for 5 batches of up to 250 unique domains each (no subscription).',
    'Free single-domain lookups + 1-domain weekly blacklist monitor; paid monitoring tiers such as Delivery Center at $129/mo.',
  ],
] as const;

export default function MxToolboxAlternativePage({ onNavigate }: { onNavigate?: (path: string) => void }) {
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    const href = event.currentTarget.pathname + event.currentTarget.hash;
    if (isStaticDocumentPath(href)) return;
    if (!onNavigate || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(href);
  }

  return (
    <article className="cmp-root bw-guide">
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
            <a className="cmp-tab" href="/builtwith-vs-wappalyzer/" onClick={follow}>BuiltWith vs Wappalyzer</a>
            <a className="cmp-tab" href="/vs-builtwith/" onClick={follow}>vs BuiltWith</a>
            <a className="cmp-tab" href="/wappalyzer-alternative/" onClick={follow}>vs Wappalyzer</a>
            <span className="cmp-tab is-active" aria-current="page">MXToolbox Alternative</span>
          </div>

          <div className="bw-split">
            <div className="bw-hero-copy">
              <h1 className="bts-page-title">{heading}</h1>
              <p className="bts-page-lead">
                MXToolbox is great when you need to inspect one domain or keep weekly blacklist alerts running.
                When a client hands you a 200-domain spreadsheet and asks which accounts use Microsoft 365, fail
                SPF’s 10-lookup limit, or sit at <code className="bts-mono">p=none</code>, clicking one domain at
                a time doesn’t scale. BulkTechStack audits your CSV locally over live RFC 8484 DNS-over-HTTPS and
                returns results right beside your original Account IDs.
              </p>
              <div className="bw-actions">
                <a className="bts-btn bts-btn-primary bts-btn-lg" href="/bulk-spf-dmarc-checker/" onClick={follow}>
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>Audit 10 domains free</span>
                </a>
                <a className="bts-btn bts-btn-secondary bts-btn-lg" href="/csv-tech-stack-checker/" onClick={follow}>
                  <FileSpreadsheet size={16} aria-hidden="true" />
                  <span>Open CSV Tech Stack Studio</span>
                </a>
              </div>
              <p className="bw-note">
                Free up to 10 unique domains/batch. Need larger lists? CSV Pack is $29 one-time (5 batches × 250
                domains). No monthly subscription.
              </p>
            </div>

            <aside className="bw-sample" aria-label="Illustrative bulk SPF and DMARC wire snapshot">
              <div className="bw-sample-head">
                <span className="bts-mono">Illustrative bulk CSV triage wire proof</span>
                <span className="bts-badge bts-mono" data-cat="security">SPF · DMARC · MX</span>
              </div>
              <div className="bw-sample-wire mx-wire-stack">
                <code>acme.example. MX 10 aspmx.l.google.com.</code>
                <code>acme.example. TXT &quot;v=spf1 include:_spf.google.com include:hubspot.net ...&quot;  [11/10!]</code>
                <code>_dmarc.acme.example. TXT &quot;v=DMARC1; p=none; rua=mailto:dmarc@acme.example&quot;</code>
              </div>
              <div className="bw-sample-notes">
                <p>
                  One pass checks <strong>mail routing</strong>, flags <strong>RFC 7208 11/10 SPF PermErrors</strong>,
                  and maps <strong>{TOTAL_VENDOR_COUNT} B2B vendor DNS clues</strong> right back to your CRM Account IDs.
                </p>
                <div className="bw-sample-boundary bts-mono">
                  <span><i className="bts-status-dot is-ok" aria-hidden="true" />CSV &amp; Account IDs stay local</span>
                  <span><i className="bts-status-dot is-neutral" aria-hidden="true" />Not a 24/7 RUA/RBL monitor</span>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </header>

      <div className="bts-container">
        <section className="bts-section" aria-labelledby="mx-pain-heading">
          <div className="bw-section-head">
            <h2 id="mx-pain-heading" className="bts-display">Single-Domain Diagnostics vs. Spreadsheet-Scale Triage</h2>
            <span className="bts-badge bts-mono">Deliverability · MSP · RevOps</span>
          </div>
          <p>
            Deliverability consultants, MSPs, and RevOps teams usually bump into the same three friction points
            when they outgrow one-off MXToolbox tabs:
          </p>
          <ol className="mx-pain-grid">
            <li className="mx-pain-card">
              <span className="bts-mono mx-pain-num" aria-hidden="true">01</span>
              <h3>One-by-one lookups break down past ten domains</h3>
              <p>
                Copying MX, SPF, and DMARC outputs into a spreadsheet manually is slow and error-prone during
                client onboarding or M&amp;A handoffs.
              </p>
            </li>
            <li className="mx-pain-card">
              <span className="bts-mono mx-pain-num" aria-hidden="true">02</span>
              <h3>Mail hygiene and B2B stack context belong in one pass</h3>
              <p>
                Knowing a domain’s MX points to Proofpoint or Google Workspace, its SPF includes HubSpot and
                Zendesk, and its SPF lookup count is 11/10 answers security and RevOps questions together.
              </p>
            </li>
            <li className="mx-pain-card">
              <span className="bts-mono mx-pain-num" aria-hidden="true">03</span>
              <h3>No $129/month monitoring suite needed for a snapshot</h3>
              <p>
                Paying for ongoing inbox-placement and RUA aggregation makes sense for continuous operations, not
                for a quick pre-migration or territory audit.
              </p>
            </li>
          </ol>
        </section>

        <section className="bts-section bts-section-rule" aria-labelledby="mx-table-heading">
          <div className="bw-section-head">
            <h2 id="mx-table-heading" className="bts-display">BulkTechStack vs. MXToolbox at a Glance</h2>
            <span className="bts-badge bts-mono">Verified Jan 2, 2027</span>
          </div>
          <div className="bw-table-wrap">
            <table className="bw-table" aria-label="BulkTechStack and MXToolbox comparison">
              <thead>
                <tr>
                  <th scope="col">Capability</th>
                  <th scope="col" className="is-bts">BulkTechStack</th>
                  <th scope="col">MXToolbox</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, bts, mxt]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td className="is-bts">
                      <span aria-hidden="true">BulkTechStack</span>
                      {bts}
                    </td>
                    <td>
                      <span aria-hidden="true">MXToolbox</span>
                      {mxt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="bw-note">
            Disclosure: We publish BulkTechStack. This independent comparison reflects publicly documented features
            of MXToolbox as of January 2027. MXToolbox is the trademark of its respective owner and is used solely
            to identify the service; BulkTechStack is not affiliated with, sponsored by, or endorsed by MXToolbox.
          </p>
        </section>

        <section className="bts-section bts-section-rule" aria-labelledby="mx-decision-heading">
          <div className="bw-section-head">
            <h2 id="mx-decision-heading" className="bts-display">When to Keep MXToolbox vs. When to Use BulkTechStack</h2>
            <span className="bts-badge bts-mono">Honest workflow boundary</span>
          </div>
          <div className="mx-decision-grid">
            <div className="mx-decision-card">
              <h3>Keep MXToolbox if:</h3>
              <ul>
                <li>
                  You need <strong>ongoing blacklist (RBL) alerting</strong>, SMTP server diagnostics, header
                  analysis, or continuous <strong>DMARC RUA/RUF XML report aggregation</strong> after a domain goes live.
                </li>
              </ul>
            </div>
            <div className="mx-decision-card is-bts">
              <h3>Use BulkTechStack if:</h3>
              <ul>
                <li>
                  You already have a <strong>CSV of 10 to 250+ authorized domains</strong> and want a fast,
                  side-by-side SPF, MX, DMARC, and tech-stack snapshot without a monthly subscription.
                </li>
                <li>
                  You want <strong>lossless CRM column preservation</strong> so you never have to VLOOKUP enrichment
                  outputs back to Account IDs.
                </li>
                <li>
                  You want a clean triage table before deciding which client domains actually need ongoing paid
                  DMARC monitoring.
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section className="bts-section bts-section-rule bw-split bw-lower">
          <div className="bw-scenario">
            <h2 className="bts-display">What a Client Handoff Snapshot Looks Like</h2>
            <dl className="bw-metrics" aria-label="180-row client onboarding snapshot metrics">
              <div>
                <dt>Free test</dt>
                <dd className="bts-mono bts-num">10 unique</dd>
              </div>
              <div>
                <dt>Onboarding CSV</dt>
                <dd className="bts-mono bts-num">180 rows</dd>
              </div>
              <div>
                <dt>CSV Pack</dt>
                <dd className="bts-mono bts-num">$29 · 5×250</dd>
              </div>
            </dl>
            <p>
              Drop a 180-row RevOps or MSP onboarding CSV into{' '}
              <a href="/csv-tech-stack-checker/" onClick={follow}>CSV Studio</a> and select the domain column.
              If three contacts share <code className="bts-mono">acme.example</code>, BulkTechStack resolves it once
              via hedged <code className="bts-mono">dns.google</code> + <code className="bts-mono">cloudflare-dns.com</code>{' '}
              DoH and maps the exact result back to all three rows without losing your Account ID or owner columns.
            </p>
            <p>
              Side-by-side columns distinguish a domain publishing a null MX (<code className="bts-mono">0 .</code>,
              explicitly declining mail) from a lookup returning no MX record, flag <code className="bts-mono">&gt;10</code>{' '}
              SPF lookups or duplicate <code className="bts-mono">v=spf1</code> TXT records, and surface{' '}
              {TOTAL_VENDOR_COUNT} MIT-clean vendor hints. Click any domain in the{' '}
              <a href="/dns-stack-decoder/" onClick={follow}>DNS Stack Decoder</a> to inspect raw TXT/MX/DMARC wire
              evidence, or run focused checks in <a href="/bulk-mx-lookup/" onClick={follow}>Bulk MX Lookup</a>,{' '}
              <a href="/bulk-dmarc-checker/" onClick={follow}>Bulk DMARC Checker</a>, and{' '}
              <a href="/bulk-dkim-checker/" onClick={follow}>Bulk DKIM Checker</a>.
            </p>
            <div className="bw-callout">
              <p>
                Note: Public DNS signals provide protocol-level clues, not proof of active software spend or
                guaranteed email deliverability. Read our full <a href="/about/" onClick={follow}>signal integrity notes</a>.
              </p>
            </div>
            <div className="bw-actions">
              <a className="bts-btn bts-btn-primary" href="/bulk-spf-dmarc-checker/" onClick={follow}>
                Run Free Bulk SPF/DMARC Check
              </a>
              <a className="bts-btn bts-btn-secondary" href="/pricing/#csv-pack" onClick={follow}>
                View $29 CSV Pack Details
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

        <p className="bw-note bw-disclaimer bts-section-rule">
          Written by BulkTechStack. MXToolbox is a trademark of its respective owner, used here only for
          identification and comparison. BulkTechStack is not affiliated with, sponsored by, or endorsed by MXToolbox.
        </p>
      </div>
    </article>
  );
}
