import type { languages } from './landing/languages';

export const SCANNER_HEADLINE = 'Catch the stack browser extensions miss.';

export type CanonicalPath =
  | '/'
  | '/dns-stack-decoder/'
  | '/csv-tech-stack-checker/'
  | '/csv-batch-capacity-planner/'
  | '/compare/'
  | '/builtwith-vs-wappalyzer/'
  | '/vs-builtwith/'
  | '/mxtoolbox-alternative/'
  | '/wappalyzer-alternative/'
  | '/vs-runsonwhat/'
  | '/pricing/'
  | '/about/'
  | '/contact/'
  | '/privacy/'
  | '/terms/'
  | '/refunds/'
  | '/cookies/'
  | '/404';

export const PAGE_TITLES: Record<CanonicalPath, string> = {
  '/': 'BulkTechStack — Live DNS Tech Stack Observatory',
  '/dns-stack-decoder/': 'DNS Stack Decoder: SPF, DMARC, MX & TXT | BulkTechStack',
  '/csv-tech-stack-checker/': 'CSV Tech Stack Studio — BulkTechStack',
  '/csv-batch-capacity-planner/': 'CSV Batch Capacity Planner & Credit Calculator — BulkTechStack',
  '/compare/': 'DNS Stack Checkers Compared — BulkTechStack',
  '/builtwith-vs-wappalyzer/': 'BuiltWith vs Wappalyzer: Cost & CSV Guide — BulkTechStack',
  '/vs-builtwith/': 'BulkTechStack vs BuiltWith: CSV Enrichment or Website Research?',
  '/mxtoolbox-alternative/': 'MXToolbox Alternative for Bulk SPF, DMARC & CSV Audits | BulkTechStack',
  '/wappalyzer-alternative/': 'Wappalyzer Alternative for Bulk CSV Lookups — BulkTechStack',
  '/vs-runsonwhat/': 'BulkTechStack vs RunsOnWhat — DNS Observatory Comparison',
  '/pricing/': 'Pricing — BulkTechStack',
  '/about/': 'Methodology & Signal Integrity — BulkTechStack',
  '/contact/': 'Contact — BulkTechStack',
  '/privacy/': 'Privacy Policy — BulkTechStack',
  '/terms/': 'Terms of Service — BulkTechStack',
  '/refunds/': 'Refund Policy — BulkTechStack',
  '/cookies/': 'Cookie Notice — BulkTechStack',
  '/404': 'Page Not Found — BulkTechStack',
};

export const PAGE_DESCRIPTIONS: Record<CanonicalPath, string> = {
  '/': 'Query live MX, TXT, CNAME, NS, CAA, and DMARC records directly from your browser. Fingerprint 134 B2B vendors with zero server storage.',
  '/dns-stack-decoder/': 'Decode one domain’s SPF, DMARC, MX and TXT records for free. Trace mail routes and vendor signals to public DNS evidence, then copy Markdown or JSON.',
  '/csv-tech-stack-checker/':
    'Enrich CRM CSV exports locally in your browser via RFC 8484 DoH with lossless Account ID preservation and duplicate host deduplication.',
  '/csv-batch-capacity-planner/':
    'Offline CSV batch credit calculator: deduplicate domains, audit shared-domain rows, and plan Free (10/batch) vs $29 once CSV Pack (5×250) runs locally.',
  '/compare/':
    'Compare BulkTechStack vs BuiltWith, Wappalyzer, TechnologyChecker.io, and RunsOnWhat across live DoH DNS truth, SPF audits, CSV rejoin, and pricing.',
  '/builtwith-vs-wappalyzer/':
    'BuiltWith (~$295/mo) vs Wappalyzer (~$250/mo) for bulk domain checks. Already have a CSV? Audit SPF, DMARC & 134 DNS signals locally—10 free, $29 once.',
  '/vs-builtwith/':
    'Compare public DNS checks for your existing CSV with BuiltWith website technology reports. Try 10 domains free or get five batches for $29 with no monthly fee.',
  '/mxtoolbox-alternative/':
    'Need an MXToolbox alternative for bulk domain lists? Audit SPF 10-lookup limits, MX, DMARC & 134 B2B vendor signals from your CSV in-browser. 10 domains free, $29 once for 5×250.',
  '/wappalyzer-alternative/':
    'Wappalyzer bulk lookup alternative for existing CSVs: skip $2,400/yr CRM syncs. Check 10 domains free in your browser or 5×250 for $29 once.',
  '/vs-runsonwhat/':
    'Compare BulkTechStack vs RunsOnWhat: bulk CRM CSV enrichment, 134 MIT-clean rules, RFC 7208 SPF audits, ICP scoring, and Clay/Claude export.',
  '/pricing/':
    'Scan up to 10 unique domains per batch for free, or pay $29 once for five CSV Pack batches of up to 250 each. No subscription or auto-renewal.',
  '/about/':
    'RFC 8484 hedged DoH transport, CAA PKI resolution, opt-in subdomain CNAME probes, RFC 7208 SPF audits, and 2-check anti-flake watchlist.',
  '/contact/': 'Reach the BulkTechStack team for DNS signal reports, CSV workflow questions, or launch notices.',
  '/privacy/': 'How the browser-local CSV scanner, embedded DNS checker, optional analytics and payment records handle data.',
  '/terms/': 'Terms of Service for BulkTechStack browser-local DNS inspection and intelligence exports.',
  '/refunds/': 'Clear refund commitments for BulkTechStack CSV Packs and territory plans.',
  '/cookies/': 'See how essential storage supports purchases and how to allow or decline optional Google Analytics and Microsoft Clarity cookies.',
  '/404': 'The requested BulkTechStack observatory route does not exist.',
};

// The app, static alias shells and event ingestion must agree on every legacy URL.
export const ENGLISH_ALIASES = new Map<string, CanonicalPath>([
  ['/csv-studio/', '/csv-tech-stack-checker/'], ['/alternatives/', '/compare/'],
  ['/builtwith-alternative/', '/vs-builtwith/'],
  ['/vs-wappalyzer/', '/wappalyzer-alternative/'],
  ['/runsonwhat-alternative/', '/vs-runsonwhat/'],
  ['/support/', '/contact/'], ['/security/', '/privacy/'], ['/refund/', '/refunds/'],
  ['/vendors/', '/'],
]);
export const aliases = ENGLISH_ALIASES;

export function isCanonicalPath(path: string): path is CanonicalPath {
  return Object.hasOwn(PAGE_TITLES, path);
}

export function englishPage(path: string): CanonicalPath {
  return ENGLISH_ALIASES.get(path) ?? (isCanonicalPath(path) ? path : '/404');
}

export function canonicalUrl(path: CanonicalPath | typeof languages[number]['path'] | '/es/' | '/de/'): string {
  return 'https://bulktechstack.com' + path;
}

export function ogImageUrl(path: string): string {
  if (path === '/pricing/') {
    return 'https://bulktechstack.com/press/bulktechstack-pricing.png';
  }
  if (
    path === '/dns-stack-decoder/' ||
    path.startsWith('/dns/') ||
    path.startsWith('/bulk-') ||
    path === '/agency-tech-stack-audit/' ||
    path === '/cli-and-extension/'
  ) {
    return 'https://bulktechstack.com/press/bulktechstack-decoder.png';
  }
  return 'https://bulktechstack.com/press/bulktechstack-home.png';
}
