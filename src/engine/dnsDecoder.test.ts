import { afterEach, describe, expect, it, vi } from 'vitest';
import { decoderDomain, EXAMPLES, exampleChecks, lookupDomain, SOURCES, type Check } from './decoderLookup';
import { decodeDns, displayRecord, exportReport, GROUPS } from './dnsDecoder';
import { getGlobalDohInFlightCount, getResolverHealthSnapshot, resetDohEngineState } from './domainSignals';

const domain = 'example.com';
const time = '2026-12-30T01:00:00Z';
function checks(mx: string[] = [], txt: string[] = [], dmarc: string[] = []): Check[] {
  return SOURCES.map((source, i) => {
    const values = [mx, txt, dmarc][i];
    return { source, status: values.length ? 'ok' : 'nodata', observedAt: time, resolver: 'dns.google',
      answers: values.map(raw => ({ raw, ttl: 45 })) };
  });
}

describe('registrable domain only', () => {
  it.each([
    [' EXAMPLE.CO.UK. ', 'example.co.uk'], ['lee+sales@mx.example.co.uk', 'example.co.uk'],
    ['https://shop.eu.example.co.uk:443/cart?ref=demo#part', 'example.co.uk'],
    ['http://sub.client.github.io/path', 'client.github.io'], ['bücher.co.uk', 'xn--bcher-kva.co.uk'],
  ])('normalizes %s', (input, expected) => expect(decoderDomain(input)?.domain).toBe(expected));
  it('shows both spellings for Unicode hosts', () => {
    expect(decoderDomain('https://www.BÜCHER.de/')).toEqual({ domain: 'xn--bcher-kva.de', display: 'bücher.de' });
  });
  it.each(['', 'simple', 'me@localhost', 'host.local', 'a.internal', 'test.home.arpa', 'foo.onion', 'co.uk', 'github.io',
    'example.unknown', '192.168.1.1', 'http://169.254.169.254/latest/', '127.1', '0x7f000001', '2130706433', '[::1]',
    'https://[::1]/', 'https://user:pass@example.com/', 'https://@example.com', 'https://%65xample.com',
    'https:///example.com', 'https://example.com:0', 'https://example.com:65536', 'ftp://example.com', 'javascript:alert(1)', 'a@b@example.com',
    'a..b@example.com', 'a.com,b.com', 'a.com\nb.com', 'a.com\t', '<b>example.com</b>', 'bad_name.com',
    '-bad.com', 'example..com', `${'a'.repeat(64)}.net`, `https://example.com/${'x'.repeat(2048)}`,
  ])('rejects unsafe or ambiguous input: %s', input => expect(decoderDomain(input)).toBeNull());
});

describe('DNS evidence and export', () => {
  it('keeps one ID per answer, reuses CRM references and joins only chunks within the same TXT RR', () => {
    const report = decodeDns(domain, checks(['20 mx.example.net.', '10 aspmx.l.google.com.'], [
      '"v=spf1 include:_spf." "salesforce.com -all"', 'fastly-domain-delegation-demo', 'unrelated',
      'google-site-verification=secret', 'include:mailgun.org',
    ], ['v=DMARC1; p=none; rua=mailto:secret@example.com']));
    expect(report.records).toHaveLength(8);
    expect(report.records[0].priority).toBe(10);
    expect(report.records[2].parts).toEqual(['v=spf1 include:_spf.', 'salesforce.com -all']);
    expect(report.findings.filter(f => f.rule === 'Salesforce').map(f => [f.group, ...f.recordIds])).toEqual([
      ['Email', 'E3'], ['CRM & Verification', 'E3'],
    ]);
    expect(new Set(report.findings.map(f => f.group))).toEqual(new Set(GROUPS));
    expect(report.findings).toContainEqual(expect.objectContaining({ rule: 'Fastly', group: 'CDN & Hosting' }));
    expect(report.findings).toContainEqual(expect.objectContaining({ rule: 'DMARC', meaning: expect.stringContaining('Monitor only') }));
    expect(report.findings.some(f => /Google Workspace/.test(f.rule))).toBe(true);
    expect(report.findings.some(f => /Mailgun/.test(f.rule))).toBe(false);
    const { records } = JSON.parse(exportReport(report, 'JSON'));
    expect(records[0]).toMatchObject({ id: 'E1', priority: 10, ttl: 45 });
    expect(records[2]).toMatchObject({ redacted: false, parts: report.records[2].parts, raw: report.records[2].raw });
  });
  it('references CRM mail routes without duplicating evidence or exposing verification suffixes', () => {
    const report = decodeDns(domain, checks(['10 mail.salesforce.com.'], ['vercel-domain-verification-secret=private']));
    expect(report.findings.filter(f => f.rule === 'Salesforce').map(f => [f.group, ...f.recordIds])).toEqual([
      ['Email', 'E1'], ['CRM & Verification', 'E1'],
    ]);
    expect(report.findings.at(-1)).toMatchObject({ rule: 'Vercel', matchedText: 'vercel-domain-verification' });
    expect(exportReport(report, 'JSON')).not.toMatch(/secret|private/);
    expect(exportReport(report, 'Markdown')).not.toMatch(/secret|private/);
  });
  it('hides tenant IDs on both sides of the equals sign in findings and default exports', () => {
    const report = decodeDns(domain, checks([], [
      'anthropic-domain-verification-tenant123=hidden', 'cursor-domain-verification-tenant456=hidden',
      'pardot987654=hidden', 'tenant789-verification=hidden',
    ]));
    expect(report.findings.map(f => f.matchedText)).toEqual(['anthropic-domain-verification', 'cursor-domain-verification', 'pardot']);
    for (const format of ['Markdown', 'JSON'] as const) {
      expect(exportReport(report, format)).not.toMatch(/tenant|987654|hidden/);
      expect(exportReport(report, format, true)).toContain('tenant123=hidden');
    }
  });
  it('does not infer vendors from substrings, negative or unreachable includes, split RRs or unrelated TXT', () => {
    const report = decodeDns(domain, checks(['1 notaspmx.l.google.com.'], [
      'v=spf1 -include:_spf.salesforce.com include:sendgrid.net.evil.com include:_spf. -all include:mailgun.org',
      'salesforce.com', 'something-google-site-verification=token', 'comment=include:sendgrid.net', 'random text with google.com',
    ], ['v=DMARC1; sp=reject; p=none; p=reject']));
    expect(report.findings.map(f => f.rule)).toEqual(['Mail exchange', 'SPF', 'DMARC']);
    expect(report.findings.at(-1)?.meaning).toBe('No unambiguous policy.');
  });
  it('distinguishes Null MX and conflicting policies from missing records', () => {
    const report = decodeDns(domain, checks(['0 .'], ['v=spf1 -all', 'v=spf1 ?all'], ['v=DMARC1; p=none', 'v=DMARC1; p=reject']));
    expect(report.records).toHaveLength(5);
    expect(report.warnings).toHaveLength(2);
    expect(report.findings[0]).toMatchObject({ rule: 'Null MX', meaning: 'Domain declares no inbound mail.' });
    expect(report.findings.filter(f => f.rule === 'DMARC').every(f => f.matchedText === 'v=DMARC1')).toBe(true);
  });
  it('redacts parts and raw values independently of local reveal, and safely fences explicit cleartext', () => {
    const report = decodeDns(domain, checks([], ['"google-site-verification=super" "secret"', 'private-secret\n```\n# headline', 'fastly-domain-delegation-secret'], ['v=DMARC1; p=reject; rua=mailto:secret@example.com']));
    expect(displayRecord(report.records[0], true)).toContain('secret');
    for (const format of ['Markdown', 'JSON'] as const) {
      expect(exportReport(report, format)).not.toContain('secret');
      expect(exportReport(report, format, true)).toContain('secret');
    }
    expect(exportReport(report, 'Markdown', true)).toContain('\n````\n');
    expect(JSON.parse(exportReport(report, 'JSON')).records.every((r: {redacted: boolean}) => r.redacted)).toBe(true);
  });
  it('keeps negative answers, unknowns and partial failure distinct', () => {
    const rows = checks();
    expect(decodeDns(domain, rows).status).toBe('empty');
    rows[2].status = 'nxdomain';
    expect(decodeDns(domain, rows).status).toBe('empty');
    rows[0].status = 'nxdomain';
    expect(decodeDns(domain, rows).status).toBe('partial');
    rows[1].status = 'nxdomain';
    expect(decodeDns(domain, rows).status).toBe('not-found');
    for (const c of rows) c.status = 'unavailable';
    expect(decodeDns(domain, rows).status).toBe('failed');
    rows[0].status = 'nodata';
    expect(decodeDns(domain, rows).checks[1].count).toBeNull();
  });
  it('uses three saved corporate captures, never sample network calls', () => {
    expect(EXAMPLES.map(item => item.host)).toEqual(['stripe.com', 'linear.app', 'figma.com']);
    for (const item of EXAMPLES) {
      const report = decodeDns(item.host, exampleChecks(item), true);
      expect(report.sample).toBe(true);
      expect(report.status).toBe('complete');
      expect(report.records.some(r => r.kind === 'SPF')).toBe(true);
    }
  });
});

describe('three-check DoH transport', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); resetDohEngineState(); });
  it('never fetches the input host; restricts queries, answers and retries to their expected scope', async () => {
    const calls: string[] = [];
    const transport = vi.fn(async (url: string, init: RequestInit) => {
      const { origin, searchParams } = new URL(url);
      expect(['https://dns.google', 'https://cloudflare-dns.com']).toContain(origin);
      expect(init).toMatchObject({ credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store' });
      const name = searchParams.get('name')!;
      const type = searchParams.get('type')!;
      calls.push(`${name} ${type}`);
      if (name.startsWith('_dmarc') && calls.length <= 4) return Response.json({ Status: 2 });
      return Response.json({ Status: 0, Answer: [{ type: 16, TTL: 0, name, data: 'test' }, { type: 16, name: 'other.com', data: 'wrong' }] });
    });
    vi.stubGlobal('fetch', transport);
    const signal = new AbortController().signal;
    await expect(lookupDomain('user@example.com', signal, vi.fn())).rejects.toThrow();
    expect(transport).not.toHaveBeenCalled();
    const progress = vi.fn();
    const result = await lookupDomain(domain, signal, progress);
    expect(progress).toHaveBeenCalledTimes(3);
    expect(calls.sort()).toEqual(['_dmarc.example.com TXT', '_dmarc.example.com TXT', 'example.com MX', 'example.com TXT']);
    expect(result[0].answers).toEqual([]);
    expect(result[1].answers).toEqual([{ raw: 'test', ttl: 0 }]);
    expect(result[2].status).toBe('unavailable');
    const retried = await lookupDomain(domain, signal, progress, result);
    expect(calls).toHaveLength(5);
    expect(calls.at(-1)).toBe('_dmarc.example.com TXT');
    expect(retried[1]).toBe(result[1]);
    expect(retried[2].status).toBe('ok');
  });
  it('reports Retry-After, with no automatic retry on 429', async () => {
    const start = Date.now();
    const transport = vi.fn(async () => new Response(null, { status: 429, headers: { 'Retry-After': '180' } }));
    vi.stubGlobal('fetch', transport);
    const rows = await lookupDomain(domain, new AbortController().signal, vi.fn());
    expect(transport).toHaveBeenCalledTimes(3);
    expect(rows.every(c => c.error === 'http_429' && c.retryAt! >= start + 180000)).toBe(true);
  });
  it('preserves an HTTP-date cooldown even when a concurrent request succeeds later', async () => {
    const retryDate = new Date(Date.now() + 200_000).toUTCString();
    const transport = vi.fn(async (url: string) => {
      if (url.includes('type=MX')) return new Response(null, { status: 429, headers: { 'Retry-After': retryDate } });
      return Response.json({ Status: 0 });
    });
    vi.stubGlobal('fetch', transport);
    const signal = new AbortController().signal;
    const rows = await lookupDomain(domain, signal, vi.fn());
    expect(rows[0].retryAt).toBeGreaterThanOrEqual(Date.parse(retryDate));
    expect(getResolverHealthSnapshot()['dns.google'].openUntilMs).toBeGreaterThanOrEqual(Date.parse(retryDate));
    await lookupDomain(domain, signal, vi.fn(), rows);
    expect(transport).toHaveBeenCalledTimes(4);
    expect(new URL(transport.mock.calls[3][0]).hostname).toBe('cloudflare-dns.com');
  });
  it('keeps successes on a partial timeout and stops after one retry within 10 seconds', async () => {
    vi.useFakeTimers();
    const transport = vi.fn(async (url: string, init: RequestInit) => {
      if (!url.includes('_dmarc.')) return Response.json({ Status: 0 });
      return new Promise<Response>((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)));
    });
    vi.stubGlobal('fetch', transport);
    const progress = vi.fn();
    const work = lookupDomain(domain, new AbortController().signal, progress);
    await vi.advanceTimersByTimeAsync(2000);
    expect(progress).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(7600);
    const rows = await work;
    expect(rows[2]).toMatchObject({ error: 'timeout', status: 'unavailable' });
    expect(transport).toHaveBeenCalledTimes(4);
    expect(getGlobalDohInFlightCount()).toBe(0);
    const report = decodeDns(domain, rows);
    expect(JSON.parse(exportReport(report, 'JSON'))).toMatchObject({ status: 'partial', warnings: ['_dmarc TXT unknown: timeout.'] });
    expect(exportReport(report, 'Markdown')).toContain('_dmarc TXT: unavailable (unknown');
  });
  it('avoids network requests when the browser reports it is offline', async () => {
    const transport = vi.fn();
    vi.stubGlobal('fetch', transport);
    vi.stubGlobal('navigator', { onLine: false });
    const rows = await lookupDomain(domain, new AbortController().signal, vi.fn());
    expect(rows.every(c => c.status === 'unavailable' && c.error === 'offline')).toBe(true);
    expect(transport).not.toHaveBeenCalled();
  });
  it('does not emit stale results after cancellation', async () => {
    const controller = new AbortController();
    controller.abort();
    const progress = vi.fn();
    await expect(lookupDomain(domain, controller.signal, progress)).rejects.toMatchObject({ name: 'AbortError' });
    expect(progress).not.toHaveBeenCalled();
  });
});
