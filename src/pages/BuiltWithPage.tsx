import type { MouseEvent } from 'react';
import { ChevronDown, FileSpreadsheet } from 'lucide-react';
import { canonicalUrl, PAGE_DESCRIPTIONS } from '../pageMeta';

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

const rows = [
  ['Starting point', 'A list of domains or an existing CRM export.', 'A website, a technology or a market you want to explore.'],
  ['Evidence', 'Live public DNS records, including MX mail routes and SPF sender policies in TXT records.', 'Website technology profiles, including page-level signals such as JavaScript libraries, tags and ecommerce tools.'],
  ['Output', 'An enriched CSV with your account IDs and original rows, even when domains repeat.', 'Site profiles, technology trends and filtered lists of prospects, depending on the plan.'],
  ['Cost', 'Free for 10 unique domains per batch. $29 once for five batches of up to 250 each. No monthly fee.', 'Free individual site lookups. The Basic subscription is listed at $295 per month with monthly billing.'],
] as const;

// Rendered at build time and on client navigation. Native links and disclosures also work without JS.
export default function BuiltWithPage({ onNavigate }: { onNavigate?: (path: string) => void }) {
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (!onNavigate || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(event.currentTarget.pathname + event.currentTarget.search + event.currentTarget.hash);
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
            <a className="cmp-tab" href="/builtwith-vs-wappalyzer/" onClick={follow}>BuiltWith vs Wappalyzer</a>
            <span className="cmp-tab is-active" aria-current="page">BulkTechStack vs BuiltWith</span>
            <a className="cmp-tab" href="/mxtoolbox-alternative/" onClick={follow}>vs MXToolbox</a>
          </div>
          <div className="bw-split">
            <div className="bw-hero-copy">
              <h1 className="bts-page-title">{heading}</h1>
              <p className="bts-page-lead">
                Already have a list of companies? Use BulkTechStack to check how their domains handle email.
                If you need to find stores that run a particular checkout platform, start with BuiltWith.
              </p>
              <div className="bw-actions">
                <a className="bts-btn bts-btn-primary" href="/csv-tech-stack-checker/" onClick={follow}>
                  <FileSpreadsheet size={15} aria-hidden="true" />
                  <span>Check 10 domains free</span>
                </a>
                <a className="bts-btn bts-btn-secondary" href="/csv-tech-stack-checker/?demo=agency-120" onClick={follow}>
                  Launch 120-account sample
                </a>
                <a className="bts-btn bts-btn-secondary" href="/pricing/#csv-pack" onClick={follow}>View CSV Pack · $29 once</a>
              </div>
            </div>
            <aside className="bw-sample" aria-label="Illustrative DNS record">
              <div className="bw-sample-head">
                <span className="bts-mono">Illustrative DNS wire record</span>
                <span className="bts-badge bts-mono" data-cat="security">MX</span>
              </div>
              <div className="bw-sample-wire">
                <code>shop.example. MX 10 mail.example.</code>
              </div>
              <div className="bw-sample-notes">
                <p>Incoming mail goes to <strong>mail.example</strong>. This could be a gateway. It tells you nothing about the store’s checkout scripts.</p>
                <div className="bw-sample-boundary bts-mono">
                  <span><i className="bts-status-dot is-ok" aria-hidden="true" />Mail route visible in DNS</span>
                  <span><i className="bts-status-dot is-neutral" aria-hidden="true" />Checkout JS not in DNS</span>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </header>
      <div className="bts-container">
        <section className="bts-section">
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
            <p>For example, a checkout page might load a payment provider’s JavaScript while the store’s DNS shows only its mail gateway. A BuiltWith profile can help you identify that script. Verify it on the relevant page: a profile may combine several sources and need not reflect today’s checkout.</p>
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
              </div>
              <div>
                <dt>Full list</dt>
                <dd className="bts-mono bts-num">184 / 250</dd>
              </div>
              <div>
                <dt>CSV Pack</dt>
                <dd className="bts-mono bts-num">$29 · 4 left</dd>
              </div>
            </dl>
            <p>Suppose each exhibitor has a distinct domain. To route accounts to your email team, try ten first. Keep an account ID and the domain, then inspect the mail records behind each match.</p>
            <p>If the evidence helps, all 184 domains fit in one paid batch. Your first purchase still costs $29, with four batches left. If you need to find more exhibitors by shopping cart, buying more DNS checks won’t answer that question.</p>
            <div className="bw-scenario-cta">
              <a className="bts-btn bts-btn-secondary" href="/csv-tech-stack-checker/" onClick={follow}>Try your own sample in CSV Studio</a>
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
