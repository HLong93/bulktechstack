import type { MouseEvent } from 'react';
import { ChevronDown, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { canonicalUrl, PAGE_DESCRIPTIONS } from '../pageMeta';
import { TOTAL_CHECK_COUNT, TOTAL_VENDOR_COUNT } from '../engine/vendorCatalog';

const heading = 'BulkTechStack vs BuiltWith';
const path = '/vs-builtwith/';
const questions = [
  ['Does the $29 CSV Pack renew?',
    'No. You pay once for five batches of up to 250 unique domains each. Unused credits do not expire. Sign in with Google before payment and use the same account to recover your credits.'],
  ['Can I check a CSV for free?',
    'Yes. Check up to 10 unique domains per batch without an account. Include two rows with the same domain and different account IDs to test how the export rejoins your data.'],
  ['Can DNS tell me which shopping cart a store uses?',
    'Not reliably. A store can load checkout scripts without publishing a matching DNS record. Start with a website technology report and verify the relevant page.'],
  ['Does an SPF entry prove a company pays for a service?',
    'No. An SPF policy can authorize a sender long after a trial ends. Treat it as a reason to ask a question, not as evidence of a contract, usage or spend.'],
  ['Does my CSV leave the browser?',
    'BulkTechStack parses your CSV in the browser. It sends domain queries to external DNS resolvers, so checks are not offline. Use only authorized domains and remove unnecessary personal data.'],
  ['When should I choose BuiltWith instead?',
    'Choose BuiltWith if you need to discover new accounts by website technology, research adoption over time or investigate scripts on a site. Confirm that the plan covers the reports and exports you need.'],
] as const;

const article = {
  '@context': 'https://schema.org', '@type': 'Article', headline: heading,
  mainEntityOfPage: canonicalUrl(path), description: PAGE_DESCRIPTIONS[path],
  author: { '@type': 'Organization', name: 'BulkTechStack', url: canonicalUrl('/') },
  dateModified: '2026-12-30',
};
const faq = {
  '@context': 'https://schema.org', '@type': 'FAQPage',
  mainEntity: questions.map(([name, text]) => ({
    '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text },
  })),
};

const wireSpecimen = [
  { type: 'MX', cat: 'security', vendor: 'Proofpoint', wire: '10 mxa-001f.gslb.pphosted.com.' },
  { type: 'TXT', cat: 'ai', vendor: 'Anthropic', wire: 'anthropic-domain-verification=9x4k••••2m8p' },
  { type: 'TXT', cat: 'security', vendor: 'Okta', wire: 'okta-verification=3c7b••••81fa' },
  { type: '_dmarc', cat: 'cloud', vendor: 'DMARC p=reject', wire: 'v=DMARC1; p=reject; rua=mailto:dmarc@acme.example' },
] as const;

const rows = [
  ['Starting point', 'A list of domains or an existing CRM export you already own.', 'A website, a technology or a market you want to explore.'],
  ['Vendor coverage', `${TOTAL_VENDOR_COUNT} B2B vendor fingerprints across AI, IAM, security, cloud, CRM and workspace, plus RFC 7208 SPF and DMARC checks (${TOTAL_CHECK_COUNT} total).`, 'Broad index of public website technologies including frontend JavaScript libraries, ecommerce carts, analytics tags and hosting signals.'],
  ['Evidence', 'Live public DNS records (MX, TXT, NS, CNAME, CAA, _dmarc) queried directly via browser DoH.', 'Server-crawled website technology profiles compiled from page scripts, HTTP headers and historical scans.'],
  ['Output & rejoin', 'An enriched UTF-8 CSV preserving all Account IDs and custom columns, checking duplicate domains once.', 'Site profiles, adoption trends and filtered prospect lists, exported as separate crawler files.'],
  ['Privacy & login', 'Zero login to test 10 unique domains. CSV files stay in browser memory with zero server domain storage.', 'Account sign-in required for bulk list exports; domain uploads and reports are processed on BuiltWith servers.'],
  ['Cost', 'Free for 10 unique domains per batch. $29 once for five batches of up to 250 each (1,250 unique hosts). No monthly fee.', 'Free individual site lookups. The Basic subscription is listed at $295 per month ($3,540/yr) with monthly billing.'],
] as const;

// Rendered at build time and on client navigation. Native links and disclosures also work without JS.
export default function BuiltWithPage({ onNavigate }: { onNavigate?: (path: string) => void }) {
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (!onNavigate || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(event.currentTarget.pathname + event.currentTarget.hash);
  }
  return (
    <article className="cmp-root bw-guide">
      {[article, faq].map(data => (
        <script key={data['@type']} type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replaceAll('<', '\\u003c') }} />
      ))}
      <header className="cmp-hero">
        <div className="bts-container">
          <div className="bw-crumb-bar">
            <a className="cmp-tab" href="/compare/" onClick={follow}>All comparisons</a>
            <span className="cmp-tab is-active" aria-current="page">BulkTechStack vs BuiltWith</span>
          </div>
          <div className="bw-split">
            <div className="bw-hero-copy">
              <h1 className="bts-page-title">{heading}</h1>
              <p className="bts-page-lead">
                Already have a CRM territory or event CSV? BulkTechStack enriches your domain list
                with <span className="bts-num">{TOTAL_VENDOR_COUNT}</span> B2B DNS vendor
                fingerprints and zero server retention — for $29 once instead of a $295/month
                crawler plan. If you need to discover stores by checkout script, start with BuiltWith.
              </p>
              <div className="bw-actions">
                <a className="bts-btn bts-btn-primary bts-btn-lg" href="/csv-tech-stack-checker/" onClick={follow}>
                  <FileSpreadsheet size={16} aria-hidden="true" />
                  <span>Check 10 domains free</span>
                </a>
                <a className="bts-btn bts-btn-secondary bts-btn-lg" href="/pricing/#csv-pack" onClick={follow}>
                  Get 5 CSV batches ($29 once)
                </a>
              </div>
              <p className="bw-hero-trust">
                <ShieldCheck size={14} aria-hidden="true" />
                <span>Zero login for free 10-host test. CSV parsed locally in browser memory.</span>
              </p>
            </div>
            <aside className="bw-sample" aria-label="Illustrative multi-record DNS evidence plate">
              <div className="bw-sample-head">
                <span className="bts-mono">Illustrative DNS wire capture · acme.example</span>
                <span className="bts-badge bts-badge-signal bts-mono">DNS-only signals</span>
              </div>
              <div className="bw-sample-rows">
                {wireSpecimen.map((row) => (
                  <div key={`${row.type}-${row.vendor}`} className="bw-sample-row">
                    <div className="bw-sample-row-top">
                      <span className="bts-badge bts-mono" data-cat={row.cat}>{row.type}</span>
                      <strong>{row.vendor}</strong>
                    </div>
                    <code>{row.wire}</code>
                  </div>
                ))}
              </div>
              <div className="bw-sample-notes">
                <p>
                  Apex DNS exposes back-office mail gateways, AI workspaces, IAM verification, and
                  DMARC enforcement without loading a single webpage. It tells you nothing about
                  frontend checkout scripts.
                </p>
                <div className="bw-sample-boundary bts-mono">
                  <span><i className="bts-status-dot is-ok" aria-hidden="true" />{TOTAL_VENDOR_COUNT} B2B DNS fingerprints</span>
                  <span><i className="bts-status-dot is-neutral" aria-hidden="true" />Checkout JS not in DNS</span>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </header>

      <div className="bts-container">
        {/* Swiss Proportional Cost-Scale & Privacy Anchor */}
        <section className="bts-section bw-anchor-section" aria-label="Cost and privacy summary">
          <div className="tariff-ledger">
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
                      5 batches of up to 250 unique domains each (1,250 unique hosts, about
                      $0.023/host). Unused credits roll forward with no expiration date.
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
                      Recurring subscription designed for website technology lookup, script
                      tracking, and reverse prospect discovery.
                    </p>
                  </div>
                </div>
              </div>

              <div className="tariff-spec-pane">
                <div className="tariff-pane-head">
                  <span>Zero-retention boundary</span>
                  <span>RFC 8484 DoH</span>
                </div>
                <dl className="tariff-spec-list">
                  <div>
                    <dt>B2B DNS fingerprints</dt>
                    <dd className="bts-mono bts-num">{TOTAL_VENDOR_COUNT} + SPF/DMARC</dd>
                  </div>
                  <div>
                    <dt>Free 10-host test</dt>
                    <dd className="bts-mono">Zero login</dd>
                  </div>
                  <div>
                    <dt>Server domain storage</dt>
                    <dd className="bts-mono bts-num">0 rows stored</dd>
                  </div>
                </dl>
                <p className="tariff-spec-note">
                  Account IDs and custom CSV columns never leave local browser memory.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="bts-section bts-section-rule">
          <div className="bw-section-head">
            <h2 className="bts-display">What each tool can tell you</h2>
            <span className="bts-badge bts-mono">Verified Dec 30, 2026</span>
          </div>
          <div className="bw-table-wrap">
            <table className="bw-table" aria-label="BulkTechStack and BuiltWith comparison">
              <thead>
                <tr>
                  <th scope="col">Dimension</th>
                  <th scope="col" className="is-bts">BulkTechStack</th>
                  <th scope="col">BuiltWith</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, dns, web]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td className="is-bts"><span aria-hidden="true">BulkTechStack</span>{dns}</td>
                    <td><span aria-hidden="true">BuiltWith</span>{web}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bw-callout">
            <p>For example, a checkout page might load a payment provider’s JavaScript while the store’s DNS shows only its mail gateway and enterprise AI/SSO verification tokens. A BuiltWith profile can help you identify that frontend script. Verify it on the relevant page: a profile may combine several sources and need not reflect today’s checkout.</p>
          </div>
          <p className="bw-note">Prices in USD, checked December 30, 2026. See <a href="/pricing/" onClick={follow}>CSV Pack terms</a> and <a href="https://builtwith.com/plans">BuiltWith plans</a> for current limits. These prices cover different tasks, not equivalent plans.</p>
        </section>

        <section className="bts-section bts-section-rule bw-split bw-lower">
          <div className="bw-scenario">
            <h2 className="bts-display">Take a list of 184 exhibitors</h2>
            <dl className="bw-metrics" aria-label="Worked exhibitor batch sizing">
              <div>
                <dt>Free test</dt>
                <dd className="bts-mono bts-num">10 hosts</dd>
                <small>$0, zero login</small>
              </div>
              <div>
                <dt>Full sweep</dt>
                <dd className="bts-mono bts-num">184 / 250</dd>
                <small>1 batch credit</small>
              </div>
              <div>
                <dt>CSV Pack</dt>
                <dd className="bts-mono bts-num">$29 once</dd>
                <small>4 batches left</small>
              </div>
            </dl>
            <p>Suppose each exhibitor has a distinct domain. To route accounts by mail security, AI adoption, or IAM stack, try ten first with zero login. Keep your Account ID and domain column, then inspect the raw DNS record behind every match.</p>
            <p>If the evidence helps, all 184 domains fit inside one paid batch. Your entire outlay is $29 once — less than one-tenth of a single $295 BuiltWith month — with four 250-host batches (1,000 more unique domains) remaining for future lists. If you need to discover new exhibitors by shopping cart, buying DNS checks will not answer that question.</p>
            <div className="bw-sweep-compare" aria-label="One-sweep cost comparison">
              <div className="bw-sweep-row is-bts">
                <span>BulkTechStack CSV Pack</span>
                <strong className="bts-mono bts-num">$29 once</strong>
                <small>1 batch used · 4 batches left forever</small>
              </div>
              <div className="bw-sweep-row">
                <span>BuiltWith Basic (1 month)</span>
                <strong className="bts-mono bts-num">$295 / mo</strong>
                <small>Recurring plan · 10× higher first-month outlay</small>
              </div>
            </div>
            <div className="bw-scenario-cta">
              <a className="bts-btn bts-btn-primary" href="/csv-tech-stack-checker/" onClick={follow}>
                Test 10 hosts free in CSV Studio
              </a>
              <a className="bts-btn bts-btn-secondary" href="/pricing/#csv-pack" onClick={follow}>
                Buy CSV Pack ($29 once)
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
                  <summary><span>{question}</span><ChevronDown size={16} aria-hidden="true" /></summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <p className="bw-note bw-disclaimer bts-section-rule">Written by BulkTechStack. BuiltWith is a trademark of its respective owner, used here only for identification and comparison. BulkTechStack is not affiliated with, sponsored by or endorsed by BuiltWith.</p>
      </div>
    </article>
  );
}
