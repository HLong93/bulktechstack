import React from 'react';

export type LegalPageKind = 'privacy' | 'terms' | 'refunds' | 'cookies';

export interface LegalPageProps {
  kind: LegalPageKind;
  onNavigate: (path: string) => void;
}

interface LegalSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

interface LegalDocument {
  title: string;
  summary: string;
  updated: string;
  sections: LegalSection[];
}

const LEGAL_DOCS: Record<LegalPageKind, LegalDocument> = {
  privacy: {
    title: 'Privacy Policy',
    summary:
      'BulkTechStack runs DNS lookups directly inside your browser. Domain lists and uploaded CSV files are not transmitted to or stored on BulkTechStack servers.',
    updated: 'Updated December 2026',
    sections: [
      {
        heading: 'Browser-local processing',
        paragraphs: [
          'When you inspect domains or load a CSV file, parsing, deduplication, signal matching, outreach drafting, and PNG brief rendering execute locally in browser memory.',
          'To resolve public DNS records, your browser connects directly to fixed public DNS-over-HTTPS (DoH) endpoints: dns.google and cloudflare-dns.com. Those requests are made with credentials omitted and without referrer headers, and are governed by each resolver operator’s respective privacy terms.',
        ],
      },
      {
        heading: 'Local browser storage',
        paragraphs: [
          'We store a small set of functional preferences in your browser localStorage so the interface remembers your choices across visits:',
        ],
        bullets: [
          'bts_theme — saves your Obsidian or Daylight interface theme.',
          'bts_audio_enabled — stores whether optional Web Audio telemetry pings are muted or enabled (muted by default).',
          'bts_support_drafts — stores drafts you explicitly compose on the Contact page while no remote form backend is active.',
        ],
      },
      {
        heading: 'What we do not collect',
        paragraphs: [
          'BulkTechStack does not sell personal data, does not run advertising trackers or session-replay scripts, and does not retain copies of uploaded CRM files or exported briefs.',
        ],
      },
      {
        heading: 'Questions & requests',
        paragraphs: [
          'If you email hello@bulktechstack.com directly, we use your message solely to respond to your inquiry or record a requested launch notification.',
        ],
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    summary:
      'Practical rules for using BulkTechStack’s DNS-over-HTTPS observatory, CSV studio, and exported intelligence briefs.',
    updated: 'Updated December 2026',
    sections: [
      {
        heading: 'Scope of the service',
        paragraphs: [
          'BulkTechStack provides read-only inspection of publicly published DNS records (MX, CNAME, TXT, NS, and _dmarc TXT) to highlight likely B2B vendor fingerprints and email authentication policies.',
          'All named vendors remain the trademarks of their respective owners. BulkTechStack is independent of, and not endorsed by or affiliated with, any vendor listed in the catalog.',
        ],
      },
      {
        heading: 'Accuracy & verification',
        paragraphs: [
          'Public DNS records can change at any time, reflect legacy configurations, or fail to capture personal seats and client-side scripts. Always treat detected signals as research indicators rather than guaranteed proof of active paid subscriptions.',
        ],
      },
      {
        heading: 'Acceptable use',
        paragraphs: [
          'You agree to use BulkTechStack in compliance with applicable law, anti-spam rules, and the acceptable-use policies of public DoH resolvers. Do not attempt to abuse the client interface for denial-of-service traffic or unauthorized network probing.',
        ],
      },
      {
        heading: 'Paid plans & availability',
        paragraphs: [
          'Paid checkout for CSV Pack, Pro, and Agency is currently paused pending launch billing completion. Any pricing displayed on the Pricing page reflects planned launch tiers and may be revised before billing opens.',
        ],
      },
    ],
  },
  refunds: {
    title: 'Refund Policy',
    summary:
      'Clear refund commitments for future CSV Pack purchases and recurring Pro or Agency subscriptions.',
    updated: 'Updated December 2026',
    sections: [
      {
        heading: 'Current checkout status',
        paragraphs: [
          'Self-serve paid checkout is currently paused. No credit card charges are collected through BulkTechStack today, and the Free Observatory remains available without payment.',
        ],
      },
      {
        heading: 'Undelivered or duplicate charges',
        paragraphs: [
          'Once paid plans open, any duplicate charge, billing error, or paid CSV Pack / subscription that cannot be delivered or provisioned promptly qualifies for a full refund to the original payment method.',
        ],
      },
      {
        heading: 'One-time CSV Packs',
        paragraphs: [
          'Because CSV Pack credits do not expire, unused packs can be refunded within 14 days of purchase if you have not consumed the credits. Partially consumed packs are evaluated fairly based on actual usage and technical issues.',
        ],
      },
      {
        heading: 'Subscriptions & cancellations',
        paragraphs: [
          'Monthly and yearly subscriptions (Pro and Agency) can be canceled at any time prior to the next renewal date to stop future billing. Access continues through the end of the already-paid billing window. Contact hello@bulktechstack.com with your invoice number for any billing correction.',
        ],
      },
    ],
  },
  cookies: {
    title: 'Cookie Notice',
    summary:
      'BulkTechStack sets zero advertising, analytics, or cross-site tracking cookies.',
    updated: 'Updated December 2026',
    sections: [
      {
        heading: 'Zero tracking cookies',
        paragraphs: [
          'This site does not load third-party ad networks, social pixels, or behavioral analytics scripts. No cookie consent banner is required for core observatory functionality.',
        ],
      },
      {
        heading: 'Essential browser storage',
        paragraphs: [
          'Instead of cookies, BulkTechStack uses browser localStorage strictly to keep your local interface preferences intact:',
        ],
        bullets: [
          'bts_theme — Obsidian dark mode (default) or Daylight blueprint mode.',
          'bts_audio_enabled — optional telemetry ping state (muted by default).',
          'bts_support_drafts — local-only drafts saved when you submit the Contact form.',
        ],
      },
      {
        heading: 'Clearing stored preferences',
        paragraphs: [
          'You can clear all stored preferences at any time from your browser’s site-data settings without losing access to any scanner features.',
        ],
      },
    ],
  },
};

const POLICY_LINKS: ReadonlyArray<{ kind: LegalPageKind; label: string; path: string }> = [
  { kind: 'privacy', label: 'Privacy', path: '/privacy/' },
  { kind: 'terms', label: 'Terms', path: '/terms/' },
  { kind: 'refunds', label: 'Refunds', path: '/refunds/' },
  { kind: 'cookies', label: 'Cookies', path: '/cookies/' },
];

export function LegalPage({ kind, onNavigate }: LegalPageProps) {
  const doc = LEGAL_DOCS[kind];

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
        <div className="bts-container-narrow">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '18px' }}>
            {POLICY_LINKS.map((item) => {
              const active = item.kind === kind;
              return (
                <a
                  key={item.kind}
                  href={item.path}
                  onClick={(e) => go(e, item.path)}
                  aria-current={active ? 'page' : undefined}
                  className={`bts-chip ${active ? 'is-active' : ''}`}
                >
                  {item.label}
                </a>
              );
            })}
          </div>

          <h1 className="bts-page-title">{doc.title}</h1>
          <p className="bts-page-lead">{doc.summary}</p>
          <p
            className="bts-mono"
            style={{
              margin: '12px 0 0',
              fontSize: '0.78125rem',
              color: 'var(--bts-ink-subtle)',
            }}
          >
            {doc.updated}
          </p>
        </div>
      </section>

      <section className="bts-section">
        <div className="bts-container-narrow">
          <article className="bts-legal-card bts-prose">
            {doc.sections.map((section, idx) => (
              <section key={section.heading}>
                <h2 style={{ marginTop: idx === 0 ? 0 : '1.6em', fontSize: '1.15rem' }}>
                  {section.heading}
                </h2>
                {section.paragraphs.map((text) => (
                  <p key={text}>{text}</p>
                ))}
                {section.bullets && (
                  <ul
                    style={{
                      margin: '0 0 1em',
                      paddingLeft: '1.25em',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    {section.bullets.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            <hr className="bts-divider" style={{ margin: '24px 0 16px' }} />
            <p style={{ margin: 0, fontSize: '0.84375rem', color: 'var(--bts-ink-muted)' }}>
              Questions about this policy?{' '}
              <a href="/contact/" onClick={(e) => go(e, '/contact/')}>
                Reach the BulkTechStack team
              </a>
              .
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}
