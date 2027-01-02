// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { mount } from './client';
import { bulkLinks, renderBulk } from './render';
import { bulkPages } from './routes';

const domain = 'example.org';
type Zone = Record<string, string[] | number>;
afterEach(() => vi.unstubAllGlobals());
function open(view: 'dmarc' | 'spf' | 'agency', zone: Zone = {}) {
  const request = vi.fn(async (url: URL) => {
    const answers = zone[url.searchParams.get('name')!];
    const type = url.searchParams.get('type')!;
    const code = { TXT: 16, NS: 2, MX: 15, CNAME: 5 }[type];
    return { ok: true, json: async () => typeof answers === 'number' ? { Status: answers } : {
      Status: 0, Answer: (answers ?? []).map(data => ({ type: code, data })),
    } };
  });
  vi.stubGlobal('fetch', request);
  document.body.innerHTML = renderBulk(view, '');
  mount();
  const input = document.querySelector('textarea')!;
  function edit(value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
  function submit(value = domain) {
    edit(value);
    document.querySelector('form')!.requestSubmit();
  }
  async function results() {
    await vi.waitFor(() => expect(document.querySelector('output')!.textContent).toMatch(/^Checked /));
    return [...document.querySelectorAll('tbody tr')].map(row => [...row.querySelectorAll('td')].map(td => td.textContent));
  }
  return { request, submit, edit, results };
}

it.each([['dmarc', '/bulk-dmarc-checker/'], ['spf', '/bulk-spf-lookup/'], ['agency', '/agency-tech-stack-audit/']] as const)('publishes %s with consent-only checks and local samples', (view, path) => {
  expect(bulkPages[view]?.path).toBe(path);
  expect(bulkLinks).toContain(`href="${path}"`);
  const { request, submit } = open(view);
  expect(document.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe('https://bulktechstack.com' + path);
  expect(document.querySelector('a[href="/pricing/#csv-pack"]')?.textContent).toContain('$29');
  document.querySelector<HTMLButtonElement>('button[type=button]')!.click();
  expect(document.querySelector('caption')?.textContent).toContain('Sample');
  submit('localhost');
  submit(Array.from({ length: 11 }, (_, i) => `${i}.example.org`).join('\n'));
  expect(request).not.toHaveBeenCalled();
});

it.each(['dmarc', 'spf', 'policy'] as const)('links %s guide to /bulk-dkim-checker/', view => {
  expect(renderBulk(view, '')).toContain('href="/bulk-dkim-checker/"');
});

it('compares exact DMARC tags, not sp, without following report destinations', async () => {
  const { request, results, submit } = open('dmarc', {
    '_dmarc.example.org': ['"v=DMARC1; p=no" "ne; sp=reject; rua=mailto:a@example.org,mailto:b@example.org"'],
    '_dmarc.b.org': ['v=DMARC1; P = quarantine'], '_dmarc.c.org': ['v=DMARC1; p=reject'],
    '_dmarc.d.org': ['v=DMARC1; p=none; p=reject'], '_dmarc.e.org': ['v=DMARC1; p=none', 'v=DMARC1; p=reject'],
    '_dmarc.f.org': 2, '_dmarc.g.org': 3, '_dmarc.h.org': ['v=DMARC1; sp=reject; rua=<img src=x>'],
  });
  submit('example.org\nb.org\nc.org\nd.org\ne.org\nf.org\ng.org\nh.org');
  const rows = await results();
  expect(rows.slice(0, 3).map(r => r[1])).toEqual(['p=none', 'p=quarantine', 'p=reject']);
  expect(rows[0][2]).toContain('mailto:b@example.org');
  expect(rows[1][2]).toContain('Not listed');
  expect(rows.slice(3).map(r => r.at(-1))).toEqual(['Review tags', 'Multiple records', 'Unavailable', 'No exact record', 'Review tags']);
  expect(document.querySelector('tbody img')).toBeNull();
  expect(request).toHaveBeenCalledTimes(8);
});

it('counts repeated includes, redirects and nested terms, not TXT requests or unreachable terms', async () => {
  const { request, results, submit } = open('spf', {
    [domain]: ['v=spf1 include:_spf.example.org include:_spf.example.org redirect=last.org'],
    '_spf.example.org': ['v=spf1 a mx ip4:192.0.2.0/24 ~all include:skip.org'],
    'last.org': ['v=spf1 include:child.org -all redirect=skip.org'], 'child.org': ['v=spf1 exists:x.org -all'],
  });
  submit();
  expect((await results())[0].slice(1, 3)).toEqual(['9/10', '1']);
  expect(request.mock.calls.map(([url]) => url.searchParams.get('name'))).toEqual([domain, '_spf.example.org', 'last.org', 'child.org']);
});
it.each([9, 10, 11])('distinguishes %i DNS terms and caps recursion', async n => {
  const zone: Zone = {};
  for (let i = 0; i < 15; i++) zone[`h${i}.org`] = [i === n ? 'v=spf1 -all' : `v=spf1 include:h${i + 1}.org -all`];
  const { submit, results, request } = open('spf', zone);
  submit('h0.org');
  expect((await results())[0].slice(1)).toEqual([n > 10 ? '11+/10' : `${n}/10`, String(n), n === 11 ? 'Over budget if reached' : n === 10 ? 'At limit' : 'Below limit']);
  expect(request).toHaveBeenCalledTimes(Math.min(n + 1, 11));
});
it('does not give a clean budget to cyclic, dynamic, invalid or missing policies', async () => {
  const { request, results, submit } = open('spf', {
    'a.org': ['v=spf1 include:A.org.'], 'b.org': ['v=spf1 redirect=%{d}.org'], 'c.org': ['v=spf1 include:localhost'],
    'd.org': ['v=spf1 include:none.org'], 'e.org': ['v=spf1 a', 'v=spf1 mx'], 'f.org': 2, 'g.org': 3,
  });
  submit('a.org\nb.org\nc.org\nd.org\ne.org\nf.org\ng.org');
  expect((await results()).map(r => r.at(-1))).toEqual(['Loop', 'Unresolved target', 'Unresolved target', 'Missing target SPF', 'Multiple records', 'Unavailable', 'No SPF']);
  expect(request).toHaveBeenCalledTimes(8);
});
it('counts a redirect last and distinguishes nested includes from query terms', async () => {
  const { request, submit, results } = open('spf', {
    [domain]: ['v=spf1 redirect=last.org include:a.org ip6:2001:db8::/32 exp=explain.org'],
    'a.org': ['v=spf1 ?include:b.org -all'], 'b.org': ['v=spf1 ptr mx/24 -all'],
    'last.org': ['v=spf1 ip4:192.0.2.0/24 -all'],
  });
  submit();
  expect((await results())[0]).toEqual([domain, '5/10', '2', 'Below limit']);
  expect(request.mock.calls.map(([url]) => url.searchParams.get('name'))).toEqual([domain, 'a.org', 'b.org', 'last.org']);
});
it('shows malformed rua as inert evidence, without silently treating it as a working inbox', async () => {
  const { submit, results } = open('dmarc', { '_dmarc.example.org': ['v=DMARC1; p=reject; rua=<img src=x>'] });
  submit();
  expect((await results())[0]).toEqual([domain, 'p=reject', '<img src=x>', 'Review rua']);
  expect(document.querySelector('tbody img')).toBeNull();
});
it('stops nested work after editing', async () => {
  const { submit, request, edit } = open('spf', { [domain]: ['v=spf1 include:b.org'] });
  submit();
  edit('c.org');
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(request).toHaveBeenCalledTimes(1);
  expect(document.querySelector('tbody')!.children).toHaveLength(0);
});
it('previews ten agency rows with provider hints and preserves the CSV Studio path', async () => {
  const { submit, results } = open('agency', { [domain]: ['10 aspmx.l.google.com.', 'alice.ns.cloudflare.com.'], '1.org': 2 });
  submit([domain, 'EXAMPLE.ORG.', ...Array.from({ length: 9 }, (_, i) => `${i + 1}.org`)].join('\n'));
  const rows = await results();
  expect(rows).toHaveLength(10);
  expect(rows[0]).toContain('Google Workspace');
  expect(rows[0]).toContain('Cloudflare');
  expect(rows[1]).toContain('Unavailable');
  expect(document.querySelector('a[href="/csv-tech-stack-checker/"]')).not.toBeNull();
  expect(document.querySelector('main')!.textContent).toContain('account_id');
});
