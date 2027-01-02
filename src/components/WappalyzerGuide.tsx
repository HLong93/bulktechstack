import { useState, type MouseEvent } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { FREE_ROWS, PACK_ROWS } from '../credits';
import { triggerCsvDownload } from '../engine/csvParser';
import { isStaticDocumentPath } from '../normalizeRoutePath';
import { TOTAL_VENDOR_COUNT } from '../engine/vendorCatalog';

export interface WappalyzerGuideProps {
  onNavigate?: (path: string) => void;
}

export const WAPPALYZER_BATCH_CSV = [
  'Account_ID,Company,Website_URL,Owner,Segment,Renewal_Window',
  'ACC-2041,Stripe Inc,https://stripe.com/payments,M. Chen,Enterprise,Q2',
  'ACC-2042,Figma Corp,www.figma.com,J. Rivera,Enterprise,Q1',
  'ACC-2043,Linear Orbit,linear.app/changelog,M. Chen,Mid-Market,Q3',
  'ACC-2044,Figma Design Ops,https://figma.com/enterprise,A. Patel,Enterprise,Q1',
  'ACC-2045,Vercel Inc,vercel.com,J. Rivera,Mid-Market,Q2',
  'ACC-2046,HubSpot Inc,https://www.hubspot.com/crm,A. Patel,Enterprise,Q4',
].join('\n');

type DemoMode = 'local-csv' | 'crm-sync';
type LocalFilter = 'all' | 'shared' | 'wire';

interface DemoAccountRow {
  readonly rowNumber: number;
  readonly accountId: string;
  readonly rawUrl: string;
  readonly normalizedHost: string;
  readonly owner: string;
  readonly segment: string;
  readonly groupId: number;
  readonly isRepeat: boolean;
  readonly dnsSignalPreview: string;
  readonly wireNote: string;
}

const DEMO_ROWS: readonly DemoAccountRow[] = [
  {
    rowNumber: 1,
    accountId: 'ACC-401',
    rawUrl: 'https://stripe.com/payments',
    normalizedHost: 'stripe.com',
    owner: 'M. Chen',
    segment: 'Enterprise',
    groupId: 1,
    isRepeat: false,
    dnsSignalPreview: 'MX · TXT · _dmarc group 1',
    wireNote: 'stripe.com sent to public DoH · ACC-401 kept local',
  },
  {
    rowNumber: 2,
    accountId: 'ACC-402',
    rawUrl: 'www.figma.com',
    normalizedHost: 'figma.com',
    owner: 'J. Rivera',
    segment: 'Enterprise',
    groupId: 2,
    isRepeat: false,
    dnsSignalPreview: 'MX · TXT · _dmarc group 2',
    wireNote: 'figma.com sent once to public DoH · ACC-402 kept local',
  },
  {
    rowNumber: 3,
    accountId: 'ACC-403',
    rawUrl: 'linear.app/changelog',
    normalizedHost: 'linear.app',
    owner: 'M. Chen',
    segment: 'Mid-Market',
    groupId: 3,
    isRepeat: false,
    dnsSignalPreview: 'MX · TXT · _dmarc group 3',
    wireNote: 'linear.app sent to public DoH · ACC-403 kept local',
  },
  {
    rowNumber: 4,
    accountId: 'ACC-404',
    rawUrl: 'https://figma.com/enterprise',
    normalizedHost: 'figma.com',
    owner: 'A. Patel',
    segment: 'Enterprise',
    groupId: 2,
    isRepeat: true,
    dnsSignalPreview: 'Reuses group 2 · row preserved',
    wireNote: '0 extra DoH queries · ACC-404 rejoined locally',
  },
] as const;

interface GuideComparisonRow {
  readonly dimension: string;
  readonly bulktechstack: string;
  readonly wappalyzer: string;
}

const DIMENSION_ROWS: readonly GuideComparisonRow[] = [
  {
    dimension: 'Primary workflow and starting point',
    bulktechstack:
      'Existing-spreadsheet verification: choose the domain column in your authorized CSV, deduplicate repeat hosts, and rejoin public DNS signals to every original account row.',
    wappalyzer:
      'Website technology discovery, single-site inspection, lead-list sampling, and continuous CRM enrichment across a large indexed web catalog.',
  },
  {
    dimension: 'Signal layer and technical coverage',
    bulktechstack: `Live RFC 8484 DNS-over-HTTPS queries against dns.google and cloudflare-dns.com covering ${TOTAL_VENDOR_COUNT} MIT-clean rules across MX, TXT/SPF, NS, CNAME, CAA, and _dmarc records.`,
    wappalyzer:
      'Client-side JavaScript, HTML markup, cookies, HTTP headers, and indexed website profiles—strongest for frontend frameworks, analytics pixels, and ecommerce platforms.',
  },
  {
    dimension: 'CRM integration vs. local CSV row rejoin',
    bulktechstack:
      'Zero CRM OAuth required. Keeps Account IDs, owners, and renewal windows inside browser memory and preserves duplicate-domain rows in their original order.',
    wappalyzer:
      'Pro includes 1 CRM integration for automated field syncing and potential write-backs alongside bulk CSV lookups, built for ongoing operational sync rather than one-off checks.',
  },
  {
    dimension: 'Published pricing and billing commitment',
    bulktechstack: `Free for up to ${FREE_ROWS} unique domains per batch (no sign-in). CSV Pack is $29 once for 5 batches of up to ${PACK_ROWS} unique domains each—no monthly fee, no auto-renewal, credits never expire.`,
    wappalyzer:
      'Free single-site lookups, list samples, and counts. Pro lists at $2,400/year ($200/month billed annually, not a cancel-anytime $200/month plan) with 5,000 bulk lookups/month and 1 CRM integration.',
  },
  {
    dimension: 'Privacy policy and extension data boundary',
    bulktechstack:
      'CSV rows stay local in browser memory and are never uploaded to BulkTechStack servers. Public domain queries still reach dns.google or cloudflare-dns.com (not offline); the separate embedded single-domain tool runs via our Worker.',
    wappalyzer:
      'Submitted domains, URLs, and files are processed by Wappalyzer for those services; CRM sync processes necessary fields and may write back. The Chrome extension detects locally, and when optional sharing is enabled it can periodically transmit site metadata such as hostname, protocol, and detected technologies.',
  },
  {
    dimension: 'RFC 7208 SPF and DMARC security checks',
    bulktechstack:
      'Built-in 10-lookup SPF budget gauge, nested include/redirect counting, duplicate v=spf1 and +all PermError diagnostics, exact _dmarc policy, and CAA certificate issuer rules.',
    wappalyzer:
      'Focused on website technographics and marketing/commerce stacks rather than RFC 7208 SPF lookup-budget diagnostics.',
  },
  {
    dimension: 'Evidence transparency and honest caveats',
    bulktechstack:
      'Every match links directly to the raw public DNS record returned at query time. A match is a technical lead for human review—not proof of active contract, seat count, or inbox placement.',
    wappalyzer:
      'Shows detected website technologies, version clues, and list counts across crawled pages; ideal when you need script-level proof that leaves no DNS record.',
  },
  {
    dimension: 'Outbound handoff and sales brief workflow',
    bulktechstack:
      'Feeds DNS-only telemetry into the AI Prospect Tech-Audit & Sales Pitch-Angle Executive Brief (Cold Email, LinkedIn DM, Pre-Call Brief) plus Clay JSON/CSV and free Node.js CLI / Chrome extension companions.',
    wappalyzer:
      'Designed for high-volume lead lists, ongoing CRM enrichment, and large monthly exports when teams run continuous automated outbound programs.',
  },
] as const;

const GUIDE_FAQS: ReadonlyArray<{ readonly q: string; readonly a: string }> = [
  {
    q: 'Is Wappalyzer Pro $200 per month billed monthly, or $2,400 billed annually?',
    a: 'Per Wappalyzer’s published pricing page, Pro is billed annually at $2,400 per year—which works out to $200 per month equivalent, not a cancel-anytime $200 monthly subscription. That commitment makes sense if you run ongoing CRM syncs and use thousands of monthly bulk lookups. If you only need to check one spreadsheet a few times a year, BulkTechStack lets you start free (10 unique domains per batch) or pay $29 once for 5 batches of up to 250 unique domains each.',
  },
  {
    q: 'Do I have to connect Salesforce or HubSpot to run a bulk lookup in BulkTechStack?',
    a: 'No. BulkTechStack does not ask for CRM OAuth credentials. Export an authorized CSV from your CRM, drop it into CSV Studio, select the domain column, and download the enriched file with every original column—Account IDs, owner names, segments, and renewal windows—still attached in the original row order.',
  },
  {
    q: 'Does the Wappalyzer browser extension always upload my browsing history?',
    a: 'No—and you should distrust any comparison that claims it does. According to Wappalyzer’s privacy policy, the extension performs detection locally in your browser; when optional sharing is enabled, it can periodically transmit site-level metadata such as hostname, protocol, and detected technologies. Submitted URLs, domains, or files for hosted lookups and CRM syncs are processed on Wappalyzer’s servers as required to deliver those features.',
  },
  {
    q: 'Can BulkTechStack detect frontend tools like Shopify apps, chat widgets, or analytics tags?',
    a: 'Not reliably. BulkTechStack inspects public DNS records (MX, TXT/SPF, NS, CNAME, CAA, and _dmarc). A website can load dozens of JavaScript libraries, pixels, or checkout scripts without publishing a matching DNS record. Keep Wappalyzer for single-site frontend inspection, list samples, and reverse discovery by web technology.',
  },
  {
    q: 'Are BulkTechStack CSV checks completely offline with zero network traffic?',
    a: 'No. CSV Studio parses, normalizes, deduplicates, and rejoins your spreadsheet entirely inside browser memory—so Account IDs and custom columns never leave your device for BulkTechStack servers. However, live DNS lookups send deduplicated public hostnames over HTTPS to external public DoH resolvers (dns.google and cloudflare-dns.com), which receive those domain queries and your IP address. The optional embedded single-domain checker runs through our Worker instead. Only submit authorized public domains.',
  },
  {
    q: 'When should my team stay on Wappalyzer instead of switching to BulkTechStack?',
    a: 'Stay on Wappalyzer when you rely on free single-site lookups for frontend stacks, need list samples and market-wide technology counts, export thousands of fresh leads each month, or want continuous automated CRM synchronization with write-back. Pair it with BulkTechStack when you already hold an account CSV and want fast, zero-OAuth public DNS verification with raw MX, SPF, and DMARC receipts.',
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
 * Long-form B2B comparison guide scoped strictly to /wappalyzer-alternative/.
 * Shared between build-time StaticPage HTML and hydrated CompareArenaPage
 * so crawlers, no-JS visitors, and interactive users see the exact same
 * Battlecard 02 comparison, interactive demo, CSV specimen, and pricing truth.
 */
export function WappalyzerGuide({ onNavigate }: WappalyzerGuideProps) {
  const [demoMode, setDemoMode] = useState<DemoMode>('local-csv');
  const [localFilter, setLocalFilter] = useState<LocalFilter>('all');
  const [copiedCsv, setCopiedCsv] = useState(false);

  function follow(event: MouseEvent<HTMLAnchorElement>) {
    const href =
      event.currentTarget.pathname + event.currentTarget.search + event.currentTarget.hash;
    if (isStaticDocumentPath(href)) {
      return;
    }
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
    onNavigate(href);
  }

  async function handleCopyCsv() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(WAPPALYZER_BATCH_CSV);
      ok = true;
    } catch {
      ok = fallbackCopy(WAPPALYZER_BATCH_CSV);
    }
    if (ok) {
      setCopiedCsv(true);
      window.setTimeout(() => setCopiedCsv(false), 1800);
    }
  }

  function handleDownloadCsv() {
    triggerCsvDownload(WAPPALYZER_BATCH_CSV, 'wappalyzer-compare-sample.csv');
  }

  const visibleDemoRows =
    localFilter === 'shared' ? DEMO_ROWS.filter((row) => row.groupId === 2) : DEMO_ROWS;

  return (
    <div className="wapg-root" data-wappalyzer-guide="true">
      {/* 1. Interactive Demo: CRM Integration Sync vs. Local CSV Account-Row Rejoin */}
      <section className="bts-section bts-section-rule" aria-labelledby="wapg-demo-heading">
        <div className="bts-container-wide">
          <div className="wapg-section-head">
            <div>
              <h2 id="wapg-demo-heading" className="bts-display wapg-h2">
                CRM integration sync vs. local CSV account-row rejoin
              </h2>
              <p className="wapg-lead">
                Does a one-time spreadsheet check really need a CRM integration and a $2,400/year
                annual plan? Toggle between the two workflows below to compare what gets connected,
                what crosses the wire, and how repeated domains rejoin back to your original rows.
              </p>
            </div>
            <span className="bts-badge bts-badge-signal bts-mono">
              Illustrative walkthrough — no live DNS lookup run
            </span>
          </div>

          <div className="wapg-demo-plate" data-wappalyzer-demo="true">
            <div className="wapg-demo-toolbar">
              <div
                className="wapg-demo-tabs"
                role="tablist"
                aria-label="Workflow comparison mode"
              >
                <button
                  type="button"
                  role="tab"
                  id="wapg-tab-local"
                  aria-selected={demoMode === 'local-csv'}
                  aria-controls="wapg-panel-local"
                  className={`wapg-demo-tab${demoMode === 'local-csv' ? ' is-active' : ''}`}
                  onClick={() => setDemoMode('local-csv')}
                >
                  Local CSV Row Rejoin (BulkTechStack)
                </button>
                <button
                  type="button"
                  role="tab"
                  id="wapg-tab-crm"
                  aria-selected={demoMode === 'crm-sync'}
                  aria-controls="wapg-panel-crm"
                  className={`wapg-demo-tab${demoMode === 'crm-sync' ? ' is-active' : ''}`}
                  onClick={() => setDemoMode('crm-sync')}
                >
                  CRM Integration Sync (Wappalyzer Pro)
                </button>
              </div>

              {demoMode === 'local-csv' ? (
                <div className="wapg-filter-row" role="group" aria-label="Filter local CSV rows">
                  <button
                    type="button"
                    aria-pressed={localFilter === 'all'}
                    className={`wapg-filter-btn${localFilter === 'all' ? ' is-active' : ''}`}
                    onClick={() => setLocalFilter('all')}
                  >
                    All 4 rows
                  </button>
                  <button
                    type="button"
                    aria-pressed={localFilter === 'shared'}
                    className={`wapg-filter-btn${localFilter === 'shared' ? ' is-active' : ''}`}
                    onClick={() => setLocalFilter('shared')}
                  >
                    Shared domain (2→1)
                  </button>
                  <button
                    type="button"
                    aria-pressed={localFilter === 'wire'}
                    className={`wapg-filter-btn${localFilter === 'wire' ? ' is-active' : ''}`}
                    onClick={() => setLocalFilter('wire')}
                  >
                    Network boundary
                  </button>
                </div>
              ) : (
                <span className="bts-mono wapg-toolbar-note">
                  Annual billing: $2,400/yr ($200/mo billed annually)
                </span>
              )}
            </div>

            <div className="wapg-demo-body">
              {demoMode === 'local-csv' ? (
                <div
                  id="wapg-panel-local"
                  role="tabpanel"
                  aria-labelledby="wapg-tab-local"
                  className="wapg-demo-panel"
                >
                  <dl className="wapg-demo-metrics" aria-label="Local CSV workflow summary">
                    <div>
                      <dt>CRM OAuth required</dt>
                      <dd className="bts-mono">None</dd>
                      <dd className="wapg-metric-sub">Account IDs stay in browser memory</dd>
                    </div>
                    <div>
                      <dt>Batch math</dt>
                      <dd className="bts-mono">4 rows → 3 unique</dd>
                      <dd className="wapg-metric-sub">figma.com checked once, rejoined twice</dd>
                    </div>
                    <div>
                      <dt>Entry price</dt>
                      <dd className="bts-mono">Free / $29 once</dd>
                      <dd className="wapg-metric-sub">
                        {FREE_ROWS} free/batch · 5 × {PACK_ROWS} CSV Pack
                      </dd>
                    </div>
                  </dl>

                  {localFilter === 'wire' ? (
                    <div className="wapg-wire-grid" data-demo-view="wire">
                      <article className="wapg-wire-card is-local">
                        <div className="wapg-cell-head">
                          <h3 className="bts-display wapg-h3">
                            <Lock size={14} aria-hidden="true" />
                            <span>Stays inside your browser tab</span>
                          </h3>
                          <span className="bts-badge bts-badge-signal bts-mono">0 bytes to BTS</span>
                        </div>
                        <ul className="wapg-list">
                          <li>
                            Original columns: <code className="bts-mono">Account_ID</code>,{' '}
                            <code className="bts-mono">Owner</code>,{' '}
                            <code className="bts-mono">Segment</code>, and{' '}
                            <code className="bts-mono">Renewal_Window</code>.
                          </li>
                          <li>
                            Row order mapping (<code className="bts-mono">ACC-402→Group 2</code> and{' '}
                            <code className="bts-mono">ACC-404→Group 2</code>) runs locally via
                            client-side CSV parsing.
                          </li>
                          <li>
                            Zero CRM API tokens, zero write-back permissions, and zero CSV file
                            uploads to BulkTechStack servers.
                          </li>
                        </ul>
                      </article>

                      <article className="wapg-wire-card">
                        <div className="wapg-cell-head">
                          <h3 className="bts-display wapg-h3">
                            <ShieldCheck size={14} aria-hidden="true" />
                            <span>Sent to public DoH resolvers</span>
                          </h3>
                          <span className="bts-badge bts-badge-neutral bts-mono">3 hostnames</span>
                        </div>
                        <ul className="wapg-list">
                          <li>
                            Deduplicated public domains only:{' '}
                            <code className="bts-mono">stripe.com</code>,{' '}
                            <code className="bts-mono">figma.com</code>,{' '}
                            <code className="bts-mono">linear.app</code>.
                          </li>
                          <li>
                            Queried over HTTPS to <code className="bts-mono">dns.google</code> and{' '}
                            <code className="bts-mono">cloudflare-dns.com</code>. Those resolvers
                            see the queried hostnames and your IP address (not offline).
                          </li>
                          <li>
                            The separate embedded single-domain tool follows a different path
                            through our Worker.
                          </li>
                        </ul>
                      </article>
                    </div>
                  ) : (
                    <div className="wapg-demo-table-wrap" data-demo-view={localFilter}>
                      <table
                        className="wapg-demo-table"
                        aria-label="Illustrative local CSV account-row rejoin demo"
                      >
                        <thead>
                          <tr>
                            <th scope="col">Row</th>
                            <th scope="col">Account ID &amp; Owner (Local)</th>
                            <th scope="col">Raw CSV Input</th>
                            <th scope="col">Deduplicated Host</th>
                            <th scope="col">Rejoined Output</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleDemoRows.map((row) => (
                            <tr key={row.accountId} className={row.isRepeat ? 'is-repeat' : undefined}>
                              <td className="bts-mono bts-num">
                                <span className="wapg-mobile-col" aria-hidden="true">
                                  Row
                                </span>
                                {row.rowNumber}
                              </td>
                              <td>
                                <span className="wapg-mobile-col" aria-hidden="true">
                                  Account ID &amp; Owner (Local)
                                </span>
                                <strong className="bts-mono">{row.accountId}</strong>{' '}
                                <span className="wapg-row-meta">{row.owner} · {row.segment}</span>
                              </td>
                              <td className="bts-mono wapg-cell-url">
                                <span className="wapg-mobile-col" aria-hidden="true">
                                  Raw CSV Input
                                </span>
                                {row.rawUrl}
                              </td>
                              <td className="bts-mono">
                                <span className="wapg-mobile-col" aria-hidden="true">
                                  Deduplicated Host
                                </span>
                                {row.normalizedHost}{' '}
                                <span className="bts-badge bts-badge-neutral bts-mono">
                                  G{row.groupId}
                                </span>
                              </td>
                              <td>
                                <span className="wapg-mobile-col" aria-hidden="true">
                                  Rejoined Output
                                </span>
                                <span className={row.isRepeat ? 'wapg-repeat-note' : undefined}>
                                  {row.dnsSignalPreview}
                                </span>
                                <span className="wapg-row-sub bts-mono">{row.wireNote}</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  id="wapg-panel-crm"
                  role="tabpanel"
                  aria-labelledby="wapg-tab-crm"
                  className="wapg-demo-panel"
                >
                  <dl className="wapg-demo-metrics" aria-label="Wappalyzer Pro workflow summary">
                    <div>
                      <dt>CRM integration</dt>
                      <dd className="bts-mono">1 CRM included</dd>
                      <dd className="wapg-metric-sub">Processes necessary fields; may write back</dd>
                    </div>
                    <div>
                      <dt>Bulk lookup allowance</dt>
                      <dd className="bts-mono">5,000 / month</dd>
                      <dd className="wapg-metric-sub">Suited for recurring sync &amp; lead exports</dd>
                    </div>
                    <div>
                      <dt>Pro commitment</dt>
                      <dd className="bts-mono">$2,400 / year</dd>
                      <dd className="wapg-metric-sub">
                        $200/mo equivalent billed annually (not monthly)
                      </dd>
                    </div>
                  </dl>

                  <div className="wapg-crm-steps">
                    <article className="wapg-crm-step">
                      <span className="bts-mono wapg-step-num">STEP 01 · CONTRACT</span>
                      <h3 className="bts-display wapg-h3">Annual Pro plan commitment</h3>
                      <p>
                        Wappalyzer lets anyone run free single-site lookups, preview list samples,
                        and inspect technology counts. To unlock ongoing bulk lookups (5,000/month)
                        and CRM syncing, the published Pro page lists <strong>$2,400/year</strong>{' '}
                        ($200/month billed annually—not a cancel-anytime $200/month option).
                      </p>
                    </article>

                    <article className="wapg-crm-step">
                      <span className="bts-mono wapg-step-num">STEP 02 · CONNECTION</span>
                      <h3 className="bts-display wapg-h3">Authorize CRM field sync</h3>
                      <p>
                        Connecting a CRM gives the platform ongoing access to required account
                        fields so it can enrich records and potentially write detected web
                        technologies back into your CRM. That is valuable for RevOps teams managing
                        continuous updates across thousands of records.
                      </p>
                    </article>

                    <article className="wapg-crm-step">
                      <span className="bts-mono wapg-step-num">STEP 03 · TRADE-OFF</span>
                      <h3 className="bts-display wapg-h3">When a local CSV check fits better</h3>
                      <p>
                        If your actual job is auditing one event sheet, verifying mail providers for
                        a quarterly renewal pack, or inspecting SPF/DMARC hygiene without signing a
                        $2,400/year contract or wiring CRM OAuth, a browser-local CSV run solves the
                        task in minutes.
                      </p>
                    </article>
                  </div>
                </div>
              )}
            </div>

            <div className="wapg-demo-foot">
              <p>
                Ready to run real public DNS records instead of this walkthrough? Open CSV Studio to
                check up to <strong>{FREE_ROWS} unique domains free</strong>—with no account and no
                CRM integration.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <a
                  href="/csv-tech-stack-checker/"
                  onClick={follow}
                  className="bts-btn bts-btn-primary bts-btn-sm"
                >
                  <FileSpreadsheet size={14} aria-hidden="true" />
                  <span>Check {FREE_ROWS} domains free</span>
                </a>
                <a
                  href="/csv-tech-stack-checker/?demo=agency-120"
                  onClick={follow}
                  className="bts-btn bts-btn-secondary bts-btn-sm"
                >
                  <span>Launch 120-account sample</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Two Different Jobs: Honest Fit Boundaries */}
      <section className="bts-section bts-section-rule" aria-labelledby="wapg-split-heading">
        <div className="bts-container-wide">
          <div className="wapg-section-head">
            <div>
              <h2 id="wapg-split-heading" className="bts-display wapg-h2">
                Two different jobs: continuous CRM web-stack sync vs. one-off DNS verification
              </h2>
              <p className="wapg-lead">
                Teams often compare BulkTechStack and Wappalyzer as direct substitutes, yet they
                inspect different signal layers and serve different cadences. Choosing well starts
                with whether you need automated web discovery or a clean spreadsheet check today.
              </p>
            </div>
          </div>

          <div className="wapg-prose-grid">
            <article className="wapg-split-cell">
              <div className="wapg-cell-head">
                <h3 className="bts-display wapg-h3">When Wappalyzer is the right fit</h3>
                <span className="bts-badge bts-badge-neutral bts-mono">Web stack &amp; CRM sync</span>
              </div>
              <p>
                Wappalyzer shines when you need free single-site lookups to identify frontend
                frameworks, tag managers, ecommerce platforms, or analytics scripts directly on a
                live webpage. Its list samples and technology counts also help marketers size a
                market before committing budget.
              </p>
              <p>
                For teams running always-on enrichment—pushing technology updates into a CRM every
                week or exporting large batches from up to 5,000 monthly bulk lookups—paying
                $2,400/year for Pro gives you automated coverage that a static CSV pass does not try
                to replicate.
              </p>
            </article>

            <article className="wapg-split-cell is-highlight">
              <div className="wapg-cell-head">
                <h3 className="bts-display wapg-h3">When BulkTechStack is the right fit</h3>
                <span className="bts-badge bts-badge-signal bts-mono">Local CSV &amp; live DNS</span>
              </div>
              <p>
                BulkTechStack is built for the opposite moment: you already exported an authorized
                list of target accounts into a spreadsheet, and you want to check their public mail
                routing, SPF lookup health, DMARC posture, identity signals, and verification TXT
                records without integrating a CRM or buying an annual seat.
              </p>
              <p>
                Pick the domain column in CSV Studio, deduplicate repeat hosts automatically, and
                rejoin every raw DNS clue right back beside your original Account IDs. Start free
                with up to {FREE_ROWS} unique domains per batch, or pay{' '}
                <strong>$29 once for 5 batches of up to {PACK_ROWS} unique domains each</strong>.
              </p>
            </article>
          </div>

          <div className="wapg-callout">
            <p>
              <strong>Quick gut check before buying:</strong> if your question is “which websites in
              our market run this script, and how do we keep Salesforce updated automatically?”, stay
              with Wappalyzer. If your question is “does this specific spreadsheet warrant a CRM
              integration just to verify public DNS records once?”, try ten authorized domains in
              BulkTechStack first and verify how the results line up with your original rows.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Eight-Dimension Structured Comparison Table */}
      <section className="bts-section bts-section-rule" aria-labelledby="wapg-matrix-heading">
        <div className="bts-container-wide">
          <div className="wapg-section-head">
            <div>
              <h2 id="wapg-matrix-heading" className="bts-display wapg-h2">
                BulkTechStack vs. Wappalyzer across eight operational dimensions
              </h2>
              <p className="wapg-lead">
                A factual side-by-side breakdown for RevOps leaders, outbound managers, and security
                reviewers weighing a $2,400/year annual CRM workflow against a zero-OAuth CSV tool.
              </p>
            </div>
            <span className="bts-badge bts-mono">Battlecard verified Jan 2027</span>
          </div>

          <div className="wapg-table-wrap">
            <table
              className="wapg-table"
              aria-label="BulkTechStack vs Wappalyzer eight-dimension comparison"
            >
              <thead>
                <tr>
                  <th scope="col">Operational dimension</th>
                  <th scope="col" className="is-bts">
                    BulkTechStack
                  </th>
                  <th scope="col">Wappalyzer</th>
                </tr>
              </thead>
              <tbody>
                {DIMENSION_ROWS.map((row) => (
                  <tr key={row.dimension}>
                    <th scope="row">{row.dimension}</th>
                    <td className="is-bts">
                      <span className="wapg-mobile-col" aria-hidden="true">
                        BulkTechStack
                      </span>
                      {row.bulktechstack}
                    </td>
                    <td>
                      <span className="wapg-mobile-col" aria-hidden="true">
                        Wappalyzer
                      </span>
                      {row.wappalyzer}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="wapg-footnote">
            Prices reflect published USD list pages reviewed on 2027-01-01. Wappalyzer Pro is billed
            annually at $2,400/year ($200/month equivalent) with 5,000 bulk lookups/month and 1 CRM
            integration; promotions, add-ons, and enterprise tiers may vary. BulkTechStack Free (up
            to {FREE_ROWS} unique domains/batch) and the $29 one-time CSV Pack (5 batches of up to{' '}
            {PACK_ROWS} unique domains each, not one 1,250-domain batch) are live today.
          </p>
        </div>
      </section>

      {/* 4. Verifiable 6-Row CSV Specimen */}
      <section className="bts-section bts-section-rule" aria-labelledby="wapg-csv-heading">
        <div className="bts-container-wide">
          <div className="wapg-section-head">
            <div>
              <h2 id="wapg-csv-heading" className="bts-display wapg-h2">
                Test the no-CRM CSV workflow yourself in 60 seconds
              </h2>
              <p className="wapg-lead">
                Download the authorized six-row sample below as{' '}
                <code className="bts-mono">wappalyzer-compare-sample.csv</code>, then upload or
                drop that file into CSV Studio’s <strong>Drop CRM CSV or click to browse</strong>{' '}
                area. (Do not paste multi-column CSV text into the plain domain textbox.)
              </p>
            </div>
          </div>

          <div className="wapg-specimen-plate">
            <div className="wapg-specimen-bar">
              <div className="wapg-specimen-meta bts-mono">
                <span>wappalyzer-compare-sample.csv</span>
                <span className="bts-badge bts-badge-signal bts-mono">
                  6 account rows · 5 unique domains · fits free {FREE_ROWS}-domain batch
                </span>
              </div>
              <div className="wapg-specimen-actions">
                <button
                  type="button"
                  className="bts-btn bts-btn-signal bts-btn-sm"
                  onClick={handleDownloadCsv}
                >
                  <Download size={14} aria-hidden="true" />
                  <span>Download sample .csv</span>
                </button>
                <button
                  type="button"
                  className={`bts-btn bts-btn-secondary bts-btn-sm${copiedCsv ? ' is-copied' : ''}`}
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

            <div className="wapg-code-well">
              <pre className="bts-mono">
                <code>{WAPPALYZER_BATCH_CSV}</code>
              </pre>
            </div>

            <div className="wapg-verify-grid">
              <article className="wapg-verify-cell">
                <h3 className="bts-display wapg-h3">1. Messy URL normalization</h3>
                <p>
                  <code className="bts-mono">https://stripe.com/payments</code>,{' '}
                  <code className="bts-mono">www.figma.com</code>, and{' '}
                  <code className="bts-mono">linear.app/changelog</code> clean automatically into
                  canonical domains without manual Excel formulas.
                </p>
              </article>

              <article className="wapg-verify-cell">
                <h3 className="bts-display wapg-h3">2. Duplicate-domain rejoin</h3>
                <p>
                  <code className="bts-mono">ACC-2042</code> and{' '}
                  <code className="bts-mono">ACC-2044</code> both resolve to{' '}
                  <code className="bts-mono">figma.com</code>. CSV Studio queries it once, counts 5
                  unique domains toward your free batch, and keeps all 6 rows and both owners in the
                  exported CSV.
                </p>
              </article>

              <article className="wapg-verify-cell">
                <h3 className="bts-display wapg-h3">3. Raw DNS proof</h3>
                <p>
                  Click any enriched row to read the exact authoritative{' '}
                  <code className="bts-mono">MX</code>, <code className="bts-mono">TXT</code>,{' '}
                  <code className="bts-mono">NS</code>, <code className="bts-mono">CAA</code>, or{' '}
                  <code className="bts-mono">_dmarc</code> record returned—no black-box score
                  without an inspectable source.
                </p>
              </article>

              <article className="wapg-verify-cell">
                <h3 className="bts-display wapg-h3">4. DevTools audit check</h3>
                <p>
                  Open your browser’s <code className="bts-mono">Network</code> tab during the scan.
                  You will see HTTPS queries to public DoH resolvers for the 5 deduplicated public
                  hostnames—never your uploaded CSV file or{' '}
                  <code className="bts-mono">Account_ID</code> column.
                </p>
              </article>
            </div>

            <div className="wapg-specimen-foot">
              <div className="wapg-action-row">
                <a
                  href="/csv-tech-stack-checker/"
                  onClick={follow}
                  className="bts-btn bts-btn-primary"
                >
                  <FileSpreadsheet size={15} aria-hidden="true" />
                  <span>Open CSV Studio</span>
                </a>
                <a
                  href="/dns-stack-decoder/"
                  onClick={follow}
                  className="bts-btn bts-btn-secondary"
                >
                  <span>Inspect one domain first</span>
                </a>
                <a href="/privacy/" onClick={follow} className="bts-btn bts-btn-ghost">
                  <span>Read privacy boundary</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Honest Privacy & Extension Boundary */}
      <section className="bts-section bts-section-rule" aria-labelledby="wapg-privacy-heading">
        <div className="bts-container-wide">
          <div className="wapg-section-head">
            <div>
              <h2 id="wapg-privacy-heading" className="bts-display wapg-h2">
                Honest privacy boundaries for both BulkTechStack and Wappalyzer
              </h2>
              <p className="wapg-lead">
                Security teams deserve accurate data-flow descriptions rather than fear-mongering.
                Here is how each product handles files, DNS queries, CRM fields, and browser
                extensions according to published documentation.
              </p>
            </div>
          </div>

          <div className="wapg-boundary-grid">
            <article className="wapg-boundary-col is-local">
              <div className="wapg-cell-head">
                <h3 className="bts-display wapg-h3">
                  <Lock size={15} aria-hidden="true" />
                  <span>BulkTechStack CSV Studio boundary</span>
                </h3>
                <span className="bts-badge bts-badge-signal bts-mono">Local parse · live DoH</span>
              </div>
              <ul className="wapg-list">
                <li>
                  <strong>Stays local:</strong> your CSV file,{' '}
                  <code className="bts-mono">Account_ID</code> values, owner names, and custom CRM
                  columns are parsed and rejoined strictly inside browser memory.
                </li>
                <li>
                  <strong>Crosses the wire:</strong> live lookups are not offline. Deduplicated
                  public domain names are queried directly over HTTPS against{' '}
                  <code className="bts-mono">dns.google</code> and{' '}
                  <code className="bts-mono">cloudflare-dns.com</code>, which see the queried
                  domains and your IP address.
                </li>
                <li>
                  <strong>Separate single-domain widget:</strong> the embedded single-domain DNS
                  checker takes a different server path through our Cloudflare Worker.
                </li>
                <li>
                  <strong>Checkout account:</strong> purchasing a $29 CSV Pack requires Google
                  sign-in so unused batch credits stay recoverable across sessions.
                </li>
              </ul>
            </article>

            <article className="wapg-boundary-col">
              <div className="wapg-cell-head">
                <h3 className="bts-display wapg-h3">
                  <RefreshCw size={15} aria-hidden="true" />
                  <span>Wappalyzer published privacy boundary</span>
                </h3>
                <span className="bts-badge bts-badge-neutral bts-mono">No scare claims</span>
              </div>
              <ul className="wapg-list">
                <li>
                  <strong>Hosted lookups &amp; uploads:</strong> domains, URLs, or files you submit
                  to Wappalyzer’s web services are processed to run those lookups and deliver list
                  exports.
                </li>
                <li>
                  <strong>CRM integration:</strong> when you connect a CRM, Wappalyzer processes
                  the necessary account fields and may write detected technology attributes back to
                  your CRM records.
                </li>
                <li>
                  <strong>Browser extension:</strong> detection runs locally inside the extension.
                  When optional sharing is enabled, it can periodically send site metadata—such as
                  hostname, protocol, and detected technologies. We do not characterize it as
                  unconditionally uploading your personal browsing history.
                </li>
                <li>
                  <strong>Managed-device tip:</strong> IT teams evaluating any extension or CRM
                  integration should review exact workspace settings and sharing toggles before
                  rollout.
                </li>
              </ul>
            </article>
          </div>
        </div>
      </section>

      {/* 6. $2,400/yr Annual Pro vs. $29 Once CSV Pack + Outbound Bridge */}
      <section className="bts-section bts-section-rule" aria-labelledby="wapg-bridge-heading">
        <div className="bts-container-wide">
          <div className="wapg-section-head">
            <div>
              <h2 id="wapg-bridge-heading" className="bts-display wapg-h2">
                $2,400/year annual Pro vs. $29 one-time CSV Pack math
              </h2>
              <p className="wapg-lead">
                Evaluate the total cash commitment against your real lookup cadence—plus standalone
                DNS checkers and sales-brief tools when you only need specific evidence.
              </p>
            </div>
          </div>

          <div className="wapg-bridge-grid">
            <article className="wapg-bridge-card">
              <div className="wapg-cell-head">
                <h3 className="bts-display wapg-h3">
                  <span>One-time spreadsheet cadence</span>
                </h3>
                <span className="bts-badge bts-badge-neutral bts-mono">No monthly fee</span>
              </div>
              <dl className="wapg-econ-strip" aria-label="BulkTechStack live pricing summary">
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
                Suppose RevOps runs four quarterly 200-domain account refreshes plus one 240-domain
                trade-show spreadsheet—1,040 unique domains across five separate runs in a year.
                Every run fits inside a single <strong>$29 one-time CSV Pack</strong> (five batches
                of up to {PACK_ROWS} unique domains each, not one 1,250-domain batch and not
                unlimited usage). Credits never expire and there is no auto-renewal.
              </p>
              <p>
                By contrast, Wappalyzer Pro is priced for continuous monthly scale: $2,400 billed
                annually ($200/month equivalent) with 5,000 bulk lookups per month and 1 CRM
                integration. Paying for that annual capacity only pays back when your team regularly
                enriches thousands of accounts or syncs live CRM records every month.
              </p>
              <div className="wapg-card-cta">
                <a
                  href="/pricing/#csv-pack"
                  onClick={follow}
                  className="bts-btn bts-btn-secondary"
                >
                  <span>View $29 CSV Pack (5 × 250)</span>
                </a>
                <a href="/builtwith-vs-wappalyzer/" onClick={follow} className="bts-btn bts-btn-ghost">
                  <span>BuiltWith vs Wappalyzer</span>
                </a>
                <a href="/vs-builtwith/" onClick={follow} className="bts-btn bts-btn-ghost">
                  <span>Compare vs BuiltWith</span>
                </a>
                <a href="/vs-runsonwhat/" onClick={follow} className="bts-btn bts-btn-ghost">
                  <span>Compare vs RunsOnWhat</span>
                </a>
              </div>
            </article>

            <article className="wapg-bridge-card is-signal">
              <div className="wapg-cell-head">
                <h3 className="bts-display wapg-h3">
                  <Sparkles size={15} aria-hidden="true" />
                  <span>Direct handoff to DNS checkers &amp; Sales Briefs</span>
                </h3>
                <span className="bts-badge bts-badge-signal bts-mono">Standalone tools</span>
              </div>
              <p>
                DNS evidence becomes most useful when a rep can verify the exact record behind a
                provider clue before calling an account. Pair CSV Studio with these focused pages
                (standalone static HTML tools load directly with zero SPA wait):
              </p>
              <ul className="wapg-list">
                <li>
                  <a href="/bulk-mx-lookup/" onClick={follow}>
                    Bulk MX Lookup
                  </a>
                  : compare mail routes, priorities, and Null MX across up to 10 domains.
                </li>
                <li>
                  <a href="/bulk-spf-lookup/" onClick={follow}>
                    Bulk SPF Lookup
                  </a>
                  : trace nested includes against the RFC 7208 10-term DNS lookup budget.
                </li>
                <li>
                  <a href="/bulk-dmarc-checker/" onClick={follow}>
                    Bulk DMARC Checker
                  </a>
                  : inspect exact-host enforcement policies (<code className="bts-mono">none</code>,{' '}
                  <code className="bts-mono">quarantine</code>,{' '}
                  <code className="bts-mono">reject</code>).
                </li>
                <li>
                  <a href="/cli-and-extension/" onClick={follow}>
                    Free CLI &amp; Chrome Extension
                  </a>
                  : check 1–250 hosts from a terminal with our Node.js CLI or inspect one active tab.
                </li>
                <li>
                  <a href="/methodology/" onClick={follow}>
                    Methodology
                  </a>
                  : review how confidence levels work and why DNS records never prove spend.
                </li>
              </ul>
              <div className="wapg-card-cta">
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
          </div>
        </div>
      </section>

      {/* 7. B2B Buyer FAQ (Native <details>, works with or without JS) */}
      <section className="bts-section bts-section-rule" aria-labelledby="wapg-faq-heading">
        <div className="bts-container-wide">
          <div className="wapg-faq-layout">
            <div className="wapg-faq-aside">
              <h2 id="wapg-faq-heading" className="bts-display wapg-h2">
                Frequently asked questions
              </h2>
              <p>
                Straight answers on annual billing math, CRM OAuth boundaries, extension privacy,
                and when to pair DNS verification with Wappalyzer’s web-stack detection.
              </p>
              <div className="wapg-faq-links">
                <a
                  href="/csv-tech-stack-checker/"
                  onClick={follow}
                  className="bts-btn bts-btn-primary"
                >
                  <FileSpreadsheet size={15} aria-hidden="true" />
                  <span>Check {FREE_ROWS} domains free</span>
                </a>
                <a
                  href="/csv-tech-stack-checker/?demo=agency-120"
                  onClick={follow}
                  className="bts-btn bts-btn-secondary"
                >
                  <span>Launch 120-account sample</span>
                </a>
                <a
                  href="/pricing/#csv-pack"
                  onClick={follow}
                  className="bts-btn bts-btn-secondary"
                >
                  <span>$29 CSV Pack details</span>
                </a>
              </div>
            </div>

            <div className="bw-faq-list wapg-faq-list">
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

          <p className="wapg-disclaimer">
            Written by BulkTechStack. Wappalyzer is a trademark of its respective owner, used here
            solely for identification and factual comparison. BulkTechStack is not affiliated with,
            sponsored by, or endorsed by Wappalyzer. Pricing and privacy statements reflect publicly
            available pages reviewed on 2027-01-01; confirm current terms on each vendor’s site
            before purchasing.
          </p>
        </div>
      </section>
    </div>
  );
}
