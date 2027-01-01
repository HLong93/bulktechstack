import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Check, CheckCircle2, Copy, Mail } from 'lucide-react';
import { getDetectedVendors } from '../engine/domainSignals';
import type { DomainScanResult } from '../engine/types';

export interface EmailReportCardProps {
  sourcePath: '/' | '/csv-tech-stack-checker/';
  results: Record<string, DomainScanResult>;
  isSnapshot: boolean;
}

export interface EmailReportSummary {
  hostCount: number;
  vendorSignals: number;
  spfWarnings: number;
  topVendors: string[];
  isSnapshot: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Formats the shareable run summary containing only aggregate counts and up to
 * 8 top detected vendor names — never email addresses, domain names, or CRM columns.
 */
export function formatEmailReportSummary(summary: EmailReportSummary): string {
  const lines = [
    'BulkTechStack Tech Stack CSV Summary',
    `Scanned domains: ${summary.hostCount} unique ${summary.hostCount === 1 ? 'domain' : 'domains'}`,
    `Detected vendor signals: ${summary.vendorSignals}`,
    `SPF warnings: ${summary.spfWarnings}`,
  ];
  const top = summary.topVendors.slice(0, 8);
  if (top.length > 0) {
    lines.push(`Top detected vendors (up to 8): ${top.join(', ')}`);
  }
  lines.push('CRM CSV columns and domain lists are not included.');
  return lines.join('\n');
}

type ReportStatus = { kind: 'ok' | 'warn' | 'err'; text: string } | null;

export function EmailReportCard({ sourcePath, results, isSnapshot }: EmailReportCardProps) {
  const emailId = useId();
  const optInId = useId();
  const hpId = useId();
  const summaryBoxId = useId();
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<ReportStatus>(null);
  const [fallbackSummary, setFallbackSummary] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const summaryRef = useRef<HTMLTextAreaElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const prevFingerprintRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const summary = useMemo<EmailReportSummary>(() => {
    const list = Object.values(results);
    const vendorCounts = new Map<string, number>();
    let vendorSignals = 0;
    let spfWarnings = 0;
    for (const item of list) {
      const detected = getDetectedVendors(item);
      vendorSignals += detected.length;
      for (const sig of detected) {
        vendorCounts.set(sig.name, (vendorCounts.get(sig.name) ?? 0) + 1);
      }
      if (item.spfAudit && (item.spfAudit.status === 'overflow' || item.spfAudit.status === 'warning')) {
        spfWarnings += 1;
      }
    }
    const topVendors = [...vendorCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8)
      .map(([name]) => name);
    return {
      hostCount: list.length,
      vendorSignals,
      spfWarnings,
      topVendors,
      isSnapshot,
    };
  }, [results, isSnapshot]);

  const summaryFingerprint = useMemo(() => formatEmailReportSummary(summary), [summary]);

  useEffect(() => {
    if (prevFingerprintRef.current !== null && prevFingerprintRef.current !== summaryFingerprint) {
      setFallbackSummary(null);
      setCopyState('idle');
      setStatus((prev) => (prev && prev.kind !== 'err' ? null : prev));
    }
    prevFingerprintRef.current = summaryFingerprint;
  }, [summaryFingerprint]);

  async function handleCopySummary() {
    if (!fallbackSummary) return;
    let copied = false;
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      try {
        await navigator.clipboard.writeText(fallbackSummary);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied && summaryRef.current) {
      summaryRef.current.focus();
      summaryRef.current.select();
      try {
        copied = typeof document.execCommand === 'function' && document.execCommand('copy');
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopyState('copied');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopyState('idle'), 2200);
    } else {
      if (summaryRef.current) {
        summaryRef.current.focus();
        summaryRef.current.select();
      }
      setCopyState('manual');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const trimmed = email.trim();
    if (!EMAIL_RE.test(trimmed)) {
      setStatus({ kind: 'err', text: 'Enter a valid work or personal email address.' });
      return;
    }
    setSubmitting(true);
    setStatus(null);
    setFallbackSummary(null);
    setCopyState('idle');
    const submittedSummary = formatEmailReportSummary(summary);
    try {
      const response = await fetch('/api/email-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmed,
          website,
          sourcePath,
          marketingOptIn,
          summary,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; stored?: boolean; emailed?: boolean; error?: string }
        | null;
      if (!response.ok || payload?.ok !== true) {
        setStatus({
          kind: 'err',
          text:
            payload?.error === 'INVALID_EMAIL'
              ? 'Check the email format and try again.'
              : 'Unable to submit your report request right now. Export your CSV locally or retry shortly.',
        });
        return;
      }
      if (payload.emailed === true) {
        setStatus({
          kind: 'ok',
          text: 'Sent. Check your inbox for your Tech Stack CSV summary.',
        });
        setEmail('');
        setWebsite('');
        setMarketingOptIn(false);
        return;
      }

      setFallbackSummary(submittedSummary);
      if (payload.stored === true) {
        setStatus({
          kind: 'warn',
          text: "Saved, but the email wasn't sent yet. Export your CSV locally or copy the summary below.",
        });
        setEmail('');
        setWebsite('');
        setMarketingOptIn(false);
      } else {
        setStatus({
          kind: 'warn',
          text: "The email wasn't sent. Export your CSV locally or copy the summary below.",
        });
      }
    } catch {
      setStatus({
        kind: 'err',
        text: 'Network error while submitting. Check your connection and retry.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      className="bts-email-band"
      data-clarity-mask="true"
      aria-label="Email tech stack CSV summary"
    >
      <div className="bts-container-wide">
        <div className="bts-email-shell">
          <div className="bts-email-copy">
            <div className="bts-email-eyebrow bts-mono">
              <Mail size={13} aria-hidden="true" />
              <span>FIRST-PARTY REPORT DISPATCH</span>
              {summary.hostCount > 0 && (
                <span className="bts-badge bts-badge-signal bts-mono">
                  {summary.hostCount} {summary.hostCount === 1 ? 'host' : 'hosts'} · {summary.vendorSignals} signals
                </span>
              )}
            </div>
            <h2 className="bts-email-title">Email me my Tech Stack CSV summary</h2>
            <p className="bts-email-lead">
              Request a summary with your scanned domain count, detected vendor signal count, SPF
              warning count, and up to 8 top detected vendor names. Your domain list and uploaded
              CRM CSV stay in this browser and are never attached.
            </p>
          </div>

          <div style={{ display: 'grid', gap: '10px', minWidth: 0 }}>
            <form
              className="bts-email-form"
              data-clarity-mask="true"
              onSubmit={handleSubmit}
              noValidate
            >
              <div className="bts-hp-field" aria-hidden="true">
                <label htmlFor={hpId}>Website</label>
                <input
                  id={hpId}
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              <div className="bts-email-row">
                <div className="bts-email-field">
                  <label className="bts-email-label bts-mono" htmlFor={emailId}>
                    Work email
                  </label>
                  <input
                    id={emailId}
                    className="bts-input"
                    data-clarity-mask="true"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="revops@company.com"
                    value={email}
                    disabled={submitting}
                    aria-invalid={status?.kind === 'err' ? true : undefined}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (status?.kind === 'err') setStatus(null);
                    }}
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="bts-btn bts-btn-primary bts-email-submit"
                  disabled={submitting}
                >
                  {submitting ? 'Sending…' : 'Email CSV summary'}
                </button>
              </div>

              <label className="bts-email-optin" htmlFor={optInId}>
                <input
                  id={optInId}
                  type="checkbox"
                  checked={marketingOptIn}
                  disabled={submitting}
                  onChange={(e) => setMarketingOptIn(e.target.checked)}
                />
                <span>Send me occasional DNS &amp; enrichment workflow updates (unsubscribe anytime)</span>
              </label>

              {status && (
                <p
                  className={`bts-email-status${status.kind === 'ok' ? ' is-ok' : status.kind === 'err' ? ' is-err' : ''}`}
                  role={status.kind === 'err' ? 'alert' : 'status'}
                  style={
                    status.kind === 'warn'
                      ? {
                          alignItems: 'flex-start',
                          background: 'var(--bts-bg-wire)',
                          border: '1px solid var(--bts-status-warn-dot)',
                          color: 'var(--bts-status-warn)',
                        }
                      : undefined
                  }
                >
                  {status.kind === 'ok' ? (
                    <CheckCircle2 size={14} style={{ flexShrink: 0 }} aria-hidden="true" />
                  ) : (
                    <AlertCircle
                      size={14}
                      style={{ flexShrink: 0, marginTop: status.kind === 'warn' ? '2px' : undefined }}
                      aria-hidden="true"
                    />
                  )}
                  <span>{status.text}</span>
                </p>
              )}
            </form>

            {fallbackSummary && (
              <div
                style={{
                  display: 'grid',
                  gap: '8px',
                  padding: '10px 12px',
                  border: 'var(--bd)',
                  background: 'var(--bts-bg-base)',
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
                  <label
                    htmlFor={summaryBoxId}
                    className="bts-mono"
                    style={{ fontSize: '0.72rem', color: 'var(--bts-ink-muted)' }}
                  >
                    Run summary (local copy)
                  </label>
                  <button
                    type="button"
                    className={`bts-btn bts-btn-secondary bts-btn-sm${copyState === 'copied' ? ' is-copied' : ''}`}
                    onClick={() => void handleCopySummary()}
                  >
                    {copyState === 'copied' ? (
                      <>
                        <Check size={13} aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy size={13} aria-hidden="true" />
                        <span>Copy summary</span>
                      </>
                    )}
                  </button>
                </div>

                <textarea
                  id={summaryBoxId}
                  ref={summaryRef}
                  readOnly
                  className="bts-textarea"
                  aria-label="Tech Stack CSV summary"
                  rows={7}
                  value={fallbackSummary}
                  onFocus={(e) => e.currentTarget.select()}
                  style={{
                    minHeight: '158px',
                    fontSize: '0.78rem',
                    lineHeight: 1.5,
                  }}
                />

                {copyState === 'manual' && (
                  <p
                    role="status"
                    style={{
                      margin: 0,
                      fontSize: '0.78rem',
                      color: 'var(--bts-ink-secondary)',
                    }}
                  >
                    Clipboard access is unavailable. Select and copy the summary text above.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
