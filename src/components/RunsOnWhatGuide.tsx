import { useState, type MouseEvent } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  FileSpreadsheet,
  Lock,
  Sparkles,
} from 'lucide-react';
import { FREE_ROWS, PACK_ROWS } from '../credits';
import { triggerCsvDownload } from '../engine/csvParser';
import { TOTAL_VENDOR_COUNT } from '../engine/vendorCatalog';

export interface RunsOnWhatGuideProps {
  onNavigate?: (path: string) => void;
}

export const VERIFIABLE_BATCH_CSV = [
  'Account_ID,Company,Website_URL,Owner,Segment,ARR_Band',
  'ACC-1041,Stripe Inc,https://stripe.com/payments,M. Chen,Enterprise,$500k+',
  'ACC-1042,Figma Corp,www.figma.com,J. Rivera,Enterprise,$250k+',
  'ACC-1043,Linear Orbit,linear.app/changelog,M. Chen,Mid-Market,$100k+',
  'ACC-1044,Figma Design Ops,https://figma.com/enterprise,A. Patel,Enterprise,$250k+',
  'ACC-1045,Vercel Inc,vercel.com,J. Rivera,Mid-Market,$150k+',
  'ACC-1046,HubSpot Inc,https://www.hubspot.com/crm,A. Patel,Enterprise,$500k+',
].join('\n');

interface GuideComparisonRow {
  readonly dimension: string;
  readonly bulktechstack: string;
  readonly runsonwhat: string;
}

const DIMENSION_ROWS: readonly GuideComparisonRow[] = [
  {
    dimension: 'Primary workflow and starting input',
    bulktechstack:
      'List-first enrichment: start with your own CRM export, event exhibitor sheet, or SDR territory CSV and verify every named domain live.',
    runsonwhat:
      'Tool-first discovery: pick 3 to 6 target technologies and pull reverse lists of companies indexed as using those tools.',
  },
  {
    dimension: 'Data freshness and DNS transport',
    bulktechstack:
      'Live RFC 8484 DNS-over-HTTPS queries directly from your browser to dns.google and cloudflare-dns.com with 750 ms hedged failover and zero crawl lag.',
    runsonwhat:
      'Scheduled server-side DNS and web crawling updated on periodic refresh cycles with weekly start/stop alert emails.',
  },
  {
    dimension: 'Bulk CSV integrity and Account ID rejoin',
    bulktechstack:
      'Lossless 1:1 CRM rejoin: preserves all custom columns (Account_ID, Owner, ARR), normalizes messy URLs, and deduplicates repeat domains before lookup.',
    runsonwhat:
      'Exports tool-centric company lists; mapping results back onto an existing Salesforce or HubSpot sheet requires manual VLOOKUP matching or API scripting.',
  },
  {
    dimension: 'Privacy and zero-upload data boundary',
    bulktechstack:
      'CSV files stay strictly in browser memory; CRM identifiers and revenue columns are never uploaded to BulkTechStack servers. Only deduplicated public hostnames hit public DoH resolvers.',
    runsonwhat:
      'Saved searches, watched domains, and downloaded exports are processed and stored inside vendor-hosted cloud accounts.',
  },
  {
    dimension: 'RFC 7208 SPF and email security audit',
    bulktechstack:
      'Dedicated 10-lookup SPF budget gauge, nested include/redirect counting, duplicate v=spf1 and +all PermError diagnostics, exact _dmarc policy, and CAA certificate issuers.',
    runsonwhat:
      'Matches vendor signatures from SPF, MX, subdomain, and web records without a standalone RFC 7208 10-lookup deliverability budget auditor.',
  },
  {
    dimension: 'Vendor rule visibility and evidence',
    bulktechstack: `${TOTAL_VENDOR_COUNT} MIT-clean DNS fingerprints across AI, IAM, security, mail, and cloud—every match displays the exact raw MX, TXT, NS, CNAME, CAA, or _dmarc record.`,
    runsonwhat:
      'Proprietary reverse-index signatures combining DNS, subdomain, and frontend website signals for broad market prospecting.',
  },
  {
    dimension: 'Sales pitch brief and outbound handoff',
    bulktechstack:
      'Direct pipeline into the AI Prospect Tech-Audit & Sales Pitch-Angle Executive Brief (persona talk tracks, Cold Email, LinkedIn DM, Pre-Call Brief with Zero-PII stripping) plus Clay JSON/CSV.',
    runsonwhat:
      'CSV list exports, weekly email digests, and a separately priced API tier ($99–$699/mo) for teams building custom enrichment scripts.',
  },
  {
    dimension: 'Published pricing and billing model',
    bulktechstack: `Free for up to ${FREE_ROWS} unique domains per batch (no sign-in). $29 once CSV Pack covers 5 batches of up to ${PACK_ROWS} unique domains each—no monthly fee, no auto-renewal, credits never expire.`,
    runsonwhat:
      'Published recurring subscriptions: Starter $199/mo ($2,388/yr for 3 tools) and Pro $299/mo ($3,588/yr for 6 tools), with API access billed separately.',
  },
] as const;

const GUIDE_FAQS: ReadonlyArray<{ readonly q: string; readonly a: string }> = [
  {
    q: 'Can BulkTechStack replace RunsOnWhat if I do not have a domain list yet?',
    a: 'No. BulkTechStack does not operate a searchable reverse directory of companies by technology. If you have zero target accounts and need to build a net-new prospect list from scratch by selecting a vendor, a reverse-discovery index such as RunsOnWhat or BuiltWith fits that upstream step. Once you hold an authorized CSV of domains, BulkTechStack verifies live DNS records and rejoins every CRM column without uploading your list.',
  },
  {
    q: 'How are shared domains counted in a bulk CSV batch?',
    a: `Batch allowances count unique normalized domains rather than raw row counts. In the 6-row specimen above, ACC-1042 (www.figma.com) and ACC-1044 (https://figma.com/enterprise) collapse into one lookup for figma.com—so 6 rows use only 5 unique domains of your ${FREE_ROWS}-domain free allowance while keeping all 6 rows, both Account IDs, and both AE owners in the exported file.`,
  },
  {
    q: 'Does my CRM CSV get uploaded to BulkTechStack servers during enrichment?',
    a: 'No. CSV Studio parses your file locally in browser memory. Account IDs, owner names, pipeline stages, and ARR columns stay inside your browser tab. Only the deduplicated public hostnames are queried directly against public RFC 8484 DNS-over-HTTPS resolvers (dns.google and cloudflare-dns.com). Because live DNS lookups require network access, always query authorized domains and remove unnecessary personal information before running a batch.',
  },
  {
    q: 'How does the AI Prospect Sales Brief keep CRM PII out of outbound synthesis?',
    a: 'The AI Prospect Tech-Audit & Sales Pitch-Angle Executive Brief reads strictly public DNS telemetry—hostnames, detected vendor signals, DMARC policy, SPF lookup budget, and CAA issuers. CRM Account IDs and custom CSV columns are never forwarded, free-text goals are pre-sanitized to strip emails and phone numbers, and a client-side deterministic DNS engine renders briefs instantaneously even offline.',
  },
  {
    q: 'Does the $29 CSV Pack renew automatically or expire if I only audit quarterly?',
    a: `No. The CSV Pack is a single $29 one-time payment for 5 batches of up to ${PACK_ROWS} unique domains each (up to 1,250 unique domains across five runs). There is no monthly fee, no recurring subscription, and unused batch credits never expire. No Google sign-in required before payment — credits activate in this browser with an optional backup email recovery link or redeem code. A credit is only deducted when a paid run completes with more than ${FREE_ROWS} usable results; stopped or failed runs use zero credits.`,
  },
  {
    q: 'Does an SPF include or TXT verification token prove a company pays for a vendor?',
    a: 'Never treat a DNS record as proof of an active commercial contract, seat count, or renewal spend. Organizations frequently keep legacy SPF includes or domain-verification TXT records published months after a pilot ends. Treat every DNS match as a verifiable technical lead that gives your rep a specific, grounded discovery question.',
  },
] as const;

function fallbackCopy(text: string): boolean {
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

/**
 * Long-form B2B comparison guide scoped strictly to /vs-runsonwhat/.
 * Shared between build-time StaticPage HTML and hydrated CompareArenaPage
 * so crawlers, no-JS readers, and interactive visitors receive the exact same
 * verifiable CSV specimen, privacy boundary, comparison table, and pricing truth.
 */
export function RunsOnWhatGuide({ onNavigate }: RunsOnWhatGuideProps) {
  const [copiedCsv, setCopiedCsv] = useState(false);

  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (
      !onNavigate ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    onNavigate(event.currentTarget.pathname + event.currentTarget.hash);
  }

  async function handleCopyCsv() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(VERIFIABLE_BATCH_CSV);
      ok = true;
    } catch {
      ok = fallbackCopy(VERIFIABLE_BATCH_CSV);
    }
    if (ok) {
      setCopiedCsv(true);
      window.setTimeout(() => setCopiedCsv(false), 1800);
    }
  }

  function handleDownloadCsv() {
    triggerCsvDownload(VERIFIABLE_BATCH_CSV, 'q1-territory-sample.csv');
  }

  return (
    <div className="rowg-root" data-runsonwhat-guide="true">
      {/* 1. Architectural Split: Tool-First Discovery vs. List-First Live DNS Enrichment */}
      <section className="bts-section bts-section-rule" aria-labelledby="rowg-split-heading">
        <div className="bts-container-wide">
          <div className="rowg-section-head">
            <div>
              <h2 id="rowg-split-heading" className="bts-display rowg-h2">
                Two different jobs: reverse tool discovery vs. enriching your own CRM list
              </h2>
              <p className="rowg-lead">
                Both BulkTechStack and RunsOnWhat look beyond fragile frontend tags to inspect real
                domain infrastructure. The operational break is where your workflow starts—and
                whether you are hunting for unknown accounts or qualifying a named territory you
                already own.
              </p>
            </div>
          </div>

          <div className="rowg-prose-grid">
            <article className="rowg-split-cell">
              <div className="rowg-cell-head">
                <h3 className="bts-display rowg-h3">When RunsOnWhat is the right fit</h3>
                <span className="bts-badge bts-badge-neutral bts-mono">Tool-first index</span>
              </div>
              <p>
                RunsOnWhat is built as a reverse tool-to-company search index. When an outbound team
                has no account list yet and wants to ask “show me companies running Vendor X, and
                email me weekly when accounts add or drop that tool,” a server-side crawler database
                solves that discovery problem directly.
              </p>
              <p>
                Starter ($199/month) tracks 3 tools and Pro ($299/month) tracks 6 tools, combining
                scheduled DNS, subdomain, and web crawling with two-check movement alerts. That
                recurring cadence makes sense when your pipeline depends on net-new market discovery
                every week.
              </p>
            </article>

            <article className="rowg-split-cell is-highlight">
              <div className="rowg-cell-head">
                <h3 className="bts-display rowg-h3">When BulkTechStack is the right fit</h3>
                <span className="bts-badge bts-badge-signal bts-mono">List-first live DoH</span>
              </div>
              <p>
                Most B2B RevOps managers, agency auditors, and enterprise SDR pods already sit on an
                assigned list: a Salesforce territory export, a HubSpot QBR sheet, a Clay enrichment
                table, or 200 conference booth scans. You do not need another scraped list of
                strangers—you need fresh, auditable DNS proof attached back to every exact Account
                ID before sequences launch.
              </p>
              <p>
                BulkTechStack queries live authoritative MX, TXT, SPF, DMARC, NS, CAA, and CNAME
                records directly from your browser via RFC 8484 DNS-over-HTTPS. Every run finishes
                with lossless CSV rejoin, RFC 7208 SPF 10-lookup diagnostics, and direct handoff to
                the AI Prospect Sales Brief—starting free for {FREE_ROWS} unique domains per batch
                or $29 once for five {PACK_ROWS}-domain batches.
              </p>
            </article>
          </div>

          <div className="rowg-callout">
            <p>
              <strong>Using both in sequence:</strong> Many high-velocity outbound teams pull broad
              candidate accounts from a reverse discovery database or event directory first, then
              pass their finalized CSV through{' '}
              <a href="/csv-tech-stack-checker/" onClick={follow}>
                BulkTechStack CSV Studio
              </a>{' '}
              on the day of outreach to strip stale crawl false positives, verify live DMARC/SPF
              gaps, and generate grounded talk tracks before dialing.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Side-by-Side Comparison Dimension Table */}
      <section className="bts-section bts-section-rule" aria-labelledby="rowg-matrix-heading">
        <div className="bts-container-wide">
          <div className="rowg-section-head">
            <div>
              <h2 id="rowg-matrix-heading" className="bts-display rowg-h2">
                BulkTechStack vs. RunsOnWhat across eight operational dimensions
              </h2>
              <p className="rowg-lead">
                A factual comparison for RevOps, sales engineering, and security reviewers comparing
                browser-local DNS enrichment against a server-crawled reverse discovery index.
              </p>
            </div>
            <span className="bts-badge bts-mono">Published pricing checked Dec 2026</span>
          </div>

          <div className="rowg-table-wrap">
            <table
              className="rowg-table"
              aria-label="BulkTechStack vs RunsOnWhat eight-dimension comparison"
            >
              <thead>
                <tr>
                  <th scope="col">Comparison dimension</th>
                  <th scope="col" className="is-bts">
                    BulkTechStack
                  </th>
                  <th scope="col">RunsOnWhat</th>
                </tr>
              </thead>
              <tbody>
                {DIMENSION_ROWS.map((row) => (
                  <tr key={row.dimension}>
                    <th scope="row">{row.dimension}</th>
                    <td className="is-bts">
                      <span className="rowg-mobile-col" aria-hidden="true">
                        BulkTechStack
                      </span>
                      {row.bulktechstack}
                    </td>
                    <td>
                      <span className="rowg-mobile-col" aria-hidden="true">
                        RunsOnWhat
                      </span>
                      {row.runsonwhat}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="rowg-footnote">
            Prices shown in USD from public list pages checked December 2026. BulkTechStack Free
            (up to {FREE_ROWS} unique domains/batch) and CSV Pack ($29 once for 5 batches ×{' '}
            {PACK_ROWS} unique domains, no monthly fee) are live today; see{' '}
            <a href="/pricing/#csv-pack" onClick={follow}>
              Pricing and CSV Pack terms
            </a>{' '}
            for exact billing and credit restoration details.
          </p>
        </div>
      </section>

      {/* 3. Verifiable Batch CSV Input Specimen */}
      <section className="bts-section bts-section-rule" aria-labelledby="rowg-csv-heading">
        <div className="bts-container-wide">
          <div className="rowg-section-head">
            <div>
              <h2 id="rowg-csv-heading" className="bts-display rowg-h2">
                Verifiable batch CSV input specimen you can test in 60 seconds
              </h2>
              <p className="rowg-lead">
                Do not take lossless rejoin or URL normalization on faith. Click{' '}
                <strong>Download sample .csv</strong> below to save{' '}
                <code className="bts-mono">q1-territory-sample.csv</code>, then upload or drop it
                into CSV Studio’s <strong>Drop CRM CSV or click to browse</strong> file upload
                area—no account required—to inspect how five unique public domains resolve and
                rejoin onto all six CRM rows. Do not paste multi-column CSV text into the plain
                domain textbox (use <strong>Copy CSV input</strong> if you prefer to review or save
                the file locally).
              </p>
            </div>
          </div>

          <div className="rowg-specimen-plate">
            <div className="rowg-specimen-bar">
              <div className="rowg-specimen-meta bts-mono">
                <span>q1-territory-sample.csv</span>
                <span className="bts-badge bts-badge-signal bts-mono">
                  6 account rows · 5 unique domains · fits free {FREE_ROWS}-domain batch
                </span>
              </div>
              <div className="rowg-specimen-actions">
                <button
                  type="button"
                  className="bts-btn bts-btn-signal bts-btn-sm rowg-download-btn"
                  onClick={handleDownloadCsv}
                >
                  <Download size={14} aria-hidden="true" />
                  <span>Download sample .csv</span>
                </button>
                <button
                  type="button"
                  className={`bts-btn bts-btn-secondary bts-btn-sm rowg-copy-btn${copiedCsv ? ' is-copied' : ''}`}
                  onClick={() => void handleCopyCsv()}
                >
                  {copiedCsv ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  <span>{copiedCsv ? 'Copied CSV' : 'Copy CSV input'}</span>
                </button>
              </div>
            </div>

            <div className="rowg-code-well">
              <pre className="bts-mono">
                <code>{VERIFIABLE_BATCH_CSV}</code>
              </pre>
            </div>

            <div className="rowg-verify-grid">
              <article className="rowg-verify-cell">
                <h3 className="bts-display rowg-h3">1. Messy URL normalization</h3>
                <p>
                  CRM exports rarely store clean apex domains. Values like{' '}
                  <code className="bts-mono">https://stripe.com/payments</code>,{' '}
                  <code className="bts-mono">www.figma.com</code>, and{' '}
                  <code className="bts-mono">linear.app/changelog</code> strip protocols, paths, and{' '}
                  <code className="bts-mono">www.</code> prefixes automatically in browser memory
                  before querying DoH.
                </p>
              </article>

              <article className="rowg-verify-cell">
                <h3 className="bts-display rowg-h3">2. Shared-domain deduplication</h3>
                <p>
                  Rows <code className="bts-mono">ACC-1042</code> and{' '}
                  <code className="bts-mono">ACC-1044</code> belong to different AE owners but share{' '}
                  <code className="bts-mono">figma.com</code>. CSV Studio queries{' '}
                  <code className="bts-mono">figma.com</code> once, counts 5 unique domains instead
                  of 6, and attaches identical DNS proof onto both CRM rows in original order.
                </p>
              </article>

              <article className="rowg-verify-cell">
                <h3 className="bts-display rowg-h3">3. Auditable DNS columns appended</h3>
                <p>
                  The exported UTF-8 BOM CSV keeps all six original columns untouched and appends
                  live <code className="bts-mono">MX</code> mail routes, RFC 7208{' '}
                  <code className="bts-mono">SPF</code> lookup count and overflow status,{' '}
                  <code className="bts-mono">_dmarc</code> enforcement policy,{' '}
                  <code className="bts-mono">NS</code>, <code className="bts-mono">CAA</code>{' '}
                  issuers, and matched back-office vendors.
                </p>
              </article>

              <article className="rowg-verify-cell">
                <h3 className="bts-display rowg-h3">4. Signal-integrity guardrail</h3>
                <p>
                  Public DNS records prove what a domain publishes at lookup time—such as Google
                  Workspace MX routing, an Anthropic or OpenAI TXT verification token, or an SPF
                  budget near 10 lookups. They are high-signal discovery leads, never proof of a
                  signed contract or seat spend.
                </p>
              </article>
            </div>

            <div className="rowg-specimen-foot">
              <p>
                Need a quick single-domain sanity check before running a sheet? Inspect raw MX,
                SPF, DMARC, and TXT records in the{' '}
                <a href="/dns-stack-decoder/" onClick={follow}>
                  DNS Stack Decoder
                </a>
                , or audit nested include chains in the{' '}
                <a href="/bulk-spf-lookup/">Bulk SPF Lookup</a> and{' '}
                <a href="/bulk-dmarc-checker/">Bulk DMARC Checker</a>.
              </p>
              <div className="rowg-action-row">
                <a
                  href="/csv-tech-stack-checker/"
                  onClick={follow}
                  className="bts-btn bts-btn-primary"
                >
                  <FileSpreadsheet size={15} aria-hidden="true" />
                  <span>Test this CSV in CSV Studio</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Zero-Upload Privacy & Network Boundary Comparison */}
      <section className="bts-section bts-section-rule" aria-labelledby="rowg-privacy-heading">
        <div className="bts-container-wide">
          <div className="rowg-section-head">
            <div>
              <h2 id="rowg-privacy-heading" className="bts-display rowg-h2">
                Zero-upload privacy comparison: what stays local vs. what crosses the wire
              </h2>
              <p className="rowg-lead">
                Uploading a Salesforce export containing ARR bands, named enterprise accounts, and
                owner assignments to a third-party cloud crawler often triggers InfoSec review and
                DPA paperwork. BulkTechStack draws a verifiable browser-local boundary you can audit
                in DevTools in thirty seconds.
              </p>
            </div>
          </div>

          <div className="rowg-boundary-grid">
            <article className="rowg-boundary-col is-local">
              <div className="rowg-cell-head">
                <h3 className="bts-display rowg-h3">
                  <Lock size={15} aria-hidden="true" />
                  <span>Stays strictly inside your browser tab</span>
                </h3>
                <span className="bts-badge bts-badge-ok bts-mono">0 bytes uploaded</span>
              </div>
              <ul className="rowg-list">
                <li>
                  Your raw <code className="bts-mono">.csv</code> file, column headers, and original
                  row order parsed locally via client-side PapaParse.
                </li>
                <li>
                  Every non-domain CRM field: <code className="bts-mono">Account_ID</code>, AE
                  owner, stage, ARR tier, renewal notes, and territory tags.
                </li>
                <li>
                  ICP playbook scoring weights, local Watchlist snapshots, and the final rejoined
                  UTF-8 BOM CSV written directly to your disk.
                </li>
              </ul>
            </article>

            <article className="rowg-boundary-col">
              <div className="rowg-cell-head">
                <h3 className="bts-display rowg-h3">
                  <span>Crosses the wire over HTTPS (public DNS only)</span>
                </h3>
                <span className="bts-badge bts-badge-neutral bts-mono">RFC 8484 DoH</span>
              </div>
              <ul className="rowg-list">
                <li>
                  Deduplicated public hostnames and DNS record types (
                  <code className="bts-mono">MX</code>, <code className="bts-mono">TXT</code>,{' '}
                  <code className="bts-mono">NS</code>, <code className="bts-mono">CNAME</code>,{' '}
                  <code className="bts-mono">CAA</code>, <code className="bts-mono">_dmarc</code>)
                  sent directly from the browser to <code className="bts-mono">dns.google</code> and{' '}
                  <code className="bts-mono">cloudflare-dns.com</code>.
                </li>
                <li>
                  Because live DoH queries traverse the network, scans are not offline. Always query
                  authorized business domains and strip unnecessary personal data before running a
                  file.
                </li>
                <li>
                  Contrast with cloud discovery tools like RunsOnWhat: vendor-hosted crawlers store
                  your watched domains and account lists on remote servers to deliver scheduled
                  monitoring emails—useful for passive reverse alerts, but a larger data footprint
                  when handling sensitive CRM exports.
                </li>
              </ul>
            </article>
          </div>

          <div className="rowg-callout">
            <p>
              <strong>30-second InfoSec verification:</strong> Open Chrome DevTools, select the{' '}
              <code className="bts-mono">Network</code> panel, click{' '}
              <strong>Download sample .csv</strong> above to save{' '}
              <code className="bts-mono">q1-territory-sample.csv</code>, upload or drop that file
              into CSV Studio’s <strong>Drop CRM CSV or click to browse</strong> upload area (do
              not paste multi-column CSV text into the plain domain textbox), and run a free batch.
              You will see standard JSON DNS-over-HTTPS requests for the five unique public
              hostnames and zero multipart uploads or API requests carrying your CSV rows, Account
              IDs, or ARR values. Review the full handling rules in our{' '}
              <a href="/privacy/" onClick={follow}>
                Privacy Policy
              </a>{' '}
              and <a href="/methodology/">DNS Methodology</a>.
            </p>
          </div>
        </div>
      </section>

      {/* 5. Direct Bridge to AI Prospect Sales Brief & $29 CSV Pack Economics */}
      <section className="bts-section bts-section-rule" aria-labelledby="rowg-bridge-heading">
        <div className="bts-container-wide">
          <div className="rowg-section-head">
            <div>
              <h2 id="rowg-bridge-heading" className="bts-display rowg-h2">
                Direct path to AI Prospect Sales Briefs and $29 CSV Pack economics
              </h2>
              <p className="rowg-lead">
                Raw vendor lists rarely book meetings on their own. BulkTechStack pairs live DNS
                verification directly with persona-calibrated sales briefs and transparent one-time
                batch pricing built for episodic B2B enrichment.
              </p>
            </div>
          </div>

          <div className="rowg-bridge-grid">
            <article className="rowg-bridge-card is-signal">
              <div className="rowg-cell-head">
                <h3 className="bts-display rowg-h3">
                  <Sparkles size={15} aria-hidden="true" />
                  <span>AI Prospect Tech-Audit &amp; Sales Pitch-Angle Executive Brief</span>
                </h3>
                <span className="bts-badge bts-badge-signal bts-mono">Zero-PII synthesis</span>
              </div>
              <p>
                Inside CSV Studio, your verified public DNS batch flows straight into the{' '}
                <a href="/csv-tech-stack-checker/#ai-executive-brief" onClick={follow}>
                  AI Prospect Sales Brief
                </a>
                . Choose the buyer persona—<strong>VP RevOps</strong>,{' '}
                <strong>CISO / Security</strong>, or <strong>VP Engineering</strong>—and receive an
                executive brief grounded strictly in the records you just queried:
              </p>
              <ul className="rowg-list">
                <li>
                  <strong>DMARC &amp; RFC 7208 SPF Security Gap Card:</strong> Surfaces urgent{' '}
                  <code className="bts-mono">p=none</code> enforcement gaps, missing DMARC records,
                  and SPF chains hitting 8–10+ DNS lookups that risk silent email drops.
                </li>
                <li>
                  <strong>Three Evidence-Anchored Pitch Angles:</strong> Every angle cites the exact
                  public DNS signals observed (including back-office AI, IAM, and PKI vendors that
                  browser extensions miss) plus live discovery questions.
                </li>
                <li>
                  <strong>Multi-Channel Outbound Pack:</strong> Ready-to-edit Cold Email, LinkedIn
                  DM, and Pre-Call Brief bullets with 1-click Markdown export—pre-sanitized to strip
                  emails, phone numbers, and CRM identifiers, with instant local fallback if
                  offline.
                </li>
              </ul>
              <div className="rowg-card-cta">
                <a
                  href="/csv-tech-stack-checker/#ai-executive-brief"
                  onClick={follow}
                  className="bts-btn bts-btn-primary"
                >
                  <Sparkles size={15} aria-hidden="true" />
                  <span>Open AI Prospect Sales Brief</span>
                </a>
              </div>
            </article>

            <article className="rowg-bridge-card">
              <div className="rowg-cell-head">
                <h3 className="bts-display rowg-h3">
                  <span>$29 CSV Pack vs. $199/mo subscription math</span>
                </h3>
                <span className="bts-badge bts-badge-neutral bts-mono">No monthly fee</span>
              </div>
              <dl className="rowg-econ-strip" aria-label="BulkTechStack live pricing summary">
                <div>
                  <dt>Free browser batch</dt>
                  <dd className="bts-mono bts-num">{FREE_ROWS} domains</dd>
                </div>
                <div>
                  <dt>CSV Pack (one-time)</dt>
                  <dd className="bts-mono bts-num">$29 once</dd>
                </div>
                <div>
                  <dt>Pack capacity</dt>
                  <dd className="bts-mono bts-num">5 × {PACK_ROWS}</dd>
                </div>
              </dl>
              <p>
                Consider a realistic RevOps cadence: four quarterly 200-domain territory refreshes
                plus one 220-domain conference exhibitor CSV (1,020 unique domains across five
                sweeps in a year). Every sweep fits inside a single{' '}
                <strong>$29 one-time CSV Pack</strong> (5 batches of up to {PACK_ROWS} unique
                domains each, roughly $0.023 per unique domain). Credits never expire, there is no
                subscription or auto-renewal, and stopped or failed batches consume zero credits.
              </p>
              <p>
                Keeping a recurring $199/month reverse-discovery plan active year-round costs $2,388
                per year ($3,588/year on $299/month Pro)—justified when your team mines reverse
                tool lists every week, but unnecessary overhead if your main goal is verifying
                existing CRM spreadsheets. No Google sign-in required before paying for CSV Pack —
                credits activate immediately in your browser, with an optional backup email recovery link or redeem code to restore unused batches anytime.
              </p>
              <div className="rowg-card-cta">
                <a
                  href="/pricing/#csv-pack"
                  onClick={follow}
                  className="bts-btn bts-btn-secondary"
                >
                  <span>View $29 CSV Pack (5 × 250)</span>
                </a>
                <a href="/vs-builtwith/" onClick={follow} className="bts-btn bts-btn-ghost">
                  <span>Compare vs BuiltWith</span>
                </a>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 6. B2B Buyer FAQ (Native <details>, works with or without JS) */}
      <section className="bts-section bts-section-rule" aria-labelledby="rowg-faq-heading">
        <div className="bts-container-wide">
          <div className="rowg-faq-layout">
            <div className="rowg-faq-aside">
              <h2 id="rowg-faq-heading" className="bts-display rowg-h2">
                Frequently asked questions
              </h2>
              <p>
                Practical answers for RevOps leads, SDR managers, and security teams deciding
                between reverse tool discovery and browser-local DNS CSV enrichment.
              </p>
              <div className="rowg-faq-links">
                <a
                  href="/csv-tech-stack-checker/"
                  onClick={follow}
                  className="bts-btn bts-btn-primary"
                >
                  <FileSpreadsheet size={15} aria-hidden="true" />
                  <span>Check {FREE_ROWS} domains free</span>
                </a>
                <a
                  href="/csv-tech-stack-checker/#ai-executive-brief"
                  onClick={follow}
                  className="bts-btn bts-btn-secondary"
                >
                  <span>Try AI Prospect Sales Brief</span>
                </a>
              </div>
            </div>

            <div className="bw-faq-list rowg-faq-list">
              {GUIDE_FAQS.map((item) => (
                <details key={item.q}>
                  <summary>
                    <span>{item.q}</span>
                    <ChevronDown size={16} aria-hidden="true" />
                  </summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>

          <p className="rowg-disclaimer">
            Written by BulkTechStack. RunsOnWhat is a trademark of its respective owner, used here
            solely for identification and factual comparison. BulkTechStack is not affiliated with,
            sponsored by, or endorsed by RunsOnWhat.
          </p>
        </div>
      </section>
    </div>
  );
}
