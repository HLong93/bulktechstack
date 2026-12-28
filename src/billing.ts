'use client'
import {useSyncExternalStore} from 'react'

type Receipt = 'pending' | 'confirmed' | 'unknown' | 'expired' | 'refunded'
type Plan = {
  products: string[]
  grants: string[]
  access: string[]
  credits: number
  ready: boolean
  mode: string
  receiptStatus?: Receipt
}
type Billing = Plan & { phase: 'loading' | 'loaded' | 'failed', opening: boolean, returning: boolean }
const receiptKey = 'checkout.ref.v1'
const empty: Billing = {products:[], grants:[], access:[], credits:0, ready:false, mode:'setup',
  phase:'loading', opening:false, returning:false}
const isReturning = () => typeof window !== 'undefined' && new URLSearchParams(location.search).get('waffo') === 'return'
let current: Billing = {...empty, returning:isReturning()}
const listeners = new Set<() => void>()
let timer: number | undefined
let retries = 0
let inflight: Promise<Plan> | undefined

function update(patch: Partial<Billing>) {
  current = {...current, ...patch}
  for (const render of listeners) render()
}

function clearReturn() {
  const url = new URL(location.href)
  url.searchParams.delete('waffo')
  history.replaceState(history.state, '', url)
  try { sessionStorage.removeItem(receiptKey) } catch { /* No local receipt */ }
}

async function requestPlan(ref?: string | null): Promise<Plan> {
  const r = await fetch('/api/pay/plan', {
    cache: 'no-store', signal: AbortSignal.timeout(12000),
    headers: ref ? {'X-Checkout-Ref': ref} : {},
  })
  if (!r.ok) throw Error('unavailable')
  const data = await r.json()
  if (!Array.isArray(data.grants) || !Array.isArray(data.products) || !Number.isInteger(data.credits)) throw Error('invalid')
  return {...data, access: data.access ?? data.grants}
}

// All views use the same verified balance and share one polling loop.
export function readPlan(): Promise<Plan> {
  if (!inflight) {
    const returning = isReturning()
    let ref: string | null = null
    if (returning) {
      try { ref = sessionStorage.getItem(receiptKey) } catch { /* Tabs opened by the provider may be new. */ }
    }
    inflight = requestPlan(ref).then(data => {
      const status = returning
        ? data.receiptStatus ?? (data.grants.length ? 'confirmed' : 'pending')
        : undefined
      const pending = returning && status === 'pending'
      if (returning && !pending) clearReturn()
      update({...data, phase:'loaded', receiptStatus:status, returning:pending})
      return data
    }).catch(error => {
      // A transient failure must neither manufacture a demo grant nor discard a verified one.
      update({phase:'failed', ready:false, products:[], returning, receiptStatus:undefined})
      throw error
    }).finally(() => {
      inflight = undefined
      window.clearTimeout(timer)
      if (listeners.size) {
        const delay = current.returning && retries++ < 18 ? 2500 : current.phase === 'failed' || current.returning ? 30000 : 120000
        timer = window.setTimeout(refreshBilling, delay)
      }
    })
  }
  return inflight
}

export function refreshBilling() { void readPlan().catch(() => undefined) }

function resume() {
  update({opening:false})
  refreshBilling()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) {
    refreshBilling()
    window.addEventListener('focus', refreshBilling)
    window.addEventListener('pageshow', resume)
  }
  return () => {
    listeners.delete(listener)
    if (!listeners.size) {
      window.clearTimeout(timer)
      window.removeEventListener('focus', refreshBilling)
      window.removeEventListener('pageshow', resume)
    }
  }
}

export function useBilling() {
  return useSyncExternalStore(subscribe, () => current, () => empty)
}

export async function checkout(sku: string, saveDraft?: () => void) {
  if (current.opening || current.returning || !current.products.includes(sku)) return
  update({opening:true})
  let message = 'Checkout requires first-party cookies and tab storage. Enable them for this site and try again.'
  try {
    if (!navigator.cookieEnabled) throw Error('cookies')
    sessionStorage.removeItem(receiptKey)
    saveDraft?.()
    message = 'Checkout could not open. Check your access before trying again.'
    const r = await fetch('/api/pay/checkout', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({sku}),
      signal: AbortSignal.timeout(25000),
    })
    if (r.status === 409) message = 'Your access has changed. Check your purchases before continuing.'
    if (!r.ok) throw Error('unavailable')
    const {redirect, ref} = await r.json()
    const target = new URL(redirect)
    if (target.origin !== 'https://pancake.waffo.ai' || !/^[a-f0-9-]{36}$/.test(ref)) throw Error('invalid')
    // Confirm that the browser actually retained the HttpOnly purchase cookie before leaving the site.
    const check = await requestPlan(ref)
    if (check.receiptStatus !== 'pending') {
      message = 'Allow first-party cookies in this browser so your purchase can be restored.'
      throw Error('not linked')
    }
    sessionStorage.setItem(receiptKey, ref)
    window.location.assign(target.href)
  } catch {
    update({opening:false})
    refreshBilling()
    window.alert(message)
  }
}
