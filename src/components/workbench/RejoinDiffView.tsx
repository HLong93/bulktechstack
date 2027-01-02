import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useOffer } from '../../analytics/funnel';
import { useBilling } from '../../billing';
import { FREE_ROWS } from '../../credits';
import { canShowPackUpgrade } from '../../engine/packCopy';
import type {
  BatchRow,
  DnsRecordType,
  DomainScanResult,
  ParsedSheet,
} from '../../engine/types';
import { getDetectedVendors } from '../../engine/domainSignals';
import { formatUtcDate, resolveRowStatus, statusBadgeInfo } from './clipboard';

export interface RejoinDiffViewProps {
  filteredRows: BatchRow[];
  results: Record<string, DomainScanResult>;
  sheet: ParsedSheet;
  scannedCount: number;
  deferredSet: Set<string>;
  isScanning: boolean;
  hasAnyResults: boolean;
  extraCsvHeaders: string[];
  inspectedHost: string | null;
  onInspectHost: (host: string | null, recordType?: DnsRecordType | 'ALL') => void;
  onRetryFailed?: (failedHosts: string[]) => void;
  onViewPack?: () => void;
  onScanNextSlice?: () => void;
  onPreviewSample120?: () => void;
  onNavigate?: (path: string) => void;
}

interface RejoinBridgeGeometry {
  width: number;
  height: number;
  links: Array<{
    key: string;
    host: string;
    isDup: boolean;
    isErr: boolean;
    inY: number;
    outY: number;
    primaryY: number;
  }>;
}

export function RejoinDiffView({
  filteredRows,
  results,
  sheet,
  scannedCount,
  deferredSet,
  isScanning,
  hasAnyResults,
  extraCsvHeaders,
  inspectedHost,
  onInspectHost,
  onRetryFailed,
  onViewPack,
  onScanNextSlice,
  onPreviewSample120,
  onNavigate,
}: RejoinDiffViewProps) {
  const billing = useBilling();
  const [dismissedBridge, setDismissedBridge] = useState(false);
  const [activeDiffHost, setActiveDiffHost] = useState<string | null>(null);
  const rejoinGridRef = useRef<HTMLDivElement | null>(null);
  const rejoinBridgeRef = useRef<HTMLDivElement | null>(null);
  const rejoinInRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const rejoinOutRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [bridgeGeom, setBridgeGeom] = useState<RejoinBridgeGeometry>({
    width: 104,
    height: 0,
    links: [],
  });

  const uniqueHostsCount = Math.max(sheet.uniqueHosts.length, scannedCount + deferredSet.size);
  const showRejoinBridge =
    !dismissedBridge &&
    (deferredSet.size > 0 || sheet.uniqueHosts.length > FREE_ROWS) &&
    canShowPackUpgrade(billing);
  const freeRounds = Math.ceil(uniqueHostsCount / FREE_ROWS);
  const resweepOffer = useOffer('watchlist_resweep', showRejoinBridge);

  const handleOpenPricing = useCallback(() => {
    resweepOffer.funnel.bridgeCta('watchlist_resweep', 'buy_cta_click');
    if (onViewPack) {
      onViewPack();
    } else if (onNavigate) {
      onNavigate('/pricing/#csv-pack');
    } else if (typeof window !== 'undefined') {
      window.location.assign('/pricing/#csv-pack');
    }
  }, [onNavigate, onViewPack, resweepOffer.funnel]);

  const handleFreeContinue = useCallback(() => {
    resweepOffer.funnel.bridgeCta('watchlist_resweep', 'free_continue');
    if (deferredSet.size > 0 && onScanNextSlice) {
      onScanNextSlice();
    } else {
      setDismissedBridge(true);
    }
  }, [deferredSet.size, onScanNextSlice, resweepOffer.funnel]);

  const handleSampleLinkClick = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return;
      }
      if (onPreviewSample120) {
        event.preventDefault();
        onPreviewSample120();
      } else if (onNavigate) {
        event.preventDefault();
        onNavigate('/csv-tech-stack-checker/?demo=agency-120');
      }
    },
    [onNavigate, onPreviewSample120]
  );

  useEffect(() => {
    const gridEl = rejoinGridRef.current;
    const bridgeEl = rejoinBridgeRef.current;
    if (!gridEl || !bridgeEl) return;

    const measure = () => {
      const bridgeRect = bridgeEl.getBoundingClientRect();
      if (bridgeRect.width <= 0 || bridgeRect.height <= 0) return;

      const primaryYByHost = new Map<string, number>();
      const measuredLinks: RejoinBridgeGeometry['links'] = [];

      filteredRows.forEach((row, idx) => {
        const inEl = rejoinInRefs.current[idx];
        const outEl = rejoinOutRefs.current[idx];
        if (!inEl || !outEl) return;
        const inRect = inEl.getBoundingClientRect();
        const outRect = outEl.getBoundingClientRect();
        const inY = inRect.top + inRect.height / 2 - bridgeRect.top;
        const outY = outRect.top + outRect.height / 2 - bridgeRect.top;
        if (row.host && !row.isInvalid && !primaryYByHost.has(row.host)) {
          primaryYByHost.set(row.host, inY);
        }
        const res = row.host ? results[row.host] : undefined;
        const isErr = row.isInvalid || res?.status === 'Inconclusive';
        measuredLinks.push({
          key: `link-${row.rowNumber}-${idx}`,
          host: row.host,
          isDup: row.isDuplicate,
          isErr,
          inY,
          outY,
          primaryY:
            row.host && primaryYByHost.has(row.host)
              ? primaryYByHost.get(row.host)!
              : inY,
        });
      });

      setBridgeGeom({
        width: Math.max(60, Math.round(bridgeRect.width)),
        height: Math.max(120, Math.round(bridgeRect.height)),
        links: measuredLinks,
      });
    };

    measure();
    const rafId = window.requestAnimationFrame(measure);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => measure());
      observer.observe(gridEl);
    }
    window.addEventListener('resize', measure);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [filteredRows, results, inspectedHost]);

  return (
    <>
      <div className="wb-rejoin-head">
        <div>
          <strong>{filteredRows.length}</strong> input{' '}
          {filteredRows.length === 1 ? 'row' : 'rows'} rejoined 1:1 from{' '}
          <strong>{scannedCount}</strong> resolved DoH{' '}
          {scannedCount === 1 ? 'lookup' : 'lookups'}
          {sheet.duplicateRows > 0
            ? ` · ${sheet.duplicateRows} duplicate ${sheet.duplicateRows === 1 ? 'row' : 'rows'} deduplicated`
            : ''}
          {sheet.invalidRows > 0 ? ` · ${sheet.invalidRows} invalid preserved` : ''}
        </div>
        <span className="bts-mono bts-subtle" style={{ fontSize: '0.72rem' }}>
          Original row order & custom CRM columns untouched
        </span>
      </div>

      {/* >10 Target Accounts Snapshot Comparison $29 Re-Sweep Bridge */}
      {showRejoinBridge && (
        <aside
          ref={resweepOffer.offer}
          className="wb-resweep-bridge"
          data-testid="rejoin-resweep-bridge"
          aria-label="Scale snapshot comparison re-sweep with CSV Pack"
        >
          <span className="wb-resweep-bridge-kicker">
            SCALE RE-SWEEP · <span className="bts-num">{uniqueHostsCount}</span> TARGET ACCOUNTS
          </span>
          <p className="wb-resweep-bridge-lead">
            Comparing <strong className="bts-num">{uniqueHostsCount}</strong> target accounts across
            snapshots? Free re-sweeps 10 at a time (<span className="bts-num">{freeRounds}</span>{' '}
            {freeRounds === 1 ? 'round' : 'rounds'}). Re-sweep up to 250 accounts in 1 click with
            CSV Pack — $29 once (5 batches, never expire).
          </p>
          <div className="wb-resweep-bridge-actions">
            <button
              ref={resweepOffer.action}
              type="button"
              className="bts-btn bts-btn-primary bts-btn-sm"
              onClick={handleOpenPricing}
            >
              Review CSV Pack — $29 once (5 × 250 domains)
            </button>
            <button
              type="button"
              className="bts-btn bts-btn-secondary bts-btn-sm"
              disabled={isScanning}
              onClick={handleFreeContinue}
            >
              Re-sweep next 10 free
            </button>
            <a
              href="/csv-tech-stack-checker/?demo=agency-120"
              onClick={handleSampleLinkClick}
              className="bts-btn bts-btn-ghost bts-btn-sm"
            >
              Preview 120-row sample
            </a>
          </div>
          <div className="wb-resweep-trust">
            <span>
              $29 USD before tax · 5 × 250 unique domains · No subscription · Never expires.
            </span>
            <span>After confirmation, open CSV Studio and re-sweep in 1 run.</span>
            <span>Watchlist &amp; CRM IDs stay in this browser. Zero server storage.</span>
          </div>
        </aside>
      )}

      {filteredRows.length === 0 ? (
        <div style={{ padding: '24px' }}>
          <div className="bts-empty">
            <div style={{ fontWeight: 600 }}>No rows to rejoin</div>
            <div className="bts-muted" style={{ fontSize: '0.84rem' }}>
              Clear active filters or load a CSV/domain batch.
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop 3-Column Dynamic Rejoin Grid */}
          <div
            ref={rejoinGridRef}
            className="wb-rejoin-grid"
            onMouseLeave={() => setActiveDiffHost(null)}
          >
            {/* Left: Input CSV Rows */}
            <div className="wb-rejoin-col">
              {filteredRows.map((row, idx) => {
                const isActive = Boolean(row.host) && activeDiffHost === row.host;
                const res = row.host ? results[row.host] : undefined;
                const rowStatus = resolveRowStatus(
                  row,
                  res,
                  deferredSet,
                  isScanning,
                  hasAnyResults
                );
                const isErr = row.isInvalid || rowStatus === 'Inconclusive';

                return (
                  <button
                    key={`in-${row.rowNumber}-${idx}`}
                    ref={(el) => {
                      rejoinInRefs.current[idx] = el;
                    }}
                    type="button"
                    className={`wb-rejoin-row${isActive ? ' is-active' : ''}${row.isDuplicate ? ' is-dup' : ''}${isErr ? ' is-err' : ''}`}
                    onMouseEnter={() => setActiveDiffHost(row.host || null)}
                    onFocus={() => setActiveDiffHost(row.host || null)}
                    onClick={() => {
                      if (res && row.host && !row.isInvalid) {
                        onInspectHost(row.host, 'ALL');
                      }
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        width: '100%',
                      }}
                    >
                      <span
                        className="bts-mono bts-truncate"
                        style={{
                          fontWeight: 600,
                          fontSize: '0.8125rem',
                          color: 'var(--bts-ink-primary)',
                        }}
                      >
                        #{row.rowNumber} {row.rawDomain}
                      </span>
                      {row.isDuplicate && (
                        <span className="bts-badge bts-badge-warn">1x DoH reuse</span>
                      )}
                      {row.isInvalid && (
                        <span className="bts-badge bts-badge-err">Invalid</span>
                      )}
                    </div>
                    <div
                      className="bts-mono bts-subtle bts-truncate"
                      style={{ fontSize: '0.7rem', width: '100%' }}
                    >
                      {extraCsvHeaders.length > 0
                        ? extraCsvHeaders
                            .map((h) =>
                              row.extraColumns[h]
                                ? `${h}: ${row.extraColumns[h]}`
                                : null
                            )
                            .filter(Boolean)
                            .join(' · ') || row.host || 'No valid host'
                        : row.host || 'Invalid hostname'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Center: Measured ResizeObserver Bezier Bridge */}
            <div ref={rejoinBridgeRef} className="wb-rejoin-bridge">
              {bridgeGeom.height > 0 && (
                <svg
                  width={bridgeGeom.width}
                  height={bridgeGeom.height}
                  viewBox={`0 0 ${bridgeGeom.width} ${bridgeGeom.height}`}
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    overflow: 'visible',
                  }}
                >
                  {bridgeGeom.links.map((link) => {
                    const w = bridgeGeom.width;
                    const active = Boolean(link.host) && activeDiffHost === link.host;
                    const stroke = link.isErr
                      ? 'var(--bts-status-err-dot)'
                      : active
                        ? 'var(--bts-signal)'
                        : link.isDup
                          ? 'var(--bts-cat-crm)'
                          : 'var(--bts-border-strong)';
                    const strokeWidth = active ? 2 : 1.25;
                    const midX = w * 0.5;
                    const d = link.isDup
                      ? `M 0 ${link.inY} C ${w * 0.3} ${link.inY}, ${w * 0.3} ${link.primaryY}, ${midX} ${link.primaryY} C ${w * 0.7} ${link.primaryY}, ${w * 0.7} ${link.outY}, ${w} ${link.outY}`
                      : `M 0 ${link.inY} C ${midX} ${link.inY}, ${midX} ${link.outY}, ${w} ${link.outY}`;

                    return (
                      <g key={link.key}>
                        <path
                          d={d}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={strokeWidth}
                          strokeDasharray={
                            link.isDup ? '4 3' : link.isErr ? '2 3' : undefined
                          }
                        />
                        <circle
                          cx={midX}
                          cy={link.isDup ? link.primaryY : (link.inY + link.outY) / 2}
                          r={active ? 3.5 : 2.5}
                          fill={stroke}
                        />
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>

            {/* Right: Enriched Output Rows */}
            <div className="wb-rejoin-col">
              {filteredRows.map((row, idx) => {
                const res = row.host ? results[row.host] : undefined;
                const rowStatus = resolveRowStatus(
                  row,
                  res,
                  deferredSet,
                  isScanning,
                  hasAnyResults
                );
                const vendors = res ? getDetectedVendors(res) : [];
                const isActive = Boolean(row.host) && activeDiffHost === row.host;
                const isErr = row.isInvalid || rowStatus === 'Inconclusive';

                return (
                  <button
                    key={`out-${row.rowNumber}-${idx}`}
                    ref={(el) => {
                      rejoinOutRefs.current[idx] = el;
                    }}
                    type="button"
                    className={`wb-rejoin-row${isActive ? ' is-active' : ''}${row.isDuplicate ? ' is-dup' : ''}${isErr ? ' is-err' : ''}`}
                    onMouseEnter={() => setActiveDiffHost(row.host || null)}
                    onFocus={() => setActiveDiffHost(row.host || null)}
                    onClick={() => {
                      if (res && row.host && !row.isInvalid) {
                        onInspectHost(row.host, 'ALL');
                      }
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        width: '100%',
                      }}
                    >
                      {rowStatus === 'Invalid' ? (
                        <span className="bts-badge bts-badge-err">
                          Invalid row preserved
                        </span>
                      ) : rowStatus === 'Deferred' ? (
                        <span className="bts-badge bts-badge-warn">
                          Deferred (10-host slice)
                        </span>
                      ) : rowStatus === 'Inconclusive' ? (
                        <span className="bts-badge bts-badge-err">
                          Inconclusive (DNS timeout)
                        </span>
                      ) : rowStatus === 'Domain not found' ? (
                        <span className="bts-badge bts-badge-neutral">
                          Domain not found (NXDOMAIN)
                        </span>
                      ) : rowStatus === 'No signal' ? (
                        <span className="bts-badge bts-badge-neutral">
                          No signal (verified clean)
                        </span>
                      ) : rowStatus === 'Resolving' ? (
                        <span className="bts-badge bts-badge-signal">
                          Resolving live DoH...
                        </span>
                      ) : (
                        <div className="wb-stack-list">
                          {vendors.slice(0, 3).map((sig) => (
                            <span
                              key={sig.name}
                              className="wb-vendor-tick"
                              data-cat={sig.category === 'auth' ? undefined : sig.category}
                            >
                              {sig.name}
                            </span>
                          ))}
                          {vendors.length > 3 && (
                            <span className="bts-badge bts-badge-neutral">
                              +{vendors.length - 3} more
                            </span>
                          )}
                          {rowStatus === 'Partial match' && (
                            <span className="bts-badge bts-badge-warn">
                              Partial ({res?.failedSources.length ?? 1} failed)
                            </span>
                          )}
                        </div>
                      )}

                      {res && rowStatus !== 'Inconclusive' && rowStatus !== 'Deferred' && (
                        <span
                          className="bts-mono bts-subtle"
                          style={{ fontSize: '0.67rem', flexShrink: 0 }}
                        >
                          {formatUtcDate(res.checkedUtc)}
                        </span>
                      )}
                    </div>

                    {res &&
                      rowStatus !== 'Inconclusive' &&
                      rowStatus !== 'Deferred' &&
                      rowStatus !== 'Invalid' && (
                        <div
                          className="bts-mono bts-subtle"
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '6px',
                            fontSize: '0.69rem',
                          }}
                        >
                          <span>
                            {res.dmarcPolicy ? `DMARC ${res.dmarcPolicy}` : 'No DMARC'}
                          </span>
                          <span>{res.hasSpf ? 'SPF present' : 'No SPF'}</span>
                          <span>
                            {row.isDuplicate
                              ? 'Shared timestamp from 1x DoH lookup'
                              : `${res.latencyMs} ms`}
                          </span>
                        </div>
                      )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile Paired Cards (<= 900px) */}
          <div className="wb-rejoin-mobile-pair">
            {filteredRows.map((row, idx) => {
              const res = row.host ? results[row.host] : undefined;
              const rowStatus = resolveRowStatus(
                row,
                res,
                deferredSet,
                isScanning,
                hasAnyResults
              );
              const vendors = res ? getDetectedVendors(res) : [];
              const badge = statusBadgeInfo(rowStatus, res?.failedSources.length ?? 0);

              return (
                <div key={`rmob-${row.rowNumber}-${idx}`} className="wb-mobile-card">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <span
                      className="bts-mono"
                      style={{ fontWeight: 600, color: 'var(--bts-ink-primary)' }}
                    >
                      Row #{row.rowNumber} · {row.rawDomain}
                    </span>
                    <span className={badge.className}>{badge.label}</span>
                  </div>

                  {extraCsvHeaders.length > 0 && (
                    <div className="bts-mono bts-subtle" style={{ fontSize: '0.72rem' }}>
                      {extraCsvHeaders
                        .map((h) =>
                          row.extraColumns[h] ? `${h}: ${row.extraColumns[h]}` : null
                        )
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}

                  {row.isDuplicate && (
                    <div>
                      <span className="bts-badge bts-badge-warn">
                        Deduplicated · reuses 1x DoH lookup
                      </span>
                    </div>
                  )}

                  {rowStatus === 'Inconclusive' ? (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '0.78rem',
                          color: 'var(--bts-status-err)',
                        }}
                      >
                        Inconclusive (DNS timeout) — never labeled No signal.
                      </span>
                      {onRetryFailed && row.host && (
                        <button
                          type="button"
                          className="bts-btn bts-btn-danger bts-btn-sm"
                          onClick={() => onRetryFailed([row.host])}
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  ) : vendors.length > 0 ? (
                    <div className="wb-stack-list">
                      {vendors.slice(0, 4).map((sig) => (
                        <button
                          key={sig.name}
                          type="button"
                          className="wb-vendor-tick"
                          data-cat={sig.category === 'auth' ? undefined : sig.category}
                          onClick={() =>
                            onInspectHost(row.host, sig.recordTypes[0] ?? 'ALL')
                          }
                        >
                          {sig.name}
                        </button>
                      ))}
                      {vendors.length > 4 && (
                        <span className="bts-badge bts-badge-neutral">
                          +{vendors.length - 4} more
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="bts-subtle" style={{ fontSize: '0.78rem' }}>
                      {rowStatus === 'Invalid'
                        ? 'Invalid hostname syntax preserved in output CSV.'
                        : rowStatus === 'Deferred'
                          ? 'Deferred outside active 10-host slice.'
                          : rowStatus === 'Domain not found'
                            ? 'Domain not found (NXDOMAIN).'
                            : 'No signal (verified clean).'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

export default RejoinDiffView;
