import React from 'react';
import { TOTAL_CHECK_COUNT, TOTAL_VENDOR_COUNT } from '../engine/vendorCatalog';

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
      'BulkTechStack resolves public DNS records directly inside your browser. Domain lists and uploaded CSV files are never transmitted to or stored on BulkTechStack servers.',
    updated: 'Updated Dec 2026',
    sections: [
      {
        heading: 'Browser-local processing',
        paragraphs: [
          'When you inspect domains or load a CSV file, parsing, deduplication, signal matching, outreach drafting, and PNG brief rendering execute strictly in browser memory.',
          'To resolve public DNS records, your browser connects directly to two fixed DNS-over-HTTPS (DoH) endpoints enforced by Content-Security-Policy: dns.google and cloudflare-dns.com. Requests omit credentials and referrer headers, and are governed by each resolver operator’s privacy terms.',
        ],
      },
      {
        heading: 'Local browser storage',
        paragraphs: [
          'We store a minimal set of functional preferences in your browser localStorage so your workspace persists across visits:',
        ],
        bullets: [
          'bts_theme — saves your Carbon Observatory (obsidian) or Archival Drafting Lab (daylight) theme.',
          'bts_audio_enabled — stores whether optional Web Audio telemetry cues are enabled (muted by default).',
          'bts_snapshots_v2 — stores up to 15 local scan snapshots you save or run so you can compare stack drift over time.',
          'bts_watchlist_v3 — stores up to 50 locally watched hosts and anti-flake drift events in your browser.',
          'bts_support_drafts — stores contact drafts you compose locally while no remote form backend is active.',
        ],
      },
      {
        heading: 'What we do not collect',
        paragraphs: [
          'BulkTechStack does not sell personal data, does not run advertising trackers or session-replay scripts, and does not retain copies of uploaded CRM files or exported briefs.',
        ],
      },
      {
        heading: 'Questions and requests',
        paragraphs: [
          'If you email hello@bulktechstack.com directly, we use your message solely to respond to your inquiry or record a requested launch notification.',
        ],
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    summary:
      'Practical rules for using BulkTechStack’s DNS-over-HTTPS observatory, CSV studio, and exported intelligence plates.',
    updated: 'Updated Dec 2026',
    sections: [
      {
        heading: 'Scope of the service',
        paragraphs: [
          `BulkTechStack provides read-only inspection of publicly published DNS records (TXT, MX, _dmarc TXT, NS, CAA, and opt-in subdomain CNAME) across ${TOTAL_VENDOR_COUNT} B2B vendor fingerprints (${TOTAL_CHECK_COUNT} checks including SPF and DMARC).`,
          'All named vendors remain the trademarks of their respective owners. BulkTechStack is independent of, and not endorsed by or affiliated with, any vendor listed in the catalog.',
        ],
      },
      {
        heading: 'Accuracy and verification',
        paragraphs: [
          'Public DNS records can change at any time, reflect legacy configurations, or omit personal seats and client-side scripts. Always treat detected signals as research indicators rather than guaranteed proof of active paid subscriptions.',
        ],
      },
      {
        heading: 'Acceptable use',
        paragraphs: [
          'You agree to use BulkTechStack in compliance with applicable law, anti-spam rules, and the acceptable-use policies of public DoH resolvers. Do not attempt to abuse the client interface for denial-of-service traffic or unauthorized network probing.',
        ],
      },
      {
        heading: 'Paid plans and availability',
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
    updated: 'Updated Dec 2026',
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
          'Once paid plans open, any duplicate charge, billing error, or paid CSV Pack or subscription that cannot be delivered or provisioned promptly qualifies for a full refund to the original payment method.',
        ],
      },
      {
        heading: 'One-time CSV Packs',
        paragraphs: [
          'Because CSV Pack credits do not expire, unused packs can be refunded within 14 days of purchase if you have not consumed the credits. Partially consumed packs are evaluated fairly based on actual usage and technical issues.',
        ],
      },
      {
        heading: 'Subscriptions and cancellations',
        paragraphs: [
          'Monthly and yearly subscriptions (Pro and Agency) can be canceled at any time prior to the next renewal date to stop future billing. Access continues through the end of the already-paid billing window. Contact hello@bulktechstack.com with your invoice number for any billing correction.',
        ],
      },
    ],
  },
  cookies: {
    title: 'Cookie Notice',
    summary: 'BulkTechStack sets zero advertising, analytics, or cross-site tracking cookies.',
    updated: 'Updated Dec 2026',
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
          'Instead of cookies, BulkTechStack uses browser localStorage strictly to keep your local interface preferences and scan snapshots intact:',
        ],
        bullets: [
          'bts_theme — Carbon Observatory dark mode (default) or Archival Drafting Lab light mode.',
          'bts_audio_enabled — optional telemetry ping state (muted by default).',
          'bts_snapshots_v2 — local scan snapshots for offline recall and stack-drift diffing.',
          'bts_watchlist_v3 — local watched accounts and anti-flake drift event history.',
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
    <div>
      <section className="bts-page-head">
        <div className="bts-container-narrow">
          <nav className="legal-nav" aria-label="Policy documents">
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
          </nav>

          <h1 className="bts-page-title" style={{ marginTop: '18px' }}>
            {doc.title}
          </h1>
          <p className="bts-page-lead">{doc.summary}</p>
          <p
            className="bts-mono bts-subtle"
            style={{ margin: '10px 0 0', fontSize: '0.75rem' }}
          >
            {doc.updated}
          </p>
        </div>
      </section>

      <div className="bts-container-narrow">
        <div className="legal-shell">
          <article className="legal-body legal-prose">
            {doc.sections.map((section, idx) => (
              <section key={section.heading}>
                <h2 style={{ marginTop: idx === 0 ? 0 : '1.6em', fontSize: '1.2rem' }}>
                  {section.heading}
                </h2>
                {section.paragraphs.map((text) => (
                  <p key={text}>{text}</p>
                ))}
                {section.bullets && (
                  <ul
                    style={{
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
          </article>

          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--bts-ink-muted)' }}>
            Questions about this policy?{' '}
            <a href="/contact/" onClick={(e) => go(e, '/contact/')}>
              Reach the BulkTechStack team
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
