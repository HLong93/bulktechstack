import { schemaSummaries } from './pageSchema';
import { ToolDirectory } from './components/ToolDirectory';
import type { CanonicalPath } from './pageMeta';
import { RunsOnWhatRejoinExample } from './components/RunsOnWhatRejoinExample';
import { RunsOnWhatGuide } from './components/RunsOnWhatGuide';
import { WappalyzerGuide } from './components/WappalyzerGuide';
import { CsvBatchPlannerPage } from './components/CsvBatchPlannerPage';
import BuiltWithPage from './pages/BuiltWithPage';
import BuiltWithVsWappalyzerPage from './pages/BuiltWithVsWappalyzerPage';
import MxToolboxAlternativePage from './pages/MxToolboxAlternativePage';
import { LegalPage } from './pages/LegalPages';
import { PricingStaticContent } from './pages/PricingStaticContent';

// Build-only. The app replaces this first paint with the interactive tools via createRoot.
const policies = {
  '/privacy/': 'privacy', '/terms/': 'terms', '/refunds/': 'refunds', '/cookies/': 'cookies',
} as const;

type SummaryPath = Exclude<
  CanonicalPath,
  '/404' | '/vs-builtwith/' | '/builtwith-vs-wappalyzer/' | '/mxtoolbox-alternative/' | keyof typeof policies
>;
export const summaries: Record<SummaryPath, [string, string]> = {
  '/': ['Catch the stack browser extensions miss.',
    'Check public DNS records for the domains you supply. Inspect mail routes, sender policies and verification signals in the browser. A match is a lead for review, not proof of a purchase.'],
  '/dns-stack-decoder/': ['DNS Stack Decoder',
    'Decode one domain’s SPF, DMARC, MX and TXT records for free. Trace mail routes and vendor signals to public DNS evidence directly in your browser.'],
  ...schemaSummaries,
};

function content(path: Exclude<CanonicalPath, '/404'>) {
  if (path === '/vs-builtwith/') return <BuiltWithPage />;
  if (path === '/builtwith-vs-wappalyzer/') return <BuiltWithVsWappalyzerPage />;
  if (path === '/mxtoolbox-alternative/') return <MxToolboxAlternativePage />;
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
  if (path === '/pricing/') {
    return (
      <>
        <section className="bts-page-head">
          <div className="bts-container-wide">
            <h1 className="bts-page-title">{heading}</h1>
            <p className="bts-page-lead">{summary}</p>
          </div>
        </section>
        <PricingStaticContent />
      </>
    );
  }
  return (
    <section className="bts-page-head">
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
