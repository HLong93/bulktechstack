import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  GitCompareArrows,
  ImageDown,
  Radar,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import type {
  Category,
  DnsRecordType,
  DomainScanResult,
  DomainStatus,
  IcpPlaybook,
  OutreachChannel,
  OutreachPersona,
  RawSignal,
  SignalConfidence,
} from '../engine/types';
import { CATEGORY_META } from '../engine/vendorCatalog';
import {
  getDetectedVendors,
  getOwnBrandSignals,
  getVendorExtensionStats,
} from '../engine/domainSignals';
import { computeMaturityScorecard } from '../engine/maturityScoring';
import { auditSpfRecord, SPF_SCOPE_NOTE } from '../engine/spfAudit';
import {
  BUILTIN_ICP_PLAYBOOKS,
  SPEND_ESTIMATE_DISCLOSURE,
  evaluateAccountIcp,
  formatUsdFloorRange,
} from '../engine/icpPlaybooks';
import {
  formatHumanUtcDateTime,
  generateOutreachDossier,
} from '../engine/outreachTemplates';
import {
  buildClayWebhookPayload,
  buildZeroHallucinationPrompt,
} from '../engine/aiBridge';
import {
  copyTextReliable,
  dmarcPillClass,
  spfBadgeClass,
  spfStatusLabel,
} from './workbench/clipboard';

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
  /** Active ICP Playbook used to display fit score, cues, and AI bridge context. */
  activePlaybook?: IcpPlaybook | null;
  /** Whether this host is pinned in the local Watchlist. */
  isWatched?: boolean;
  onToggleWatchHost?: (host: string) => void;
  /** Trigger opt-in subdomain CNAME probes (help/status/docs/careers) for this host. */
  onProbeSubdomains?: (host: string) => void;
}

type PacketTab = 'ALL' | DnsRecordType;
type MaturityPillar = 'ai' | 'emailAuth' | 'security';
type AiBridgeTab = 'prompt' | 'clay';

const PACKET_TABS: ReadonlyArray<{ id: PacketTab; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'TXT', label: 'TXT' },
  { id: 'MX', label: 'MX' },
  { id: 'NS', label: 'NS' },
  { id: 'CNAME', label: 'CNAME' },
  { id: '_dmarc TXT', label: '_dmarc' },
  { id: 'CAA', label: 'CAA' },
  { id: 'SUB', label: 'SUB' },
];

const PERSONA_TABS: ReadonlyArray<{ id: OutreachPersona; label: string }> = [
  { id: 'engineering', label: 'VP Engineering' },
  { id: 'revops', label: 'RevOps' },
  { id: 'security', label: 'CISO' },
];

const CHANNEL_TABS: ReadonlyArray<{ id: OutreachChannel; label: string }> = [
  { id: 'cold-email', label: 'Cold Email' },
  { id: 'linkedin-dm', label: 'LinkedIn DM' },
  { id: 'pre-call-brief', label: 'Pre-Call Brief' },
];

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

function fitBadgeClass(tier: 'Hot' | 'Warm' | 'Monitor'): string {
  if (tier === 'Hot') return 'wb-fit-badge is-hot';
  if (tier === 'Warm') return 'wb-fit-badge is-warm';
  return 'wb-fit-badge is-monitor';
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
  activePlaybook,
  isWatched = false,
  onToggleWatchHost,
  onProbeSubdomains,
}: ForensicInspectorRailProps) {
  const host = result.normalizedHost || result.host;
  const railId = useId();
  const [internalTab, setInternalTab] = useState<PacketTab>(
    activeRecordType ?? 'ALL'
  );
  const [packetQuery, setPacketQuery] = useState('');
  const [activePillar, setActivePillar] = useState<MaturityPillar | null>(null);
  const [selectedChannel, setSelectedChannel] =
    useState<OutreachChannel>('cold-email');
  const [aiBridgeTab, setAiBridgeTab] = useState<AiBridgeTab>('prompt');
  const [showSpendBreakdown, setShowSpendBreakdown] = useState(false);
  const [showSpfMechanisms, setShowSpfMechanisms] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const packetTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const personaTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const channelTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const copyTimerRef = useRef<number | null>(null);

  const effectivePlaybook = activePlaybook ?? BUILTIN_ICP_PLAYBOOKS[0];
  const scorecard = useMemo(() => computeMaturityScorecard(result), [result]);
  const spfAudit = useMemo(() => auditSpfRecord(result), [result]);
  const extStats = useMemo(() => getVendorExtensionStats(result), [result]);
  const assessment = useMemo(
    () => evaluateAccountIcp(result, effectivePlaybook),
    [result, effectivePlaybook]
  );
  const dossier = useMemo(
    () => generateOutreachDossier(result, activePlaybook ?? null),
    [result, activePlaybook]
  );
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
    setShowSpendBreakdown(false);
    setShowSpfMechanisms(false);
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
      const selfDiff =
        Number(Boolean(a.isSelfVerification)) -
        Number(Boolean(b.isSelfVerification));
      if (selfDiff !== 0) return selfDiff;
      const confOrder: Record<SignalConfidence, number> = {
        high: 0,
        medium: 1,
        low: 2,
      };
      return confOrder[a.confidence] - confOrder[b.confidence];
    });
  }, [result.rawSignals]);

  // Exhaustive DnsRecordType tab counts (includes CAA and SUB)
  const tabCounts = useMemo(() => {
    const counts: Record<PacketTab, number> = {
      ALL: inspectablePackets.length,
      TXT: 0,
      MX: 0,
      NS: 0,
      CNAME: 0,
      '_dmarc TXT': 0,
      CAA: 0,
      SUB: 0,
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

  // AI & Clay Bridge payloads
  const llmPrompt = useMemo(
    () =>
      buildZeroHallucinationPrompt(result, {
        persona: selectedPersona,
        channel: selectedChannel,
        playbook: activePlaybook ?? null,
      }),
    [result, selectedPersona, selectedChannel, activePlaybook]
  );

  const clayJson = useMemo(
    () =>
      JSON.stringify(
        buildClayWebhookPayload(result, {
          playbook: activePlaybook ?? null,
          extraColumns,
        }),
        null,
        2
      ),
    [result, activePlaybook, extraColumns]
  );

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

  const handleChannelTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    let nextIdx = idx;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % CHANNEL_TABS.length;
    else if (event.key === 'ArrowLeft')
      nextIdx = (idx - 1 + CHANNEL_TABS.length) % CHANNEL_TABS.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = CHANNEL_TABS.length - 1;
    else return;

    event.preventDefault();
    const target = CHANNEL_TABS[nextIdx];
    setSelectedChannel(target.id);
    channelTabRefs.current[nextIdx]?.focus();
  };

  const badge = statusBadgeMeta(result.status, result.failedSources.length);
  const activeVariant =
    dossier.variants[selectedPersona] ?? dossier.variants.engineering;
  const hasFailures =
    result.status === 'Inconclusive' || result.failedSources.length > 0;
  const checkedLabel = formatHumanUtcDateTime(result.checkedUtc);
  const extraEntries = useMemo(
    () =>
      Object.entries(extraColumns ?? {}).filter(
        ([, val]) => val.trim().length > 0
      ),
    [extraColumns]
  );

  const preCallCopyText = useMemo(() => {
    const brief = activeVariant.channels.preCallBrief;
    return [
      `Pre-Call Brief: ${host} (${activeVariant.targetTitle})`,
      ``,
      `Opening Hypothesis:`,
      brief.openingHypothesis,
      ``,
      `Discovery Questions:`,
      ...brief.discoveryQuestions.map((q, i) => `${i + 1}. ${q}`),
      ``,
      `Technical Risk Checks:`,
      ...brief.riskFlags.map((r) => `- ${r}`),
      ``,
      `Verified Anchor Evidence:`,
      ...brief.anchorEvidence.map((e) => `- ${e}`),
    ].join('\n');
  }, [activeVariant, host]);

  const caaIssuers = result.caaIssuers ?? [];
  const subdomainProbes = result.subdomainProbes ?? [];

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
            <h3
              className="bts-mono bts-truncate"
              style={{
                margin: 0,
                fontSize: '1.05rem',
                fontWeight: 600,
                color: 'var(--bts-ink-primary)',
              }}
              title={host}
            >
              {host}
            </h3>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              {onToggleWatchHost && (
                <button
                  type="button"
                  className={`wb-watch-star${isWatched ? ' is-watched' : ''}`}
                  aria-pressed={isWatched}
                  aria-label={
                    isWatched
                      ? `Unpin ${host} from Watchlist`
                      : `Pin ${host} to Watchlist`
                  }
                  title={
                    isWatched ? 'Pinned to Watchlist' : 'Pin to Watchlist'
                  }
                  onClick={() => onToggleWatchHost(host)}
                >
                  <Star
                    size={13}
                    fill={isWatched ? 'currentColor' : 'none'}
                    aria-hidden="true"
                  />
                </button>
              )}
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
            <span className={spfBadgeClass(spfAudit.status)}>
              SPF {spfAudit.lookupCount}/10 {spfStatusLabel(spfAudit.status)}
            </span>
            <span className="bts-badge bts-badge-neutral">
              {detectedVendors.length} third-party
            </span>
            {result.isSnapshot && (
              <span className="bts-badge bts-badge-warn">Snapshot</span>
            )}
          </div>

          {/* Extension Blind-Spot % Pill & SaaS Floor Trigger */}
          {result.status !== 'Inconclusive' &&
            result.status !== 'Domain not found' &&
            result.status !== 'Invalid' && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                {extStats.total > 0 && (
                  <span className="wb-blindspot-chip">
                    {extStats.blindSpotCount} of {extStats.total} signals invisible to
                    browser extensions ({extStats.blindSpotPct}%)
                  </span>
                )}
                {activePlaybook && (
                  <span className={fitBadgeClass(assessment.priorityTier)}>
                    {assessment.priorityTier} {assessment.fitScore}/100
                  </span>
                )}
              </div>
            )}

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
                    {
                      '--score': scorecard.aiReadiness / 100,
                    } as React.CSSProperties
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
                  Failed sources:{' '}
                  {result.failedSources.join(', ') || 'All DoH sources'}. Never
                  treated as zero stack.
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
                    Reflects apex DNS corporate verifications only; personal
                    credit-card AI seats remain invisible.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* RFC 7208 SPF 10-Lookup Gauge & CAA Certificate Issuers */}
          {result.status !== 'Inconclusive' &&
            result.status !== 'Domain not found' &&
            result.status !== 'Invalid' && (
              <section
                aria-labelledby={`${railId}-spf`}
                style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
              >
                <div className="wb-spf-card">
                  <div className="wb-spf-head">
                    <span id={`${railId}-spf`}>
                      RFC 7208 SPF AUDIT · {spfAudit.lookupCount}/10 LOOKUPS
                    </span>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <span className="bts-mono bts-subtle">
                        {spfAudit.qualifier}
                      </span>
                      <span className={spfBadgeClass(spfAudit.status)}>
                        {spfStatusLabel(spfAudit.status)}
                      </span>
                    </div>
                  </div>

                  {/* 10-Segment Horizontal Gauge */}
                  <div
                    className="wb-spf-gauge"
                    role="meter"
                    aria-label="RFC 7208 SPF DNS lookup count out of 10"
                    aria-valuemin={0}
                    aria-valuemax={10}
                    aria-valuenow={spfAudit.lookupCount}
                  >
                    {Array.from({ length: 10 }, (_, idx) => {
                      let segClass = 'wb-spf-seg';
                      if (idx < spfAudit.lookupCount) {
                        if (spfAudit.status === 'overflow') {
                          segClass += ' is-over';
                        } else if (idx >= 7) {
                          segClass += ' is-warn';
                        } else {
                          segClass += ' is-filled';
                        }
                      }
                      return <span key={idx} className={segClass} />;
                    })}
                  </div>

                  {spfAudit.lookupCount > 10 && (
                    <div
                      className="bts-mono"
                      style={{
                        fontSize: '0.7rem',
                        color: 'var(--bts-status-err)',
                      }}
                    >
                      +{spfAudit.lookupCount - 10} over RFC 7208 10-lookup ceiling
                      (PermError risk)
                    </div>
                  )}

                  {/* Deterministic Findings */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '5px',
                    }}
                  >
                    {spfAudit.findings.map((finding) => (
                      <div
                        key={finding.id}
                        className={`wb-spf-finding is-${finding.severity}`}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600 }}>
                            {finding.title}
                            {finding.rfcRef && (
                              <span
                                className="bts-mono"
                                style={{
                                  marginLeft: '6px',
                                  fontSize: '0.67rem',
                                  opacity: 0.85,
                                }}
                              >
                                {finding.rfcRef}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.73rem', marginTop: '2px' }}>
                            {finding.detail}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Expandable SPF Mechanism Breakdown */}
                  {spfAudit.mechanisms.length > 0 && (
                    <div>
                      <button
                        type="button"
                        className="bts-btn bts-btn-ghost bts-btn-sm"
                        aria-expanded={showSpfMechanisms}
                        onClick={() => setShowSpfMechanisms((prev) => !prev)}
                      >
                        {showSpfMechanisms ? (
                          <>
                            <ChevronUp size={13} aria-hidden="true" />
                            Hide {spfAudit.mechanisms.length} SPF mechanisms
                          </>
                        ) : (
                          <>
                            <ChevronDown size={13} aria-hidden="true" />
                            Inspect {spfAudit.mechanisms.length} SPF mechanisms
                          </>
                        )}
                      </button>

                      {showSpfMechanisms && (
                        <div style={{ overflowX: 'auto', marginTop: '6px' }}>
                          <table className="wb-spf-table">
                            <thead>
                              <tr>
                                <th>MECH</th>
                                <th>VALUE / VENDOR</th>
                                <th style={{ textAlign: 'right' }}>COST</th>
                              </tr>
                            </thead>
                            <tbody>
                              {spfAudit.mechanisms.map((m, idx) => (
                                <tr key={`${m.raw}-${idx}`}>
                                  <td>{m.mechanism}</td>
                                  <td>
                                    {m.value}
                                    {m.vendorName ? ` (${m.vendorName})` : ''}
                                  </td>
                                  <td style={{ textAlign: 'right' }}>
                                    {m.countsTowardLimit ? '+1' : '0'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  <p className="wb-spf-note">{SPF_SCOPE_NOTE}</p>
                </div>

                {/* PKI CAA Certificate Issuers */}
                <div
                  style={{
                    border: 'var(--bds)',
                    background: 'var(--bts-bg-void)',
                    padding: '9px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '7px',
                  }}
                >
                  <div
                    className="bts-mono bts-muted"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '0.69rem',
                      letterSpacing: '0.04em',
                    }}
                  >
                    <span>CAA CERTIFICATE ISSUERS (RFC 8659)</span>
                    <span>{caaIssuers.length}</span>
                  </div>
                  {caaIssuers.length > 0 ? (
                    <div className="wb-caa-list">
                      {caaIssuers.map((issuer) => (
                        <span key={issuer} className="wb-caa-chip">
                          {issuer}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="wb-caa-row">
                      <span>No CAA issuance restriction published at apex</span>
                    </div>
                  )}
                </div>

                {/* Itemized Est. SaaS Floor & Playbook Hooks */}
                <div
                  style={{
                    border: 'var(--bds)',
                    background: 'var(--bts-bg-void)',
                    padding: '9px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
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
                      <span
                        className="bts-mono bts-muted"
                        style={{ fontSize: '0.69rem', letterSpacing: '0.04em' }}
                      >
                        EST. SAAS FLOOR
                      </span>
                      <span className="wb-spend-chip">
                        {formatUsdFloorRange(assessment.estAnnualFootprintUsd)}
                      </span>
                      <span
                        className="bts-mono bts-subtle"
                        style={{ fontSize: '0.68rem' }}
                      >
                        List-price floor
                      </span>
                    </div>
                    <button
                      type="button"
                      className="bts-btn bts-btn-ghost bts-btn-sm"
                      aria-expanded={showSpendBreakdown}
                      onClick={() => setShowSpendBreakdown((prev) => !prev)}
                    >
                      {showSpendBreakdown ? (
                        <>
                          <ChevronUp size={13} aria-hidden="true" />
                          Hide breakdown
                        </>
                      ) : (
                        <>
                          <ChevronDown size={13} aria-hidden="true" />
                          Itemized ({assessment.spendBreakdown.length})
                        </>
                      )}
                    </button>
                  </div>

                  {showSpendBreakdown && (
                    <>
                      {assessment.spendBreakdown.length > 0 ? (
                        <div className="wb-fit-breakdown">
                          {assessment.spendBreakdown.map((item) => (
                            <div key={item.vendorName}>
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  minWidth: 0,
                                }}
                              >
                                <span
                                  className="bts-cat-dot"
                                  data-cat={item.category}
                                  aria-hidden="true"
                                />
                                <span style={{ color: 'var(--bts-ink-primary)' }}>
                                  {item.vendorName}
                                </span>
                                <span className="bts-subtle">
                                  {item.extensionVisible === 'partial'
                                    ? 'Partial'
                                    : 'DNS-only'}
                                </span>
                              </span>
                              <span>
                                {formatUsdFloorRange([item.minUsd, item.maxUsd])}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div
                          className="bts-subtle"
                          style={{ fontSize: '0.75rem' }}
                        >
                          No priced third-party vendors detected on this host.
                        </div>
                      )}
                      <p className="wb-spf-note">{SPEND_ESTIMATE_DISCLOSURE}</p>
                    </>
                  )}

                  {activePlaybook && assessment.matchedHooks.length > 0 && (
                    <div className="wb-fit-hook-list">
                      <div
                        className="bts-mono bts-subtle"
                        style={{ fontSize: '0.68rem' }}
                      >
                        {activePlaybook.name.toUpperCase()} (
                        {activePlaybook.mode === 'sell-against'
                          ? 'SELL AGAINST'
                          : 'SELL ALONGSIDE'}
                        )
                      </div>
                      {assessment.matchedHooks.slice(0, 3).map((hook) => (
                        <div
                          key={`${hook.kind}-${hook.label}`}
                          style={{
                            fontSize: '0.76rem',
                            color: 'var(--bts-ink-secondary)',
                            lineHeight: 1.45,
                          }}
                        >
                          <strong style={{ color: 'var(--bts-ink-primary)' }}>
                            {hook.label} (+{hook.points})
                          </strong>
                          : {hook.cue}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

          {/* Raw Wire Packet Inspector */}
          <section aria-labelledby={`${railId}-packets`}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                marginBottom: '8px',
              }}
            >
              <h4
                id={`${railId}-packets`}
                className="bts-mono bts-muted"
                style={{
                  margin: 0,
                  fontSize: '0.72rem',
                  letterSpacing: '0.04em',
                }}
              >
                WIRE EVIDENCE ({inspectablePackets.length})
              </h4>
              <div
                style={{
                  display: 'inline-flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                {activePillar && (
                  <span className="bts-badge bts-badge-signal">
                    Proofs highlighted
                  </span>
                )}
                {!result.subProbed && onProbeSubdomains && (
                  <button
                    type="button"
                    className="bts-btn bts-btn-signal bts-btn-sm"
                    disabled={isBusy}
                    onClick={() => onProbeSubdomains(host)}
                  >
                    <Radar size={12} aria-hidden="true" />
                    Probe Subdomains (help/status/docs/careers)
                  </button>
                )}
              </div>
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

            {/* Subdomain Probe Status Readout when probed */}
            {result.subProbed &&
              subdomainProbes.length > 0 &&
              (currentTab === 'SUB' || currentTab === 'ALL') && (
                <div
                  style={{
                    marginBottom: '8px',
                    border: 'var(--bds)',
                    background: 'var(--bts-bg-void)',
                    padding: '7px 10px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '6px',
                    fontSize: '0.71rem',
                  }}
                >
                  {subdomainProbes.map((probe) => (
                    <span
                      key={probe.qname}
                      className={
                        probe.status === 'ok'
                          ? 'bts-badge bts-badge-signal bts-mono'
                          : probe.status === 'error'
                            ? 'bts-badge bts-badge-warn bts-mono'
                            : 'bts-badge bts-badge-neutral bts-mono'
                      }
                      title={
                        probe.targets.length > 0
                          ? `${probe.qname} CNAME ${probe.targets.join(', ')}`
                          : `${probe.qname}: ${probe.status}`
                      }
                    >
                      {probe.prefix}.{' '}
                      {probe.status === 'ok'
                        ? probe.matchedVendors[0] ?? 'CNAME'
                        : probe.status === 'error'
                          ? 'timeout'
                          : 'NXDOMAIN'}
                    </span>
                  ))}
                </div>
              )}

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
                  style={{
                    padding: '16px 12px',
                    fontSize: '0.8125rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <span>
                    {result.status === 'Inconclusive'
                      ? 'No records received before resolver timeout. Use Retry to re-query live DoH.'
                      : result.status === 'Domain not found'
                        ? 'Authoritative resolvers returned NXDOMAIN for this hostname.'
                        : currentTab === 'SUB' && !result.subProbed
                          ? 'Opt-in subdomain CNAME probes (help., status., docs., careers.) have not run for this host yet.'
                          : currentTab === 'SUB' && result.subProbed
                            ? 'Subdomain probes completed with no tracked vendor CNAME matches.'
                            : 'No DNS records matched the active filter.'}
                  </span>
                  {currentTab === 'SUB' && !result.subProbed && onProbeSubdomains && (
                    <div>
                      <button
                        type="button"
                        className="bts-btn bts-btn-signal bts-btn-sm"
                        disabled={isBusy}
                        onClick={() => onProbeSubdomains(host)}
                      >
                        <Radar size={12} aria-hidden="true" />
                        Probe Subdomains (help/status/docs/careers)
                      </button>
                    </div>
                  )}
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
                  Self-domain verification tokens published by {host} for its own
                  product. Omitted from third-party vendor counts, topology hubs,
                  and maturity scores.
                </div>
                {ownBrandSignals.map((sig) => (
                  <div
                    key={`own-${sig.name}`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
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

          {/* 3-Persona x 3-Channel Outreach Composer */}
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
                style={{
                  margin: 0,
                  fontSize: '0.72rem',
                  letterSpacing: '0.04em',
                }}
              >
                OUTREACH COMPOSER
              </h4>
              <span className="bts-subtle" style={{ fontSize: '0.72rem' }}>
                3 Personas · 3 Channels
              </span>
            </div>

            <div
              className="bts-tabs"
              role="tablist"
              aria-label="Buyer persona outreach variants"
              style={{ marginBottom: '8px' }}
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

            {/* 3-Channel Switcher */}
            <div
              className="wb-channel-tabs"
              role="tablist"
              aria-label="Outreach delivery channel"
              style={{ marginBottom: '10px' }}
            >
              {CHANNEL_TABS.map((tab, idx) => {
                const selected = selectedChannel === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      channelTabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`${railId}-channel-tab-${tab.id}`}
                    aria-selected={selected}
                    aria-controls={`${railId}-channel-panel`}
                    tabIndex={selected ? 0 : -1}
                    className={`wb-channel-tab${selected ? ' is-active' : ''}`}
                    onClick={() => setSelectedChannel(tab.id)}
                    onKeyDown={(e) => handleChannelTabKeyDown(e, idx)}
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
                  <span
                    className="bts-mono bts-subtle"
                    style={{ fontSize: '0.69rem' }}
                  >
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
                  <span
                    className="bts-mono bts-subtle"
                    style={{ fontSize: '0.69rem' }}
                  >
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

              {/* Channel-Specific Output */}
              <div
                id={`${railId}-channel-panel`}
                role="tabpanel"
                aria-labelledby={`${railId}-channel-tab-${selectedChannel}`}
              >
                {selectedChannel === 'cold-email' && (
                  <div className="wb-dossier-block">
                    <div className="wb-dossier-head">
                      <span
                        className="bts-truncate"
                        title={activeVariant.channels.coldEmail.subject}
                      >
                        EMAIL ({activeVariant.channels.coldEmail.wordCount}w):{' '}
                        {activeVariant.channels.coldEmail.subject}
                      </span>
                      <button
                        type="button"
                        className={`bts-btn bts-btn-ghost bts-btn-sm${copiedKey === 'sdr-email' ? ' is-copied' : ''}`}
                        onClick={() =>
                          void triggerCopy(
                            'sdr-email',
                            `Subject: ${activeVariant.channels.coldEmail.subject}\n\n${activeVariant.channels.coldEmail.body}`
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
                    <p>{activeVariant.channels.coldEmail.body}</p>
                  </div>
                )}

                {selectedChannel === 'linkedin-dm' && (
                  <div className="wb-dossier-block">
                    <div className="wb-dossier-head">
                      <span>
                        LINKEDIN DM ({activeVariant.channels.linkedinDm.charCount}
                        /300 CHARS)
                      </span>
                      <button
                        type="button"
                        className={`bts-btn bts-btn-ghost bts-btn-sm${copiedKey === 'linkedin-dm' ? ' is-copied' : ''}`}
                        onClick={() =>
                          void triggerCopy(
                            'linkedin-dm',
                            activeVariant.channels.linkedinDm.body
                          )
                        }
                      >
                        {copiedKey === 'linkedin-dm' ? (
                          <>
                            <Check size={12} aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy size={12} aria-hidden="true" />
                            Copy DM
                          </>
                        )}
                      </button>
                    </div>
                    <p>{activeVariant.channels.linkedinDm.body}</p>
                  </div>
                )}

                {selectedChannel === 'pre-call-brief' && (
                  <div className="wb-dossier-block">
                    <div className="wb-dossier-head">
                      <span>PRE-CALL BRIEF</span>
                      <button
                        type="button"
                        className={`bts-btn bts-btn-ghost bts-btn-sm${copiedKey === 'pre-call' ? ' is-copied' : ''}`}
                        onClick={() =>
                          void triggerCopy('pre-call', preCallCopyText)
                        }
                      >
                        {copiedKey === 'pre-call' ? (
                          <>
                            <Check size={12} aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy size={12} aria-hidden="true" />
                            Copy Brief
                          </>
                        )}
                      </button>
                    </div>
                    <div
                      style={{
                        padding: '10px 11px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                        fontSize: '0.79rem',
                        lineHeight: 1.5,
                        color: 'var(--bts-ink-secondary)',
                      }}
                    >
                      <div>
                        <div
                          className="bts-mono bts-subtle"
                          style={{ fontSize: '0.67rem', marginBottom: '3px' }}
                        >
                          OPENING HYPOTHESIS
                        </div>
                        <div style={{ color: 'var(--bts-ink-primary)' }}>
                          {
                            activeVariant.channels.preCallBrief
                              .openingHypothesis
                          }
                        </div>
                      </div>

                      <div>
                        <div
                          className="bts-mono bts-subtle"
                          style={{ fontSize: '0.67rem', marginBottom: '3px' }}
                        >
                          DISCOVERY QUESTIONS
                        </div>
                        <ol style={{ margin: 0, paddingLeft: '18px' }}>
                          {activeVariant.channels.preCallBrief.discoveryQuestions.map(
                            (q, idx) => (
                              <li key={idx} style={{ marginBottom: '4px' }}>
                                {q}
                              </li>
                            )
                          )}
                        </ol>
                      </div>

                      <div>
                        <div
                          className="bts-mono bts-subtle"
                          style={{ fontSize: '0.67rem', marginBottom: '3px' }}
                        >
                          TECHNICAL RISK CHECKS
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                          }}
                        >
                          {activeVariant.channels.preCallBrief.riskFlags.map(
                            (flag, idx) => (
                              <div key={idx}>{flag}</div>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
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

          {/* AI & Clay Bridge Panel */}
          <section
            className="wb-ai-bridge"
            aria-labelledby={`${railId}-ai-bridge`}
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
              <h4
                id={`${railId}-ai-bridge`}
                className="bts-mono bts-muted"
                style={{
                  margin: 0,
                  fontSize: '0.72rem',
                  letterSpacing: '0.04em',
                }}
              >
                AI & CLAY BRIDGE
              </h4>
              <span className="wb-ai-bridge-guard">
                {llmPrompt.factCount} grounded DNS facts · 0 invented fields
              </span>
            </div>

            <div className="wb-ai-bridge-tabs" role="tablist" aria-label="AI and Clay export preview">
              <button
                type="button"
                role="tab"
                aria-selected={aiBridgeTab === 'prompt'}
                className={`bts-chip${aiBridgeTab === 'prompt' ? ' is-active' : ''}`}
                onClick={() => setAiBridgeTab('prompt')}
              >
                Claude / ChatGPT Prompt
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={aiBridgeTab === 'clay'}
                className={`bts-chip${aiBridgeTab === 'clay' ? ' is-active' : ''}`}
                onClick={() => setAiBridgeTab('clay')}
              >
                Clay JSON Payload
              </button>
            </div>

            <pre className="wb-ai-bridge-pre">
              {aiBridgeTab === 'prompt' ? llmPrompt.promptText : clayJson}
            </pre>

            <div className="bts-subtle" style={{ fontSize: '0.72rem' }}>
              Zero-hallucination guardrail: prompt restricts LLM output strictly
              to verified DNS records above and forbids invented ARR, headcount,
              renewal dates, or unverified tools.
            </div>

            <div className="wb-ai-bridge-actions">
              <button
                type="button"
                className={`bts-btn bts-btn-signal bts-btn-sm${copiedKey === 'llm-prompt' ? ' is-copied' : ''}`}
                onClick={() =>
                  void triggerCopy('llm-prompt', llmPrompt.promptText)
                }
              >
                {copiedKey === 'llm-prompt' ? (
                  <>
                    <Check size={12} aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy size={12} aria-hidden="true" />
                    Copy Claude / ChatGPT Prompt
                  </>
                )}
              </button>

              <button
                type="button"
                className={`bts-btn bts-btn-secondary bts-btn-sm${copiedKey === 'clay-json' ? ' is-copied' : ''}`}
                onClick={() => void triggerCopy('clay-json', clayJson)}
              >
                {copiedKey === 'clay-json' ? (
                  <>
                    <Check size={12} aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy size={12} aria-hidden="true" />
                    Copy Clay JSON
                  </>
                )}
              </button>

              <button
                type="button"
                className={`bts-btn bts-btn-secondary bts-btn-sm${copiedKey === 'bridge-md' ? ' is-copied' : ''}`}
                onClick={() => void triggerCopy('bridge-md', dossier.markdown)}
              >
                {copiedKey === 'bridge-md' ? (
                  <>
                    <Check size={12} aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <FileText size={12} aria-hidden="true" />
                    Copy Markdown Dossier
                  </>
                )}
              </button>

              {llmPrompt.claudeUrl && (
                <a
                  href={llmPrompt.claudeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bts-btn bts-btn-ghost bts-btn-sm"
                >
                  <ExternalLink size={12} aria-hidden="true" />
                  Claude
                </a>
              )}
              {llmPrompt.chatgptUrl && (
                <a
                  href={llmPrompt.chatgptUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bts-btn bts-btn-ghost bts-btn-sm"
                >
                  <ExternalLink size={12} aria-hidden="true" />
                  ChatGPT
                </a>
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

export default ForensicInspectorRail;
