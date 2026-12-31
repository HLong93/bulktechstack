import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize, inspect } from '../dns.mjs'

test('validates hostnames, including IDNs, before any request', async () => {
  assert.equal(normalize(' BÜCHER.de. '), 'xn--bcher-kva.de')
  for (const name of ['https://example.org/', 'test', '127.0.0.1', '0x7f.1', '[::1]', 'foo.local', 'home.arpa', 'host.internal', 'foo.lan', 'foo.localhost', 'a..b', 'a-.com', 'user@foo.com', 'x.org:443', 'x.org?secret', 'a'.repeat(64) + '.com']) {
    assert.throws(() => normalize(name), /public hostname/)
  }
  let calls = 0
  await assert.rejects(inspect('local', () => calls++))
  assert.equal(calls, 0)
})

const answer = (type, data) => ({ type, data })
const reply = (Answer = [], Status = 0) => Response.json({ Status, Answer })

test('only Google receives the five DNS questions; results retain evidence, not arbitrary TXT', async () => {
  const calls = []
  const row = await inspect('Example.org', async (url, init) => {
    calls.push([url.origin + url.pathname, url.searchParams.get('name'), url.searchParams.get('type'), init.credentials, init.referrerPolicy, init.redirect, !!init.signal])
    if (url.searchParams.get('name').startsWith('_dmarc.')) return reply([answer(16, '"v=DMARC1; p=reject"')])
    return reply([answer(16, 'secret=value'), answer(16, '"v=spf1 " "-all"'), answer(15, '10 aspmx.l.google.com.'), answer(2, 'ns1.cloudflare.com.'), answer(5, 'a.cloudfront.net.')])
  })
  assert.deepEqual(calls.sort(), ['example.org:MX','example.org:NS','example.org:TXT','_dmarc.example.org:TXT','example.org:CNAME'].map(pair => ['https://dns.google/resolve', ...pair.split(':'), 'omit', 'no-referrer', 'error', true]).sort())
  assert.deepEqual(row, {domain:'example.org', status:'ok', mx:['10 aspmx.l.google.com.'], spf:['v=spf1 -all'], dmarc:['v=DMARC1; p=reject'], ns:['ns1.cloudflare.com.'], cname:['a.cloudfront.net.'], mail:['Google Workspace'], dns:['Cloudflare'], cdn:['Amazon CloudFront'], errors:[]})
})

test('does not infer CDN from NS, suffix lookalikes or unrelated TXT', async () => {
  const row = await inspect('example.org', () => reply([answer(2, 'ns.cloudflare.com.'), answer(5, 'notcloudfront.net.'), answer(15, '0 .'), answer(16, 'v=spf10 bad')]))
  assert.deepEqual([row.cdn, row.mail, row.spf], [[], [], []])
  assert.deepEqual(row.mx, ['0 .'])
})

test('NODATA, NXDOMAIN, partial and complete failures are distinct', async () => {
  assert.equal((await inspect('example.org', () => reply())).status, 'ok')
  assert.equal((await inspect('example.org', () => reply([], 3))).status, 'nxdomain')
  const partial = await inspect('example.org', url => url.searchParams.get('type') === 'MX' ? reply([], 2) : reply())
  assert.equal(partial.status, 'partial')
  assert.deepEqual(partial.errors, ['mx:DNS_2'])
  for (const [response, reason] of [[() => new Response('', {status:429}), 'HTTP_429'], [() => Response.json({}), 'INVALID_RESPONSE'], [() => {throw new DOMException('late','TimeoutError')}, 'TIMEOUT'], [() => {throw new Error('private')}, 'NETWORK']]) {
    const row = await inspect('example.org', response)
    assert.equal(row.status, 'error')
    assert.equal(row.errors.length, 5)
    assert.ok(row.errors.every(s => s.endsWith(':' + reason)))
  }
})
