// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { renderBulk } from './render';
import { mount } from './client';
import { rows, sample } from './rows';

const hosts = Array.from({ length: 11 }, (_, i) => `host${i}.example.org`);
afterEach(() => vi.unstubAllGlobals());
function setup() {
  const request = vi.fn(async () => ({ ok: true, json: async () => ({ Status: 0 }) }));
  vi.stubGlobal('fetch', request);
  document.body.innerHTML = renderBulk('mx', '');
  mount();
  const input = document.querySelector('textarea')!;
  function edit(value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
  function submit(value: string) {
    edit(value);
    document.querySelector('form')!.requestSubmit();
  }
  return { request, edit, submit };
}
it('never queries on load, sample, editing or an invalid batch', () => {
  const { request, submit } = setup();
  document.querySelector<HTMLButtonElement>('button[type=button]')!.click();
  expect(document.querySelector('caption')!.textContent).toContain('Sample');
  for (const value of ['', hosts.join('\n'), 'example.org\nlocalhost', '127.0.0.1', 'example.org\nhttps://example.org']) submit(value);
  expect(document.querySelector('output')!.textContent).toContain('Line 2');
  expect(request).not.toHaveBeenCalled();
});
it.each([1, 10])('normalizes duplicates and preserves %i distinct hosts', async n => {
  const { request, submit } = setup();
  submit(['HOST0.EXAMPLE.ORG.', '', ...hosts.slice(0, n)].join('\n'));
  await vi.waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(n));
  expect(request).toHaveBeenCalledTimes(n * 5);
});
it('does not queue another host or restore stale results after editing', async () => {
  const { request, submit, edit } = setup();
  submit('example.org\na.example.org');
  document.querySelector('form')!.requestSubmit();
  edit('other.org');
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(request).toHaveBeenCalledTimes(5);
  expect(document.querySelector('tbody')!.children).toHaveLength(0);
});
it('keeps tied MX targets and distinguishes mixed and standalone null MX', () => {
  const r = sample[0];
  expect(rows('mx', [{ ...r, mx: ['0 .'] }])[0]).toContain('Null MX');
  const result = rows('mx', [{ ...r, mx: ['10 b.', '2 a.', '2 c.', '0 .'] }]);
  expect(result.map(row => row[2])).toEqual(['.', 'a.', 'c.', 'b.']);
  expect(result[0].at(-1)).toContain('Review');
});
it('distinguishes multiple, absent and unavailable policy evidence', () => {
  const r = { ...sample[0], spf: ['v=spf1 a', 'v=spf1 mx'], dmarc: [] };
  expect(rows('policy', [r])[0].join(' ')).toMatch(/v=spf1 a.*v=spf1 mx.*No matching record returned.*Multiple records/s);
  expect(rows('policy', [{ ...r, status: 'partial', errors: ['dmarc:HTTP_429'] }])[0][2]).toBe('Unavailable');
  expect(rows('all', [{ ...r, status: 'nxdomain' }])[0].at(-1)).toBe('Host not found');
});
it('groups complete NS sets independently of order, excluding failures and empty sets', () => {
  const r = { ...sample[0], ns: ['a.', 'B.'] };
  const result = rows('ns', [r, { ...r, ns: ['b', 'a'] }, { ...r, ns: [] }, { ...r, errors: ['ns:TIMEOUT'], status: 'partial' }]);
  expect(result.map(row => row.at(-1)?.includes('2 domains'))).toEqual([true, true, false, false]);
});
