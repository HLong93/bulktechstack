import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { landing, prices, site } from '../billing/catalog.mjs';
import { render } from '../billing/sign-in.mjs';
import worker from '../worker/index';
import type { SyntheticTelemetryFixture } from '../worker/siteEvents';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const ledgerSchema = readFileSync(new URL('../billing/schema.sql', import.meta.url), 'utf8');
const eventsSchema = readFileSync(new URL('../migrations/0001_shipsite_events.sql', import.meta.url), 'utf8');
const funnelSchema = readFileSync(new URL('../migrations/0002_csv_funnel.sql', import.meta.url), 'utf8');

const ORIGIN = 'https://bulktechstack.com';
const SCOPE_PROD = 'bulktechstack.com|prod|STO_SYNTH';
const FLOW_TTL_MS = 30 * 60 * 1000;
const RECONCILIATION_WINDOW_MS = 24 * 60 * 60 * 1000;

const createSession = vi.hoisted(() => vi.fn());
vi.mock('@waffo/pancake-ts', () => ({
  WaffoPancake: class { checkout = { createSession }; },
  verifyWebhook: vi.fn(),
}));

type ReconciliationStatus = 'matched' | 'NA';
type ReconciliationReason =
  | 'matched_within_24h'
  | 'outside_24h_window'
  | 'refund_arrived_first'
  | 'scope_mismatch'
  | 'unmatched_ref'
  | 'unattributed_checkout';

interface ReconciliationOutcome {
  status: ReconciliationStatus;
  reason: ReconciliationReason;
  matchedFlowId: string | null;
}

/**
 * Strictly isolated private synthetic fixture (HLO-688 / 墨数契约 §4-5).
 * Holds short-lived verification/revocation state, independent attempt markers,
 * and private same-scope ref delayed order.completed reconciliation ONLY in test memory.
 * Never enabled in production; always destroyed in afterEach.
 */
function createPrivateSyntheticFixture(db: InstanceType<typeof DatabaseSync>) {
  const flowState = new Map<string, { createdAt: number; clickedAt?: number; offerId?: string; surface?: string; path?: string }>();
  const revokedFlows = new Set<string>();
  const claimedRefsByFlow = new Map<string, string>();
  const attemptMarkers = new Set<string>();
  let destroyed = false;

  const fixture: SyntheticTelemetryFixture & {
    revokeFlow(flowId: string): void;
    reconcileDelayedOrder(ref: string, expectedScope: string): ReconciliationOutcome;
    stats(): { flows: number; revoked: number; claimed: number; attempts: number; destroyed: boolean };
  } = {
    recordFlowEvent(evt) {
      if (destroyed || evt.probe) return;
      const existing = flowState.get(evt.flowId) ?? { createdAt: evt.occurredAtMs };
      if (evt.occurredAtMs < existing.createdAt) existing.createdAt = evt.occurredAtMs;
      if (evt.name === 'cta_click' && evt.path === '/pricing/' && evt.offerId === 'csv' && evt.surface === 'pricing_csv_pack') {
        existing.clickedAt = evt.occurredAtMs;
        existing.offerId = evt.offerId;
        existing.surface = evt.surface;
        existing.path = evt.path;
      }
      flowState.set(evt.flowId, existing);
    },
    verifyFlow(flowId, scope, nowMs) {
      if (destroyed || revokedFlows.has(flowId)) return { valid: false, revoked: true };
      const rec = flowState.get(flowId);
      if (!rec || typeof rec.clickedAt !== 'number') return { valid: false };
      if (rec.offerId !== scope.offerId || rec.surface !== scope.surface || rec.path !== scope.path) {
        return { valid: false };
      }
      if (nowMs < rec.createdAt || nowMs - rec.createdAt > FLOW_TTL_MS) return { valid: false };
      return { valid: true, createdAt: rec.createdAt, clickedAt: rec.clickedAt, revoked: false };
    },
    isFlowRevoked(flowId) {
      return destroyed || revokedFlows.has(flowId);
    },
    isFlowClaimedByOther(flowId, ref) {
      const ownerRef = claimedRefsByFlow.get(flowId);
      return Boolean(ownerRef && ownerRef !== ref);
    },
    claimFlow(flowId, ref) {
      if (!destroyed && !claimedRefsByFlow.has(flowId)) claimedRefsByFlow.set(flowId, ref);
    },
    resolveCheckoutAttemptKey(request) {
      if (destroyed) return null;
      const marker = request.headers.get('x-synthetic-attempt');
      if (!marker || marker.length > 64) return null;
      attemptMarkers.add(marker);
      return marker;
    },
    revokeFlow(flowId: string) {
      revokedFlows.add(flowId);
    },
    reconcileDelayedOrder(ref: string, expectedScope: string): ReconciliationOutcome {
      if (destroyed) return { status: 'NA', reason: 'unmatched_ref', matchedFlowId: null };
      const intent = db.prepare(
        `SELECT ref, scope, sku, created FROM waffo_intents WHERE ref=?`
      ).get(ref) as { ref: string; scope: string; sku: string; created: number } | undefined;
      if (!intent) return { status: 'NA', reason: 'unmatched_ref', matchedFlowId: null };
      if (intent.scope !== expectedScope || intent.sku !== 'csv' || !intent.scope.startsWith('bulktechstack.com|prod|')) {
        return { status: 'NA', reason: 'scope_mismatch', matchedFlowId: null };
      }

      const eventId = 'evt_waffo_checkout_started_' + ref.replaceAll('-', '');
      const started = db.prepare(
        `SELECT props FROM shipsite_events WHERE id=? AND name='checkout_started'`
      ).get(eventId) as { props: string } | undefined;
      if (!started) return { status: 'NA', reason: 'unmatched_ref', matchedFlowId: null };
      const startedProps = JSON.parse(started.props) as { flow_id?: string };
      if (!startedProps.flow_id) {
        return { status: 'NA', reason: 'unattributed_checkout', matchedFlowId: null };
      }

      const sameScopeOrders = db.prepare(
        `SELECT kind, occurred FROM waffo_entries WHERE ref=? AND scope=? ORDER BY occurred ASC`
      ).all(ref, expectedScope) as Array<{ kind: string; occurred: number }>;
      const completed = sameScopeOrders.find((e) => e.kind === 'order.completed');
      const refund = sameScopeOrders.find((e) => e.kind === 'refund.succeeded');

      if (!completed) {
        const crossScopeCompleted = db.prepare(
          `SELECT 1 FROM waffo_entries WHERE ref=? AND scope!=? AND kind='order.completed'`
        ).get(ref, expectedScope);
        return {
          status: 'NA',
          reason: refund ? 'refund_arrived_first' : crossScopeCompleted ? 'scope_mismatch' : 'unmatched_ref',
          matchedFlowId: null,
        };
      }
      // Refund arriving before (or simultaneously with) order.completed remains terminal -> NA.
      if (refund && refund.occurred <= completed.occurred) {
        return { status: 'NA', reason: 'refund_arrived_first', matchedFlowId: null };
      }
      const delta = completed.occurred - intent.created;
      if (delta < 0 || delta > RECONCILIATION_WINDOW_MS) {
        return { status: 'NA', reason: 'outside_24h_window', matchedFlowId: null };
      }
      return { status: 'matched', reason: 'matched_within_24h', matchedFlowId: startedProps.flow_id };
    },
    stats() {
      return {
        flows: flowState.size,
        revoked: revokedFlows.size,
        claimed: claimedRefsByFlow.size,
        attempts: attemptMarkers.size,
        destroyed,
      };
    },
    destroy() {
      destroyed = true;
      flowState.clear();
      revokedFlows.clear();
      claimedRefsByFlow.clear();
      attemptMarkers.clear();
    },
  };
  return fixture;
}

describe('billing/sign-in.mjs account telemetry snippet contract', () => {
  const html = render({ site, prices, sku: 'csv', landing, route: 'account', nonce: 'test-nonce', challengeHash: 'hash', client: 'client-id' });
  const script = html.match(/<script nonce="test-nonce">([\s\S]*?)<\/script>/)![1];

  function runAccountScript(opts: {
    choice?: 'yes' | 'no' | null;
    storedFlow?: unknown;
    account?: { label: string; confirmation: string } | null;
    checkoutStatus?: number;
    dnt?: string;
    gpc?: boolean;
    webdriver?: boolean;
    userAgent?: string;
    origin?: string;
    peerOccupied?: boolean;
    now?: number;
  } = {}) {
    const store = new Map<string, string>();
    if (opts.storedFlow !== undefined) {
      store.set('bts_funnel_flow_v1', typeof opts.storedFlow === 'string' ? opts.storedFlow : JSON.stringify(opts.storedFlow));
    }
    let choice: string | null = opts.choice === undefined ? 'yes' : opts.choice;
    const listeners = new Map<string, Array<(e?: unknown) => void>>();
    const elements: Record<string, Record<string, unknown>> = {};
    const links: Array<{ href: string; handlers: Array<() => void>; getAttribute(k: string): string; addEventListener(t: string, fn: () => void): void }> = [
      {
        href: landing,
        handlers: [],
        getAttribute(k: string) { return k === 'href' ? this.href : ''; },
        addEventListener(t: string, fn: () => void) { if (t === 'click') this.handlers.push(fn); },
      },
    ];
    const requests: Array<{ path: string; init?: RequestInit }> = [];
    const destinations: string[] = [];

    class MockBC {
      onmessage: ((ev: { data: unknown }) => void) | null = null;
      constructor(public name: string) {}
      postMessage(msg: { type?: string; id?: string; from?: string }) {
        if (opts.peerOccupied && msg.type === 'probe' && msg.id) {
          this.onmessage?.({ data: { type: 'occupied', id: msg.id, from: 'other-tab' } });
        }
      }
      close() {}
    }

    const fakeDate = class extends Date {
      static override now() { return opts.now ?? Date.parse('2026-12-31T02:10:00.000Z'); }
    };

    const context: Record<string, unknown> = {
      URL,
      Date: fakeDate,
      AbortSignal,
      BroadcastChannel: MockBC,
      navigator: {
        doNotTrack: opts.dnt,
        globalPrivacyControl: opts.gpc,
        webdriver: opts.webdriver ?? false,
        userAgent: opts.userAgent ?? 'Mozilla/5.0',
      },
      location: {
        origin: opts.origin ?? ORIGIN,
        assign: (u: string) => destinations.push(u),
        replace: (u: string) => destinations.push(u),
        reload: () => {},
      },
      document: {
        getElementById: (id: string) => (elements[id] ??= {}),
        querySelectorAll: (sel: string) => (sel === 'a[href]' ? links : []),
        createElement: () => ({}),
        head: { append: () => {} },
      },
      localStorage: {
        getItem: (k: string) => (k === 'analytics-choice-v3' ? choice : null),
      },
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, v); },
        removeItem: (k: string) => { store.delete(k); },
      },
      addEventListener: (type: string, fn: (e?: unknown) => void) => {
        const list = listeners.get(type) ?? [];
        list.push(fn);
        listeners.set(type, list);
      },
      fetch: async (path: string, init?: RequestInit) => {
        requests.push({ path, init });
        if (path === '/api/pay/plan') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              account: opts.account === undefined ? { label: 'a***@example.com', confirmation: 'conf-1' } : opts.account,
              products: ['csv'],
              grants: [],
              credits: 0,
              receiptStatus: 'pending',
            }),
          };
        }
        if (path === '/api/pay/checkout') {
          const status = opts.checkoutStatus ?? 200;
          return {
            ok: status >= 200 && status < 300,
            status,
            json: async () => status === 200
              ? { redirect: 'https://checkout.waffo.ai/session/123', ref: '12345678-1234-1234-1234-123456789abc' }
              : { error: 'temporarily_unavailable' },
          };
        }
        return { ok: true, status: 204, json: async () => ({}) };
      },
    };
    context.window = context;

    return {
      async boot() {
        await runInNewContext(script, context);
      },
      elements,
      links,
      requests,
      destinations,
      store,
      setChoice(next: string | null) { choice = next; },
      dispatch(type: string, event?: unknown) {
        for (const fn of listeners.get(type) ?? []) fn(event);
      },
    };
  }

  it('sends X-Shipsite-Flow-Id only for explicit consent + valid same-tab CSV click within fixed 30m, clears storage after success, and never leaks to body or Waffo URL', async () => {
    const t0 = Date.parse('2026-12-31T02:00:00.000Z');
    const flowId = 'fl_1234567890abcdef';
    const sim = runAccountScript({
      now: t0 + 10 * 60 * 1000,
      storedFlow: {
        v: 1,
        id: flowId,
        createdAt: t0,
        expiresAt: t0 + FLOW_TTL_MS,
        csvClickAt: t0 + 60_000,
        offerId: 'csv',
        surface: 'pricing_csv_pack',
      },
    });
    await sim.boot();
    await (sim.elements.pay.onclick as () => Promise<void>)();

    const checkoutReq = sim.requests.find((r) => r.path === '/api/pay/checkout')!;
    const headers = checkoutReq.init!.headers as Record<string, string>;
    expect(headers['X-Shipsite-Analytics-Consent']).toBe('1');
    expect(headers['X-Shipsite-Flow-Id']).toBe(flowId);
    expect(JSON.parse(String(checkoutReq.init!.body))).toEqual({ sku: 'csv', confirmation: 'conf-1' });
    expect(sim.destinations).toEqual(['https://checkout.waffo.ai/session/123']);
    expect(sim.destinations[0]).not.toContain(flowId);
    // Flow storage is cleared upon successful checkout; receipt ref remains for return check.
    expect(sim.store.has('bts_funnel_flow_v1')).toBe(false);
    expect(sim.store.get('checkout.ref.v1')).toBe('12345678-1234-1234-1234-123456789abc');
  });

  it('sends zero X-Shipsite-Flow-Id on no click, expiry, tampered TTL, decline, DNT/GPC, withdraw-then-reconsent, or duplicate tab without affecting purchase', async () => {
    const t0 = Date.parse('2026-12-31T02:00:00.000Z');
    const validFlow = {
      v: 1,
      id: 'fl_aaaaaaaaaaaaaaaa',
      createdAt: t0,
      expiresAt: t0 + FLOW_TTL_MS,
      csvClickAt: t0 + 10_000,
      offerId: 'csv',
      surface: 'pricing_csv_pack',
    };

    const cases = [
      { label: 'view-only (no csvClickAt)', opts: { now: t0 + 5_000, storedFlow: { v: 1, id: 'fl_aaaaaaaaaaaaaaaa', createdAt: t0, expiresAt: t0 + FLOW_TTL_MS } } },
      { label: 'expired > 30m', opts: { now: t0 + FLOW_TTL_MS + 1, storedFlow: validFlow } },
      { label: 'tampered TTL', opts: { now: t0 + 5_000, storedFlow: { ...validFlow, expiresAt: t0 + FLOW_TTL_MS + 60_000 } } },
      { label: 'declined consent', opts: { choice: 'no' as const, now: t0 + 5_000, storedFlow: validFlow } },
      { label: 'DNT set', opts: { dnt: '1', now: t0 + 5_000, storedFlow: validFlow } },
      { label: 'GPC set', opts: { gpc: true, now: t0 + 5_000, storedFlow: validFlow } },
      { label: 'duplicated tab', opts: { peerOccupied: true, now: t0 + 5_000, storedFlow: validFlow } },
    ];

    for (const c of cases) {
      const sim = runAccountScript(c.opts);
      await sim.boot();
      await (sim.elements.pay.onclick as () => Promise<void>)();
      const checkoutReq = sim.requests.find((r) => r.path === '/api/pay/checkout')!;
      const headers = checkoutReq.init!.headers as Record<string, string>;
      expect(headers['X-Shipsite-Flow-Id'], c.label).toBeUndefined();
      expect(sim.store.has('bts_funnel_flow_v1'), c.label).toBe(false);
      // Purchase flow is NEVER blocked!
      expect(sim.destinations, c.label).toEqual(['https://checkout.waffo.ai/session/123']);
    }

    // Withdraw consent while on account page, then re-consent -> zero old flow correlation.
    const simReconsent = runAccountScript({ now: t0 + 5_000, storedFlow: validFlow });
    await simReconsent.boot();
    simReconsent.setChoice('no');
    simReconsent.dispatch('storage', { key: 'analytics-choice-v3' });
    expect(simReconsent.store.has('bts_funnel_flow_v1')).toBe(false);
    simReconsent.setChoice('yes');
    simReconsent.dispatch('storage', { key: 'analytics-choice-v3' });
    await (simReconsent.elements.pay.onclick as () => Promise<void>)();
    const reconsentReq = simReconsent.requests.find((r) => r.path === '/api/pay/checkout')!;
    const reconsentHeaders = reconsentReq.init!.headers as Record<string, string>;
    expect(reconsentHeaders['X-Shipsite-Flow-Id']).toBeUndefined();
    expect(simReconsent.destinations).toEqual(['https://checkout.waffo.ai/session/123']);
  });

  it('keeps guest sign-in cancellation separate from 503 and does not double-report client checkout_error on 503', async () => {
    const t0 = Date.parse('2026-12-31T02:00:00.000Z');
    const validFlow = {
      v: 1,
      id: 'fl_bbbbbbbbbbbbbbbb',
      createdAt: t0,
      expiresAt: t0 + FLOW_TTL_MS,
      csvClickAt: t0 + 10_000,
      offerId: 'csv',
      surface: 'pricing_csv_pack',
    };

    // Guest cancels sign-in by clicking Return link -> emits auth_required(sign_in_cancelled), 0 checkout_error.
    const guestSim = runAccountScript({ account: null, now: t0 + 60_000, storedFlow: validFlow });
    await guestSim.boot();
    guestSim.links[0].handlers.forEach((h) => h());
    const cancelPost = guestSim.requests.find((r) => r.path === '/api/_site/events');
    expect(cancelPost).toBeDefined();
    expect(JSON.parse(String(cancelPost!.init!.body))).toMatchObject({
      name: 'auth_required',
      path: '/pricing/',
      props: {
        surface: 'pricing_csv_pack',
        moment: 'page',
        offer_id: 'csv',
        variant: 'bts_pack_units_v1',
        reason: 'sign_in_cancelled',
        flow_id: 'fl_bbbbbbbbbbbbbbbb',
      },
      sid: '',
    });

    // Signed-in 503 from /api/pay/checkout -> client does NOT emit a second checkout_error (Worker single-point observation).
    const errSim = runAccountScript({ checkoutStatus: 503, now: t0 + 60_000, storedFlow: validFlow });
    await errSim.boot();
    await (errSim.elements.pay.onclick as () => Promise<void>)();
    expect(errSim.requests.filter((r) => r.path === '/api/_site/events')).toHaveLength(0);
    expect(errSim.elements.msg.textContent).toContain('Could not start checkout');
  });
});

describe('private synthetic fixture delayed order.completed reconciliation (24h window, refund-first / unmatched -> NA)', () => {
  let db: InstanceType<typeof DatabaseSync>;
  let fixture: ReturnType<typeof createPrivateSyntheticFixture>;
  let env: Record<string, unknown>;
  const token = 'e'.repeat(64);

  beforeEach(() => {
    db = new DatabaseSync(':memory:');
    db.exec(ledgerSchema);
    db.exec(eventsSchema);
    db.exec(funnelSchema);
    fixture = createPrivateSyntheticFixture(db);
    db.prepare('INSERT INTO purchase_sessions VALUES(?,?,?,?,?,?)').run(
      createHash('sha256').update(token).digest('hex'),
      'synthetic-owner',
      's***@example.com',
      'conf-synth',
      Date.now() + 3600_000,
      'challenge-synth',
    );
    env = {
      ASSETS: { fetch: vi.fn(async () => new Response('static')) },
      DB: {
        prepare(sql: string) {
          const stmt = db.prepare(sql);
          return {
            bind(...values: Array<string | number>) {
              return {
                first: () => stmt.get(...values),
                all: () => ({ results: stmt.all(...values) }),
                run: async () => ({ success: true, meta: stmt.run(...values) }),
              };
            },
          };
        },
      },
      WAFFO_PRIVATE_KEY: 'synthetic-only',
      WAFFO_CHECKOUT: JSON.stringify({
        origin: ORIGIN,
        mode: 'prod',
        store: 'STO_SYNTH',
        merchant: 'MER_SYNTH',
        open: true,
        webhookVerified: true,
        products: { csv: 'PROD_SYNTH' },
      }),
      SYNTHETIC_TELEMETRY_FIXTURE: fixture,
    };
  });

  afterEach(() => {
    fixture.destroy?.();
    expect(fixture.stats()).toEqual({ flows: 0, revoked: 0, claimed: 0, attempts: 0, destroyed: true });
    db.close();
    vi.restoreAllMocks();
    createSession.mockReset();
  });

  async function runFlowToCheckout(flowId: string): Promise<{ ref: string; created: number }> {
    createSession.mockResolvedValueOnce({ checkoutUrl: 'https://checkout.waffo.ai/pay/synth' });
    const clickRes = await worker.fetch(new Request(ORIGIN + '/api/_site/events', {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'cta_click',
        path: '/pricing/',
        props: { surface: 'pricing_csv_pack', moment: 'page', offer_id: 'csv', variant: 'bts_pack_units_v1', source: 'direct', flow_id: flowId },
        sid: '',
      }),
    }), env as never);
    expect(clickRes.status).toBe(204);

    const pending: Promise<void>[] = [];
    const checkoutRes = await worker.fetch(new Request(ORIGIN + '/api/pay/checkout', {
      method: 'POST',
      headers: {
        origin: ORIGIN,
        'content-type': 'application/json',
        cookie: '__Host-purchase=' + token,
        'x-shipsite-analytics-consent': '1',
        'x-shipsite-flow-id': flowId,
      },
      body: JSON.stringify({ sku: 'csv', confirmation: 'conf-synth' }),
    }), env as never, { waitUntil: (t) => pending.push(t) });
    await Promise.all(pending);
    expect(checkoutRes.status).toBe(200);
    const { ref } = await checkoutRes.json();
    const row = db.prepare('SELECT created FROM waffo_intents WHERE ref=?').get(ref) as { created: number };
    return { ref, created: row.created };
  }

  it('matches delayed same-scope order.completed within 24h and marks >24h, refund-first, cross-scope, and unmatched as NA', async () => {
    // 1. Delayed order.completed at +12h -> matched.
    const a = await runFlowToCheckout('fl_a1a1a1a1a1a1a1a1');
    db.prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)').run(
      SCOPE_PROD, 'order.completed', 'ev-a', a.ref, 'PAY_A', a.created + 12 * 3600_000, a.created + 99999999,
    );
    expect(fixture.reconcileDelayedOrder(a.ref, SCOPE_PROD)).toEqual({
      status: 'matched',
      reason: 'matched_within_24h',
      matchedFlowId: 'fl_a1a1a1a1a1a1a1a1',
    });

    // 2. Exact 24h boundary -> matched.
    const b = await runFlowToCheckout('fl_b2b2b2b2b2b2b2b2');
    db.prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)').run(
      SCOPE_PROD, 'order.completed', 'ev-b', b.ref, 'PAY_B', b.created + RECONCILIATION_WINDOW_MS, b.created + 99999999,
    );
    expect(fixture.reconcileDelayedOrder(b.ref, SCOPE_PROD)).toEqual({
      status: 'matched',
      reason: 'matched_within_24h',
      matchedFlowId: 'fl_b2b2b2b2b2b2b2b2',
    });

    // 3. Delayed > 24h (+24h + 1ms) -> NA.
    const c = await runFlowToCheckout('fl_c3c3c3c3c3c3c3c3');
    db.prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)').run(
      SCOPE_PROD, 'order.completed', 'ev-c', c.ref, 'PAY_C', c.created + RECONCILIATION_WINDOW_MS + 1, c.created + 99999999,
    );
    expect(fixture.reconcileDelayedOrder(c.ref, SCOPE_PROD)).toEqual({
      status: 'NA',
      reason: 'outside_24h_window',
      matchedFlowId: null,
    });

    // 4. Refund arrived before order.completed (even within 24h) -> NA.
    const d = await runFlowToCheckout('fl_d4d4d4d4d4d4d4d4');
    db.prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)').run(
      SCOPE_PROD, 'refund.succeeded', 'ev-d-ref', d.ref, 'PAY_D', d.created + 1000, d.created + 99999999,
    );
    db.prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)').run(
      SCOPE_PROD, 'order.completed', 'ev-d-ord', d.ref, 'PAY_D', d.created + 2000, d.created + 99999999,
    );
    expect(fixture.reconcileDelayedOrder(d.ref, SCOPE_PROD)).toEqual({
      status: 'NA',
      reason: 'refund_arrived_first',
      matchedFlowId: null,
    });

    // 5. Cross-scope order.completed (test scope instead of prod scope) -> NA.
    const e = await runFlowToCheckout('fl_e5e5e5e5e5e5e5e5');
    db.prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)').run(
      'bulktechstack.com|test|STO_SYNTH', 'order.completed', 'ev-e', e.ref, 'PAY_E', e.created + 5000, e.created + 99999999,
    );
    expect(fixture.reconcileDelayedOrder(e.ref, SCOPE_PROD)).toEqual({
      status: 'NA',
      reason: 'scope_mismatch',
      matchedFlowId: null,
    });

    // 6. Unmatched ref -> NA.
    expect(fixture.reconcileDelayedOrder('00000000-0000-0000-0000-000000000000', SCOPE_PROD)).toEqual({
      status: 'NA',
      reason: 'unmatched_ref',
      matchedFlowId: null,
    });
  });
});
