import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, normalizePath, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { entryPaths, renderDocument } from './src/landing/document';

// Present the shared template as real multi-page inputs so Vite builds and hashes
// each entry's own dependencies. Unknown paths must never fall through to index.html.
const entries = new Map([...entryPaths].map(path => [
  normalizePath(resolve('.' + path + (path.endsWith('/') ? 'index.html' : ''))), path,
]));

function routeMetadata(): Plugin {
  return {
    name: 'route-metadata',
    enforce: 'pre',
    resolveId(id) {
      if (entries.has(id)) return id;
    },
    load(id) {
      if (entries.has(id)) return readFileSync('index.html', 'utf8');
    },
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const path = req.url?.split('?')[0];
        if (path && entryPaths.has(path)) req.url = '/index.html';
        next();
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const path = ctx.server ? ctx.originalUrl?.split('?')[0] : entries.get(normalizePath(ctx.filename));
        return renderDocument(html, path === '/index.html' ? '/' : path ?? '/');
      },
    },
  };
}

export default defineConfig({
  appType: 'mpa',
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
      input: [...entries.keys()],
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
