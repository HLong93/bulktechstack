import { ChevronDown, FileSpreadsheet } from 'lucide-react';
import { FREE_ROWS, PACK_ROWS } from '../credits';

const examples = [
  ['Shopify', 'CNAME', 'shops.myshopify.com', 'Which storefront handles checkout?', 'crm'],
  ['HubSpot', 'TXT', 'hs-domain-verification-…', 'Who routes new form submissions?', 'crm'],
  ['Intercom', 'CNAME', 'custom.intercom.help', 'Who manages the help center?', 'workspace'],
  ['Cloudflare', 'NS', '…ns.cloudflare.com', 'Who can approve a DNS change?', 'cloud'],
] as const;

const questions = [
  ['Does a HubSpot signal identify the prospect’s CRM?', 'Not reliably. A team can verify a domain for marketing while sales uses another system. Keep the confirmed CRM field intact.'],
  ['Can I check 500 unique domains in one run?', `No. After deduplication, split 500 unique domains into two batches of ${PACK_ROWS}. A one-time $29 CSV Pack includes five batch credits. There is no subscription.`],
  ['Does a mail result verify a contact’s email address?', 'No. Mail routing and sender authorization do not verify a person, a mailbox or inbox delivery. Keep personal contact data out of the check.'],
  ['Should my agency drop a prospect with no match?', 'No. A headless storefront or a third-party help site can leave few clues on the main domain. Mark the account for manual review and ask the client which domains are in scope.'],
];

export function Outbound() {
  const schema = {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: questions.map(([name, text]) => ({
      '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text },
    })),
  };
  return <>
    <section className="bts-page-head prospect-hero-band">
      <div className="bts-container-wide resource-split prospect-intro">
        <div className="prospect-hero-copy">
          <h1 className="bts-page-title">500 prospect domains. Which accounts deserve a closer look?</h1>
          <p className="bts-page-lead">For outbound SDRs and agencies: sort your CSV by Shopify, HubSpot, Intercom and Cloudflare signals before you choose a pitch. Bring a question to the call, not a guess about the buyer’s stack.</p>
          <div className="resource-actions">
            <a className="bts-btn bts-btn-primary" href="/csv-tech-stack-checker/"><FileSpreadsheet size={16} aria-hidden="true" />Check {FREE_ROWS} domains free</a>
            <a className="bts-btn bts-btn-secondary" href="/pricing/">See CSV Pack pricing</a>
          </div>
        </div>
        <figure className="signal-examples">
          <figcaption>
            <span>From DNS evidence to a discovery question</span>
            <span className="bts-badge bts-mono">4 patterns</span>
          </figcaption>
          {examples.map(([name, type, record, prompt, cat]) => <div key={name} className="signal-example-row" data-cat={cat}>
            <div className="signal-example-head">
              <strong>{name}</strong>
              <span className="bts-badge bts-mono" data-cat={cat}>{type}</span>
              <code>{record}</code>
            </div>
            <p>{prompt}</p>
          </div>)}
        </figure>
      </div>
    </section>

    <div className="bts-container-wide resource-body">
      <section className="prospect-workflow">
        <div className="prospect-section-head">
          <h2>Clean the list without losing account history</h2>
          <span className="bts-mono bts-subtle">3-step CRM workflow</span>
        </div>
        <ol>
          <li><h3>Keep the account ID</h3><p>Copy your source sheet. Pair each ID with a public domain. Remove paths, tracking parameters and contact details. Replace event directory links with each exhibitor’s own site.</p></li>
          <li><h3>Run a small batch</h3><p>Preview the Domain column in CSV Studio. Test a known customer, a new prospect and a shared brand domain. Check invalid rows and the unique host count before splitting a large file.</p></li>
          <li><h3>Filter and rejoin</h3><p>In the export, filter <strong>Detected Vendors</strong> by name. Review <strong>Evidence Excerpts</strong> and <strong>Checked (UTC)</strong>. Join by account ID, keeping new clues separate from confirmed CRM fields.</p></li>
        </ol>
        <p className="prospect-legal-note">Before outreach, apply your legal basis, suppression list and opt-out rules. A DNS match is not consent.</p>
      </section>

      <section className="prospect-faq">
        <div className="prospect-faq-aside">
          <h2>Before the next list import</h2>
          <p>Four guardrails for keeping DNS clues separated from buyer-confirmed CRM fields.</p>
          <div className="resource-actions">
            <a href="/csv-tech-stack-checker/" className="bts-btn bts-btn-primary">Open CSV Studio</a>
            <a href="/help/#csv-format" className="bts-btn bts-btn-secondary">Check the CSV format</a>
          </div>
        </div>
        <div className="resource-ledger">
          {questions.map(([question, answer]) => <details key={question} className="resource-question">
            <summary>{question}<ChevronDown size={17} aria-hidden="true" /></summary><p>{answer}</p>
          </details>)}
        </div>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll('<', '\\u003c') }} />
      </section>
    </div>
  </>;
}
