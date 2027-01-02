import { ChevronDown, Mail, Search } from 'lucide-react';
import { FREE_ROWS, PACK_ROWS } from '../credits';

const articles = [
  {
    id: 'csv-format', category: 'CSV imports',
    question: 'What CSV format should I use?',
    answer: 'Export a UTF-8 CSV with a header row and one public host per row. Keep an Account ID column for the trip back to your CRM. Each file must be 10 MB or smaller.',
    next: 'Try a file with the header Account ID,Domain and a row like 001,example.com. Check that the preview shows two columns. Quote cells containing commas. Export from your spreadsheet app rather than renaming an .xlsx file.',
    link: '/csv-tech-stack-checker/', label: 'Open CSV Studio',
  },
  {
    id: 'domain-limit', category: 'CSV imports',
    question: 'How many domains can I check in one batch?',
    answer: `The free limit is ${FREE_ROWS} unique domains per batch. A CSV Pack credit covers up to ${PACK_ROWS}. Split 500 distinct domains into two groups of 250.`,
    next: 'Check the unique host count before running a batch. Two accounts can share a domain: the scanner checks it once and keeps both source rows in the export. Correct invalid or blank cells separately.',
    link: '/for-outbound-sdrs/', label: 'Clean a prospect list',
  },
  {
    id: 'dns-match', category: 'DNS signals',
    question: 'Does a DNS match prove a company uses a product?',
    answer: 'No. It means a public record matches a vendor pattern. An MX record can point to an inbound mail gateway, while an SPF entry authorizes a sender. Neither confirms a paid account.',
    next: 'Read Evidence Excerpts and Checked (UTC) together. Keep the clue separate from buyer-confirmed fields. A legacy record can outlast a contract, and a match never grants permission to contact someone.',
    link: '/about/', label: 'Read the methodology',
  },
  {
    id: 'wappalyzer-coverage', category: 'DNS signals',
    question: 'Why does fingerprint coverage differ from Wappalyzer?',
    answer: 'BulkTechStack checks public DNS records, not the scripts and page content a browser extension can inspect. A chat widget may appear in Wappalyzer without leaving a recognizable DNS fingerprint. DNS may reveal a mail service that a webpage does not.',
    next: 'Compare the same hostname at the same time. Check whether the service runs on a subdomain such as help.example.com. Treat a missing match as unknown, not proof that a vendor is absent.',
    link: '/wappalyzer-alternative/', label: 'Compare the two approaches',
  },
  {
    id: 'dns-timeout', category: 'DNS signals',
    question: 'How do I retry a DNS timeout or HTTP error?',
    answer: 'Check whether the batch is still running before you retry. The scanner sends DNS queries over HTTPS. An HTTP error can come from the resolver connection, not the prospect’s website.',
    next: 'Keep completed rows. Wait before retrying a rate limit (HTTP 429), then test one failed host on an approved network. If failures persist, ask IT whether dns.google and cloudflare-dns.com are reachable. Share the status, browser and time, not your list.',
    link: '/', label: 'Check one domain',
  },
  {
    id: 'csv-privacy', category: 'Privacy',
    question: 'Does my CSV leave my device? What about compliance?',
    answer: 'The file is parsed in your browser. DNS resolvers receive queried hostnames. Local parsing does not make those queries private or establish a legal basis for outreach.',
    next: 'Use only approved public domains and an internal row ID. Remove personal details and private hostnames. Follow your organization’s retention, suppression and opt-out rules before moving results into a CRM or another service.',
    link: '/privacy/', label: 'Read the privacy policy',
  },
  {
    id: 'local-history', category: 'Privacy',
    question: 'How do I remove snapshots and watchlist entries?',
    answer: 'Use the browser profile where you ran the checks. Up to 15 snapshots and 50 watchlist entries can be kept locally. Capacity limits are not deletion dates.',
    next: 'Remove watched hosts from the watchlist. To erase all local site data, save anything you need first, then clear site data for bulktechstack.com in browser settings. This can sign you out. Delete downloaded CSVs separately.',
    link: '/cookies/', label: 'Review browser storage',
  },
  {
    id: 'csv-pack', category: 'Billing',
    question: 'Is the $29 CSV Pack a subscription? When is a credit used?',
    answer: 'No. One USD 29 purchase gives you five batch credits with no automatic renewal or expiration. No Google sign-in is required before payment — credits activate in your browser and can be backed up via an optional recovery link or Google account.',
    next: `A completed paid batch uses one credit when it returns more than ${FREE_ROWS} usable results. Stopped or failed batches use none. Check your balance before repeating a run if the confirmation was interrupted.`,
    link: '/pricing/', label: 'Check current pricing',
  },
  {
    id: 'receipt', category: 'Billing',
    question: 'Where is my receipt? Can I get a company invoice?',
    answer: 'Look for the original Waffo payment confirmation in the inbox used at checkout, including spam and aliases. A credit balance or CSV export is not proof of payment.',
    next: 'For reimbursement, attach the local expense summary to the original payment receipt. It is not a tax invoice. For formal invoice requirements, email billing support with the order reference, never card details.',
    link: '/invoice/', label: 'Prepare a reimbursement attachment',
  },
  {
    id: 'refunds', category: 'Billing',
    question: 'Can I get a refund for an unused or partly used pack?',
    answer: 'Request a refund for an unused pack within 14 days of purchase. Partly used packs are reviewed based on usage and technical issues.',
    next: 'Email the order reference, purchase date and what went wrong. Duplicate charges, billing errors and failure to deliver promptly qualify for a full refund to the original payment method.',
    link: '/refunds/', label: 'Review the refund policy',
  },
];

export function HelpCenter() {
  const schema = {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: articles.map(({ question, answer, next }) => ({
      '@type': 'Question', name: question,
      acceptedAnswer: { '@type': 'Answer', text: `${answer} ${next}` },
    })),
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll('<', '\\u003c') }} />
    <section className="bts-page-head">
      <div className="bts-container-wide resource-mast">
        <div>
          <h1 className="bts-page-title">Help Center</h1>
          <p className="bts-page-lead">Get a CSV ready, read a DNS result or track down a receipt.</p>
        </div>
        <div className="resource-mast-badges">
          <span className="bts-badge bts-mono">{articles.length} guides</span>
          <span className="bts-badge bts-mono">CSV · DNS · Privacy · Billing</span>
        </div>
      </div>
    </section>
    <div className="bts-container-wide resource-body">
      <div className="resource-split help-layout">
        <section aria-label="Help articles" className="help-articles">
          <div id="help-controls" className="help-toolbar" hidden>
            <div className="help-search-row">
              <label className="bts-input-wrap">
                <Search aria-hidden="true" className="bts-input-icon" size={16} />
                <input id="help-search" className="bts-input has-icon" type="search" maxLength={120} autoComplete="off"
                  aria-label="Search help articles" placeholder="Search for CSV, timeouts, refunds…" />
              </label>
              <p id="help-count" role="status" className="bts-mono help-count">{articles.length} articles</p>
            </div>
            <div className="help-filters" role="group" aria-label="Filter by category">
              {['All', ...new Set(articles.map(a => a.category))].map(category =>
                <button className="bts-chip" key={category} data-filter={category} aria-pressed={category === 'All'}>{category}</button>)}
            </div>
            <div id="help-empty" className="help-empty" hidden>
              <p>No matches. Try a shorter phrase or search all categories.</p>
              <button className="bts-btn bts-btn-secondary bts-btn-sm" id="help-reset">Clear search and filters</button>
            </div>
          </div>
          <div className="resource-ledger">
            {articles.map(a => <details className="resource-question" key={a.id} id={a.id} data-category={a.category}>
              <summary>{a.question}<ChevronDown size={17} aria-hidden="true" /></summary>
              <div className="resource-answer">
                <p>{a.answer}</p>
                <p>{a.next}</p>
                <a className="resource-answer-link" href={a.link}>{a.label}</a>
              </div>
            </details>)}
          </div>
        </section>
        <aside className="help-contact">
          <div className="help-contact-head">
            <Mail aria-hidden="true" size={17} />
            <h2>Still stuck?</h2>
          </div>
          <div className="help-contact-body">
            <p>Choose a topic to open a draft to <a href="mailto:hello@bulktechstack.com">hello@bulktechstack.com</a>.</p>
            <div className="help-topics">
              {['Technical issue', 'Billing and invoices', 'Refund request', 'Privacy question'].map(topic =>
                <a className="contact-topic" key={topic} href={`mailto:hello@bulktechstack.com?subject=${encodeURIComponent(`BulkTechStack: ${topic}`)}`}>{topic}</a>)}
            </div>
          </div>
          <p className="help-contact-note">Leave out prospect lists, private DNS records, passwords and card details.</p>
        </aside>
      </div>
    </div>
  </>;
}
