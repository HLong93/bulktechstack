import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type {
  BatchRow,
  Category,
  DnsRecordType,
  DomainScanResult,
  DomainStatus,
  GroupedSignal,
} from '../../engine/types';
import { CATEGORY_META } from '../../engine/vendorCatalog';
import { getDetectedVendors } from '../../engine/domainSignals';

export interface MatrixViewProps {
  filteredRows: BatchRow[];
  results: Record<string, DomainScanResult>;
  deferredSet: Set<string>;
  currentCat: 'all' | Category;
  searchQuery: string;
  inspectedHost: string | null;
  onSetSearchQuery: (query: string) => void;
  onHostClick: (event: React.MouseEvent, host: string) => void;
  onInspectHost: (host: string | null, recordType?: DnsRecordType | 'ALL') => void;
}

interface MatrixHoverInfo {
  host: string;
  vendor: string;
  category: Category;
  status: DomainStatus;
  signal?: GroupedSignal;
}

const DEFAULT_MATRIX_PAGE_SIZE = 10;

export function MatrixView({
  filteredRows,
  results,
  deferredSet,
  currentCat,
  searchQuery,
  inspectedHost,
  onSetSearchQuery,
  onHostClick,
  onInspectHost,
}: MatrixViewProps) {
  const [matrixPage, setMatrixPage] = useState(0);
  const [matrixPageSize, setMatrixPageSize] = useState(DEFAULT_MATRIX_PAGE_SIZE);
  const [matrixHover, setMatrixHover] = useState<MatrixHoverInfo | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const matrixData = useMemo(() => {
    const uniqueVisibleHosts: string[] = [];
    const seen = new Set<string>();
    for (const row of filteredRows) {
      if (!row.host || row.isInvalid || deferredSet.has(row.host) || seen.has(row.host)) {
        continue;
      }
      if (results[row.host]) {
        seen.add(row.host);
        uniqueVisibleHosts.push(row.host);
      }
    }

    const vendorCounts = new Map<
      string,
      { name: string; category: Category; count: number }
    >();
    for (const host of uniqueVisibleHosts) {
      const res = results[host];
      if (!res) continue;
      for (const sig of getDetectedVendors(res)) {
        if (sig.category === 'auth') continue;
        if (currentCat !== 'all' && sig.category !== currentCat) continue;
        const prev = vendorCounts.get(sig.name);
        if (prev) {
          prev.count += 1;
        } else {
          vendorCounts.set(sig.name, {
            name: sig.name,
            category: sig.category,
            count: 1,
          });
        }
      }
    }

    const vendors = Array.from(vendorCounts.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      const rankDiff = CATEGORY_META[a.category].rank - CATEGORY_META[b.category].rank;
      return rankDiff !== 0 ? rankDiff : a.name.localeCompare(b.name);
    });

    return { hosts: uniqueVisibleHosts, vendors };
  }, [filteredRows, deferredSet, results, currentCat]);

  // Dynamically measure available container width so every page fits edge-to-edge with 0 column clipping
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const computePageSize = (width: number) => {
      if (width <= 0) return;
      const next = Math.max(4, Math.min(10, Math.floor((width - 210) / 118)));
      setMatrixPageSize((prev) => (prev === next ? prev : next));
    };

    computePageSize(el.getBoundingClientRect().width);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (entry) {
          computePageSize(entry.contentRect.width);
        }
      });
      observer.observe(el);
    }
    const onResize = () => computePageSize(el.getBoundingClientRect().width);
    window.addEventListener('resize', onResize);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [inspectedHost]);

  const matrixTotalPages = Math.max(
    1,
    Math.ceil(matrixData.vendors.length / matrixPageSize)
  );
  const clampedMatrixPage = Math.min(matrixPage, matrixTotalPages - 1);
  const matrixStartIdx = clampedMatrixPage * matrixPageSize;
  const matrixEndIdx = Math.min(
    matrixData.vendors.length,
    matrixStartIdx + matrixPageSize
  );
  const visibleMatrixVendors = useMemo(
    () => matrixData.vendors.slice(matrixStartIdx, matrixEndIdx),
    [matrixData.vendors, matrixStartIdx, matrixEndIdx]
  );

  useEffect(() => {
    setMatrixPage(0);
  }, [currentCat, searchQuery]);

  useEffect(() => {
    setMatrixPage((prev) => Math.min(prev, matrixTotalPages - 1));
  }, [matrixTotalPages]);

  return (
    <div ref={containerRef}>
      <div className="wb-matrix-bar">
        <div className="wb-matrix-legend">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span className="wb-matrix-glyph" data-level="3" aria-hidden="true" />
            High
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span className="wb-matrix-glyph" data-level="2" aria-hidden="true" />
            Medium
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span className="wb-matrix-glyph" data-level="1" aria-hidden="true" />
            Low
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span className="wb-matrix-glyph" data-level="0" aria-hidden="true" />
            None
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span className="wb-matrix-glyph" data-level="err" aria-hidden="true">
              !
            </span>
            Timeout
          </span>
        </div>

        {matrixData.vendors.length > 0 && (
          <div className="wb-matrix-pager">
            <span>
              Cols {matrixStartIdx + 1}–{matrixEndIdx} of{' '}
              {matrixData.vendors.length}
            </span>
            <button
              type="button"
              className="bts-btn bts-btn-secondary bts-btn-icon bts-btn-sm"
              disabled={clampedMatrixPage === 0}
              onClick={() => setMatrixPage((p) => Math.max(0, p - 1))}
              aria-label="Previous vendor columns"
            >
              <ChevronLeft size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="bts-btn bts-btn-secondary bts-btn-icon bts-btn-sm"
              disabled={clampedMatrixPage >= matrixTotalPages - 1}
              onClick={() =>
                setMatrixPage((p) => Math.min(matrixTotalPages - 1, p + 1))
              }
              aria-label="Next vendor columns"
            >
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Quiet hover readout bar */}
      <div
        style={{
          padding: '7px 16px',
          borderBottom: 'var(--bds)',
          background: 'var(--bts-bg-void)',
          fontSize: '0.75rem',
          color: 'var(--bts-ink-secondary)',
          minHeight: '32px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
        }}
      >
        {matrixHover ? (
          <>
            <span className="bts-mono" style={{ color: 'var(--bts-ink-primary)' }}>
              {matrixHover.host}
            </span>
            <span className="bts-badge" data-cat={matrixHover.category}>
              {matrixHover.vendor}
            </span>
            {matrixHover.status === 'Inconclusive' ? (
              <span style={{ color: 'var(--bts-status-err)' }}>
                Inconclusive (DNS timeout) — click to retry or inspect
              </span>
            ) : matrixHover.signal ? (
              <span className="bts-mono bts-truncate bts-subtle">
                {matrixHover.signal.recordTypes.join('/')} ·{' '}
                {matrixHover.signal.highestConfidence.toUpperCase()} ·{' '}
                {matrixHover.signal.bestExcerpt}
              </span>
            ) : (
              <span className="bts-subtle">
                No public DNS signature for {matrixHover.vendor}
              </span>
            )}
          </>
        ) : (
          <span className="bts-subtle">
            Hover or focus any matrix cell to preview DNS proof; click a cell to open
            the Forensic Inspector Rail.
          </span>
        )}
      </div>

      {matrixData.hosts.length === 0 || visibleMatrixVendors.length === 0 ? (
        <div style={{ padding: '24px' }}>
          <div className="bts-empty">
            <div style={{ fontWeight: 600 }}>No matrix cells to display</div>
            <div className="bts-muted" style={{ fontSize: '0.84rem' }}>
              Run a live DNS scan or clear category/search filters to populate the
              confidence matrix.
            </div>
          </div>
        </div>
      ) : (
        <div className="wb-matrix-wrap">
          <table className="wb-matrix-table">
            <thead>
              <tr>
                <th className="wb-matrix-sticky">ACCOUNT</th>
                {visibleMatrixVendors.map((vendor) => (
                  <th key={vendor.name}>
                    <button
                      type="button"
                      className="wb-matrix-th-btn"
                      onClick={() => onSetSearchQuery(vendor.name)}
                      title={`Filter workbench to ${vendor.name} (${vendor.count} accounts)`}
                    >
                      <span
                        className="bts-cat-dot"
                        data-cat={vendor.category}
                        aria-hidden="true"
                      />
                      <span>{vendor.name}</span>
                      <span className="bts-mono bts-subtle">({vendor.count})</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrixData.hosts.map((host) => {
                const res = results[host];
                const vendorMap = new Map(
                  (res ? getDetectedVendors(res) : []).map((v) => [v.name, v])
                );
                const isTimeout = res?.status === 'Inconclusive';

                return (
                  <tr key={host}>
                    <td className="wb-matrix-sticky">
                      <button
                        type="button"
                        className="wb-host-btn"
                        onClick={(e) => onHostClick(e, host)}
                      >
                        {host}
                      </button>
                    </td>
                    {visibleMatrixVendors.map((vendor) => {
                      const sig = vendorMap.get(vendor.name);
                      const level: '0' | '1' | '2' | '3' | 'err' = isTimeout
                        ? 'err'
                        : !sig
                          ? '0'
                          : sig.highestConfidence === 'high'
                            ? '3'
                            : sig.highestConfidence === 'medium'
                              ? '2'
                              : '1';

                      const ariaLabel = isTimeout
                        ? `${host}, ${vendor.name}: inconclusive DNS timeout`
                        : sig
                          ? `${host}, ${vendor.name}: ${sig.highestConfidence} confidence via ${sig.recordTypes.join(' and ')}`
                          : `${host}, ${vendor.name}: not detected`;

                      return (
                        <td key={`${host}:${vendor.name}`}>
                          <button
                            type="button"
                            className="wb-matrix-btn"
                            aria-label={ariaLabel}
                            onMouseEnter={() =>
                              setMatrixHover({
                                host,
                                vendor: vendor.name,
                                category: vendor.category,
                                status: res?.status ?? 'No signal',
                                signal: sig,
                              })
                            }
                            onFocus={() =>
                              setMatrixHover({
                                host,
                                vendor: vendor.name,
                                category: vendor.category,
                                status: res?.status ?? 'No signal',
                                signal: sig,
                              })
                            }
                            onClick={() =>
                              onInspectHost(host, sig?.recordTypes[0] ?? 'ALL')
                            }
                          >
                            <span
                              className="wb-matrix-glyph"
                              data-level={level}
                              aria-hidden="true"
                            >
                              {level === 'err' ? '!' : null}
                            </span>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default MatrixView;
