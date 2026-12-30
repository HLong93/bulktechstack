import { createHmac } from 'node:crypto';
import { parse } from 'tldts';
import { normalizeRoot, type CheckResult } from '../src/embed/contract';
import { resolveSignals } from './dnsResolver';

interface Coordinator {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(request: Request): Promise<Response> };
}
export interface DnsEnv { DNS_CHECK?: Coordinator }

function reply(status: number, data?: CheckResult, retryAfter?: number): Response {
  const headers = new Headers({
    'Cache-Control': 'no-store', 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST',
    'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Expose-Headers': 'Retry-After',
  });
  if (status === 405) headers.set('Allow', 'POST, OPTIONS');
  if (retryAfter) headers.set('Retry-After', String(retryAfter));
  return new Response(status === 204 ? null : JSON.stringify(data ?? { error: status }), { status, headers });
}

// Forward neither credentials nor untrusted forwarding headers to the coordinator.
export async function handleDns(request: Request, env: DnsEnv): Promise<Response> {
  const { method } = request;
  if (method !== 'POST' && method !== 'OPTIONS') return reply(405);
  if (new URL(request.url).search) return reply(400);
  const source = request.headers.get('CF-Connecting-IP');
  if (!env.DNS_CHECK || !source) return reply(503);
  const headers = { 'X-Source': source };
  let body: Uint8Array<ArrayBuffer> | undefined;
  if (method === 'POST') {
    if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return reply(415);
    if (Number(request.headers.get('Content-Length')) > 512) return reply(413);
    const reader = request.body?.getReader();
    if (!reader) return reply(400);
    const buffer = new Uint8Array(512);
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (length + value.length > buffer.length) {
          void reader.cancel();
          return reply(413);
        }
        buffer.set(value, length);
        length += value.length;
      }
    } catch { return reply(400); }
    body = buffer.slice(0, length);
  }
  try {
    const stub = env.DNS_CHECK.get(env.DNS_CHECK.idFromName('widget-v1'));
    return await stub.fetch(new Request('https://dns-check.internal/', { method, headers, body }));
  } catch { return reply(503); }
}

function network(source: string): string {
  if (!source.includes(':')) return source;
  const [head, tail = ''] = source.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  return [...left, ...Array(8 - left.length - right.length).fill('0'), ...right]
    .slice(0, 4).map(part => parseInt(part, 16).toString(16)).join(':');
}

interface Budget { day: number; count: number; recent: number[] }
interface State {
  storage: { kv: { get(key: string): Budget | undefined; put(key: string, value: Budget): void } };
}

// A single SQLite-backed Durable Object serializes the spend check across PoPs.
// Only aggregate timestamps/counts persist. In-flight, cached and network keys are volatile.
export class DnsCheck {
  private readonly cache = new Map<string, { expires: number; data: CheckResult }>();
  private readonly pending = new Map<string, ReturnType<typeof resolveSignals>>();
  private readonly windows = new Map<string, number[]>();
  private salt = crypto.getRandomValues(new Uint8Array(32));
  private rotated = Date.now();
  private swept = Date.now();
  constructor(private readonly state: State) {}

  private limit(key: string, now: number, perMinute: number, burst?: number): number {
    const hits = (this.windows.get(key) ?? []).filter(time => now - time < 60_000);
    if (hits.length >= perMinute) return Math.ceil((hits[0] + 60_000 - now) / 1000);
    if (burst && hits.length >= burst && hits.at(-burst)! + 10_000 > now) {
      return Math.ceil((hits.at(-burst)! + 10_000 - now) / 1000);
    }
    if (!hits.length && this.windows.size >= 8192) return 60;
    this.windows.set(key, [...hits, now]);
    return 0;
  }

  private reserve(now: number): boolean {
    const day = Math.floor(now / 86_400_000);
    const kv = this.state.storage.kv;
    const previous = kv.get('budget');
    const recent = previous?.recent.filter(time => now - time < 60_000) ?? [];
    const count = previous?.day === day ? previous.count : 0;
    if (count >= 1000 || recent.length >= 60) return false;
    kv.put('budget', { day, count: count + 1, recent: [...recent, now] });
    return true;
  }

  async fetch(request: Request): Promise<Response> {
    const now = Date.now();
    if (now - this.swept >= 10_000) {
      for (const [key, hits] of this.windows) if (hits.at(-1)! <= now - 60_000) this.windows.delete(key);
      for (const [key, item] of this.cache) if (item.expires <= now) this.cache.delete(key);
      this.swept = now;
    }
    if (now - this.rotated >= 540_000) {
      this.salt = crypto.getRandomValues(new Uint8Array(32));
      this.rotated = now;
    }
    const source = network(request.headers.get('X-Source')!);
    const key = createHmac('sha256', this.salt).update(source).digest('hex');
    const preflight = request.method === 'OPTIONS';
    const wait = preflight ? this.limit('pre:' + key, now, 30) : this.limit(key, now, 10, 3);
    if (wait) return reply(429, undefined, wait);
    if (preflight) return reply(204);
    let input: unknown;
    try { input = await request.json(); } catch { return reply(400); }
    if (!input || typeof input !== 'object' || !('domain' in input) || Object.keys(input).length !== 1) return reply(400);
    const domain = normalizeRoot(input.domain);
    if (!domain) return reply(422);
    const parts = parse(domain, { allowPrivateDomains: true });
    if (!parts.isIcann || parts.domain !== domain || parts.isPrivate) return reply(422);
    const cached = this.cache.get(domain);
    if (cached && cached.expires > now) return reply(200, { ...cached.data, cached: true });
    let pending = this.pending.get(domain);
    if (!pending) {
      const delay = this.limit('domain:' + domain, now, 6);
      if (delay) return reply(429, undefined, delay);
      if (!this.reserve(now)) return reply(503);
      pending = resolveSignals(domain).then(answer => {
        if ('result' in answer && answer.ttl > 0) {
          this.cache.set(domain, { expires: now + answer.ttl * 1000, data: answer.result });
        }
        return answer;
      }).finally(() => this.pending.delete(domain));
      this.pending.set(domain, pending);
    }
    const answer = await pending;
    return 'error' in answer ? reply(answer.error) : reply(200, answer.result);
  }
}
