import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileText,
  Lock,
  Mail,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { DomainScanResult } from '../engine/types';
import { FREE_ROWS, PACK_ROWS } from '../credits';
import { useOffer } from '../analytics/funnel';
import {
  canShowPackUpgrade,
  formatDeliverablePackSummary,
  type BillingPromptState,
} from '../engine/packCopy';
import {
  AiAuditBriefError,
  PERSONA_OPTIONS,
  SAMPLE_AUDIT_PRESETS,
  buildInstantLocalAuditBrief,
  fetchAiAuditBrief,
  formatAuditBriefMarkdown,
  mapScanResultsToAuditDomains,
  type AiAuditBriefResponse,
  type AiAuditDomainInput,
  type AuditPersona,
  type SampleAuditPresetId,
} from '../lib/aiAuditBrief';
import './ai-prospect-brief.css';

export interface AiProspectBriefPanelProps {
  results: Record<string, DomainScanResult>;
  isSnapshot: boolean;
  billing?: BillingPromptState & { account?: { label: string } | null };
  uniqueHostCount?: number;
  deferredCount?: number;
  isSample120?: boolean;
  onViewPack?: () => void;
  onScanNextSlice?: () => void;
  onPreviewSample120?: () => void;
}

type BriefSourceSelection = 'live' | SampleAuditPresetId;
type OutreachChannelTab = 'cold-email' | 'linkedin-dm' | 'pre-call-brief';

function riskBadgeClass(level: AiAuditBriefResponse['executiveSummary']['topRiskLevel']): string {
  if (level === 'Critical') return 'bts-badge bts-badge-err bts-mono aipb-risk-pill';
  if (level === 'Elevated' || level === 'Moderate') {
    return 'bts-badge bts-badge-warn bts-mono aipb-risk-pill';
  }
  return 'bts-badge bts-badge-ok bts-mono aipb-risk-pill';
}

function domainStatusDotClass(domain: AiAuditDomainInput): string {
  if (domain.spfStatus === 'overflow' || !domain.dmarcPolicy || domain.dmarcPolicy === 'p=none') {
    return 'bts-status-dot is-err';
  }
  if (domain.spfStatus === 'warning' || domain.dmarcPolicy === 'p=quarantine') {
    return 'bts-status-dot is-warn';
  }
  return 'bts-status-dot is-ok';
}

export function AiProspectBriefPanel({
  results,
  isSnapshot,
  billing,
  uniqueHostCount = 0,
  deferredCount = 0,
  isSample120 = false,
  onViewPack,
  onScanNextSlice,
  onPreviewSample120,
}: AiProspectBriefPanelProps) {
  const goalInputId = useId();
  const showPackUpgrade = billing ? canShowPackUpgrade(billing) : false;
  const bridgeOffer = useOffer('ai_brief', showPackUpgrade);
  const scannedDomains = useMemo(() => mapScanResultsToAuditDomains(results, 10), [results]);
  const hasLiveScan = !isSnapshot && scannedDomains.length > 0;
  const hasAnyWorkbenchResults = scannedDomains.length > 0;

  const [sourceSelection, setSourceSelection] = useState<BriefSourceSelection>(() =>
    hasLiveScan ? 'live' : 'enterprise-saas'
  );
  const [persona, setPersona] = useState<AuditPersona>('revops');
  const [goal, setGoal] = useState('');
  const [activeChannel, setActiveChannel] = useState<OutreachChannelTab>('cold-email');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const prevLiveSignatureRef = useRef<string>(
    hasLiveScan ? scannedDomains.map((d) => `${d.host}:${d.vendors.length}:${d.dmarcPolicy ?? ''}`).join('|') : ''
  );
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef<number>(0);

  const activePreset = useMemo(
    () => SAMPLE_AUDIT_PRESETS.find((p) => p.id === sourceSelection) ?? SAMPLE_AUDIT_PRESETS[0],
    [sourceSelection]
  );

  const activeDomains: AiAuditDomainInput[] = useMemo(() => {
    if (sourceSelection === 'live' && hasAnyWorkbenchResults) {
      return scannedDomains;
    }
    return activePreset.domains;
  }, [activePreset, hasAnyWorkbenchResults, scannedDomains, sourceSelection]);

  const activeBatchLabel = useMemo(() => {
    if (sourceSelection === 'live' && hasAnyWorkbenchResults) {
      return isSnapshot ? 'Verified Workbench Snapshot' : 'Live CSV Studio Batch';
    }
    return `Sample Preset: ${activePreset.label}`;
  }, [activePreset.label, hasAnyWorkbenchResults, isSnapshot, sourceSelection]);

  // Synchronous instant initial brief so visitors get an immediate Aha Moment on first paint
  const [brief, setBrief] = useState<AiAuditBriefResponse>(() =>
    buildInstantLocalAuditBrief({
      domains: hasLiveScan ? scannedDomains : SAMPLE_AUDIT_PRESETS[0].domains,
      persona: 'revops',
    })
  );

  const runBriefGeneration = useCallback(
    async (
      targetDomains: AiAuditDomainInput[],
      targetPersona: AuditPersona,
      targetGoal: string,
      callRemoteApi: boolean
    ) => {
      const requestId = ++requestIdRef.current;
      abortRef.current?.abort();
      abortRef.current = null;
      setErrorMsg(null);
      setNoticeMsg(null);

      if (!callRemoteApi) {
        setLoading(false);
        try {
          const instant = buildInstantLocalAuditBrief({
            domains: targetDomains,
            persona: targetPersona,
            ...(targetGoal.trim() ? { goal: targetGoal.trim() } : {}),
          });
          setBrief(instant);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to generate brief.');
        }
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      try {
        const res = await fetchAiAuditBrief(
          {
            domains: targetDomains,
            persona: targetPersona,
            ...(targetGoal.trim() ? { goal: targetGoal.trim() } : {}),
          },
          { signal: controller.signal }
        );
        if (controller.signal.aborted || requestIdRef.current !== requestId) return;
        setBrief(res.brief);
        setNoticeMsg(res.notice ?? null);
      } catch (err) {
        if (controller.signal.aborted || requestIdRef.current !== requestId) return;
        if (err instanceof AiAuditBriefError) {
          setErrorMsg(err.message);
        } else {
          setErrorMsg('Unable to generate brief right now. Please retry.');
        }
      } finally {
        if (requestIdRef.current === requestId) {
          if (abortRef.current === controller) {
            abortRef.current = null;
          }
          setLoading(false);
        }
      }
    },
    []
  );

  // Auto-sync whenever the user runs a live CSV / Workbench scan
  useEffect(() => {
    if (!hasLiveScan) return;
    const sig = scannedDomains
      .map((d) => `${d.host}:${d.vendors.length}:${d.dmarcPolicy ?? ''}:${d.spfLookupCount}`)
      .join('|');
    if (sig && sig !== prevLiveSignatureRef.current) {
      prevLiveSignatureRef.current = sig;
      setSourceSelection('live');
      void runBriefGeneration(scannedDomains, persona, goal, false);
    }
  }, [goal, hasLiveScan, persona, runBriefGeneration, scannedDomains]);

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const handleSelectSource = (nextSource: BriefSourceSelection) => {
    setSourceSelection(nextSource);
    const nextPreset = SAMPLE_AUDIT_PRESETS.find((p) => p.id === nextSource);
    const nextDomains =
      nextSource === 'live' && hasAnyWorkbenchResults
        ? scannedDomains
        : (nextPreset ?? SAMPLE_AUDIT_PRESETS[0]).domains;
    const nextPersona = nextPreset ? nextPreset.defaultPersona : persona;
    if (nextPreset) setPersona(nextPersona);
    void runBriefGeneration(nextDomains, nextPersona, goal, false);
  };

  const handleSelectPersona = (nextPersona: AuditPersona) => {
    setPersona(nextPersona);
    void runBriefGeneration(activeDomains, nextPersona, goal, false);
  };

  const handleGenerateClick = () => {
    void runBriefGeneration(activeDomains, persona, goal, true);
  };

  const copyText = useCallback(async (key: string, text: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      setCopiedKey(null);
    }
  }, []);

  const handleExportMarkdown = useCallback(() => {
    const md = formatAuditBriefMarkdown(brief, activeDomains, activeBatchLabel);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `bulktechstack-ai-audit-brief-${brief.persona}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }, [activeBatchLabel, activeDomains, brief]);

  const totalObservedVendors = useMemo(
    () => activeDomains.reduce((sum, d) => sum + d.vendors.length, 0),
    [activeDomains]
  );

  const activeOutreachCopyText = useMemo(() => {
    if (activeChannel === 'cold-email') {
      return `Subject: ${brief.outreachPack.coldEmail.subject}\n\n${brief.outreachPack.coldEmail.body}`;
    }
    if (activeChannel === 'linkedin-dm') {
      return brief.outreachPack.linkedinDm.body;
    }
    return brief.outreachPack.preCallBrief.map((item, idx) => `${idx + 1}. ${item}`).join('\n');
  }, [activeChannel, brief.outreachPack]);

  const scoreBarStyle = {
    '--aipb-score': `${Math.max(0.04, Math.min(1, brief.executiveSummary.stackHealthScore / 100))}`,
  } as CSSProperties;

  const urgentSeverityClass =
    brief.executiveSummary.topRiskLevel === 'Critical'
      ? 'aipb-urgent-box is-critical'
      : brief.executiveSummary.topRiskLevel === 'Low'
        ? 'aipb-urgent-box is-low'
        : 'aipb-urgent-box';

  return (
    <section
      id="ai-executive-brief"
      className="aipb-band"
      aria-label="AI Prospect Tech-Audit and Sales Pitch-Angle Executive Brief"
    >
      <div className="aipb-shell">
        {/* 1. Command Header */}
        <header className="aipb-head">
          <div className="aipb-head-copy">
            <div className="aipb-eyebrow bts-mono">
              <Sparkles size={13} aria-hidden="true" />
              <span>AI PROSPECT TECH-AUDIT · EXECUTIVE BRIEF</span>
              <span className="bts-badge bts-badge-signal bts-mono">
                {brief.mode === 'ai' ? 'AI Verified Synthesis' : 'Deterministic DNS Engine'}
              </span>
              <span className="bts-badge bts-badge-neutral bts-mono">
                {activeBatchLabel} · {activeDomains.length} {activeDomains.length === 1 ? 'domain' : 'domains'}
              </span>
            </div>
            <h2 className="aipb-title">
              AI Prospect Tech-Audit &amp; Pitch-Angle Executive Brief
            </h2>
            <p className="aipb-subtitle">
              Turn verified MX, TXT, SPF, DMARC, and CAA signals into persona-calibrated pitch
              angles, security gap diagnostics, and ready-to-send outbound copy grounded strictly in
              public DNS evidence.
            </p>
          </div>

          <div className="aipb-head-actions">
            <button
              type="button"
              className={`bts-btn bts-btn-secondary${copiedKey === 'full-md' ? ' is-copied' : ''}`}
              onClick={() =>
                void copyText('full-md', formatAuditBriefMarkdown(brief, activeDomains, activeBatchLabel))
              }
            >
              {copiedKey === 'full-md' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              <span>{copiedKey === 'full-md' ? 'Copied Markdown' : 'Copy Brief'}</span>
            </button>

            <button
              type="button"
              className="bts-btn bts-btn-secondary"
              onClick={handleExportMarkdown}
            >
              <Download size={14} aria-hidden="true" />
              <span>Export .md</span>
            </button>

            <button
              type="button"
              data-testid="ai-brief-generate"
              className="bts-btn bts-btn-primary"
              disabled={loading}
              onClick={handleGenerateClick}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>{loading ? 'Synthesizing...' : 'Generate AI Executive Brief'}</span>
            </button>
          </div>
        </header>

        {/* 2. Control Instrument Strip (Presets + Persona + Optional Goal; ZERO native <select>) */}
        <div className="aipb-controls">
          <div className="aipb-ctrl-cell">
            <div className="aipb-ctrl-label bts-mono">
              <span>Prospect Batch Source</span>
              <span>{sourceSelection === 'live' ? 'Synced with Studio' : 'Instant Sample Preview'}</span>
            </div>
            <div className="aipb-preset-row" role="group" aria-label="Select prospect batch source">
              {hasAnyWorkbenchResults && (
                <button
                  type="button"
                  className={`aipb-preset-btn${sourceSelection === 'live' ? ' is-active' : ''}`}
                  aria-pressed={sourceSelection === 'live'}
                  onClick={() => handleSelectSource('live')}
                >
                  <span>{isSnapshot ? 'Workbench Snapshot' : 'Live CSV Batch'}</span>
                  <span className="bts-mono">{scannedDomains.length}</span>
                </button>
              )}
              {SAMPLE_AUDIT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`aipb-preset-btn${sourceSelection === preset.id ? ' is-active' : ''}`}
                  aria-pressed={sourceSelection === preset.id}
                  onClick={() => handleSelectSource(preset.id)}
                >
                  <span>{preset.shortLabel}</span>
                  <span className="bts-mono">{preset.domains.length}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="aipb-ctrl-cell">
            <div className="aipb-ctrl-label bts-mono">
              <span>Buyer Persona</span>
            </div>
            <div className="aipb-persona-group" role="group" aria-label="Select buyer persona">
              {PERSONA_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`aipb-persona-btn${persona === opt.id ? ' is-active' : ''}`}
                  aria-pressed={persona === opt.id}
                  onClick={() => handleSelectPersona(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="aipb-ctrl-cell">
            <label htmlFor={goalInputId} className="aipb-ctrl-label bts-mono">
              <span>Optional Pitch Focus</span>
              <span>Zero-PII scrubbed</span>
            </label>
            <input
              id={goalInputId}
              type="text"
              className="bts-input aipb-goal-input"
              maxLength={240}
              placeholder="e.g. DMARC hardening or AI governance wedge"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
            />
          </div>
        </div>

        {/* 3. Zero-PII Privacy Strip */}
        <div className="aipb-privacy-strip">
          <div className="aipb-privacy-copy bts-mono">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>{brief.privacyGuarantee}</span>
          </div>
          <div className="aipb-domain-strip" aria-label="Audited domains in active brief">
            {activeDomains.map((d) => (
              <span key={d.host} className="aipb-domain-chip bts-mono">
                <span className={domainStatusDotClass(d)} aria-hidden="true" />
                <span>{d.host}</span>
                <span>{d.spfLookupCount}/10</span>
              </span>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div className="aipb-notice-bar is-error" role="alert">
            <AlertTriangle size={14} aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!errorMsg && noticeMsg && (
          <div className="aipb-notice-bar bts-mono" role="status">
            <Lock size={13} aria-hidden="true" />
            <span>{noticeMsg}</span>
          </div>
        )}

        {/* 4. Executive Summary KPI Strata */}
        <div className="aipb-exec-strata">
          <div className="aipb-exec-main">
            <span className="aipb-kpi-label bts-mono">Executive Signal Verdict</span>
            <h3 className="aipb-exec-headline">{brief.executiveSummary.headline}</h3>
            <p className="aipb-blindspot-callout">
              <strong className="bts-mono">Extension Blind-Spot Edge: </strong>
              {brief.executiveSummary.extensionBlindSpotEdge}
            </p>
          </div>

          <div className="aipb-kpi-cell">
            <span className="aipb-kpi-label bts-mono">Stack Health Score</span>
            <div className="aipb-kpi-value">
              <span>{brief.executiveSummary.stackHealthScore}</span>
              <span className="aipb-kpi-unit">/ 100</span>
            </div>
            <div className="aipb-meter-track" aria-hidden="true">
              <div className="aipb-meter-fill" style={scoreBarStyle} />
            </div>
            <span className="aipb-kpi-meta bts-mono">
              {activeDomains.length} hosts · {totalObservedVendors} DNS signals
            </span>
          </div>

          <div className="aipb-kpi-cell">
            <span className="aipb-kpi-label bts-mono">Top Risk Level</span>
            <span className={riskBadgeClass(brief.executiveSummary.topRiskLevel)}>
              {brief.executiveSummary.topRiskLevel}
            </span>
            <span className="aipb-kpi-meta bts-mono">
              {PERSONA_OPTIONS.find((p) => p.id === brief.persona)?.title ?? brief.persona}
            </span>
          </div>
        </div>

        {/* 5. Three Evidence-Anchored Pitch Angle Cards */}
        <div className="aipb-section-bar bts-mono">
          <span>EVIDENCE-ANCHORED PITCH ANGLES (3)</span>
          <span>STRICTLY GROUNDED IN VERIFIED DNS RECORDS · ZERO HALLUCINATED VENDORS</span>
        </div>

        <div className="aipb-angles-grid">
          {brief.pitchAngles.map((angle, idx) => {
            const copyId = `angle-${idx}`;
            return (
              <article key={`${idx}-${angle.title}`} className="aipb-angle-card">
                <div className="aipb-angle-top bts-mono">
                  <span className="aipb-angle-idx">ANGLE 0{idx + 1}</span>
                  <span className="aipb-angle-fit">{angle.personaFit}</span>
                </div>

                <h4 className="aipb-angle-title">{angle.title}</h4>

                <div className="aipb-evidence-list" aria-label="Cited DNS evidence">
                  {angle.evidenceCited.map((ev) => (
                    <span key={ev} className="aipb-evidence-chip bts-mono">
                      {ev}
                    </span>
                  ))}
                </div>

                <p className="aipb-angle-copy">{angle.angleCopy}</p>

                <div className="aipb-talktrack">
                  <div className="aipb-talktrack-head bts-mono">
                    <span>Live Talk Track</span>
                    <button
                      type="button"
                      className={`bts-btn bts-btn-ghost bts-btn-sm${copiedKey === copyId ? ' is-copied' : ''}`}
                      onClick={() => void copyText(copyId, angle.talkTrack)}
                    >
                      {copiedKey === copyId ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                      <span>{copiedKey === copyId ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <p>{angle.talkTrack}</p>
                </div>
              </article>
            );
          })}
        </div>

        {/* 6. Lower Split: DMARC/SPF Security Gap Action Card | Multi-Channel Outreach Pack */}
        <div className="aipb-lower-split">
          <div className="aipb-security-pane">
            <div className="aipb-pane-head">
              <h3 className="aipb-pane-title">
                <ShieldAlert size={16} aria-hidden="true" />
                <span>DMARC &amp; RFC 7208 SPF Security Gap Card</span>
              </h3>
              <span className="bts-badge bts-badge-neutral bts-mono">Actionable Audit</span>
            </div>

            <div className={urgentSeverityClass}>
              <span className="aipb-urgent-label bts-mono">Urgent Finding</span>
              <p>{brief.securityGapCard.urgentFinding}</p>
            </div>

            <div className="aipb-gap-grid">
              <div className="aipb-gap-cell">
                <span className="aipb-gap-k bts-mono">DMARC Policy Posture</span>
                <p>{brief.securityGapCard.dmarcRisk}</p>
              </div>
              <div className="aipb-gap-cell">
                <span className="aipb-gap-k bts-mono">SPF 10-Lookup Budget</span>
                <p>{brief.securityGapCard.spfRisk}</p>
              </div>
            </div>

            <div>
              <div className="aipb-ctrl-label bts-mono" style={{ marginBottom: '6px' }}>
                <span>Executive Discovery Questions</span>
              </div>
              <ol className="aipb-questions">
                {brief.securityGapCard.discoveryQuestions.map((question, idx) => (
                  <li key={`${idx}-${question}`}>
                    <span className="aipb-q-num bts-mono">0{idx + 1}</span>
                    <span>{question}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="aipb-outreach-pane">
            <div className="aipb-pane-head">
              <h3 className="aipb-pane-title">
                <Mail size={16} aria-hidden="true" />
                <span>Multi-Channel Outreach Pack</span>
              </h3>
              <span className="bts-badge bts-badge-signal bts-mono">
                {activeChannel === 'cold-email'
                  ? `${brief.outreachPack.coldEmail.wordCount} / 85 words`
                  : activeChannel === 'linkedin-dm'
                    ? `${brief.outreachPack.linkedinDm.charCount} / 280 chars`
                    : `${brief.outreachPack.preCallBrief.length} call bullets`}
              </span>
            </div>

            <div className="aipb-channel-tabs" role="tablist" aria-label="Outreach channel switcher">
              <button
                type="button"
                role="tab"
                aria-selected={activeChannel === 'cold-email'}
                className={`aipb-channel-tab${activeChannel === 'cold-email' ? ' is-active' : ''}`}
                onClick={() => setActiveChannel('cold-email')}
              >
                <Mail size={13} aria-hidden="true" />
                <span>Cold Email</span>
                <span className="aipb-channel-count bts-mono">
                  {brief.outreachPack.coldEmail.wordCount}w
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeChannel === 'linkedin-dm'}
                className={`aipb-channel-tab${activeChannel === 'linkedin-dm' ? ' is-active' : ''}`}
                onClick={() => setActiveChannel('linkedin-dm')}
              >
                <MessageSquare size={13} aria-hidden="true" />
                <span>LinkedIn DM</span>
                <span className="aipb-channel-count bts-mono">
                  {brief.outreachPack.linkedinDm.charCount}c
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeChannel === 'pre-call-brief'}
                className={`aipb-channel-tab${activeChannel === 'pre-call-brief' ? ' is-active' : ''}`}
                onClick={() => setActiveChannel('pre-call-brief')}
              >
                <FileText size={13} aria-hidden="true" />
                <span>Pre-Call Brief</span>
                <span className="aipb-channel-count bts-mono">
                  {brief.outreachPack.preCallBrief.length}
                </span>
              </button>
            </div>

            <div className="aipb-outreach-well" role="tabpanel">
              {activeChannel === 'cold-email' && (
                <>
                  <div className="aipb-email-subject">
                    <span className="bts-mono">SUBJECT</span>
                    <strong>{brief.outreachPack.coldEmail.subject}</strong>
                  </div>
                  <p className="aipb-outreach-body">{brief.outreachPack.coldEmail.body}</p>
                </>
              )}

              {activeChannel === 'linkedin-dm' && (
                <p className="aipb-outreach-body">{brief.outreachPack.linkedinDm.body}</p>
              )}

              {activeChannel === 'pre-call-brief' && (
                <ul className="aipb-precall-list">
                  {brief.outreachPack.preCallBrief.map((bullet, idx) => (
                    <li key={`${idx}-${bullet}`}>
                      <span className="bts-mono">0{idx + 1}</span>
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="aipb-outreach-foot">
              <span className="aipb-kpi-meta bts-mono">
                Grounded strictly in {activeDomains.length} verified DNS host{activeDomains.length === 1 ? '' : 's'}
              </span>
              <div className="aipb-outreach-actions">
                <button
                  type="button"
                  className={`bts-btn bts-btn-signal${copiedKey === 'channel' ? ' is-copied' : ''}`}
                  onClick={() => void copyText('channel', activeOutreachCopyText)}
                >
                  {copiedKey === 'channel' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  <span>
                    {copiedKey === 'channel'
                      ? 'Copied'
                      : activeChannel === 'cold-email'
                        ? 'Copy Cold Email'
                        : activeChannel === 'linkedin-dm'
                          ? 'Copy LinkedIn DM'
                          : 'Copy Pre-Call Brief'}
                  </span>
                </button>
                <button
                  type="button"
                  className="bts-btn bts-btn-secondary"
                  onClick={handleExportMarkdown}
                >
                  <Download size={14} aria-hidden="true" />
                  <span>Export .md</span>
                </button>
              </div>
            </div>

            {showPackUpgrade && (
              <aside
                ref={bridgeOffer.offer}
                className="aipb-pack-bridge"
                data-testid="ai-brief-pack-bridge"
                aria-label="Scale up to 250-domain CSV Pack batches"
              >
                <div className="aipb-bridge-head">
                  <span className="bts-badge bts-badge-signal bts-mono">
                    CSV PACK · $29 ONCE
                  </span>
                  <span className="bts-mono aipb-bridge-compare">
                    vs $200–$295/mo subscriptions
                  </span>
                </div>

                <p className="aipb-bridge-lead">
                  {deferredCount > 0 && uniqueHostCount > FREE_ROWS
                    ? formatDeliverablePackSummary(uniqueHostCount, deferredCount, FREE_ROWS, PACK_ROWS)
                    : 'Running a 250-account territory CSV? Free mode takes 25 manual rounds (10 domains/batch). Unlock 5 × 250-domain batches (1,250 unique domains) in one clean CSV + preserved CRM Account IDs.'}
                </p>

                {isSample120 && (
                  <p className="aipb-bridge-sample-note bts-mono">
                    Replace with your own CSV anytime — credits apply to your real lists.
                  </p>
                )}

                <ul className="aipb-bridge-trust-grid" aria-label="CSV Pack trust details">
                  <li>
                    <strong>Preview</strong>{' '}
                    {onPreviewSample120 ? (
                      <button
                        type="button"
                        className="aipb-bridge-link-btn"
                        onClick={onPreviewSample120}
                      >
                        See a sample 250-row CSV &amp; executive brief
                      </button>
                    ) : (
                      <a href="#workbench">See a sample 250-row CSV &amp; executive brief</a>
                    )}
                  </li>
                  <li>
                    <strong>Delivery</strong> After confirmation, open CSV Studio and reselect your file if needed.
                  </li>
                  <li>
                    <strong>One-time</strong> One payment — $29 USD before tax for 5 batches of up to 250 unique domains each (1,250 total). No subscription. Credits never expire.
                  </li>
                  <li>
                    <strong>Privacy</strong> Your CSV and CRM Account IDs stay in your browser. DNS providers only receive the domains you check.
                  </li>
                </ul>

                <p className="aipb-bridge-account bts-mono">
                  {billing?.account
                    ? 'Check your account before continuing to Waffo.'
                    : 'No account required — pay $29 once via Waffo with optional backup email or recovery code.'}
                </p>

                <div className="aipb-bridge-actions">
                  <button
                    ref={bridgeOffer.action}
                    type="button"
                    className="bts-btn bts-btn-signal"
                    onClick={() => {
                      bridgeOffer.funnel.bridgeCta('ai_brief', 'buy_cta_click');
                      if (onViewPack) {
                        onViewPack();
                      } else {
                        window.location.assign('/pricing/#csv-pack');
                      }
                    }}
                  >
                    Review CSV Pack — $29 once (5 × 250 domains)
                  </button>
                  <button
                    type="button"
                    className="bts-btn bts-btn-secondary"
                    onClick={() => {
                      bridgeOffer.funnel.bridgeCta('ai_brief', 'free_continue');
                      if (deferredCount > 0 && onScanNextSlice) {
                        onScanNextSlice();
                      } else {
                        document.getElementById('workbench')?.scrollIntoView({ behavior: 'smooth' });
                      }
                    }}
                  >
                    Scan the next 10 domains free
                  </button>
                </div>
              </aside>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default AiProspectBriefPanel;
