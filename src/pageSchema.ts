import { canonicalUrl, type CanonicalPath } from './pageMeta';
import { PLANNER_FAQS, PLANNER_H1, PLANNER_LEAD } from './engine/batchCapacityPlanner';

export const schemaSummaries = {
  '/csv-tech-stack-checker/': ['CSV Tech Stack Studio',
    'Choose the domain column in an authorized CSV. BulkTechStack checks each unique domain once and rejoins results to the original account rows. Start with up to 10 unique domains for free.'],
  '/csv-batch-capacity-planner/': [PLANNER_H1, PLANNER_LEAD],
  '/compare/': ['DNS truth vs browser scrapers.',
    'Compare BulkTechStack, BuiltWith, Wappalyzer, TechnologyChecker.io and RunsOnWhat. Consider whether you need to check a known list, inspect website technologies or discover new accounts.'],
  '/builtwith-alternative/': ['The transparent BuiltWith alternative for RevOps.',
    'Compare DNS evidence, CSV exports and costs for your existing CRM territory. Use the comparison calculator to explore a budget, then check coverage for the technology you need.'],
  '/wappalyzer-alternative/': ['See the enterprise stack Wappalyzer cannot scrape.',
    'Compare website technology detection with DNS signals for mail, identity and security. A public record may suggest a provider even when the website does not load its scripts.'],
  '/vs-runsonwhat/': ['Beyond single-domain lookups: bulk CSVs, SPF audits, and ICP scoring.',
    'Compare RunsOnWhat and BulkTechStack for technology-based discovery and enrichment. Check whether you need to find companies by tool or review the domains in an existing account list.'],
} satisfies Partial<Record<CanonicalPath, [string, string]>>;

const marker = 'data-bts-page-schema';

function serialize(path: Parameters<typeof canonicalUrl>[0], inLanguage: string, name: string, description: string) {
  const url = canonicalUrl(path);
  const isPlanner = path === '/csv-batch-capacity-planner/';
  const app = path === '/csv-tech-stack-checker/' || isPlanner;
  const items: object[] = [
    isPlanner
      ? {
          '@type': 'WebApplication',
          name,
          description,
          url,
          inLanguage,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web',
        }
      : { '@type': app ? 'WebApplication' : 'WebPage', name, description, url, inLanguage },
  ];
  if (app) {
    items.push({
      '@type': 'BreadcrumbList',
      itemListElement: isPlanner
        ? [
            { '@type': 'ListItem', position: 1, name: 'BulkTechStack', item: canonicalUrl('/') },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'CSV Tech Stack Studio',
              item: canonicalUrl('/csv-tech-stack-checker/'),
            },
            { '@type': 'ListItem', position: 3, name, item: url },
          ]
        : [
            { '@type': 'ListItem', position: 1, name: 'BulkTechStack', item: canonicalUrl('/') },
            { '@type': 'ListItem', position: 2, name, item: url },
          ],
    });
  }
  if (isPlanner) {
    items.push({
      '@type': 'FAQPage',
      inLanguage,
      mainEntity: PLANNER_FAQS.map(({ q, a }) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    });
  }
  return items.map(item => JSON.stringify({ '@context': 'https://schema.org', ...item }).replaceAll('<', '\\u003c'));
}

function scripts(values: string[]) {
  return values.map(json => `<script type="application/ld+json" ${marker}>${json}</script>`).join('\n    ');
}

export function pageSchema(...args: Parameters<typeof serialize>) {
  return scripts(serialize(...args));
}

function routeValues(path: string) {
  if (!Object.hasOwn(schemaSummaries, path)) return [];
  const key = path as keyof typeof schemaSummaries;
  return serialize(key, 'en', ...schemaSummaries[key]);
}

export function routeSchema(path: string) {
  return scripts(routeValues(path));
}

export function syncPageSchema(doc: Document, path: CanonicalPath) {
  const current = doc.head.querySelectorAll(`script[type="application/ld+json"][${marker}]`);
  const values = routeValues(path);
  if (current.length === values.length && values.every((json, i) => current[i].textContent === json)) return;
  current.forEach(tag => tag.remove());
  for (const json of values) {
    const tag = doc.createElement('script');
    tag.type = 'application/ld+json';
    tag.setAttribute(marker, '');
    tag.textContent = json;
    doc.head.appendChild(tag);
  }
}
