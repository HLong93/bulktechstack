import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, Square } from 'lucide-react';
import type { DnsRecordType, DohPacketTrace, DomainScanResult } from '../engine/types';

export interface PacketWaterfallProps {
  /** Per-record DoH packet traces streamed from domainSignals.ts or hydrated from snapshot. */
  traces: DohPacketTrace[];
  /** Optional scan results used to surface failed/inconclusive hosts for Retry N Failed. */
  results?: DomainScanResult[];
  /** True while a live browser DoH scan is actively running. */
  isScanning: boolean;
  /** True when currently viewing bundled/saved snapshot telemetry. */
  isSnapshot?: boolean;
  /** Invoked when clicking Stop Scan during an active live scan. */
  onStopScan?: () => void;
  /** Invoked when clicking Retry N Failed with the deduplicated list of failed hosts. */
  onRetryFailed?: (failedHosts: string[]) => void;
  /** Invoked when clicking any resolved or errored packet bar to open that exact record tab. */
  onSelectPacket: (host: string, recordType: DnsRecordType) => void;
  /** Optional initial expanded state (defaults to false, auto-expands when a live scan starts). */
  defaultExpanded?: boolean;
}

const SOURCE_ORDER: Record<DnsRecordType, number> = {
  TXT: 0,
  MX: 1,
  '_dmarc TXT': 2,
  NS: 3,
  CAA: 4,
  CNAME: 5,
  SUB: 6,
};

const SOURCE_LABEL: Record<DnsRecordType, string> = {
  TXT: 'TXT',
  MX: 'MX',
  '_dmarc TXT': '_dmarc',
  NS: 'NS',
  CAA: 'CAA',
  CNAME: 'CNAME',
  SUB: 'SUB',
};

const SOURCE_TONE_COLOR: Record<DnsRecordType, string> = {
  TXT: 'var(--bts-ink-muted)',
  MX: 'var(--bts-ink-muted)',
  '_dmarc TXT': 'var(--bts-ink-muted)',
  NS: 'var(--bts-ink-muted)',
  CAA: 'var(--bts-signal-bright)',
  CNAME: 'var(--bts-ink-muted)',
  SUB: 'var(--bts-cat-cloud-fg)',
};

function shortSourceLabel(source: DnsRecordType): string {
  return SOURCE_LABEL[source];
}

function sourceDisplayLabel(trace: DohPacketTrace): string {
  if (trace.source === 'SUB' && trace.subdomainPrefix) {
    return `${trace.subdomainPrefix}. CNAME`;
  }
  return shortSourceLabel(trace.source);
}

function formatErrorTag(trace: DohPacketTrace): string {
  switch (trace.errorKind) {
    case 'timeout':
      return 'TIMEOUT';
    case 'http_429':
      return 'HTTP 429';
    case 'http_5xx':
      return 'HTTP 5XX';
    case 'servfail':
      return 'SERVFAIL';
    case 'truncated':
      return 'TRUNCATED';
    case 'question_mismatch':
      return 'MISMATCH';
    case 'aborted':
      return 'ABORTED';
    default:
      return 'ERR';
  }
}

function formatStatusLabel(trace: DohPacketTrace): { text: string; tone: string } {
  if (trace.status === 'in_flight') return { text: 'IN FLIGHT', tone: '' };
  if (trace.status === 'hedged') return { text: 'HEDGED', tone: 'is-hedged' };
  if (trace.status === 'queued') return { text: 'QUEUED', tone: '' };
  if (trace.status === 'error') return { text: formatErrorTag(trace), tone: 'is-err' };
  if (trace.status === 'nxdomain') return { text: 'NXDOMAIN', tone: '' };
  if (trace.resolver === 'cache' || trace.winner === 'cache') {
    return { text: 'CACHE', tone: 'is-ok' };
  }
  if (trace.hedged && trace.winner === 'secondary') {
    return { text: '1.1.1.1 OK', tone: 'is-hedged' };
  }
  if (trace.resolver === 'cloudflare-dns.com') {
    return { text: '1.1.1.1 OK', tone: 'is-ok' };
  }
  return { text: '200 OK', tone: 'is-ok' };
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return Math.round(sorted[mid]);
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function PacketWaterfall({
  traces,
  results,
  isScanning,
  isSnapshot = false,
  onStopScan,
  onRetryFailed,
  onSelectPacket,
  defaultExpanded = false,
}: PacketWaterfallProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const prevScanningRef = useRef(isScanning);

  // Auto-expand cleanly when a live scan starts; leave manual user toggle untouched afterward
  useEffect(() => {
    if (!prevScanningRef.current && isScanning) {
      setExpanded(true);
    }
    prevScanningRef.current = isScanning;
  }, [isScanning]);

  // Visible traces (exclude skipped RFC-invalid apex CNAME queries)
  const visibleTraces = useMemo(() => {
    const active = traces.filter((t) => t.status !== 'skipped');
    return active.sort((a, b) => {
      if (a.startedAtMs !== b.startedAtMs) return a.startedAtMs - b.startedAtMs;
      const hostCmp = a.host.localeCompare(b.host);
      if (hostCmp !== 0) return hostCmp;
      return (SOURCE_ORDER[a.source] ?? 9) - (SOURCE_ORDER[b.source] ?? 9);
    });
  }, [traces]);

  const metrics = useMemo(() => {
    let settledCount = 0;
    let googleCount = 0;
    let cfCount = 0;
    let cacheCount = 0;
    let hedgedCount = 0;
    let errorCount = 0;
    const okDurations: number[] = [];
    const failedHostSet = new Set<string>();
    let maxEndMs = 200;

    for (const t of visibleTraces) {
      const end = Math.max(t.endedAtMs, t.startedAtMs + t.durationMs);
      if (end > maxEndMs) maxEndMs = end;

      if (t.status === 'ok' || t.status === 'nxdomain') {
        settledCount += 1;
        if (t.durationMs > 0) okDurations.push(t.durationMs);
        if (t.resolver === 'cache' || t.winner === 'cache') {
          cacheCount += 1;
        } else if (t.resolver === 'cloudflare-dns.com' || t.winner === 'secondary') {
          cfCount += 1;
        } else {
          googleCount += 1;
        }
        if (t.hedged) hedgedCount += 1;
      } else if (t.status === 'error') {
        settledCount += 1;
        errorCount += 1;
        if (t.errorKind !== 'aborted' && t.source !== 'SUB') {
          failedHostSet.add(t.host);
        }
      }
    }

    if (results) {
      for (const res of results) {
        if (res.status === 'Inconclusive' || (res.failedSources && res.failedSources.length > 0)) {
          failedHostSet.add(res.normalizedHost || res.host);
        }
      }
    }

    return {
      total: visibleTraces.length,
      settledCount,
      googleCount,
      cfCount,
      cacheCount,
      hedgedCount,
      errorCount,
      medianMs: computeMedian(okDurations),
      failedHosts: Array.from(failedHostSet),
      timelineMaxMs: Math.max(200, maxEndMs * 1.04),
    };
  }, [visibleTraces, results]);

  const spotlightTrace = useMemo(() => {
    if (hoveredId) {
      const hit = visibleTraces.find((t) => t.id === hoveredId);
      if (hit) return hit;
    }
    for (let i = visibleTraces.length - 1; i >= 0; i--) {
      const t = visibleTraces[i];
      if (t.status === 'ok' || t.status === 'error' || t.status === 'hedged') {
        return t;
      }
    }
    return visibleTraces[0] ?? null;
  }, [visibleTraces, hoveredId]);

  if (visibleTraces.length === 0 && !isScanning) {
    return null;
  }

  const dotClass = isScanning
    ? 'is-warn'
    : metrics.errorCount > 0
      ? 'is-err'
      : isSnapshot
        ? 'is-neutral'
        : 'is-ok';

  return (
    <div className="obs-waterfall" aria-label="Live DoH packet waterfall">
      <div className="obs-waterfall-head">
        <div className="obs-waterfall-summary">
          <span className={`bts-status-dot ${dotClass}`} aria-hidden="true" />
          <span className="bts-truncate">
            <strong>
              {isScanning
                ? `Streaming ${metrics.settledCount}/${Math.max(metrics.total, 1)} packets`
                : `${metrics.settledCount}/${metrics.total} packets`}
            </strong>
            {metrics.medianMs > 0 ? ` · p50 ${metrics.medianMs} ms` : ''}
            {metrics.googleCount > 0 ? ` · ${metrics.googleCount} dns.google` : ''}
            {metrics.cfCount > 0 ? ` · ${metrics.cfCount} 1.1.1.1` : ''}
            {metrics.hedgedCount > 0 ? ` (${metrics.hedgedCount} hedged)` : ''}
            {metrics.cacheCount > 0 ? ` · ${metrics.cacheCount} cache` : ''}
            {metrics.errorCount > 0 ? ` · ${metrics.errorCount} err` : ''}
          </span>
        </div>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {isScanning && onStopScan && (
            <button
              type="button"
              className="bts-btn bts-btn-danger bts-btn-sm"
              onClick={onStopScan}
            >
              <Square size={11} aria-hidden="true" />
              <span>Stop Scan</span>
            </button>
          )}

          {!isScanning && metrics.failedHosts.length > 0 && onRetryFailed && (
            <button
              type="button"
              className="bts-btn bts-btn-signal bts-btn-sm"
              onClick={() => onRetryFailed(metrics.failedHosts)}
            >
              <RotateCcw size={12} aria-hidden="true" />
              <span>Retry {metrics.failedHosts.length} Failed</span>
            </button>
          )}

          <button
            type="button"
            className="bts-btn bts-btn-ghost bts-btn-sm"
            aria-expanded={expanded}
            aria-controls="obs-waterfall-rows"
            onClick={() => setExpanded((prev) => !prev)}
          >
            <span>{expanded ? 'Collapse Waterfall' : 'Inspect Waterfall'}</span>
            {expanded ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronUp size={13} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {spotlightTrace && (
        <div className="obs-waterfall-excerpt">
          <span className="bts-truncate">
            <span style={{ color: 'var(--bts-ink-primary)', fontWeight: 600 }}>
              {spotlightTrace.host}
            </span>{' '}
            <span style={{ color: SOURCE_TONE_COLOR[spotlightTrace.source] }}>
              {sourceDisplayLabel(spotlightTrace)}
            </span>{' '}
            <span>
              {spotlightTrace.resolver === 'cache'
                ? 'cache (<1 ms)'
                : spotlightTrace.hedged && spotlightTrace.winner === 'secondary'
                  ? `dns.google hedged to 1.1.1.1 (${spotlightTrace.durationMs} ms)`
                  : `${spotlightTrace.resolver} (${spotlightTrace.durationMs} ms)`}
            </span>
            {spotlightTrace.matchedVendorNames && spotlightTrace.matchedVendorNames.length > 0 && (
              <>
                {' · '}
                <span style={{ color: 'var(--bts-signal-bright)' }}>
                  {spotlightTrace.matchedVendorNames.slice(0, 4).join(', ')}
                  {spotlightTrace.matchedVendorNames.length > 4
                    ? ` +${spotlightTrace.matchedVendorNames.length - 4}`
                    : ''}
                </span>
              </>
            )}
            {spotlightTrace.status === 'error' && (
              <>
                {' · '}
                <span style={{ color: 'var(--bts-status-err)' }}>
                  {formatErrorTag(spotlightTrace)}
                </span>
              </>
            )}
          </span>

          <button
            type="button"
            className="bts-btn bts-btn-ghost bts-btn-sm"
            onClick={() => onSelectPacket(spotlightTrace.host, spotlightTrace.source)}
            style={{ flexShrink: 0 }}
          >
            Inspect {shortSourceLabel(spotlightTrace.source)}
          </button>
        </div>
      )}

      {expanded && (
        <div
          id="obs-waterfall-rows"
          className="obs-waterfall-body"
          role="list"
          aria-label="DNS-over-HTTPS packet timing waterfall"
        >
          {visibleTraces.map((trace) => {
            const startRatio = Math.max(0, Math.min(0.98, trace.startedAtMs / metrics.timelineMaxMs));
            const rawSpan = Math.max(trace.durationMs, trace.status === 'in_flight' ? 120 : 8);
            const scale = Math.max(0.018, Math.min(1 - startRatio, rawSpan / metrics.timelineMaxMs));
            const offsetPct = `${(startRatio * 100).toFixed(2)}%`;

            const isFailoverRecovery = trace.hedged && trace.winner === 'secondary';
            const hedgeLeadMs = Math.min(rawSpan * 0.65, 750);
            const primaryScale = isFailoverRecovery
              ? Math.max(0.015, Math.min(scale * 0.72, hedgeLeadMs / metrics.timelineMaxMs))
              : scale;
            const secondaryOffsetPct = isFailoverRecovery
              ? `${((startRatio + primaryScale) * 100).toFixed(2)}%`
              : offsetPct;
            const secondaryScale = isFailoverRecovery
              ? Math.max(0.016, scale - primaryScale)
              : scale;

            const barToneClass =
              trace.status === 'error'
                ? 'is-err'
                : trace.resolver === 'cache' || trace.winner === 'cache'
                  ? 'is-cache'
                  : trace.status === 'nxdomain'
                    ? 'is-loser'
                    : trace.winner === 'secondary' || trace.resolver === 'cloudflare-dns.com'
                      ? 'is-secondary'
                      : 'is-primary';

            const statusBadge = formatStatusLabel(trace);
            const titleText = isFailoverRecovery
              ? `${trace.host} ${sourceDisplayLabel(trace)}: primary dns.google hedged to cloudflare-dns.com (${trace.durationMs} ms)`
              : `${trace.host} ${sourceDisplayLabel(trace)}: ${trace.resolver} · ${trace.durationMs} ms · ${statusBadge.text}`;

            return (
              <button
                key={trace.id}
                type="button"
                role="listitem"
                className="obs-waterfall-row"
                title={titleText}
                onMouseEnter={() => setHoveredId(trace.id)}
                onFocus={() => setHoveredId(trace.id)}
                onClick={() => onSelectPacket(trace.host, trace.source)}
                style={{
                  width: '100%',
                  borderTop: 0,
                  borderLeft: 0,
                  borderRight: 0,
                  background: hoveredId === trace.id ? 'var(--bts-bg-hover)' : 'transparent',
                  textAlign: 'left',
                }}
              >
                <span className="bts-truncate" style={{ color: 'var(--bts-ink-primary)', fontWeight: 500 }}>
                  {trace.host}
                </span>
                <span style={{ color: SOURCE_TONE_COLOR[trace.source], fontWeight: trace.source === 'CAA' || trace.source === 'SUB' ? 600 : 400 }}>
                  {shortSourceLabel(trace.source)}
                </span>
                <span className="obs-waterfall-track" aria-hidden="true">
                  {isFailoverRecovery ? (
                    <>
                      <span
                        className="obs-waterfall-bar is-loser"
                        style={{
                          ['--wf-offset' as string]: offsetPct,
                          ['--wf-scale' as string]: primaryScale.toFixed(4),
                        }}
                      />
                      <span
                        className="obs-waterfall-bar is-secondary"
                        style={{
                          ['--wf-offset' as string]: secondaryOffsetPct,
                          ['--wf-scale' as string]: secondaryScale.toFixed(4),
                        }}
                      />
                    </>
                  ) : (
                    <span
                      className={`obs-waterfall-bar ${barToneClass}`}
                      style={{
                        ['--wf-offset' as string]: offsetPct,
                        ['--wf-scale' as string]: scale.toFixed(4),
                      }}
                    />
                  )}
                </span>
                <span className="obs-waterfall-ms">
                  {trace.resolver === 'cache' ? '<1 ms' : `${Math.round(trace.durationMs)} ms`}
                </span>
                <span className={`obs-waterfall-status ${statusBadge.tone}`}>
                  {statusBadge.text}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default PacketWaterfall;
