import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from './index';
import { countCheckout, countCheckoutUnavailable, FLOW_TTL_MS } from './funnel';
import type { SyntheticTelemetryFixture } from './siteEvents';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const schema = readFileSync(new URL('../migrations/0002_csv_funnel.sql', import.meta.url), 'utf8');
const eventsSchema = readFileSync(new URL('../migrations/0001_shipsite_events.sql', import.meta.url), 'utf8');
const ledger = readFileSync(new URL('../billing/schema.sql', import.meta.url), 'utf8');
const origin = 'https://bulktechstack.com';
const consent = { origin, 'x-shipsite-analytics-consent': '1' };
const sample = { v: 1, event: 'sample_demo_click', surface: 'tool' };
const nav = { v: 1, event: 'paywall_cta_click', surface: 'limit', cta_kind: 'nav_pricing_click' };
const buy = { ...nav, surface: 'page', cta_kind: 'buy_cta_click' };
const createSession = vi.hoisted(() => vi.fn());
vi.mock('@waffo/pancake-ts', () => ({
  WaffoPancake: class { checkout = { createSession }; }, verifyWebhook: vi.fn(),
}));
let db: InstanceType<typeof DatabaseSync>;
const env = {
  ASSETS: { fetch: vi.fn(async () => new Response('not an event')) },
  DB: { prepare(sql: string) {
    const statement = db.prepare(sql);
    return { bind(...values: string[]) { return {
      first: () => statement.get(...values), all: () => ({ results: statement.all(...values) }),
      run: async () => ({ success: true, meta: statement.run(...values) }),
    }; } };
  } },
  WAFFO_PRIVATE_KEY: 'mock-only',
  WAFFO_CHECKOUT: JSON.stringify({ origin, mode: 'prod', store: 'mock', merchant: 'mock',
    open: true, webhookVerified: true, products: { csv: 'PROD_mock' } }),
};
const rows = () => db.prepare('SELECT * FROM csv_funnel_daily ORDER BY event,cta_kind').all();
const post = (hit: unknown, headers: Record<string, string> = {}, url = origin + '/_funnel') =>
  worker.fetch(new Request(url, { method: 'POST', headers: { ...consent, ...headers },
    body: typeof hit === 'string' ? hit : JSON.stringify(hit) }), env);

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(ledger); db.exec(schema);
});
afterEach(() => { db.close(); vi.restoreAllMocks(); createSession.mockReset(); });

describe('first-party CSV funnel', () => {
  it('stores only daily enum totals and keeps navigation separate from purchase', async () => {
    for (const hit of [sample, nav, buy, sample, { v: 1, event: 'paywall_impression', surface: 'page' }]) {
      expect((await post(hit)).status).toBe(204);
    }
    db.exec(schema);
    const counts = rows();
    expect(counts).toHaveLength(4);
    expect(Object.keys(counts[0])).toEqual(['day', 'release', 'event', 'surface', 'cta_kind', 'hits']);
    expect(counts).toMatchObject([
      { cta_kind: 'buy_cta_click', surface: 'page', hits: 1 },
      { cta_kind: 'nav_pricing_click', surface: 'limit', hits: 1 },
      { event: 'paywall_impression', cta_kind: '', hits: 1 },
      { event: 'sample_demo_click', surface: 'tool', hits: 2 },
    ]);
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it('rejects oversized, malformed, extra, wrong-surface and forged order payloads without retaining them', async () => {
    const invalid = ['{', [], null, { ...sample, v: 2 }, { ...sample, surface: 'page' },
      { ...buy, surface: 'limit' }, { ...nav, cta_kind: 'other' }, { ...sample, email: 'qa@example.org' },
      { ...sample, hosts: ['private.example'] }, { ...sample, event: 'checkout_started' },
      { ...sample, event: 'checkout_redirect' }, { ...sample, event: 'purchase_confirmed' }];
    for (const hit of invalid) expect((await post(hit)).status).toBe(400);
    expect((await post('x'.repeat(257))).status).toBe(413);
    expect((await post(sample, { 'content-type': 'text/html' })).status).toBe(415);
    expect(rows()).toMatchObject([{ event: 'rejected', surface: 'collector', hits: invalid.length + 2 }]);
    expect(JSON.stringify(rows())).not.toMatch(/private|example|email|hosts/);
  });

  it('discards previews, probes, privacy signals, absent consent and cross-site posts', async () => {
    expect((await worker.fetch(new Request(origin + '/_funnel'), env)).status).toBe(405);
    for (const headers of [{ dnt: 'yes' }, { 'sec-gpc': '1' }, { origin: 'https://invalid.example' },
      { 'sec-fetch-site': 'cross-site' }, { 'x-shipsite-consent': 'denied' }, { 'x-shipsite-analytics-consent': '0' }] as Array<Record<string, string>>) {
      expect((await post(sample, headers)).status).toBe(403);
    }
    expect((await worker.fetch(new Request(origin + '/_funnel', { method: 'POST', headers: { origin }, body: JSON.stringify(sample) }), env)).status).toBe(403);
    expect((await post(sample, {}, origin + '/_funnel?extra=1')).status).toBe(403);
    expect((await post(sample, {}, 'https://preview.example/_funnel')).status).toBe(403);
    expect((await post(sample, { 'x-shipsite-probe': '1' })).status).toBe(204);
    expect(rows()).toEqual([]);
  });

  it('handles an unavailable migration without logging inputs', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    db.exec('DROP TABLE csv_funnel_daily');
    expect((await post(sample)).status).toBe(503);
    expect(warn.mock.calls).toEqual([['csv_funnel_write_failed']]);
  });
});

describe('trusted checkout boundary (mock provider, in-memory ledger only)', () => {
  const url = origin + '/api/pay/checkout';
  const req = (headers: Record<string, string> = consent) => new Request(url, { method: 'POST', headers });
  async function checkout(allowed = true) {
    const token = 'a'.repeat(64);
    db.prepare('INSERT OR IGNORE INTO purchase_sessions VALUES(?,?,?,?,?,?)').run(
      createHash('sha256').update(token).digest('hex'), 'synthetic', 'masked', 'test', Date.now() + 60000, 'test');
    const pending: Promise<void>[] = [];
    const result = await worker.fetch(new Request(url, { method: 'POST', headers: {
      ...(allowed ? consent : { origin }), 'content-type': 'application/json', cookie: '__Host-purchase=' + token,
    }, body: JSON.stringify({ sku: 'csv', confirmation: 'test' }) }), env, { waitUntil: task => pending.push(task) });
    await Promise.all(pending);
    return result;
  }

  it('counts only a successful provider session; JSON, failed creation and sign-in are not redirects', async () => {
    createSession.mockRejectedValueOnce(new Error('mock outage'))
      .mockResolvedValueOnce({ checkoutUrl: 'https://invalid.example/' })
      .mockResolvedValue({ checkoutUrl: 'https://pancake.waffo.ai/' });
    expect((await checkout()).status).toBe(503);
    expect((await checkout()).status).toBe(502);
    expect((await checkout(false)).status).toBe(200);
    expect(rows()).toEqual([]);
    const response = await checkout();
    expect(response.status).toBe(200);
    const { ref } = await response.json();
    await countCheckout(req(), env, ref, false);
    await countCheckout(req(), env, 'missing', true);
    expect(rows()).toMatchObject([{ event: 'checkout_started', hits: 1 }]);
    expect(JSON.stringify(rows())).not.toContain(ref);
    // Synthetic future provider 303 signal: the private order step is atomic and idempotent.
    await countCheckout(req(), env, ref, true);
    await countCheckout(req(), env, ref, true);
    expect(rows()).toMatchObject([{ event: 'checkout_redirect', hits: 1 }, { event: 'checkout_started', hits: 1 }]);
  });

  it('does not keep a reference after its private billing intent is removed', async () => {
    db.exec('PRAGMA foreign_keys = ON');
    createSession.mockResolvedValue({ checkoutUrl: 'https://pancake.waffo.ai/' });
    const { ref } = await (await checkout()).json();
    expect(db.prepare('SELECT step FROM waffo_checkout_steps').all()).toHaveLength(1);
    db.prepare('DELETE FROM waffo_intents WHERE ref=?').run(ref);
    expect(db.prepare('SELECT step FROM waffo_checkout_steps').all()).toEqual([]);
    expect(rows()).toMatchObject([{ event: 'checkout_started', hits: 1 }]);
  });

  it('excludes non-production orders, other SKUs, probe traffic and opt-outs from the ledger audit', async () => {
    const add = db.prepare('INSERT INTO waffo_intents VALUES(?,?,?,?,?,?,?,?)');
    for (const [ref, scope, sku] of [['preview', 'bulktechstack.com|test|mock', 'csv'],
      ['elsewhere', 'example.org|prod|mock', 'csv'], ['other', 'bulktechstack.com|prod|mock', 'other']]) {
      add.run(ref, scope, 'synthetic', sku, 'mock', 2900, 1, null);
      await countCheckout(req(), env, ref, true);
    }
    add.run('eligible', 'bulktechstack.com|prod|mock', 'synthetic', 'csv', 'mock', 2900, 1, null);
    for (const flag of ['sec-gpc', 'dnt', 'x-shipsite-probe']) {
      await countCheckout(req({ ...consent, [flag]: '1' }), env, 'eligible', true);
    }
    expect(rows()).toEqual([]);
    expect(db.prepare('SELECT * FROM waffo_checkout_steps').all()).toEqual([]);
  });

  it('mirrors server-verified checkout_started idempotently into shipsite_events only with verified prior CSV click and fixed 30m window', async () => {
    db.exec(eventsSchema);
    createSession.mockResolvedValue({ checkoutUrl: 'https://pancake.waffo.ai/' });
    const token = 'b'.repeat(64);
    db.prepare('INSERT OR IGNORE INTO purchase_sessions VALUES(?,?,?,?,?,?)').run(
      createHash('sha256').update(token).digest('hex'), 'synthetic', 'masked', 'test', Date.now() + 60000, 'test');

    const flow_id = 'fl_abcdef0123456789';
    const now = Date.now();
    // Seed a valid prior paywall_shown + cta_click within the fixed 30-minute window.
    db.prepare('INSERT INTO shipsite_events VALUES(?,?,?,?,?,?)').run(
      'evt_pw_1', 'paywall_shown', '/pricing/',
      JSON.stringify({ surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', variant: 'bts_pack_units_v1', source: 'direct', flow_id }),
      new Date(now - 5 * 60 * 1000).toISOString(), '',
    );
    db.prepare('INSERT INTO shipsite_events VALUES(?,?,?,?,?,?)').run(
      'evt_cta_1', 'cta_click', '/pricing/',
      JSON.stringify({ surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', variant: 'bts_pack_units_v1', source: 'direct', flow_id }),
      new Date(now - 2 * 60 * 1000).toISOString(), '',
    );

    const pending: Promise<void>[] = [];
    const res = await worker.fetch(new Request(url, {
      method: 'POST',
      headers: {
        ...consent,
        'content-type': 'application/json',
        cookie: '__Host-purchase=' + token,
        'x-shipsite-flow-id': flow_id,
      },
      body: JSON.stringify({ sku: 'csv', confirmation: 'test' }),
    }), { ...env, SHIPSITE_VERSION_ID: 'ver_bts_hlo681' }, { waitUntil: task => pending.push(task) });
    await Promise.all(pending);
    expect(res.status).toBe(200);
    const { ref } = await res.json();
    // Re-invoking countCheckout for the same intent ref is strictly idempotent (total = 1).
    await countCheckout(req({ ...consent, 'x-shipsite-flow-id': flow_id }), { ...env, SHIPSITE_VERSION_ID: 'ver_bts_hlo681' }, ref, false);
    const startedRows = db.prepare("SELECT * FROM shipsite_events WHERE name='checkout_started'").all() as Array<{ id: string; name: string; path: string; props: string; sid: string }>;
    expect(startedRows).toHaveLength(1);
    expect(startedRows[0]).toMatchObject({
      id: 'evt_waffo_checkout_started_' + ref.replaceAll('-', ''),
      name: 'checkout_started',
      path: '/api/pay/checkout',
      sid: '',
    });
    expect(JSON.parse(startedRows[0].props)).toEqual({
      provider: 'waffo',
      plan_id: 'csv',
      offer_id: 'csv',
      surface: 'pricing_csv_pack',
      site_version_id: 'ver_bts_hlo681',
      flow_id,
    });
    expect(startedRows[0].props).not.toContain(ref);

    // Reusing the same flow_id on a second distinct checkout (copied/duplicated) yields zero correlation.
    const pending2: Promise<void>[] = [];
    const res2 = await worker.fetch(new Request(url, {
      method: 'POST',
      headers: {
        ...consent,
        'content-type': 'application/json',
        cookie: '__Host-purchase=' + token,
        'x-shipsite-flow-id': flow_id,
      },
      body: JSON.stringify({ sku: 'csv', confirmation: 'test' }),
    }), { ...env, SHIPSITE_VERSION_ID: 'ver_bts_hlo681' }, { waitUntil: task => pending2.push(task) });
    await Promise.all(pending2);
    expect(res2.status).toBe(200);
    const allStarted = db.prepare("SELECT * FROM shipsite_events WHERE name='checkout_started' ORDER BY rowid").all() as Array<{ props: string }>;
    expect(allStarted).toHaveLength(2);
    expect(JSON.parse(allStarted[1].props)).not.toHaveProperty('flow_id');
  });

  it('drops X-Shipsite-Flow-Id when prior click is missing, out of scope, expired (non-renewing 30m), invalid, revoked, or unverifiable without blocking checkout', async () => {
    db.exec(eventsSchema);
    createSession.mockResolvedValue({ checkoutUrl: 'https://pancake.waffo.ai/' });
    const token = 'c'.repeat(64);
    const now = Date.now();
    db.prepare('INSERT OR IGNORE INTO purchase_sessions VALUES(?,?,?,?,?,?)').run(
      createHash('sha256').update(token).digest('hex'), 'synthetic', 'masked', 'test', now + 60000, 'test');

    // 1. Expired non-renewing window: paywall_shown at T-31m, cta_click at T-10m (must NOT renew!).
    const expiredFlow = 'fl_1111111111111111';
    db.prepare('INSERT INTO shipsite_events VALUES(?,?,?,?,?,?)').run(
      'evt_exp_pw', 'paywall_shown', '/pricing/',
      JSON.stringify({ surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', flow_id: expiredFlow }),
      new Date(now - FLOW_TTL_MS - 60_000).toISOString(), '',
    );
    db.prepare('INSERT INTO shipsite_events VALUES(?,?,?,?,?,?)').run(
      'evt_exp_cta', 'cta_click', '/pricing/',
      JSON.stringify({ surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', flow_id: expiredFlow }),
      new Date(now - 10 * 60_000).toISOString(), '',
    );

    // 2. Wrong scope (limit_banner instead of pricing_csv_pack).
    const wrongScopeFlow = 'fl_2222222222222222';
    db.prepare('INSERT INTO shipsite_events VALUES(?,?,?,?,?,?)').run(
      'evt_scope_cta', 'cta_click', '/pricing/',
      JSON.stringify({ surface: 'limit_banner', moment: 'limit', offer_id: 'csv', flow_id: wrongScopeFlow }),
      new Date(now - 60_000).toISOString(), '',
    );

    // 3. Probe-flagged click cannot correlate to production checkout.
    const probeClickFlow = 'fl_3333333333333333';
    db.prepare('INSERT INTO shipsite_events VALUES(?,?,?,?,?,?)').run(
      'evt_probe_cta', 'cta_click', '/pricing/',
      JSON.stringify({ surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', probe: 1, flow_id: probeClickFlow }),
      new Date(now - 60_000).toISOString(), '',
    );

    // 4. Valid click revoked in isolated synthetic fixture (never enabled in production).
    const revokedFlow = 'fl_4444444444444444';
    db.prepare('INSERT INTO shipsite_events VALUES(?,?,?,?,?,?)').run(
      'evt_rev_cta', 'cta_click', '/pricing/',
      JSON.stringify({ surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', flow_id: revokedFlow }),
      new Date(now - 60_000).toISOString(), '',
    );
    const revokedSet = new Set([revokedFlow]);
    const syntheticFixture: SyntheticTelemetryFixture = {
      isFlowRevoked: (id) => revokedSet.has(id),
      destroy: () => revokedSet.clear(),
    };

    try {
      const cases = [
        { flow: 'fl_0000000000000000', useFixture: false }, // no prior click
        { flow: 'not-a-flow-id', useFixture: false },       // invalid syntax
        { flow: expiredFlow, useFixture: false },           // > 30m from first flow event
        { flow: wrongScopeFlow, useFixture: false },        // wrong scope
        { flow: probeClickFlow, useFixture: false },        // probe click
        { flow: revokedFlow, useFixture: true },            // revoked in synthetic fixture
      ];
      for (const c of cases) {
        const pending: Promise<void>[] = [];
        const res = await worker.fetch(new Request(url, {
          method: 'POST',
          headers: {
            ...consent,
            'content-type': 'application/json',
            cookie: '__Host-purchase=' + token,
            'x-shipsite-flow-id': c.flow,
          },
          body: JSON.stringify({ sku: 'csv', confirmation: 'test' }),
        }), c.useFixture ? { ...env, SYNTHETIC_TELEMETRY_FIXTURE: syntheticFixture } : env, {
          waitUntil: task => pending.push(task),
        });
        await Promise.all(pending);
        expect(res.status).toBe(200);
      }
      const started = db.prepare("SELECT props FROM shipsite_events WHERE name='checkout_started'").all() as Array<{ props: string }>;
      expect(started).toHaveLength(cases.length);
      for (const row of started) {
        expect(JSON.parse(row.props)).not.toHaveProperty('flow_id');
      }
    } finally {
      syntheticFixture.destroy?.();
      expect(revokedSet.size).toBe(0);
    }
  });

  it('observes POST /api/pay/checkout 503 at a single Worker point with replay dedupe, independent active retries, and 401 separation', async () => {
    db.exec(eventsSchema);
    const token = 'd'.repeat(64);
    const now = Date.now();
    db.prepare('INSERT OR IGNORE INTO purchase_sessions VALUES(?,?,?,?,?,?)').run(
      createHash('sha256').update(token).digest('hex'), 'synthetic', 'masked', 'test', now + 60000, 'test');

    const flow_id = 'fl_5555555555555555';
    db.prepare('INSERT INTO shipsite_events VALUES(?,?,?,?,?,?)').run(
      'evt_503_cta', 'cta_click', '/pricing/',
      JSON.stringify({ surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', flow_id }),
      new Date(now - 30_000).toISOString(), '',
    );

    // Isolated synthetic attempt marker store (destroyed in finally; not enabled in production).
    const attemptStore = new Set<string>();
    const syntheticFixture: SyntheticTelemetryFixture = {
      resolveCheckoutAttemptKey: (request) => {
        const key = request.headers.get('x-synthetic-attempt');
        if (!key) return null;
        attemptStore.add(key);
        return key;
      },
      destroy: () => attemptStore.clear(),
    };

    try {
      createSession.mockRejectedValue(new Error('waffo upstream 503'));

      const post503 = async (extraHeaders: Record<string, string> = {}, useFixture = true, body: Record<string, unknown> = { sku: 'csv', confirmation: 'test' }, cookie = '__Host-purchase=' + token) => {
        const pending: Promise<void>[] = [];
        const headers: Record<string, string> = {
          ...consent,
          'content-type': 'application/json',
          'x-shipsite-flow-id': flow_id,
          ...extraHeaders,
        };
        if (cookie) headers.cookie = cookie;
        const res = await worker.fetch(new Request(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        }), useFixture ? { ...env, SYNTHETIC_TELEMETRY_FIXTURE: syntheticFixture } : env, {
          waitUntil: task => pending.push(task),
        });
        await Promise.all(pending);
        return res;
      };

      // Attempt 1 fails with 503 -> 1 checkout_error(checkout_unavailable), 0 checkout_started.
      expect((await post503({ 'x-synthetic-attempt': 'att-1' })).status).toBe(503);
      // Same-attempt replay -> deduplicated, STILL 1.
      expect((await post503({ 'x-synthetic-attempt': 'att-1' })).status).toBe(503);
      // Active user retry (new attempt marker) -> independent 2nd checkout_error!
      expect((await post503({ 'x-synthetic-attempt': 'att-2' })).status).toBe(503);

      // 401 unauthenticated MUST stay separate from 503 (0 extra checkout_error).
      expect((await post503({ 'x-synthetic-attempt': 'att-401' }, true, { sku: 'csv', confirmation: 'test' }, '')).status).toBe(401);
      // 409 account_changed MUST stay separate from 503.
      expect((await post503({ 'x-synthetic-attempt': 'att-409' }, true, { sku: 'csv', confirmation: 'wrong' })).status).toBe(409);
      // Opt-out / DNT / GPC / probe on 503 -> 0 extra checkout_error.
      expect((await post503({ 'x-synthetic-attempt': 'att-dnt', dnt: '1' })).status).toBe(503);
      expect((await post503({ 'x-synthetic-attempt': 'att-gpc', 'sec-gpc': '1' })).status).toBe(503);
      expect((await post503({ 'x-synthetic-attempt': 'att-probe', 'x-shipsite-probe': '1' })).status).toBe(503);

      // Without synthetic fixture (production mode), client x-synthetic-attempt header is NOT honored;
      // same Request replay still deduplicates via WeakMap / cf-ray while distinct POSTs count independently.
      const prodReq = new Request(url, {
        method: 'POST',
        headers: { ...consent, 'content-type': 'application/json', 'cf-ray': '999999999999-SJC', 'x-shipsite-flow-id': flow_id },
      });
      await countCheckoutUnavailable(prodReq, env, { sku: 'csv' });
      await countCheckoutUnavailable(prodReq, env, { sku: 'csv' });

      const errRows = db.prepare("SELECT * FROM shipsite_events WHERE name='checkout_error' ORDER BY rowid").all() as Array<{ id: string; path: string; props: string; sid: string }>;
      expect(errRows).toHaveLength(3); // att-1, att-2, prodReq (deduped)
      for (const row of errRows) {
        expect(row.path).toBe('/api/pay/checkout');
        expect(row.sid).toBe('');
        const props = JSON.parse(row.props);
        expect(props).toMatchObject({
          provider: 'waffo',
          plan_id: 'csv',
          offer_id: 'csv',
          surface: 'pricing_csv_pack',
          moment: 'page',
          reason: 'checkout_unavailable',
          flow_id,
        });
        expect(row.props).not.toMatch(/att-1|att-2|999999999999/);
      }
      expect(db.prepare("SELECT COUNT(*) AS n FROM shipsite_events WHERE name='checkout_started'").get()).toEqual({ n: 0 });
      expect(rows()).toEqual([]);
    } finally {
      syntheticFixture.destroy?.();
      expect(attemptStore.size).toBe(0);
    }
  });

  it('never lets telemetry failure change the checkout response', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    db.exec('DROP TABLE waffo_checkout_steps');
    createSession.mockResolvedValue({ checkoutUrl: 'https://pancake.waffo.ai/' });
    expect((await checkout()).status).toBe(200);
    expect(rows()).toEqual([]);
  });
});
