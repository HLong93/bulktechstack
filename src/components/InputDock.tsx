import {useBilling} from '../billing';
import {PACK_ROWS} from '../credits';
import { useOffer } from '../analytics/funnel';
import { SCANNER_HEADLINE } from '../pageMeta';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Columns3,
  Download,
  FileSpreadsheet,
  Info,
  Link2,
  RotateCcw,
  Search,
  Square,
  Upload,
  X,
} from 'lucide-react';
import type { BatchProgress, DomainScanResult, IndustryDemoId, ParsedSheet, PresetBatch } from '../engine/types';
import { INDUSTRY_DEMO_OPTIONS, XRAY_QUICK_DOMAINS } from '../engine/presets';
import { isValidDomain, normalizeDomain } from '../engine/domainSignals';
import { parseDomainListText, sampleAccountsCsv, triggerCsvDownload } from '../engine/csvParser';
import { canShowPackUpgrade, formatPackLimitCopy } from '../engine/packCopy';
import { TOTAL_VENDOR_COUNT } from '../engine/vendorCatalog';
import { GlassSelect, type GlassSelectOption } from './GlassSelect';

export interface InputDockProps {
  domainsText: string;
  onDomainsTextChange: (value: string) => void;
  sheet: ParsedSheet | null;
  onFileUpload: (file: File) => void | Promise<void>;
  onClearFile: () => void;
  selectedColumn: string;
  onSelectColumn: (column: string) => void;
  onLoadPreset: (presetId: PresetBatch['id']) => void;
  onLoadIndustryDemo?: (demoId: IndustryDemoId) => void;
  onLoadSample120?: () => void;
  isSample120?: boolean;
  activeIndustryDemoId?: IndustryDemoId | null;
  loadingIndustryDemoId?: IndustryDemoId | null;
  industryDemoError?: { demoId: IndustryDemoId; message: string } | null;
  onDownloadActiveCsv?: () => void;
  onJumpToResults?: () => void;
  onRunScan: () => void;
  onSample: () => void;
  onViewPack: () => void;
  onStopScan?: () => void;
  onQuickProbe?: (domain: string) => void;
  /** Alias for onQuickProbe (supported for CSV Studio & Observatory callers). */
  onProbeDomain?: (domain: string) => void;
  onOpenCommandPalette?: () => void;
  onDownloadSampleCsv?: () => void;
  /** Opt-in deep subdomain CNAME probes (help., status., docs., careers.). */
  deepSubdomains?: boolean;
  /** Alias for deepSubdomains. */
  deepSubdomainScan?: boolean;
  /** Toggle callback for deep subdomain probes. */
  onToggleDeepSubdomains?: () => void;
  /** Controlled boolean setter alias for deep subdomain probes. */
  onToggleDeepSubdomainScan?: (enabled: boolean) => void;
  /** Copies a shareable `?scan=...&deep=1` URL for the active domain list. */
  onCopyShareUrl?: () => void;
  /** Optional external copied state for the Share Scan URL button. */
  shareUrlCopied?: boolean;
  /** Optional latest scan results map for X-Ray state awareness. */
  results?: Record<string, DomainScanResult>;
  /** Optional currently inspected host to highlight active X-Ray quick-try pill. */
  inspectedHost?: string | null;
  activePresetId?: PresetBatch['id'] | null;
  busy: boolean;
  progress: BatchProgress | null;
  error: string | null;
  notice: string | null;
  csvMode?: boolean;
  showHeroCopy?: boolean;
  hasResults?: boolean;
  onReset?: () => void;
  /** Hides inner "Download 4-row sample CSV" triggers when the host page already renders one. */
  hideSampleDownload?: boolean;
}

const FREE_BATCH_LIMIT = 10;

export function InputDock({
  domainsText,
  onDomainsTextChange,
  sheet,
  onFileUpload,
  onClearFile,
  selectedColumn,
  onSelectColumn,
  onLoadPreset,
  onLoadIndustryDemo,
  onLoadSample120,
  isSample120 = false,
  activeIndustryDemoId = null,
  loadingIndustryDemoId = null,
  industryDemoError = null,
  onDownloadActiveCsv,
  onJumpToResults,
  onRunScan,
  onSample,
  onViewPack,
  onStopScan,
  onQuickProbe,
  onProbeDomain,
  onOpenCommandPalette,
  onDownloadSampleCsv,
  deepSubdomains,
  deepSubdomainScan,
  onToggleDeepSubdomains,
  onToggleDeepSubdomainScan,
  onCopyShareUrl,
  shareUrlCopied,
  inspectedHost = null,
  activePresetId = null,
  busy,
  progress,
  error,
  notice,
  csvMode = false,
  showHeroCopy = true,
  hasResults = false,
  onReset,
  hideSampleDownload = false,
}: InputDockProps) {
  const [dragOver, setDragOver] = useState(false);
  const [probeInput, setProbeInput] = useState('');
  const [probeError, setProbeError] = useState<string | null>(null);
  const [internalDeep, setInternalDeep] = useState(false);
  const [localShareCopied, setLocalShareCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const shareTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
    };
  }, []);

  const isDeepEnabled =
    deepSubdomains !== undefined
      ? deepSubdomains
      : deepSubdomainScan !== undefined
        ? deepSubdomainScan
        : internalDeep;

  const isShareCopied = shareUrlCopied !== undefined ? shareUrlCopied : localShareCopied;

  const handleDeepToggle = () => {
    const next = !isDeepEnabled;
    if (deepSubdomains === undefined && deepSubdomainScan === undefined) {
      setInternalDeep(next);
    }
    if (onToggleDeepSubdomains) {
      onToggleDeepSubdomains();
    } else if (onToggleDeepSubdomainScan) {
      onToggleDeepSubdomainScan(next);
    }
  };

  const hasValidCsvSheet = Boolean(
    sheet &&
      !sheet.error &&
      sheet.headers.length > 0 &&
      sheet.totalRows > 0 &&
      sheet.sourceName !== 'manual-list' &&
      sheet.sourceName !== 'verified-snapshot-5-giants'
  );

  const liveStats = useMemo(() => {
    if (hasValidCsvSheet && sheet) {
      return {
        uniqueHosts: sheet.uniqueHosts,
        uniqueCount: sheet.uniqueHosts.length,
        totalRows: sheet.totalRows,
        duplicateRows: sheet.duplicateRows,
        invalidRows: sheet.invalidRows,
      };
    }
    if (!domainsText.trim()) {
      return { uniqueHosts: [] as string[], uniqueCount: 0, totalRows: 0, duplicateRows: 0, invalidRows: 0 };
    }
    const parsed = parseDomainListText(domainsText);
    return {
      uniqueHosts: parsed.uniqueHosts,
      uniqueCount: parsed.uniqueHosts.length,
      totalRows: parsed.totalRows,
      duplicateRows: parsed.duplicateRows,
      invalidRows: parsed.invalidRows,
    };
  }, [hasValidCsvSheet, sheet, domainsText]);

  const activeXrayDomain = useMemo(() => {
    if (inspectedHost) return inspectedHost.toLowerCase();
    if (liveStats.uniqueCount === 1) return liveStats.uniqueHosts[0]?.toLowerCase() ?? null;
    return null;
  }, [inspectedHost, liveStats.uniqueCount, liveStats.uniqueHosts]);

  const activeColumn =
    (selectedColumn && sheet?.headers.includes(selectedColumn)
      ? selectedColumn
      : sheet?.domainColumn) ?? '';

  const columnOptions: GlassSelectOption[] = useMemo(() => {
    if (!sheet || sheet.headers.length === 0) return [];
    const firstRow = sheet.rows[0];
    return sheet.headers.map((header) => {
      const sample = firstRow
        ? header === sheet.domainColumn
          ? firstRow.rawDomain || firstRow.host || ''
          : firstRow.extraColumns[header] ?? ''
        : '';
      return {
        value: header,
        label: header,
        meta: sample ? `e.g. ${sample}` : undefined,
      };
    });
  }, [sheet]);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    void onFileUpload(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragOver(false);
    handleFiles(event.dataTransfer.files);
  };

  const handleDownloadSample = () => {
    if (onDownloadSampleCsv) {
      onDownloadSampleCsv();
    } else {
      triggerCsvDownload(sampleAccountsCsv(), 'accounts-sample.csv');
    }
  };

  const triggerQuickProbe = (domain: string) => {
    setProbeError(null);
    setProbeInput('');
    const probeHandler = onProbeDomain ?? onQuickProbe;
    if (probeHandler) {
      probeHandler(domain);
    } else {
      onDomainsTextChange(domain);
      onRunScan();
    }
  };

  const handleQuickProbeSubmit = () => {
    const normalized = normalizeDomain(probeInput);
    if (!normalized || !isValidDomain(normalized)) {
      setProbeError('Enter a valid domain such as stripe.com or datadoghq.com.');
      return;
    }
    triggerQuickProbe(normalized);
  };

  const handleCopyShare = async () => {
    if (onCopyShareUrl) {
      onCopyShareUrl();
      if (shareUrlCopied === undefined) {
        setLocalShareCopied(true);
        if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
        shareTimerRef.current = window.setTimeout(() => setLocalShareCopied(false), 2200);
      }
      return;
    }
    const hosts = liveStats.uniqueHosts.slice(0, FREE_BATCH_LIMIT);
    if (hosts.length === 0 || typeof window === 'undefined') return;
    const url = new URL(`${window.location.origin}/`);
    url.searchParams.set('scan', hosts.join(','));
    if (isDeepEnabled) url.searchParams.set('deep', '1');
    try {
      await navigator.clipboard.writeText(url.toString());
      setLocalShareCopied(true);
      if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
      shareTimerRef.current = window.setTimeout(() => setLocalShareCopied(false), 2200);
    } catch {
      // ignore clipboard errors if blocked
    }
  };

  const progressRatio =
    busy && progress && progress.total > 0
      ? Math.min(1, progress.done / progress.total)
      : busy
        ? 0.12
        : 0;

  const plan = useBilling();
  const overLimit = liveStats.uniqueCount > FREE_BATCH_LIMIT;
  // A new upload or crossing the limit starts a new offer. Edits within a
  // batch, billing refreshes and Scan Next must not duplicate impressions.
  const limitInstance = useMemo(() => Symbol(), [sheet, overLimit]);
  const showPack = !busy && overLimit && canShowPackUpgrade(plan);
  const { offer, action } = useOffer('limit', showPack, limitInstance);
  const displayLimit = plan.credits > 0 ? PACK_ROWS : FREE_BATCH_LIMIT;
  const scannableCount = Math.min(liveStats.uniqueCount, displayLimit);
  const counterText =
    liveStats.uniqueCount === 0
      ? `0/${displayLimit}`
      : liveStats.uniqueCount <= displayLimit
        ? `${liveStats.uniqueCount}/${displayLimit}`
        : `${liveStats.uniqueCount} hosts (${displayLimit}/run)`;

  const primaryActionLabel =
    csvMode && hasValidCsvSheet
      ? `Resolve ${scannableCount} unique ${scannableCount === 1 ? 'host' : 'hosts'}`
      : scannableCount > 0
        ? `Resolve ${scannableCount} ${scannableCount === 1 ? 'domain' : 'domains'}`
        : 'Resolve live DNS';

  const activeDemoOption = useMemo(
    () => INDUSTRY_DEMO_OPTIONS.find((item) => item.id === activeIndustryDemoId) ?? null,
    [activeIndustryDemoId]
  );

  const loadingDemoOption = useMemo(
    () => INDUSTRY_DEMO_OPTIONS.find((item) => item.id === loadingIndustryDemoId) ?? null,
    [loadingIndustryDemoId]
  );

  const rootClassName = csvMode ? undefined : 'obs-rail';
  const rootStyle = csvMode
    ? { display: 'flex', flexDirection: 'column' as const, gap: '13px', minWidth: 0 }
    : undefined;

  const bodyContent = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv,text/plain,.txt"
        className="bts-sr-only"
        aria-label="Upload account CSV file"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {/* 1-Click 10-Domain Industry Demo Strip (<1s verified public DNS + free 10-row CSV) */}
      <div className="obs-demo-panel" aria-label="One-click 10-domain industry demos">
        <div className="obs-demo-head">
          <span className="obs-demo-title">1-click industry demos</span>
          <span className="bts-mono bts-num obs-demo-meta">10 domains · free CSV</span>
        </div>
        <div className="obs-demo-grid" role="group" aria-label="Select a 10-domain industry sample">
          {INDUSTRY_DEMO_OPTIONS.map((demo) => {
            const isActive = activeIndustryDemoId === demo.id;
            const isLoadingThis = loadingIndustryDemoId === demo.id;
            return (
              <button
                key={demo.id}
                type="button"
                className={`obs-demo-btn${isActive ? ' is-active' : ''}${isLoadingThis ? ' is-loading' : ''}`}
                aria-pressed={isActive}
                aria-busy={isLoadingThis || undefined}
                title={demo.description}
                data-shipsite-sample=""
                disabled={busy}
                onClick={() => {
                  if (onLoadIndustryDemo) {
                    onLoadIndustryDemo(demo.id);
                  } else {
                    onSample();
                  }
                }}
              >
                <span className="obs-demo-btn-label">{demo.shortLabel}</span>
                <small className="bts-mono bts-num">
                  {isLoadingThis ? 'Loading…' : `${demo.count} hosts`}
                </small>
              </button>
            );
          })}
        </div>
        {onLoadSample120 && (
          <button
            type="button"
            className={`obs-sample120-btn${isSample120 ? ' is-active' : ''}`}
            data-testid="load-sample-120"
            data-shipsite-sample=""
            disabled={busy}
            onClick={onLoadSample120}
          >
            Try 120-Account RevOps Sample CSV (10 live + 110 preview)
          </button>
        )}
        {loadingDemoOption && !busy && (
          <div className="obs-demo-loading" role="status" aria-live="polite">
            <span className="bts-mono">Loading {loadingDemoOption.shortLabel} sample…</span>
          </div>
        )}
        {industryDemoError && !busy && (
          <div className="obs-demo-error" role="alert">
            <AlertTriangle
              size={14}
              style={{ flexShrink: 0, marginTop: '2px' }}
              aria-hidden="true"
            />
            <span className="obs-demo-error-msg">{industryDemoError.message}</span>
            {onLoadIndustryDemo && (
              <button
                type="button"
                className="bts-btn bts-btn-secondary bts-btn-sm obs-demo-retry-btn"
                onClick={() => onLoadIndustryDemo(industryDemoError.demoId)}
              >
                Retry
              </button>
            )}
          </div>
        )}
        {activeDemoOption && hasResults && !busy && !loadingDemoOption && (
          <div className="obs-demo-ready" role="status" aria-live="polite">
            <span className="bts-mono bts-num obs-demo-ready-label">
              {activeDemoOption.shortLabel} · {activeDemoOption.count}/{FREE_BATCH_LIMIT} scored
            </span>
            <div className="obs-demo-ready-actions">
              {onJumpToResults && (
                <button
                  type="button"
                  className="bts-btn bts-btn-ghost bts-btn-sm obs-demo-inline-btn"
                  onClick={onJumpToResults}
                >
                  View table
                </button>
              )}
              {onDownloadActiveCsv && (
                <button
                  type="button"
                  className="bts-btn bts-btn-signal bts-btn-sm obs-demo-inline-btn"
                  data-shipsite-sample=""
                  onClick={onDownloadActiveCsv}
                >
                  <Download size={12} aria-hidden="true" />
                  <span>Free CSV</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Quick Single-Domain Probe Bar */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
        <div className="bts-input-wrap">
          <span className="bts-input-icon" aria-hidden="true">
            <Search size={14} />
          </span>
          <input
            type="text"
            className={`bts-input has-icon${probeInput ? ' has-clear' : ''}`}
            value={probeInput}
            onChange={(e) => {
              setProbeInput(e.target.value);
              if (probeError) setProbeError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleQuickProbeSubmit();
              }
            }}
            placeholder="Probe any domain..."
            aria-label="Probe any single domain immediately"
            spellCheck={false}
            autoComplete="off"
          />
          {probeInput && (
            <button
              type="button"
              className="bts-input-clear"
              onClick={() => {
                setProbeInput('');
                setProbeError(null);
              }}
              aria-label="Clear quick probe input"
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>
        {probeError && (
          <div className="bts-mono" style={{ fontSize: '0.72rem', color: 'var(--bts-status-err)' }} role="alert">
            {probeError}
          </div>
        )}

        {/* Instant X-Ray Quick-Try Strip */}
        <div className="obs-xray-bar" aria-label="Instant X-Ray single-domain quick probes">
          <div className="obs-xray-head">
            <span>INSTANT X-RAY</span>
            <a href="/dns-stack-decoder/">Check one domain</a>
          </div>
          <div className="obs-xray-pills" role="group" aria-label="Quick-try enterprise domains">
            {XRAY_QUICK_DOMAINS.map((domain) => {
              const isActive = activeXrayDomain === domain;
              return (
                <button
                  key={domain}
                  type="button"
                  className={`obs-xray-pill${isActive ? ' is-active' : ''}`}
                  aria-pressed={isActive}
                  disabled={busy}
                  data-shipsite-sample=""
                  onClick={() => triggerQuickProbe(domain)}
                >
                  {domain}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Field Label + Live Counter */}
      <div className="obs-field-head">
        <label htmlFor="bts-domains-textarea" style={{ cursor: 'pointer' }}>
          {csvMode ? 'INGEST & COLUMN MAPPING' : 'TARGET DOMAINS'}
        </label>
        <span className="bts-num">
          {counterText}
          {liveStats.duplicateRows > 0 ? ` · ${liveStats.duplicateRows} dup` : ''}
        </span>
      </div>

      {/* Uploaded CSV Pill + GlassSelect Column Mapper */}
      {hasValidCsvSheet && sheet && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="csv-file-pill">
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                minWidth: 0,
                flex: '1 1 auto',
              }}
            >
              <FileSpreadsheet
                size={15}
                style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }}
                aria-hidden="true"
              />
              <span className="bts-truncate" title={sheet.sourceName}>
                {sheet.sourceName} · {sheet.totalRows} rows
              </span>
            </span>
            <button
              type="button"
              className="bts-btn bts-btn-ghost bts-btn-sm"
              onClick={onClearFile}
              aria-label="Remove uploaded CSV file"
            >
              <X size={13} aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>

          <div className="csv-col-map">
            <span
              id="bts-col-picker-label"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                color: 'var(--bts-ink-muted)',
                flexShrink: 0,
              }}
            >
              <Columns3 size={14} aria-hidden="true" />
              <span>Domain column</span>
            </span>

            <GlassSelect
              options={columnOptions}
              value={activeColumn}
              onChange={onSelectColumn}
              ariaLabelledBy="bts-col-picker-label"
              header={`CSV Headers (${sheet.headers.length})`}
              align="right"
              monoValue
              fullWidth
            />
          </div>
        </div>
      )}

      {/* Prominent Dropzone in CSV Studio when no file is active */}
      {csvMode && !hasValidCsvSheet && (
        <div
          className={`csv-dropzone${dragOver ? ' is-dragover' : ''}`}
          role="button"
          tabIndex={0}
          aria-label="Drop a CRM CSV file here or click to browse"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <Upload size={14} style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }} aria-hidden="true" />
            <span>Drop CRM CSV or click to browse</span>
          </span>
          <span className="bts-mono bts-subtle" style={{ fontSize: '0.7rem' }}>
            Local only
          </span>
        </div>
      )}

      {/* Batch Textarea (shown when no CSV file pill is active) */}
      {!hasValidCsvSheet && (
        <textarea
          id="bts-domains-textarea"
          className={`bts-textarea ${csvMode ? 'csv-textarea' : 'obs-domain-textarea'}`}
          rows={csvMode ? 4 : 3}
          spellCheck={false}
          autoComplete="off"
          value={domainsText}
          onChange={(e) => onDomainsTextChange(e.target.value)}
          placeholder={'stripe.com\nlinear.app\nfigma.com\nvercel.com\nhubspot.com'}
        />
      )}

      {showPack && (
        <div className="pack-limit" ref={offer}>
          <div className="pack-limit-head">
            <span className="bts-mono">Larger list detected</span>
            <span className="bts-mono bts-num">
              {liveStats.uniqueCount} hosts · {FREE_BATCH_LIMIT}/free run
            </span>
          </div>
          <p className="pack-limit-copy">
            {formatPackLimitCopy(liveStats.uniqueCount, FREE_BATCH_LIMIT, PACK_ROWS)}
          </p>
          {isSample120 && (
            <p className="pack-limit-sample-note bts-mono">
              Replace with your own CSV anytime — credits apply to your real lists.
            </p>
          )}
          <button
            ref={action}
            type="button"
            className="bts-btn bts-btn-signal pack-limit-cta"
            onClick={onViewPack}
          >
            View CSV Pack · $29 once
          </button>
        </div>
      )}

      {/* Compact CSV Drop Strip on Observatory */}
      {!csvMode && !hasValidCsvSheet && (
        <div className="obs-csv-row">
          <div
            className={`obs-drop-strip${dragOver ? ' is-dragover' : ''}`}
            role="button"
            tabIndex={0}
            aria-label="Drop CRM CSV or browse local file"
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
              <Upload size={14} style={{ color: 'var(--bts-signal-bright)', flexShrink: 0 }} aria-hidden="true" />
              <span>Drop CRM CSV or browse</span>
            </span>
            <span className="bts-mono bts-subtle" style={{ fontSize: '0.7rem' }}>
              .csv
            </span>
          </div>
          <button
            type="button"
            className={`obs-dup-test-btn${activePresetId === 'crm-dup-test' ? ' is-active' : ''}`}
            data-shipsite-sample=""
            disabled={busy}
            onClick={() => onLoadPreset('crm-dup-test')}
            title="Load a 4-row CRM CSV with duplicate Account IDs (A21 & D48) to test lossless rejoin"
          >
            <span>Test CRM dup-ID rejoin</span>
            <span className="bts-mono bts-subtle">4 rows · 1 dup</span>
          </button>
        </div>
      )}

      {/* Opt-In Deep Subdomain Probe Toggle */}
      <label
        className={`obs-xray-deep-toggle${isDeepEnabled ? ' is-active' : ''}`}
        title="Adds CNAME checks on help., status., docs., and careers."
        style={{ alignItems: 'center' }}
      >
        <span
          className="bts-truncate"
          style={{ minWidth: 0, display: 'inline-flex', alignItems: 'baseline', gap: '5px' }}
        >
          <span style={{ fontWeight: 500 }}>Deep subdomain probes</span>
          <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
            · +4 DoH/host
          </span>
        </span>
        <input
          type="checkbox"
          checked={isDeepEnabled}
          onChange={handleDeepToggle}
          disabled={busy}
          style={{ margin: 0 }}
          aria-label="Enable deep subdomain CNAME probes for help, status, docs, and careers"
        />
      </label>

      {/* Invalid-file / validation alert — ALWAYS keeps primary CTA enabled */}
      {error && (
        <div className="bts-alert bts-alert-error" role="alert">
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Informational notice */}
      {!error && notice && (
        <div className="bts-alert bts-alert-signal" role="status" aria-live="polite">
          <Info size={15} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {/* Live Compositor-Only Progress Hairline */}
      {busy && (
        <div className="bts-progress-wrap" aria-live="polite">
          <div className="bts-progress-meta">
            <span className="bts-truncate">
              {progress?.host ? `Resolving ${progress.host}` : 'Opening DoH resolver stream'}
            </span>
            <span>
              {progress ? `${progress.done}/${progress.total}` : '0/0'}
            </span>
          </div>
          <div className="bts-progress-track">
            <div
              className="bts-progress-fill"
              style={{
                ['--progress' as string]: String(progressRatio),
              }}
            />
          </div>
        </div>
      )}

      {/* Proportioned Primary CTA (Chalk/Carbon keycap, max-width 368px, zero arrow glyph) */}
      <div className="obs-rail-actions">
        {busy && onStopScan ? (
          <button
            type="button"
            className="bts-btn bts-btn-danger bts-btn-lg csv-cta-primary"
            onClick={onStopScan}
          >
            <Square size={13} aria-hidden="true" />
            <span>
              Stop Scan ({progress?.done ?? 0}/{progress?.total ?? Math.max(scannableCount, 1)})
            </span>
          </button>
        ) : (
          <button
            type="button"
            className="bts-btn bts-btn-primary bts-btn-lg csv-cta-primary"
            disabled={busy}
            onClick={onRunScan}
          >
            {busy
              ? `Resolving ${progress?.done ?? 0}/${progress?.total ?? Math.max(scannableCount, 1)}`
              : primaryActionLabel}
          </button>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className={`bts-btn bts-btn-ghost bts-btn-sm${isShareCopied ? ' is-copied' : ''}`}
            onClick={() => void handleCopyShare()}
            disabled={liveStats.uniqueCount === 0}
            title="Copy shareable URL preserving active domains and deep subdomain setting"
          >
            {isShareCopied ? (
              <>
                <Check size={13} aria-hidden="true" />
                <span>Scan URL copied</span>
              </>
            ) : (
              <>
                <Link2 size={13} aria-hidden="true" />
                <span>Share scan URL</span>
              </>
            )}
          </button>

          {hasResults && onReset && (
            <button
              type="button"
              className="bts-btn bts-btn-ghost bts-btn-sm"
              onClick={onReset}
              disabled={busy}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Reset Batch</span>
            </button>
          )}

          {csvMode && !hideSampleDownload && (
            <button
              type="button"
              className="bts-btn bts-btn-ghost bts-btn-sm"
              data-shipsite-sample=""
              onClick={handleDownloadSample}
            >
              <Download size={13} aria-hidden="true" />
              <span>Download sample CSV</span>
            </button>
          )}
        </div>
      </div>
    </>
  );

  return (
    <div
      className={rootClassName}
      style={rootStyle}
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragOver) setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setDragOver(false);
        }
      }}
      onDrop={handleDrop}
    >
      {!csvMode && showHeroCopy && (
        <div className="obs-rail-head">
          <h1 className="obs-headline">{SCANNER_HEADLINE}</h1>
          <p className="obs-subhead">
            Query live MX, TXT, CNAME, NS, CAA, and DMARC records directly from your browser.
            Fingerprint {TOTAL_VENDOR_COUNT} B2B vendors with zero server storage.
          </p>
        </div>
      )}

      {csvMode ? bodyContent : <div className="obs-rail-body">{bodyContent}</div>}

      {!csvMode && (
        <div className="obs-rail-foot">
          {onOpenCommandPalette ? (
            <button
              type="button"
              className="bts-btn bts-btn-ghost bts-btn-sm"
              onClick={onOpenCommandPalette}
              style={{ padding: '0 4px', height: '24px', fontSize: '0.75rem' }}
            >
              <kbd className="bts-kbd">⌘K</kbd>
              <span>Quick jump</span>
            </button>
          ) : (
            <span>
              <kbd className="bts-kbd">⌘K</kbd> Quick jump
            </span>
          )}
          <span>
            <kbd className="bts-kbd">T</kbd> Theme · <kbd className="bts-kbd">0</kbd> Fit
          </span>
        </div>
      )}
    </div>
  );
}

export default InputDock;
