import React from 'react';
import { TOTAL_CHECK_COUNT, TOTAL_VENDOR_COUNT } from '../engine/vendorCatalog';

export interface FooterProps {
  children?: React.ReactNode;
  onNavigate: (path: string) => void;
}

const FOOTER_COLUMNS: ReadonlyArray<{
  heading: string;
  links: ReadonlyArray<{ label: string; path: string; standalone?: boolean }>;
}> = [
  {
    heading: 'Observatory',
    links: [
      { label: 'Live Scanner', path: '/' },
      { label: 'DNS Stack Decoder', path: '/dns-stack-decoder/' },
      { label: 'CSV Studio', path: '/csv-tech-stack-checker/' },
      { label: 'CSV Batch Planner', path: '/csv-batch-capacity-planner/' },
      { label: `${TOTAL_VENDOR_COUNT} Vendor Signals`, path: '/#signals' },
      { label: 'Pricing & Plans', path: '/pricing/' },
    ],
  },
  {
    heading: 'Compare',
    links: [
      { label: 'Compare Overview', path: '/compare/' },
      { label: 'BuiltWith vs Wappalyzer', path: '/builtwith-vs-wappalyzer/' },
      { label: 'vs BuiltWith', path: '/vs-builtwith/' },
      { label: 'MXToolbox Alternative', path: '/mxtoolbox-alternative/' },
      { label: 'Wappalyzer Alternative', path: '/wappalyzer-alternative/' },
      { label: 'vs RunsOnWhat', path: '/vs-runsonwhat/' },
    ],
  },
  {
    heading: 'Resources',
    links: [
      { label: 'Help Center', path: '/help/', standalone: true },
      { label: 'For Outbound SDRs', path: '/for-outbound-sdrs/', standalone: true },
      { label: 'Reimbursement attachment', path: '/invoice/', standalone: true },
      { label: 'Methodology', path: '/methodology/', standalone: true },
      { label: 'Embed a DNS check', path: '/methodology/#embed', standalone: true },
      { label: 'About the scanner', path: '/about/' },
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

function ReticleMark() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="bts-brand-mark"
    >
      <rect x="1" y="1" width="62" height="62" rx="8" fill="#090A0C" />
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="7.5"
        stroke="#F3F2EE"
        strokeOpacity="0.22"
        strokeWidth="1"
      />
      <path
        d="M7 13V7H13M51 7H57V13M57 51V57H51M13 57H7V51"
        stroke="#F3F2EE"
        strokeOpacity="0.42"
        strokeWidth="1.25"
        strokeLinecap="square"
      />
      <line x1="32" y1="8" x2="32" y2="56" stroke="#F3F2EE" strokeOpacity="0.14" strokeWidth="1" />
      <line x1="8" y1="32" x2="56" y2="32" stroke="#F3F2EE" strokeOpacity="0.14" strokeWidth="1" />
      <circle
        cx="32"
        cy="32"
        r="21"
        stroke="#F3F2EE"
        strokeOpacity="0.24"
        strokeWidth="1"
        strokeDasharray="2.5 3.5"
      />
      <circle cx="32" cy="32" r="14.5" stroke="#2EC4D6" strokeWidth="2" />
      <circle cx="32" cy="32" r="8" stroke="#F3F2EE" strokeOpacity="0.28" strokeWidth="1" />
      <line x1="32" y1="32" x2="43.5" y2="20.5" stroke="#2EC4D6" strokeOpacity="0.85" strokeWidth="1.4" />
      <line x1="32" y1="32" x2="17.5" y2="46.5" stroke="#5AA9FF" strokeOpacity="0.65" strokeWidth="1.2" />
      <circle cx="17.5" cy="46.5" r="4.5" fill="#090A0C" />
      <circle cx="17.5" cy="46.5" r="2.8" fill="#5AA9FF" />
      <circle cx="43.5" cy="20.5" r="4.5" fill="#090A0C" />
      <circle cx="43.5" cy="20.5" r="2.8" fill="#B095FF" />
      <circle cx="45.8" cy="36.6" r="3.6" fill="#090A0C" />
      <circle cx="45.8" cy="36.6" r="2.1" fill="#E5A93C" />
      <circle cx="32" cy="32" r="4.8" fill="#090A0C" stroke="#2EC4D6" strokeWidth="1" />
      <path d="M32 28.4V35.6M28.4 32H35.6" stroke="#F3F2EE" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  );
}

export function Footer({ onNavigate, children }: FooterProps) {
  const handleLink = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onNavigate(path);
  };

  return (
    <footer className="bts-footer">
      <div className="bts-footer-inner">
        <div className="bts-footer-grid">
          <div style={{ minWidth: 0 }}>
            <a href="/" onClick={(e) => handleLink(e, '/')} className="bts-brand">
              <ReticleMark />
              <span className="bts-brand-name">BulkTechStack</span>
            </a>
            <p className="bts-footer-colophon">
              Our browser-based scanner runs <span className="bts-num">{TOTAL_CHECK_COUNT}</span> live
              checks without uploading your domain list. The optional widget checks one domain via
              our server.
            </p>
            <div className="bts-footer-badges">
              <span className="bts-badge bts-mono">
                <span className="bts-status-dot is-ok" aria-hidden="true" />
                dns.google
              </span>
              <span className="bts-badge bts-mono">
                <span className="bts-status-dot is-ok" aria-hidden="true" />
                cloudflare-dns.com
              </span>
            </div>
          </div>

          {FOOTER_COLUMNS.map((column) => (
            <nav
              key={column.heading}
              className="bts-footer-col"
              aria-label={`${column.heading} links`}
            >
              <h2 className="bts-footer-col-title">{column.heading}</h2>
              {column.links.map((item) => (
                <a
                  key={`${column.heading}-${item.label}`}
                  href={item.path}
                  onClick={item.standalone ? undefined : (e) => handleLink(e, item.path)}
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
              MX / CNAME / TXT / NS / CAA / _dmarc / SUB
            </span>
            <a href="/contact/" onClick={(e) => handleLink(e, '/contact/')}>
              hello@bulktechstack.com
            </a>
            {children}
          </div>
        </div>
      </div>
    </footer>
  );
}
