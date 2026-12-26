import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Columns3,
  Download,
  FileSpreadsheet,
  Info,
  RotateCcw,
  Search,
  Square,
  Upload,
  X,
} from 'lucide-react';
import type { BatchProgress, ParsedSheet, PresetBatch } from '../engine/types';
import { PRESET_BATCHES } from '../engine/presets';
import { isValidDomain, normalizeDomain } from '../engine/domainSignals';
import { parseDomainListText, sampleAccountsCsv, triggerCsvDownload } from '../engine/csvParser';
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
  onRunScan: () => void;
  onStopScan?: () => void;
  onQuickProbe?: (domain: string) => void;
  /** Alias for onQuickProbe (supported for CSV Studio & Observatory callers). */
  onProbeDomain?: (domain: string) => void;
  onOpenCommandPalette?: () => void;
  onDownloadSampleCsv?: () => void;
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

const PRESET_META: Record<PresetBatch['id'], { title: string; sub: string }> = {
  'ai-giants': { title: 'AI Giants', sub: '5 SaaS hosts' },
  'enterprise-sec': { title: 'Enterprise Sec', sub: '5 zero-trust' },
  'plg-saas': { title: 'PLG SaaS', sub: '5 collab apps' },
  'crm-dup-test': { title: 'CRM Dup-ID', sub: '4 rows · 1 dup' },
};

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
  onRunScan,
  onStopScan,
  onQuickProbe,
  onProbeDomain,
  onOpenCommandPalette,
  onDownloadSampleCsv,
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
        uniqueCount: sheet.uniqueHosts.length,
        totalRows: sheet.totalRows,
        duplicateRows: sheet.duplicateRows,
        invalidRows: sheet.invalidRows,
      };
    }
    if (!domainsText.trim()) {
      return { uniqueCount: 0, totalRows: 0, duplicateRows: 0, invalidRows: 0 };
    }
    const parsed = parseDomainListText(domainsText);
    return {
      uniqueCount: parsed.uniqueHosts.length,
      totalRows: parsed.totalRows,
      duplicateRows: parsed.duplicateRows,
      invalidRows: parsed.invalidRows,
    };
  }, [hasValidCsvSheet, sheet, domainsText]);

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

  const handleQuickProbeSubmit = () => {
    const normalized = normalizeDomain(probeInput);
    if (!normalized || !isValidDomain(normalized)) {
      setProbeError('Enter a valid domain such as stripe.com or datadoghq.com.');
      return;
    }
    setProbeError(null);
    setProbeInput('');
    const probeHandler = onProbeDomain ?? onQuickProbe;
    if (probeHandler) {
      probeHandler(normalized);
    } else {
      onDomainsTextChange(normalized);
      onRunScan();
    }
  };

  const progressRatio =
    busy && progress && progress.total > 0
      ? Math.min(1, progress.done / progress.total)
      : busy
        ? 0.12
        : 0;

  const scannableCount = Math.min(liveStats.uniqueCount, FREE_BATCH_LIMIT);
  const counterText =
    liveStats.uniqueCount === 0
      ? `0/${FREE_BATCH_LIMIT}`
      : liveStats.uniqueCount <= FREE_BATCH_LIMIT
        ? `${liveStats.uniqueCount}/${FREE_BATCH_LIMIT}`
        : `${liveStats.uniqueCount} hosts (${FREE_BATCH_LIMIT}/slice)`;

  const primaryActionLabel =
    csvMode && hasValidCsvSheet
      ? `Resolve ${scannableCount} unique ${scannableCount === 1 ? 'host' : 'hosts'}`
      : scannableCount > 0
        ? `Resolve ${scannableCount} ${scannableCount === 1 ? 'domain' : 'domains'}`
        : 'Resolve live DNS';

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
          rows={csvMode ? 4 : 5}
          spellCheck={false}
          autoComplete="off"
          value={domainsText}
          onChange={(e) => onDomainsTextChange(e.target.value)}
          placeholder={'stripe.com\nlinear.app\nfigma.com\nvercel.com\nhubspot.com'}
        />
      )}

      {/* Compact CSV Drop Strip on Observatory */}
      {!csvMode && !hasValidCsvSheet && (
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
      )}

      {/* 2x2 Architectural Preset Grid */}
      <div className="obs-preset-grid" role="group" aria-label="One-click ICP preset batches">
        {PRESET_BATCHES.map((preset) => {
          const meta = PRESET_META[preset.id];
          const isActive = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              className={`obs-preset-cell${isActive ? ' is-active' : ''}`}
              title={preset.description}
              onClick={() => onLoadPreset(preset.id)}
              disabled={busy}
            >
              <span>{meta.title}</span>
              <small>{meta.sub}</small>
            </button>
          );
        })}
      </div>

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
          <h1 className="obs-headline">Public DNS is an enterprise ledger.</h1>
          <p className="obs-subhead">
            Query live MX, TXT, CNAME, NS, and DMARC straight from your browser to fingerprint 68
            B2B vendors with zero server storage.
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
