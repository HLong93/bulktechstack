import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { recordExport } from '../analytics/measurement';
import {
  Braces,
  Check,
  Copy,
  Download,
  GitCompareArrows,
  MessageSquareCode,
  Monitor,
  Moon,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import type {
  BriefFormat,
  DomainScanResult,
  IcpPlaybook,
  StackComparison,
  ThemeMode,
} from '../engine/types';
import {
  canvasToBlob,
  copyBriefCanvasToClipboard,
  renderAccountBriefCanvasAsync,
  renderComparisonBriefCanvasAsync,
} from '../engine/briefRenderer';
import {
  getDetectedVendors,
  getOwnBrandSignals,
  getVendorExtensionStats,
} from '../engine/domainSignals';
import { formatHumanUtcDate } from '../engine/outreachTemplates';
import {
  buildClayJsonPayload,
  buildClayWebhookPayload,
  buildZeroHallucinationPrompt,
} from '../engine/aiBridge';
import { GlassSelect, type GlassSelectOption } from './GlassSelect';

export interface BriefExportModalProps {
  /** Controls visibility of the Swiss Technical Intelligence Plate exporter modal. */
  open: boolean;
  isSample?: boolean;
  /** Primary scanned account to render into the plate. */
  result: DomainScanResult | null;
  /** Optional full list of scanned accounts allowing in-modal switching via GlassSelect. */
  results?: DomainScanResult[];
  /** Optional A vs B StackComparison enabling the 16:9 Compare Plate mode. */
  comparison?: StackComparison | null;
  /** Optional active ICP Playbook rendered onto v3 plates and grounded into AI Bridge exports. */
  playbook?: IcpPlaybook | null;
  /** Alias for playbook. */
  activePlaybook?: IcpPlaybook | null;
  /** Initial plate mode ('account' | 'compare'). Defaults to 'account'. */
  initialMode?: 'account' | 'compare';
  /** Starting aspect ratio ('16:9' QBR Slide or '9:16' Share Card). Defaults to '16:9'. */
  initialFormat?: BriefFormat;
  /** Initial plate palette ('obsidian' Carbon Plate or 'daylight' Archival Drafting Plate). */
  initialTheme?: ThemeMode;
  /** Invoked on Escape key, backdrop click, or close button click. */
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function BriefExportModal({
  open,
  isSample = false,
  result,
  results,
  comparison = null,
  playbook = null,
  activePlaybook = null,
  initialMode = 'account',
  initialFormat = '16:9',
  initialTheme = 'obsidian',
  onClose,
}: BriefExportModalProps) {
  const [plateMode, setPlateMode] = useState<'account' | 'compare'>(
    initialMode === 'compare' && comparison ? 'compare' : 'account'
  );
  const [format, setFormat] = useState<BriefFormat>(initialFormat);
  const [plateTheme, setPlateTheme] = useState<ThemeMode>(initialTheme);
  const [selectedHost, setSelectedHost] = useState<string>('');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [rendering, setRendering] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copying' | 'copied' | 'unavailable'>('idle');
  const [promptCopied, setPromptCopied] = useState(false);
  const [clayCopied, setClayCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const effectivePlaybook = playbook ?? activePlaybook ?? null;

  const modalRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const priorFocusRef = useRef<HTMLElement | null>(null);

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

  const accountOptions: GlassSelectOption[] = useMemo(
    () =>
      availableAccounts.map((acc) => {
        const host = acc.normalizedHost || acc.host;
        const coreCount = getDetectedVendors(acc).filter((v) => !v.isSelfVerification).length;
        return {
          value: host,
          label: host,
          meta: `${coreCount} third-party · ${acc.dmarcPolicy ?? 'No DMARC'}`,
        };
      }),
    [availableAccounts]
  );

  // Sync state when modal opens
  useEffect(() => {
    if (!open) return;
    priorFocusRef.current = document.activeElement as HTMLElement | null;
    setPlateMode(initialMode === 'compare' && comparison ? 'compare' : 'account');
    setFormat(initialFormat);
    setPlateTheme(initialTheme);
    setSelectedHost(
      result
        ? result.normalizedHost || result.host
        : availableAccounts[0]?.normalizedHost || availableAccounts[0]?.host || ''
    );
    setCopyState('idle');
    setPromptCopied(false);
    setClayCopied(false);
    setDownloaded(false);
  }, [open, result, comparison, initialMode, initialFormat, initialTheme, availableAccounts]);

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

  const isCompareMode = plateMode === 'compare' && Boolean(comparison);

  // Async font-ready plate rendering + non-blocking canvasToBlob preview (zero sync toDataURL freeze)
  useEffect(() => {
    if (!open) {
      setPreviewUrl('');
      canvasRef.current = null;
      return;
    }
    if (!isCompareMode && !activeResult) return;

    let cancelled = false;
    let objectUrl = '';
    setRendering(true);

    (async () => {
      try {
        const canvas = isCompareMode && comparison
          ? await renderComparisonBriefCanvasAsync(comparison, plateTheme)
          : await renderAccountBriefCanvasAsync(
              activeResult!,
              format,
              plateTheme,
              effectivePlaybook
            );

        if (cancelled) return;
        canvasRef.current = canvas;

        const blob = await canvasToBlob(canvas, 'image/png');
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      } catch {
        if (!cancelled) {
          setPreviewUrl('');
          canvasRef.current = null;
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, isCompareMode, comparison, activeResult, format, plateTheme, effectivePlaybook]);

  const closeAndRestore = useCallback(() => {
    onClose();
    const prior = priorFocusRef.current;
    if (prior) {
      window.requestAnimationFrame(() => {
        if (document.contains(prior)) prior.focus();
      });
    }
  }, [onClose]);

  // Body scroll lock, Escape dismiss, and strict Tab focus trap
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeAndRestore();
        return;
      }
      if (event.key === 'Tab' && modalRef.current) {
        const focusables = Array.from(
          modalRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey) {
          if (!active || active === first || !modalRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !modalRef.current.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closeAndRestore]);

  if (!open || (!isCompareMode && !activeResult)) return null;

  const hostLabel = isCompareMode && comparison
    ? `${comparison.hostA} vs ${comparison.hostB}`
    : activeResult!.normalizedHost || activeResult!.host;

  const checkedIso = isCompareMode && comparison
    ? comparison.resultA.checkedUtc || comparison.resultB.checkedUtc
    : activeResult!.checkedUtc;
  const checkedLabel = formatHumanUtcDate(checkedIso);
  const thirdPartyCount = activeResult
    ? getDetectedVendors(activeResult).filter((v) => !v.isSelfVerification).length
    : 0;
  const ownBrandCount = activeResult ? getOwnBrandSignals(activeResult).length : 0;
  const extStats = activeResult ? getVendorExtensionStats(activeResult) : null;
  const dimensionsLabel =
    isCompareMode || format === '16:9'
      ? '1200 × 675 px · 16:9 QBR Plate'
      : '1080 × 1920 px · 9:16 Share Plate';

  const getOrRenderCanvas = async (): Promise<HTMLCanvasElement | null> => {
    if (canvasRef.current) return canvasRef.current;
    if (isCompareMode && comparison) {
      const c = await renderComparisonBriefCanvasAsync(comparison, plateTheme);
      canvasRef.current = c;
      return c;
    }
    if (activeResult) {
      const c = await renderAccountBriefCanvasAsync(
        activeResult,
        format,
        plateTheme,
        effectivePlaybook
      );
      canvasRef.current = c;
      return c;
    }
    return null;
  };

  const handleCopyClaudePrompt = async () => {
    const target = activeResult ?? comparison?.resultA ?? null;
    if (!target || typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return;
    const built = buildZeroHallucinationPrompt(target, {
      persona: 'engineering',
      channel: 'cold-email',
      playbook: effectivePlaybook,
      provider: 'claude',
    });
    try {
      await navigator.clipboard.writeText(built.promptText);
      if (!isSample) recordExport();
      setPromptCopied(true);
      window.setTimeout(() => setPromptCopied(false), 2200);
    } catch {
      // ignore clipboard write errors
    }
  };

  const handleCopyClayJson = async () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return;
    let jsonText = '';
    if (isCompareMode && comparison) {
      jsonText = buildClayJsonPayload([comparison.resultA, comparison.resultB], {
        playbook: effectivePlaybook,
      });
    } else if (activeResult) {
      jsonText = JSON.stringify(
        buildClayWebhookPayload(activeResult, { playbook: effectivePlaybook }),
        null,
        2
      );
    }
    if (!jsonText) return;
    try {
      await navigator.clipboard.writeText(jsonText);
      if (!isSample) recordExport();
      setClayCopied(true);
      window.setTimeout(() => setClayCopied(false), 2200);
    } catch {
      // ignore clipboard write errors
    }
  };

  const handleCopyPng = async () => {
    if (copyState === 'copying') return;
    setCopyState('copying');
    try {
      const canvas = await getOrRenderCanvas();
      if (!canvas) {
        setCopyState('unavailable');
        return;
      }
      const ok = await copyBriefCanvasToClipboard(canvas);
      if (ok && !isSample) recordExport();
      setCopyState(ok ? 'copied' : 'unavailable');
      window.setTimeout(() => setCopyState('idle'), 2600);
    } catch {
      setCopyState('unavailable');
      window.setTimeout(() => setCopyState('idle'), 2600);
    }
  };

  const handleDownloadPng = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const canvas = await getOrRenderCanvas();
      if (!canvas) return;
      const blob = await canvasToBlob(canvas, 'image/png');
      const url = URL.createObjectURL(blob);
      const safeName =
        isCompareMode && comparison
          ? `${comparison.hostA}-vs-${comparison.hostB}-diff-plate-${plateTheme}.png`
          : `${(activeResult!.normalizedHost || activeResult!.host).replace(/[^a-z0-9.-]/gi, '_')}-dns-plate-${plateTheme}-${format === '16:9' ? '16x9' : '9x16'}.png`;
      const a = document.createElement('a');
      a.href = url;
      a.download = safeName;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      if (!isSample) recordExport();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDownloaded(true);
      window.setTimeout(() => setDownloaded(false), 2200);
    } finally {
      setDownloading(false);
    }
  };

  const handleThemeTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      setPlateTheme((prev) => (prev === 'obsidian' ? 'daylight' : 'obsidian'));
    }
  };

  const handleFormatTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      setFormat((prev) => (prev === '16:9' ? '9:16' : '16:9'));
    }
  };

  return (
    <div
      className="brief-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAndRestore();
      }}
    >
      <div
        ref={modalRef}
        className="brief-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bts-brief-modal-title"
      >
        <div className="brief-head">
          <div style={{ minWidth: 0 }}>
            <h2
              id="bts-brief-modal-title"
              className="bts-display"
              style={{ margin: 0, fontSize: '1.15rem' }}
            >
              Intelligence Plate Exporter
            </h2>
            <p className="bts-mono bts-muted" style={{ margin: '3px 0 0', fontSize: '0.75rem' }}>
              {isCompareMode && comparison
                ? `${hostLabel} · ${comparison.jaccardPct}% overlap · ${checkedLabel}`
                : `${hostLabel} · ${thirdPartyCount} third-party ${thirdPartyCount === 1 ? 'vendor' : 'vendors'}${extStats && extStats.total > 0 ? ` · ${extStats.blindSpotPct}% DNS-only` : ''}${ownBrandCount > 0 ? ` (+${ownBrandCount} own-brand)` : ''} · Verified ${checkedLabel}`}
            </p>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            className="bts-btn bts-btn-ghost bts-btn-icon"
            onClick={closeAndRestore}
            aria-label="Close plate exporter modal"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="brief-controls">
          <div style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            {comparison && (
              <div className="bts-segmented" role="tablist" aria-label="Plate scope">
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isCompareMode}
                  className={`bts-segmented-btn${!isCompareMode ? ' is-active' : ''}`}
                  onClick={() => setPlateMode('account')}
                >
                  <span>Account Plate</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isCompareMode}
                  className={`bts-segmented-btn${isCompareMode ? ' is-active' : ''}`}
                  onClick={() => setPlateMode('compare')}
                >
                  <GitCompareArrows size={13} aria-hidden="true" />
                  <span>Compare A vs B</span>
                </button>
              </div>
            )}

            <div
              className="bts-segmented"
              role="tablist"
              aria-label="Plate color theme"
              onKeyDown={handleThemeTabKeyDown}
            >
              <button
                type="button"
                role="tab"
                aria-selected={plateTheme === 'obsidian'}
                className={`bts-segmented-btn${plateTheme === 'obsidian' ? ' is-active' : ''}`}
                onClick={() => setPlateTheme('obsidian')}
              >
                <Moon size={13} aria-hidden="true" />
                <span>Carbon Plate</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={plateTheme === 'daylight'}
                className={`bts-segmented-btn${plateTheme === 'daylight' ? ' is-active' : ''}`}
                onClick={() => setPlateTheme('daylight')}
              >
                <Sun size={13} aria-hidden="true" />
                <span>Archival Drafting Plate</span>
              </button>
            </div>

            {!isCompareMode && (
              <div
                className="bts-segmented"
                role="tablist"
                aria-label="Plate aspect ratio"
                onKeyDown={handleFormatTabKeyDown}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={format === '16:9'}
                  className={`bts-segmented-btn${format === '16:9' ? ' is-active' : ''}`}
                  onClick={() => setFormat('16:9')}
                >
                  <Monitor size={13} aria-hidden="true" />
                  <span>16:9</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={format === '9:16'}
                  className={`bts-segmented-btn${format === '9:16' ? ' is-active' : ''}`}
                  onClick={() => setFormat('9:16')}
                >
                  <Smartphone size={13} aria-hidden="true" />
                  <span>9:16</span>
                </button>
              </div>
            )}
          </div>

          {!isCompareMode && accountOptions.length > 1 && (
            <GlassSelect
              options={accountOptions}
              value={selectedHost}
              onChange={setSelectedHost}
              ariaLabel="Select account for intelligence plate"
              header={`Scanned Accounts (${accountOptions.length})`}
              align="right"
              monoValue
            />
          )}
        </div>

        <div className="brief-stage">
          {previewUrl && !rendering ? (
            <img
              src={previewUrl}
              alt={`Rendered ${plateTheme} DNS intelligence plate for ${hostLabel}`}
            />
          ) : (
            <div
              className="bts-skeleton"
              style={{
                width: isCompareMode || format === '16:9' ? 'min(640px, 100%)' : '240px',
                height: isCompareMode || format === '16:9' ? '360px' : '420px',
              }}
            />
          )}
        </div>

        <div className="brief-foot">
          <span className="bts-mono bts-subtle" style={{ fontSize: '0.74rem' }}>
            {copyState === 'unavailable'
              ? 'Clipboard image write blocked by browser — use Download PNG Plate'
              : `${dimensionsLabel} · Rendered locally via Canvas`}
          </span>

          <div style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className={`bts-btn bts-btn-ghost bts-btn-sm${promptCopied ? ' is-copied' : ''}`}
              onClick={() => void handleCopyClaudePrompt()}
              title="Copy zero-hallucination prompt grounded strictly in verified DNS records"
            >
              {promptCopied ? (
                <>
                  <Check size={13} aria-hidden="true" />
                  <span>Prompt Copied</span>
                </>
              ) : (
                <>
                  <MessageSquareCode size={13} aria-hidden="true" />
                  <span>Copy Claude Prompt</span>
                </>
              )}
            </button>

            <button
              type="button"
              className={`bts-btn bts-btn-ghost bts-btn-sm${clayCopied ? ' is-copied' : ''}`}
              onClick={() => void handleCopyClayJson()}
              title="Copy structured Clay enrichment JSON payload"
            >
              {clayCopied ? (
                <>
                  <Check size={13} aria-hidden="true" />
                  <span>Clay JSON Copied</span>
                </>
              ) : (
                <>
                  <Braces size={13} aria-hidden="true" />
                  <span>Copy Clay JSON</span>
                </>
              )}
            </button>

            <button
              type="button"
              className={`bts-btn bts-btn-secondary${copyState === 'copied' ? ' is-copied' : ''}`}
              disabled={rendering || copyState === 'copying'}
              onClick={() => void handleCopyPng()}
            >
              {copyState === 'copied' ? (
                <>
                  <Check size={14} aria-hidden="true" />
                  <span>Copied PNG</span>
                </>
              ) : (
                <>
                  <Copy size={14} aria-hidden="true" />
                  <span>{copyState === 'copying' ? 'Copying...' : 'Copy PNG to Clipboard'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              className="bts-btn bts-btn-primary"
              disabled={rendering || downloading}
              onClick={() => void handleDownloadPng()}
            >
              {downloaded ? (
                <>
                  <Check size={14} aria-hidden="true" />
                  <span>Plate Downloaded</span>
                </>
              ) : (
                <>
                  <Download size={14} aria-hidden="true" />
                  <span>{downloading ? 'Encoding...' : 'Download PNG Plate'}</span>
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
