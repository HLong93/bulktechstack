import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const origin = 'https://bulktechstack.com';

describe('client billing guest checkout and recovery', () => {
  const assign = vi.fn();
  const alert = vi.fn();
  const storage = new Map<string, string>();

  beforeEach(() => {
    vi.resetModules();
    assign.mockReset();
    alert.mockReset();
    storage.clear();
    const loc = new URL(origin + '/pricing/');
    vi.stubGlobal('location', {
      get href() { return loc.href; },
      get search() { return loc.search; },
      get origin() { return loc.origin; },
      get hostname() { return loc.hostname; },
      assign,
    });
    vi.stubGlobal('window', Object.assign(new EventTarget(), {
      location: globalThis.location,
      alert,
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
    }));
    vi.stubGlobal('document', {
      cookie: '',
      referrer: '',
      visibilityState: 'visible',
      documentElement: { dataset: {} },
      querySelector: () => null,
    });
    vi.stubGlobal('navigator', {
      cookieEnabled: true,
      webdriver: false,
      userAgent: 'Browser',
    });
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => undefined,
    });
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
      removeItem: (k: string) => void storage.delete(k),
    });
    vi.stubGlobal('history', { state: null, replaceState: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts directly to /api/pay/checkout for guests with optional email, verifies pending cookie, and redirects to Waffo', async () => {
    const ref = '12345678-1234-4234-8234-123456789abc';
    const waffoUrl = 'https://checkout.waffo.ai/pay?session=abc';
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/pay/plan' && !init?.headers?.['X-Checkout-Ref' as keyof HeadersInit]) {
        return Response.json({
          account: null,
          guest: false,
          products: ['csv'],
          grants: [],
          credits: 0,
          ready: true,
          mode: 'prod',
        });
      }
      if (url === '/api/pay/checkout') {
        expect(init?.method).toBe('POST');
        expect(JSON.parse(String(init?.body))).toEqual({ sku: 'csv', email: 'buyer@example.com' });
        return Response.json({ redirect: waffoUrl, ref, mode: 'guest' });
      }
      if (url === '/api/pay/plan') {
        return Response.json({
          account: null,
          guest: false,
          products: ['csv'],
          grants: [],
          credits: 0,
          ready: true,
          mode: 'prod',
          receiptStatus: 'pending',
        });
      }
      throw new Error('Unexpected fetch: ' + url);
    });
    vi.stubGlobal('fetch', fetchMock);

    const billing = await import('./billing');
    await billing.readPlan();
    await billing.checkout('csv', { email: '  buyer@example.com  ' });

    expect(storage.get('checkout.ref.v1')).toBe(ref);
    expect(assign).toHaveBeenCalledWith(waffoUrl);
    expect(alert).not.toHaveBeenCalled();
  });

  it('blocks redirects to untrusted hosts and surfaces invalid_email errors cleanly', async () => {
    const ref = '12345678-1234-4234-8234-123456789abc';
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/pay/plan') {
        return Response.json({
          account: null, products: ['csv'], grants: [], credits: 0, ready: true, mode: 'prod',
        });
      }
      if (url === '/api/pay/checkout') {
        return Response.json({ redirect: 'https://evil.example/pay', ref });
      }
      throw new Error('Unexpected fetch');
    });
    vi.stubGlobal('fetch', fetchMock);

    const billing = await import('./billing');
    await billing.readPlan();
    await billing.checkout('csv');
    expect(assign).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);

    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/pay/plan') {
        return Response.json({
          account: null, products: ['csv'], grants: [], credits: 0, ready: true, mode: 'prod',
        });
      }
      return Response.json({ error: 'invalid_email' }, { status: 400 });
    });
    await billing.checkout('csv', { email: 'not-an-email' });
    expect(assign).not.toHaveBeenCalled();
    expect(alert).toHaveBeenLastCalledWith('Please enter a valid email address or leave the backup email blank.');
  });

  it('sends recovery emails and claims restored credits', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/pay/recovery') {
        expect(JSON.parse(String(init?.body))).toEqual({ email: 'ops@example.com' });
        return Response.json({ ok: true, emailed: true, code: 'BTS-ABCD-EFGH-JKLM' });
      }
      if (url === '/api/pay/claim') {
        expect(JSON.parse(String(init?.body))).toEqual({ code: 'BTS-ABCD-EFGH-JKLM' });
        return Response.json({ ok: true, grants: ['csv'], credits: 4 });
      }
      return Response.json({
        account: null, products: ['csv'], grants: ['csv'], credits: 4, ready: true, mode: 'prod',
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const billing = await import('./billing');
    expect(await billing.requestRecoveryEmail('ops@example.com')).toEqual({
      ok: true, emailed: true, code: 'BTS-ABCD-EFGH-JKLM',
    });
    expect(await billing.claimRecovery({ code: 'BTS-ABCD-EFGH-JKLM' })).toEqual({
      ok: true, credits: 4,
    });
  });
});
