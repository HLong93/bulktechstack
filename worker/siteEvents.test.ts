import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from './index';

// Use the repository CI's Node 22 SQLite implementation, without adding a runtime dependency.
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const migration = readFileSync(new URL('../migrations/0001_shipsite_events.sql', import.meta.url), 'utf8');
const production = 'https://bulktechstack.com';
const preview = 'https://version-0123456789abcdef.hosted.example';
const endpoint = '/api/_site/events';
const event = { name: 'page_view', path: '/', props: {}, sid: '' };
let db: InstanceType<typeof DatabaseSync>;

function makeEnv() {
  return {
    SHIPSITE_HOSTED_VERSION_ORIGIN: preview,
    SHIPSITE_PLACEMENT_CODES: 'ss_home_hero,ss_footer',
    DB: {
      prepare(sql: string) {
        return {
          bind(...values: string[]) {
            return { async run() {
              db.prepare(sql).run(...values);
              return { success: true };
            } };
          },
        };
      },
    },
    ASSETS: { fetch: vi.fn(async (_request: Request) => new Response('SPA fallback')) },
  };
}

function post(body: unknown, headers: Record<string, string> = {}, origin = production, env = makeEnv()) {
  return worker.fetch(new Request(origin + endpoint, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }), env);
}

function rows() {
  return db.prepare('SELECT * FROM shipsite_events ORDER BY rowid').all();
}

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(migration);
});
afterEach(() => db.close());

describe('event schema and Worker routing', () => {
  it('preserves existing rows on replay and installs only the event table and indexes', () => {
    db.exec("INSERT INTO shipsite_events VALUES ('evt_0123456789abcdef','page_view','/','{}','2020-01-01T00:00:00.000Z','')");
    db.exec(migration);
    expect(rows()).toHaveLength(1);
    expect(db.prepare('PRAGMA table_info(shipsite_events)').all().map((r: { name: string }) => r.name))
      .toEqual(['id', 'name', 'path', 'props', 'occurred_at', 'sid']);
    expect(db.prepare('PRAGMA index_list(shipsite_events)').all().map((r: { name: string }) => r.name))
      .toEqual(expect.arrayContaining(['shipsite_events_occurred_at', 'shipsite_events_name_occurred_at']));
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type='trigger'").all()).toEqual([]);
    expect(migration).not.toMatch(/\b(?:DELETE|DROP|ALTER|UPDATE|INSERT|TRIGGER|site_settings)\b/i);
  });

  it('keeps the deployment target, scoped Worker-first routing, SPA and dedicated DB', () => {
    const config = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
    for (const line of [
      'name = "bulktechstack-observatory"', 'main = "worker/index.ts"',
      'directory = "./dist"', 'binding = "ASSETS"',
      'not_found_handling = "single-page-application"',
      'run_worker_first = ["/api/_site/events", "/api/pay/*", "/metrics/*", "/es/*", "/de/*"]', 'binding = "DB"',
      'database_name = "bulktechstack-events"',
      'database_id = "f4a176ef-17be-4b60-a12d-de6af8906bd0"',
    ]) expect(config.split(/\r?\n/)).toContain(line);
    expect(config.match(/\[\[d1_databases\]\]/g)).toHaveLength(1);
    expect(config).not.toMatch(/BILLING_DB|preview_database_id/);
  });

  it.each(['/es/nonexistent', '/de/nonexistent', '/de/pricing/', '/es/nested/path?lang=en'])(
    'returns HTTP 404 before the SPA for %s', async path => {
      const env = makeEnv();
      for (const method of ['GET', 'HEAD']) {
        const response = await worker.fetch(new Request(production + path, {
          method, headers: { 'Accept-Language': 'en', 'Sec-Fetch-Mode': 'navigate' },
        }), env);
        expect(response.status).toBe(404);
        expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
        expect(response.headers.has('Location')).toBe(false);
        if (method === 'HEAD') expect(await response.text()).toBe('');
      }
      expect(env.ASSETS.fetch).not.toHaveBeenCalled();
    },
  );

  it('serves only registered homes via assets and keeps all English aliases', async () => {
    const env = makeEnv();
    for (const path of ['/', '/es/', '/de/', '/csv-studio/', '/alternatives/', '/vs-builtwith/', '/vs-wappalyzer/',
      '/runsonwhat-alternative/', '/methodology/', '/support/', '/security/', '/refund/', '/vendors/']) {
      const request = new Request(production + path, { headers: { 'Accept-Language': 'de-AT' } });
      const response = await worker.fetch(request, env);
      expect(response.status).toBe(200);
      expect(env.ASSETS.fetch).toHaveBeenLastCalledWith(request);
    }
  });

  it('handles the analytics path before the SPA and suppresses traffic on opt-out', async () => {
    const env = makeEnv();
    const response = await worker.fetch(new Request(production + '/metrics/', { headers: { DNT: '1' } }), env);
    expect(response.status).toBe(204);
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it('delegates unrelated requests unchanged and never delegates the event route', async () => {
    const env = makeEnv();
    for (const path of ['/pricing/', '/assets/app.js', '/api/other', '/api/_site/events/extra']) {
      const request = new Request(production + path);
      expect(await (await worker.fetch(request, env)).text()).toBe('SPA fallback');
      expect(env.ASSETS.fetch).toHaveBeenLastCalledWith(request);
    }
    expect((await worker.fetch(new Request(production + endpoint), env)).status).toBe(405);
    expect((await post(event, { 'x-shipsite-probe': '1' }, production, env)).status).toBe(204);
    expect(env.ASSETS.fetch).toHaveBeenCalledTimes(4);
  });
});

describe('anonymous event ingestion', () => {
  it.each(['/es/', '/de/'])('retains localized page views without query data: %s', async path => {
    expect((await post({ ...event, path: path + '?scan=private.example' })).status).toBe(204);
    expect(rows()[0].path).toBe(path);
  });

  it('writes a parameterized synthetic entrance with validated version and no identity', async () => {
    const site_version_id = 'ver_0123456789abcdef';
    const result = await post({ ...event, path: '/CSV-Studio?scan=private.example#fragment', sid: '0123456789abcdef', props: {
      entrance: true, site_version_id, probe: false, referrer: 'chatgpt.com',
      utm_source: 'chatgpt.com', utm_medium: 'social', utm_campaign: 'launch', utm_content: 'ss_home_hero',
      attempt_id: '0123456789abcdef', user_id: '1234', email: 'test@example.org',
      scan: 'private.example', url: 'https://private.example', ref: '0123456789abcdef', returning: true,
    } }, { 'x-shipsite-qa-visit': 'synthetic-visit' }, preview);
    expect(result.status).toBe(204);
    const [row] = rows();
    expect(row.id).toMatch(/^evt_[0-9a-f]{16}$/);
    expect(row.name).toBe('page_view');
    expect(row.path).toBe('/csv-tech-stack-checker/');
    expect(row.sid).toBe('');
    expect(new Date(row.occurred_at).toISOString()).toBe(row.occurred_at);
    expect(JSON.parse(row.props)).toEqual({ entrance: true, probe: 1, site_version_id,
      referrer: 'chatgpt.com', utm_source: 'chatgpt.com', utm_medium: 'social',
      utm_campaign: 'launch', utm_content: 'ss_home_hero' });
  });

  it('discards invalid versions, unverified placements, URLs, query data and unknown paths', async () => {
    for (const site_version_id of ['https://example.org', 'ver_bad?token=secret', 'user_1234', 'ver_' + 'a'.repeat(100), {}, 42]) {
      const result = await post({ ...event, path: '/users/private-id?token=secret', props: {
        site_version_id, entrance: true, utm_source: 'https://example.org', utm_campaign: 'test@example.org',
        utm_medium: 'ref?identity=abc', utm_content: 'not_verified', referrer: 'https://example.org/private',
      } });
      expect(result.status).toBe(204);
    }
    for (const row of rows()) {
      expect(row.path).toBe('/404');
      expect(JSON.parse(row.props)).toEqual({ entrance: true });
    }
  });

  it('marks each header and automation signal as a numeric probe', async () => {
    for (const header of ['x-shipsite-qa-visit', 'x-shipsite-probe']) {
      expect((await post(event, { [header]: '1' })).status).toBe(204);
    }
    for (const key of ['probe', 'automation', 'automated', 'webdriver', 'headless']) {
      expect((await post({ ...event, props: { [key]: true } }, {}, preview)).status).toBe(204);
    }
    expect((await post({ ...event, automation: true })).status).toBe(204);
    expect((await post(event, { 'user-agent': 'HeadlessChrome/130' })).status).toBe(204);
    for (const row of rows()) expect(JSON.parse(row.props)).toEqual({ probe: 1 });
  });

  it('rejects unverified origins and ordinary preview traffic', async () => {
    const probe = { 'x-shipsite-probe': '1' };
    expect((await post(event, {}, preview)).status).toBe(403);
    expect((await post(event, { ...probe, origin: preview })).status).toBe(403);
    expect((await post(event, { ...probe, origin: '' })).status).toBe(403);
    expect((await post(event, { ...probe, 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    for (const origin of ['https://bulktechstack.com.example.org', 'https://other.hosted.example', 'http://bulktechstack.com']) {
      expect((await post(event, probe, origin)).status).toBe(403);
    }
    expect((await post(event, probe, preview, { ...makeEnv(), SHIPSITE_HOSTED_VERSION_ORIGIN: '' })).status).toBe(403);
    expect(rows()).toEqual([]);
  });

  it('honors privacy and consent denial even for synthetic traffic', async () => {
    for (const [key, value] of [['dnt', '1'], ['sec-gpc', '1'], ['x-shipsite-consent', 'denied'], ['x-shipsite-analytics-consent', 'false']]) {
      expect((await post(event, { [key]: value, 'x-shipsite-probe': '1' })).status).toBe(403);
    }
    for (const props of [{ consent: false }, { analytics_consent: 'declined' }, { dnt: 1 }, { gpc: true }]) {
      expect((await post({ ...event, props })).status).toBe(403);
    }
    for (const mode of ['none', 'session']) {
      const env = { ...makeEnv(), SHIPSITE_ANALYTICS_MODE: mode };
      expect((await post({ ...event, consent: true }, {}, production, env)).status).toBe(403);
    }
    expect(rows()).toEqual([]);
  });

  it('rejects malformed, oversized and server-only events without inserting', async () => {
    for (const body of ['{', [], null, {}, { ...event, props: [] }, { ...event, path: 'https://example.org' }, { ...event, path: '//example.org' }]) {
      expect((await post(body)).status).toBe(400);
    }
    for (const name of ['purchase', 'refund', 'paid_task', 'checkout_started', 'checkout_completed', 'checkout_expired', 'payment_failed', 'checkout_error', 'arbitrary']) {
      expect((await post({ ...event, name })).status).toBe(400);
    }
    expect((await post('x'.repeat(4097))).status).toBe(413);
    expect((await post(event, { 'content-type': 'text/html' })).status).toBe(415);
    expect(rows()).toEqual([]);
  });

  it('keeps only approved tool properties, including beacon payloads', async () => {
    for (const [name, props] of [
      ['task_start', { retry: true }], ['task_complete', {}], ['task_error', { reason: 'timeout' }],
      ['export', { format: 'csv' }], ['tool_job', { outcome: 'ok', next: 'download', lane: 'device', ms: 123, fmt: 'csv' }],
    ] as const) {
      const result = await post({ ...event, name, props: { ...props, host: 'private.test', file: 'private.csv', attempt_id: 'bad' } }, { 'content-type': 'text/plain;charset=UTF-8' });
      expect(result.status).toBe(204);
      expect(JSON.parse(rows().at(-1).props)).toEqual(props);
    }
  });

  it('limits bursts per QA visitor, not across all QA visits', async () => {
    const visit = crypto.randomUUID();
    for (let i = 0; i < 120; i++) {
      expect((await post(event, { 'x-shipsite-qa-visit': visit })).status).toBe(204);
    }
    expect((await post(event, { 'x-shipsite-qa-visit': visit })).status).toBe(429);
    expect((await post(event, { 'x-shipsite-qa-visit': crypto.randomUUID() })).status).toBe(204);
  });

  it('does not disclose storage errors or fall back to another database', async () => {
    const env = makeEnv();
    env.DB.prepare = () => { throw new Error('private database detail'); };
    const result = await post(event, {}, production, env);
    expect(result.status).toBe(503);
    expect(await result.text()).toBe('');
    expect(rows()).toEqual([]);
  });
});
