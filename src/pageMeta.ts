import type { languages } from './landing/languages';

export const SCANNER_HEADLINE = 'Catch the stack browser extensions miss.';

export type CanonicalPath =
  | '/'
  | '/csv-tech-stack-checker/'
  | '/compare/'
  | '/builtwith-alternative/'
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
  '/csv-tech-stack-checker/': 'CSV Tech Stack Studio — BulkTechStack',
  '/compare/': 'DNS Stack Checkers Compared — BulkTechStack',
  '/builtwith-alternative/': 'BuiltWith Alternative for Bulk DNS Enrichment — BulkTechStack',
  '/wappalyzer-alternative/': 'Wappalyzer Alternative for Back-Office SaaS — BulkTechStack',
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
  '/csv-tech-stack-checker/':
    'Enrich CRM CSV exports locally in your browser via RFC 8484 DoH with lossless Account ID preservation and duplicate host deduplication.',
  '/compare/':
    'Compare BulkTechStack vs BuiltWith, Wappalyzer, TechnologyChecker.io, and RunsOnWhat across live DoH DNS truth, SPF audits, CSV rejoin, and pricing.',
  '/builtwith-alternative/':
    'Transparent BuiltWith alternative for RevOps: live RFC 8484 DNS records, lossless CRM CSV rejoin, 134 B2B vendor fingerprints, and zero server storage.',
  '/wappalyzer-alternative/':
    'See the back-office AI, IAM, and security stack browser extensions miss via live authoritative MX, TXT, NS, CAA, and DMARC lookups.',
  '/vs-runsonwhat/':
    'Compare BulkTechStack vs RunsOnWhat: bulk CRM CSV enrichment, 134 MIT-clean rules, RFC 7208 SPF audits, ICP scoring, and Clay/Claude export.',
  '/pricing/':
    'Free live DNS Observatory in your browser today with transparent planned territory tiers and zero server storage.',
  '/about/':
    'RFC 8484 hedged DoH transport, CAA PKI resolution, opt-in subdomain CNAME probes, RFC 7208 SPF audits, and 2-check anti-flake watchlist.',
  '/contact/': 'Reach the BulkTechStack team for DNS signal reports, CSV workflow questions, or launch notices.',
  '/privacy/': 'Zero server domain storage: all CSV parsing and DNS enrichment run strictly in browser memory.',
  '/terms/': 'Terms of Service for BulkTechStack browser-local DNS inspection and intelligence exports.',
  '/refunds/': 'Clear refund commitments for BulkTechStack CSV Packs and territory plans.',
  '/cookies/': 'See how essential storage supports purchases and how to allow or decline optional Google Analytics and Microsoft Clarity cookies.',
  '/404': 'The requested BulkTechStack observatory route does not exist.',
};

// Preserve the scanner's existing entry points when serving files instead of an SPA fallback.
export const aliases = new Map<string, CanonicalPath>([
  ['/csv-studio/', '/csv-tech-stack-checker/'], ['/alternatives/', '/compare/'],
  ['/vs-builtwith/', '/builtwith-alternative/'], ['/vs-wappalyzer/', '/wappalyzer-alternative/'],
  ['/runsonwhat-alternative/', '/vs-runsonwhat/'], ['/methodology/', '/about/'],
  ['/support/', '/contact/'], ['/security/', '/privacy/'], ['/refund/', '/refunds/'],
  ['/vendors/', '/'],
]);

export function isCanonicalPath(path: string): path is CanonicalPath {
  return Object.hasOwn(PAGE_TITLES, path);
}

export function canonicalUrl(path: CanonicalPath | typeof languages[number]['path']): string {
  return 'https://bulktechstack.com' + path;
}
