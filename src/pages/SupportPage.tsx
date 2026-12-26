import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  FileSearch,
  Mail,
  MessageSquare,
  Rocket,
  Send,
} from 'lucide-react';

export interface SupportPageProps {
  onNavigate: (path: string) => void;
  initialTopic?: string;
}

interface TopicOption {
  id: string;
  label: string;
  meta: string;
}

const TOPIC_OPTIONS: readonly TopicOption[] = [
  { id: 'launch', label: 'Launch notification', meta: 'One email when CSV Pack, Pro, or Agency opens' },
  { id: 'signal', label: 'Vendor signature request', meta: 'Suggest a missing DNS fingerprint or fix a rule' },
  { id: 'csv', label: 'CSV workflow & formatting', meta: 'Help with column mapping or CRM exports' },
  { id: 'billing', label: 'Billing & invoicing', meta: 'Questions about VAT/tax receipts or refunds' },
  { id: 'general', label: 'General feedback', meta: 'Product notes, partnerships, or bug reports' },
];

const DRAFT_STORAGE_KEY = 'bts_support_drafts';

function resolveInitialTopic(raw?: string): string {
  if (!raw) return 'general';
  const normalized = raw.trim().toLowerCase();
  const match = TOPIC_OPTIONS.find((item) => item.id === normalized);
  return match ? match.id : 'general';
}

export function SupportPage({ onNavigate, initialTopic }: SupportPageProps) {
  const [topicId, setTopicId] = useState<string>(() => resolveInitialTopic(initialTopic));
  const [topicOpen, setTopicOpen] = useState(false);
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
  } | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTopicId(resolveInitialTopic(initialTopic));
  }, [initialTopic]);

  useEffect(() => {
    if (!topicOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setTopicOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTopicOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [topicOpen]);

  const activeTopic = TOPIC_OPTIONS.find((t) => t.id === topicId) ?? TOPIC_OPTIONS[0];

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
        savedAt: new Date().toUTCString(),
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
    });
  };

  const handleCopyDraft = async () => {
    if (!submittedRef) return;
    try {
      await navigator.clipboard.writeText(submittedRef.plainDraft);
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 1800);
    } catch {
      setCopiedDraft(false);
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
    <div style={{ position: 'relative', zIndex: 10 }}>
      <section className="bts-page-hero">
        <div className="bts-container-wide">
          <h1 className="bts-page-title">Contact the BulkTechStack team</h1>
          <p className="bts-page-lead">
            Questions about a DNS signal, CSV import edge case, or launch availability go directly
            to the small team building and maintaining the scanner.
          </p>
        </div>
      </section>

      <section className="bts-section">
        <div className="bts-container-wide">
          <div className="bts-support-grid">
            {/* Left column: honest form */}
            <div
              className="bts-glass"
              style={{
                padding: '24px',
                borderRadius: 'var(--bts-radius-md)',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
              }}
            >
              <div>
                <h2
                  className="bts-display"
                  style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600 }}
                >
                  Compose a note
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: '0.84375rem', color: 'var(--bts-ink-muted)' }}>
                  Because this app runs strictly client-side with no remote form backend, submitting
                  saves your draft locally and prepares a ready-to-send email link.
                </p>
              </div>

              {submittedRef ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="bts-alert bts-alert-ok" role="status">
                    <Check size={17} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                    <div>
                      <strong>Draft prepared for {submittedRef.topicLabel}.</strong>{' '}
                      {submittedRef.savedLocally
                        ? 'Saved in your browser storage only—nothing has been transmitted to a server yet.'
                        : 'Ready to send via your email client below.'}
                    </div>
                  </div>

                  <pre className="bts-code-line" style={{ margin: 0 }}>
                    {submittedRef.plainDraft}
                  </pre>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    <a href={submittedRef.mailtoHref} className="bts-btn bts-btn-primary">
                      <Mail size={15} />
                      Open in email app
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyDraft}
                      className={`bts-btn bts-btn-secondary ${copiedDraft ? 'is-copied' : ''}`}
                    >
                      {copiedDraft ? <Check size={15} /> : <Copy size={15} />}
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
                  {/* Custom smoked-glass topic popover (ZERO native <select>) */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label
                      id="bts-contact-topic-label"
                      style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--bts-ink-secondary)' }}
                    >
                      Topic
                    </label>
                    <div className="bts-popover-wrap" ref={popoverRef} style={{ width: '100%' }}>
                      <button
                        type="button"
                        aria-labelledby="bts-contact-topic-label"
                        aria-haspopup="listbox"
                        aria-expanded={topicOpen}
                        className="bts-popover-trigger"
                        onClick={() => setTopicOpen((prev) => !prev)}
                        style={{ width: '100%', height: '38px' }}
                      >
                        <span className="bts-truncate">{activeTopic.label}</span>
                        <ChevronDown size={15} className="bts-popover-chevron" aria-hidden="true" />
                      </button>

                      {topicOpen && (
                        <div
                          className="bts-popover-menu"
                          role="listbox"
                          aria-label="Contact topic"
                          style={{ width: '100%', maxWidth: 'none' }}
                        >
                          {TOPIC_OPTIONS.map((option) => {
                            const selected = option.id === topicId;
                            return (
                              <button
                                key={option.id}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                className={`bts-popover-item ${selected ? 'is-selected' : ''}`}
                                onClick={() => {
                                  setTopicId(option.id);
                                  setTopicOpen(false);
                                }}
                              >
                                <span style={{ minWidth: 0 }}>
                                  <span style={{ display: 'block' }}>{option.label}</span>
                                  <span className="bts-popover-item-meta">{option.meta}</span>
                                </span>
                                {selected && <Check size={14} style={{ flexShrink: 0 }} />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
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
                      style={{ fontFamily: 'var(--bts-font-sans)', fontSize: '0.875rem', minHeight: '120px' }}
                      placeholder={
                        topicId === 'launch'
                          ? 'Optional: tell us which plan fits your team (CSV Pack, Pro, or Agency).'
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

                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
                    <button type="submit" className="bts-btn bts-btn-primary">
                      <Send size={15} />
                      Prepare message
                    </button>
                    <a
                      href="mailto:hello@bulktechstack.com"
                      style={{ fontSize: '0.84375rem', color: 'var(--bts-link)' }}
                    >
                      Or email hello@bulktechstack.com directly
                    </a>
                  </div>
                </form>
              )}
            </div>

            {/* Right column: 3 concise guidance cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <article
                className="bts-surface"
                style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                  <Rocket size={17} style={{ color: 'var(--bts-emerald-bright)' }} aria-hidden="true" />
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>
                    Launch notifications
                  </h3>
                </div>
                <p style={{ margin: 0, fontSize: '0.875rem', lineHeight: 1.58, color: 'var(--bts-ink-muted)' }}>
                  Select <strong style={{ color: 'var(--bts-ink-primary)' }}>Launch notification</strong>{' '}
                  to get a single message once paid checkout opens for CSV Pack, Pro, or Agency. No
                  drip newsletters or sales sequences.
                </p>
              </article>

              <article
                className="bts-surface"
                style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                  <FileSearch size={17} style={{ color: 'var(--bts-cat-cloud-fg)' }} aria-hidden="true" />
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>
                    Reporting a DNS mismatch
                  </h3>
                </div>
                <p style={{ margin: 0, fontSize: '0.875rem', lineHeight: 1.58, color: 'var(--bts-ink-muted)' }}>
                  Include the domain name, record type (<span className="bts-mono">TXT</span>,{' '}
                  <span className="bts-mono">MX</span>, <span className="bts-mono">NS</span>, or{' '}
                  <span className="bts-mono">CNAME</span>), and the resolver tag shown in the
                  forensic drawer. We validate every report against public DoH output.
                </p>
                <a
                  href="/about/"
                  onClick={(e) => go(e, '/about/')}
                  style={{ fontSize: '0.84375rem', marginTop: '2px' }}
                >
                  Review the confidence rubric
                </a>
              </article>

              <article
                className="bts-surface"
                style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                  <MessageSquare size={17} style={{ color: 'var(--bts-cat-ai-fg)' }} aria-hidden="true" />
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>
                    CSV &amp; agency workflows
                  </h3>
                </div>
                <p style={{ margin: 0, fontSize: '0.875rem', lineHeight: 1.58, color: 'var(--bts-ink-muted)' }}>
                  Working with unusual CRM column headers, multi-region account lists, or custom
                  white-label brief exports? Paste the header row only—never send confidential
                  customer records over email.
                </p>
                <a
                  href="/csv-tech-stack-checker/"
                  onClick={(e) => go(e, '/csv-tech-stack-checker/')}
                  style={{ fontSize: '0.84375rem', marginTop: '2px' }}
                >
                  Test in CSV Studio
                </a>
              </article>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
