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
  '/csv-tech-stack-checker/': 'CSV Tech Stack Checker for CRM Exports — BulkTechStack',
  '/compare/': 'DNS Stack Checkers Compared — BulkTechStack',
  '/builtwith-alternative/': 'BuiltWith Alternative for Bulk DNS Enrichment — BulkTechStack',
  '/wappalyzer-alternative/': 'Wappalyzer Alternative for Back-Office SaaS — BulkTechStack',
  '/vs-runsonwhat/': 'BulkTechStack vs RunsOnWhat — DNS Observatory Comparison',
  '/pricing/': 'Pricing for DNS Checks and CSV Enrichment — BulkTechStack',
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
    'Check each unique domain once using live DNS records in your browser. Export an enriched CSV that keeps your account IDs, custom columns, and duplicate rows.',
  '/compare/':
    'Compare BulkTechStack vs BuiltWith, Wappalyzer, TechnologyChecker.io, and RunsOnWhat across live DoH DNS truth, SPF audits, CSV rejoin, and pricing.',
  '/builtwith-alternative/':
    'Transparent BuiltWith alternative for RevOps: live RFC 8484 DNS records, lossless CRM CSV rejoin, 134 B2B vendor fingerprints, and zero server storage.',
  '/wappalyzer-alternative/':
    'See the back-office AI, IAM, and security stack browser extensions miss via live authoritative MX, TXT, NS, CAA, and DMARC lookups.',
  '/vs-runsonwhat/':
    'Compare BulkTechStack vs RunsOnWhat: bulk CRM CSV enrichment, 134 MIT-clean rules, RFC 7208 SPF audits, ICP scoring, and Clay/Claude export.',
  '/pricing/':
    'Check up to 10 unique domains per batch for free in your browser. Compare the CSV Pack for larger lists with planned subscription tiers.',
  '/about/':
    'RFC 8484 hedged DoH transport, CAA PKI resolution, opt-in subdomain CNAME probes, RFC 7208 SPF audits, and 2-check anti-flake watchlist.',
  '/contact/': 'Reach the BulkTechStack team for DNS signal reports, CSV workflow questions, or launch notices.',
  '/privacy/': 'Zero server domain storage: all CSV parsing and DNS enrichment run strictly in browser memory.',
  '/terms/': 'Terms of Service for BulkTechStack browser-local DNS inspection and intelligence exports.',
  '/refunds/': 'Clear refund commitments for BulkTechStack CSV Packs and territory plans.',
  '/cookies/': 'See how essential storage supports purchases and how to allow or decline optional Google Analytics and Microsoft Clarity cookies.',
  '/404': 'The requested BulkTechStack observatory route does not exist.',
};

export const LANDING_HEADINGS = {
  '/': 'Catch the stack browser extensions miss.',
  '/pricing/': 'Free in your browser. Paid at territory scale.',
  '/csv-tech-stack-checker/': 'CSV Tech Stack Studio',
} satisfies Partial<Record<CanonicalPath, string>>;

export function isLandingPage(path: CanonicalPath): path is keyof typeof LANDING_HEADINGS {
  return Object.hasOwn(LANDING_HEADINGS, path);
}

export function applicationJson(path: CanonicalPath): string | null {
  if (!isLandingPage(path)) return null;
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'BulkTechStack',
    url: canonicalUrl(path),
    description: PAGE_DESCRIPTIONS[path],
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Any',
    offers: { '@type': 'Offer', name: 'Free Observatory', price: '0', priceCurrency: 'USD' },
  }).replaceAll('<', '\\u003c');
}

export function canonicalUrl(path: CanonicalPath): string {
  return 'https://bulktechstack.com' + path;
}
