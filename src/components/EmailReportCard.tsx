import { useId, useMemo, useState, type FormEvent } from 'react';
import { Mail, CheckCircle2, AlertCircle } from 'lucide-react';
import { getDetectedVendors } from '../engine/domainSignals';
import type { DomainScanResult } from '../engine/types';

export interface EmailReportCardProps {
  sourcePath: '/' | '/csv-tech-stack-checker/';
  results: Record<string, DomainScanResult>;
  isSnapshot: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function EmailReportCard({ sourcePath, results, isSnapshot }: EmailReportCardProps) {
  const emailId = useId();
  const optInId = useId();
  const hpId = useId();
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const summary = useMemo(() => {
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!EMAIL_RE.test(trimmed)) {
      setStatus({ kind: 'err', text: 'Enter a valid work or personal email address.' });
      return;
    }
    setSubmitting(true);
    setStatus(null);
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
        | { ok?: boolean; emailed?: boolean; error?: string }
        | null;
      if (!response.ok || !payload?.ok) {
        setStatus({
          kind: 'err',
          text: payload?.error === 'INVALID_EMAIL'
            ? 'Check the email format and try again.'
            : 'Unable to save your report request right now. Please retry shortly.',
        });
        return;
      }
      setStatus({
        kind: 'ok',
        text: payload.emailed
          ? 'Sent. Check your inbox for your Tech Stack CSV summary.'
          : 'Saved. Your Tech Stack CSV summary request is queued for delivery.',
      });
      setEmail('');
      setWebsite('');
      setMarketingOptIn(false);
    } catch {
      setStatus({ kind: 'err', text: 'Network error while submitting. Check your connection and retry.' });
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
              Receive a concise summary of detected vendor counts, SPF lookup warnings, and CSV
              rejoin steps. Only your email and aggregate summary counts are sent — uploaded CRM
              columns stay strictly in your browser.
            </p>
          </div>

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
                    if (status) setStatus(null);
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
                className={`bts-email-status is-${status.kind}`}
                role={status.kind === 'err' ? 'alert' : 'status'}
              >
                {status.kind === 'ok' ? (
                  <CheckCircle2 size={14} aria-hidden="true" />
                ) : (
                  <AlertCircle size={14} aria-hidden="true" />
                )}
                <span>{status.text}</span>
              </p>
            )}
          </form>
        </div>
      </div>
    </section>
  );
}
