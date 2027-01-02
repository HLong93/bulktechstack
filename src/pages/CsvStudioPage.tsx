import { useEffect, useMemo } from 'react';
import { Download, Play, Table2 } from 'lucide-react';
import { InputDock } from '../components/InputDock';
import {
  IntelligenceWorkbench,
  type ActiveSnapshotDiffState,
} from '../components/IntelligenceWorkbench';
import { EmailReportCard } from '../components/EmailReportCard';
import { AiProspectBriefPanel } from '../components/AiProspectBriefPanel';
import { useBilling } from '../billing';
import { isRevopsSample120Sheet } from '../engine/revopsSample120';
import type { BatchPinWatchlistResult } from '../engine/watchlistStore';
import { getDetectedVendors } from '../engine/domainSignals';
import { TOTAL_CHECK_COUNT } from '../engine/vendorCatalog';
import type {
  BatchProgress,
  BatchRow,
  Category,
  DnsRecordType,
  DomainScanResult,
  GroupedSignal,
  IcpPlaybook,
  IndustryDemoId,
  ParsedSheet,
  PresetBatch,
  SavedSnapshot,
  StackComparison,
  ThemeMode,
  ViewMode,
  WatchlistState,
} from '../engine/types';

export interface CsvStudioPageProps {
  domainsText: string;
  onDomainsTextChange: (value: string) => void;
  sheet: ParsedSheet | null;
  activeSheet: ParsedSheet;
  results: Record<string, DomainScanResult>;
  isSnapshot: boolean;
  isSample: boolean;
  activePresetId: PresetBatch['id'] | null;
  activeIndustryDemoId?: IndustryDemoId | null;
  loadingIndustryDemoId?: IndustryDemoId | null;
  industryDemoError?: { demoId: IndustryDemoId; message: string } | null;
  onLoadIndustryDemo?: (demoId: IndustryDemoId) => void;
  onLoadSample120?: () => void;
  onJumpToResults?: () => void;
  onFileUpload: (file: File) => void | Promise<void>;
  onClearFile: () => void;
  selectedColumn: string;
  onSelectColumn: (column: string) => void;
  onLoadPreset: (presetId: PresetBatch['id']) => void;
  onRunScan: () => void;
  onSample: () => void;
  sampleVersion: number;
  onViewPack: () => void;
  onViewPackFromBridge?: () => void;
  onNavigate?: (path: string) => void;
  onStopScan: () => void;
  onQuickProbe: (domain: string) => void;
  onOpenCommandPalette: () => void;
  onDownloadSampleCsv: () => void;
  onLoadCrmSampleLive: () => void;
  onOpenBrief: (target?: DomainScanResult, comparison?: StackComparison) => void;
  onExportCsv: (filteredRows: BatchRow[]) => void;
  onReset: () => void;
  onRetryFailed: (hosts: string[]) => void;
  onScanNextSlice: () => void;
  onLiveRescan: () => void;
  deferredHosts: string[];
  inspectedHost: string | null;
  inspectedRecordType: DnsRecordType | 'ALL';
  onInspectHost: (host: string | null, recordType?: DnsRecordType | 'ALL') => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  comparePair: [string, string] | null;
  onComparePairChange: (pair: [string, string]) => void;
  snapshots: SavedSnapshot[];
  activeSnapshotDiff: ActiveSnapshotDiffState | null;
  onLoadSnapshot: (snapshot: SavedSnapshot) => void;
  onRescanAndDiffSnapshot: (snapshot: SavedSnapshot) => void;
  onClearSnapshotDiff: () => void;
  activeCategory: Category | 'all';
  onCategoryChange: (category: Category | 'all') => void;
  theme: ThemeMode;
  busy: boolean;
  progress: BatchProgress | null;
  error: string | null;
  notice: string | null;
  deepSubdomains?: boolean;
  onToggleDeepSubdomains?: () => void;
  onCopyShareUrl?: () => void;
  shareUrlCopied?: boolean;
  activePlaybook?: IcpPlaybook | null;
  onActivePlaybookChange?: (playbook: IcpPlaybook | null) => void;
  watchlistState?: WatchlistState;
  onToggleWatchHost?: (host: string) => void;
  onPinHostsBatch?: (hosts: string[]) => BatchPinWatchlistResult;
  onRemoveWatchedHost?: (host: string) => void;
  onResweepWatchlist?: (hosts: string[]) => void;
  onAcknowledgeDrift?: (eventId?: string) => void;
  onProbeSubdomains?: (host: string) => void;
}

interface DynamicPreviewRow {
  key: string;
  rowNumber: number;
  cells: string[];
  domain: string;
  isDup: boolean;
  isInvalid: boolean;
  firstSeenRowNumber: number | null;
  vendors: GroupedSignal[];
  status: DomainScanResult['status'] | 'Ready' | 'Invalid';
}

const SAMPLE_HEADERS = ['Account ID', 'Company', 'Owner', 'ARR'] as const;

const SAMPLE_FALLBACK_ROWS: ReadonlyArray<{
  rowNumber: number;
  cells: string[];
  domain: string;
  isDup: boolean;
  firstSeenRowNumber: number | null;
}> = [
  {
    rowNumber: 1,
    cells: ['A21', 'Stripe Core', 'Maya Lin', '$420k'],
    domain: 'stripe.com',
    isDup: false,
    firstSeenRowNumber: null,
  },
  {
    rowNumber: 2,
    cells: ['B09', 'Linear Labs', 'Daniel Cho', '$180k'],
    domain: 'linear.app',
    isDup: false,
    firstSeenRowNumber: null,
  },
  {
    rowNumber: 3,
    cells: ['C14', 'Figma Design', 'Hannah Patel', '$640k'],
    domain: 'figma.com',
    isDup: false,
    firstSeenRowNumber: null,
  },
  {
    rowNumber: 4,
    cells: ['D48', 'Stripe Enterprise', 'Jordan Reyes', '$910k'],
    domain: 'stripe.com',
    isDup: true,
    firstSeenRowNumber: 1,
  },
];

function renderStatusBadge(status: DynamicPreviewRow['status']) {
  if (status === 'Inconclusive') {
    return <span className="bts-badge bts-badge-err bts-mono">Inconclusive (Timeout)</span>;
  }
  if (status === 'Domain not found') {
    return <span className="bts-badge bts-badge-warn bts-mono">Domain not found</span>;
  }
  if (status === 'Invalid') {
    return <span className="bts-badge bts-badge-err bts-mono">Invalid domain</span>;
  }
  if (status === 'Deferred') {
    return <span className="bts-badge bts-badge-neutral bts-mono">Deferred</span>;
  }
  if (status === 'No signal') {
    return <span className="bts-badge bts-badge-neutral bts-mono">No signal</span>;
  }
  return <span className="bts-badge bts-badge-neutral bts-mono">{status}</span>;
}

export function CsvStudioPage({
  domainsText,
  onDomainsTextChange,
  sheet: upload,
  activeSheet,
  sampleVersion,
  results,
  isSnapshot,
  isSample,
  activePresetId,
  activeIndustryDemoId = null,
  loadingIndustryDemoId = null,
  industryDemoError = null,
  onLoadIndustryDemo,
  onLoadSample120,
  onJumpToResults,
  onFileUpload,
  onClearFile,
  selectedColumn,
  onSelectColumn,
  onLoadPreset,
  onRunScan,
  onSample,
  onViewPack,
  onViewPackFromBridge,
  onNavigate,
  onStopScan,
  onQuickProbe,
  onOpenCommandPalette,
  onDownloadSampleCsv,
  onLoadCrmSampleLive,
  onOpenBrief,
  onExportCsv,
  onReset,
  onRetryFailed,
  onScanNextSlice,
  onLiveRescan,
  deferredHosts,
  inspectedHost,
  inspectedRecordType,
  onInspectHost,
  viewMode,
  onViewModeChange,
  comparePair,
  onComparePairChange,
  snapshots,
  activeSnapshotDiff,
  onLoadSnapshot,
  onRescanAndDiffSnapshot,
  onClearSnapshotDiff,
  activeCategory,
  onCategoryChange,
  theme,
  busy,
  progress,
  error,
  notice,
  deepSubdomains,
  onToggleDeepSubdomains,
  onCopyShareUrl,
  shareUrlCopied,
  activePlaybook,
  onActivePlaybookChange,
  watchlistState,
  onToggleWatchHost,
  onPinHostsBatch,
  onRemoveWatchedHost,
  onResweepWatchlist,
  onAcknowledgeDrift,
  onProbeSubdomains,
}: CsvStudioPageProps) {
  // The lazy chunk may arrive after the router's initial hash scroll.
  useEffect(() => {
    if (window.location.hash === '#ai-executive-brief') {
      document
        .getElementById('ai-executive-brief')
        ?.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'start' });
    }
  }, []);

  // The five-domain snapshot has no CRM columns. Never show the unrelated
  // four-row example next to a populated domain list or uploaded file.
  const billing = useBilling();
  const sheet = activeSheet;
  const isSample120 = isRevopsSample120Sheet(sheet);
  const hasCustomCsvLoaded = !sheet.error && sheet.rows.length > 0;
  const hasResults = Object.keys(results).length > 0;
  const deferredSet = useMemo(() => new Set(deferredHosts), [deferredHosts]);

  // Dynamically read up to the first 4 non-domain headers from uploaded CSV
  const previewHeaders = useMemo<string[]>(() => {
    if (hasCustomCsvLoaded && sheet) {
      const nonDomain = sheet.headers.filter((header) => header !== sheet.domainColumn);
      return nonDomain.slice(0, 4);
    }
    return [...SAMPLE_HEADERS];
  }, [hasCustomCsvLoaded, sheet]);

  const previewRows = useMemo<DynamicPreviewRow[]>(() => {
    if (hasCustomCsvLoaded && sheet) {
      const firstRowByHost = new Map<string, number>();
      return sheet.rows.slice(0, 10).map((row) => {
        let firstSeen: number | null = null;
        if (row.host) {
          if (firstRowByHost.has(row.host)) {
            firstSeen = firstRowByHost.get(row.host) ?? null;
          } else {
            firstRowByHost.set(row.host, row.rowNumber);
          }
        }
        const res = row.host ? results[row.host] : undefined;
        const vendors = res ? getDetectedVendors(res) : [];
        const isDeferred = Boolean(row.host && !res && deferredSet.has(row.host));
        return {
          key: `${row.rowNumber}-${row.rawDomain}`,
          rowNumber: row.rowNumber,
          cells: previewHeaders.map((header) => {
            const val = row.extraColumns[header];
            return val !== undefined && val !== '' ? val : '—';
          }),
          domain: row.host || row.rawDomain || '—',
          isDup: row.isDuplicate,
          isInvalid: row.isInvalid,
          firstSeenRowNumber: firstSeen,
          vendors,
          status: res
            ? res.status
            : row.isInvalid
              ? 'Invalid'
              : isDeferred
                ? 'Deferred'
                : 'Ready',
        };
      });
    }

    return SAMPLE_FALLBACK_ROWS.map((item) => {
      const res = results[item.domain];
      const vendors = res ? getDetectedVendors(res) : [];
      return {
        key: `sample-${item.rowNumber}`,
        rowNumber: item.rowNumber,
        cells: item.cells,
        domain: item.domain,
        isDup: item.isDup,
        isInvalid: false,
        firstSeenRowNumber: item.firstSeenRowNumber,
        vendors,
        status: res ? res.status : 'Ready',
      };
    });
  }, [deferredSet, hasCustomCsvLoaded, previewHeaders, results, sheet]);

  const totalPreviewRows = hasCustomCsvLoaded && sheet ? sheet.totalRows : SAMPLE_FALLBACK_ROWS.length;
  const uniquePreviewHosts = hasCustomCsvLoaded && sheet ? sheet.uniqueHosts.length : 3;
  const duplicatePreviewRows = hasCustomCsvLoaded && sheet ? sheet.duplicateRows : 1;

  return (
    <div className="csv-root">
      {/* Blueprint 4 Header: Quiet secondary/ghost actions only (primary CTA lives inside ingest rail) */}
      <header className="csv-header">
        <div>
          <h1 className="bts-page-title">CSV Tech Stack Studio</h1>
          <p className="bts-page-lead">
            Preserve every Account ID, custom column, and duplicate row locally while resolving all{' '}
            <span className="bts-num">{TOTAL_CHECK_COUNT}</span> live DNS checks once per unique
            host. Resolve up to <span className="bts-num">10</span> unique domains free per run, or
            unlock <span className="bts-num">5 × 250</span> unique hosts with the{' '}
            <span className="bts-num">$29</span> once CSV Pack (1 upload, 1 unified export on both).{' '}
            <a href="/csv-batch-capacity-planner/" style={{ color: 'var(--bts-signal-bright)' }}>
              Plan unique domains &amp; batches offline first
            </a>.
          </p>
        </div>

        <div className="csv-header-actions">
          <button
            type="button"
            className="bts-btn bts-btn-secondary"
            data-shipsite-sample=""
            onClick={onDownloadSampleCsv}
          >
            <Download size={15} aria-hidden="true" />
            Download 4-row sample CSV
          </button>
          <button
            type="button"
            className="bts-btn bts-btn-ghost"
            data-shipsite-sample=""
            onClick={onLoadCrmSampleLive}
            disabled={busy}
          >
            <Play size={15} aria-hidden="true" />
            Load 4-row sample
          </button>
        </div>
      </header>

      {/* Blueprint 4 Asymmetric 400px | 1fr Workspace */}
      <section className="csv-workspace" aria-label="CSV ingest and preserved schema preview">
        <div className="csv-ingest-rail">
          <InputDock
            domainsText={domainsText}
            onDomainsTextChange={onDomainsTextChange}
            sheet={upload}
            onFileUpload={onFileUpload}
            onClearFile={onClearFile}
            selectedColumn={selectedColumn}
            onSelectColumn={onSelectColumn}
            onLoadPreset={onLoadPreset}
            onLoadIndustryDemo={onLoadIndustryDemo}
            onLoadSample120={onLoadSample120}
            isSample120={isSample120}
            activeIndustryDemoId={activeIndustryDemoId}
            loadingIndustryDemoId={loadingIndustryDemoId}
            industryDemoError={industryDemoError}
            onDownloadActiveCsv={() => onExportCsv(activeSheet.rows)}
            onJumpToResults={onJumpToResults}
            onRunScan={onRunScan}
            onSample={onSample}
            onViewPack={onViewPack}
            onStopScan={onStopScan}
            onQuickProbe={onQuickProbe}
            onProbeDomain={onQuickProbe}
            onOpenCommandPalette={onOpenCommandPalette}
            onDownloadSampleCsv={onDownloadSampleCsv}
            activePresetId={activePresetId}
            busy={busy}
            progress={progress}
            error={error}
            notice={notice}
            csvMode={true}
            showHeroCopy={false}
            hideSampleDownload={true}
            hasResults={hasResults}
            onReset={onReset}
            deepSubdomains={deepSubdomains}
            onToggleDeepSubdomains={onToggleDeepSubdomains}
            onCopyShareUrl={onCopyShareUrl}
            shareUrlCopied={shareUrlCopied}
            results={results}
            inspectedHost={inspectedHost}
          />
        </div>

        <div className="csv-preview-pane">
          <div className="csv-preview-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              <Table2 size={14} style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }} aria-hidden="true" />
              <span className="bts-truncate" style={{ color: 'var(--bts-ink-primary)', fontWeight: 600 }}>
                {hasCustomCsvLoaded && sheet
                  ? `Preserved schema (${sheet.sourceName})`
                  : 'Preserved schema & dedupe preview'}
              </span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
              <span className="bts-badge bts-mono">
                {totalPreviewRows} rows / {uniquePreviewHosts} lookups
              </span>
              {duplicatePreviewRows > 0 && (
                <span className="bts-badge bts-badge-warn bts-mono">
                  {duplicatePreviewRows} dup saved
                </span>
              )}
              {hasResults && !busy && (
                <button
                  type="button"
                  className="bts-btn bts-btn-primary bts-btn-sm"
                  onClick={() => onExportCsv(activeSheet.rows)}
                >
                  <Download size={12} aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
              )}
            </div>
          </div>

          {/* Desktop / Tablet Preserved Schema Table */}
          <div className="csv-preview-table-wrap">
            <table className="csv-preview-table" aria-label="Preserved CSV column preview">
              <thead>
                <tr>
                  {previewHeaders.map((header) => (
                    <th key={header}>{header}</th>
                  ))}
                  <th>Domain</th>
                  <th>Enriched DNS Signals</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row) => {
                  const shown = row.vendors.slice(0, 3);
                  const hiddenCount = Math.max(0, row.vendors.length - shown.length);
                  return (
                    <tr key={row.key}>
                      {row.cells.map((cell, cIdx) => (
                        <td
                          key={`${row.key}-c${cIdx}`}
                          className={cIdx === 0 ? 'bts-mono' : undefined}
                          style={cIdx <= 1 ? { color: 'var(--bts-ink-primary)' } : undefined}
                        >
                          {cell}
                        </td>
                      ))}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                          <span className="bts-mono" style={{ color: 'var(--bts-ink-primary)', fontWeight: 500 }}>
                            {row.domain}
                          </span>
                          {row.isDup && (
                            <span className="csv-dup-reuse">
                              {row.firstSeenRowNumber
                                ? `Reuses row #${row.firstSeenRowNumber} · 1× DoH`
                                : 'Dup reused · 1× DoH'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        {shown.length > 0 ? (
                          <div className="wb-stack-list">
                            {shown.map((sig) => (
                              <span
                                key={`${row.key}-${sig.name}`}
                                className="wb-vendor-tick"
                                data-cat={sig.category !== 'auth' ? sig.category : undefined}
                              >
                                {sig.name}
                              </span>
                            ))}
                            {hiddenCount > 0 && (
                              <span className="bts-badge bts-badge-neutral bts-mono">
                                +{hiddenCount} more
                              </span>
                            )}
                          </div>
                        ) : (
                          renderStatusBadge(row.status)
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card View (<= 768px / <= 680px) */}
          <div className="csv-preview-cards" aria-label="Preserved CSV row cards">
            {previewRows.map((row) => {
              const shown = row.vendors.slice(0, 3);
              const hiddenCount = Math.max(0, row.vendors.length - shown.length);
              return (
                <article key={`m-${row.key}`} className="csv-preview-card">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <span className="bts-mono" style={{ fontWeight: 600, color: 'var(--bts-ink-primary)' }}>
                      {row.domain}
                    </span>
                    {row.isDup && (
                      <span className="csv-dup-reuse" style={{ marginTop: 0 }}>
                        {row.firstSeenRowNumber
                          ? `Reuses row #${row.firstSeenRowNumber}`
                          : 'Dup · 1× DoH'}
                      </span>
                    )}
                  </div>

                  <div className="csv-preview-kv-grid">
                    {previewHeaders.map((header, hIdx) => (
                      <div key={`m-${row.key}-${header}`} style={{ minWidth: 0 }}>
                        <div className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
                          {header}
                        </div>
                        <div
                          className="bts-truncate"
                          style={{ fontSize: '0.8125rem', color: 'var(--bts-ink-secondary)' }}
                        >
                          {row.cells[hIdx]}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div>
                    {shown.length > 0 ? (
                      <div className="wb-stack-list">
                        {shown.map((sig) => (
                          <span
                            key={`m-${row.key}-${sig.name}`}
                            className="wb-vendor-tick"
                            data-cat={sig.category !== 'auth' ? sig.category : undefined}
                          >
                            {sig.name}
                          </span>
                        ))}
                        {hiddenCount > 0 && (
                          <span className="bts-badge bts-badge-neutral bts-mono">
                            +{hiddenCount} more
                          </span>
                        )}
                      </div>
                    ) : (
                      renderStatusBadge(row.status)
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Category-King AI Prospect Tech-Audit & Sales Pitch-Angle Executive Brief */}
      <AiProspectBriefPanel
        results={results}
        isSnapshot={isSnapshot}
        billing={billing}
        uniqueHostCount={activeSheet.uniqueHosts.length}
        deferredCount={deferredHosts.length}
        isSample120={isSample120}
        onViewPack={onViewPack}
        onScanNextSlice={onScanNextSlice}
        onPreviewSample120={onLoadSample120}
      />

      {/* Single continuous RevOps Workbench below workspace */}
      <section id="workbench" aria-label="CSV Intelligence Workbench">
        <IntelligenceWorkbench
          key={sampleVersion}
          rows={activeSheet.rows}
          results={results}
          sheet={activeSheet}
          isSnapshot={isSnapshot}
          isSample={isSample}
          isSample120={isSample120}
          isScanning={busy}
          deferredHosts={deferredHosts}
          viewMode={viewMode}
          onViewModeChange={onViewModeChange}
          inspectedHost={inspectedHost}
          inspectedRecordType={inspectedRecordType}
          onInspectHost={onInspectHost}
          comparePair={comparePair}
          onComparePairChange={onComparePairChange}
          onOpenBrief={onOpenBrief}
          onExportCsv={onExportCsv}
          onViewPack={onViewPack}
          onViewPackFromBridge={onViewPackFromBridge}
          onPreviewSample120={onLoadSample120}
          onNavigate={onNavigate}
          onRetryFailed={onRetryFailed}
          onScanNextSlice={onScanNextSlice}
          onLiveRescan={onLiveRescan}
          onRunSample={onLoadCrmSampleLive}
          snapshots={snapshots}
          activeSnapshotDiff={activeSnapshotDiff}
          onLoadSnapshot={onLoadSnapshot}
          onRescanAndDiffSnapshot={onRescanAndDiffSnapshot}
          onClearSnapshotDiff={onClearSnapshotDiff}
          activeCategory={activeCategory}
          onCategoryChange={onCategoryChange}
          theme={theme}
          activePlaybook={activePlaybook}
          onActivePlaybookChange={onActivePlaybookChange}
          watchlistState={watchlistState}
          onToggleWatchHost={onToggleWatchHost}
          onPinHostsBatch={onPinHostsBatch}
          onRemoveWatchedHost={onRemoveWatchedHost}
          onResweepWatchlist={onResweepWatchlist}
          onAcknowledgeDrift={onAcknowledgeDrift}
          onProbeSubdomains={onProbeSubdomains}
          onCopyShareUrl={onCopyShareUrl}
          shareUrlCopied={shareUrlCopied}
          deepSubdomains={deepSubdomains}
        />
      </section>

      <EmailReportCard
        sourcePath="/csv-tech-stack-checker/"
        results={results}
        isSnapshot={isSnapshot}
      />
    </div>
  );
}
