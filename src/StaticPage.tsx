import { schemaSummaries } from './pageSchema';
import { ToolDirectory } from './components/ToolDirectory';
import type { CanonicalPath } from './pageMeta';
import { RunsOnWhatRejoinExample } from './components/RunsOnWhatRejoinExample';
import { RunsOnWhatGuide } from './components/RunsOnWhatGuide';
import { WappalyzerGuide } from './components/WappalyzerGuide';
import { CsvBatchPlannerPage } from './components/CsvBatchPlannerPage';
import BuiltWithPage from './pages/BuiltWithPage';
import { LegalPage } from './pages/LegalPages';

// Build-only. The app replaces this first paint with the interactive tools via createRoot.
const policies = {
  '/privacy/': 'privacy', '/terms/': 'terms', '/refunds/': 'refunds', '/cookies/': 'cookies',
} as const;

type SummaryPath = Exclude<CanonicalPath, '/404' | '/vs-builtwith/' | keyof typeof policies>;
export const summaries: Record<SummaryPath, [string, string]> = {
  '/': ['Catch the stack browser extensions miss.',
    'Check public DNS records for the domains you supply. Inspect mail routes, sender policies and verification signals in the browser. A match is a lead for review, not proof of a purchase.'],
  '/dns-stack-decoder/': ['DNS Stack Decoder',
    'Decode one domain’s SPF, DMARC, MX and TXT records for free. Trace mail routes and vendor signals to public DNS evidence directly in your browser.'],
  ...schemaSummaries,
  '/pricing/': ['Free in your browser. Paid at territory scale.',
    'Check up to 10 unique domains per batch for free. The $29 CSV Pack includes five batches of up to 250 unique domains each, with no monthly fee. Sign in with Google before payment.'],
  '/about/': ['Methodology and DNS signal integrity',
    'Learn how BulkTechStack queries public DNS over HTTPS and interprets MX, TXT, CNAME and other records. Review the underlying record before treating a vendor match as evidence.'],
  '/contact/': ['Contact the BulkTechStack team',
    'Ask about a DNS match, a CSV workflow or purchase recovery. Describe the issue without sending account secrets, customer rows or full exports. Contact hello@bulktechstack.com.'],
};

function content(path: Exclude<CanonicalPath, '/404'>) {
  if (path === '/vs-builtwith/') return <BuiltWithPage />;
  if (path === '/csv-batch-capacity-planner/') return <CsvBatchPlannerPage />;
  if (path === '/privacy/' || path === '/terms/' || path === '/refunds/' || path === '/cookies/') {
    return <LegalPage kind={policies[path]} onNavigate={() => {}} />;
  }
  const [heading, summary] = summaries[path];
  if (path === '/vs-runsonwhat/') {
    return (
      <>
        <section className="bts-page-head">
          <div className="bts-container-wide">
            <h1 className="bts-page-title">{heading}</h1>
            <p className="bts-page-lead">{summary}</p>
            <noscript><p className="bts-muted">Enable JavaScript to use the interactive tools and account features.</p></noscript>
          </div>
        </section>
        <RunsOnWhatRejoinExample />
        <RunsOnWhatGuide />
      </>
    );
  }
  if (path === '/wappalyzer-alternative/') {
    return (
      <>
        <section className="bts-page-head">
          <div className="bts-container-wide">
            <h1 className="bts-page-title">{heading}</h1>
            <p className="bts-page-lead">{summary}</p>
            <noscript><p className="bts-muted">Enable JavaScript to use the interactive tools and account features.</p></noscript>
          </div>
        </section>
        <WappalyzerGuide />
      </>
    );
  }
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
      <ToolDirectory path={path} />
      <nav className="bts-container bts-section" aria-label="Explore BulkTechStack">
        <a href="/">Observatory</a> · <a href="/csv-tech-stack-checker/">CSV Studio</a> ·{' '}
        <a href="/vs-builtwith/">BulkTechStack vs BuiltWith</a> · <a href="/pricing/">Pricing</a> ·{' '}
        <a href="/privacy/">Privacy</a> · <a href="/terms/">Terms</a>
      </nav>
    </main>
  );
}
