import { canonicalUrl } from './pageMeta';

export function pageSchema(path: Parameters<typeof canonicalUrl>[0], inLanguage: string, name: string, description: string) {
  const url = canonicalUrl(path);
  const app = path === '/csv-tech-stack-checker/';
  const items: object[] = [
    { '@type': app ? 'WebApplication' : 'WebPage', name, description, url, inLanguage },
  ];
  if (app) {
    items.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'BulkTechStack', item: canonicalUrl('/') },
        { '@type': 'ListItem', position: 2, name, item: url },
      ],
    });
  }
  return items.map(item => {
    const json = JSON.stringify({ '@context': 'https://schema.org', ...item }).replaceAll('<', '\\u003c');
    return `<script type="application/ld+json">${json}</script>`;
  }).join('\n    ');
}
