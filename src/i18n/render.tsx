import { renderToString } from 'react-dom/server';
import { canonicalUrl, englishPage, PAGE_DESCRIPTIONS, PAGE_TITLES } from '../pageMeta';
import { StaticPage, summaries } from '../StaticPage';
import { pageSchema } from '../pageSchema';
import { copy } from './copy';
import { alternates, homePaths, translationAt, type Translation } from './home';
import { LanguageMenu } from './Language';
import { Landing } from './Landing';

function schema(lang: Translation) {
  const t = copy[lang];
  const items = [
    {
      '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'BulkTechStack',
      applicationCategory: 'BusinessApplication', operatingSystem: 'Web',
      url: canonicalUrl(homePaths[lang]), description: t.description,
      offers: { '@type': 'Offer', name: 'CSV Pack', price: '29', priceCurrency: 'USD', url: canonicalUrl('/pricing/') },
    },
    {
      '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: lang,
      mainEntity: t.faq.map(([name, text]) => ({
        '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text },
      })),
    },
  ];
  return items.map(item => `<script type="application/ld+json">${JSON.stringify(item).replaceAll('<', '\\u003c')}</script>`).join('\n    ');
}

const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// Use Vite's transformed shell so font, consent and hashed asset URLs stay intact.
export function renderPage(shell: string, requestPath: string): string {
  const lang = translationAt(requestPath);
  const path = englishPage(requestPath);
  if (!lang && path === '/404') throw new Error(`Unregistered page: ${requestPath}`);
  const title = escape(lang ? copy[lang].title : PAGE_TITLES[path]);
  const description = escape(lang ? copy[lang].description : PAGE_DESCRIPTIONS[path]);
  const url = canonicalUrl(lang ? homePaths[lang] : path);
  const head = [`<title>${title}</title>`, `<link rel="canonical" href="${url}" />`];
  if (requestPath === '/csv-tech-stack-checker/' || requestPath === '/compare/' ||
      requestPath === '/builtwith-alternative/' || requestPath === '/wappalyzer-alternative/' ||
      requestPath === '/vs-runsonwhat/') {
    head.push(pageSchema(requestPath, 'en', ...summaries[requestPath]));
  }
  let html = shell;
  if (requestPath !== '/') {
    html = html.replace(/\s*<script\b[^>]*data-home-schema\b[^>]*>[\s\S]*?<\/script>/i, '');
  }
  if (lang || requestPath === '/') {
    for (const link of alternates) {
      head.push(`<link rel="alternate" hreflang="${link.lang}" href="${link.href}" />`);
    }
    if (lang) {
      html = html.replace('<html lang="en"', `<html lang="${lang}"`);
      if (lang === 'de') {
        // HLO-548: Zero external Google Fonts requests on /de/ (GDPR / LG Muenchen compliance).
        html = html.replace(
          /\s*<link\b[^>]*href="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"]*"[^>]*\/?>/gi,
          ''
        );
      }
      head.push(schema(lang));
    }
    const body = renderToString(lang ? <Landing lang={lang} /> : <><LanguageMenu lang="en" /><StaticPage path="/" /></>);
    if (!html.includes('<div id="root"></div>')) throw new Error('Missing root mount');
    html = html.replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
  }
  html = html.replace(/<title>[^<]+<\/title>/, () => head.join('\n    '));
  for (const [name, value] of Object.entries({
    description, 'og:title': title, 'og:description': description,
    'twitter:title': title, 'twitter:description': description,
  })) {
    const attr = name.startsWith('og:') ? 'property' : 'name';
    const key = attr + '="' + name + '"';
    const pattern = new RegExp('<meta\\s+' + key + '[^>]*>', 'g');
    if (html.match(pattern)?.length !== 1) throw new Error('Missing or duplicate ' + name);
    html = html.replace(pattern, () => '<meta ' + key + ' content="' + value + '" />');
  }
  if (!html.includes(`rel="canonical" href="${url}"`)) throw new Error('Missing canonical ' + url);
  return html;
}
