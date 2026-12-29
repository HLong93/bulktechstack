import { afterEach, describe, expect, it, vi } from 'vitest';
import { endpoint } from '../src/embed/contract';
import { DnsCheck, handleDns } from './dnsCheck';
import { resolveSignals } from './dnsResolver';

const origin = 'https://bulktechstack.com';
const makeRequest = (body: string, ip = '192.0.2.1', method = 'POST', contentType = 'application/json') =>
  new Request(origin + endpoint, {
    method, body: method === 'POST' ? body : undefined,
    headers: { 'Content-Type': contentType, 'CF-Connecting-IP': ip, Cookie: 'synthetic=ignored', Authorization: 'ignored' },
  });

function setup() {
  const kv = new Map();
  const state = { storage: { kv: { get: (key: string) => kv.get(key), put: (key: string, data: unknown) => kv.set(key, data) } } };
  const object = new DnsCheck(state);
  const forward = vi.fn((request: Request) => object.fetch(request));
  const env = { DNS_CHECK: { idFromName: () => 'widget-v1', get: () => ({ fetch: forward }) } };
  const call = (request: Request) => handleDns(request, env);
  const post = (domain: unknown, ip?: string) => call(makeRequest(JSON.stringify({ domain }), ip));
  return { call, post, kv, forward };
}

function mockResolver(ns: string[] = ['a.ns.cloudflare.com.'], mx: string[] = ['10 aspmx.l.google.com.'], ttl = 60) {
  const fetcher = vi.fn(async (url: URL, _init: RequestInit) => {
    const name = url.searchParams.get('name') + '.';
    const type = url.searchParams.get('type') === 'NS' ? 2 : 15;
    return Response.json({
      Status: 0, TC: false, Question: [{ name, type }],
      Answer: (type === 2 ? ns : mx).map(data => ({ data, type, name, TTL: ttl })),
    });
  });
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('public widget boundary', () => {
  it.each(['', 4, ['example.org'], 'https://example.com', 'example.com:443', 'me@example.org', 'x.test',
    'foo.internal', '10.0.0.1', '[::1]', '127.1', 'a..org', '*.example.org', 'x.localhost', 'co.uk', 'foo.github.io',
    'x.site.com', 'some.org..', 'a,b.com', 'a.b/c', 'abc.onion', 'xn--demo.org', '例子.com', 'a'.repeat(64) + '.org',
  ])('rejects %j before any DNS', async input => {
    const fetcher = mockResolver();
    expect((await setup().post(input)).status).toBe(422);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('scopes anonymous CORS, rejects extra controls and enforces byte limits without a Content-Length', async () => {
    const { call, forward } = setup();
    const preflight = await call(makeRequest('', undefined, 'OPTIONS'));
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe('*');
    expect(preflight.headers.get('access-control-allow-methods')).toBe('POST');
    expect(preflight.headers.has('access-control-allow-credentials')).toBe(false);
    expect(preflight.headers.has('set-cookie')).toBe(false);
    expect([...forward.mock.calls[0][0].headers.keys()]).toEqual(['x-source']);
    expect((await call(makeRequest('', undefined, 'GET'))).status).toBe(405);
    expect((await call(makeRequest('{}', undefined, 'POST', 'text/plain'))).status).toBe(415);
    expect((await call(makeRequest('é'.repeat(257)))).status).toBe(413);
    expect((await call(makeRequest('{'))).status).toBe(400);
    expect((await call(makeRequest('{"domain":"example.org","type":"TXT"}'))).status).toBe(400);
    expect((await handleDns(makeRequest('{}'), {})).status).toBe(503);
  });

  it('limits preflights separately and never resolves their payloads', async () => {
    const fetcher = mockResolver();
    const { call, post } = setup();
    for (let i = 0; i < 30; i++) expect((await call(makeRequest('', undefined, 'OPTIONS'))).status).toBe(204);
    expect((await call(makeRequest('', undefined, 'OPTIONS'))).status).toBe(429);
    expect(fetcher).not.toHaveBeenCalled();
    expect((await post('example.org')).status).toBe(200);
  });

  it('counts hits against the minute cap and expires long answers after five minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const fetcher = mockResolver(undefined, undefined, 86400);
    const { post } = setup();
    for (let i = 0; i < 10; i++) {
      expect((await post('example.org')).status).toBe(200);
      vi.advanceTimersByTime(4000);
    }
    expect((await post('example.org')).status).toBe(429);
    expect(fetcher).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(260001);
    expect((await post('example.org')).status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it('deduplicates equivalent concurrent names; only queries fixed NS/MX URLs and caches to the shorter TTL', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const fetcher = mockResolver(undefined, undefined, 5);
    const { post, kv } = setup();
    const [a, b] = await Promise.all([post(' Example.CO.UK. '), post('example.co.uk')]);
    const result = await a.json();
    expect(result).toMatchObject({ status: 'ok', dns: { label: 'Cloudflare' }, mail: { label: 'Google' } });
    expect(await b.json()).toEqual(result);
    expect(JSON.stringify(result)).not.toContain('aspmx');
    expect(JSON.stringify([...kv])).not.toMatch(/example|192\.0/);
    expect(await (await post('example.co.uk')).json()).toMatchObject({ cached: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const [url, options] of fetcher.mock.calls) {
      expect(url.origin + url.pathname).toBe('https://cloudflare-dns.com/dns-query');
      expect(['NS', 'MX']).toContain(url.searchParams.get('type'));
      expect(url.searchParams.get('name')).toBe('example.co.uk');
      expect(options).toMatchObject({ redirect: 'manual', credentials: 'omit', headers: { Accept: 'application/dns-json' } });
    }
    const throttled = await post('example.co.uk');
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get('retry-after')).toBe('10');
    vi.advanceTimersByTime(10_001);
    expect((await post('example.co.uk')).status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it('groups IPv6 by /64 and fails closed if the persistent budget is exhausted or inaccessible', async () => {
    const fetcher = mockResolver();
    const { post, kv } = setup();
    for (let i = 0; i < 3; i++) await post('a.com', '2001:db8::' + i);
    expect((await post('b.com', '2001:db8:0:0:123::1')).status).toBe(429);
    kv.set('budget', { day: Math.floor(Date.now() / 86400000), count: 1000, recent: [] });
    expect((await post('b.com')).status).toBe(503);
    kv.get = () => { throw new Error('unavailable'); };
    expect((await post('c.com')).status).toBe(503);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('enforces domain and global per-minute caps across sources without caching TTL zero', async () => {
    const fetcher = mockResolver(undefined, undefined, 0);
    const { post, kv } = setup();
    for (let i = 1; i <= 6; i++) expect((await post('example.org', '192.0.2.' + i)).status).toBe(200);
    expect((await post('example.org', '192.0.2.7')).status).toBe(429);
    kv.set('budget', { day: 0, count: 60, recent: Array(60).fill(Date.now()) });
    expect((await post('example.net', '192.0.2.8')).status).toBe(503);
    expect(fetcher).toHaveBeenCalledTimes(12);
  });
});

describe('DNS observations are not guesses', () => {
  it('uses workerd-compatible manual redirects and rejects every redirect without following it', async () => {
    const fetcher = vi.fn(async (_url: URL, init: RequestInit) => {
      if (init.redirect !== 'manual') throw new TypeError('Unsupported redirect mode');
      return Response.redirect('https://example.org/', 302);
    });
    vi.stubGlobal('fetch', fetcher);
    expect(await resolveSignals('example.org')).toEqual({ error: 503 });
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const [url, init] of fetcher.mock.calls) {
      expect(url.host).toBe('cloudflare-dns.com');
      expect(init.redirect).toBe('manual');
    }
  });
  it('does not substring-match or pick a winner when providers conflict', async () => {
    mockResolver(['a.ns.cloudflare.com.evil.org.'], ['5 smtp.google.com.', '10 mx.zoho.com.']);
    expect(await resolveSignals('example.org')).toMatchObject({ result: {
      dns: { state: 'unknown', label: null }, mail: { state: 'unknown', label: null },
    } });
  });
  it('distinguishes absent records, explicit Null MX and confirmed NXDOMAIN', async () => {
    mockResolver([], ['0 .']);
    expect(await resolveSignals('example.org')).toMatchObject({ result: { mail: { state: 'null_mx' } }, ttl: 0 });
    mockResolver([], []);
    expect(await resolveSignals('example.org')).toMatchObject({ result: { status: 'empty' } });
    vi.stubGlobal('fetch', async (url: URL) => Response.json({
      Status: 3, TC: false, Question: [{ name: 'example.org', type: url.searchParams.get('type') === 'MX' ? 15 : 2 }],
    }));
    expect(await resolveSignals('example.org')).toMatchObject({ result: { status: 'nxdomain' }, ttl: 0 });
  });
  it('does not attribute an alias target’s NXDOMAIN to the queried name', async () => {
    vi.stubGlobal('fetch', async (url: URL) => Response.json({
      Status: 3, TC: false, Question: [{ name: 'example.org', type: url.searchParams.get('type') === 'MX' ? 15 : 2 }],
      Answer: [{ name: 'example.org', type: 5, data: 'missing.example.net.', TTL: 600 }],
    }));
    expect(await resolveSignals('example.org')).toEqual({ error: 503 });
  });
  it('never interprets malformed or truncated packets as absent records', async () => {
    vi.stubGlobal('fetch', async (url: URL) => Response.json({
      Status: 0, TC: url.searchParams.get('type') === 'MX', Answer: {},
      Question: [{ name: 'example.org', type: url.searchParams.get('type') === 'MX' ? 15 : 2 }],
    }));
    expect(await resolveSignals('example.org')).toEqual({ error: 503 });
  });
  it('retains a good row, rejects mismatched echoes, never caches errors and surfaces timeout', async () => {
    mockResolver().mockResolvedValueOnce(Response.json({ Status: 0, TC: false, Question: [{ name: 'other.org', type: 2 }] }));
    expect(await resolveSignals('example.org')).toMatchObject({ result: { status: 'partial', dns: { state: 'unavailable' }, mail: { state: 'matched' } }, ttl: 0 });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('failed')));
    expect(await resolveSignals('example.org')).toEqual({ error: 503 });
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort());
    expect(await resolveSignals('example.org')).toEqual({ error: 504 });
  });
});
