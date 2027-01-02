import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from './index';
import { countCheckout } from './funnel';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const schema = readFileSync(new URL('../migrations/0002_csv_funnel.sql', import.meta.url), 'utf8');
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

  it('HLO-1270: accepts new whitelist enum events and rejects invalid bridge payloads', async () => {
    const allowedHits = [
      { v: 1, event: 'sample_120_loaded', surface: 'tool' },
      { v: 1, event: 'deliverable_preview_opened', surface: 'workbench' },
      { v: 1, event: 'paywall_impression', surface: 'ai_brief' },
      { v: 1, event: 'paywall_impression', surface: 'deliverable_preview' },
      { v: 1, event: 'paywall_cta_click', surface: 'ai_brief', cta_kind: 'buy_cta_click' },
      { v: 1, event: 'paywall_cta_click', surface: 'ai_brief', cta_kind: 'free_continue' },
      { v: 1, event: 'paywall_cta_click', surface: 'deliverable_preview', cta_kind: 'buy_cta_click' },
      { v: 1, event: 'paywall_cta_click', surface: 'deliverable_preview', cta_kind: 'free_continue' },
    ];
    for (const hit of allowedHits) {
      expect((await post(hit)).status).toBe(204);
    }

    const badHits = [
      { v: 1, event: 'sample_120_loaded', surface: 'workbench' },
      { v: 1, event: 'deliverable_preview_opened', surface: 'tool' },
      { v: 1, event: 'paywall_cta_click', surface: 'page', cta_kind: 'free_continue' },
      { v: 1, event: 'paywall_cta_click', surface: 'ai_brief', cta_kind: 'nav_pricing_click' },
      { v: 1, event: 'sample_120_loaded', surface: 'tool', account_id: 'SFDC-001' },
    ];
    for (const bad of badHits) {
      expect((await post(bad)).status).toBe(400);
    }
    expect(JSON.stringify(rows())).not.toMatch(/SFDC-001|account_id/);
  });

  it('HLO-1271: accepts watchlist pin, local .ics, and watchlist_resweep bridge events while rejecting PII', async () => {
    const allowedHits = [
      { v: 1, event: 'watchlist_pinned_post_scan', surface: 'workbench' },
      { v: 1, event: 'watchlist_ics_downloaded', surface: 'workbench' },
      { v: 1, event: 'watchlist_ics_downloaded', surface: 'watchlist' },
      { v: 1, event: 'paywall_impression', surface: 'watchlist_resweep' },
      { v: 1, event: 'paywall_cta_click', surface: 'watchlist_resweep', cta_kind: 'buy_cta_click' },
      { v: 1, event: 'paywall_cta_click', surface: 'watchlist_resweep', cta_kind: 'free_continue' },
    ];
    for (const hit of allowedHits) {
      expect((await post(hit)).status).toBe(204);
    }

    const badHits = [
      { v: 1, event: 'watchlist_pinned_post_scan', surface: 'watchlist' },
      { v: 1, event: 'watchlist_ics_downloaded', surface: 'tool' },
      { v: 1, event: 'watchlist_pinned_post_scan', surface: 'workbench', hosts: ['stripe.com'] },
      { v: 1, event: 'watchlist_ics_downloaded', surface: 'watchlist', account_id: 'SFDC-009' },
      { v: 1, event: 'paywall_cta_click', surface: 'watchlist_resweep', cta_kind: 'nav_pricing_click' },
    ];
    for (const bad of badHits) {
      expect((await post(bad)).status).toBe(400);
    }
    expect(JSON.stringify(rows())).not.toMatch(/stripe\.com|SFDC-009|account_id/);
  });
});

describe('trusted checkout boundary (mock provider, in-memory ledger only)', () => {
  const url = origin + '/api/pay/checkout';
  const req = (headers = consent) => new Request(url, { method: 'POST', headers });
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

  it('never lets telemetry failure change the checkout response', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    db.exec('DROP TABLE waffo_checkout_steps');
    createSession.mockResolvedValue({ checkoutUrl: 'https://pancake.waffo.ai/' });
    expect((await checkout()).status).toBe(200);
    expect(rows()).toEqual([]);
  });
});
