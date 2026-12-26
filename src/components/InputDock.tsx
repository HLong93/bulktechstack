import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Columns3,
  Download,
  FileSpreadsheet,
  Info,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { BatchProgress, ParsedSheet, PresetBatch } from '../engine/types';
import { PRESET_BATCHES } from '../engine/presets';
import { parseDomainListText, sampleAccountsCsv, triggerCsvDownload } from '../engine/csvParser';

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
  onDownloadSampleCsv?: () => void;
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

const PRESET_CHIP_LABELS: Record<PresetBatch['id'], string> = {
  'ai-giants': 'AI-Native Giants',
  'enterprise-sec': 'Enterprise Security',
  'plg-saas': 'PLG SaaS',
  'crm-dup-test': 'Dup-ID CRM Test',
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
  onDownloadSampleCsv,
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
  const [colPickerOpen, setColPickerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const colPickerRef = useRef<HTMLDivElement | null>(null);

  const hasValidCsvSheet = Boolean(
    sheet && !sheet.error && sheet.headers.length > 0 && sheet.totalRows > 0 && sheet.sourceName !== 'manual-list'
  );

  // Compute live domain counter from active CSV or manual textarea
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
    (selectedColumn && sheet?.headers.includes(selectedColumn) ? selectedColumn : sheet?.domainColumn) ?? '';

  // Sample preview value for each CSV header in the custom smoked-glass Column Picker
  const headerSamples = useMemo(() => {
    const map: Record<string, string> = {};
    if (!sheet || sheet.rows.length === 0) return map;
    const first = sheet.rows[0];
    for (const h of sheet.headers) {
      if (h === sheet.domainColumn) {
        map[h] = first.rawDomain || first.host || '';
      } else {
        map[h] = first.extraColumns[h] ?? '';
      }
    }
    return map;
  }, [sheet]);

  // Dismiss custom smoked-glass Column Picker on Escape or outside click
  useEffect(() => {
    if (!colPickerOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (colPickerRef.current && !colPickerRef.current.contains(e.target as Node)) {
        setColPickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setColPickerOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [colPickerOpen]);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    void onFileUpload(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleDownloadSample = () => {
    if (onDownloadSampleCsv) {
      onDownloadSampleCsv();
    } else {
      triggerCsvDownload(sampleAccountsCsv(), 'accounts-sample.csv');
    }
  };

  const progressRatio =
    busy && progress && progress.total > 0
      ? Math.min(1, progress.done / progress.total)
      : busy
        ? 0.12
        : 0;

  const counterLabel =
    liveStats.uniqueCount === 0
      ? `0/${FREE_BATCH_LIMIT} free`
      : liveStats.uniqueCount <= FREE_BATCH_LIMIT
        ? `${liveStats.uniqueCount}/${FREE_BATCH_LIMIT} ready`
        : `${liveStats.uniqueCount} hosts · first ${FREE_BATCH_LIMIT} free`;

  return (
    <div
      className="bts-dock-console"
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
      <style>{`
        .bts-dock-console {
          display: flex;
          flex-direction: column;
          gap: 16px;
          width: 100%;
          min-width: 0;
        }
        .bts-dock-headline {
          margin: 0;
          font-family: var(--bts-font-display);
          font-weight: 600;
          font-size: clamp(2rem, 3.45vw, 3.25rem);
          line-height: 1.04;
          letter-spacing: -0.032em;
          color: var(--bts-ink-primary);
        }
        .bts-dock-headline em {
          font-family: var(--bts-font-serif);
          font-style: italic;
          font-weight: 400;
          font-size: 1.13em;
          letter-spacing: -0.015em;
          color: var(--bts-ink-primary);
          white-space: nowrap;
        }
        .bts-dock-textarea {
          min-height: 128px;
        }
        .bts-dock-textarea.is-csv {
          min-height: 94px;
        }
        .bts-dock-textarea::placeholder {
          color: var(--bts-ink-subtle);
          opacity: 0.62;
        }
        .bts-dock-lead {
          margin: 10px 0 0;
          font-size: 0.96875rem;
          line-height: 1.58;
          color: var(--bts-ink-secondary);
          max-width: 54ch;
        }
        .bts-dock-shell {
          position: relative;
          display: flex;
          flex-direction: column;
          gap: 13px;
          padding: 16px;
          border-radius: var(--bts-radius-lg);
          background: var(--bts-bg-glass-strong);
          border: 1px solid var(--bts-border-default);
          box-shadow: var(--bts-shadow-dock);
          backdrop-filter: blur(22px) saturate(145%);
          -webkit-backdrop-filter: blur(22px) saturate(145%);
          transition: border-color var(--bts-dur-fast) var(--bts-ease-snappy);
        }
        .bts-dock-shell.is-dragover {
          border-color: var(--bts-emerald);
        }
        .bts-dock-label-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }
        .bts-dock-file-pill {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 10px 12px;
          border-radius: var(--bts-radius-sm);
          border: 1px solid var(--bts-emerald-border);
          background: var(--bts-emerald-dim);
          color: var(--bts-ink-primary);
          flex-wrap: wrap;
        }
        .bts-dock-csv-strip {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
          padding: 9px 12px;
          border-radius: var(--bts-radius-sm);
          border: 1px dashed var(--bts-border-default);
          background: var(--bts-bg-input);
          transition: border-color var(--bts-dur-fast) var(--bts-ease-snappy),
            background-color var(--bts-dur-fast) var(--bts-ease-snappy);
        }
        .bts-dock-csv-strip:hover,
        .bts-dock-csv-strip.is-dragover {
          border-color: var(--bts-emerald);
          background: var(--bts-emerald-dim);
        }
        .bts-dock-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
          padding-top: 4px;
        }
        .bts-dock-presets {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 6px;
        }
        @media (max-width: 480px) {
          .bts-dock-shell {
            padding: 13px;
          }
          .bts-dock-textarea {
            min-height: 148px;
          }
          .bts-dock-textarea.is-csv {
            min-height: 118px;
          }
          .bts-dock-actions > .bts-btn-primary {
            width: 100%;
          }
        }
      `}</style>

      {/* Editorial Hero Headline (Space Grotesk + Instrument Serif Italic) */}
      {showHeroCopy && (
        <div>
          <h1 className="bts-dock-headline">
            Uncover the stack
            <br />
            <em>hidden in DNS.</em>
          </h1>
          <p className="bts-dock-lead">
            Query live public MX, TXT, CNAME, NS, and DMARC records straight from your browser to
            fingerprint 68 enterprise AI, CRM, security, and cloud vendors with zero server storage.
          </p>
        </div>
      )}

      {/* Tactile Smoked-Glass Command Console */}
      <div className={`bts-dock-shell${dragOver ? ' is-dragover' : ''}`}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv,text/plain,.txt"
          className="bts-sr-only"
          aria-label="Upload account CSV file"
          onChange={(e) => handleFiles(e.target.files)}
        />

        {/* Top Bar: Mode Title + Live Domain Counter */}
        <div className="bts-dock-label-row">
          <label
            htmlFor="bts-domains-textarea"
            style={{
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: 'var(--bts-ink-secondary)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
            }}
          >
            <span>{csvMode ? 'Account CSV or Domain List' : 'Target Domains'}</span>
            {liveStats.duplicateRows > 0 && (
              <span className="bts-badge bts-mono" style={{ fontSize: '0.7rem' }}>
                {liveStats.duplicateRows} dup deduped
              </span>
            )}
          </label>

          <span
            className={`bts-badge bts-mono ${
              liveStats.uniqueCount > 0 ? 'bts-badge-ok' : 'bts-badge-neutral'
            }`}
            data-testid="dock-domain-counter"
          >
            {counterLabel}
          </span>
        </div>

        {/* CSV Dropzone (prominent in CSV Studio mode when no valid CSV is loaded) */}
        {csvMode && !hasValidCsvSheet && (
          <div
            className={`bts-dropzone${dragOver ? ' is-dragover' : ''}`}
            role="button"
            tabIndex={0}
            aria-label="Drop a CSV file here or click to browse"
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            style={{ minHeight: '118px', padding: '16px' }}
          >
            <Upload size={18} style={{ color: 'var(--bts-emerald-bright)' }} aria-hidden="true" />
            <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--bts-ink-primary)' }}>
              Drop a CRM account CSV or click to browse
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--bts-ink-muted)' }}>
              Preserves Account IDs, Owner, ARR, and duplicate rows locally in browser memory
            </div>
            {!hideSampleDownload && (
              <div style={{ marginTop: '4px' }}>
                <button
                  type="button"
                  className="bts-btn bts-btn-ghost bts-btn-sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDownloadSample();
                  }}
                >
                  <Download size={13} aria-hidden="true" />
                  <span>Download 4-row sample CSV</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Active Uploaded CSV Pill + Custom Smoked-Glass Column Picker */}
        {hasValidCsvSheet && sheet && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div className="bts-dock-file-pill">
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                <FileSpreadsheet
                  size={16}
                  style={{ color: 'var(--bts-emerald-bright)', flexShrink: 0 }}
                  aria-hidden="true"
                />
                <div style={{ minWidth: 0 }}>
                  <div
                    className="bts-mono bts-truncate"
                    style={{ fontSize: '0.82rem', fontWeight: 600, maxWidth: '240px' }}
                    title={sheet.sourceName}
                  >
                    {sheet.sourceName}
                  </div>
                  <div className="bts-mono" style={{ fontSize: '0.72rem', color: 'var(--bts-ink-secondary)' }}>
                    {sheet.totalRows} rows · {sheet.uniqueHosts.length} unique hosts
                    {sheet.duplicateRows > 0 ? ` · ${sheet.duplicateRows} dup preserved` : ''}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="bts-btn bts-btn-ghost bts-btn-sm"
                onClick={onClearFile}
                aria-label="Remove uploaded CSV file"
                style={{ height: '28px', padding: '0 8px' }}
              >
                <X size={14} aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>

            {/* Custom Smoked-Glass Column Picker Popover (ZERO native <select>) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <span
                id="bts-col-picker-label"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.8rem',
                  fontWeight: 500,
                  color: 'var(--bts-ink-muted)',
                }}
              >
                <Columns3 size={14} aria-hidden="true" />
                Domain column
              </span>

              <div className="bts-popover-wrap" ref={colPickerRef} style={{ flex: '1 1 180px', maxWidth: '280px' }}>
                <button
                  type="button"
                  className="bts-popover-trigger"
                  aria-haspopup="listbox"
                  aria-expanded={colPickerOpen}
                  aria-labelledby="bts-col-picker-label"
                  onClick={() => setColPickerOpen((prev) => !prev)}
                  style={{ width: '100%' }}
                >
                  <span className="bts-mono bts-truncate" style={{ fontSize: '0.8125rem' }}>
                    {activeColumn || 'Choose column'}
                  </span>
                  <ChevronDown size={14} className="bts-popover-chevron" aria-hidden="true" />
                </button>

                {colPickerOpen && (
                  <div
                    className="bts-popover-menu is-right"
                    role="listbox"
                    aria-labelledby="bts-col-picker-label"
                    style={{ minWidth: '100%', width: '260px' }}
                  >
                    <div className="bts-popover-header">CSV Headers ({sheet.headers.length})</div>
                    {sheet.headers.map((header) => {
                      const isSelected = header === activeColumn;
                      const sampleVal = headerSamples[header];
                      return (
                        <button
                          key={header}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          className={`bts-popover-item${isSelected ? ' is-selected' : ''}`}
                          onClick={() => {
                            onSelectColumn(header);
                            setColPickerOpen(false);
                          }}
                        >
                          <span style={{ minWidth: 0 }}>
                            <span className="bts-mono bts-truncate" style={{ display: 'block', fontSize: '0.8125rem' }}>
                              {header}
                            </span>
                            {sampleVal && (
                              <span className="bts-popover-item-meta bts-mono bts-truncate">
                                e.g. {sampleVal}
                              </span>
                            )}
                          </span>
                          {isSelected && <Check size={14} style={{ flexShrink: 0 }} aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Domain List Textarea (shown when no CSV file pill is active, or below dropzone in CSV Studio) */}
        {!hasValidCsvSheet && (
          <textarea
            id="bts-domains-textarea"
            className={`bts-textarea bts-dock-textarea${csvMode ? ' is-csv' : ''}`}
            rows={csvMode ? 3 : 5}
            spellCheck={false}
            autoComplete="off"
            value={domainsText}
            onChange={(e) => onDomainsTextChange(e.target.value)}
            placeholder={
              'Paste up to 10 domains (one per line) or pick a preset below\nstripe.com\nlinear.app\nfigma.com'
            }
          />
        )}

        {/* Compact CSV Upload Strip in Observatory Hero Mode */}
        {!csvMode && !hasValidCsvSheet && (
          <div className={`bts-dock-csv-strip${dragOver ? ' is-dragover' : ''}`}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--bts-ink-muted)' }}>
              <Upload size={14} style={{ color: 'var(--bts-emerald-bright)', flexShrink: 0 }} aria-hidden="true" />
              <span>Drag &amp; drop a CRM CSV or browse locally</span>
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                className="bts-btn bts-btn-secondary bts-btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Upload CSV
              </button>
            </div>
          </div>
        )}

        {/* 4 One-Click ICP Preset Chips */}
        <div className="bts-dock-presets" role="group" aria-label="One-click ICP presets">
          {PRESET_BATCHES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="bts-chip"
              title={preset.description}
              onClick={() => onLoadPreset(preset.id)}
              disabled={busy}
            >
              <span>{PRESET_CHIP_LABELS[preset.id]}</span>
            </button>
          ))}
        </div>

        {/* Validation Error Alert (role="alert") — keeps primary action button ENABLED */}
        {error && (
          <div className="bts-alert bts-alert-error" role="alert">
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Non-error informational notice */}
        {!error && notice && (
          <div className="bts-alert bts-alert-ok" role="status" aria-live="polite">
            <Info size={16} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}

        {/* Live Thin Progress Hairline Bar during Active Scan */}
        {busy && (
          <div className="bts-progress-wrap" aria-live="polite">
            <div className="bts-progress-meta bts-mono">
              <span>
                {progress?.host ? `Querying ${progress.host}` : 'Opening DoH resolver stream…'}
              </span>
              <span>
                {progress ? `${progress.done}/${progress.total}` : '0/0'}
              </span>
            </div>
            <div className="bts-progress-track">
              <div
                className="bts-progress-fill"
                style={{
                  width: '100%',
                  transform: `scaleX(${progressRatio})`,
                  ['--progress' as string]: String(progressRatio),
                }}
              />
            </div>
          </div>
        )}

        {/* Primary Action Row: Machined Emerald CTA + Optional Reset */}
        <div className="bts-dock-actions">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', flex: '1 1 auto' }}>
            <button
              type="button"
              className="bts-btn bts-btn-primary bts-btn-lg"
              disabled={busy}
              onClick={onRunScan}
              style={{ flex: '1 1 210px' }}
            >
              {busy
                ? `Checking ${progress?.done ?? 0}/${progress?.total ?? Math.max(liveStats.uniqueCount, 1)}…`
                : 'Intercept Live DNS →'}
            </button>

            {hasResults && onReset && (
              <button
                type="button"
                className="bts-btn bts-btn-ghost bts-btn-lg"
                onClick={onReset}
                disabled={busy}
                aria-label="Reset current scan results"
              >
                <RotateCcw size={15} aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {csvMode && hasValidCsvSheet && !hideSampleDownload && (
            <button
              type="button"
              className="bts-btn bts-btn-ghost bts-btn-sm"
              onClick={handleDownloadSample}
            >
              <Download size={13} aria-hidden="true" />
              <span>Download 4-row sample CSV</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default InputDock;
