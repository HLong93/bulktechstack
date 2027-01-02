import { renderToStaticMarkup } from 'react-dom/server';
import { aliases, canonicalUrl, isCanonicalPath, ogImageUrl, PAGE_DESCRIPTIONS, PAGE_TITLES, SCANNER_HEADLINE } from '../pageMeta';
import { copy } from './copy';
import { pageSchema } from '../pageSchema';
import { LanguageBar } from './LanguageBar';
import { LandingPage } from './LandingPage';
import { alternates, isStaticLandingLocale, languages } from './languages';

export const entryPaths = new Set([
  ...Object.keys(PAGE_TITLES).filter(path => path !== '/404'),
  ...aliases.keys(),
  ...languages.filter(item => item.lang === 'en' || isStaticLandingLocale(item.lang)).map(item => item.path),
  '/404.html',
]);

function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

// Run before Vite resolves scripts and CSS. Localized FR/JA/PT pages never boot the scanner.
export function renderDocument(shell: string, path: string): string {
  if (!entryPaths.has(path)) throw new Error(`Not a site entry: ${path}`);
  const landing = languages.find(item => item.path === path);
  const lang = landing?.lang ?? 'en';
  const english = path === '/404.html' ? '/404' : aliases.get(path) ?? (isCanonicalPath(path) ? path : undefined);
  const route = landing?.path ?? english;
  const text = english ? { title: PAGE_TITLES[english], description: PAGE_DESCRIPTIONS[english] }
    : isStaticLandingLocale(lang) ? copy[lang] : undefined;
  if (!route || !text) throw new Error(`Missing metadata for ${path}`);
  const title = escape(text.title);
  const description = escape(text.description);
  const tags = [`<title>${title}</title>`];
  if (route === '/404') tags.push('<meta name="robots" content="noindex" data-route-404 />');
  else tags.push(`<link rel="canonical" href="${canonicalUrl(route)}" />`);
  if (isStaticLandingLocale(lang)) {
    const { headline, intro } = copy[lang];
    tags.push(pageSchema(route, lang, Array.isArray(headline) ? headline.join('') : headline, intro));
  }
  if (landing) {
    for (const alt of alternates) {
      tags.push(`<link rel="alternate" hreflang="${alt.lang}" href="${canonicalUrl(alt.path)}" />`);
    }
  }
  let html = shell.replace('<html lang="en"', `<html lang="${lang}"`)
    .replace(/<title>[^<]+<\/title>/, () => tags.join('\n    '));
  if (path !== '/') {
    html = html.replace(/\s*<script\b[^>]*data-home-schema\b[^>]*>[\s\S]*?<\/script>/i, '');
  }
  const image = ogImageUrl(route);
  const metaUpdates: Record<string, string> = {
    description, 'og:title': title, 'og:description': description,
    'og:image': image,
    'twitter:title': title, 'twitter:description': description,
    'twitter:image': image,
  };
  if (route === '/404') {
    html = html.replace(/\s*<meta\s+property="og:url"[^>]*>/g, '');
  } else {
    metaUpdates['og:url'] = canonicalUrl(route);
  }
  for (const [name, value] of Object.entries(metaUpdates)) {
    const attr = name.startsWith('og:') ? 'property' : 'name';
    const key = attr + '="' + name + '"';
    const pattern = new RegExp('<meta\\s+' + key + '[^>]*>', 'g');
    if (html.match(pattern)?.length !== 1) throw new Error('Missing or duplicate ' + name);
    html = html.replace(pattern, () => `<meta ${key} content="${value}" />`);
  }
  if (isStaticLandingLocale(lang)) {
    html = html.replace('/src/main.tsx', '/src/landing/client.ts')
      .replace('<div id="root"></div>', () => renderToStaticMarkup(<LandingPage locale={lang} />));
  } else if (path === '/') {
    const fallback = renderToStaticMarkup(<><LanguageBar current="en" /><h1>{SCANNER_HEADLINE}</h1></>);
    html = html.replace('<div id="root"></div>', () => `<div id="root">${fallback}</div>`);
  }
  return html;
}
