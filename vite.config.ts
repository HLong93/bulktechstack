import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { defineConfig, normalizePath, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { buildSync } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';
import { faq, heading, intro, schema } from './src/decoderContent';
import { bulkLinks, renderBulk } from './src/bulkGuides/render';
import { bulkPages, views } from './src/bulkGuides/routes';
import { guideLinks, renderGuide } from './src/dnsGuides/render';
import { providers, type Provider } from './src/dnsGuides/routes';
import { embedHtml, widgetPath } from './src/embed/contract';
import { homePaths, missingTranslation } from './src/i18n/home';
import { renderPage } from './src/i18n/render';
import { renderDocument } from './src/landing/document';
import { staticLandingLocales } from './src/landing/languages';
import { StaticPage } from './src/StaticPage';
import { PAGE_TITLES, type CanonicalPath } from './src/pageMeta';
import { renderResource, resources } from './src/resources/staticPages';

// Stamp a valid Shipsite version marker onto built HTML documents for first-party events.
const SITE_VERSION_ID = (() => {
  const envVal = process.env.SHIPSITE_VERSION_ID?.trim();
  if (envVal && /^(?:(?:sv|ver|version|site_version|v)_[a-zA-Z0-9][a-zA-Z0-9_-]{2,47})$/.test(envVal)) {
    return envVal;
  }
  try {
    const sha = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    if (/^[a-f0-9]{7,12}$/i.test(sha)) return `ver_bts_${sha}`;
  } catch { /* fallback when built outside git */ }
  return 'ver_bts_release';
})();

function stampVersion(html: string): string {
  if (html.includes('data-shipsite-version-id=')) return html;
  return html.replace(/<html\b([^>]*)>/i, `<html$1 data-shipsite-version-id="${SITE_VERSION_ID}">`);
}

// Preserve legacy entry points in Vite dev/preview (production redirects are owned by worker/index.ts).
const aliases = new Map([
  ['/csv-studio', '/csv-tech-stack-checker/'], ['/alternatives', '/compare/'],
  ['/builtwith-alternative', '/vs-builtwith/'],
  ['/vs-wappalyzer', '/wappalyzer-alternative/'],
  ['/runsonwhat-alternative', '/vs-runsonwhat/'],
  ['/support', '/contact/'], ['/security', '/privacy/'], ['/refund', '/refunds/'], ['/vendors', '/#signals'],
]);

// Dedicated static landing entries (/fr/, /ja/, /pt/) built with src/landing/client.ts only.
const staticLandingEntries = new Map(
  staticLandingLocales.map(locale => [
    normalizePath(resolve(`./${locale}/index.html`)),
    `/${locale}/`,
  ]),
);

function knownRoutes(preview: boolean): Connect.NextHandleFunction {
  return (req, res, next) => {
    const [pathname, ...query] = (req.url ?? '').split('?');
    if (missingTranslation(pathname)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' });
      res.end('Not found');
      return;
    }
    const path = pathname.replace(/\/$/, '');
    const alias = aliases.get(path);
    if (alias) {
      const [target, fragment] = alias.split('#');
      const location = target + (query.length ? '?' + query.join('?') : '') + (fragment ? '#' + fragment : '');
      res.writeHead(302, { Location: location }).end();
      return;
    }
    const canonical = `${path}/`;
    if (resources.some(resource => resource.path === canonical) || [...staticLandingEntries.values()].includes(canonical)) {
      req.url = canonical + 'index.html';
    } else if (path && (Object.hasOwn(PAGE_TITLES, canonical) || Object.values(homePaths).includes(canonical as never))) {
      req.url = preview ? canonical + 'index.html' : '/index.html';
    }
    next();
  };
}

function staticRoutes(): Plugin {
  return {
    name: 'static-routes',
    enforce: 'pre',
    resolveId(id) {
      if (staticLandingEntries.has(id)) return id;
    },
    load(id) {
      if (staticLandingEntries.has(id)) return readFileSync('index.html', 'utf8');
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        const landingPath = staticLandingEntries.get(normalizePath(context.filename));
        if (landingPath) return stampVersion(renderDocument(html, landingPath));
        if (!html.includes('<!-- resource-page -->')) return stampVersion(html);
        const path = context.path.replace(/index\.html$/, '');
        return stampVersion(html.replace('<!-- resource-page -->', () => renderResource(path)));
      },
    },
    configureServer(server) {
      server.middlewares.use(knownRoutes(false));
    },
    configurePreviewServer(server) {
      server.middlewares.use(knownRoutes(true));
    },
  };
}

// These documents deliberately never import the React, analytics or account shell.
function standalonePages(): Plugin {
  function guideScript(directory = 'dnsGuides') {
    return buildSync({ entryPoints: [`src/${directory}/client.ts`], bundle: true, minify: true, write: false, format: 'iife' }).outputFiles[0].text;
  }
  function render(widget: boolean) {
    const script = buildSync({
      entryPoints: [widget ? 'src/embed/widget.ts' : 'src/embed/copy.ts'],
      bundle: true, minify: true, format: 'iife', target: 'es2022', write: false,
    }).outputFiles[0].text;
    const name = widget ? 'widget' : 'methodology';
    const rendered = readFileSync(`src/embed/${name}.html`, 'utf8')
      .replace('{{SCRIPT}}', () => script)
      .replace('{{EMBED_HTML}}', () => embedHtml.replaceAll('<', '&lt;').replaceAll('>', '&gt;'))
      .replace('{{PREVIEW}}', () => embedHtml.replace('https://bulktechstack.com', ''));
    return widget ? rendered : stampVersion(rendered);
  }
  return {
    name: 'standalone-dns-pages',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0];
        const view = views.find(v => bulkPages[v].path === path);
        if (view) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(stampVersion(renderBulk(view, guideScript('bulkGuides'))));
          return;
        }
        const key = /^\/dns\/([a-z0-9-]+)\/$/.exec(path ?? '')?.[1];
        if (key && Object.hasOwn(providers, key)) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(stampVersion(renderGuide(key as Provider, guideScript())));
          return;
        }
        if (path !== '/methodology/' && path !== widgetPath) return next();
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(render(path === widgetPath));
      });
    },
    generateBundle() {
      const bulkScript = guideScript('bulkGuides');
      for (const view of views) {
        this.emitFile({ type: 'asset', fileName: bulkPages[view].path.slice(1) + 'index.html', source: stampVersion(renderBulk(view, bulkScript)) });
      }
      const script = guideScript();
      for (const key of Object.keys(providers) as Provider[]) {
        this.emitFile({ type: 'asset', fileName: `dns/${key}/index.html`, source: stampVersion(renderGuide(key, script)) });
      }
      this.emitFile({ type: 'asset', fileName: 'methodology/index.html', source: render(false) });
      this.emitFile({ type: 'asset', fileName: widgetPath.slice(1) + 'index.html', source: render(true) });
    },
  };
}

function routeMetadata(): Plugin {
  return {
    name: 'route-metadata',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const index = bundle['index.html'];
        if (!index || index.type !== 'asset' || typeof index.source !== 'string') {
          throw new Error('Expected Vite HTML output');
        }
        const shell = index.source;
        const root = '<div id="root"></div>';
        if (!shell.includes(root)) throw new Error('Missing React mount point');
        const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
          .replaceAll('<', '&lt;').replaceAll('>', '&gt;');
        const findChunk = (suffix: string) =>
          Object.values(bundle).find(
            (item) =>
              item.type === 'chunk' &&
              (item.facadeModuleId?.replaceAll('\\', '/').endsWith(suffix) ||
                item.moduleIds?.some((id) => id.replaceAll('\\', '/').endsWith(suffix)))
          );
        const buildPreloads = (chunks: Array<ReturnType<typeof findChunk>>) => {
          const seen = new Set<string>();
          const tags: string[] = [];
          for (const chunk of chunks) {
            if (!chunk || chunk.type !== 'chunk') continue;
            for (const file of [chunk.fileName, ...(chunk.imports ?? [])]) {
              if (seen.has(file)) continue;
              seen.add(file);
              const href = `/${file}`;
              if (!shell.includes(`href="${href}"`)) {
                tags.push(`<link rel="modulepreload" crossorigin href="${href}">`);
              }
            }
          }
          return tags;
        };
        const appChunk = findChunk('/src/App.tsx');
        const routeChunkMap: Partial<Record<CanonicalPath, string>> = {
          '/csv-tech-stack-checker/': '/src/pages/CsvStudioPage.tsx',
          '/pricing/': '/src/pages/PricingPage.tsx',
          '/csv-batch-capacity-planner/': '/src/components/CsvBatchPlannerPage.tsx',
        };
        const injectPreloads = (html: string, routePath: CanonicalPath) => {
          const extra = routeChunkMap[routePath] ? findChunk(routeChunkMap[routePath]!) : undefined;
          const tags = buildPreloads(extra ? [appChunk, extra] : [appChunk]);
          return tags.length > 0
            ? html.replace('</head>', () => `    ${tags.join('\n    ')}\n  </head>`)
            : html;
        };
        for (const path of Object.keys(PAGE_TITLES) as CanonicalPath[]) {
          if (path === '/404') continue;
          if (path === '/') {
            index.source = stampVersion(injectPreloads(renderPage(shell, '/'), '/'));
            continue;
          }
          let html = injectPreloads(renderPage(shell, path), path);
          if (path === '/dns-stack-decoder/') {
            // createRoot replaces this entire fallback, including structured data, on SPA mount.
            html = html.replace(root, () => `<div id="root"><main class="decoder">
              <h1 class="bts-page-title">${escape(heading)}</h1><p>${escape(intro)}</p>
              <p>Enable JavaScript for live DNS queries and saved examples. <a href="/about/">Read the methodology</a></p>
              <nav aria-label="Bulk DNS checks">${bulkLinks}</nav>
              <nav aria-label="Provider checks">${guideLinks}</nav>
              <h2>DNS stack decoder FAQ</h2>
              ${faq.map(([q, a]) => `<h3>${escape(q)}</h3><p>${escape(a)}</p>`).join('\n')}
              <script type="application/ld+json">${schema}</script></main></div>`);
          } else {
            const content = renderToStaticMarkup(createElement(StaticPage, { path }));
            html = html.replace(root, () => `<div id="root">${content}</div>`);
          }
          this.emitFile({ type: 'asset', fileName: path.slice(1) + 'index.html', source: stampVersion(html) });
        }
        for (const path of [homePaths.es, homePaths.de]) {
          this.emitFile({ type: 'asset', fileName: path.slice(1) + 'index.html', source: stampVersion(renderPage(shell, path)) });
        }
      },
    },
  };
}

export default defineConfig({
  appType: 'mpa',
  plugins: [react(), staticRoutes(), routeMetadata(), standalonePages()],
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2022',
    rollupOptions: {
      input: [
        'index.html',
        ...resources.map(({ path }) => path.slice(1) + 'index.html'),
        ...staticLandingEntries.keys(),
      ],
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/papaparse')) {
            return 'vendor-papaparse';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('/src/engine/vendorCatalog') || id.includes('\\src\\engine\\vendorCatalog')) {
            return 'engine-catalog';
          }
          return undefined;
        },
      },
    },
  },
});
