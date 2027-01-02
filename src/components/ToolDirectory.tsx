import { installGuides, providers } from '../dnsGuides/routes';

export function ToolDirectory({ path }: { path: string }) {
  if (path === '/compare/') return (
    <nav className="bts-container bts-section bts-footer-col" aria-label="Compare tools">
      <a href="/builtwith-vs-wappalyzer/">BuiltWith vs Wappalyzer</a>
      <a href="/vs-builtwith/">BulkTechStack vs BuiltWith</a>
      <a href="/mxtoolbox-alternative/">MXToolbox alternative</a>
      <a href="/wappalyzer-alternative/">Wappalyzer alternative</a>
      <a href="/vs-runsonwhat/">BulkTechStack vs RunsOnWhat</a>
    </nav>
  );
  if (path === '/csv-tech-stack-checker/') return (
    <p className="bts-container bts-section">
      <a href="/csv-batch-capacity-planner/">Plan CSV batches offline</a> before lookup, or{' '}
      <a href="/for-outbound-sdrs/">segment prospect domains</a> by mail provider before outreach.
    </p>
  );
  if (path !== '/') return null;
  return (
    <footer className="bts-footer-inner">
      <nav className="bts-footer-grid" aria-label="Tools and support">
        <div className="bts-footer-col">
          <h2>Explore DNS signals</h2>
          <a href="/csv-batch-capacity-planner/">CSV Batch Capacity Planner</a>
          <a href="/dns-stack-decoder/">DNS Stack Decoder</a>
          <a href="/compare/">Compare tools</a>
        </div>
        <div className="bts-footer-col">
          <h2>Check a provider</h2>
          {Object.entries(providers).map(([slug, name]) => <a key={slug} href={`/dns/${slug}/`}>{name}</a>)}
        </div>
        <div className="bts-footer-col">
          <h2>Installation guides</h2>
          {Object.entries(installGuides).map(([name, url]) => <a key={name} href={url}>{name}</a>)}
        </div>
        <div className="bts-footer-col">
          <h2>Help and documentation</h2>
          <a href="/methodology/">Methodology</a>
          <a href="/help/">Help Center</a>
          <a href="/invoice/">Reimbursement attachment</a>
        </div>
      </nav>
    </footer>
  );
}
