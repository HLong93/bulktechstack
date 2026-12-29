import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { buildSync } from 'esbuild';
import { embedHtml, widgetPath } from './src/embed/contract';
import { PAGE_DESCRIPTIONS, PAGE_TITLES, type CanonicalPath, canonicalUrl } from './src/pageMeta';

// These documents deliberately never import the React, analytics or account shell.
function standalonePages(): Plugin {
  function render(widget: boolean) {
    const script = buildSync({
      entryPoints: [widget ? 'src/embed/widget.ts' : 'src/embed/copy.ts'],
      bundle: true, minify: true, format: 'iife', target: 'es2022', write: false,
    }).outputFiles[0].text;
    const name = widget ? 'widget' : 'methodology';
    return readFileSync(`src/embed/${name}.html`, 'utf8')
      .replace('{{SCRIPT}}', () => script)
      .replace('{{EMBED_HTML}}', () => embedHtml.replaceAll('<', '&lt;').replaceAll('>', '&gt;'))
      .replace('{{PREVIEW}}', () => embedHtml.replace('https://bulktechstack.com', ''));
  }
  return {
    name: 'standalone-dns-pages',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0];
        if (path !== '/methodology/' && path !== widgetPath) return next();
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(render(path === widgetPath));
      });
    },
    generateBundle() {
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
          if (path === '/') index.source = html;
          else this.emitFile({ type: 'asset', fileName: path.slice(1) + 'index.html', source: html });
        }
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), routeMetadata(), standalonePages()],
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
