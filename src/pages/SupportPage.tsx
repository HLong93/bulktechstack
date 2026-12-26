import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Mail, Send } from 'lucide-react';
import { GlassSelect, type GlassSelectOption } from '../components/GlassSelect';
import { formatHumanUtcDateTime } from '../engine/outreachTemplates';

export interface SupportPageProps {
  onNavigate: (path: string) => void;
  initialTopic?: string;
}

const TOPIC_OPTIONS: readonly GlassSelectOption[] = [
  {
    value: 'launch',
    label: 'Launch notification',
    meta: 'One email when CSV Pack, Pro, or Agency opens',
  },
  {
    value: 'signal',
    label: 'Vendor signature request',
    meta: 'Suggest a missing DNS fingerprint or fix a rule',
  },
  {
    value: 'csv',
    label: 'CSV workflow and formatting',
    meta: 'Help with column mapping or CRM exports',
  },
  {
    value: 'billing',
    label: 'Billing and invoicing',
    meta: 'Questions about VAT/tax receipts or refunds',
  },
  {
    value: 'general',
    label: 'General feedback',
    meta: 'Product notes, partnerships, or bug reports',
  },
];

const DRAFT_STORAGE_KEY = 'bts_support_drafts';

function resolveInitialTopic(raw?: string): string {
  if (!raw) return 'general';
  const normalized = raw.trim().toLowerCase();
  const match = TOPIC_OPTIONS.find((item) => item.value === normalized);
  return match ? match.value : 'general';
}

function fallbackCopyText(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function SupportPage({ onNavigate, initialTopic }: SupportPageProps) {
  const [topicId, setTopicId] = useState<string>(() => resolveInitialTopic(initialTopic));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [domainContext, setDomainContext] = useState('');
  const [message, setMessage] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<{
    topicLabel: string;
    mailtoHref: string;
    plainDraft: string;
    savedLocally: boolean;
    savedLabel: string;
  } | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  useEffect(() => {
    setTopicId(resolveInitialTopic(initialTopic));
  }, [initialTopic]);

  const activeTopic = useMemo(
    () => TOPIC_OPTIONS.find((t) => t.value === topicId) ?? TOPIC_OPTIONS[0],
    [topicId]
  );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setValidationError(null);

    const cleanEmail = email.trim();
    const cleanMessage = message.trim();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setValidationError('Enter a valid reply email address.');
      return;
    }
    if (topicId !== 'launch' && cleanMessage.length < 8) {
      setValidationError('Include a short note so we can respond with something useful.');
      return;
    }

    const subject = `[BulkTechStack] ${activeTopic.label}`;
    const bodyLines = [
      `Topic: ${activeTopic.label}`,
      name.trim() ? `Name: ${name.trim()}` : null,
      `Reply-To: ${cleanEmail}`,
      domainContext.trim() ? `Domain / CSV note: ${domainContext.trim()}` : null,
      '',
      cleanMessage || 'Please notify me once paid checkout opens for BulkTechStack.',
    ].filter((line): line is string => line !== null);

    const plainDraft = `${subject}\n\n${bodyLines.join('\n')}`;
    const mailtoHref = `mailto:hello@bulktechstack.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyLines.join('\n'))}`;
    const savedLabel = formatHumanUtcDateTime(new Date().toISOString());

    let savedLocally = false;
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      const list = raw ? (JSON.parse(raw) as unknown[]) : [];
      list.unshift({
        topicId,
        name: name.trim(),
        email: cleanEmail,
        domainContext: domainContext.trim(),
        message: cleanMessage,
        savedAt: savedLabel,
      });
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(list.slice(0, 10)));
      savedLocally = true;
    } catch {
      savedLocally = false;
    }

    setSubmittedRef({
      topicLabel: activeTopic.label,
      mailtoHref,
      plainDraft,
      savedLocally,
      savedLabel,
    });
  };

  const handleCopyDraft = async () => {
    if (!submittedRef) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(submittedRef.plainDraft);
      ok = true;
    } catch {
      ok = fallbackCopyText(submittedRef.plainDraft);
    }
    if (ok) {
      setCopiedDraft(true);
      window.setTimeout(() => setCopiedDraft(false), 1800);
    }
  };

  const go = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onNavigate(path);
  };

  return (
    <div>
      <section className="bts-page-head">
        <div className="bts-container-wide">
          <h1 className="bts-page-title">Contact the BulkTechStack team</h1>
          <p className="bts-page-lead">
            Questions about a DNS signal, CSV import edge case, or launch availability go directly
            to the small team building and maintaining the observatory.
          </p>
        </div>
      </section>

      <section className="bts-section">
        <div className="bts-container-wide">
          <div className="support-grid">
            {/* Left column: honest local-draft composer */}
            <div className="support-form-pane">
              <div>
                <h2 className="bts-display" style={{ margin: 0, fontSize: '1.25rem' }}>
                  Compose a note
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--bts-ink-muted)' }}>
                  Because BulkTechStack runs strictly client-side with zero remote form backend,
                  submitting saves your draft locally and prepares a ready-to-send email link.
                </p>
              </div>

              {submittedRef ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="bts-alert bts-alert-ok" role="status">
                    <Check size={16} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                    <div>
                      <strong>Draft prepared for {submittedRef.topicLabel}.</strong>{' '}
                      {submittedRef.savedLocally
                        ? `Saved locally in your browser (${submittedRef.savedLabel}) — nothing has been transmitted to a server.`
                        : 'Ready to send via your email client below.'}
                    </div>
                  </div>

                  <pre className="meth-wire-block">{submittedRef.plainDraft}</pre>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    <a href={submittedRef.mailtoHref} className="bts-btn bts-btn-primary">
                      <Mail size={15} aria-hidden="true" />
                      Open in email app
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyDraft}
                      className={`bts-btn bts-btn-secondary ${copiedDraft ? 'is-copied' : ''}`}
                    >
                      {copiedDraft ? (
                        <Check size={15} aria-hidden="true" />
                      ) : (
                        <Copy size={15} aria-hidden="true" />
                      )}
                      {copiedDraft ? 'Copied draft' : 'Copy message'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubmittedRef(null)}
                      className="bts-btn bts-btn-ghost"
                    >
                      Edit draft
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  noValidate
                  style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label
                      id="bts-contact-topic-label"
                      style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--bts-ink-secondary)' }}
                    >
                      Topic
                    </label>
                    <GlassSelect
                      options={TOPIC_OPTIONS}
                      value={topicId}
                      onChange={setTopicId}
                      ariaLabelledBy="bts-contact-topic-label"
                      fullWidth={true}
                    />
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                      gap: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label
                        htmlFor="bts-contact-name"
                        style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--bts-ink-secondary)' }}
                      >
                        Name (optional)
                      </label>
                      <input
                        id="bts-contact-name"
                        type="text"
                        className="bts-input"
                        placeholder="Maya Lin"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label
                        htmlFor="bts-contact-email"
                        style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--bts-ink-secondary)' }}
                      >
                        Work email
                      </label>
                      <input
                        id="bts-contact-email"
                        type="email"
                        required
                        className="bts-input"
                        placeholder="maya@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label
                      htmlFor="bts-contact-domain"
                      style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--bts-ink-secondary)' }}
                    >
                      Example domain or CSV header (optional)
                    </label>
                    <input
                      id="bts-contact-domain"
                      type="text"
                      className="bts-input bts-mono"
                      placeholder="example.com · Company Website"
                      value={domainContext}
                      onChange={(e) => setDomainContext(e.target.value)}
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label
                      htmlFor="bts-contact-message"
                      style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--bts-ink-secondary)' }}
                    >
                      Message
                    </label>
                    <textarea
                      id="bts-contact-message"
                      className="bts-textarea"
                      style={{ fontFamily: 'var(--bts-font-sans)', fontSize: '0.875rem', minHeight: '124px' }}
                      placeholder={
                        topicId === 'launch'
                          ? 'Optional: tell us which tier fits your team (CSV Pack, Pro, or Agency).'
                          : 'Share what you were scanning, the record type involved, and what you expected to see.'
                      }
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                    />
                  </div>

                  {validationError && (
                    <div className="bts-alert bts-alert-error" role="alert">
                      {validationError}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
                    <button type="submit" className="bts-btn bts-btn-primary">
                      <Send size={15} aria-hidden="true" />
                      Prepare message
                    </button>
                    <a
                      href="mailto:hello@bulktechstack.com"
                      style={{ fontSize: '0.84rem' }}
                    >
                      Or email hello@bulktechstack.com directly
                    </a>
                  </div>
                </form>
              )}
            </div>

            {/* Right column: hairline channel guidance */}
            <div className="support-info-pane">
              <div className="support-channel-row" style={{ paddingTop: 0 }}>
                <h3 className="bts-display" style={{ margin: 0, fontSize: '1.0625rem' }}>
                  Launch notifications
                </h3>
                <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.55, color: 'var(--bts-ink-secondary)' }}>
                  Select <strong style={{ color: 'var(--bts-ink-primary)' }}>Launch notification</strong>{' '}
                  to receive a single email once paid checkout opens for CSV Pack, Pro, or Agency.
                  Zero drip newsletters or sales sequences.
                </p>
              </div>

              <div className="support-channel-row">
                <h3 className="bts-display" style={{ margin: 0, fontSize: '1.0625rem' }}>
                  Reporting a DNS mismatch
                </h3>
                <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.55, color: 'var(--bts-ink-secondary)' }}>
                  Include the domain name, record type (<span className="bts-mono">TXT</span>,{' '}
                  <span className="bts-mono">MX</span>, <span className="bts-mono">NS</span>,{' '}
                  <span className="bts-mono">CAA</span>, <span className="bts-mono">CNAME</span>, or{' '}
                  <span className="bts-mono">SUB</span>), and the resolver tag shown in the
                  forensic inspector. Every report is checked against live public DoH output.
                </p>
                <a href="/about/#confidence" onClick={(e) => go(e, '/about/#confidence')} style={{ fontSize: '0.8125rem', marginTop: '4px' }}>
                  Review the confidence rubric
                </a>
              </div>

              <div className="support-channel-row" style={{ borderBottom: 0 }}>
                <h3 className="bts-display" style={{ margin: 0, fontSize: '1.0625rem' }}>
                  CSV and agency workflows
                </h3>
                <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.55, color: 'var(--bts-ink-secondary)' }}>
                  Working with unusual CRM column headers, multi-region account lists, or custom
                  white-label plate exports? Paste the header row only — never email confidential
                  customer records.
                </p>
                <a
                  href="/csv-tech-stack-checker/"
                  onClick={(e) => go(e, '/csv-tech-stack-checker/')}
                  style={{ fontSize: '0.8125rem', marginTop: '4px' }}
                >
                  Test in CSV Studio
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
