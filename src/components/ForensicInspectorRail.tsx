import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  FileText,
  GitCompareArrows,
  ImageDown,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  Category,
  DnsRecordType,
  DomainScanResult,
  DomainStatus,
  OutreachPersona,
  RawSignal,
  SignalConfidence,
} from '../engine/types';
import { CATEGORY_META } from '../engine/vendorCatalog';
import { getDetectedVendors, getOwnBrandSignals } from '../engine/domainSignals';
import { computeMaturityScorecard } from '../engine/maturityScoring';
import {
  formatHumanUtcDateTime,
  generateOutreachDossier,
} from '../engine/outreachTemplates';

export interface ForensicInspectorRailProps {
  result: DomainScanResult;
  activeRecordType?: DnsRecordType | 'ALL';
  onRecordTypeChange?: (recordType: DnsRecordType | 'ALL') => void;
  onClose: () => void;
  onOpenBrief: (target: DomainScanResult) => void;
  onRetryHost?: (host: string) => void;
  onCompareHost?: (host: string) => void;
  isBusy?: boolean;
  /** Optional preserved CSV metadata columns for this host. */
  extraColumns?: Record<string, string>;
}

type PacketTab = 'ALL' | DnsRecordType;
type MaturityPillar = 'ai' | 'emailAuth' | 'security';

const PACKET_TABS: ReadonlyArray<{ id: PacketTab; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'TXT', label: 'TXT' },
  { id: 'MX', label: 'MX' },
  { id: 'NS', label: 'NS' },
  { id: 'CNAME', label: 'CNAME' },
  { id: '_dmarc TXT', label: '_dmarc' },
];

const PERSONA_TABS: ReadonlyArray<{ id: OutreachPersona; label: string }> = [
  { id: 'engineering', label: 'VP Engineering' },
  { id: 'revops', label: 'RevOps' },
  { id: 'security', label: 'Security' },
];

function fallbackCopy(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

async function copyTextReliable(text: string): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackCopy(text));
  }
  return fallbackCopy(text);
}

function statusBadgeMeta(
  status: DomainStatus,
  failedCount: number
): { label: string; className: string } {
  switch (status) {
    case 'Match':
      return { label: 'Match', className: 'bts-badge bts-badge-ok' };
    case 'Partial match':
      return {
        label:
          failedCount > 0
            ? `Partial match (${failedCount} failed)`
            : 'Partial match',
        className: 'bts-badge bts-badge-warn',
      };
    case 'No signal':
      return { label: 'No signal', className: 'bts-badge bts-badge-neutral' };
    case 'Inconclusive':
      return {
        label: 'Inconclusive (Timeout)',
        className: 'bts-badge bts-badge-err',
      };
    case 'Domain not found':
      return {
        label: 'Domain not found',
        className: 'bts-badge bts-badge-neutral',
      };
    case 'Deferred':
      return {
        label: 'Deferred (10-host slice)',
        className: 'bts-badge bts-badge-warn',
      };
    case 'Invalid':
      return { label: 'Invalid', className: 'bts-badge bts-badge-err' };
  }
}

function confBadgeClass(confidence: SignalConfidence): string {
  if (confidence === 'high') return 'wb-conf-badge wb-conf-high';
  if (confidence === 'medium') return 'wb-conf-badge wb-conf-medium';
  return 'wb-conf-badge wb-conf-low';
}

function dmarcPillClass(policy: DomainScanResult['dmarcPolicy']): string {
  if (policy === 'p=reject') return 'wb-auth-pill is-reject';
  if (policy === 'p=quarantine') return 'wb-auth-pill is-quarantine';
  return 'wb-auth-pill is-none';
}

function isPacketHighlightedByPillar(
  sig: RawSignal,
  pillar: MaturityPillar | null,
  matchedVendors: Set<string>,
  matchedExcerpts: Set<string>,
  includeDmarc: boolean,
  includeSpf: boolean
): boolean {
  if (!pillar) return false;
  if (matchedExcerpts.has(sig.excerpt)) return true;
  if (matchedVendors.has(sig.name)) return true;
  if (includeDmarc && sig.type === '_dmarc TXT') return true;
  if (includeSpf && sig.name === 'SPF') return true;
  return false;
}

export function ForensicInspectorRail({
  result,
  activeRecordType,
  onRecordTypeChange,
  onClose,
  onOpenBrief,
  onRetryHost,
  onCompareHost,
  isBusy = false,
  extraColumns,
}: ForensicInspectorRailProps) {
  const host = result.normalizedHost || result.host;
  const railId = useId();
  const [internalTab, setInternalTab] = useState<PacketTab>(activeRecordType ?? 'ALL');
  const [packetQuery, setPacketQuery] = useState('');
  const [activePillar, setActivePillar] = useState<MaturityPillar | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const packetTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const personaTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const copyTimerRef = useRef<number | null>(null);

  const scorecard = useMemo(() => computeMaturityScorecard(result), [result]);
  const dossier = useMemo(() => generateOutreachDossier(result), [result]);
  const detectedVendors = useMemo(() => getDetectedVendors(result), [result]);
  const ownBrandSignals = useMemo(() => getOwnBrandSignals(result), [result]);

  const [selectedPersona, setSelectedPersona] = useState<OutreachPersona>(
    dossier.defaultPersona
  );

  // Sync controlled record type tab when updated from PacketWaterfall or TopologyCanvas
  useEffect(() => {
    if (activeRecordType) {
      setInternalTab(activeRecordType);
    }
  }, [activeRecordType]);

  // Reset per-host local state when switching inspected account
  useEffect(() => {
    setActivePillar(null);
    setPacketQuery('');
    setSelectedPersona(dossier.defaultPersona);
    if (!activeRecordType) {
      setInternalTab('ALL');
    }
  }, [host, dossier.defaultPersona, activeRecordType]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const currentTab: PacketTab = activeRecordType ?? internalTab;

  const setRecordTab = useCallback(
    (tab: PacketTab) => {
      setInternalTab(tab);
      onRecordTypeChange?.(tab);
    },
    [onRecordTypeChange]
  );

  const triggerCopy = useCallback(async (key: string, value: string) => {
    const ok = await copyTextReliable(value);
    if (ok) {
      setCopiedKey(key);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    }
  }, []);

  // Third-party + policy raw packets (own-brand tokens shown in dedicated muted sub-block)
  const inspectablePackets = useMemo(() => {
    const thirdParty = result.rawSignals.filter((sig) => !sig.isOwnBrand);
    return [...thirdParty].sort((a, b) => {
      const selfDiff = Number(Boolean(a.isSelfVerification)) - Number(Boolean(b.isSelfVerification));
      if (selfDiff !== 0) return selfDiff;
      const confOrder: Record<SignalConfidence, number> = { high: 0, medium: 1, low: 2 };
      return confOrder[a.confidence] - confOrder[b.confidence];
    });
  }, [result.rawSignals]);

  const tabCounts = useMemo(() => {
    const counts: Record<PacketTab, number> = {
      ALL: inspectablePackets.length,
      TXT: 0,
      MX: 0,
      NS: 0,
      CNAME: 0,
      '_dmarc TXT': 0,
    };
    for (const sig of inspectablePackets) {
      counts[sig.type] = (counts[sig.type] ?? 0) + 1;
    }
    return counts;
  }, [inspectablePackets]);

  const activePillarProofs = useMemo(() => {
    if (!activePillar) return [];
    return scorecard.proofItems.filter((item) => item.pillar === activePillar);
  }, [activePillar, scorecard.proofItems]);

  const highlightLookup = useMemo(() => {
    const matchedVendors = new Set<string>();
    const matchedExcerpts = new Set<string>();
    let includeDmarc = false;
    let includeSpf = false;

    for (const proof of activePillarProofs) {
      if (!proof.matched) continue;
      if (proof.vendorName) matchedVendors.add(proof.vendorName);
      if (proof.excerpt) matchedExcerpts.add(proof.excerpt);
      if (proof.recordType === '_dmarc TXT' || proof.id.includes('dmarc')) {
        includeDmarc = true;
      }
      if (proof.id.includes('spf')) {
        includeSpf = true;
      }
    }

    return { matchedVendors, matchedExcerpts, includeDmarc, includeSpf };
  }, [activePillarProofs]);

  const filteredPackets = useMemo(() => {
    const needle = packetQuery.trim().toLowerCase();
    return inspectablePackets.filter((sig) => {
      if (currentTab !== 'ALL' && sig.type !== currentTab) return false;
      if (!needle) return true;
      return (
        sig.name.toLowerCase().includes(needle) ||
        sig.type.toLowerCase().includes(needle) ||
        sig.excerpt.toLowerCase().includes(needle)
      );
    });
  }, [inspectablePackets, currentTab, packetQuery]);

  const handleTogglePillar = useCallback(
    (pillar: MaturityPillar) => {
      setActivePillar((prev) => {
        const next = prev === pillar ? null : pillar;
        if (next && currentTab !== 'ALL') {
          setRecordTab('ALL');
        }
        return next;
      });
    },
    [currentTab, setRecordTab]
  );

  const handlePacketTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    let nextIdx = idx;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % PACKET_TABS.length;
    else if (event.key === 'ArrowLeft')
      nextIdx = (idx - 1 + PACKET_TABS.length) % PACKET_TABS.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = PACKET_TABS.length - 1;
    else return;

    event.preventDefault();
    const target = PACKET_TABS[nextIdx];
    setRecordTab(target.id);
    packetTabRefs.current[nextIdx]?.focus();
  };

  const handlePersonaTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    let nextIdx = idx;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % PERSONA_TABS.length;
    else if (event.key === 'ArrowLeft')
      nextIdx = (idx - 1 + PERSONA_TABS.length) % PERSONA_TABS.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = PERSONA_TABS.length - 1;
    else return;

    event.preventDefault();
    const target = PERSONA_TABS[nextIdx];
    setSelectedPersona(target.id);
    personaTabRefs.current[nextIdx]?.focus();
  };

  const badge = statusBadgeMeta(result.status, result.failedSources.length);
  const activeVariant = dossier.variants[selectedPersona] ?? dossier.variants.engineering;
  const hasFailures =
    result.status === 'Inconclusive' || result.failedSources.length > 0;
  const checkedLabel = formatHumanUtcDateTime(result.checkedUtc);
  const extraEntries = useMemo(
    () =>
      Object.entries(extraColumns ?? {}).filter(([, val]) => val.trim().length > 0),
    [extraColumns]
  );

  return (
    <>
      <div
        className="wb-inspector-backdrop"
        aria-hidden="true"
        onClick={onClose}
      />
      <aside
        className="wb-inspector-rail"
        aria-label={`Forensic DNS dossier for ${host}`}
      >
        {/* Header */}
        <div className="wb-inspector-head">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div
                className="bts-mono bts-subtle"
                style={{ fontSize: '0.69rem', letterSpacing: '0.04em' }}
              >
                FORENSIC DOSSIER
              </div>
              <h3
                className="bts-mono bts-truncate"
                style={{
                  margin: '2px 0 0',
                  fontSize: '1.05rem',
                  fontWeight: 600,
                  color: 'var(--bts-ink-primary)',
                }}
                title={host}
              >
                {host}
              </h3>
            </div>
            <button
              type="button"
              className="bts-btn bts-btn-ghost bts-btn-icon bts-btn-sm"
              onClick={onClose}
              aria-label="Close forensic inspector"
              title="Close (Esc)"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span className={badge.className}>{badge.label}</span>
            <span className={dmarcPillClass(result.dmarcPolicy)}>
              {result.dmarcPolicy ? `DMARC ${result.dmarcPolicy}` : 'No DMARC'}
            </span>
            <span className="wb-auth-pill">
              {result.hasSpf ? 'SPF present' : 'No SPF'}
            </span>
            <span className="bts-badge bts-badge-neutral">
              {detectedVendors.length} third-party
            </span>
            {result.isSnapshot && (
              <span className="bts-badge bts-badge-warn">Snapshot</span>
            )}
          </div>

          <div
            className="bts-mono bts-subtle"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '6px 12px',
              fontSize: '0.72rem',
            }}
          >
            <span>{checkedLabel}</span>
            <span>
              {result.status === 'Inconclusive'
                ? 'Resolver timeout'
                : `${result.latencyMs} ms`}
            </span>
            <span>
              {result.fromCache
                ? 'cache (TTL)'
                : result.resolverUsed === 'none'
                  ? 'no resolver response'
                  : result.resolverUsed}
            </span>
          </div>

          {extraEntries.length > 0 && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '5px',
                paddingTop: '4px',
              }}
            >
              {extraEntries.slice(0, 5).map(([k, v]) => (
                <span key={k} className="bts-badge bts-badge-neutral">
                  <span className="bts-subtle">{k}:</span> {v}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Executive Maturity Scorecards Strip */}
        <div
          className="wb-inspector-scores"
          role="group"
          aria-label="Executive maturity scorecards"
        >
          <div>
            <button
              type="button"
              onClick={() => handleTogglePillar('ai')}
              aria-pressed={activePillar === 'ai'}
              style={{
                width: '100%',
                border: 0,
                padding: 0,
                background: 'transparent',
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
              title="Highlight matching AI Readiness DNS proof records"
            >
              <span
                className="bts-mono"
                style={{
                  fontSize: '0.69rem',
                  color:
                    activePillar === 'ai'
                      ? 'var(--bts-signal-bright)'
                      : 'var(--bts-ink-muted)',
                }}
              >
                AI Readiness
              </span>
              <span
                className="bts-display bts-num"
                style={{ fontSize: '1.15rem', color: 'var(--bts-ink-primary)' }}
              >
                {scorecard.aiReadiness}
                <small
                  className="bts-mono bts-subtle"
                  style={{ fontSize: '0.69rem', marginLeft: '2px' }}
                >
                  /100
                </small>
              </span>
              <div className="wb-maturity-bar" style={{ width: '100%' }}>
                <div
                  className="wb-maturity-fill"
                  data-cat="ai"
                  style={
                    { '--score': scorecard.aiReadiness / 100 } as React.CSSProperties
                  }
                />
              </div>
              <span className="bts-subtle" style={{ fontSize: '0.7rem' }}>
                {scorecard.aiTier}
              </span>
            </button>
          </div>

          <div>
            <button
              type="button"
              onClick={() => handleTogglePillar('emailAuth')}
              aria-pressed={activePillar === 'emailAuth'}
              style={{
                width: '100%',
                border: 0,
                padding: 0,
                background: 'transparent',
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
              title="Highlight matching Email Auth DNS proof records"
            >
              <span
                className="bts-mono"
                style={{
                  fontSize: '0.69rem',
                  color:
                    activePillar === 'emailAuth'
                      ? 'var(--bts-signal-bright)'
                      : 'var(--bts-ink-muted)',
                }}
              >
                Email Auth
              </span>
              <span
                className="bts-display bts-num"
                style={{ fontSize: '1.15rem', color: 'var(--bts-ink-primary)' }}
              >
                {scorecard.emailAuthGrade}
                <small
                  className="bts-mono bts-subtle"
                  style={{ fontSize: '0.69rem', marginLeft: '4px' }}
                >
                  {scorecard.emailAuthScore}
                </small>
              </span>
              <div className="wb-maturity-bar" style={{ width: '100%' }}>
                <div
                  className="wb-maturity-fill"
                  style={
                    {
                      '--score': scorecard.emailAuthScore / 100,
                    } as React.CSSProperties
                  }
                />
              </div>
              <span className="bts-subtle" style={{ fontSize: '0.7rem' }}>
                {result.dmarcPolicy ?? 'No DMARC'}
              </span>
            </button>
          </div>

          <div>
            <button
              type="button"
              onClick={() => handleTogglePillar('security')}
              aria-pressed={activePillar === 'security'}
              style={{
                width: '100%',
                border: 0,
                padding: 0,
                background: 'transparent',
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
              title="Highlight matching Security Depth DNS proof records"
            >
              <span
                className="bts-mono"
                style={{
                  fontSize: '0.69rem',
                  color:
                    activePillar === 'security'
                      ? 'var(--bts-signal-bright)'
                      : 'var(--bts-ink-muted)',
                }}
              >
                Security Depth
              </span>
              <span
                className="bts-display bts-num"
                style={{ fontSize: '1.15rem', color: 'var(--bts-ink-primary)' }}
              >
                {scorecard.securityDepth}
                <small
                  className="bts-mono bts-subtle"
                  style={{ fontSize: '0.69rem', marginLeft: '2px' }}
                >
                  /100
                </small>
              </span>
              <div className="wb-maturity-bar" style={{ width: '100%' }}>
                <div
                  className="wb-maturity-fill"
                  data-cat="security"
                  style={
                    {
                      '--score': scorecard.securityDepth / 100,
                    } as React.CSSProperties
                  }
                />
              </div>
              <span className="bts-subtle" style={{ fontSize: '0.7rem' }}>
                {scorecard.securityTier}
              </span>
            </button>
          </div>
        </div>

        {/* Scrollable Inspector Body */}
        <div className="wb-inspector-body">
          {/* Timeout / Failed Source Banner */}
          {hasFailures && (
            <div
              className={
                result.status === 'Inconclusive'
                  ? 'bts-alert bts-alert-error'
                  : 'bts-alert bts-alert-warn'
              }
              role="alert"
            >
              <AlertTriangle
                size={15}
                style={{ flexShrink: 0, marginTop: '2px' }}
                aria-hidden="true"
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>
                  {result.status === 'Inconclusive'
                    ? 'DNS timeout — inconclusive lookup'
                    : `Partial lookup (${result.failedSources.length} record source failed)`}
                </div>
                <div style={{ fontSize: '0.78rem', marginTop: '2px' }}>
                  Failed sources: {result.failedSources.join(', ') || 'All DoH sources'}.
                  Never treated as zero stack.
                </div>
              </div>
              {onRetryHost && (
                <button
                  type="button"
                  className="bts-btn bts-btn-danger bts-btn-sm"
                  disabled={isBusy}
                  onClick={() => onRetryHost(host)}
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  Retry
                </button>
              )}
            </div>
          )}

          {/* Active Maturity Pillar Proof Breakdown */}
          {activePillar && (
            <div className="wb-dossier-block">
              <div className="wb-dossier-head">
                <span>
                  {activePillar === 'ai'
                    ? 'AI READINESS PROOF BREAKDOWN'
                    : activePillar === 'emailAuth'
                      ? 'EMAIL AUTH PROOF BREAKDOWN'
                      : 'SECURITY DEPTH PROOF BREAKDOWN'}
                </span>
                <button
                  type="button"
                  className="bts-btn bts-btn-ghost bts-btn-sm"
                  onClick={() => setActivePillar(null)}
                >
                  Clear
                </button>
              </div>
              <div
                style={{
                  padding: '8px 11px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  fontSize: '0.78rem',
                }}
              >
                {activePillarProofs.map((proof) => (
                  <div
                    key={proof.id}
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      justifyContent: 'space-between',
                      gap: '10px',
                      color: proof.matched
                        ? 'var(--bts-ink-primary)'
                        : 'var(--bts-ink-subtle)',
                    }}
                  >
                    <span>{proof.label}</span>
                    <span
                      className="bts-mono bts-num"
                      style={{
                        flexShrink: 0,
                        color: proof.matched
                          ? 'var(--bts-status-ok)'
                          : 'var(--bts-ink-subtle)',
                      }}
                    >
                      +{proof.points}/{proof.maxPoints}
                    </span>
                  </div>
                ))}
                {activePillar === 'ai' && (
                  <div
                    className="bts-subtle"
                    style={{
                      fontSize: '0.72rem',
                      paddingTop: '4px',
                      borderTop: 'var(--bds)',
                    }}
                  >
                    Reflects apex DNS corporate verifications only; personal credit-card AI seats remain invisible.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Raw Wire Packet Inspector */}
          <section aria-labelledby={`${railId}-packets`}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                marginBottom: '8px',
              }}
            >
              <h4
                id={`${railId}-packets`}
                className="bts-mono bts-muted"
                style={{ margin: 0, fontSize: '0.72rem', letterSpacing: '0.04em' }}
              >
                WIRE EVIDENCE ({inspectablePackets.length})
              </h4>
              {activePillar && (
                <span className="bts-badge bts-badge-signal">
                  Proofs highlighted
                </span>
              )}
            </div>

            <div
              className="wb-packet-tabs wb-inspector-tabs-sticky"
              role="tablist"
              aria-label="Filter DNS records by type"
              style={{ marginBottom: '8px' }}
            >
              {PACKET_TABS.map((tab, idx) => {
                const selected = currentTab === tab.id;
                const count = tabCounts[tab.id] ?? 0;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      packetTabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`${railId}-pkt-tab-${idx}`}
                    aria-selected={selected}
                    aria-controls={`${railId}-pkt-panel`}
                    tabIndex={selected ? 0 : -1}
                    className={`bts-chip${selected ? ' is-active' : ''}`}
                    onClick={() => setRecordTab(tab.id)}
                    onKeyDown={(e) => handlePacketTabKeyDown(e, idx)}
                  >
                    <span>{tab.label}</span>
                    <span className="bts-mono bts-subtle">{count}</span>
                  </button>
                );
              })}
            </div>

            {inspectablePackets.length > 4 && (
              <div className="bts-input-wrap" style={{ marginBottom: '8px' }}>
                <span className="bts-input-icon" aria-hidden="true">
                  <Search size={13} />
                </span>
                <input
                  type="text"
                  className="bts-input has-icon has-clear"
                  placeholder={`Filter ${inspectablePackets.length} DNS records...`}
                  value={packetQuery}
                  onChange={(e) => setPacketQuery(e.target.value)}
                  aria-label="Filter DNS wire records"
                />
                {packetQuery && (
                  <button
                    type="button"
                    className="bts-input-clear"
                    onClick={() => setPacketQuery('')}
                    aria-label="Clear record filter"
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            <div
              id={`${railId}-pkt-panel`}
              role="tabpanel"
              className="wb-packet-list"
            >
              {filteredPackets.length === 0 ? (
                <div
                  className="bts-muted"
                  style={{ padding: '16px 12px', fontSize: '0.8125rem' }}
                >
                  {result.status === 'Inconclusive'
                    ? 'No records received before resolver timeout. Use Retry to re-query live DoH.'
                    : result.status === 'Domain not found'
                      ? 'Authoritative resolvers returned NXDOMAIN for this hostname.'
                      : 'No DNS records matched the active filter.'}
                </div>
              ) : (
                filteredPackets.map((sig, idx) => {
                  const copyId = `pkt-${idx}-${sig.type}-${sig.name}`;
                  const isCopied = copiedKey === copyId;
                  const highlighted = isPacketHighlightedByPillar(
                    sig,
                    activePillar,
                    highlightLookup.matchedVendors,
                    highlightLookup.matchedExcerpts,
                    highlightLookup.includeDmarc,
                    highlightLookup.includeSpf
                  );
                  const catAttr: Category | undefined =
                    sig.category === 'auth' ? undefined : sig.category;

                  return (
                    <div
                      key={`${sig.name}-${sig.type}-${idx}`}
                      className={`wb-packet-item${highlighted ? ' is-highlighted' : ''}`}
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
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: '5px',
                            minWidth: 0,
                          }}
                        >
                          <span
                            style={{
                              fontWeight: 600,
                              fontSize: '0.8125rem',
                              color: 'var(--bts-ink-primary)',
                            }}
                          >
                            {sig.name}
                          </span>
                          {catAttr ? (
                            <span className="bts-badge" data-cat={catAttr}>
                              {CATEGORY_META[catAttr].shortLabel}
                            </span>
                          ) : (
                            <span className="bts-badge bts-badge-signal">
                              Policy
                            </span>
                          )}
                          <span className="bts-badge bts-badge-neutral bts-mono">
                            {sig.type}
                          </span>
                          <span className={confBadgeClass(sig.confidence)}>
                            {sig.confidence.toUpperCase()}
                          </span>
                          {sig.isSelfVerification && (
                            <span className="bts-badge bts-badge-neutral">
                              Ownership
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          className={`bts-btn bts-btn-ghost bts-btn-sm${isCopied ? ' is-copied' : ''}`}
                          onClick={() => void triggerCopy(copyId, sig.excerpt)}
                        >
                          {isCopied ? (
                            <>
                              <Check size={12} aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy size={12} aria-hidden="true" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                      <code className="wb-wire-code">{sig.excerpt}</code>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Transparent Muted Own-Brand Tokens Sub-Block */}
          {ownBrandSignals.length > 0 && (
            <section
              className="wb-dossier-block"
              aria-label="Own brand verification tokens"
              style={{ opacity: 0.88 }}
            >
              <div className="wb-dossier-head">
                <span>OWN BRAND TOKENS ({ownBrandSignals.length})</span>
                <span className="bts-subtle">Excluded from buyer counts</span>
              </div>
              <div
                style={{
                  padding: '9px 11px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div className="bts-subtle" style={{ fontSize: '0.75rem' }}>
                  Self-domain verification tokens published by {host} for its own product.
                  Omitted from third-party vendor counts, topology hubs, and maturity scores.
                </div>
                {ownBrandSignals.map((sig) => (
                  <div
                    key={`own-${sig.name}`}
                    style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                      }}
                    >
                      <span className="bts-badge bts-badge-neutral">
                        {sig.name} (Own Brand · {sig.recordTypes.join('/')})
                      </span>
                    </div>
                    <code className="wb-wire-code">{sig.bestExcerpt}</code>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3-Persona Outreach Composer */}
          <section aria-labelledby={`${railId}-outreach`}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                marginBottom: '6px',
              }}
            >
              <h4
                id={`${railId}-outreach`}
                className="bts-mono bts-muted"
                style={{ margin: 0, fontSize: '0.72rem', letterSpacing: '0.04em' }}
              >
                OUTREACH COMPOSER
              </h4>
              <span className="bts-subtle" style={{ fontSize: '0.72rem' }}>
                Evidence-grounded
              </span>
            </div>

            <div
              className="bts-tabs"
              role="tablist"
              aria-label="Buyer persona outreach variants"
              style={{ marginBottom: '10px' }}
            >
              {PERSONA_TABS.map((tab, idx) => {
                const selected = selectedPersona === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      personaTabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`${railId}-persona-tab-${tab.id}`}
                    aria-selected={selected}
                    aria-controls={`${railId}-persona-panel`}
                    tabIndex={selected ? 0 : -1}
                    className={`bts-tab${selected ? ' is-active' : ''}`}
                    onClick={() => setSelectedPersona(tab.id)}
                    onKeyDown={(e) => handlePersonaTabKeyDown(e, idx)}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div
              id={`${railId}-persona-panel`}
              role="tabpanel"
              aria-labelledby={`${railId}-persona-tab-${selectedPersona}`}
              style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
            >
              <div className="wb-persona-grid">
                <div>
                  <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
                    BUYER PERSONA
                  </span>
                  <span
                    style={{
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      color: 'var(--bts-ink-primary)',
                    }}
                  >
                    {activeVariant.targetTitle}
                  </span>
                </div>
                <div>
                  <span className="bts-mono bts-subtle" style={{ fontSize: '0.69rem' }}>
                    ANCHOR SIGNALS
                  </span>
                  <span
                    style={{
                      fontSize: '0.8125rem',
                      color: 'var(--bts-ink-secondary)',
                    }}
                  >
                    {activeVariant.anchorSignals.length > 0
                      ? activeVariant.anchorSignals.join(', ')
                      : dossier.secondaryPersona}
                  </span>
                </div>
              </div>

              <div className="wb-dossier-block">
                <div className="wb-dossier-head">
                  <span>CRM RESEARCH NOTE</span>
                  <button
                    type="button"
                    className={`bts-btn bts-btn-ghost bts-btn-sm${copiedKey === 'crm-note' ? ' is-copied' : ''}`}
                    onClick={() => void triggerCopy('crm-note', dossier.crmNote)}
                  >
                    {copiedKey === 'crm-note' ? (
                      <>
                        <Check size={12} aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy size={12} aria-hidden="true" />
                        Copy Note
                      </>
                    )}
                  </button>
                </div>
                <p>{dossier.crmNote}</p>
              </div>

              <div className="wb-dossier-block">
                <div className="wb-dossier-head">
                  <span className="bts-truncate" title={activeVariant.emailSubject}>
                    EMAIL: {activeVariant.emailSubject}
                  </span>
                  <button
                    type="button"
                    className={`bts-btn bts-btn-ghost bts-btn-sm${copiedKey === 'sdr-email' ? ' is-copied' : ''}`}
                    onClick={() =>
                      void triggerCopy(
                        'sdr-email',
                        `Subject: ${activeVariant.emailSubject}\n\n${activeVariant.emailBody}`
                      )
                    }
                  >
                    {copiedKey === 'sdr-email' ? (
                      <>
                        <Check size={12} aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy size={12} aria-hidden="true" />
                        Copy Email
                      </>
                    )}
                  </button>
                </div>
                <p>{activeVariant.emailBody}</p>
              </div>

              {activeVariant.talkingPoints.length > 0 && (
                <div className="wb-dossier-block">
                  <div className="wb-dossier-head">
                    <span>TALKING POINTS</span>
                    <span className="bts-subtle">
                      {result.dmarcPolicy === 'p=reject' ? (
                        <ShieldCheck size={13} aria-hidden="true" />
                      ) : (
                        <ShieldAlert size={13} aria-hidden="true" />
                      )}
                    </span>
                  </div>
                  <div
                    style={{
                      padding: '8px 11px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      fontSize: '0.78rem',
                      color: 'var(--bts-ink-secondary)',
                    }}
                  >
                    {activeVariant.talkingPoints.map((pt, idx) => (
                      <div key={idx}>{pt}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Sticky Footer Actions */}
        <div className="wb-inspector-foot">
          <button
            type="button"
            className={`bts-btn bts-btn-secondary bts-btn-sm${copiedKey === 'md-dossier' ? ' is-copied' : ''}`}
            onClick={() => void triggerCopy('md-dossier', dossier.markdown)}
          >
            {copiedKey === 'md-dossier' ? (
              <>
                <Check size={13} aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <FileText size={13} aria-hidden="true" />
                Copy Markdown Dossier
              </>
            )}
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {onCompareHost && (
              <button
                type="button"
                className="bts-btn bts-btn-secondary bts-btn-sm"
                onClick={() => onCompareHost(host)}
              >
                <GitCompareArrows size={13} aria-hidden="true" />
                Compare
              </button>
            )}
            <button
              type="button"
              className="bts-btn bts-btn-primary bts-btn-sm"
              onClick={() => onOpenBrief(result)}
            >
              <ImageDown size={13} aria-hidden="true" />
              Export Plate PNG
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
