import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Download,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  BatchRow,
  DnsRecordType,
  DomainScanResult,
  WatchlistDriftEvent,
  WatchlistDriftKind,
  WatchlistState,
} from '../../engine/types';
import {
  dmarcPillClass,
  formatUtcDateTime,
  spfBadgeClass,
  spfStatusLabel,
  triggerJsonDownload,
} from './clipboard';

export interface WatchlistViewProps {
  watchlistState: WatchlistState;
  rows: BatchRow[];
  results: Record<string, DomainScanResult>;
  isScanning: boolean;
  inspectedHost: string | null;
  onInspectHost: (host: string | null, recordType?: DnsRecordType | 'ALL') => void;
  onPinHosts: (hosts: string[]) => void;
  onRemoveHost: (host: string) => void;
  onResweepWatchlist?: (hosts: string[]) => void;
  onAcknowledgeDrift: (eventId?: string) => void;
}

function driftEventMeta(kind: WatchlistDriftKind): {
  rowClass: string;
  badgeClass: string;
  label: string;
} {
  switch (kind) {
    case 'Added':
      return {
        rowClass: 'wb-drift-event is-added',
        badgeClass: 'wb-watchlist-badge is-added',
        label: 'Added',
      };
    case 'Pending Absence 1/2':
      return {
        rowClass: 'wb-drift-event is-pending',
        badgeClass: 'wb-watchlist-badge is-pending',
        label: '1/2 Pending Absence',
      };
    case 'Confirmed Removed':
      return {
        rowClass: 'wb-drift-event is-removed',
        badgeClass: 'wb-watchlist-badge is-removed',
        label: 'Confirmed Removed',
      };
    case 'Auth Changed':
      return {
        rowClass: 'wb-drift-event is-auth',
        badgeClass: 'wb-watchlist-badge is-auth',
        label: 'Auth Changed',
      };
  }
}

export function WatchlistView({
  watchlistState,
  rows,
  results,
  isScanning,
  inspectedHost,
  onInspectHost,
  onPinHosts,
  onRemoveHost,
  onResweepWatchlist,
  onAcknowledgeDrift,
}: WatchlistViewProps) {
  const [exportedFlag, setExportedFlag] = useState(false);
  const timerRef = useRef<number | null>(null);

  const { entries, events } = watchlistState;

  const unacknowledgedCount = useMemo(
    () => events.filter((e) => !e.acknowledged).length,
    [events]
  );

  // Eligible hosts currently loaded in the workbench for 1-click empty-state pinning
  const pinnableCurrentHosts = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const row of rows) {
      if (!row.host || row.isInvalid || seen.has(row.host)) continue;
      const res = results[row.host];
      if (res && res.status !== 'Deferred' && res.status !== 'Invalid') {
        seen.add(row.host);
        list.push(row.host);
      }
    }
    return list;
  }, [rows, results]);

  const handleExportJson = useCallback(() => {
    const payload = JSON.stringify(
      {
        schema: 'bulktechstack-watchlist-v3',
        exportedUtc: formatUtcDateTime(new Date().toISOString()),
        ...watchlistState,
      },
      null,
      2
    );
    triggerJsonDownload(payload, 'bulktechstack-watchlist.json');
    setExportedFlag(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setExportedFlag(false), 1800);
  }, [watchlistState]);

  const watchedHosts = useMemo(() => entries.map((e) => e.host), [entries]);

  return (
    <div className="wb-watchlist-panel">
      {/* Header Controls */}
      <div className="wb-watchlist-head">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '8px 12px',
          }}
        >
          <span
            className="bts-mono"
            style={{
              fontWeight: 600,
              fontSize: '0.8125rem',
              color: 'var(--bts-ink-primary)',
            }}
          >
            WATCHLIST ({entries.length})
          </span>
          <span className="wb-watchlist-badge is-auth">
            <ShieldCheck size={12} aria-hidden="true" />
            2-Check Anti-Flake Guard
          </span>
          {unacknowledgedCount > 0 && (
            <span className="wb-watchlist-badge is-pending">
              {unacknowledgedCount} unread drift{' '}
              {unacknowledgedCount === 1 ? 'event' : 'events'}
            </span>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          {onResweepWatchlist && (
            <button
              type="button"
              className="bts-btn bts-btn-signal bts-btn-sm"
              disabled={isScanning || watchedHosts.length === 0}
              onClick={() => onResweepWatchlist(watchedHosts)}
            >
              <RefreshCw size={13} aria-hidden="true" />
              Re-Sweep Watchlist Live
            </button>
          )}
          <button
            type="button"
            className={`bts-btn bts-btn-secondary bts-btn-sm${exportedFlag ? ' is-copied' : ''}`}
            disabled={entries.length === 0 && events.length === 0}
            onClick={handleExportJson}
          >
            {exportedFlag ? (
              <>
                <Check size={13} aria-hidden="true" />
                Exported
              </>
            ) : (
              <>
                <Download size={13} aria-hidden="true" />
                Export Watchlist JSON
              </>
            )}
          </button>
        </div>
      </div>

      {/* Anti-Flake Protocol Explanation Strip */}
      <div
        style={{
          padding: '8px 18px',
          borderBottom: 'var(--bds)',
          background: 'var(--bts-bg-elevated)',
          fontSize: '0.78rem',
          color: 'var(--bts-ink-secondary)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <span>
          A single resolver timeout or transient miss never triggers false vendor churn.
          Missing signals enter <strong>1/2 Pending Absence</strong> first and only promote
          to <strong>Confirmed Removed</strong> after 2 consecutive valid DNS sweeps.
        </span>
        <span className="bts-mono bts-subtle" style={{ fontSize: '0.7rem' }}>
          Browser-local storage · Zero server sync
        </span>
      </div>

      {entries.length === 0 ? (
        <div style={{ padding: '24px' }}>
          <div className="bts-empty">
            <Star size={20} style={{ color: 'var(--bts-ink-muted)' }} aria-hidden="true" />
            <div style={{ fontWeight: 600 }}>No accounts pinned to Watchlist yet</div>
            <div
              className="bts-muted"
              style={{ fontSize: '0.84rem', maxWidth: '52ch' }}
            >
              Star any account row in the Ledger to monitor vendor additions, confirmed
              removals, and DMARC/SPF shifts across live re-sweeps with 2-check anti-flake
              protection.
            </div>
            {pinnableCurrentHosts.length > 0 && (
              <button
                type="button"
                className="bts-btn bts-btn-primary bts-btn-sm"
                onClick={() => onPinHosts(pinnableCurrentHosts.slice(0, 5))}
              >
                <Star size={13} aria-hidden="true" />
                Pin current {Math.min(5, pinnableCurrentHosts.length)}{' '}
                {Math.min(5, pinnableCurrentHosts.length) === 1 ? 'account' : 'accounts'}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="wb-watchlist-grid">
          {/* Left Column: Pinned Accounts */}
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <div
              className="bts-mono bts-muted"
              style={{
                padding: '8px 16px',
                borderBottom: 'var(--bds)',
                background: 'var(--bts-bg-base)',
                fontSize: '0.69rem',
                letterSpacing: '0.04em',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span>PINNED ACCOUNTS ({entries.length})</span>
              <span>TRACKED VENDORS & POSTURE</span>
            </div>

            {entries.map((entry) => {
              const vendorList = Object.values(entry.vendors);
              const activeCount = vendorList.filter((v) => v.state === 'active').length;
              const pendingCount = vendorList.filter(
                (v) => v.state === 'pending-absence'
              ).length;
              const removedCount = vendorList.filter(
                (v) => v.state === 'confirmed-removed'
              ).length;
              const hasInspectable = Boolean(results[entry.host] ?? entry.latestResult);
              const isSelected = inspectedHost === entry.host;
              const checkedLabel =
                entry.lastCheckedLabel || formatUtcDateTime(entry.lastCheckedUtc);

              return (
                <div
                  key={entry.host}
                  className="wb-watchlist-row"
                  style={
                    isSelected
                      ? { background: 'var(--bts-bg-active)' }
                      : undefined
                  }
                >
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      minWidth: 0,
                      flex: '1 1 220px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      {hasInspectable ? (
                        <button
                          type="button"
                          className="wb-host-btn"
                          onClick={() =>
                            onInspectHost(isSelected ? null : entry.host, 'ALL')
                          }
                        >
                          {entry.host}
                        </button>
                      ) : (
                        <span
                          className="bts-mono"
                          style={{
                            fontWeight: 600,
                            color: 'var(--bts-ink-primary)',
                          }}
                        >
                          {entry.host}
                        </span>
                      )}
                      <span className={dmarcPillClass(entry.dmarcPolicy)}>
                        {entry.dmarcPolicy ?? 'no DMARC'}
                      </span>
                      <span className={spfBadgeClass(entry.spfStatus)}>
                        SPF {spfStatusLabel(entry.spfStatus)}
                      </span>
                    </div>

                    <div
                      className="bts-mono bts-subtle"
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '6px 10px',
                        fontSize: '0.7rem',
                      }}
                    >
                      <span>Last sweep: {checkedLabel}</span>
                      <span>{activeCount} active</span>
                      {pendingCount > 0 && (
                        <span className="wb-watchlist-badge is-pending">
                          {pendingCount} pending 1/2
                        </span>
                      )}
                      {removedCount > 0 && (
                        <span className="wb-watchlist-badge is-removed">
                          {removedCount} confirmed removed
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      flexShrink: 0,
                    }}
                  >
                    {onResweepWatchlist && (
                      <button
                        type="button"
                        className="bts-btn bts-btn-ghost bts-btn-sm"
                        disabled={isScanning}
                        onClick={() => onResweepWatchlist([entry.host])}
                        title={`Re-sweep ${entry.host} live`}
                      >
                        <RefreshCw size={12} aria-hidden="true" />
                        Sweep
                      </button>
                    )}
                    {hasInspectable && (
                      <button
                        type="button"
                        className={`wb-inspect-btn${isSelected ? ' is-active' : ''}`}
                        onClick={() =>
                          onInspectHost(isSelected ? null : entry.host, 'ALL')
                        }
                      >
                        {isSelected ? 'Active' : 'Inspect'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="bts-btn bts-btn-ghost bts-btn-icon bts-btn-sm"
                      aria-label={`Remove ${entry.host} from Watchlist`}
                      title="Unpin from Watchlist"
                      onClick={() => onRemoveHost(entry.host)}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Column: Anti-Flake Drift Timeline */}
          <div className="wb-drift-timeline wb-watchlist-events">
            <div
              className="bts-mono bts-muted"
              style={{
                padding: '8px 14px',
                borderBottom: 'var(--bds)',
                background: 'var(--bts-bg-elevated)',
                fontSize: '0.69rem',
                letterSpacing: '0.04em',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
              }}
            >
              <span>ANTI-FLAKE DRIFT TIMELINE ({events.length})</span>
              {unacknowledgedCount > 0 && (
                <button
                  type="button"
                  className="bts-btn bts-btn-ghost bts-btn-sm"
                  onClick={() => onAcknowledgeDrift()}
                >
                  <CheckCheck size={12} aria-hidden="true" />
                  Mark all read
                </button>
              )}
            </div>

            {events.length === 0 ? (
              <div
                className="bts-muted"
                style={{
                  padding: '20px 16px',
                  fontSize: '0.8125rem',
                  lineHeight: 1.55,
                }}
              >
                No drift events recorded yet. Run <strong>Re-Sweep Watchlist Live</strong>{' '}
                to compare current public DNS records against pinned baselines. Single
                resolver timeouts are automatically suppressed.
              </div>
            ) : (
              events.map((evt: WatchlistDriftEvent) => {
                const meta = driftEventMeta(evt.kind);
                const whenLabel =
                  evt.detectedDateLabel || formatUtcDateTime(evt.detectedUtc);
                return (
                  <div
                    key={evt.id}
                    className={meta.rowClass}
                    style={evt.acknowledged ? { opacity: 0.72 } : undefined}
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '6px',
                      }}
                    >
                      <div
                        style={{
                          display: 'inline-flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <span className={meta.badgeClass}>{meta.label}</span>
                        <span
                          className="bts-mono"
                          style={{
                            fontWeight: 600,
                            color: 'var(--bts-ink-primary)',
                            fontSize: '0.78rem',
                          }}
                        >
                          {evt.host}
                        </span>
                        {evt.vendorName && (
                          <span className="bts-badge bts-badge-neutral">
                            {evt.vendorName}
                          </span>
                        )}
                      </div>
                      <span
                        className="bts-mono bts-subtle"
                        style={{ fontSize: '0.68rem' }}
                      >
                        {whenLabel}
                      </span>
                    </div>

                    <div>{evt.summary}</div>

                    {(evt.before || evt.after) && (
                      <div
                        className="bts-mono bts-subtle"
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '4px 10px',
                          fontSize: '0.69rem',
                        }}
                      >
                        {evt.before && <span>Before: {evt.before}</span>}
                        {evt.after && <span>After: {evt.after}</span>}
                      </div>
                    )}

                    {!evt.acknowledged && (
                      <div style={{ marginTop: '2px' }}>
                        <button
                          type="button"
                          className="bts-btn bts-btn-ghost bts-btn-sm"
                          onClick={() => onAcknowledgeDrift(evt.id)}
                        >
                          <Check size={12} aria-hidden="true" />
                          Acknowledge
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default WatchlistView;
