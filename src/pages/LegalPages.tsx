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
      'The Observatory and CSV Studio resolve public DNS records in your browser. Domain lists and uploaded CSV files are not sent to BulkTechStack. The optional single-domain widget works differently.',
    updated: 'Updated Dec 2026',
    sections: [
      {
        heading: 'Browser-local processing',
        paragraphs: [
          'In the Observatory and CSV Studio, parsing, deduplication, signal matching, outreach drafting, and PNG brief rendering execute in browser memory.',
          'To resolve public DNS records, your browser connects directly to two fixed DNS-over-HTTPS (DoH) endpoints enforced by Content-Security-Policy: dns.google and cloudflare-dns.com. Requests omit credentials and referrer headers, and are governed by each resolver operator’s privacy terms.',
        ],
      },
      {
        heading: 'Embedded DNS check',
        paragraphs: [
          'Loading the widget connects to our hosting network. When you press Check DNS, our Worker receives one public domain and asks Cloudflare’s public resolver for NS and MX records. Do not enter confidential names. The widget does not use cookies, analytics, accounts or browser storage.',
          'We reuse results from memory for up to five minutes and use temporary network and domain counters to limit abuse. Expired entries are cleared during later requests or when the instance shuts down. We persist aggregate quota counts and timestamps, not submitted domains or IP addresses. The hosting network and resolver process connection and lookup data under their own policies.',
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
          'We do not sell personal data or keep copies of your CSV files or exported briefs. With your permission, we count sample use, CSV Pack views, clicks and checkout steps in daily totals without domain lists or account details. On eligible public pages, Plausible and Google Analytics count visits and tool use with your permission. Microsoft Clarity can record masked interactions for heatmaps and session replay. Decline optional analytics to keep these services off. Waffo processes payments. We store order references, payment status and credit use. A secure cookie identifies your purchase in this browser.',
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
        heading: 'Fees and billing cycle',
        paragraphs: [
          'The Free Observatory is free. When checkout is enabled, a CSV Pack costs USD 29 once for five runs of up to 250 domains each. Any applicable taxes appear at checkout. Waffo charges once when you confirm payment. Unused credits do not expire. Use the same browser and keep your receipt for support.',
        ],
      },
      {
        heading: 'Automatic renewal and cancellation',
        paragraphs: [
          'CSV Packs do not renew. You can leave checkout before paying. After payment, email hello@bulktechstack.com for refund requests. The proposed monthly and yearly Pro and Agency plans are unavailable and cannot generate recurring charges.',
        ],
      },
      {
        heading: 'Refund policy',
        paragraphs: [
          'Request a refund for an unused pack within 14 days of purchase by emailing hello@bulktechstack.com with your order number. We review partially used packs based on usage and technical issues. Duplicate charges, billing errors and failure to deliver promptly qualify for a full refund to the original payment method.',
        ],
      },
      {
        heading: 'User liability for breach',
        paragraphs: [
          'You are responsible for your use of the service and for harm caused by violations of these terms to the extent provided by law. We may restrict access to stop abuse or suspend service for material violations. Contact hello@bulktechstack.com to contest a restriction. Your statutory rights remain unaffected.',
        ],
      },
    ],
  },
  refunds: {
    title: 'Refund Policy',
    summary:
      'Refunds for one-time CSV Pack purchases.',
    updated: 'Updated Dec 2026',
    sections: [
      {
        heading: 'Current checkout status',
        paragraphs: [
          'The Free Observatory remains free. CSV Packs are available only when the checkout button is enabled.',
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
          'Pro and Agency subscriptions are unavailable. CSV Packs never renew. You may close checkout before payment. For billing corrections, email hello@bulktechstack.com with your order number.',
        ],
      },
    ],
  },
  cookies: {
    title: 'Cookie Notice',
    summary: 'How we use essential storage and optional Google Analytics and Microsoft Clarity cookies.',
    updated: 'Updated Dec 2026',
    sections: [
      {
        heading: 'Optional analytics and session replay',
        paragraphs: [
          'If you allow optional analytics, we count sample, pricing and checkout activity, and Google Analytics and Microsoft Clarity may set cookies. Plausible and Google Analytics count visits and tool use. Clarity records masked interactions on eligible pages for heatmaps and session replay. We store your choice locally. You may decline without losing functionality. Use Analytics settings at the bottom of the page to change your choice.',
        ],
      },
      {
        heading: 'Essential browser storage',
        paragraphs: [
          'The embedded DNS check does not set or read cookies. On browsers without credentialless support, an existing site cookie may accompany the initial frame request. The widget ignores it and submits checks without credentials.',
          'A secure first-party cookie links this browser to paid CSV credits for up to 400 days. We also use localStorage for the following features.',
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
          'Clearing site data deletes local preferences and scans and can interrupt access to paid credits. Keep your order receipt and contact hello@bulktechstack.com if you need help.',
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
