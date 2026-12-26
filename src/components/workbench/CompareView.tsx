import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Check, Copy, ImageDown } from 'lucide-react';
import type {
  DnsRecordType,
  DomainScanResult,
  StackComparison,
} from '../../engine/types';
import { getDetectedVendors } from '../../engine/domainSignals';
import { compareAccounts, pickDefaultComparePair } from '../../engine/stackCompare';
import { GlassSelect } from '../GlassSelect';
import { copyTextReliable, signedDelta } from './clipboard';

export interface CompareViewProps {
  compareCandidates: DomainScanResult[];
  results: Record<string, DomainScanResult>;
  comparePair: [string, string] | null;
  onComparePairChange: (pair: [string, string]) => void;
  onInspectHost: (host: string | null, recordType?: DnsRecordType | 'ALL') => void;
  onOpenBrief: (target?: DomainScanResult, comparison?: StackComparison) => void;
}

export function CompareView({
  compareCandidates,
  results,
  comparePair,
  onComparePairChange,
  onInspectHost,
  onOpenBrief,
}: CompareViewProps) {
  const [copiedMd, setCopiedMd] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const defaultPair = useMemo<[string, string] | null>(() => {
    const picked = pickDefaultComparePair(compareCandidates);
    if (!picked) return null;
    return [
      picked[0].normalizedHost || picked[0].host,
      picked[1].normalizedHost || picked[1].host,
    ];
  }, [compareCandidates]);

  const resolvedPair = useMemo<[string, string] | null>(() => {
    if (
      comparePair &&
      results[comparePair[0]] &&
      results[comparePair[1]] &&
      comparePair[0] !== comparePair[1]
    ) {
      return comparePair;
    }
    return defaultPair;
  }, [comparePair, results, defaultPair]);

  const comparison = useMemo<StackComparison | null>(() => {
    if (!resolvedPair) return null;
    const resA = results[resolvedPair[0]];
    const resB = results[resolvedPair[1]];
    if (!resA || !resB) return null;
    return compareAccounts(resA, resB);
  }, [resolvedPair, results]);

  const selectOptions = useMemo(
    () =>
      compareCandidates.map((res) => {
        const h = res.normalizedHost || res.host;
        const vendors = getDetectedVendors(res);
        return {
          value: h,
          label: h,
          meta: `${vendors.length} vendors · ${res.dmarcPolicy ?? 'No DMARC'}`,
        };
      }),
    [compareCandidates]
  );

  const handleCopyMarkdown = useCallback(async () => {
    if (!comparison) return;
    const ok = await copyTextReliable(comparison.markdown);
    if (ok) {
      setCopiedMd(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopiedMd(false), 1800);
    }
  }, [comparison]);

  if (!comparison || !resolvedPair) {
    return (
      <div style={{ padding: '24px' }}>
        <div className="bts-empty">
          <div style={{ fontWeight: 600 }}>
            Compare mode requires at least two scanned accounts
          </div>
          <div className="bts-muted" style={{ fontSize: '0.84rem' }}>
            Resolve two or more domains in the Observatory or CSV Studio to run a
            head-to-head stack diff and displacement analysis.
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="wb-compare-bar">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
            ACCOUNT A
          </span>
          <GlassSelect
            options={selectOptions}
            value={resolvedPair[0]}
            onChange={(val) => {
              if (val === resolvedPair[1]) {
                onComparePairChange([resolvedPair[1], resolvedPair[0]]);
              } else {
                onComparePairChange([val, resolvedPair[1]]);
              }
            }}
            ariaLabel="Select Account A for comparison"
            monoValue
          />
          <button
            type="button"
            className="bts-btn bts-btn-secondary bts-btn-sm"
            onClick={() => onComparePairChange([resolvedPair[1], resolvedPair[0]])}
            aria-label="Swap Account A and Account B"
          >
            <ArrowLeftRight size={13} aria-hidden="true" />
            Swap
          </button>
          <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
            ACCOUNT B
          </span>
          <GlassSelect
            options={selectOptions}
            value={resolvedPair[1]}
            onChange={(val) => {
              if (val === resolvedPair[0]) {
                onComparePairChange([resolvedPair[1], resolvedPair[0]]);
              } else {
                onComparePairChange([resolvedPair[0], val]);
              }
            }}
            ariaLabel="Select Account B for comparison"
            monoValue
          />
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <button
            type="button"
            className={`bts-btn bts-btn-secondary bts-btn-sm${copiedMd ? ' is-copied' : ''}`}
            onClick={() => void handleCopyMarkdown()}
          >
            {copiedMd ? (
              <>
                <Check size={13} aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy size={13} aria-hidden="true" />
                Copy Markdown
              </>
            )}
          </button>
          <button
            type="button"
            className="bts-btn bts-btn-signal bts-btn-sm"
            onClick={() => onOpenBrief(comparison.resultA, comparison)}
          >
            <ImageDown size={13} aria-hidden="true" />
            Export Compare Plate PNG
          </button>
        </div>
      </div>

      {/* Maturity Delta & Jaccard Overlap Bar */}
      <div className="wb-compare-delta">
        <div>
          <span className="wb-kpi-label">Stack Overlap (Jaccard)</span>
          <span className="wb-kpi-value">{comparison.jaccardPct}%</span>
          <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
            {comparison.shared.length} shared /{' '}
            {comparison.shared.length +
              comparison.uniqueA.length +
              comparison.uniqueB.length}{' '}
            combined
          </span>
        </div>

        <div>
          <span className="wb-kpi-label">AI Readiness Delta</span>
          <span className="wb-kpi-value">
            {comparison.maturityA.aiReadiness} vs {comparison.maturityB.aiReadiness}
          </span>
          <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
            A - B: {signedDelta(comparison.maturityDelta.aiReadiness)} pts
          </span>
        </div>

        <div>
          <span className="wb-kpi-label">Email Auth Delta</span>
          <span className="wb-kpi-value">
            {comparison.maturityA.emailAuthGrade} vs {comparison.maturityB.emailAuthGrade}
          </span>
          <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
            {comparison.maturityA.emailAuthScore} vs {comparison.maturityB.emailAuthScore}{' '}
            ({signedDelta(comparison.maturityDelta.emailAuthScore)})
          </span>
        </div>

        <div>
          <span className="wb-kpi-label">Security Depth Delta</span>
          <span className="wb-kpi-value">
            {comparison.maturityA.securityDepth} vs {comparison.maturityB.securityDepth}
          </span>
          <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
            A - B: {signedDelta(comparison.maturityDelta.securityDepth)} pts
          </span>
        </div>
      </div>

      {/* Flush 3-Column Hairline Split */}
      <div className="wb-compare-grid">
        <div className="wb-compare-col">
          <div className="wb-compare-col-head">
            <span className="bts-mono bts-truncate">Exclusive to {comparison.hostA}</span>
            <span className="bts-badge bts-badge-neutral">{comparison.uniqueA.length}</span>
          </div>
          <div className="wb-compare-col-body">
            {comparison.uniqueA.length === 0 ? (
              <span className="bts-subtle" style={{ fontSize: '0.8125rem' }}>
                No exclusive third-party vendors detected.
              </span>
            ) : (
              comparison.uniqueA.map((sig) => (
                <button
                  key={`a-${sig.name}`}
                  type="button"
                  className="wb-vendor-tick"
                  data-cat={sig.category === 'auth' ? undefined : sig.category}
                  style={{ justifyContent: 'space-between', width: '100%' }}
                  onClick={() =>
                    onInspectHost(comparison.hostA, sig.recordTypes[0] ?? 'ALL')
                  }
                >
                  <span>{sig.name}</span>
                  <span
                    className="bts-mono bts-subtle"
                    style={{ fontSize: '0.68rem', marginLeft: 'auto' }}
                  >
                    {sig.recordTypes.join('/')} · {sig.highestConfidence.toUpperCase()}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="wb-compare-col">
          <div className="wb-compare-col-head">
            <span>Shared Stack</span>
            <span className="bts-badge bts-badge-signal">{comparison.shared.length}</span>
          </div>
          <div className="wb-compare-col-body">
            {comparison.shared.length === 0 ? (
              <span className="bts-subtle" style={{ fontSize: '0.8125rem' }}>
                Zero overlapping third-party vendors detected.
              </span>
            ) : (
              comparison.shared.map((item) => (
                <button
                  key={`sh-${item.name}`}
                  type="button"
                  className="wb-vendor-tick"
                  data-cat={item.category}
                  style={{ justifyContent: 'space-between', width: '100%' }}
                  onClick={() =>
                    onInspectHost(comparison.hostA, item.signalA.recordTypes[0] ?? 'ALL')
                  }
                >
                  <span>{item.name}</span>
                  <span
                    className="bts-mono bts-subtle"
                    style={{ fontSize: '0.67rem', marginLeft: 'auto' }}
                  >
                    A:{item.signalA.recordTypes[0]} | B:{item.signalB.recordTypes[0]}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="wb-compare-col">
          <div className="wb-compare-col-head">
            <span className="bts-mono bts-truncate">Exclusive to {comparison.hostB}</span>
            <span className="bts-badge bts-badge-neutral">{comparison.uniqueB.length}</span>
          </div>
          <div className="wb-compare-col-body">
            {comparison.uniqueB.length === 0 ? (
              <span className="bts-subtle" style={{ fontSize: '0.8125rem' }}>
                No exclusive third-party vendors detected.
              </span>
            ) : (
              comparison.uniqueB.map((sig) => (
                <button
                  key={`b-${sig.name}`}
                  type="button"
                  className="wb-vendor-tick"
                  data-cat={sig.category === 'auth' ? undefined : sig.category}
                  style={{ justifyContent: 'space-between', width: '100%' }}
                  onClick={() =>
                    onInspectHost(comparison.hostB, sig.recordTypes[0] ?? 'ALL')
                  }
                >
                  <span>{sig.name}</span>
                  <span
                    className="bts-mono bts-subtle"
                    style={{ fontSize: '0.68rem', marginLeft: 'auto' }}
                  >
                    {sig.recordTypes.join('/')} · {sig.highestConfidence.toUpperCase()}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Deterministic Competitive Displacement Talking Points */}
      <div
        style={{
          borderTop: 'var(--bd)',
          background: 'var(--bts-bg-base)',
          padding: '14px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div
          className="bts-mono bts-muted"
          style={{ fontSize: '0.72rem', letterSpacing: '0.04em' }}
        >
          COMPETITIVE DISPLACEMENT TALKING POINTS
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {comparison.displacementAngles.map((item, idx) => (
            <div
              key={`${item.kind}-${idx}`}
              style={{
                padding: '10px 0',
                borderTop: idx > 0 ? 'var(--bds)' : 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div
                style={{
                  fontWeight: 600,
                  fontSize: '0.875rem',
                  color: 'var(--bts-ink-primary)',
                }}
              >
                {item.headline}
              </div>
              <div className="bts-mono bts-subtle" style={{ fontSize: '0.74rem' }}>
                {item.evidence}
              </div>
              <div style={{ fontSize: '0.8125rem', color: 'var(--bts-ink-secondary)' }}>
                {item.angle}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export default CompareView;
