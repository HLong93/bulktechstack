import { useMemo, useRef, useState, type ChangeEvent, type MouseEvent } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  FileSpreadsheet,
  Globe,
  Lock,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  FREE_BATCH_LIMIT,
  PACK_BATCH_COUNT,
  PACK_BATCH_LIMIT,
  PACK_PRICE_USD,
  PLANNER_FAQS,
  PLANNER_FIXTURES,
  PLANNER_H1,
  PLANNER_LEAD,
  analyzeCsvForCapacity,
  buildBatchPlanExportCsv,
  buildBatchPlanMarkdownSummary,
  buildSampleFixtureCsv,
  computeCapacityPlan,
  type PlannerFixtureId,
} from '../engine/batchCapacityPlanner';
import {
  FILE_TOO_LARGE_ERROR,
  MAX_CSV_FILE_BYTES,
  UNSUPPORTED_FILE_ERROR,
  hasBinaryOrPdfSignature,
  parseCsvText,
  triggerCsvDownload,
} from '../engine/csvParser';
import { isStaticDocumentPath } from '../normalizeRoutePath';
import { GlassSelect } from './GlassSelect';

export interface CsvBatchPlannerPageProps {
  onNavigate?: (path: string) => void;
}

const DEFAULT_FIXTURE: PlannerFixtureId = 'crm-300';
const INITIAL_CRM_300_CSV = buildSampleFixtureCsv(DEFAULT_FIXTURE);
const MAX_VISIBLE_BATCH_ROWS = 10;

function fallbackCopy(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

const COMPETITOR_ROWS: ReadonlyArray<{
  readonly dimension: string;
  readonly btsFree: string;
  readonly btsPack: string;
  readonly builtWith: string;
  readonly wappalyzer: string;
}> = [
  {
    dimension: 'Starting price & billing model',
    btsFree: '$0 (up to 10 unique domains/batch)',
    btsPack: `$${PACK_PRICE_USD} once (USD before tax · no subscription)`,
    builtWith: 'Basic $295/month subscription',
    wappalyzer: 'Pro $2,400/year ($200/mo billed annually)',
  },
  {
    dimension: 'Included capacity unit',
    btsFree: '10 unique domains per run, unlimited repeat runs',
    btsPack: '5 separate batches × up to 250 unique domains (not 1 × 1,250)',
    builtWith: '2 technologies · list exports & API access vary by tier',
    wappalyzer: '5,000 bulk lookups/month · 1 CRM integration',
  },
  {
    dimension: 'Primary strength',
    btsFree: 'Quick pilot checks on public DNS before buying',
    btsPack: 'Enriching an existing authorized CRM CSV via live DNS',
    builtWith: 'Broad historical web-technology index & lead discovery',
    wappalyzer: 'Frontend JS/CMS detection & continuous CRM sync',
  },
  {
    dimension: 'Duplicate & shared-domain rows',
    btsFree: 'Metered per unique host; all original rows rejoined',
    btsPack: '3 Account IDs sharing 1 domain = 1 metered unit, 3 exported rows',
    builtWith: 'Oriented around website reports & technology lead lists',
    wappalyzer: 'Bulk lookup quotas & synced CRM records',
  },
  {
    dimension: 'Data path for this page vs live lookup',
    btsFree: 'Planner: 100% offline · Studio: unique hosts via DoH',
    btsPack: 'Planner: 100% offline · Studio: CSV stays local, hosts queried via DoH',
    builtWith: 'Cloud platform & indexed web crawl database',
    wappalyzer: 'Extension detects locally with optional sharing; cloud Pro for CRM sync',
  },
];

const RELATED_WORKFLOWS: ReadonlyArray<{
  readonly href: string;
  readonly title: string;
  readonly desc: string;
}> = [
  {
    href: '/csv-tech-stack-checker/',
    title: 'CSV Tech Stack Studio',
    desc: 'Run live RFC 8484 DoH DNS checks (10 free or 5 × 250 with CSV Pack) and rejoin to every row.',
  },
  {
    href: '/pricing/#csv-pack',
    title: 'Pricing & $29 CSV Pack',
    desc: 'Review exact one-time pack terms, no-account direct checkout, optional email recovery, and non-expiring batch credits.',
  },
  {
    href: '/dns-stack-decoder/',
    title: 'DNS Stack Decoder',
    desc: 'Decode one domain’s MX, SPF, DMARC, and TXT records free with Markdown and JSON export.',
  },
  {
    href: '/agency-tech-stack-audit/',
    title: 'Agency Tech Stack Audit',
    desc: 'Workflow guide for client retainers, multi-account spreadsheets, and evidence boundaries.',
  },
  {
    href: '/bulk-mx-lookup/',
    title: 'Bulk MX Lookup',
    desc: 'Compare mail routing priorities, tied exchanges, and Null MX records across up to 10 hosts.',
  },
  {
    href: '/vs-builtwith/',
    title: 'BulkTechStack vs BuiltWith',
    desc: 'Compare DNS enrichment for an existing account CSV against BuiltWith website discovery.',
  },
  {
    href: '/wappalyzer-alternative/',
    title: 'Wappalyzer Alternative Guide',
    desc: 'Honest comparison of $29 once browser-local CSV checks vs Wappalyzer Pro ($2,400/yr).',
  },
  {
    href: '/methodology/',
    title: 'Methodology & Signal Integrity',
    desc: 'How hedged DoH resolution, SPF term budgets, and confidence levels work across all tools.',
  },
  {
    href: '/privacy/',
    title: 'Privacy Policy',
    desc: 'Exact browser-local CSV handling, public DoH hostnames, and optional analytics disclosures.',
  },
];

export function CsvBatchPlannerPage({ onNavigate }: CsvBatchPlannerPageProps) {
  const [activeFixtureId, setActiveFixtureId] = useState<PlannerFixtureId | null>(DEFAULT_FIXTURE);
  const [sourceName, setSourceName] = useState<string>(PLANNER_FIXTURES[0].fileName);
  const [csvText, setCsvText] = useState<string>(INITIAL_CRM_300_CSV);
  const [selectedDomainCol, setSelectedDomainCol] = useState<string | undefined>(undefined);
  const [selectedAccountIdCol, setSelectedAccountIdCol] = useState<string | null | undefined>(
    undefined
  );
  const [manualUniqueCount, setManualUniqueCount] = useState<number | null>(null);
  const [existingPackCredits, setExistingPackCredits] = useState<number>(0);
  const [hybridFreeTail, setHybridFreeTail] = useState<boolean>(false);
  const [showAllFreeBatches, setShowAllFreeBatches] = useState<boolean>(false);
  const [showAllPackBatches, setShowAllPackBatches] = useState<boolean>(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const analysis = useMemo(() => {
    if (!csvText.trim()) return null;
    return analyzeCsvForCapacity(csvText, {
      sourceName,
      domainColumn: selectedDomainCol,
      accountIdColumn: selectedAccountIdCol,
    });
  }, [csvText, sourceName, selectedDomainCol, selectedAccountIdCol]);

  const effectiveUniqueDomains =
    manualUniqueCount !== null
      ? manualUniqueCount
      : analysis && !analysis.sheet.error
        ? analysis.uniqueDomains
        : 0;

  const plan = useMemo(
    () =>
      computeCapacityPlan({
        uniqueDomains: effectiveUniqueDomains,
        existingPackCredits,
        hybridFreeTail,
      }),
    [effectiveUniqueDomains, existingPackCredits, hybridFreeTail]
  );

  const activeFixtureMeta = useMemo(
    () => PLANNER_FIXTURES.find((f) => f.id === activeFixtureId) ?? null,
    [activeFixtureId]
  );

  const domainOptions = useMemo(
    () => (analysis?.headers ?? []).map((header) => ({ value: header, label: header })),
    [analysis]
  );

  const accountIdOptions = useMemo(
    () => [
      { value: '__none__', label: 'Use row numbers only' },
      ...(analysis?.headers ?? []).map((header) => ({ value: header, label: header })),
    ],
    [analysis]
  );

  const visibleFreeBatches = showAllFreeBatches
    ? plan.freePath.batches
    : plan.freePath.batches.slice(0, MAX_VISIBLE_BATCH_ROWS);

  const visiblePackBatches = showAllPackBatches
    ? plan.packPath.batches
    : plan.packPath.batches.slice(0, MAX_VISIBLE_BATCH_ROWS);

  const handleLinkClick = (event: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (!onNavigate || isStaticDocumentPath(path)) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onNavigate(path);
  };

  const handleLoadFixture = (fixtureId: PlannerFixtureId) => {
    const meta = PLANNER_FIXTURES.find((item) => item.id === fixtureId);
    if (!meta) return;
    setActiveFixtureId(fixtureId);
    setSourceName(meta.fileName);
    setCsvText(buildSampleFixtureCsv(fixtureId));
    setSelectedDomainCol(undefined);
    setSelectedAccountIdCol(undefined);
    setManualUniqueCount(null);
    setFileError(null);
    setShowAllFreeBatches(false);
    setShowAllPackBatches(false);
  };

  const handleTextChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setActiveFixtureId(null);
    setSourceName('pasted-input.csv');
    setCsvText(event.target.value);
    setSelectedDomainCol(undefined);
    setSelectedAccountIdCol(undefined);
    setManualUniqueCount(null);
    setFileError(null);
  };

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_CSV_FILE_BYTES) {
      setFileError(FILE_TOO_LARGE_ERROR);
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      if (hasBinaryOrPdfSignature(new Uint8Array(buffer))) {
        setFileError(UNSUPPORTED_FILE_ERROR);
        return;
      }
      const text = new TextDecoder('utf-8').decode(buffer);
      const parsed = parseCsvText(text, file.name);
      if (parsed.error) {
        setFileError(parsed.error);
        return;
      }
      setActiveFixtureId(null);
      setSourceName(file.name);
      setCsvText(text);
      setSelectedDomainCol(undefined);
      setSelectedAccountIdCol(undefined);
      setManualUniqueCount(null);
      setFileError(null);
      setShowAllFreeBatches(false);
      setShowAllPackBatches(false);
    } catch {
      setFileError(UNSUPPORTED_FILE_ERROR);
    }
  };

  const handleDownloadActiveFixture = () => {
    const text = activeFixtureId ? buildSampleFixtureCsv(activeFixtureId) : csvText;
    if (!text.trim()) return;
    const downloadName = activeFixtureMeta?.fileName ?? 'bulktechstack-input.csv';
    triggerCsvDownload(text, downloadName);
  };

  const handleDownloadBatchPlan = () => {
    if (!analysis || analysis.sheet.error || analysis.totalRows === 0) return;
    const csv = buildBatchPlanExportCsv(analysis, plan);
    const base = sourceName.replace(/\.[^.]+$/, '') || 'csv-batch-plan';
    triggerCsvDownload(csv, `${base}-batch-plan.csv`);
  };

  const handleCopyMarkdown = async () => {
    const md = buildBatchPlanMarkdownSummary(
      analysis && !analysis.sheet.error ? analysis : null,
      plan
    );
    let copied = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(md);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      copied = fallbackCopy(md);
    }
    setCopiedSummary(copied);
    if (copied) {
      window.setTimeout(() => setCopiedSummary(false), 1800);
    }
  };

  const showSharedProof = Boolean(analysis && !analysis.sheet.error && analysis.sharedDomainCount > 0);
  const canExportPlan = Boolean(analysis && !analysis.sheet.error && analysis.totalRows > 0);
  const hybridWouldSave =
    plan.uniqueDomains > FREE_BATCH_LIMIT &&
    plan.uniqueDomains % PACK_BATCH_LIMIT > 0 &&
    plan.uniqueDomains % PACK_BATCH_LIMIT <= FREE_BATCH_LIMIT;

  return (
    <div className="bcp-root" data-csv-batch-planner="true">
      {/* Hero Header (keep h1 + p directly adjacent for schema parity) */}
      <section className="bts-page-head">
        <div className="bts-container-wide">
          <nav className="bcp-breadcrumb" aria-label="Breadcrumb">
            <a href="/" onClick={(e) => handleLinkClick(e, '/')}>
              BulkTechStack
            </a>
            <span aria-hidden="true">/</span>
            <a
              href="/csv-tech-stack-checker/"
              onClick={(e) => handleLinkClick(e, '/csv-tech-stack-checker/')}
            >
              CSV Tech Stack Studio
            </a>
            <span aria-hidden="true">/</span>
            <span>CSV Batch Capacity Planner</span>
          </nav>

          <h1 className="bts-page-title">{PLANNER_H1}</h1>
          <p className="bts-page-lead">{PLANNER_LEAD}</p>

          <div className="bcp-hero-badges">
            <span className="bts-badge bts-badge-ok bts-mono">
              <ShieldCheck size={13} aria-hidden="true" />
              100% Offline in Browser
            </span>
            <span className="bts-badge bts-badge-neutral bts-mono">0 DNS Queries</span>
            <span className="bts-badge bts-badge-neutral bts-mono">0 CSV Uploads</span>
            <span className="bts-badge bts-badge-neutral bts-mono">
              Free {FREE_BATCH_LIMIT}/batch · ${PACK_PRICE_USD} once ({PACK_BATCH_COUNT} ×{' '}
              {PACK_BATCH_LIMIT})
            </span>
          </div>

          <div className="bcp-hero-actions">
            <a
              href="/csv-tech-stack-checker/"
              className="bts-btn bts-btn-primary"
              onClick={(e) => handleLinkClick(e, '/csv-tech-stack-checker/')}
            >
              Open Live CSV Studio
            </a>
            <a
              href="/pricing/#csv-pack"
              className="bts-btn bts-btn-secondary"
              onClick={(e) => handleLinkClick(e, '/pricing/#csv-pack')}
            >
              View ${PACK_PRICE_USD} once CSV Pack
            </a>
          </div>
        </div>
      </section>

      <div className="bts-container-wide">
        {/* Interactive Offline Capacity Workbench */}
        <section className="bcp-section" aria-label="Offline CSV Batch Capacity Planner workbench">
          <div className="bcp-workbench">
            <div className="bcp-toolbar">
              <div className="bcp-fixture-group" role="group" aria-label="Built-in RFC 2606 example fixtures">
                {PLANNER_FIXTURES.map((fixture) => (
                  <button
                    key={fixture.id}
                    type="button"
                    className={`bcp-chip-btn${activeFixtureId === fixture.id ? ' is-active' : ''}`}
                    aria-pressed={activeFixtureId === fixture.id}
                    onClick={() => handleLoadFixture(fixture.id)}
                  >
                    {fixture.shortLabel}
                  </button>
                ))}
              </div>

              <div className="bcp-fixture-group">
                <label className="bcp-file-label">
                  <Upload size={13} aria-hidden="true" />
                  Select local CSV
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.tsv,.txt,text/csv,text/plain"
                    className="bcp-file-input"
                    onChange={handleFileUpload}
                  />
                </label>
                <button
                  type="button"
                  className="bcp-chip-btn"
                  onClick={handleDownloadActiveFixture}
                  disabled={!csvText.trim()}
                >
                  <Download size={13} aria-hidden="true" />
                  Download fixture CSV
                </button>
              </div>
            </div>

            {(fileError || analysis?.sheet.error) && (
              <div className="bcp-error-banner" role="alert">
                {fileError ?? analysis?.sheet.error}
              </div>
            )}

            <div className="bcp-input-grid">
              <div className="bcp-pane">
                <div className="bcp-pane-head">
                  <label htmlFor="bcp-csv-input" className="bcp-field-label">
                    Local CSV or Domain List ({sourceName})
                  </label>
                  <span className="bts-mono bts-subtle" style={{ fontSize: '0.72rem' }}>
                    Parsed in memory · never leaves tab
                  </span>
                </div>
                <textarea
                  id="bcp-csv-input"
                  className="bcp-textarea"
                  value={csvText}
                  onChange={handleTextChange}
                  spellCheck={false}
                  placeholder="Paste CSV rows with headers (Account_ID,Website_URL) or one domain per line..."
                />
                <p className="bcp-fixture-note">
                  {activeFixtureMeta
                    ? activeFixtureMeta.description
                    : 'Supports comma, semicolon, or tab-delimited CSV files (up to 10 MB) as well as plain one-domain-per-line lists. Uses RFC 2606 .example domains in built-in samples.'}
                </p>
              </div>

              <div className="bcp-pane">
                <div className="bcp-control-stack">
                  {analysis && !analysis.sheet.error && !analysis.isDomainList && (
                    <div className="bcp-control-row">
                      <div className="bcp-field">
                        <span className="bcp-field-label" id="bcp-domain-col-label">
                          Domain column
                        </span>
                        <GlassSelect
                          id="bcp-domain-col"
                          ariaLabelledBy="bcp-domain-col-label"
                          options={domainOptions}
                          value={analysis.domainColumn}
                          onChange={(val) => {
                            setSelectedDomainCol(val);
                            setManualUniqueCount(null);
                          }}
                          fullWidth
                        />
                      </div>
                      <div className="bcp-field">
                        <span className="bcp-field-label" id="bcp-account-col-label">
                          Account ID column
                        </span>
                        <GlassSelect
                          id="bcp-account-col"
                          ariaLabelledBy="bcp-account-col-label"
                          options={accountIdOptions}
                          value={analysis.accountIdColumn ?? '__none__'}
                          onChange={(val) =>
                            setSelectedAccountIdCol(val === '__none__' ? null : val)
                          }
                          fullWidth
                        />
                      </div>
                    </div>
                  )}

                  <div className="bcp-control-row">
                    <div className="bcp-field">
                      <label htmlFor="bcp-manual-unique" className="bcp-field-label">
                        Confirmed unique domains
                      </label>
                      <input
                        id="bcp-manual-unique"
                        type="number"
                        min={0}
                        max={100000}
                        step={1}
                        className="bcp-num-input"
                        value={effectiveUniqueDomains}
                        onChange={(event) => {
                          const parsed = Number.parseInt(event.target.value, 10);
                          setManualUniqueCount(Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
                        }}
                      />
                    </div>
                    <div className="bcp-field">
                      <label htmlFor="bcp-existing-credits" className="bcp-field-label">
                        Existing Pack credits
                      </label>
                      <input
                        id="bcp-existing-credits"
                        type="number"
                        min={0}
                        max={1000}
                        step={1}
                        className="bcp-num-input"
                        value={existingPackCredits}
                        onChange={(event) => {
                          const parsed = Number.parseInt(event.target.value, 10);
                          setExistingPackCredits(
                            Number.isFinite(parsed) ? Math.max(0, Math.min(1000, parsed)) : 0
                          );
                        }}
                      />
                    </div>
                  </div>

                  {manualUniqueCount !== null && (
                    <div>
                      <button
                        type="button"
                        className="bcp-chip-btn"
                        onClick={() => setManualUniqueCount(null)}
                      >
                        Manual override active · Sync from CSV
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    className={`bcp-toggle-btn${hybridFreeTail ? ' is-active' : ''}`}
                    aria-pressed={hybridFreeTail}
                    onClick={() => setHybridFreeTail((prev) => !prev)}
                  >
                    <span>
                      <span className="bcp-toggle-title">
                        Hybrid Free-Tail Split (≤{FREE_BATCH_LIMIT} leftover domains)
                      </span>
                      <span className="bcp-toggle-desc">
                        Run small remainders in a $0 Free batch instead of spending a full{' '}
                        {PACK_BATCH_LIMIT}-domain Pack credit.
                        {hybridWouldSave
                          ? ` Saves 1 credit on ${plan.uniqueDomains.toLocaleString('en-US')} unique domains.`
                          : ''}
                      </span>
                    </span>
                    <span className="bcp-toggle-pill">{hybridFreeTail ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 5-Cell KPI Strata */}
            <div className="bcp-kpi-strip" aria-label="CSV deduplication and metering summary">
              <div className="bcp-kpi-cell">
                <div className="bcp-kpi-label">Total CSV Rows</div>
                <div className="bcp-kpi-value" data-kpi="total-rows">
                  {analysis && !analysis.sheet.error
                    ? analysis.totalRows.toLocaleString('en-US')
                    : '—'}
                </div>
                <div className="bcp-kpi-sub">
                  {manualUniqueCount !== null
                    ? 'Manual domain count override'
                    : 'Preserved on export'}
                </div>
              </div>

              <div className="bcp-kpi-cell">
                <div className="bcp-kpi-label">Unique Domains Metered</div>
                <div className="bcp-kpi-value is-signal" data-kpi="unique-domains">
                  {plan.uniqueDomains.toLocaleString('en-US')}
                </div>
                <div className="bcp-kpi-sub">
                  {manualUniqueCount !== null
                    ? 'Entered manually'
                    : 'Normalized deduplicated hosts'}
                </div>
              </div>

              <div className="bcp-kpi-cell">
                <div className="bcp-kpi-label">Duplicate Rows Saved</div>
                <div className="bcp-kpi-value" data-kpi="duplicate-rows">
                  {analysis && !analysis.sheet.error
                    ? analysis.duplicateRows.toLocaleString('en-US')
                    : '—'}
                </div>
                <div className="bcp-kpi-sub">
                  {analysis && !analysis.sheet.error
                    ? `${analysis.lookupSavingsPct}% fewer lookups vs total rows`
                    : '0 extra lookups billed'}
                </div>
              </div>

              <div className="bcp-kpi-cell">
                <div className="bcp-kpi-label">Shared-Domain Accounts</div>
                <div className="bcp-kpi-value" data-kpi="shared-rows">
                  {analysis && !analysis.sheet.error
                    ? analysis.sharedAccountRowCount.toLocaleString('en-US')
                    : '—'}
                </div>
                <div className="bcp-kpi-sub">
                  {analysis && !analysis.sheet.error
                    ? `Across ${analysis.sharedDomainCount} shared ${analysis.sharedDomainCount === 1 ? 'domain' : 'domains'}`
                    : '1 unit per host, all rows kept'}
                </div>
              </div>

              <div className="bcp-kpi-cell">
                <div className="bcp-kpi-label">Blank / Invalid Excluded</div>
                <div className="bcp-kpi-value" data-kpi="invalid-rows">
                  {analysis && !analysis.sheet.error
                    ? analysis.invalidRows.toLocaleString('en-US')
                    : '—'}
                </div>
                <div className="bcp-kpi-sub">
                  {analysis && !analysis.sheet.error
                    ? `${analysis.blankRows} blank · ${analysis.malformedRows} malformed`
                    : 'Excluded from DNS batch'}
                </div>
              </div>
            </div>

            {/* Shared-Domain Multi-Account Proof */}
            {showSharedProof && analysis && (
              <div className="bcp-subblock">
                <div className="bcp-pane-head">
                  <h2 className="bcp-h3">
                    <FileSpreadsheet size={16} aria-hidden="true" />
                    Shared-domain multi-account proof
                  </h2>
                  <span className="bts-mono bts-subtle" style={{ fontSize: '0.74rem' }}>
                    Showing top {Math.min(6, analysis.sharedDomainGroups.length)} of{' '}
                    {analysis.sharedDomainGroups.length} shared domains
                  </span>
                </div>
                <p className="bcp-fixture-note" style={{ marginTop: 0 }}>
                  Multiple CRM accounts frequently share a single parent domain. Each shared host is
                  metered as <strong>1 unique domain unit</strong> during DNS lookup, while every
                  original Account ID receives its own rejoined row in the exported CSV.
                </p>
                <div className="bcp-table-wrap">
                  <table className="bcp-table" aria-label="Shared domains across multiple accounts">
                    <thead>
                      <tr>
                        <th>Normalized Domain</th>
                        <th>Raw Input Examples</th>
                        <th>Account IDs Sharing Host</th>
                        <th>Metered Units</th>
                        <th>Exported Rows Returned</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.sharedDomainGroups.slice(0, 6).map((group) => (
                        <tr key={group.host}>
                          <td className="bts-mono" style={{ color: 'var(--bts-ink-primary)' }}>
                            {group.host}
                          </td>
                          <td className="bts-mono">{group.rawSamples.join(' · ')}</td>
                          <td className="bts-mono">
                            {group.accountIds.slice(0, 4).join(', ')}
                            {group.accountIds.length > 4
                              ? ` +${group.accountIds.length - 4} more`
                              : ''}
                          </td>
                          <td className="bts-mono">1 unit</td>
                          <td className="bts-mono" style={{ color: 'var(--bts-ink-primary)' }}>
                            {group.exportedRows} rows
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Dual Transparent Batch Schedules */}
            <div className="bcp-schedule-grid">
              {/* Free Path */}
              <div className="bcp-schedule-card" data-schedule="free">
                <div className="bcp-schedule-head">
                  <h2 className="bcp-h3">Free Path ({FREE_BATCH_LIMIT} unique/batch)</h2>
                  <span className="bcp-schedule-price">$0</span>
                </div>
                <div className="bcp-schedule-stats">
                  <div>
                    <span className="bcp-kpi-label">Free Batches Needed</span>
                    <strong>
                      {plan.freePath.batchCount}{' '}
                      {plan.freePath.batchCount === 1 ? 'free batch' : 'free batches'}
                    </strong>
                  </div>
                  <div>
                    <span className="bcp-kpi-label">Purchase Required</span>
                    <strong>None ($0)</strong>
                  </div>
                </div>
                <p className="bcp-fixture-note" style={{ marginTop: 0 }}>
                  {plan.freeSufficient
                    ? `Fits inside 1 free batch of up to ${FREE_BATCH_LIMIT} unique domains. No sign-in or payment is needed.`
                    : `Both Free and CSV Pack use 1 upload and produce 1 unified CSV export. Split ${plan.uniqueDomains.toLocaleString('en-US')} unique domains across ${plan.freePath.batchCount} sequential free runs of up to ${FREE_BATCH_LIMIT} domains each—never forced to upgrade.`}
                </p>
                {plan.freePath.batches.length > 0 && (
                  <>
                    <div className="bcp-table-wrap" style={{ marginTop: 4 }}>
                      <table className="bcp-table" aria-label="Free batch schedule">
                        <thead>
                          <tr>
                            <th>Batch</th>
                            <th>Unique Range</th>
                            <th>Domains</th>
                            <th>Cumulative</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleFreeBatches.map((slice) => (
                            <tr key={`free-${slice.batchNumber}`}>
                              <td className="bts-mono">Free #{slice.batchNumber}</td>
                              <td className="bts-mono">
                                {slice.startOrdinal}–{slice.endOrdinal}
                              </td>
                              <td className="bts-mono">{slice.domainCount}</td>
                              <td className="bts-mono">{slice.cumulativeDomains}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {plan.freePath.batches.length > MAX_VISIBLE_BATCH_ROWS && (
                      <div>
                        <button
                          type="button"
                          className="bcp-chip-btn"
                          onClick={() => setShowAllFreeBatches((prev) => !prev)}
                        >
                          {showAllFreeBatches
                            ? `Show first ${MAX_VISIBLE_BATCH_ROWS} batches`
                            : `Show all ${plan.freePath.batches.length} free batches`}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* $29 once CSV Pack Path */}
              <div className="bcp-schedule-card" data-schedule="pack">
                <div className="bcp-schedule-head">
                  <h2 className="bcp-h3">
                    CSV Pack Path ({PACK_BATCH_COUNT} × {PACK_BATCH_LIMIT} unique)
                  </h2>
                  <span className="bcp-schedule-price">
                    {plan.packPath.totalCostUsd === 0
                      ? '$0 today'
                      : `$${plan.packPath.totalCostUsd} once`}
                  </span>
                </div>
                <div className="bcp-schedule-stats">
                  <div>
                    <span className="bcp-kpi-label">Credits Used</span>
                    <strong>
                      {plan.packPath.paidBatchesNeeded} paid
                      {plan.packPath.freeTailBatchesNeeded > 0
                        ? ` + ${plan.packPath.freeTailBatchesNeeded} free`
                        : ''}
                    </strong>
                  </div>
                  <div>
                    <span className="bcp-kpi-label">Credits Remaining After</span>
                    <strong>
                      {plan.packPath.remainingCreditsAfter}{' '}
                      {plan.packPath.remainingCreditsAfter === 1 ? 'credit' : 'credits'} left
                    </strong>
                  </div>
                </div>
                <p className="bcp-fixture-note" style={{ marginTop: 0 }}>
                  {plan.freeSufficient
                    ? `All ${plan.uniqueDomains} unique domains finish in 1 Free batch. Keep the $${PACK_PRICE_USD} once CSV Pack (5 × ${PACK_BATCH_LIMIT}) in reserve for larger territory exports.`
                    : plan.packPath.packsToBuy === 0
                      ? `Covered entirely by your ${plan.existingPackCredits} existing credits with ${plan.packPath.remainingCreditsAfter} unused credits left. No new purchase needed.`
                      : `Requires ${plan.packPath.packsToBuy} CSV ${plan.packPath.packsToBuy === 1 ? 'Pack' : 'Packs'} ($${plan.packPath.totalCostUsd} USD once, before tax · no subscription or auto-renewal). No Google sign-in required before payment — optional email recovery link or redeem code available; stopped or failed runs consume 0 credits.`}
                </p>
                {plan.packPath.batches.length > 0 && (
                  <>
                    <div className="bcp-table-wrap" style={{ marginTop: 4 }}>
                      <table className="bcp-table" aria-label="CSV Pack batch schedule">
                        <thead>
                          <tr>
                            <th>Batch</th>
                            <th>Tier</th>
                            <th>Unique Range</th>
                            <th>Domains</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visiblePackBatches.map((slice) => (
                            <tr key={`pack-${slice.batchNumber}-${slice.tier}`}>
                              <td className="bts-mono">
                                {slice.tier === 'pack'
                                  ? `Pack #${slice.batchNumber}`
                                  : `Free tail`}
                              </td>
                              <td>
                                <span
                                  className={`bts-badge bts-mono ${
                                    slice.tier === 'pack' ? 'bts-badge-ok' : 'bts-badge-neutral'
                                  }`}
                                >
                                  {slice.tier === 'pack'
                                    ? `≤${PACK_BATCH_LIMIT}`
                                    : `≤${FREE_BATCH_LIMIT} ($0)`}
                                </span>
                              </td>
                              <td className="bts-mono">
                                {slice.startOrdinal}–{slice.endOrdinal}
                              </td>
                              <td className="bts-mono">{slice.domainCount}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {plan.packPath.batches.length > MAX_VISIBLE_BATCH_ROWS && (
                      <div>
                        <button
                          type="button"
                          className="bcp-chip-btn"
                          onClick={() => setShowAllPackBatches((prev) => !prev)}
                        >
                          {showAllPackBatches
                            ? `Show first ${MAX_VISIBLE_BATCH_ROWS} batches`
                            : `Show all ${plan.packPath.batches.length} batches`}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Export Actions */}
            <div className="bcp-export-bar">
              <span className="bts-mono bts-subtle" style={{ fontSize: '0.76rem' }}>
                Exports preserve every original column plus assigned batch IDs (UTF-8 BOM safe).
              </span>
              <div className="bcp-export-actions">
                <button
                  type="button"
                  className="bts-btn bts-btn-secondary"
                  onClick={handleCopyMarkdown}
                >
                  {copiedSummary ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  {copiedSummary ? 'Summary copied' : 'Copy Markdown summary'}
                </button>
                <button
                  type="button"
                  className="bts-btn bts-btn-primary"
                  onClick={handleDownloadBatchPlan}
                  disabled={!canExportPlan}
                >
                  <Download size={14} aria-hidden="true" />
                  Download batch plan (.csv)
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Honest Competitor Scenario Comparison */}
        <section className="bcp-section" aria-label="Competitor scenario comparison">
          <div className="bcp-section-head">
            <div>
              <h2 className="bcp-h2">How this compares with BuiltWith and Wappalyzer</h2>
              <p className="bcp-lead">
                Subscription web-intelligence platforms solve a different problem than a one-time
                DNS verification of an existing CRM export. Compare the exact published pricing and
                metering model before buying any tool.
              </p>
            </div>
          </div>

          <div className="bcp-table-wrap">
            <table className="bcp-table" aria-label="BulkTechStack vs BuiltWith vs Wappalyzer">
              <thead>
                <tr>
                  <th>Decision Factor</th>
                  <th>BulkTechStack Free</th>
                  <th>BulkTechStack CSV Pack</th>
                  <th>BuiltWith Basic</th>
                  <th>Wappalyzer Pro</th>
                </tr>
              </thead>
              <tbody>
                {COMPETITOR_ROWS.map((row) => (
                  <tr key={row.dimension}>
                    <td style={{ fontWeight: 600, color: 'var(--bts-ink-primary)' }}>
                      {row.dimension}
                    </td>
                    <td>{row.btsFree}</td>
                    <td style={{ color: 'var(--bts-ink-primary)' }}>{row.btsPack}</td>
                    <td>{row.builtWith}</td>
                    <td>{row.wappalyzer}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Offline vs Online Privacy Boundary */}
        <section className="bcp-section" aria-label="Offline planner vs online DoH privacy boundary">
          <div className="bcp-section-head">
            <div>
              <h2 className="bcp-h2">Clear privacy boundary: offline planning vs live lookup</h2>
              <p className="bcp-lead">
                Understand exactly which step makes zero network requests and which step queries
                public DNS resolvers.
              </p>
            </div>
          </div>

          <div className="bcp-two-col">
            <article className="bcp-panel">
              <h3 className="bcp-h3">
                <Lock size={16} aria-hidden="true" />
                This page: /csv-batch-capacity-planner/
              </h3>
              <ul>
                <li>
                  <strong>100% offline execution</strong>: CSV parsing, URL normalization,
                  deduplication, and batch math happen strictly in local browser memory.
                </li>
                <li>
                  <strong>Zero external DNS requests</strong>: No hostnames are resolved and no
                  DoH packets leave your device.
                </li>
                <li>
                  <strong>Zero CSV uploads</strong>: Account IDs, owners, deal values, and domain
                  columns are never transmitted to BulkTechStack servers.
                </li>
              </ul>
            </article>

            <article className="bcp-panel">
              <h3 className="bcp-h3">
                <Globe size={16} aria-hidden="true" />
                Next step: /csv-tech-stack-checker/
              </h3>
              <ul>
                <li>
                  <strong>Online DNS lookup (not offline)</strong>: Your browser sends each
                  deduplicated unique hostname to public RFC 8484 DoH resolvers (
                  <code>dns.google</code> and <code>cloudflare-dns.com</code>).
                </li>
                <li>
                  <strong>CRM columns stay local</strong>: Extra columns, Account IDs, and
                  duplicate rows never leave your browser and are rejoined locally on export.
                </li>
                <li>
                  <strong>Exact boundary</strong>: A DNS match suggests a mail, DNS, or sender
                  configuration—it never proves a paid software contract by itself.
                </li>
              </ul>
            </article>
          </div>
        </section>

        {/* Editorial Pre-Flight Guide */}
        <section className="bcp-section" aria-label="Pre-flight CSV batch planning guide">
          <div className="bcp-section-head">
            <div>
              <h2 className="bcp-h2">Pre-flight guide: counting CSV batches accurately</h2>
              <p className="bcp-lead">
                Four operational rules RevOps teams check before running a territory export or
                purchasing a one-time enrichment pack.
              </p>
            </div>
          </div>

          <div className="bcp-guide-grid">
            <article className="bcp-guide-card">
              <h3 className="bcp-h3">1. Why unique domains differ from row counts</h3>
              <p>
                CRM exports almost always inflate raw row counts with parent-child subsidiaries,
                regional offices, duplicate leads, and alternate URL formatting. Stripping{' '}
                <code>https://</code>, URL paths, query strings, trailing dots, uppercase letters,
                and leading <code>www.</code> collapses those variants to the exact hostname DNS
                actually resolves. You can audit 300 spreadsheet rows in seconds, confirm the real
                unique count (for example, 182 unique domains), and avoid buying unnecessary
                capacity.
              </p>
            </article>

            <article className="bcp-guide-card">
              <h3 className="bcp-h3">2. Why 5 × 250 is not 1 × 1,250</h3>
              <p>
                A BulkTechStack CSV Pack grants five discrete run credits capped at 250 unique
                domains each. If you load a file containing 251 unique domains, a single paid run
                resolves the first 250 unique hosts and leaves 1 host for a follow-up run. In Pure
                Pack mode, 251 domains consume 2 paid credits (leaving 3 unused credits for future
                lists). In Hybrid Free-Tail mode, the leftover 1 domain runs in a free 10-domain
                batch so you keep 4 paid credits intact.
              </p>
            </article>

            <article className="bcp-guide-card">
              <h3 className="bcp-h3">3. Handling business subdomains and blank rows</h3>
              <p>
                Unlike a naive root-domain stripper, BulkTechStack preserves meaningful subdomains
                such as <code>app.northwind-014.example</code> or{' '}
                <code>portal.meridian-057.example</code> because they can carry distinct DNS records
                and CNAME targets. Blank cells and placeholder tokens like <code>N/A</code> or{' '}
                <code>not-a-domain</code> are counted separately under excluded rows so they never
                waste a slot in your Free or CSV Pack batch.
              </p>
            </article>

            <article className="bcp-guide-card">
              <h3 className="bcp-h3">4. Shared-domain accounts and lossless rejoin</h3>
              <p>
                Enterprise sales teams frequently manage multiple buying centers, franchises, or
                business units tied to a single website domain. Deleting duplicates in Excel before
                enrichment breaks VLOOKUP joins and erases Account IDs. Instead, BulkTechStack keeps
                every original row intact, resolves the shared hostname once, and rejoins the exact
                DNS evidence back to all original Account IDs—whether 2 rows or 20 rows share that
                domain.
              </p>
            </article>
          </div>
        </section>

        {/* Native <details> FAQ Section (exact parity with FAQPage JSON-LD) */}
        <section className="bcp-section" aria-label="Frequently asked questions">
          <div className="bcp-section-head">
            <div>
              <h2 className="bcp-h2">Frequently asked questions</h2>
              <p className="bcp-lead">
                Straight answers on unique-domain metering, the 5 × 250 CSV Pack rule, offline
                privacy, and alternative tools.
              </p>
            </div>
          </div>

          <div className="bcp-faq-list">
            {PLANNER_FAQS.map((item) => (
              <details key={item.q} className="bcp-faq-item">
                <summary>
                  <span>{item.q}</span>
                  <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <p className="bcp-faq-body">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Related Workflows */}
        <section className="bcp-section" aria-label="Related BulkTechStack workflows">
          <div className="bcp-section-head">
            <h2 className="bcp-h2">Continue your DNS workflow</h2>
          </div>
          <div className="bcp-workflow-links">
            {RELATED_WORKFLOWS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="bcp-workflow-card"
                onClick={(e) => handleLinkClick(e, link.href)}
              >
                <strong>{link.title}</strong>
                <span>{link.desc}</span>
              </a>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export default CsvBatchPlannerPage;
