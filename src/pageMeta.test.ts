import { build } from 'vite';
import { expect, it } from 'vitest';
import { applicationJson, canonicalUrl, LANDING_HEADINGS, PAGE_DESCRIPTIONS, PAGE_TITLES } from './pageMeta';

it('emits readable landing pages and matching application data without running the app', async () => {
  const result = await build({ logLevel: 'error', build: { write: false, minify: false } });
  if (Array.isArray(result) || !('output' in result)) throw new Error('Expected a single Vite bundle');
  const output = result.output;
  function html(path: string) {
    const file = output.find(asset => asset.fileName === path.slice(1) + 'index.html');
    if (file?.type !== 'asset') throw new Error(`No HTML for ${path}`);
    return String(file.source);
  }

  for (const path of ['/', '/pricing/', '/csv-tech-stack-checker/'] as const) {
    const source = html(path);
    expect(source).toContain(`<title>${PAGE_TITLES[path]}</title>`);
    expect(source).toContain(`<meta name="description" content="${PAGE_DESCRIPTIONS[path]}"`);
    expect(source.match(/<h1\b/g)).toHaveLength(1);
    expect(source).toContain(`>${LANDING_HEADINGS[path]}</h1>`);
    expect(source).toContain(`>${PAGE_DESCRIPTIONS[path]}</p>`);
    const scripts = [...source.matchAll(/<script [^>]*type="application\/ld\+json">(.*?)<\/script>/gs)];
    expect(scripts).toHaveLength(1);
    expect(JSON.parse(scripts[0][1])).toMatchObject({
      '@context': 'https://schema.org', '@type': 'SoftwareApplication',
      name: 'BulkTechStack', url: canonicalUrl(path), description: PAGE_DESCRIPTIONS[path],
    });
  }
  expect(html('/privacy/')).not.toContain('application/ld+json');
  expect(applicationJson('/404')).toBeNull();
}, 30000);
