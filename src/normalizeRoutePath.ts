import { bulkPages } from './bulkGuides/routes';
import { paths as dnsPaths } from './dnsGuides/routes';
import { PAGE_TITLES, type CanonicalPath } from './pageMeta';

// /builtwith-alternative/ consolidates via 308 redirect into the canonical /vs-builtwith/ guide.
const aliases = new Map<string, CanonicalPath>([
  ['/csv-studio', '/csv-tech-stack-checker/'],
  ['/alternatives', '/compare/'],
  ['/builtwith-alternative', '/vs-builtwith/'],
  ['/vs-wappalyzer', '/wappalyzer-alternative/'],
  ['/runsonwhat-alternative', '/vs-runsonwhat/'],
  ['/support', '/contact/'],
  ['/security', '/privacy/'],
  ['/refund', '/refunds/'],
  ['/vendors', '/'],
]);

// Standalone static HTML routes built outside the main SPA shell.
export const STATIC_DOCUMENT_PATHS = new Set<string>([
  ...dnsPaths,
  ...Object.values(bulkPages).map(page => page.path),
  '/help/',
  '/for-outbound-sdrs/',
  '/invoice/',
  '/methodology/',
  '/es/',
  '/de/',
  '/fr/',
  '/ja/',
  '/pt/',
]);

const STATIC_EMBED_PATHS = new Set<string>(['/embed/dns-check/']);

function canonicalizeDocumentPath(rawPath: string): string {
  const hashIdx = rawPath.indexOf('#');
  const withoutHash = hashIdx >= 0 ? rawPath.slice(0, hashIdx) : rawPath;
  const qIdx = withoutHash.indexOf('?');
  const pathPart = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  const clean = pathPart.toLowerCase().replace(/\/+$/, '');
  return clean + '/';
}

// Standalone HTML documents (bulkGuides, dnsGuides, /methodology/, locales, and /embed/dns-check)
// must load via native browser navigation rather than the main SPA router.
export function isStaticDocumentPath(rawPath: string): boolean {
  const canonical = canonicalizeDocumentPath(rawPath);
  return STATIC_DOCUMENT_PATHS.has(canonical) || STATIC_EMBED_PATHS.has(canonical);
}

function isPage(path: string): path is CanonicalPath {
  return Object.hasOwn(PAGE_TITLES, path);
}

// One allowlist for client navigation, Worker redirects and anonymous event paths.
export function normalizeRoutePath(rawPath: string) {
  const hashIdx = rawPath.indexOf('#');
  const withoutHash = hashIdx >= 0 ? rawPath.slice(0, hashIdx) : rawPath;
  const hash = hashIdx >= 0 ? rawPath.slice(hashIdx) : '';
  const qIdx = withoutHash.indexOf('?');
  const pathPart = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  const search = qIdx >= 0 ? withoutHash.slice(qIdx) : '';
  const clean = pathPart.toLowerCase().replace(/\/+$/, '');
  const canonical = clean + '/';
  const path: CanonicalPath = aliases.get(clean) ?? (isPage(canonical) ? canonical : '/404');
  return { path, hash: clean === '/vendors' ? '#signals' : hash, search };
}

export function resolvePublicRoute(rawPath: string): { path: string; hash: string; search: string } {
  const normalized = normalizeRoutePath(rawPath);
  if (normalized.path !== '/404') return normalized;
  const canonical = canonicalizeDocumentPath(rawPath);
  if (STATIC_DOCUMENT_PATHS.has(canonical)) {
    return { path: canonical, hash: normalized.hash, search: normalized.search };
  }
  return normalized;
}
