import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import {
  LANDING_HEADINGS, PAGE_DESCRIPTIONS, PAGE_TITLES, type CanonicalPath, applicationJson, canonicalUrl, isLandingPage,
} from './src/pageMeta';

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
          if (isLandingPage(path)) {
            // createRoot replaces this readable first paint when the interactive app mounts.
            const root = '<div id="root"></div>';
            if (!html.includes(root)) throw new Error('Missing empty React root');
            const heading = escape(LANDING_HEADINGS[path]);
            html = html.replace('</head>', () =>
              `<script id="application-schema" type="application/ld+json">${applicationJson(path)}</script>\n  </head>`);
            html = html.replace(root, () => `<div id="root">
      <main class="bts-page-head">
        <div class="bts-container-wide">
          <h1 class="bts-page-title">${heading}</h1>
          <p class="bts-page-lead">${description}</p>
        </div>
      </main>
    </div>`);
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
