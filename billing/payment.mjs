import {validTarget} from './checkout-target.mjs'
import {account,identity} from './account.mjs'
import { Buffer } from 'node:buffer'
import {WaffoPancake, verifyWebhook} from '@waffo/pancake-ts'
import {site, prices, landing} from './catalog.mjs'
import {syncOrderEvents} from './order-events.mjs'

const reply = (value, status=200, headers={}) => Response.json(value,{status,
  headers:{'cache-control':'private, no-store','x-robots-tag':'noindex',...headers}})
const error = (reason,status=400) => reply({error:reason},status)
const cents = x => /^\d{1,7}(\.\d{1,2})?$/.test(String(x)) ? Math.round(Number(x)*100) : -1
const digest = async s => Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex')
const randomHex = () => crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','')
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CODE_RE = /^BTS-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/
const RECOVERY_COOLDOWN_MS = 60_000
const MAX_RECOVERY_ROWS_PER_OWNER = 5
const CREATE_RECOVERY_SQL = "CREATE TABLE IF NOT EXISTS purchase_recovery (ref TEXT PRIMARY KEY, scope TEXT NOT NULL, owner TEXT NOT NULL, email TEXT NOT NULL, token_hash TEXT UNIQUE, code_hash TEXT UNIQUE, sent_at INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)"
const CREATE_RECOVERY_IDX_SQL = "CREATE INDEX IF NOT EXISTS purchase_recovery_owner ON purchase_recovery(scope, owner)"
const ordersForOwners = count => {
  const placeholders = Array(count).fill('?').join(',')
  return `SELECT i.ref,i.owner,i.sku,MAX(e.expires) AS until_ms,(SELECT COUNT(*) FROM waffo_uses u WHERE u.ref=i.ref) AS used FROM waffo_intents i JOIN waffo_entries e ON i.ref=e.ref AND i.scope=e.scope WHERE i.scope=? AND i.owner IN (${placeholders}) AND e.kind='order.completed' AND e.expires>? AND NOT EXISTS(SELECT 1 FROM waffo_entries r WHERE r.ref=i.ref AND r.kind='refund.succeeded') GROUP BY i.ref`
}
const guestCookieHeader = token => '__Host-waffo='+token+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=34560000'
const normalizeEmail = value => {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim().toLowerCase()
  return trimmed
}
const validEmail = email => email.length <= 254 && EMAIL_RE.test(email)

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] ?? ch
  ))
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function guestHmac(owner, secret, scope) {
  const enc = new TextEncoder()
  const keyMaterial = await crypto.subtle.digest('SHA-256', enc.encode('bts-guest-v1|' + scope + '|' + secret))
  const key = await crypto.subtle.importKey('raw', keyMaterial, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(owner))
  return Buffer.from(sig).toString('hex')
}

async function signGuestOwner(owner, secret, scope) {
  return 'g1.' + owner + '.' + await guestHmac(owner, secret, scope)
}

async function verifyGuestCookie(cookieHeader, secret, scope) {
  if (!cookieHeader) return null
  const match = cookieHeader.match(/(?:^|;\s*)__Host-waffo=([^;]+)(?:;|$)/)
  if (!match) return null
  const raw = match[1]
  const signedMatch = raw.match(/^g1\.([0-9a-f]{64})\.([0-9a-f]{64})$/)
  if (signedMatch) {
    if (!secret) return null
    const expected = await guestHmac(signedMatch[1], secret, scope)
    if (!timingSafeHexEqual(expected, signedMatch[2])) return null
    return { owner: signedMatch[1], cookie: raw, signed: true }
  }
  if (/^[0-9a-f]{64}$/.test(raw)) {
    return { owner: await digest(raw), cookie: raw, signed: false }
  }
  return null
}

function makeRecoveryCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  let raw = ''
  for (let i = 0; i < 12; i++) raw += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length]
  return 'BTS-' + raw.slice(0, 4) + '-' + raw.slice(4, 8) + '-' + raw.slice(8, 12)
}

async function ensureRecoveryTable(db) {
  await db.prepare(CREATE_RECOVERY_SQL).bind().run()
  await db.prepare(CREATE_RECOVERY_IDX_SQL).bind().run()
}

async function loadGrants(db, scope, owners) {
  if (!owners.length) return []
  return (await db.prepare(ordersForOwners(owners.length)).bind(scope, ...owners, Date.now()).all()).results
}

async function manualRecoveryRef(scope, owner) {
  return 'rec_' + await digest(scope + '|' + owner)
}

async function issueRecovery(db, scope, owner, email, ref, env, sendFetch = fetch) {
  await ensureRecoveryTable(db)
  const token = randomHex()
  const code = makeRecoveryCode()
  const tokenHash = await digest(token)
  const codeHash = await digest(code)
  const now = Date.now()
  const isManual = !ref
  const recordRef = ref || await manualRecoveryRef(scope, owner)
  if (isManual) {
    await db.prepare(
      "DELETE FROM purchase_recovery WHERE scope=? AND owner=? AND ref LIKE 'rec_%' AND ref!=?"
    ).bind(scope, owner, recordRef).run()
    await db.prepare(
      'INSERT INTO purchase_recovery(ref,scope,owner,email,token_hash,code_hash,sent_at,created_at) VALUES(?,?,?,?,?,?,0,?) ' +
      'ON CONFLICT(ref) DO UPDATE SET email=excluded.email, token_hash=excluded.token_hash, code_hash=excluded.code_hash, sent_at=0, created_at=excluded.created_at'
    ).bind(recordRef, scope, owner, email, tokenHash, codeHash, now).run()
    await db.prepare(
      'DELETE FROM purchase_recovery WHERE scope=? AND owner=? AND ref!=? AND ref NOT IN (' +
      'SELECT ref FROM purchase_recovery WHERE scope=? AND owner=? ORDER BY CASE WHEN ref=? THEN 1 ELSE 0 END DESC, CASE WHEN sent_at > created_at THEN sent_at ELSE created_at END DESC, created_at DESC LIMIT ?)'
    ).bind(scope, owner, recordRef, scope, owner, recordRef, MAX_RECOVERY_ROWS_PER_OWNER).run()
  } else {
    const updated = await db.prepare(
      'UPDATE purchase_recovery SET token_hash=?, code_hash=?, email=?, sent_at=0 WHERE ref=? AND scope=? AND owner=?'
    ).bind(tokenHash, codeHash, email, recordRef, scope, owner).run()
    if (!updated?.meta?.changes) {
      await db.prepare(
        'INSERT OR REPLACE INTO purchase_recovery(ref,scope,owner,email,token_hash,code_hash,sent_at,created_at) VALUES(?,?,?,?,?,?,0,?)'
      ).bind(recordRef, scope, owner, email, tokenHash, codeHash, now).run()
    }
  }

  const restoreUrl = `https://${site}/pricing/#claim=${token}`
  const lines = [
    'Your BulkTechStack CSV Pack recovery link',
    '',
    'Thank you for purchasing the one-time $29 CSV Pack (5 x 250 unique domains, no expiration).',
    '',
    `Restore in any browser: ${restoreUrl}`,
    `Or enter recovery code on /pricing/: ${code}`,
    '',
    'Privacy note: your CRM CSV files and account columns always stay in your browser and are never uploaded to our servers.',
    'Keep this email safe — anyone with the link or code can restore your remaining CSV Pack credits.',
  ]
  const subject = 'Your BulkTechStack CSV Pack Recovery Link & Code'
  const text = lines.join('\n')
  const html = `<div style="font-family:'IBM Plex Sans',system-ui,-apple-system,sans-serif;line-height:1.55;color:#111317;max-width:600px">${lines.map(line => line ? `<p style="margin:0 0 10px">${escapeHtml(line)}</p>` : '').join('')}</div>`
  const from = typeof env?.EMAIL_FROM === 'string' && env.EMAIL_FROM.trim()
    ? env.EMAIL_FROM.trim()
    : 'BulkTechStack <reports@bulktechstack.com>'

  let emailed = false
  if (typeof env?.RESEND_API_KEY === 'string' && env.RESEND_API_KEY.trim()) {
    try {
      const res = await sendFetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [email], subject, text, html }),
        signal: AbortSignal.timeout(8000),
      })
      emailed = res.ok
    } catch { /* Never fail checkout/webhook/recovery issuance on transient email error. */ }
  } else if (typeof env?.EMAIL?.send === 'function') {
    try {
      await env.EMAIL.send({ from, to: email, subject, text, html })
      emailed = true
    } catch { /* Best-effort delivery. */ }
  }
  if (emailed) {
    await db.prepare(
      'UPDATE purchase_recovery SET sent_at=? WHERE ref=? AND scope=? AND owner=?'
    ).bind(Math.max(now, Date.now()), recordRef, scope, owner).run()
  }
  return { emailed, code }
}

async function handleNotice(req,db,scope,config,env,sendFetch){
  const raw=await req.text()
  if(raw.length>65536) return error('too_large',413)
  let e
  try {
    e=verifyWebhook(raw,req.headers.get('X-Waffo-Signature'),{environment:config.mode})
  }catch{return error('invalid_signature',401)}
  if(e.mode!==config.mode || e.storeId!==config.store) return error('wrong_store',403)
  const d=e.data, refund=e.eventType==='refund.succeeded'
  if(!refund && e.eventType!=='order.completed')return reply({ignored:true})
  if(!d?.orderMerchantExternalId || !d.orderId || !d.paymentId || !e.eventId) return error('missing_order')
  const order=await db.prepare('SELECT * FROM waffo_intents WHERE ref=? AND scope=?').bind(d.orderMerchantExternalId,scope).first()
  if(!order) return error('unmatched_order',409)
  if(order.provider_order && order.provider_order!==d.orderId) return error('order_mismatch',409)
  const date=Date.parse(e.timestamp)
  if(!Number.isFinite(date))return error('bad_time')
  if(refund){
    if(d.refundStatus!=='succeeded')return error('unconfirmed_refund')
  }else{
    if(d.orderStatus!=='completed'||d.paymentStatus!=='succeeded'||e.eventId!==d.paymentId||
       d.currency!=='USD'||(d.productMetadata?.sku!==order.sku && !(site==='audiobpmcalculator.com' && !d.productMetadata?.sku && d.productName==='LoopBatch Pro'))||
       (d.productMetadata?.site && d.productMetadata.site!==site)||d.orderMetadata?.product!==order.product||
       d.orderMetadata?.site!==site||d.orderMetadata?.sku!==order.sku||
       cents(d.listPrice?.subtotal??d.subtotal)!==order.cents||
       cents(d.chargedAmount)!==order.cents+cents(d.listPrice?.taxAmount??d.taxAmount??0)||
       cents(d.listPrice?.taxAmount??d.taxAmount??0)<0) return error('payment_mismatch',422)
  }
  const expires=order.sku==='weekend'?date+72*3600*1000:253402300799000
  // The durable event itself grants access. A refund arriving before the sale remains terminal.
  const results=await db.batch([
    db.prepare('UPDATE waffo_intents SET provider_order=? WHERE ref=? AND (provider_order IS NULL OR provider_order=?)').bind(d.orderId,order.ref,d.orderId),
    db.prepare('INSERT INTO waffo_entries SELECT scope,?,?,ref,?,?,? FROM waffo_intents WHERE ref=? AND provider_order=? ON CONFLICT(scope,kind,event) DO NOTHING').bind(e.eventType,e.eventId,d.paymentId,date,expires,order.ref,d.orderId)
  ])
  if(!results[0].meta.changes)return error('conflict',409)
  // Mirror the committed ledger. Notification retries are safe and can also repair a missing event.
  await syncOrderEvents(db,scope,config.mode,order.ref)
  if (!refund) {
    try {
      await ensureRecoveryTable(db)
      const pending = await db.prepare(
        'SELECT email FROM purchase_recovery WHERE ref=? AND scope=? AND sent_at=0'
      ).bind(order.ref, scope).first()
      if (pending?.email && validEmail(pending.email)) {
        await issueRecovery(db, scope, order.owner, pending.email, order.ref, env, sendFetch)
      }
    } catch { /* Never withhold fulfillment acknowledgement if optional recovery email fails. */ }
  }
  return reply({received:true})
}

export async function payment(req,env,onSession,sendFetch=fetch){
 try{
  const url=new URL(req.url), route=url.pathname.replace(/\/+$/,'').split('/').pop()
  const db=env.DB, config=JSON.parse(env.WAFFO_CHECKOUT||'{}')
  const production=url.hostname===site
  const scope=[site,config.mode,config.store].join('|')
  const installed=db && url.protocol==='https:' && url.origin===config.origin &&
    (production ? config.mode==='prod':config.mode==='test') && config.store && config.merchant
  const catalog=Object.keys(prices).filter(k=>/^PROD_[A-Za-z0-9_-]+$/.test(config.products?.[k]||''))
  if(['account','privacy','login','logout'].includes(route)){
    if(!installed || url.pathname!=='/api/pay/'+route)return error('setup',503)
    return await account(req,db,route)
  }
  if(route==='webhook'){
    if(req.method!=='POST')return error('method',405)
    if(!installed)return error('setup',503)
    return await handleNotice(req,db,scope,config,env,sendFetch)
  }
  if(!['status','plan','checkout','use','recovery','claim'].includes(route))return error('not_found',404)
  if(req.method!==(['status','plan'].includes(route)?'GET':'POST'))return error('method',405)
  if(req.method==='POST' && (req.headers.get('Origin')!==url.origin || !req.headers.get('content-type')?.startsWith('application/json')))return error('origin',403)
  const bound=!!(installed && env.WAFFO_PRIVATE_KEY)
  const enabled=bound && config.webhookVerified===true && config.open===true && catalog.length>0
  const user=installed?await identity(req,db):null
  const guest=(installed && bound)?await verifyGuestCookie(req.headers.get('cookie'),env.WAFFO_PRIVATE_KEY,scope):null
  const owners=[...new Set([user?.owner,guest?.owner].filter(Boolean))]
  const grants=installed?await loadGrants(db,scope,owners):[]
  const active=[...new Set(grants.map(g=>g.sku))]
  const credits=grants.filter(g=>g.sku==='csv').reduce((sum,g)=>sum+5-g.used,0)
  if(req.method==='GET'){
    const products=enabled?catalog:[]
    if(route==='status' && installed)await syncOrderEvents(db,scope,config.mode)
    const receipt=req.headers.get('X-Checkout-Ref')
    let receiptStatus
    if(receipt && installed && owners.length && /^[a-f0-9-]{36}$/.test(receipt)){
      const placeholders = Array(owners.length).fill('?').join(',')
      const row=await db.prepare(`SELECT i.ref,
        EXISTS(SELECT 1 FROM waffo_entries e WHERE e.ref=i.ref AND e.kind='refund.succeeded') AS refunded,
        EXISTS(SELECT 1 FROM waffo_entries e WHERE e.ref=i.ref AND e.kind='order.completed') AS paid
        FROM waffo_intents i WHERE i.ref=? AND i.owner IN (${placeholders}) AND i.scope=?`).bind(receipt,...owners,scope).first()
      receiptStatus=!row?'unknown':row.refunded?'refunded':
        grants.some(g=>g.ref===receipt)?'confirmed':row.paid?'expired':'pending'
    } else if (receipt && installed && /^[a-f0-9-]{36}$/.test(receipt)) {
      receiptStatus='unknown'
    }
    return reply({account:user?{label:user.label,confirmation:user.confirmation}:null,guest:!user && !!guest && active.length>0,receiptStatus,ready:enabled,keysBound:bound,mode:installed?config.mode:'setup',project:env.SHIPSITE_PROJECT_ID,
      provider:installed?'waffo':undefined,
      products,grants:active,credits,active:!!active.length,plan:active[0]||'free'})
  }
  if(!installed)return error('not_ready',503)
  let body
  try{body=await req.json()}catch{return error('invalid_json')}
  if(route==='use'){
    if(site!=='bulktechstack.com'||!owners.length||!/^[a-f0-9-]{36}$/.test(body?.action))return error('invalid_use')
    const placeholders = Array(owners.length).fill('?').join(',')
    const prior=await db.prepare(`SELECT 1 FROM waffo_uses u JOIN waffo_intents i ON i.ref=u.ref WHERE i.owner IN (${placeholders}) AND i.scope=? AND u.action=?`).bind(...owners,scope,body.action).first()
    if(prior)return reply({used:true})
    const result=await db.prepare("INSERT INTO waffo_uses SELECT ref,? FROM ("+ordersForOwners(owners.length)+") WHERE sku='csv' AND used<5 LIMIT 1").bind(body.action,scope,...owners,Date.now()).run()
    return result.meta.changes?reply({used:true}):error('no_credit',409)
  }
  if(route==='recovery'){
    if(!bound)return error('not_ready',503)
    if(user)return error('guest_only',403)
    if(!guest?.owner)return error('no_active_pack',403)
    const guestGrants=grants.filter(g=>g.owner===guest.owner)
    if(!guestGrants.length)return error('no_active_pack',403)
    const email=normalizeEmail(body?.email)
    if(!email || !validEmail(email))return error('invalid_email',400)
    await ensureRecoveryTable(db)
    const manualRef=await manualRecoveryRef(scope,guest.owner)
    const recent=await db.prepare(
      'SELECT MAX(sent_at) AS last_sent, MAX(CASE WHEN ref=? THEN created_at ELSE 0 END) AS last_manual FROM purchase_recovery WHERE scope=? AND owner=?'
    ).bind(manualRef,scope,guest.owner).first()
    const lastActivity=Math.max(Number(recent?.last_sent||0),Number(recent?.last_manual||0))
    const now=Date.now()
    if(lastActivity>0 && now-lastActivity<RECOVERY_COOLDOWN_MS){
      const elapsed=Math.max(0,now-lastActivity)
      const retryAfter=Math.min(Math.ceil(RECOVERY_COOLDOWN_MS/1000),Math.max(1,Math.ceil((RECOVERY_COOLDOWN_MS-elapsed)/1000)))
      return reply({error:'rate_limited',retryAfter},429,{'Retry-After':String(retryAfter)})
    }
    const {emailed,code}=await issueRecovery(db,scope,guest.owner,email,null,env,sendFetch)
    return reply({ok:true,emailed,code})
  }
  if(route==='claim'){
    if(!bound)return error('not_ready',503)
    const rawToken=typeof body?.token==='string'?body.token.trim().toLowerCase():''
    const rawCode=typeof body?.code==='string'?body.code.trim().toUpperCase():''
    let lookupHash='', column=''
    if(/^[a-f0-9]{64}$/.test(rawToken)){
      lookupHash=await digest(rawToken)
      column='token_hash'
    }else if(CODE_RE.test(rawCode)){
      lookupHash=await digest(rawCode)
      column='code_hash'
    }else{
      return error('invalid_claim',400)
    }
    await ensureRecoveryTable(db)
    const rec=await db.prepare(`SELECT owner FROM purchase_recovery WHERE scope=? AND ${column}=?`).bind(scope,lookupHash).first()
    if(!rec?.owner)return error('invalid_claim',404)
    const claimedGrants=await loadGrants(db,scope,[rec.owner])
    if(!claimedGrants.length)return error('no_active_pack',404)
    const claimedActive=[...new Set(claimedGrants.map(g=>g.sku))]
    const claimedCredits=claimedGrants.filter(g=>g.sku==='csv').reduce((sum,g)=>sum+5-g.used,0)
    const signedCookie=await signGuestOwner(rec.owner,env.WAFFO_PRIVATE_KEY,scope)
    return reply({ok:true,grants:claimedActive,credits:claimedCredits},200,{'Set-Cookie':guestCookieHeader(signedCookie)})
  }
  const hasConfirmation = body?.confirmation !== undefined
  if(user){
    if(body?.confirmation!==user.confirmation)return error('account_changed',409)
  }else if(hasConfirmation){
    return error('sign_in_required',401)
  }
  const sku=body?.sku
  if(!enabled || !catalog.includes(sku))return error('not_ready',503)
  if(active.includes(sku)&&sku!=='csv')return error('already_owned',409)
  let optionalEmail=''
  if(!user && body?.email!==undefined && body?.email!==null && body?.email!==''){
    optionalEmail=normalizeEmail(body.email)
    if(!validEmail(optionalEmail))return error('invalid_email',400)
  }
  let checkoutOwner, guestCookie=null
  if(user){
    checkoutOwner=user.owner
  }else if(guest?.signed){
    checkoutOwner=guest.owner
    guestCookie=guest.cookie
  }else{
    checkoutOwner=randomHex()
    guestCookie=await signGuestOwner(checkoutOwner,env.WAFFO_PRIVATE_KEY,scope)
  }
  const product=config.products[sku],ref=crypto.randomUUID()
  await db.prepare('INSERT INTO waffo_intents(ref,scope,owner,sku,product,cents,created) VALUES(?,?,?,?,?,?,?)').bind(ref,scope,checkoutOwner,sku,product,prices[sku],Date.now()).run()
  if(optionalEmail){
    try {
      await ensureRecoveryTable(db)
      await db.prepare(
        'INSERT OR REPLACE INTO purchase_recovery(ref,scope,owner,email,token_hash,code_hash,sent_at,created_at) VALUES(?,?,?,?,NULL,NULL,0,?)'
      ).bind(ref,scope,checkoutOwner,optionalEmail,Date.now()).run()
    } catch { /* Optional recovery email registration must never block checkout. */ }
  }
  const client=new WaffoPancake({merchantId:config.merchant,privateKey:env.WAFFO_PRIVATE_KEY,environment:config.mode})
  const response=await client.checkout.createSession({productId:product,currency:'USD',
    successUrl:url.origin+landing+'?waffo=return',allowPromotionCodes:false,
    orderMerchantExternalId:ref,metadata:{site,sku,product}})
  const target=new URL(response.checkoutUrl)
  if(!validTarget(target))return error('invalid_checkout',502)
  const headers=guestCookie?{'Set-Cookie':guestCookieHeader(guestCookie)}:{}
  const result=reply(user?{redirect:target.href,ref}:{redirect:target.href,ref,mode:'guest'},200,headers)
  // Optional server audit only. Do not count JSON issuance as provider navigation.
  try { onSession?.(ref,result.status===303 && result.headers.get('Location')===target.href) } catch {}
  return result
 }catch{return error('temporarily_unavailable',503)}
}
