import type { CanonicalPath } from './pageMeta';
import BuiltWithPage from './pages/BuiltWithPage';
import { LegalPage } from './pages/LegalPages';

// Build-only. The app replaces this first paint with the interactive tools via createRoot.
const policies = {
  '/privacy/': 'privacy', '/terms/': 'terms', '/refunds/': 'refunds', '/cookies/': 'cookies',
} as const;

type SummaryPath = Exclude<CanonicalPath, '/404' | '/vs-builtwith/' | keyof typeof policies>;
const summaries: Record<SummaryPath, [string, string]> = {
  '/': ['Catch the stack browser extensions miss.',
    'Check public DNS records for the domains you supply. Inspect mail routes, sender policies and verification signals in the browser. A match is a lead for review, not proof of a purchase.'],
  '/dns-stack-decoder/': ['DNS Stack Decoder',
    'Decode one domain’s SPF, DMARC, MX and TXT records for free. Trace mail routes and vendor signals to public DNS evidence directly in your browser.'],
  '/csv-tech-stack-checker/': ['CSV Tech Stack Studio',
    'Choose the domain column in an authorized CSV. BulkTechStack checks each unique domain once and rejoins results to the original account rows. Start with up to 10 unique domains for free.'],
  '/pricing/': ['Pay $29 once for territory CSVs. Skip $295/mo crawler contracts.',
    'Run all 134 B2B vendor fingerprints plus RFC 7208 SPF and DMARC checks directly in your browser. Zero login for 10-host batches; $29 one-time CSV Pack includes five batches of up to 250 unique domains each with zero server storage.'],
  '/compare/': ['DNS truth vs browser scrapers.',
    'Compare BulkTechStack, BuiltWith, Wappalyzer, TechnologyChecker.io and RunsOnWhat. Consider whether you need to check a known list, inspect website technologies or discover new accounts.'],
  '/builtwith-alternative/': ['The transparent BuiltWith alternative for RevOps.',
    'Compare DNS evidence, CSV exports and costs for your existing CRM territory. Use the comparison calculator to explore a budget, then check coverage for the technology you need.'],
  '/wappalyzer-alternative/': ['See the enterprise stack Wappalyzer cannot scrape.',
    'Compare website technology detection with DNS signals for mail, identity and security. A public record may suggest a provider even when the website does not load its scripts.'],
  '/vs-runsonwhat/': ['Beyond single-domain lookups: bulk CSVs, SPF audits, and ICP scoring.',
    'Compare RunsOnWhat and BulkTechStack for technology-based discovery and enrichment. Check whether you need to find companies by tool or review the domains in an existing account list.'],
  '/about/': ['Methodology and DNS signal integrity',
    'Learn how BulkTechStack queries public DNS over HTTPS and interprets MX, TXT, CNAME and other records. Review the underlying record before treating a vendor match as evidence.'],
  '/contact/': ['Contact the BulkTechStack team',
    'Ask about a DNS match, a CSV workflow or purchase recovery. Describe the issue without sending account secrets, customer rows or full exports. Contact hello@bulktechstack.com.'],
};

function content(path: Exclude<CanonicalPath, '/404'>) {
  if (path === '/vs-builtwith/') return <BuiltWithPage />;
  if (path === '/privacy/' || path === '/terms/' || path === '/refunds/' || path === '/cookies/') {
    return <LegalPage kind={policies[path]} onNavigate={() => {}} />;
  }
  const [heading, summary] = summaries[path];
  return (
    <section className="bts-page-head" id={path === '/pricing/' ? 'csv-pack' : undefined}>
      <div className="bts-container">
        <h1 className="bts-page-title">{heading}</h1>
        <p className="bts-page-lead">{summary}</p>
        <noscript><p className="bts-muted">Enable JavaScript to use the interactive tools and account features.</p></noscript>
      </div>
    </section>
  );
}

export function StaticPage({ path }: { path: Exclude<CanonicalPath, '/404'> }) {
  return (
    <main id="main-content">
      {content(path)}
      <nav className="bts-container bts-section" aria-label="Explore BulkTechStack">
        <a href="/">Observatory</a> · <a href="/csv-tech-stack-checker/">CSV Studio</a> ·{' '}
        <a href="/vs-builtwith/">BulkTechStack vs BuiltWith</a> · <a href="/pricing/">Pricing</a> ·{' '}
        <a href="/privacy/">Privacy</a> · <a href="/terms/">Terms</a>
      </nav>
    </main>
  );
}
