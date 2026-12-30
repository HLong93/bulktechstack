import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { faq, heading, intro, schema } from './src/decoderContent';
import { StaticPage } from './src/StaticPage';
import { PAGE_DESCRIPTIONS, PAGE_TITLES, type CanonicalPath, canonicalUrl } from './src/pageMeta';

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
        for (const path of Object.keys(PAGE_TITLES) as CanonicalPath[]) {
          if (path === '/404') continue;
          const title = escape(PAGE_TITLES[path]);
          const description = escape(PAGE_DESCRIPTIONS[path]);
          let html = shell.replace(/<title>[^<]+<\/title>/, () =>
            '<title>' + title + '</title>\n    <link rel="canonical" href="' + canonicalUrl(path) + '" />');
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
          if (!html.includes('href="' + canonicalUrl(path) + '"')) throw new Error('Missing canonical ' + path);
          if (path === '/dns-stack-decoder/') {
            // createRoot replaces this entire fallback, including structured data, on SPA mount.
            html = html.replace(root, () => `<div id="root"><main class="decoder">
              <h1 class="bts-page-title">${escape(heading)}</h1><p>${escape(intro)}</p>
              <p>Enable JavaScript for live DNS queries and saved examples. <a href="/about/">Read the methodology</a></p>
              <h2>DNS stack decoder FAQ</h2>
              ${faq.map(([q, a]) => `<h3>${escape(q)}</h3><p>${escape(a)}</p>`).join('\n')}
              <script type="application/ld+json">${schema}</script></main></div>`);
          } else {
            const content = renderToStaticMarkup(createElement(StaticPage, { path }));
            html = html.replace(root, () => `<div id="root">${content}</div>`);
          }
          if (path === '/') index.source = html;
          else this.emitFile({ type: 'asset', fileName: path.slice(1) + 'index.html', source: html });
        }
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), routeMetadata()],
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2022',
    rollupOptions: {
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
