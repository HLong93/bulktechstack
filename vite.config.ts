import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { CSV_ROUTE_METADATA } from './src/csvRouteMetadata';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function csvRouteHtml(): Plugin {
  return {
    name: 'csv-route-html',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const home = bundle['index.html'];
        if (!home || home.type !== 'asset') {
          this.error('CSV route: missing built index.html asset.');
        }
        const html = typeof home.source === 'string'
          ? home.source
          : new TextDecoder().decode(home.source);
        const { path, title, description } = CSV_ROUTE_METADATA;
        let titleCount = 0;
        let descriptionCount = 0;

        // Skip comments and raw script/style text; preserve all non-target markup verbatim.
        const tags = /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<title\b[^>]*>[\s\S]*?<\/title\s*>|<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
        const source = html.replace(tags, (tag) => {
          if (/^<title\b/i.test(tag)) {
            titleCount++;
            return tag.replace(/^(<title\b[^>]*>)[\s\S]*?(<\/title\s*>)$/i,
              (_, open, close) => `${open}${escapeHtml(title)}${close}`);
          }
          if (!/^<meta\b/i.test(tag)) return tag;

          const attributes = [...tag.matchAll(/\s+([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)];
          const names = attributes.filter((attr) => attr[1].toLowerCase() === 'name');
          if (!names.some((attr) => (attr[2] ?? attr[3] ?? attr[4]).toLowerCase() === 'description')) {
            return tag;
          }
          descriptionCount++;
          const contents = attributes.filter((attr) => attr[1].toLowerCase() === 'content');
          if (names.length !== 1 || contents.length !== 1) {
            this.error('CSV route: expected a unique name and content on the description meta tag.');
          }
          const content = contents[0];
          const offset = content.index!;
          const prefix = content[0].match(/^\s+content\s*=\s*/i)![0];
          const quote = content[3] !== undefined ? "'" : '"';
          return tag.slice(0, offset) + prefix + quote + escapeHtml(description) + quote
            + tag.slice(offset + content[0].length);
        });

        if (titleCount !== 1 || descriptionCount !== 1) {
          this.error(`CSV route: expected exactly one title and one meta description in built index.html; found ${titleCount} and ${descriptionCount}.`);
        }
        this.emitFile({
          type: 'asset',
          fileName: `${path.slice(1)}index.html`,
          source,
        });
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), csvRouteHtml()],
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
