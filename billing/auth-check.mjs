import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash, createSign, generateKeyPairSync} from 'node:crypto'
import {generateKeyPair,SignJWT,exportPKCS8} from 'jose'
import {WaffoPancake} from '@waffo/pancake-ts'
import {payment} from './payment.mjs'
import {verify,client} from './account.mjs'
import {site,prices} from './catalog.mjs'
import {render} from './sign-in.mjs'
import {runInNewContext} from 'node:vm'

function makeDb() {
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
  const makeStmt=(q,a=[])=>({
    first:()=>sql.prepare(q).get(...a),
    all:()=>({results:sql.prepare(q).all(...a)}),
    run:()=>({meta:sql.prepare(q).run(...a)}),
  })
  const db={
    prepare(q){
      return {
        run:()=>({meta:sql.prepare(q).run()}),
        bind:(...a)=>makeStmt(q,a),
      }
    },
    async batch(stmts){
      return stmts.map(s=>s.run())
    },
  }
  return {sql,db}
}

test('Google signature, audience, issuer, expiry, challenge and stable subject',async()=>{
 const {publicKey,privateKey}=await generateKeyPair('RS256')
 async function check(extra={}){
   const iat=Math.floor(Date.now()/1000)
   const jwt=await new SignJWT({sub:'123',iat,exp:iat+300,iss:'https://accounts.google.com',aud:client,nonce:'one',...extra})
    .setProtectedHeader({alg:'RS256'}).sign(privateKey)
   return verify(jwt,'one',publicKey)
 }
 const a=await check()
 assert.equal(a.owner,(await check({email:'other@example.org'})).owner)
 assert.notEqual(a.owner,(await check({sub:'456'})).owner)
 for(const bad of [{aud:'other'},{iss:'other'},{exp:1},{nonce:'other'},{azp:'other'}])await assert.rejects(check(bad))
})

test('account submits the original checkout with optional, current consent only', async()=>{
  const html=render({site,prices,sku:'csv',route:'account',nonce:'mock',landing:'/'})
  const script=html.match(/<script nonce="mock">([\s\S]*?)<\/script>/)[1]
  for(const [choice,privacy,flags,consent] of [
    ['yes',{}, {},'1'], ['no',{},{}], [null,{},{}], ['yes',{globalPrivacyControl:true},{}],
    ['yes',{doNotTrack:'YES'},{}], ['yes',{webdriver:true},{}], ['yes',{}, {__shipsiteProbe:1}],
    ['yes',{}, {__shipsiteAnalyticsConsent:false}], ['yes',{}, {__SHIPSITE_ANALYTICS_CONSENT__:false}],
  ]) {
    const elements={}, requests=[]
    const context={...flags, AbortSignal, navigator:privacy, location:{origin:'https://'+site},
      document:{getElementById:id=>elements[id]??={}}, sessionStorage:{removeItem(){}},
      localStorage:{getItem:key=>key==='analytics-choice-v3'?choice:'yes'},
      fetch:async(path,init)=>{
        requests.push({path,init})
        return {ok:path==='/api/pay/plan',json:async()=>({account:{label:'mock',confirmation:'mock'},products:['csv'],grants:[]})}
      }}
    context.window=context
    await runInNewContext(script,context)
    assert.deepEqual(requests.map(r=>r.path),['/api/pay/plan'])
    await elements.pay.onclick()
    assert.deepEqual(requests.map(r=>r.path),['/api/pay/plan','/api/pay/checkout'])
    const {headers,body}=requests[1].init
    assert.equal(headers['X-Shipsite-Analytics-Consent'],consent)
    assert.deepEqual(JSON.parse(body),{sku:'csv',confirmation:'mock'})
  }
})

test('guest direct checkout, signed cookie, credit settlement, email recovery, claim and Google isolation',async()=>{
 const {sql,db}=makeDb()
 const merchantId='MER_'+'A'.repeat(22),storeId='STO_'+'B'.repeat(22),productId='PROD_'+'C'.repeat(22)
 const origin='https://'+site,sku=Object.keys(prices)[0],scope=site+'|prod|'+storeId
 const {privateKey:waffoKey}=await generateKeyPair('RS256',{extractable:true})
 const waffoPem=await exportPKCS8(waffoKey)
 const env={
   DB:db,
   WAFFO_PRIVATE_KEY:waffoPem,
   RESEND_API_KEY:'re_test_key',
   WAFFO_CHECKOUT:JSON.stringify({origin,mode:'prod',store:storeId,merchant:merchantId,webhookVerified:true,open:true,products:{[sku]:productId}}),
 }
 const sentEmails=[]
 const fakeFetch=async(url,init)=>{
   sentEmails.push({url:String(url),body:JSON.parse(String(init?.body||'{}'))})
   return new Response(JSON.stringify({id:'re_1'}),{status:200})
 }
 // Stub Waffo CheckoutResource.prototype.createSession without touching real network
 const dummyClient=new WaffoPancake({merchantId,privateKey:waffoPem,environment:'prod'})
 const checkoutProto=Object.getPrototypeOf(dummyClient.checkout)
 const origCreateSession=checkoutProto.createSession
 checkoutProto.createSession=async()=>({checkoutUrl:'https://checkout.waffo.ai/pay?s=guest_test'})
 try {
   const request=(route,cookie='',body,extraHeaders={},from=origin)=>payment(new Request(origin+'/api/pay/'+route,{
     headers:{origin:from,cookie,'Content-Type':'application/json',...extraHeaders},
     method:body?'POST':'GET',
     body:body?JSON.stringify(body):undefined,
   }),env,undefined,fakeFetch)
   const plan=async(c,extraHeaders={})=>(await request('plan',c,undefined,extraHeaders)).json()

   const guest=await plan('')
   assert.equal(guest.ready,true)
   assert.equal(guest.account,null)
   assert.equal(guest.guest,false)
   const page=await request('account?sku='+sku)
   assert.equal(page.status,200)
   assert.match(await page.text(),/google.accounts.id.initialize/)
   assert.equal((await request('login',page.headers.get('set-cookie').split(';')[0],{credential:'invalid'})).status,401)
   assert.equal((await request('login','',{},'','https://example.net')).status,403)

   // Malformed optional email is rejected before creating an intent
   assert.equal((await request('checkout','',{sku,email:'bad-email'})).status,400)
   assert.equal(sql.prepare('SELECT count(*) AS n FROM waffo_intents').get().n,0)

   // Guest direct checkout succeeds without Google sign-in and sets signed HttpOnly __Host-waffo cookie
   const checkoutRes=await request('checkout','',{sku,email:'buyer@example.com'})
   assert.equal(checkoutRes.status,200)
   const setCookie=checkoutRes.headers.get('set-cookie')||''
   assert.match(setCookie,/^__Host-waffo=g1\.[0-9a-f]{64}\.[0-9a-f]{64}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=34560000$/)
   const guestCookie=setCookie.split(';')[0]
   const checkoutBody=await checkoutRes.json()
   assert.equal(checkoutBody.mode,'guest')
   assert.match(checkoutBody.ref,/^[a-f0-9-]{36}$/)

   // Pending receipt check works with signed guest cookie, returns unknown for tampered cookie
   assert.equal((await plan(guestCookie,{'X-Checkout-Ref':checkoutBody.ref})).receiptStatus,'pending')
   const tampered=guestCookie.slice(0,-1)+(guestCookie.endsWith('0')?'1':'0')
   assert.equal((await plan(tampered,{'X-Checkout-Ref':checkoutBody.ref})).receiptStatus,'unknown')

   // Simulate verified payment commit + recovery email issuance
   sql.prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)').run(scope,'order.completed','ev_guest',checkoutBody.ref,'pay_1',Date.now(),Date.now()+500000)
   const paidPlan=await plan(guestCookie,{'X-Checkout-Ref':checkoutBody.ref})
   assert.equal(paidPlan.active,true)
   assert.equal(paidPlan.guest,true)
   assert.equal(paidPlan.credits,5)
   assert.equal(paidPlan.receiptStatus,'confirmed')

   // Guest can settle 1 credit cleanly
   const useAction=crypto.randomUUID()
   assert.equal((await request('use',guestCookie,{action:useAction})).status,200)
   assert.equal((await plan(guestCookie)).credits,4)
   assert.equal((await request('use',guestCookie,{action:useAction})).status,200)
   assert.equal((await plan(guestCookie)).credits,4)

   // Guest can request recovery email and restore in a fresh browser via code or link token
   assert.equal((await request('recovery','',{email:'buyer@example.com'})).status,403)
   assert.equal((await request('recovery',guestCookie,{email:'invalid'})).status,400)
   const recRes=await request('recovery',guestCookie,{email:'buyer@example.com'})
   assert.equal(recRes.status,200)
   const rec=await recRes.json()
   assert.equal(rec.ok,true)
   assert.equal(rec.emailed,true)
   assert.match(rec.code,/^BTS-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)
   assert.equal(sentEmails.length,1)
   const tokenMatch=sentEmails[0].body.text.match(/#claim=([a-f0-9]{64})/)
   assert.ok(tokenMatch)

   // Immediate repeat recovery within 60s is rate-limited without sending a duplicate email
   const throttledRec=await request('recovery',guestCookie,{email:'buyer@example.com'})
   assert.equal(throttledRec.status,429)
   assert.equal((await throttledRec.json()).error,'rate_limited')
   assert.equal(sentEmails.length,1)

   // Invalid code fails closed
   assert.equal((await request('claim','',{code:'BTS-AAAA-BBBB-CCCC'})).status,404)
   assert.equal((await request('claim','',{code:'bad'})).status,400)

   // Claim via redeem code restores 4 credits and issues a fresh signed cookie
   const claimCodeRes=await request('claim','',{code:rec.code})
   assert.equal(claimCodeRes.status,200)
   const claimedBody=await claimCodeRes.json()
   assert.equal(claimedBody.credits,4)
   const freshCookie=claimCodeRes.headers.get('set-cookie').split(';')[0]
   assert.equal((await plan(freshCookie)).credits,4)

   // Claim via email link token also restores 4 credits
   const claimTokenRes=await request('claim','',{token:tokenMatch[1]})
   assert.equal(claimTokenRes.status,200)
   assert.equal((await claimTokenRes.json()).credits,4)

   // Refund revokes access and blocks further claims
   sql.prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)').run(scope,'refund.succeeded','ev_guest_ref',checkoutBody.ref,'pay_1',Date.now(),Date.now()+500000)
   assert.equal((await plan(freshCookie)).active,false)
   assert.equal((await request('claim','',{code:rec.code})).status,404)

   // Existing Google account flow: confirmation mismatch (409), expired session with confirmation (401), isolation, logout, refund
   const session=(char,owner,age=3600000)=>{
     const token=char.repeat(64)
     sql.prepare('INSERT INTO purchase_sessions VALUES(?,?,?,?,?,?)').run(createHash('sha256').update(token).digest('hex'),owner,'masked',char,Date.now()+age,char)
     return '__Host-purchase='+token
   }
   const a=session('a','user1'),b=session('b','user1'),c=session('c','user2'),expired=session('d','user1',-1)
   assert.equal((await request('checkout',a,{sku,confirmation:'c'})).status,409)
   assert.equal((await request('checkout',expired,{sku,confirmation:'d'})).status,401)
   sql.prepare('INSERT INTO waffo_intents VALUES(?,?,?,?,?,?,?,?)').run('ref',scope,'user1',sku,'p',100,1,null)
   const entry=kind=>sql.prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)').run(scope,kind,'ev','ref','p',1,Date.now()+500000)
   assert.equal((await plan(a)).active,false)
   entry('order.completed')
   for(const who of [a,b])assert.equal((await plan(who)).active,true)
   for(const who of [c,expired,''])assert.equal((await plan(who)).active,false)
   // Signed-in Google accounts cannot mint guest bearer recovery codes
   const googleRec=await request('recovery',a,{email:'google@example.com'})
   assert.equal(googleRec.status,403)
   assert.equal((await googleRec.json()).error,'guest_only')
   assert.equal((await request('logout',a,{})).status,200)
   assert.equal((await plan(a)).account,null)
   assert.equal((await plan(b)).active,true)
   entry('refund.succeeded')
   assert.equal((await plan(b)).active,false)
 } finally {
   checkoutProto.createSession=origCreateSession
 }
})

test('webhook recovery keeps sent_at=0 on Resend 5xx so retry delivers without blocking fulfillment',async()=>{
 const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048})
 const prevKey=process.env.WAFFO_WEBHOOK_PROD_PUBLIC_KEY
 process.env.WAFFO_WEBHOOK_PROD_PUBLIC_KEY=publicKey.export({type:'spki',format:'pem'}).toString()
 const {sql,db}=makeDb()
 sql.exec('CREATE TABLE IF NOT EXISTS shipsite_events(id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL, props TEXT NOT NULL, occurred_at TEXT NOT NULL, sid TEXT NOT NULL)')
 const merchantId='MER_'+'A'.repeat(22),storeId='STO_'+'B'.repeat(22),productId='PROD_'+'C'.repeat(22)
 const origin='https://'+site,sku=Object.keys(prices)[0]
 const {privateKey:waffoKey}=await generateKeyPair('RS256',{extractable:true})
 const waffoPem=await exportPKCS8(waffoKey)
 const env={
   DB:db,
   WAFFO_PRIVATE_KEY:waffoPem,
   RESEND_API_KEY:'re_test_key',
   WAFFO_CHECKOUT:JSON.stringify({origin,mode:'prod',store:storeId,merchant:merchantId,webhookVerified:true,open:true,products:{[sku]:productId}}),
 }
 let emailAttempts=0
 const flakyFetch=async()=>{
   emailAttempts++
   return emailAttempts===1
     ? new Response('bad gateway',{status:502})
     : new Response(JSON.stringify({id:'re_retry_ok'}),{status:200})
 }
 const dummyClient=new WaffoPancake({merchantId,privateKey:waffoPem,environment:'prod'})
 const checkoutProto=Object.getPrototypeOf(dummyClient.checkout)
 const origCreateSession=checkoutProto.createSession
 checkoutProto.createSession=async()=>({checkoutUrl:'https://checkout.waffo.ai/pay?s=retry_test'})
 try {
   const checkoutRes=await payment(new Request(origin+'/api/pay/checkout',{
     method:'POST',
     headers:{origin,'Content-Type':'application/json'},
     body:JSON.stringify({sku,email:'retry@example.com'}),
   }),env,undefined,flakyFetch)
   assert.equal(checkoutRes.status,200)
   const {ref}=await checkoutRes.json()
   const signedWebhook=()=>{
     const payload=JSON.stringify({
       eventId:'pay_hook_1',eventType:'order.completed',mode:'prod',storeId,timestamp:new Date().toISOString(),
       data:{orderMerchantExternalId:ref,orderId:'ORD_HOOK_1',paymentId:'pay_hook_1',orderStatus:'completed',
         paymentStatus:'succeeded',currency:'USD',subtotal:'29.00',taxAmount:'0.00',chargedAmount:'29.00',
         productMetadata:{sku,site},orderMetadata:{product:productId,site,sku}},
     })
     const t=String(Date.now())
     const signer=createSign('RSA-SHA256')
     signer.update(t+'.'+payload)
     return new Request(origin+'/api/pay/webhook',{
       method:'POST',
       headers:{'Content-Type':'application/json','X-Waffo-Signature':'t='+t+',v1='+signer.sign(privateKey,'base64')},
       body:payload,
     })
   }
   assert.equal((await payment(signedWebhook(),env,undefined,flakyFetch)).status,200)
   assert.equal(emailAttempts,1)
   assert.equal(sql.prepare('SELECT sent_at FROM purchase_recovery WHERE ref=?').get(ref).sent_at,0)
   assert.equal((await payment(signedWebhook(),env,undefined,flakyFetch)).status,200)
   assert.equal(emailAttempts,2)
   assert.ok(sql.prepare('SELECT sent_at FROM purchase_recovery WHERE ref=?').get(ref).sent_at>0)
   assert.equal((await payment(signedWebhook(),env,undefined,flakyFetch)).status,200)
   assert.equal(emailAttempts,2)
 } finally {
   checkoutProto.createSession=origCreateSession
   if(prevKey===undefined) delete process.env.WAFFO_WEBHOOK_PROD_PUBLIC_KEY
   else process.env.WAFFO_WEBHOOK_PROD_PUBLIC_KEY=prevKey
 }
})
