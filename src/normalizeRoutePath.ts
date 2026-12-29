import { PAGE_TITLES, type CanonicalPath } from './pageMeta';

const aliases = new Map<string, CanonicalPath>([
  ['/csv-studio', '/csv-tech-stack-checker/'],
  ['/alternatives', '/compare/'],
  ['/vs-builtwith', '/builtwith-alternative/'],
  ['/vs-wappalyzer', '/wappalyzer-alternative/'],
  ['/runsonwhat-alternative', '/vs-runsonwhat/'],
  ['/methodology', '/about/'],
  ['/support', '/contact/'],
  ['/security', '/privacy/'],
  ['/refund', '/refunds/'],
  ['/vendors', '/'],
]);

function isPage(path: string): path is CanonicalPath {
  return Object.hasOwn(PAGE_TITLES, path);
}

// Shared by client navigation, edge redirects and anonymous event path scrubbing.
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
