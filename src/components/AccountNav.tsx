'use client'
import {useRef, useState} from 'react'
import {useBilling} from '../billing'
import './account-nav.css'

export function AccountNav() {
  const {account,grants,credits} = useBilling()
  const panel = useRef<HTMLDialogElement>(null)
  const [error,setError] = useState(false)
  const [busy,setBusy] = useState(false)
  async function signOut(){
    setBusy(true)
    try {
      const response = await fetch('/api/pay/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
      if (!response.ok) throw Error()
      location.reload()
    } catch {
      setBusy(false)
      setError(true)
    }
  }
  const icon = <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="7.5" r="3.8"/><path d="M4.5 20.5v-1.8a7.5 7.5 0 0 1 15 0v1.8"/></svg>
  const summary = grants.map(s=>s==='csv'?credits+' CSV batches left':s==='pro'?'LoopBatch Pro':s.replace('_birthday',' + Birthday').replace(/^./,c=>c.toUpperCase())+' report').join(', ')
  if (!account) {
    if (credits <= 0) return <a className="purchase-nav" href="/api/pay/account" title="Sign in with Google">{icon}Sign in</a>
    return <>
      <button type="button" className="purchase-nav" aria-haspopup="dialog" onClick={()=>panel.current?.showModal()}>{icon}CSV Pack ({credits})</button>
      <dialog className="purchase-panel" ref={panel} aria-label="Your CSV Pack" onClick={e=>{if(e.target===panel.current)panel.current.close()}}>
        <div className="panel-shell">
          <span className="panel-handle" aria-hidden="true" />
          <div className="panel-head">
            <div className="panel-title-group">
              <strong>CSV Pack</strong>
              <p className="panel-identity">Active in this browser (no sign-in required)</p>
            </div>
            <button type="button" className="panel-close" aria-label="Close panel" onClick={()=>panel.current?.close()}><svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4.5 4.5l9 9M13.5 4.5l-9 9"/></svg></button>
          </div>
          <div className="panel-body">
            <section className="panel-entitlement">
              <h3>Credits</h3>
              <p className="panel-summary">{summary}</p>
            </section>
            <div className="panel-actions">
              <a className="panel-restore" href="/pricing/#csv-pack"><span>Backup link or buy more</span><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg></a>
              <a className="panel-signout" href="/api/pay/account">Sign in with Google</a>
            </div>
          </div>
        </div>
      </dialog>
    </>
  }
  return <>
    <button type="button" className="purchase-nav" aria-haspopup="dialog" onClick={()=>panel.current?.showModal()}>{icon}Account</button>
    <dialog className="purchase-panel" ref={panel} aria-label="Your account" onClick={e=>{if(e.target===panel.current)panel.current.close()}}>
      <div className="panel-shell">
        <span className="panel-handle" aria-hidden="true" />
        <div className="panel-head">
          <svg className="panel-constellation" viewBox="0 0 160 72" fill="none" aria-hidden="true">
            <path d="M16 58 64 22l44 18 36-26" stroke="currentColor" strokeOpacity=".22" strokeWidth="1" strokeDasharray="3 4"/>
            <path d="M64 22 92 60" stroke="currentColor" strokeOpacity=".16" strokeWidth="1"/>
            <circle cx="64" cy="22" r="11" stroke="currentColor" strokeOpacity=".34" strokeWidth="1.2" strokeDasharray="48 22" strokeLinecap="round"/>
            <circle cx="64" cy="22" r="2.2" fill="currentColor" fillOpacity=".75"/>
            <circle cx="108" cy="40" r="3" fill="currentColor" fillOpacity=".35"/>
            <circle cx="144" cy="14" r="2.2" fill="currentColor" fillOpacity=".45"/>
            <circle cx="92" cy="60" r="2" fill="currentColor" fillOpacity=".3"/>
          </svg>
          <div className="panel-title-group">
            <strong>Your account</strong>
            <p className="panel-identity">{account.label}</p>
          </div>
          <button type="button" className="panel-close" aria-label="Close account" onClick={()=>panel.current?.close()}><svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4.5 4.5l9 9M13.5 4.5l-9 9"/></svg></button>
        </div>
        <div className="panel-body">
          <section className="panel-entitlement">
            <h3>Purchases</h3>
            <p className="panel-summary">{summary || 'No active purchases'}</p>
          </section>
          <div className="panel-actions">
            <a className="panel-restore" href="/api/pay/account"><span>Restore purchases</span><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg></a>
            <button type="button" className="panel-signout" disabled={busy} onClick={signOut}>Sign out</button>
          </div>
          {error && <p className="panel-error" role="alert">Could not sign out. Try again.</p>}
        </div>
      </div>
    </dialog>
  </>
}
