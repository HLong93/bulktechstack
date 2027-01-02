import { PAGE_TITLES, type CanonicalPath } from './pageMeta';

// /methodology/ was the tenth alias. It now owns its URL and is not an SPA page.
const aliases = new Map<string, CanonicalPath>([
  ['/csv-studio/', '/csv-tech-stack-checker/'], ['/alternatives/', '/compare/'],
  ['/builtwith-alternative/', '/vs-builtwith/'], ['/vs-wappalyzer/', '/wappalyzer-alternative/'],
  ['/runsonwhat-alternative/', '/vs-runsonwhat/'], ['/support/', '/contact/'],
  ['/security/', '/privacy/'], ['/refund/', '/refunds/'], ['/vendors/', '/'],
]);

export function appPath(pathname: string): CanonicalPath {
  const name = pathname.toLowerCase().replace(/\/+$/, '') + '/';
  return aliases.get(name) ?? (Object.hasOwn(PAGE_TITLES, name) ? name as CanonicalPath : '/404');
}
