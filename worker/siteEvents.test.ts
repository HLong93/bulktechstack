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
    ASSETS: { fetch: vi.fn(async (_request: Request) => new Response('Static asset')) },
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

  it('keeps the deployment target and dedicated DB, routing through the Worker without SPA fallback', () => {
    const config = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
    for (const line of [
      'name = "bulktechstack-observatory"', 'main = "worker/index.ts"',
      'directory = "./dist"', 'binding = "ASSETS"',
      'not_found_handling = "404-page"',
      'run_worker_first = true',
      'name = "DNS_CHECK"', 'new_sqlite_classes = ["DnsCheck"]',
      'binding = "CF_VERSION_METADATA"', 'binding = "DB"',
      'database_name = "bulktechstack-events"',
      'database_id = "f4a176ef-17be-4b60-a12d-de6af8906bd0"',
    ]) expect(config.split(/\r?\n/)).toContain(line);
    expect(config.match(/\[\[d1_databases\]\]/g)).toHaveLength(1);
    expect(config).not.toMatch(/BILLING_DB|preview_database_id/);
  });

  it('passes through missing document status without rewriting to the scanner', async () => {
    const env = makeEnv();
    const html = readFileSync(new URL('../public/404.html', import.meta.url), 'utf8');
    const missing = new Response(html, { status: 404 });
    env.ASSETS.fetch.mockResolvedValueOnce(missing);
    const request = new Request(production + '/help/not-a-route/', { headers: { Accept: 'text/html' } });
    const response = await worker.fetch(request, env);
    expect(response.status).toBe(404);
    expect(await response.text()).toContain('noindex');
  });

  it.each(['/es/nonexistent', '/de/nonexistent', '/de/pricing/', '/es/nested/path?lang=en'])(
    'returns HTTP 404 before the SPA for %s', async path => {
      const env = makeEnv();
      for (const method of ['GET', 'HEAD']) {
        const response = await worker.fetch(new Request(production + path, {
          method, headers: { 'Accept-Language': 'en', 'Sec-Fetch-Mode': 'navigate' },
        }), env);
        expect(response.status).toBe(404);
        expect(response.headers.get('X-Robots-Tag')).toContain('noindex');
        expect(response.headers.has('Location')).toBe(false);
        if (method === 'HEAD') expect(await response.text()).toBe('');
      }
    },
  );

  it('serves registered localized homes and redirects legacy English aliases', async () => {
    const env = makeEnv();
    for (const path of ['/', '/es/', '/de/', '/vs-builtwith/', '/methodology/']) {
      const request = new Request(production + path, { headers: { 'Accept-Language': 'de-AT' } });
      const response = await worker.fetch(request, env);
      expect(response.status).toBe(200);
      expect(env.ASSETS.fetch).toHaveBeenLastCalledWith(request);
    }
    for (const alias of ['/csv-studio/', '/alternatives/', '/vs-wappalyzer/',
      '/runsonwhat-alternative/', '/support/', '/security/', '/refund/', '/vendors/']) {
      const response = await worker.fetch(new Request(production + alias, { headers: { 'Accept-Language': 'de-AT' } }), env);
      expect(response.status).toBe(308);
    }
  });

  it('handles analytics before assets and suppresses traffic on opt-out', async () => {
    const env = makeEnv();
    const response = await worker.fetch(new Request(production + '/metrics/', { headers: { DNT: '1' } }), env);
    expect(response.status).toBe(204);
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it('serves the decoder as an asset, keeps the payment API separate and drops inputs from events', async () => {
    const env = makeEnv();
    const path = '/dns-stack-decoder/';
    expect(await (await worker.fetch(new Request(production + path), env)).text()).toBe('Static asset');
    const plan = await worker.fetch(new Request(production + '/api/pay/plan'), env);
    expect(await plan.json()).toMatchObject({ ready: false, credits: 0, products: [] });
    expect((await worker.fetch(new Request(production + '/api/pay/checkout'), env)).status).toBe(405);
    expect((await post({ ...event, path: path + '?d=private.example', props: {
      domain: 'private.example', email: 'name@private.example', txt: 'secret',
    } }, {}, production, env)).status).toBe(204);
    expect(env.ASSETS.fetch).toHaveBeenCalledTimes(1);
    expect(rows()).toMatchObject([{ path, props: '{}' }]);
  });

  it('delegates static requests but never events or unknown APIs', async () => {
    const env = makeEnv();
    for (const path of ['/pricing/', '/assets/app.js', '/vs-builtwith/', '/llms.txt']) {
      const request = new Request(production + path);
      expect(await (await worker.fetch(request, env)).text()).toBe('Static asset');
      expect(env.ASSETS.fetch).toHaveBeenLastCalledWith(request);
    }
    for (const path of ['/api', '/api/other', '/api/_site/events/extra', '/api/pay/extra/status']) {
      const response = await worker.fetch(new Request(production + path), env);
      expect(response.status).toBe(404);
      expect(response.headers.get('Cache-Control')).toContain('no-store');
      expect(await response.json()).toEqual({ error: 'NOT_FOUND' });
    }
    expect((await worker.fetch(new Request(production + endpoint), env)).status).toBe(405);
    const accepted = await post(event, { 'x-shipsite-probe': '1' }, production, env);
    expect(accepted.status).toBe(204);
    expect(accepted.headers.get('Cache-Control')).toContain('no-store');
    expect(env.ASSETS.fetch).toHaveBeenCalledTimes(4);
  });

  it('preserves legacy query parameters and the vendor anchor, never redirecting unknown URLs', async () => {
    const env = makeEnv();
    for (const [from, to] of [['/VENDORS/', '/?a=1#signals'], ['/support', '/contact/?a=1'], ['/vs-builtwith', '/vs-builtwith/?a=1']]) {
      const response = await worker.fetch(new Request(production + from + '?a=1'), env);
      expect(response.status).toBe(308);
      expect(response.headers.get('Location')).toBe(to);
    }
    for (const path of ['/api/other', '/api/_site/events/extra', '/api/pay/unknown/plan']) {
      expect((await worker.fetch(new Request(production + path), env)).status).toBe(404);
    }
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
    env.ASSETS.fetch.mockResolvedValue(new Response(null, { status: 404 }));
    const miss = await worker.fetch(new Request(production + '/not-a-page/'), env);
    expect(miss.status).toBe(404);
    expect(miss.headers.get('X-Robots-Tag')).toContain('noindex');
  });

  it('records the two BuiltWith pages separately without query data', async () => {
    for (const path of ['/vs-builtwith/', '/builtwith-alternative/']) {
      expect((await post({ ...event, path: path + '?csv=private' })).status).toBe(204);
    }
    expect(rows().map((row: { path: string }) => row.path)).toEqual(['/vs-builtwith/', '/builtwith-alternative/']);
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

  it('records only the new language roots, not arbitrary subpaths or query strings', async () => {
    for (const path of ['/fr/', '/ja/', '/pt/', '/fr/nonexistent']) {
      expect((await post({ ...event, path: `${path}?scan=private.example` })).status).toBe(204);
    }
    expect(rows().map((row: { path: string }) => row.path)).toEqual(['/fr/', '/ja/', '/pt/', '/404']);
  });

  it('stamps runtime site_version_id from CF_VERSION_METADATA or SHIPSITE_VERSION_ID when omitted by client', async () => {
    const envMeta = { ...makeEnv(), CF_VERSION_METADATA: { id: '09074de8-ae89-4271-a718-a31c9a7c5626' } };
    expect((await post(event, {}, production, envMeta)).status).toBe(204);
    expect(JSON.parse(rows().at(-1).props)).toEqual({ site_version_id: 'ver_09074de8ae89' });

    const envExplicit = { ...makeEnv(), SHIPSITE_VERSION_ID: 'ver_bts_20261230' };
    expect((await post(event, {}, production, envExplicit)).status).toBe(204);
    expect(JSON.parse(rows().at(-1).props)).toEqual({ site_version_id: 'ver_bts_20261230' });

    // An invalid client-supplied site_version_id must still be discarded, not replaced.
    expect((await post({ ...event, props: { site_version_id: 'https://evil.example' } }, {}, production, envMeta)).status).toBe(204);
    expect(JSON.parse(rows().at(-1).props)).toEqual({});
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
    for (const name of ['purchase', 'refund', 'paid_task', 'checkout_started', 'checkout_completed', 'checkout_expired', 'payment_failed', 'arbitrary']) {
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

  it('keeps only approved conversion funnel enums and valid flow_id, stripping user content and unknown reasons', async () => {
    const flow_id = 'fl_0123456789abcdef';
    for (const [name, extra, expected] of [
      ['paywall_shown', {}, { surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', variant: 'bts_pack_units_v1', source: 'direct', flow_id }],
      ['cta_click', {}, { surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', variant: 'bts_pack_units_v1', source: 'direct', flow_id }],
      ['free_trial_open', {}, { surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', variant: 'bts_pack_units_v1', source: 'direct', flow_id }],
      ['auth_required', { reason: 'google_signin_required' }, { surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', variant: 'bts_pack_units_v1', source: 'direct', flow_id, reason: 'google_signin_required' }],
      ['checkout_error', { reason: 'cookies_disabled' }, { surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', variant: 'bts_pack_units_v1', source: 'direct', flow_id, reason: 'cookies_disabled' }],
      ['checkout_error', { reason: 'raw_stack_trace_with_email@example.org' }, { surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', variant: 'bts_pack_units_v1', source: 'direct', flow_id, reason: 'checkout_unavailable' }],
    ] as const) {
      const result = await post({
        name,
        path: '/pricing/#csv-pack',
        sid: 'ignored-client-sid',
        props: {
          surface: 'pricing_csv_pack',
          moment: 'page',
          offer_id: 'csv',
          variant: 'bts_pack_units_v1',
          source: 'direct',
          flow_id,
          domain: 'secret.example',
          email: 'buyer@secret.example',
          order_id: 'ORD_forged',
          ...extra,
        },
      });
      expect(result.status).toBe(204);
      const saved = rows().at(-1);
      expect(saved.path).toBe('/pricing/');
      expect(saved.sid).toBe('');
      expect(JSON.parse(saved.props)).toEqual(expected);
      expect(JSON.stringify(saved)).not.toMatch(/secret\.example|buyer@|ORD_forged/);
    }
    // Malformed flow_id and unknown surface/offer/variant are dropped.
    expect((await post({
      name: 'paywall_shown',
      path: '/pricing/',
      props: { surface: 'evil', offer_id: 'fake_sku', variant: 'other', flow_id: 'user@example.org' },
    })).status).toBe(204);
    expect(JSON.parse(rows().at(-1).props)).toEqual({});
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
