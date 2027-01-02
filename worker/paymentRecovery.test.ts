import { createHash, createSign, generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { exportPKCS8, generateKeyPair } from 'jose';
import { WaffoPancake } from '@waffo/pancake-ts';
import { payment } from '../billing/payment.mjs';

const site = 'bulktechstack.com';
const sku = 'csv';
const priceCents = 2900;

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const schemaSql = readFileSync(new URL('../billing/schema.sql', import.meta.url), 'utf8');
const eventsSql = readFileSync(new URL('../migrations/0001_shipsite_events.sql', import.meta.url), 'utf8');

function makeDb() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(schemaSql);
  sql.exec(eventsSql);
  const makeStmt = (q: string, args: unknown[] = []) => ({
    first: () => sql.prepare(q).get(...args),
    all: () => ({ results: sql.prepare(q).all(...args) }),
    run: () => ({ meta: sql.prepare(q).run(...args) }),
  });
  const db = {
    prepare(q: string) {
      return {
        run: () => ({ meta: sql.prepare(q).run() }),
        bind: (...args: unknown[]) => makeStmt(q, args),
      };
    },
    async batch(stmts: Array<{ run: () => unknown }>) {
      return stmts.map((s) => s.run());
    },
  };
  return { sql, db };
}

async function createHarness(sendFetchImpl?: typeof fetch) {
  const { sql, db } = makeDb();
  const merchantId = 'MER_' + 'A'.repeat(22);
  const storeId = 'STO_' + 'B'.repeat(22);
  const productId = 'PROD_' + 'C'.repeat(22);
  const origin = 'https://' + site;
  const scope = `${site}|prod|${storeId}`;
  const { privateKey: waffoKey } = await generateKeyPair('RS256', { extractable: true });
  const waffoPem = await exportPKCS8(waffoKey);

  const env = {
    DB: db,
    WAFFO_PRIVATE_KEY: waffoPem,
    RESEND_API_KEY: 're_test_key',
    WAFFO_CHECKOUT: JSON.stringify({
      origin,
      mode: 'prod',
      store: storeId,
      merchant: merchantId,
      webhookVerified: true,
      open: true,
      products: { [sku]: productId },
    }),
  };

  const sentEmails: Array<{ url: string; body: { to: string[]; text: string; subject: string } }> = [];
  const defaultFetch: typeof fetch = async (input, init) => {
    sentEmails.push({ url: String(input), body: JSON.parse(String(init?.body || '{}')) });
    return new Response(JSON.stringify({ id: `re_${sentEmails.length}` }), { status: 200 });
  };
  const activeFetch = sendFetchImpl ?? defaultFetch;

  const dummyClient = new WaffoPancake({ merchantId, privateKey: waffoPem, environment: 'prod' });
  const checkoutProto = Object.getPrototypeOf(dummyClient.checkout);
  const origCreateSession = checkoutProto.createSession;
  checkoutProto.createSession = async () => ({ checkoutUrl: 'https://checkout.waffo.ai/pay?s=test_hardening' });

  const request = (
    route: string,
    cookie = '',
    body?: unknown,
    extraHeaders: Record<string, string> = {},
    from = origin,
  ) =>
    payment(
      new Request(`${origin}/api/pay/${route}`, {
        headers: { origin: from, cookie, 'Content-Type': 'application/json', ...extraHeaders },
        method: body !== undefined ? 'POST' : 'GET',
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      env,
      undefined,
      activeFetch,
    );

  const addGoogleSession = (char: string, owner: string) => {
    const token = char.repeat(64);
    sql
      .prepare('INSERT INTO purchase_sessions VALUES(?,?,?,?,?,?)')
      .run(createHash('sha256').update(token).digest('hex'), owner, 'm***@example.com', char, Date.now() + 3600000, char);
    return `__Host-purchase=${token}`;
  };

  const cleanup = () => {
    checkoutProto.createSession = origCreateSession;
    sql.close();
  };

  return { sql, db, env, origin, sku, productId, storeId, scope, sentEmails, request, addGoogleSession, cleanup };
}

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.WAFFO_WEBHOOK_PROD_PUBLIC_KEY;
});

describe('payment recovery hardening (HLO-1564)', () => {
  it('enforces a 60s send cooldown per owner and overwrites/caps recovery rows per owner', async () => {
    const h = await createHarness();
    try {
      const checkoutRes = await h.request('checkout', '', { sku: h.sku });
      expect(checkoutRes.status).toBe(200);
      const guestCookie = (checkoutRes.headers.get('set-cookie') ?? '').split(';')[0];
      const { ref } = await checkoutRes.json();

      // Commit paid guest order
      h.sql
        .prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)')
        .run(h.scope, 'order.completed', 'ev_cool_1', ref, 'pay_cool_1', Date.now(), Date.now() + 500000);

      const intent = h.sql.prepare('SELECT owner FROM waffo_intents WHERE ref=?').get(ref) as { owner: string };

      // Seed 6 legacy recovery rows for this owner to verify pruning + row cap
      for (let i = 0; i < 6; i++) {
        h.sql
          .prepare('INSERT INTO purchase_recovery VALUES(?,?,?,?,?,?,?,?)')
          .run(
            `rec_legacy_${i}`,
            h.scope,
            intent.owner,
            `old${i}@example.com`,
            `tok_${i}`,
            `cod_${i}`,
            0,
            Date.now() - 120_000 - i * 1000,
          );
      }

      // First manual recovery succeeds, prunes legacy rec_* rows, and leaves 1 row
      const first = await h.request('recovery', guestCookie, { email: 'buyer@example.com' });
      expect(first.status).toBe(200);
      const firstBody = await first.json();
      expect(firstBody.ok).toBe(true);
      expect(firstBody.emailed).toBe(true);
      expect(h.sentEmails).toHaveLength(1);
      const countAfterFirst = (
        h.sql.prepare('SELECT COUNT(*) AS n FROM purchase_recovery WHERE scope=? AND owner=?').get(h.scope, intent.owner) as { n: number }
      ).n;
      expect(countAfterFirst).toBe(1);

      // Immediate second call within 60s returns 429 rate_limited with Retry-After and sends no email
      const throttled = await h.request('recovery', guestCookie, { email: 'buyer@example.com' });
      expect(throttled.status).toBe(429);
      const throttledBody = await throttled.json();
      expect(throttledBody.error).toBe('rate_limited');
      expect(throttledBody.retryAfter).toBeGreaterThanOrEqual(1);
      expect(throttledBody.retryAfter).toBeLessThanOrEqual(60);
      expect(Number(throttled.headers.get('Retry-After'))).toBe(throttledBody.retryAfter);
      expect(h.sentEmails).toHaveLength(1);

      // Backdate timestamps past the 60s window; re-issuance succeeds and overwrites the single manual row
      h.sql
        .prepare('UPDATE purchase_recovery SET sent_at = sent_at - 61000, created_at = created_at - 61000 WHERE scope=? AND owner=?')
        .run(h.scope, intent.owner);

      const second = await h.request('recovery', guestCookie, { email: 'ops@example.com' });
      expect(second.status).toBe(200);
      const secondBody = await second.json();
      expect(secondBody.ok).toBe(true);
      expect(secondBody.emailed).toBe(true);
      expect(secondBody.code).not.toBe(firstBody.code);
      expect(h.sentEmails).toHaveLength(2);

      // Still only 1 row for this owner; old manual code is rotated out and new code claims cleanly
      const countAfterSecond = (
        h.sql.prepare('SELECT COUNT(*) AS n FROM purchase_recovery WHERE scope=? AND owner=?').get(h.scope, intent.owner) as { n: number }
      ).n;
      expect(countAfterSecond).toBe(1);
      expect((await h.request('claim', '', { code: firstBody.code })).status).toBe(404);
      const claimNew = await h.request('claim', '', { code: secondBody.code });
      expect(claimNew.status).toBe(200);
      expect((await claimNew.json()).credits).toBe(5);
    } finally {
      h.cleanup();
    }
  });

  it('caps total purchase_recovery rows per owner at 5 even with many order-scoped rows', async () => {
    const h = await createHarness();
    try {
      const checkoutRes = await h.request('checkout', '', { sku: h.sku });
      const guestCookie = (checkoutRes.headers.get('set-cookie') ?? '').split(';')[0];
      const { ref } = await checkoutRes.json();
      h.sql
        .prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)')
        .run(h.scope, 'order.completed', 'ev_cap_1', ref, 'pay_cap_1', Date.now(), Date.now() + 500000);
      const intent = h.sql.prepare('SELECT owner FROM waffo_intents WHERE ref=?').get(ref) as { owner: string };

      const now = Date.now();
      for (let i = 0; i < 7; i++) {
        const ts = now - 180_000 - i * 1000;
        h.sql
          .prepare('INSERT INTO purchase_recovery VALUES(?,?,?,?,?,?,?,?)')
          .run(
            `order-ref-${i}`,
            h.scope,
            intent.owner,
            `ord${i}@example.com`,
            null,
            null,
            ts,
            ts,
          );
      }
      // Brand-new pending order (sent_at=0) should be retained over older sent rows
      h.sql
        .prepare('INSERT INTO purchase_recovery VALUES(?,?,?,?,?,?,?,?)')
        .run('order-ref-newest-pending', h.scope, intent.owner, 'pending@example.com', null, null, 0, now - 90_000);

      const res = await h.request('recovery', guestCookie, { email: 'cap@example.com' });
      expect(res.status).toBe(200);
      const rows = h.sql
        .prepare('SELECT ref FROM purchase_recovery WHERE scope=? AND owner=?')
        .all(h.scope, intent.owner) as Array<{ ref: string }>;
      expect(rows).toHaveLength(5);
      expect(rows.map((r) => r.ref)).toContain('order-ref-newest-pending');
    } finally {
      h.cleanup();
    }
  });

  it('restricts POST /api/pay/recovery to guest orders only and blocks signed-in Google sessions', async () => {
    const h = await createHarness();
    try {
      // Seed an active Google-owned CSV Pack
      const googleCookie = h.addGoogleSession('a', 'google-owner-1');
      const googleRef = crypto.randomUUID();
      h.sql
        .prepare('INSERT INTO waffo_intents VALUES(?,?,?,?,?,?,?,?)')
        .run(googleRef, h.scope, 'google-owner-1', h.sku, h.productId, priceCents, Date.now(), 'ORD_G1');
      h.sql
        .prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)')
        .run(h.scope, 'order.completed', 'ev_g1', googleRef, 'pay_g1', Date.now(), Date.now() + 500000);

      // Google-logged-in user cannot mint a bearer recovery link/code
      const googleRes = await h.request('recovery', googleCookie, { email: 'google@example.com' });
      expect(googleRes.status).toBe(403);
      expect(await googleRes.json()).toEqual({ error: 'guest_only' });
      expect(h.sentEmails).toHaveLength(0);
      expect((h.sql.prepare('SELECT COUNT(*) AS n FROM purchase_recovery').get() as { n: number }).n).toBe(0);

      // Even if a Google-signed-in browser also carries an active guest cookie, recovery stays blocked while logged in
      const checkoutRes = await h.request('checkout', '', { sku: h.sku });
      const guestCookie = (checkoutRes.headers.get('set-cookie') ?? '').split(';')[0];
      const { ref: guestRef } = await checkoutRes.json();
      h.sql
        .prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)')
        .run(h.scope, 'order.completed', 'ev_guest_mix', guestRef, 'pay_guest_mix', Date.now(), Date.now() + 500000);

      const mixedRes = await h.request('recovery', `${googleCookie}; ${guestCookie}`, { email: 'mix@example.com' });
      expect(mixedRes.status).toBe(403);
      expect(await mixedRes.json()).toEqual({ error: 'guest_only' });
      expect(h.sentEmails).toHaveLength(0);

      // Pure guest session (no Google session) succeeds
      const pureGuestRes = await h.request('recovery', guestCookie, { email: 'guest@example.com' });
      expect(pureGuestRes.status).toBe(200);
      expect(h.sentEmails).toHaveLength(1);
    } finally {
      h.cleanup();
    }
  });

  it('keeps sent_at=0 on transient Resend 5xx so Waffo webhook retry delivers the recovery email without blocking fulfillment', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    process.env.WAFFO_WEBHOOK_PROD_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' }).toString();

    let attempts = 0;
    const deliveredTexts: string[] = [];
    const flakyResend: typeof fetch = async (_input, init) => {
      attempts++;
      const parsed = JSON.parse(String(init?.body || '{}'));
      if (attempts === 1) {
        return new Response(JSON.stringify({ message: 'upstream_503' }), { status: 503 });
      }
      deliveredTexts.push(parsed.text);
      return new Response(JSON.stringify({ id: `re_ok_${attempts}` }), { status: 200 });
    };

    const h = await createHarness(flakyResend);
    try {
      // Guest checkout registers optional backup email
      const checkoutRes = await h.request('checkout', '', { sku: h.sku, email: 'retry-buyer@example.com' });
      expect(checkoutRes.status).toBe(200);
      const guestCookie = (checkoutRes.headers.get('set-cookie') ?? '').split(';')[0];
      const { ref } = await checkoutRes.json();

      const buildSignedWebhook = () => {
        const nowIso = new Date().toISOString();
        const payload = JSON.stringify({
          eventId: 'pay_retry_001',
          eventType: 'order.completed',
          mode: 'prod',
          storeId: h.storeId,
          timestamp: nowIso,
          data: {
            orderMerchantExternalId: ref,
            orderId: 'ORD_RETRY_001',
            paymentId: 'pay_retry_001',
            orderStatus: 'completed',
            paymentStatus: 'succeeded',
            currency: 'USD',
            subtotal: '29.00',
            taxAmount: '0.00',
            chargedAmount: '29.00',
            productMetadata: { sku: h.sku, site },
            orderMetadata: { product: h.productId, site, sku: h.sku },
          },
        });
        const t = String(Date.now());
        const signer = createSign('RSA-SHA256');
        signer.update(`${t}.${payload}`);
        const v1 = signer.sign(privateKey, 'base64');
        return new Request(`${h.origin}/api/pay/webhook`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Waffo-Signature': `t=${t},v1=${v1}`,
          },
          body: payload,
        });
      };

      // Attempt 1: Resend returns 503 -> payment still succeeds (200), credits granted, sent_at remains 0
      const hook1 = await payment(buildSignedWebhook(), h.env, undefined, flakyResend);
      expect(hook1.status).toBe(200);
      expect(await hook1.json()).toEqual({ received: true });
      expect(attempts).toBe(1);

      const planAfter1 = await (await h.request('plan', guestCookie)).json();
      expect(planAfter1.active).toBe(true);
      expect(planAfter1.credits).toBe(5);

      const recAfter1 = h.sql.prepare('SELECT sent_at FROM purchase_recovery WHERE ref=?').get(ref) as { sent_at: number };
      expect(recAfter1.sent_at).toBe(0);

      // Attempt 2: Waffo retries webhook -> Resend returns 200 -> sent_at is now stamped > 0 and email is claimable
      const hook2 = await payment(buildSignedWebhook(), h.env, undefined, flakyResend);
      expect(hook2.status).toBe(200);
      expect(attempts).toBe(2);
      expect(deliveredTexts).toHaveLength(1);

      const recAfter2 = h.sql.prepare('SELECT sent_at FROM purchase_recovery WHERE ref=?').get(ref) as { sent_at: number };
      expect(recAfter2.sent_at).toBeGreaterThan(0);

      const tokenMatch = deliveredTexts[0].match(/#claim=([a-f0-9]{64})/);
      expect(tokenMatch).not.toBeNull();
      const claimRes = await h.request('claim', '', { token: tokenMatch![1] });
      expect(claimRes.status).toBe(200);
      expect((await claimRes.json()).credits).toBe(5);

      // Manual recovery immediately after webhook email hits the 60s cooldown
      const immediateManual = await h.request('recovery', guestCookie, { email: 'retry-buyer@example.com' });
      expect(immediateManual.status).toBe(429);
      expect(attempts).toBe(2);

      // Attempt 3: duplicate webhook does NOT resend once sent_at > 0
      const hook3 = await payment(buildSignedWebhook(), h.env, undefined, flakyResend);
      expect(hook3.status).toBe(200);
      expect(attempts).toBe(2);
    } finally {
      h.cleanup();
    }
  });
});
