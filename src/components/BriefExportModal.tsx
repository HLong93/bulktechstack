import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Download, Monitor, Smartphone, X } from 'lucide-react';
import type { BriefFormat, DomainScanResult } from '../engine/types';
import { downloadAccountBriefPng, renderAccountBriefCanvas } from '../engine/briefRenderer';
import { getDetectedVendors } from '../engine/domainSignals';
import { formatHumanUtcDate } from '../engine/outreachTemplates';

export interface BriefExportModalProps {
  /** Controls visibility of the Account Brief PNG Export modal. */
  open: boolean;
  /** Primary scanned account to render into the visual PNG brief. */
  result: DomainScanResult | null;
  /** Optional full list of scanned accounts allowing in-modal account switching via custom popover. */
  results?: DomainScanResult[];
  /** Optional starting aspect ratio ('16:9' QBR Slide or '9:16' Share Card). Defaults to '16:9'. */
  initialFormat?: BriefFormat;
  /** Invoked on Escape key, backdrop click, or close button click. */
  onClose: () => void;
}

export function BriefExportModal({
  open,
  result,
  results,
  initialFormat = '16:9',
  onClose,
}: BriefExportModalProps) {
  const [format, setFormat] = useState<BriefFormat>(initialFormat);
  const [selectedHost, setSelectedHost] = useState<string | null>(null);
  const [accountPickerOpen, setAccountPickerOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const pickerRef = useRef<HTMLDivElement | null>(null);

  const availableAccounts = useMemo(() => {
    const list: DomainScanResult[] = [];
    const seen = new Set<string>();
    if (result) {
      const key = result.normalizedHost || result.host;
      seen.add(key);
      list.push(result);
    }
    if (results) {
      for (const r of results) {
        const key = r.normalizedHost || r.host;
        if (!seen.has(key)) {
          seen.add(key);
          list.push(r);
        }
      }
    }
    return list;
  }, [result, results]);

  // Sync active host & format whenever modal opens or target result changes
  useEffect(() => {
    if (!open) return;
    setFormat(initialFormat);
    setSelectedHost(result ? result.normalizedHost || result.host : availableAccounts[0]?.normalizedHost ?? null);
    setAccountPickerOpen(false);
    setDownloaded(false);
  }, [open, result, initialFormat, availableAccounts]);

  const activeResult = useMemo(() => {
    if (!open) return null;
    if (selectedHost) {
      const match = availableAccounts.find(
        (r) => (r.normalizedHost || r.host) === selectedHost
      );
      if (match) return match;
    }
    return result ?? availableAccounts[0] ?? null;
  }, [open, selectedHost, availableAccounts, result]);

  // Generate crisp live preview from renderAccountBriefCanvas
  useEffect(() => {
    if (!open || !activeResult) {
      setPreviewUrl('');
      return;
    }
    try {
      const canvas = renderAccountBriefCanvas(activeResult, format);
      setPreviewUrl(canvas.toDataURL('image/png'));
    } catch {
      setPreviewUrl('');
    }
  }, [open, activeResult, format]);

  // Close on Escape + lock background scroll cleanly while open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (accountPickerOpen) {
          setAccountPickerOpen(false);
        } else {
          onClose();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, accountPickerOpen, onClose]);

  // Dismiss account switcher popover on outside click
  useEffect(() => {
    if (!accountPickerOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setAccountPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [accountPickerOpen]);

  if (!open || !activeResult) return null;

  const hostLabel = activeResult.normalizedHost || activeResult.host;
  const vendorCount = getDetectedVendors(activeResult).length;
  const checkedLabel = formatHumanUtcDate(activeResult.checkedUtc);
  const dimensionsLabel = format === '16:9' ? '1200 × 675 px · QBR Slide' : '1080 × 1920 px · Share Card';

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadAccountBriefPng(activeResult, format);
      setDownloaded(true);
      window.setTimeout(() => setDownloaded(false), 2200);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="bts-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bts-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bts-brief-modal-title"
        style={{
          background: 'var(--bts-bg-glass-strong)',
          backdropFilter: 'blur(22px) saturate(145%)',
          WebkitBackdropFilter: 'blur(22px) saturate(145%)',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '16px 20px',
            borderBottom: '1px solid var(--bts-border-subtle)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h2
              id="bts-brief-modal-title"
              className="bts-display"
              style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600, color: 'var(--bts-ink-primary)' }}
            >
              Export Account Brief PNG
            </h2>
            <p
              className="bts-mono"
              style={{
                margin: '4px 0 0',
                fontSize: '0.78rem',
                color: 'var(--bts-ink-muted)',
              }}
            >
              {hostLabel} · {vendorCount} {vendorCount === 1 ? 'vendor' : 'vendors'} · Verified {checkedLabel}
            </p>
          </div>

          <button
            type="button"
            className="bts-btn bts-btn-ghost bts-btn-icon"
            onClick={onClose}
            aria-label="Close brief export modal"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Toolbar: Format Switcher + Optional Custom Account Popover */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
            padding: '12px 20px',
            borderBottom: '1px solid var(--bts-border-subtle)',
            background: 'var(--bts-bg-base)',
          }}
        >
          <div className="bts-segmented" role="tablist" aria-label="Brief export aspect ratio">
            <button
              type="button"
              role="tab"
              aria-selected={format === '16:9'}
              className={`bts-segmented-btn${format === '16:9' ? ' is-active' : ''}`}
              onClick={() => setFormat('16:9')}
            >
              <Monitor size={14} aria-hidden="true" />
              <span>16:9 QBR Slide</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={format === '9:16'}
              className={`bts-segmented-btn${format === '9:16' ? ' is-active' : ''}`}
              onClick={() => setFormat('9:16')}
            >
              <Smartphone size={14} aria-hidden="true" />
              <span>9:16 Share Card</span>
            </button>
          </div>

          {availableAccounts.length > 1 ? (
            <div className="bts-popover-wrap" ref={pickerRef}>
              <button
                type="button"
                className="bts-popover-trigger"
                aria-haspopup="listbox"
                aria-expanded={accountPickerOpen}
                aria-label="Select account for PNG brief"
                onClick={() => setAccountPickerOpen((prev) => !prev)}
                style={{ height: '34px', minWidth: '170px' }}
              >
                <span className="bts-mono bts-truncate" style={{ fontSize: '0.8rem' }}>
                  {hostLabel}
                </span>
                <ChevronDown size={14} className="bts-popover-chevron" aria-hidden="true" />
              </button>

              {accountPickerOpen && (
                <div
                  className="bts-popover-menu is-right"
                  role="listbox"
                  aria-label="Scanned accounts"
                >
                  <div className="bts-popover-header">Scanned Accounts ({availableAccounts.length})</div>
                  {availableAccounts.map((acc) => {
                    const accHost = acc.normalizedHost || acc.host;
                    const isSelected = accHost === hostLabel;
                    const accVendors = getDetectedVendors(acc).length;
                    return (
                      <button
                        key={accHost}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        className={`bts-popover-item${isSelected ? ' is-selected' : ''}`}
                        onClick={() => {
                          setSelectedHost(accHost);
                          setAccountPickerOpen(false);
                        }}
                      >
                        <span style={{ minWidth: 0 }}>
                          <span className="bts-mono bts-truncate" style={{ display: 'block', fontSize: '0.8rem' }}>
                            {accHost}
                          </span>
                          <span className="bts-popover-item-meta">
                            {accVendors} vendors · {acc.dmarcPolicy ?? 'No DMARC'}
                          </span>
                        </span>
                        {isSelected && <Check size={14} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <span className="bts-mono" style={{ fontSize: '0.76rem', color: 'var(--bts-ink-subtle)' }}>
              {dimensionsLabel}
            </span>
          )}
        </div>

        {/* Live Canvas Preview Stage */}
        <div
          style={{
            flex: '1 1 auto',
            overflowY: 'auto',
            padding: '18px 20px',
          }}
        >
          <div
            className="bts-brief-stage"
            style={{
              minHeight: format === '16:9' ? '260px' : '340px',
            }}
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={`Rendered ${format} DNS Account Brief preview for ${hostLabel}`}
                style={{
                  maxHeight: format === '16:9' ? '390px' : '430px',
                  maxWidth: '100%',
                  height: 'auto',
                  width: 'auto',
                  objectFit: 'contain',
                }}
              />
            ) : (
              <div className="bts-skeleton" style={{ width: '100%', height: '240px' }} />
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
            padding: '14px 20px',
            borderTop: '1px solid var(--bts-border-subtle)',
            background: 'var(--bts-bg-base)',
          }}
        >
          <span className="bts-mono" style={{ fontSize: '0.75rem', color: 'var(--bts-ink-subtle)' }}>
            {dimensionsLabel} · Rendered locally via HTML Canvas
          </span>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <button type="button" className="bts-btn bts-btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="bts-btn bts-btn-primary"
              disabled={downloading}
              onClick={() => void handleDownload()}
            >
              {downloaded ? (
                <>
                  <Check size={15} aria-hidden="true" />
                  <span>PNG Downloaded</span>
                </>
              ) : (
                <>
                  <Download size={15} aria-hidden="true" />
                  <span>{downloading ? 'Rendering PNG…' : 'Download PNG Brief'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BriefExportModal;
