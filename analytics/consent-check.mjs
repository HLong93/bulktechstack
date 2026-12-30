// Run with node --test analytics/consent-check.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { site } from '../billing/catalog.mjs'

const code = readFileSync(new URL('../public/clarity-consent.js', import.meta.url), 'utf8')
const here = { name: 'page_view', path: '/' }
function start({ events = [here], change = {}, privacy = {}, saved = null, previous = null, lang = 'en' } = {}) {
  const buttons = []
  const element = () => ({
    style: {}, lastElementChild: {style: {}}, append() {}, prepend() {}, replaceChildren() {},
    setAttribute() {}, querySelector() {}, scrollIntoView() {},
  })
  const document = {
    documentElement: {lang},
    currentScript: {dataset: {ga4: 'G-1234567890', clarity: 'https://www.clarity.ms/tag/test'}},
    getElementById() {}, head: element(), body: element(), cookie: '',
    createElement(tag) {
      const e = element()
      if (tag === 'button') buttons.push(e)
      return e
    }
  }
  const c = {
    document, location: {hostname: site, pathname: '/', origin: 'https://' + site, ...change},
    navigator: privacy, localStorage: {
      getItem(key) {return key === 'analytics-choice-v3' ? saved : key === 'analytics-choice-v2' ? previous : null},
      setItem(key, value) {if (key === 'analytics-choice-v3') saved = value},
    }, addEventListener() {},
    __shipsiteEvents: events, URL
  }
  c.window = c
  vm.runInNewContext(code, c)
  return {
    context: c, buttons, click(name) { buttons.find(b => b.textContent === name)?.onclick() },
    events() {
      return Array.from(c.clarity?.q || [], a => Array.from(a)).filter(([cmd]) => ['event', 'set'].includes(cmd))
    }
  }
}

test('first consent reports the visible page once and sends no previous tool activity or input', () => {
  const b = start({events: [here, {name: 'task_complete', path: '/', private: 'never send'}]})
  assert.equal(b.context.clarity, undefined)
  b.click('Allow')
  b.click('Allow')
  assert.deepEqual(b.events(), [['event','page_view'], ['set','funnel_step','page_view']])
  assert.equal(b.context.dataLayer.filter(a => a[0] === 'config').length, 1)
  assert.equal(b.context.dataLayer.filter(a => a[0] === 'event').length, 0)
})
test('when the app has not reported this page yet, leave the first view to the app', () => {
  for (const events of [[], [{name:'page_view', path:'/other'}]]) {
    const b = start({events, saved:'yes'})
    assert.equal(typeof b.context.clarity, 'function')
    assert.deepEqual(b.events(), [])
  }
})
test('skip declined or private views, previews and privacy signals', () => {
  for (const options of [
    {}, {change:{search:'?private=1'}}, {change:{hash:'#invite=private'}}, {change:{pathname:'/account'}},
    {change:{hostname:'preview.example'}}, {change:{pathname:'/unlisted/'}},
    {privacy:{globalPrivacyControl:true}}, {privacy:{doNotTrack:'1'}},
  ]) {
    const b=start(options)
    b.click(Object.keys(options).length ? 'Allow' : 'Decline')
    assert.equal(b.context.clarity, undefined)
    assert.equal(b.context.gtag, undefined)
  }
})

test('does not upgrade the old analytics choice into consent for checkout measurement', () => {
  const oldYes = start({previous:'yes'})
  assert.equal(oldYes.context.localStorage.getItem('analytics-choice-v3'), null)
  assert.equal(oldYes.context.clarity, undefined)
  oldYes.click('Allow')
  assert.equal(oldYes.context.localStorage.getItem('analytics-choice-v3'), 'yes')
  const oldNo = start({previous:'no'})
  assert.equal(oldNo.context.localStorage.getItem('analytics-choice-v3'), 'no')
  assert.equal(oldNo.context.clarity, undefined)
})

test('translated controls keep both consent choices and the revisit path', () => {
  for (const [lang, yes, no, settings] of [
    ['es', 'Permitir', 'Rechazar', 'Configurar el análisis'],
    ['de', 'Erlauben', 'Ablehnen', 'Analyseeinstellungen'],
  ]) {
    const path = `/${lang}/`
    const b = start({lang, change:{pathname:path}, events:[{...here, path}]})
    assert.deepEqual(b.buttons.map(button => button.textContent), [yes, no])
    b.click(no)
    assert.equal(b.context.clarity, undefined)
    assert.equal(b.context.gtag, undefined)
    assert.equal(b.buttons.at(-1).textContent, settings)
    b.click(settings)
    assert.deepEqual(b.buttons.slice(-2).map(button => button.textContent), [yes, no])
    b.click(yes)
    assert.deepEqual(b.events(), [['event','page_view'], ['set','funnel_step','page_view']])
  }
})

test('keep automated visits out of Clarity funnel steps', () => {
  const b = start({privacy:{webdriver:true}})
  b.click('Allow')
  assert.deepEqual(b.events(), [])
})
