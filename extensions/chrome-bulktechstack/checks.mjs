import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'

const read = path => readFileSync(new URL(`dist/${path}`, import.meta.url))
const html = () => new JSDOM(read('popup.html')).window.document

test('packaged MV3 has only activeTab and Google DoH; icons, modules and license ship locally', async () => {
  const manifest = JSON.parse(read('manifest.json'))
  assert.equal(manifest.manifest_version, 3)
  assert.ok(manifest.description.length <= 132)
  assert.match(manifest.content_security_policy.extension_pages, /connect-src https:\/\/dns\.google;/)
  assert.deepEqual(manifest.permissions, ['activeTab'])
  assert.deepEqual(manifest.host_permissions, ['https://dns.google/*'])
  assert.equal(manifest.action.default_popup, 'popup.html')
  for (const key of ['background','content_scripts','optional_permissions','externally_connectable']) assert.ok(!(key in manifest))
  for (const size of [16,32,48,128]) {
    const png = read(manifest.icons[size])
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.equal(png.readUInt32BE(16), size)
    assert.equal(png.readUInt32BE(20), size)
  }
  assert.match(String(read('LICENSE-dns.txt')), /MIT License/)
  assert.deepEqual(read('dns.mjs'), readFileSync(new URL('../../packages/cli/dns.mjs', import.meta.url)))
  assert.deepEqual([...html().querySelectorAll('script')].map(s => s.getAttribute('src')), ['main.mjs'])
  assert.match(String(read('main.mjs')), /mount/)
})

async function open(url, lookup) {
  const { mount } = await import('./dist/popup.mjs')
  const doc = html()
  await mount(doc, { query: async options => {
    assert.deepEqual(options, { active:true, currentWindow:true })
    return [{url}]
  } }, lookup)
  return doc
}

test('unsupported tabs and local names never leave the browser', async () => {
  for (const url of [undefined,'chrome://settings/', 'file:///abc', 'http://localhost/', 'https://192.168.1.2/', 'https://foo.internal/']) {
    const doc = await open(url, assert.fail)
    assert.equal(doc.querySelector('button').disabled, true)
    assert.match(doc.querySelector('[role=status]').textContent, /public/)
  }
})

test('waits for consent, sends exact hostname only, renders untrusted evidence as text, supports retry', async () => {
  const calls = []
  const doc = await open('https://Sub.Example.org:8443/secret?account=abc#private', async domain => {
    calls.push(domain)
    return {status:'partial', mx:[], mail:[], ns:['ns.example.org.'], dns:[], spf:['v=spf1 <img src=x>'], dmarc:[], cdn:[], cname:[], errors:['mx:TIMEOUT']}
  })
  const button = doc.querySelector('button')
  assert.deepEqual(calls, [])
  assert.match(doc.body.textContent, /sub.example.org/)
  assert.doesNotMatch(doc.body.textContent, /secret|account=|8443/)
  assert.equal(doc.querySelector('a').href, 'https://bulktechstack.com/')
  assert.match(doc.querySelector('a').rel, /noreferrer/)
  button.click()
  assert.equal(button.disabled, true)
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(calls, ['sub.example.org'])
  assert.match(doc.body.textContent, /TIMEOUT/)
  assert.match(doc.body.textContent, /Not found/)
  assert.match(doc.body.textContent, /<img src=x>/)
  assert.equal(doc.querySelector('dd img'), null)
  assert.equal(button.disabled, false)
  button.click()
  assert.equal(calls.length, 2)
})

test('shows provider and source evidence together; NXDOMAIN clears stale rows', async () => {
  const results = [
    {status:'ok', mx:[], mail:[], ns:['ns.cloudflare.com.'], dns:['Cloudflare'], spf:[], dmarc:[], cdn:['Fastly'], cname:['edge.fastly.net.'], errors:[]},
    {status:'nxdomain'},
  ]
  const doc = await open('https://example.org', async () => results.shift())
  const click = async () => {
    doc.querySelector('button').click()
    await new Promise(resolve => setImmediate(resolve))
  }
  await click()
  assert.match(doc.querySelector('dl').textContent, /Cloudflarens.cloudflare.com./)
  assert.match(doc.querySelector('dl').textContent, /Fastlyedge.fastly.net./)
  await click()
  assert.match(doc.querySelector('[role=status]').textContent, /Hostname not found/)
  assert.equal(doc.querySelector('dl').textContent, '')
})

test('network errors leave a usable retry button, not empty evidence', async () => {
  const doc = await open('https://example.org', async () => { throw new Error('private') })
  doc.querySelector('button').click()
  await new Promise(resolve => setImmediate(resolve))
  assert.match(doc.querySelector('[role=status]').textContent, /failed/)
  assert.doesNotMatch(doc.body.textContent, /private/)
  assert.equal(doc.querySelector('button').disabled, false)
})
