import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import robotsParser from 'robots-parser';
import { renderPage } from '../src/i18n/render';
import worker, { handleEmailReport } from './index';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const read = (rel: string) => readFileSync(new URL('../' + rel, import.meta.url), 'utf8');
const origin = 'https://bulktechstack.com';

let db: InstanceType<typeof DatabaseSync>;

function makeEnv(overrides: Record<string, unknown> = {}) {
  return {
    ASSETS: { fetch: vi.fn(async () => new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } })) },
    DB: {
      prepare(sql: string) {
        const stmt = db.prepare(sql);
        return {
          run: async () => ({ success: true, meta: stmt.run() }),
          bind(...values: unknown[]) {
            return {
              run: async () => {
                stmt.run(...(values as never[]));
                return { success: true };
              },
            };
          },
        };
      },
    },
    ...overrides,
  };
}

beforeEach(() => {
  db = new DatabaseSync(':memory:');
});

afterEach(() => {
  db.close();
  vi.restoreAllMocks();
});

describe('2026 telemetry, SEO, and email lead capture', () => {
  it('embeds valid WebApplication + Organization sameAs + WebSite JSON-LD graph on homepage only without aggregateRating', () => {
    const shell = read('index.html');
    const homeHtml = renderPage(shell, '/');
    const matches = [...homeHtml.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
    expect(matches).toHaveLength(1);
    const jsonLd = JSON.parse(matches[0][1]);
    expect(jsonLd['@context']).toBe('https://schema.org');
    expect(Array.isArray(jsonLd['@graph'])).toBe(true);
    const webApp = jsonLd['@graph'].find((item: Record<string, unknown>) => item['@type'] === 'WebApplication');
    const org = jsonLd['@graph'].find((item: Record<string, unknown>) => item['@type'] === 'Organization');
    const webSite = jsonLd['@graph'].find((item: Record<string, unknown>) => item['@type'] === 'WebSite');
    expect(webApp).toMatchObject({
      '@type': 'WebApplication',
      name: 'BulkTechStack',
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Any',
      url: 'https://bulktechstack.com/',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    });
    expect(org).toMatchObject({
      '@type': 'Organization',
      '@id': 'https://bulktechstack.com/#organization',
      name: 'BulkTechStack',
      url: 'https://bulktechstack.com/',
      founder: {
        '@type': 'Person',
        '@id': 'https://bulktechstack.com/#founder',
        name: 'Jamie Hu',
        alternateName: '@jamiehubuilds',
      },
    });
    expect(webSite).toMatchObject({
      '@type': 'WebSite',
      '@id': 'https://bulktechstack.com/#website',
      url: 'https://bulktechstack.com/',
      publisher: { '@id': 'https://bulktechstack.com/#organization' },
    });
    expect(JSON.stringify(jsonLd)).not.toMatch(/aggregateRating|ratingValue|hlongwebstudio/i);
  });

  it('allows all 6 AI search crawlers in robots.txt while preserving Disallow and Sitemap', () => {
    const txt = read('public/robots.txt');
    const robots = robotsParser(origin + '/robots.txt', txt);
    expect(robots.getSitemaps()).toEqual([origin + '/sitemap.xml']);
    for (const bot of [
      'OAI-SearchBot',
      'ChatGPT-User',
      'PerplexityBot',
      'Perplexity-User',
      'Claude-SearchBot',
      'Claude-User',
    ]) {
      expect(txt).toContain(`User-agent: ${bot}`);
      expect(robots.isAllowed(origin + '/', bot)).toBe(true);
      expect(robots.isAllowed(origin + '/csv-tech-stack-checker/', bot)).toBe(true);
      expect(robots.isAllowed(origin + '/api/email-report', bot)).toBe(false);
      expect(robots.isAllowed(origin + '/exports/', bot)).toBe(false);
    }
  });

  it('publishes the exact IndexNow key file and configures wrangler observability + WAE', () => {
    expect(read('public/4e8a1c6d9b2f5a73c0e4d8b1f6a39c52.txt')).toBe('4e8a1c6d9b2f5a73c0e4d8b1f6a39c52');
    const toml = read('wrangler.toml');
    expect(toml).toMatch(/\[observability\]\r?\nenabled = true/);
    expect(toml).toMatch(/\[observability\.logs\]\r?\nenabled = true/);
    expect(toml).toContain('binding = "SITE_FUNNEL"');
    expect(toml).toContain('dataset = "bulktechstack_funnel"');
    expect(toml).not.toMatch(/send_email/i);
  });

  it('validates email, silences honeypot, persists leads in D1, emails via Resend, and writes WAE points', async () => {
    const points: unknown[] = [];
    const sent: Array<{ url: string; body: Record<string, unknown> }> = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push({ url: String(input), body: JSON.parse(String(init?.body ?? '{}')) });
      return new Response(JSON.stringify({ id: 're_bts_1' }), { status: 200 });
    });
    const env = makeEnv({
      SITE_FUNNEL: { writeDataPoint: (p: unknown) => points.push(p) },
      RESEND_API_KEY: 're_test_bts',
    });

    const post = (body: unknown, method = 'POST') =>
      new Request(origin + '/api/email-report', {
        method,
        headers: { origin, 'content-type': 'application/json' },
        body: method === 'POST' ? JSON.stringify(body) : undefined,
      });

    // Method guard
    const getRes = await worker.fetch(post(null, 'GET'), env as never);
    expect(getRes.status).toBe(405);
    expect(getRes.headers.get('allow')).toBe('POST');

    // Invalid email rejected
    const invalid = await handleEmailReport(post({ email: 'bad-email', sourcePath: '/' }), env as never, mockFetch as unknown as typeof fetch);
    expect(invalid.status).toBe(400);

    // Honeypot returns silent 200 without persisting or emailing
    const hp = await handleEmailReport(
      post({ email: 'bot@example.com', website: 'https://bot.invalid', sourcePath: '/' }),
      env as never,
      mockFetch as unknown as typeof fetch,
    );
    expect(hp.status).toBe(200);
    expect(await hp.json()).toEqual({ ok: true, emailed: false });
    expect(sent).toHaveLength(0);

    // Valid lead saves to D1, sends via Resend, writes WAE point
    const ok = await handleEmailReport(
      post({
        email: 'RevOps@Example.com',
        website: '',
        sourcePath: '/csv-tech-stack-checker/',
        marketingOptIn: false,
        summary: { hostCount: 5, vendorSignals: 19, spfWarnings: 1, topVendors: ['Cloudflare', 'Okta'] },
      }),
      env as never,
      mockFetch as unknown as typeof fetch,
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, stored: true, emailed: true });

    const rows = db.prepare('SELECT * FROM email_leads').all() as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(1);
    expect(rows[0].email).toBe('revops@example.com');
    expect(rows[0].source_path).toBe('/csv-tech-stack-checker/');
    expect(rows[0].marketing_opt_in).toBe(0);
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe('https://api.resend.com/emails');
    expect(sent[0].body.to).toEqual(['revops@example.com']);
    expect(points.length).toBeGreaterThanOrEqual(3);

    // Tool page GET records WAE point safely
    const homeRes = await worker.fetch(new Request(origin + '/'), env as never);
    expect(homeRes.status).toBe(200);
    expect(points).toContainEqual({ blobs: ['tool_page', '200', '/'], doubles: [1], indexes: ['tool_page'] });
  });
});
