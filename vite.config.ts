import { defineConfig, type Plugin, type Connect } from 'vite';
import react from '@vitejs/plugin-react';
import { ENGLISH_ALIASES, PAGE_TITLES } from './src/pageMeta';
import { homePaths, missingTranslation } from './src/i18n/home';
import { renderPage } from './src/i18n/render';

const pages = new Set([...Object.keys(PAGE_TITLES), ...ENGLISH_ALIASES.keys(), ...Object.values(homePaths)]);
pages.delete('/404');

const guardLocales: Connect.NextHandleFunction = (req, res, next) => {
  const path = (req.url ?? '').split('?')[0];
  if (!missingTranslation(path)) {
    // Vite preview otherwise falls back to the English index for slashless URLs.
    if (path !== '/' && pages.has(path + '/')) req.url = path + '/' + req.url!.slice(path.length);
    return next();
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' });
  res.end('Not found');
};

function routeMetadata(): Plugin {
  let dev = false;
  return {
    name: 'route-metadata',
    enforce: 'post',
    configureServer(server) {
      dev = true;
      server.middlewares.use(guardLocales);
    },
    configurePreviewServer(server) {
      server.middlewares.use(guardLocales);
    },
    transformIndexHtml(html, ctx) {
      if (!dev) return html;
      const path = (ctx.originalUrl ?? ctx.path).split('?')[0];
      const route = path.endsWith('/') ? path : path + '/';
      return pages.has(route) ? renderPage(html, route) : html;
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const index = bundle['index.html'];
        if (!index || index.type !== 'asset' || typeof index.source !== 'string') {
          throw new Error('Expected Vite HTML output');
        }
        const shell = index.source;
        for (const path of pages) {
          const html = renderPage(shell, path);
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
