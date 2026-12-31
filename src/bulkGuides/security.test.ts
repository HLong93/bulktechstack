// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from './client';
import { bulkLinks, renderBulk } from './render';
import { bulkPages } from './routes';

type Page = 'dkim' | 'caa' | 'headers';
const host = 'example.org';
const codes: Record<string, number> = { TXT: 16, CAA: 257, DS: 43, DNSKEY: 48 };
function answer(type: string, ...records: string[]) {
  return { Status: 0, AD: true, Answer: records.map(data => ({ name: host + '.', type: codes[type], data })) };
}
function open(view: Page, replies: Record<string, unknown> = {}) {
  const request = vi.fn(async (url: URL, _options: RequestInit) => {
    const key = `${url.searchParams.get('type')} ${url.searchParams.get('name')}`;
    const data = replies[key] ?? { Status: 0 };
    if (data instanceof Error) throw data;
    return { ok: true, json: async () => data };
  });
  vi.stubGlobal('fetch', request);
  document.body.innerHTML = renderBulk(view, '');
  mount();
  const input = document.querySelector('textarea')!;
  function edit(value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
  function submit(value = host) {
    edit(value);
    document.querySelector('form')!.requestSubmit();
  }
  async function results() {
    await vi.waitFor(() => expect(document.querySelector('form output')?.textContent).toMatch(/^Checked /));
    return [...document.querySelectorAll<HTMLTableRowElement>('tbody tr')].map(row => [...row.cells].map(cell => cell.textContent));
  }
  return { request, edit, submit, results };
}
afterEach(() => vi.unstubAllGlobals());

it.each([['dkim', '/bulk-dkim-checker/'], ['caa', '/bulk-caa-dnssec-checker/'], ['headers', '/bulk-security-headers-guide/']] as const)('links %s statically and keeps samples and invalid lists offline', (view, path) => {
  expect(bulkPages[view]?.path).toBe(path);
  expect(bulkLinks).toContain(`href="${path}"`);
  const { request, submit } = open(view);
  expect(document.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe('https://bulktechstack.com' + path);
  expect(document.querySelector('a[href="/pricing/#csv-pack"]')?.textContent).toContain('$29');
  expect(document.querySelector('a[href="/csv-tech-stack-checker/"]')).not.toBeNull();
  document.querySelector<HTMLButtonElement>('button[type=button]')!.click();
  expect(document.querySelector('caption')?.textContent).toContain('Sample');
  submit('example.org\nhttps://private.org/path');
  submit(Array.from({ length: 11 }, (_, i) => `${i}.org`).join('\n'));
  expect(request).not.toHaveBeenCalled();
});

it('queries only seven common selectors and distinguishes split TXT, alias, revoked, duplicate and failed answers', async () => {
  const txt = (...records: string[]) => answer('TXT', ...records);
  const { request, submit, results } = open('dkim', {
    'TXT google._domainkey.example.org': txt('"v=DKIM1; k=rsa; p=QU" "JD"'),
    'TXT selector1._domainkey.example.org': { Status: 0, Answer: [{ type: 5, data: 'alias.example.net.' }, { type: 16, data: 'k=ed25519; p=QUJD' }] },
    'TXT selector2._domainkey.example.org': txt('v=DKIM1; p='),
    'TXT k1._domainkey.example.org': txt('v=spf1 -all'),
    'TXT s1._domainkey.example.org': txt('p=QUJD', 'p=REVG'),
    'TXT s2._domainkey.example.org': { Status: 2 },
    'TXT resend._domainkey.example.org': txt('v=DKIM1; p=<img src=x>'),
  });
  submit('EXAMPLE.org.\nexample.org\nb.org');
  const rows = await results();
  expect(rows).toHaveLength(14);
  expect(rows.slice(0, 7).map(r => r[1])).toEqual(['google', 'selector1', 'selector2', 'k1', 's1', 's2', 'resend']);
  expect(rows.slice(0, 7).map(r => r.at(-1))).toEqual(['Key published', 'Key published', 'Revoked', 'No key found', 'Multiple records', 'Unavailable', 'Review tags']);
  expect(rows[0]).toContain('rsa');
  expect(rows[1]).toContain('ed25519');
  expect(request).toHaveBeenCalledTimes(14);
  for (const [url, options] of request.mock.calls) {
    expect(url.origin + url.pathname).toBe('https://dns.google/resolve');
    expect(url.searchParams.get('type')).toBe('TXT');
    expect(options).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store' });
  }
  expect(document.querySelector('tbody img')).toBeNull();
});

it('does not mistake malformed tags, NXDOMAIN, or unavailable records for keys', async () => {
  const { submit, results } = open('dkim', {
    'TXT google._domainkey.example.org': answer('TXT', 'v=DKIM1; p=QUJD; p='),
    'TXT selector1._domainkey.example.org': answer('TXT', 'v=DKIM1; k=rsa'),
    'TXT selector2._domainkey.example.org': { Status: 3 },
    'TXT k1._domainkey.example.org': new Error('network'),
    'TXT s1._domainkey.example.org': { Status: 0, TC: true },
  });
  submit();
  expect((await results()).slice(0, 5).map(r => r.at(-1))).toEqual(['Review tags', 'Review tags', 'No key found', 'Unavailable', 'Unavailable']);
});

it('keeps wildcard restrictions separate and requires authenticated DS and DNSKEY at the exact apex', async () => {
  const { request, submit, results } = open('caa', {
    'CAA example.org': answer('CAA', '0 issue "ca.example; accounturi=https://ca.example/a"', '0 issuewild ";"', '0 iodef "mailto:a@example.org"'),
    'DS example.org': answer('DS', '1234 13 2 abcd'), 'DNSKEY example.org': answer('DNSKEY', '257 3 13 QUJD'),
    'CAA b.org': { Status: 2 }, 'DS b.org': { Status: 2 },
    'DS c.org': { Status: 0, AD: true, Answer: [{ name: 'c.org.', type: 43, data: '1234 13 2 abcd' }] },
    'DNSKEY c.org': { Status: 0, AD: false, Answer: [{ name: 'c.org.', type: 48, data: '257 3 13 QUJD' }] },
    'DS d.org': answer('DS', '1234 13 2 abcd'), 'DNSKEY d.org': answer('DNSKEY', '257 3 13 QUJD'),
  });
  submit('example.org\nb.org\nc.org\nd.org');
  const rows = await results();
  expect(rows[0].join(' ')).toContain('issue ca.example; accounturi=');
  expect(rows[0].join(' ')).toContain('issuewild — deny all');
  expect(rows[0].at(-1)).toBe('Enabled · authenticated');
  expect(rows[1][1]).toBe('Unavailable');
  expect(rows[1].at(-1)).toBe('Unavailable');
  expect(rows[2][1]).toBe('No exact CAA');
  expect(rows[2].at(-1)).toBe('Not authenticated');
  expect(rows[3].at(-1)).toBe('No DS observed');
  expect(request).toHaveBeenCalledTimes(12);
  expect(request.mock.calls.map(([url]) => url.searchParams.get('type')).slice(0, 3)).toEqual(['CAA', 'DS', 'DNSKEY']);
});

it('reads generic CAA wire data, retains undecodable evidence and flags a broken delegation', async () => {
  const { submit, results } = open('caa', {
    'CAA example.org': answer('CAA', '\\# 17 0005697373756563612e6578616d706c65', '\\# 5 00'),
    'DS example.org': answer('DS', '1234 13 2 abcd'),
  });
  submit();
  const [row] = await results();
  expect(row[1]).toContain('issue ca.example');
  expect(row[1]).toContain('Review: \\# 5 00');
  expect(row.at(-1)).toBe('DS without DNSKEY');
});

it('keeps CAA text inert and distinguishes a missing host from a failed lookup', async () => {
  const { submit, results } = open('caa', {
    'CAA example.org': answer('CAA', '128 future "<img src=x>"'),
    'DS example.org': { Status: 0, Answer: 'invalid' }, 'DNSKEY b.org': { Status: 3 },
  });
  submit('example.org\nb.org');
  const rows = await results();
  expect(rows[0][1]).toContain('128 future');
  expect(rows[0].at(-1)).toBe('Unavailable');
  expect(rows[1].at(-1)).toBe('Host not found');
  expect(document.querySelector('tbody img')).toBeNull();
});

it('stops stale selector work before starting another host', async () => {
  const { request, submit, edit } = open('dkim');
  submit('example.org\nb.org');
  edit('c.org');
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(request.mock.calls.length).toBeLessThanOrEqual(7);
  expect(document.querySelector('tbody')!.children).toHaveLength(0);
});

it('keeps the manual header checklist independent of the ten-domain DNS preview', async () => {
  const { request, submit, results } = open('headers');
  const checks = document.querySelectorAll<HTMLInputElement>('fieldset input[type=checkbox]');
  expect(checks).toHaveLength(3);
  checks[0].click();
  expect(document.querySelector('fieldset output')?.textContent).toContain('1 of 3');
  expect(document.querySelector('fieldset')?.textContent).toContain('Content-Security-Policy-Report-Only');
  expect(request).not.toHaveBeenCalled();
  submit(Array.from({ length: 10 }, (_, i) => `${i}.org`).join('\n'));
  expect(await results()).toHaveLength(10);
  expect(request).toHaveBeenCalledTimes(50);
  expect(request.mock.calls.every(([url]) => url.hostname === 'dns.google')).toBe(true);
});
