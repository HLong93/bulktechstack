import React from 'react';
import { TOTAL_CHECK_COUNT, TOTAL_VENDOR_COUNT } from '../engine/vendorCatalog';

export interface FooterProps {
  onNavigate: (path: string) => void;
}

const FOOTER_COLUMNS: ReadonlyArray<{
  heading: string;
  links: ReadonlyArray<{ label: string; path: string }>;
}> = [
  {
    heading: 'Observatory',
    links: [
      { label: 'Live Scanner', path: '/' },
      { label: `${TOTAL_VENDOR_COUNT} Vendor Signals`, path: '/#signals' },
      { label: 'Account Briefs', path: '/' },
      { label: 'Daylight & Obsidian UI', path: '/' },
    ],
  },
  {
    heading: 'Workflows',
    links: [
      { label: 'CSV Studio', path: '/csv-tech-stack-checker/' },
      { label: 'Duplicate Deduplication', path: '/csv-tech-stack-checker/' },
      { label: 'Sample CRM Export', path: '/csv-tech-stack-checker/' },
      { label: 'Pricing & Plans', path: '/pricing/' },
    ],
  },
  {
    heading: 'Resources',
    links: [
      { label: 'Methodology', path: '/about/' },
      { label: 'Confidence Rubric', path: '/about/#confidence' },
      { label: 'DNS Blind Spots', path: '/about/#blind-spots' },
      { label: 'Contact & Launch List', path: '/contact/' },
    ],
  },
  {
    heading: 'Policies',
    links: [
      { label: 'Privacy Policy', path: '/privacy/' },
      { label: 'Terms of Service', path: '/terms/' },
      { label: 'Refund Policy', path: '/refunds/' },
      { label: 'Cookie Notice', path: '/cookies/' },
    ],
  },
];

function ObservatoryEmblem() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="bts-brand-mark"
    >
      <rect x="1" y="1" width="62" height="62" rx="14" fill="#04070D" />
      <rect
        x="1.625"
        y="1.625"
        width="60.75"
        height="60.75"
        rx="13.375"
        stroke="#94A3B8"
        strokeOpacity="0.28"
        strokeWidth="1.25"
      />
      <line x1="32" y1="9" x2="32" y2="55" stroke="#94A3B8" strokeOpacity="0.16" strokeWidth="1" />
      <line x1="9" y1="32" x2="55" y2="32" stroke="#94A3B8" strokeOpacity="0.16" strokeWidth="1" />
      <circle
        cx="32"
        cy="32"
        r="21.5"
        stroke="#94A3B8"
        strokeOpacity="0.22"
        strokeWidth="1"
        strokeDasharray="3 3"
      />
      <circle cx="32" cy="32" r="14.5" stroke="#10B981" strokeWidth="2" />
      <circle cx="32" cy="32" r="8.25" stroke="#94A3B8" strokeOpacity="0.28" strokeWidth="1" />
      <line
        x1="32"
        y1="32"
        x2="46.5"
        y2="17.5"
        stroke="#10B981"
        strokeOpacity="0.72"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="16.8" cy="47.2" r="4.5" fill="#04070D" />
      <circle cx="16.8" cy="47.2" r="3" fill="#38BDF8" />
      <circle cx="42.4" cy="21.6" r="4.5" fill="#04070D" />
      <circle cx="42.4" cy="21.6" r="3" fill="#818CF8" />
      <circle cx="45.8" cy="36.5" r="3.4" fill="#04070D" />
      <circle cx="45.8" cy="36.5" r="2.1" fill="#10B981" />
      <circle cx="32" cy="32" r="5" fill="#04070D" />
      <path
        d="M32 27.25V36.75M27.25 32H36.75"
        stroke="#F1F5F9"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Footer({ onNavigate }: FooterProps) {
  const handleLink = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onNavigate(path);
  };

  return (
    <footer className="bts-footer">
      <div className="bts-container-wide">
        <div className="bts-footer-grid">
          <div style={{ minWidth: 0, maxWidth: '300px' }}>
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className="bts-brand"
              style={{ marginBottom: '12px' }}
            >
              <ObservatoryEmblem />
              <span className="bts-brand-name">BulkTechStack</span>
            </a>
            <p
              style={{
                margin: '0 0 14px',
                fontSize: '0.84375rem',
                lineHeight: 1.55,
                color: 'var(--bts-ink-muted)',
              }}
            >
              Browser-local DNS-over-HTTPS intelligence for RevOps and outbound engineering.{' '}
              <span className="bts-num">{TOTAL_CHECK_COUNT}</span> live checks with zero backend
              domain storage.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <span className="bts-badge bts-mono">
                <span className="bts-status-dot" aria-hidden="true" />
                dns.google
              </span>
              <span className="bts-badge bts-mono">
                <span className="bts-status-dot" aria-hidden="true" />
                cloudflare-dns.com
              </span>
            </div>
          </div>

          {FOOTER_COLUMNS.map((column) => (
            <nav key={column.heading} className="bts-footer-col" aria-label={`${column.heading} links`}>
              <h2 className="bts-footer-col-title">{column.heading}</h2>
              {column.links.map((item) => (
                <a
                  key={`${column.heading}-${item.label}`}
                  href={item.path}
                  onClick={(e) => handleLink(e, item.path)}
                >
                  {item.label}
                </a>
              ))}
            </nav>
          ))}
        </div>

        <div className="bts-footer-bottom">
          <p style={{ margin: 0 }}>Independent of named vendors · Updated Dec 2026</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
            <span className="bts-mono" style={{ fontSize: '0.75rem' }}>
              MX / CNAME / TXT / NS / _dmarc
            </span>
            <a href="/contact/" onClick={(e) => handleLink(e, '/contact/')}>
              hello@bulktechstack.com
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
