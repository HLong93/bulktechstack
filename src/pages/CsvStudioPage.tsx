import { useMemo } from 'react';
import { Download, Play, Table2 } from 'lucide-react';
import { InputDock } from '../components/InputDock';
import { IntelligenceWorkbench } from '../components/IntelligenceWorkbench';
import type {
  BatchProgress,
  BatchRow,
  DomainScanResult,
  ParsedSheet,
  PresetBatch,
} from '../engine/types';
import { PRESET_BATCHES } from '../engine/presets';

export interface CsvStudioPageProps {
  domainsText: string;
  onDomainsTextChange: (value: string) => void;
  sheet: ParsedSheet | null;
  activeSheet: ParsedSheet;
  results: Record<string, DomainScanResult>;
  isSample: boolean;
  onFileUpload: (file: File) => void | Promise<void>;
  onClearFile: () => void;
  selectedColumn: string;
  onSelectColumn: (column: string) => void;
  onLoadPreset: (presetId: PresetBatch['id']) => void;
  onRunScan: () => void;
  onDownloadSampleCsv: () => void;
  onLoadCrmSampleLive: () => void;
  onOpenBrief: (target?: DomainScanResult) => void;
  onExportCsv: (filteredRows: BatchRow[]) => void;
  onReset: () => void;
  busy: boolean;
  progress: BatchProgress | null;
  error: string | null;
  notice: string | null;
}

interface PreviewRow {
  rowId: string;
  company: string;
  owner: string;
  arr: string;
  domain: string;
  isDup: boolean;
  enriched: string[];
  statusLabel: string;
}

const FALLBACK_SAMPLE_ROWS: readonly PreviewRow[] = [
  {
    rowId: 'A21',
    company: 'Stripe Core',
    owner: 'Maya Lin',
    arr: '$420k',
    domain: 'stripe.com',
    isDup: false,
    enriched: ['1× lookup slot', 'Preserves ID A21'],
    statusLabel: 'Ready',
  },
  {
    rowId: 'B09',
    company: 'Linear Labs',
    owner: 'Daniel Cho',
    arr: '$180k',
    domain: 'linear.app',
    isDup: false,
    enriched: ['1× lookup slot', 'Preserves ID B09'],
    statusLabel: 'Ready',
  },
  {
    rowId: 'C14',
    company: 'Figma Design',
    owner: 'Hannah Patel',
    arr: '$640k',
    domain: 'figma.com',
    isDup: false,
    enriched: ['1× lookup slot', 'Preserves ID C14'],
    statusLabel: 'Ready',
  },
  {
    rowId: 'D48',
    company: 'Stripe Enterprise',
    owner: 'Jordan Reyes',
    arr: '$910k',
    domain: 'stripe.com',
    isDup: true,
    enriched: ['Reuses A21 lookup', 'Same UTC stamp'],
    statusLabel: 'Dup → 1× DoH',
  },
];

export function CsvStudioPage({
  domainsText,
  onDomainsTextChange,
  sheet,
  activeSheet,
  results,
  isSample,
  onFileUpload,
  onClearFile,
  selectedColumn,
  onSelectColumn,
  onLoadPreset,
  onRunScan,
  onDownloadSampleCsv,
  onLoadCrmSampleLive,
  onOpenBrief,
  onExportCsv,
  onReset,
  busy,
  progress,
  error,
  notice,
}: CsvStudioPageProps) {
  const crmPreset = useMemo(
    () => PRESET_BATCHES.find((p) => p.id === 'crm-dup-test'),
    []
  );

  const hasCustomCsvLoaded = Boolean(sheet && !sheet.error && sheet.headers.length > 1 && sheet.rows.length > 0);
  const hasResults = Object.keys(results).length > 0;

  const previewRows: PreviewRow[] = useMemo(() => {
    if (!hasCustomCsvLoaded || !sheet) {
      return [...FALLBACK_SAMPLE_ROWS];
    }

    return sheet.rows.slice(0, 8).map((row) => {
      const id =
        row.extraColumns['Account ID'] ||
        row.extraColumns['ID'] ||
        row.extraColumns['Id'] ||
        String(row.rowNumber);
      const company = row.extraColumns['Company'] || row.extraColumns['Account'] || '—';
      const owner = row.extraColumns['Owner'] || row.extraColumns['Rep'] || '—';
      const arr = row.extraColumns['ARR'] || row.extraColumns['Value'] || '—';
      const res = row.host ? results[row.host] : undefined;
      const vendorNames = (res?.groupedSignals ?? [])
        .filter((s) => !s.isPolicy && !s.isSelfVerification)
        .slice(0, 3)
        .map((s) => s.name);

      return {
        rowId: id,
        company,
        owner,
        arr,
        domain: row.host || row.rawDomain,
        isDup: row.isDuplicate,
        enriched:
          vendorNames.length > 0
            ? vendorNames
            : res
              ? [res.status]
              : row.isDuplicate
                ? ['Reuses prior lookup']
                : ['Pending scan'],
        statusLabel: res
          ? res.status
          : row.isInvalid
            ? 'Invalid'
            : row.isDuplicate
              ? 'Dup → 1× DoH'
              : 'Ready',
      };
    });
  }, [hasCustomCsvLoaded, results, sheet]);

  return (
    <div style={{ position: 'relative', zIndex: 10 }}>
      <section className="bts-page-hero">
        <div className="bts-container-wide">
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: '20px',
            }}
          >
            <div>
              <h1 className="bts-page-title">CSV Tech Stack Studio</h1>
              <p className="bts-page-lead">
                Upload any CRM or outbound CSV export. Every custom column, Account ID, and
                duplicate row stays intact while unique apex domains resolve once via public DoH.
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="bts-btn bts-btn-secondary"
                onClick={onDownloadSampleCsv}
              >
                <Download size={15} />
                Download 4-row sample CSV
              </button>
              <button
                type="button"
                className="bts-btn bts-btn-primary"
                onClick={onLoadCrmSampleLive}
                disabled={busy}
              >
                <Play size={15} />
                Load 4-row CRM sample live
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Command Dock (CSV Mode) + Custom Column Preview */}
      <section className="bts-section" style={{ paddingBottom: '24px' }}>
        <div
          className="bts-container-wide"
          style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}
        >
          <InputDock
            domainsText={domainsText}
            onDomainsTextChange={onDomainsTextChange}
            sheet={sheet}
            onFileUpload={onFileUpload}
            onClearFile={onClearFile}
            selectedColumn={selectedColumn}
            onSelectColumn={onSelectColumn}
            onLoadPreset={onLoadPreset}
            onRunScan={onRunScan}
            onDownloadSampleCsv={onDownloadSampleCsv}
            busy={busy}
            progress={progress}
            error={error}
            notice={notice}
            csvMode={true}
            showHeroCopy={false}
            hideSampleDownload={true}
            hasResults={hasResults}
            onReset={onReset}
          />

          <div
            className="bts-surface"
            style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
          >
            <div
              style={{
                padding: '14px 16px',
                borderBottom: '1px solid var(--bts-border-subtle)',
                background: 'var(--bts-bg-elevated)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                <Table2 size={16} style={{ color: 'var(--bts-emerald-bright)' }} aria-hidden="true" />
                <h2
                  className="bts-display"
                  style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}
                >
                  {hasCustomCsvLoaded
                    ? `Preserved column preview (${sheet?.sourceName})`
                    : 'Sample custom-column schema (4 rows → 3 DoH lookups)'}
                </h2>
              </div>
              <span className="bts-badge bts-mono">
                {hasCustomCsvLoaded
                  ? `${sheet?.uniqueHosts.length ?? 0} unique / ${sheet?.totalRows ?? 0} rows`
                  : crmPreset?.highlights[0] ?? '2× stripe.com rows'}
              </span>
            </div>

            <div className="bts-table-wrap" style={{ border: 0, borderRadius: 0, boxShadow: 'none' }}>
              <table className="bts-table" aria-label="Custom column CSV preview">
                <thead>
                  <tr>
                    <th style={{ width: '92px' }}>Row/ID</th>
                    <th>Company</th>
                    <th>Owner</th>
                    <th className="is-num">ARR</th>
                    <th>Domain</th>
                    <th>Enriched DNS Signals</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((row, idx) => (
                    <tr key={`${row.rowId}-${idx}`}>
                      <td className="bts-mono" style={{ fontWeight: 500, color: 'var(--bts-ink-primary)' }}>
                        {row.rowId}
                      </td>
                      <td style={{ color: 'var(--bts-ink-primary)' }}>{row.company}</td>
                      <td>{row.owner}</td>
                      <td className="is-num">{row.arr}</td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
                          <span className="bts-host-cell">{row.domain}</span>
                          {row.isDup && (
                            <span className="bts-badge bts-badge-warn bts-mono">Dup → 1×</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                          {row.enriched.map((label) => (
                            <span
                              key={`${row.rowId}-${label}`}
                              className={`bts-badge ${
                                hasResults && row.statusLabel === 'Match'
                                  ? 'bts-badge-ok'
                                  : 'bts-badge-neutral'
                              }`}
                            >
                              {label}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Full 3-mode Intelligence Workbench */}
      <section className="bts-section-rule">
        <div className="bts-container-wide">
          <IntelligenceWorkbench
            rows={activeSheet.rows}
            results={results}
            sheet={activeSheet}
            isSample={isSample}
            onOpenBrief={onOpenBrief}
            onRunSample={onLoadCrmSampleLive}
            onExportCsv={onExportCsv}
          />
        </div>
      </section>
    </div>
  );
}
