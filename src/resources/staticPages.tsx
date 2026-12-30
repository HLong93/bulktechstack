import { renderToStaticMarkup } from 'react-dom/server';
import { SunMoon } from 'lucide-react';
import { HelpCenter } from './HelpCenter';
import { InvoicePage } from './InvoicePage';
import { Outbound } from './Outbound';

// Build-time components only. These documents never mount the scanner, payment or replay scripts.
export const resources = [
  { path: '/help/', label: 'Help', Page: HelpCenter },
  { path: '/for-outbound-sdrs/', label: 'For SDRs', Page: Outbound },
  { path: '/invoice/', label: 'Reimbursement', Page: InvoicePage },
];

export function renderResource(path: string) {
  const route = resources.find(item => item.path === path);
  if (!route) throw new Error(`Unknown resource: ${path}`);
  return renderToStaticMarkup(<>
    <a href="#content" className="bts-skip-link">Skip to content</a>
    <header className="bts-header">
      <div className="bts-container-wide resource-header">
        <a className="bts-brand" href="/"><img width="24" height="24" alt="" src="/favicon.svg" /><span className="bts-brand-name">BulkTechStack</span></a>
        <nav aria-label="Tools">
          <a href="/">Observatory</a>
          <a href="/csv-tech-stack-checker/">CSV Studio</a>
          <a href="/pricing/">Pricing</a>
          <button className="bts-btn bts-btn-icon bts-btn-ghost" id="resource-theme" aria-label="Toggle light and dark theme" hidden><SunMoon size={16} aria-hidden="true" /></button>
        </nav>
      </div>
    </header>
    <main className="resource-main" id="content"><route.Page /></main>
    <footer className="bts-footer">
      <div className="bts-container-wide resource-footer-inner">
        <nav className="resource-footer" aria-label="Resources">
          {resources.map(item => <a key={item.path} href={item.path} aria-current={path === item.path ? 'page' : undefined}>{item.label}</a>)}
          <a href="/privacy/">Privacy</a><a href="/terms/">Terms</a><a href="/contact/">Contact</a>
        </nav>
        <span className="bts-mono resource-footer-meta">Browser-local DNS · Zero server storage</span>
      </div>
    </footer>
  </>);
}
