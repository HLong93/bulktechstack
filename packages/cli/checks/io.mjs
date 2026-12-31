import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { domains, formatCsv, run } from '../io.mjs'

const blank = domain => ({ domain, status:'ok', mx:[], ns:[], cname:[], spf:[], dmarc:[], mail:[], dns:[], cdn:[], errors:[] })

test('TXT, CSV, BOM, quotes and newlines preserve the first occurrence of each domain', () => {
  assert.deepEqual(domains('\ufeffExample.org.\r\n\nexample.org\nB.de', '.txt'), ['example.org', 'b.de'])
  assert.deepEqual(domains('\ufeffCompany,DOMAIN\r\n"A, B\n""Team""",EXAMPLE.org\r\n', '.csv'), ['example.org'])
  assert.deepEqual(domains('a.org\n"b.org"', '.csv'), ['a.org','b.org'])
})

test('ambiguous, broken, empty and oversized lists fail closed before sending data', async () => {
  for (const input of ['name,email\na,b.org', 'domain,domain\na.org,b.org', 'domain\n"a.org', 'domain\na.org"', 'domain\n"a.org"x', 'domain,other\na.org', 'domain\n', 'domain,other\n,b.org']) {
    assert.throws(() => domains(input, '.csv'))
  }
  assert.throws(() => domains(Array.from({length:251}, (_, i) => `a${i}.com`).join('\n'), '.txt'), /250/)
  let sent = false
  await assert.rejects(run(['list.txt'], () => 'a.org\na@b.com', () => { sent = true }), /row 2/)
  assert.equal(sent, false)
})

test('CSV fixes column order and neutralizes formulas without changing JSON', () => {
  const row = { ...blank('a.org'), ns:['  =cmd'], spf:['v=spf1 "a,b"', 'v=spf1 -all'] }
  assert.equal(formatCsv([row]), `domain,status,mx,ns,cname,spf,dmarc,mail,dns,cdn,errors\r\n"a.org","ok","","'  =cmd","","v=spf1 ""a,b"" | v=spf1 -all","","","","",""\r\n`)
  assert.equal(row.ns[0], '  =cmd')
})

test('machine output is ordered and resolver failures are not silently successful', async () => {
  const list = () => 'domain\nb.org\na.org'
  const result = await run(['--format','json','list.CSV'], list, async d => ({ ...blank(d), status:'partial', errors:['mx:TIMEOUT'] }))
  assert.equal(result.code, 2)
  assert.deepEqual(JSON.parse(result.output).map(r => r.domain), ['b.org','a.org'])
  assert.equal((await run(['list.csv'], list, blank)).code, 0)
  for (const args of [[], ['name.xlsx'], ['--format','xml','a.csv'], ['a.csv','b.csv'], ['--bogus']]) await assert.rejects(run(args, list, blank))
})

test('bin prints help to stdout and usage failures only to stderr', () => {
  const bin = fileURLToPath(new URL('../cli.mjs', import.meta.url))
  const exec = (...args) => spawnSync(process.execPath, [bin, ...args], { encoding:'utf8' })
  assert.match(exec('--help').stdout, /--format/)
  const bad = exec('absent.csv')
  assert.equal(bad.status, 1)
  assert.equal(bad.stdout, '')
  assert.match(bad.stderr, /read/)
})
