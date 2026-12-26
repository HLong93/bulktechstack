'use client';
import {Fragment,useRef,useState} from 'react';
import {ToolFrame} from '../Layout';
import {pasted,prepare,parseList,Sheet} from './lists';
import Papa from 'papaparse';
import {inspect} from '../../lib/domain-signals.mjs';
const sampleDomains='stripe.com\nlinear.app\nfigma.com\nvercel.com\nhubspot.com';
export function Checker({csv=false,t}:{csv?:boolean,t:import('@/lib/ui-strings').UiStrings}){
 const [progress,advance]=useState(0);
 const [reading,setReading]=useState(false);
 const [preferred,prefer]=useState(-1);
 const [text,setText]=useState(''),[file,setFile]=useState<Sheet|null>(null),[busy,setBusy]=useState(false),[err,error]=useState(''),[results,set]=useState<Record<string,string[]>>({}),[filter,find]=useState('');
 const [notice,notify]=useState('');
 const [sample,isSample]=useState(false);
 const upload=useRef<HTMLInputElement>(null);
 const [sheet,save]=useState<Sheet>(pasted(''));
 const input=file??pasted(text);
 const current=prepare(input??pasted('')),batch=current.unique.slice(0,10);
 const invalid=current.hosts.filter(x=>!x).length;
 const warning=input?.column===-1?'Choose the domain column.':invalid?`${invalid} invalid ${invalid===1?'row':'rows'}. ${file?'Check the selected column.':'Enter one public domain per line, like google.com.'} Invalid rows are not checked.`:'';
 const {hosts,counts}=prepare(sheet),done=Object.keys(results).length;
 function reset(){error('')}
 function clearPreview(){reset();notify('');isSample(false);set({});save(pasted(''));find('');select('all');expand([])}
 function rejectUpload(reason:string){
   reset();
   notify(`${reason} ${file?'Your previous CSV is still selected.':text.trim()?'Your pasted list is unchanged.':'Choose another file.'}`);
 }
 const [category,select]=useState('all');
 const [expandedRows,expand]=useState<string[]>([]);
 function toggle(id:string){expand(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])}
 function clear(){clearPreview();setText('');setFile(null);prefer(-1);if(upload.current)upload.current.value=''}
 async function run(source=input){
   const targets=prepare(source).unique.slice(0,10);
   if(busy||reading)return;
   if(source.column<0){error("Choose the domain column.");return}
   if(!targets.length && (!source.rows.length || notice)){error("Enter at least one public domain or upload a .csv file with headers.");return}
   reset();advance(0);setBusy(true);
   try{
     const pairs=await Promise.all(targets.map(async h=>{const result=await inspect(h);advance(n=>n+1);return [h,result] as const}));
     save(source);set(Object.fromEntries(pairs));find('');select('all');expand([]);
   }catch{error('DNS check failed. Check your connection and retry.')}
   finally{setBusy(false)}
 }
 const reviewed=sheet.rows.length>0;
 const headers=['Row',...sheet.fields,'Host','Occurrences','Status','Evidence & confidence','Unavailable sources','Checked UTC'];
 const rows=sheet.rows.map((row,i)=>{const h=hosts[i];return [String(i+1),...row,h,String(counts.get(h)||0)+(h&&hosts.indexOf(h)<i?' (Duplicate)':''),...(results[h]||[!h?'Invalid':'Outside preview','','',''])]}).filter(r=>r.join(' ').toLowerCase().includes(filter.toLowerCase()));
 const visible=rows.map(r=>{
   const [host,count,status,evidence,failed,utc]=r.slice(-6);
   const {vendors,records,policy,spf}=groupSignals(host,evidence);
   const chips=vendors.filter(v=>category==='all'||v.category===category);
   return {r,host,count,status,failed,utc,records,policy,spf,chips,other:vendors.length-chips.length};
 }).filter(row=>category==='all'||row.chips.length);
 const matched=Object.values(results).filter(([status])=>status==='Match'||status==='Partial match').length;
 const bad=hosts.filter(h=>!h).length,duplicates=hosts.length-bad-counts.size;
 return <div className="bts-workbench-wrap" data-clarity-mask="true" data-tool-id={csv?'mapped':'bulk'} data-capability={csv?'mapped':'bulk'} data-state={busy?'working':err?'error':reviewed?'success':'idle'} data-operation="check-domains"><ToolFrame id="tool" label="Domain preview" state={busy?'working':err?'error':reviewed?'success':'idle'} input={<div className="bts-rail">
 <div className="bts-strip">Public DoH · Up to 10 free domains · Local CSV</div>
 {!csv&&<label><span className="bts-between">Public domains <small>{batch.length}/10 {batch.length?'ready':'free'}</small></span><textarea placeholder="Paste one domain per line…" data-tool-input="domains" name="domains" id="domains" rows={4} disabled={busy||reading} value={text} onChange={e=>{
   const next=e.target.value;
   if(!next.trim()&&!text)return;
   clearPreview();setFile(null);prefer(-1);setText(next);
   if(upload.current)upload.current.value='';
 }}/></label>}
 <label htmlFor="csv" className="ss-file bts-upload">
 <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 16V3m-6 6 6-6 6 6M3 15v6h18v-6"/></svg>
 {csv?'Choose a CSV file':'Or choose a CSV file'} <small>UTF-8 .csv</small>
 {file&&<span className="bts-pill" data-tone="green">{file.name} · {file.rows.length} rows</span>}
 <input ref={upload} type="file" data-tool-input="csv" name="csv" id="csv" accept=".csv,text/csv" disabled={busy||reading} onChange={async e=>{
   const f=e.target.files?.[0];
   if(!f)return;
   if(upload.current)upload.current.value='';
   const unsupported='Unsupported file. Use a CSV with headers and consistent columns.';
   if(!/\.csv$/i.test(f.name)||/pdf|^image\/|^audio\/|^video\//i.test(f.type))return rejectUpload(unsupported);
   setReading(true);
   try{
     const source=await f.text();
     if(/^\s*%PDF-|^PK\x03\x04|[\x00-\x08\x0e-\x1f\ufffd]/.test(source))return rejectUpload(unsupported);
     const parsed=parseList(source,f.name);
     if(!parsed)throw Error();
     clearPreview();setText('');
     setFile(preferred<0?parsed:{...parsed,column:preferred<parsed.fields.length?preferred:-1});prefer(-1);
   }catch{rejectUpload('Use a CSV with headers and consistent columns.')}
   finally{setReading(false)}
 }}/></label>{reading&&<span role="status">Reading CSV…</span>}
 {csv&&<button className="bts-link" onClick={()=>download([sampleHeader,...accounts],'accounts.csv')}>Download 4-row sample CSV (with duplicate ID)</button>}
 {notice&&<p className="bts-alert" role="alert">{notice}</p>}
 <label htmlFor="column">{t.domainColumn}<select id="column" name="column" data-tool-input="column" disabled={busy||reading} value={file?.column??preferred} onChange={e=>{const column=Number(e.target.value);
   if(!file){prefer(column);return}
   if(column!==file.column){clearPreview();setFile({...file,column})}}}><option value={-1}>{file?t.chooseColumn:t.autoColumn}</option>{(file?.fields??[t.firstColumn,t.secondColumn]).map((x,i)=><option key={i} value={i}>{x}</option>)}</select></label>
 {(err||warning)&&<p className="bts-alert" role="alert">{err||warning}</p>}
 <small>Google Public DNS (fallback: Cloudflare) checks up to 10 unique domains. Other fields stay local.</small>
 <div className="bts-actions"><button type="submit" data-jtbd-action="check-domains" className={reviewed?'ss-secondary':'ss-primary bts-primary'} data-tool-primary="" data-primary="" disabled={busy||reading} onClick={()=>run()}>{busy?'Checking…':reviewed?`Run again (${batch.length})`:'Check my domains'}</button>
 {reviewed&&<button className="bts-link bts-text-link" disabled={busy} onClick={clear}>Clear list &amp; start over</button>}</div></div>} result={<div className="bts-pane" data-tool-output="" data-state={busy?'working':reviewed?'complete':'empty'}>
 {!reviewed&&!busy&&<Example csv={csv} live={()=>{clear();setText(sampleDomains);isSample(true);run(pasted(sampleDomains))}} disabled={reading||!!file||!!text.trim()}/>}
 {(busy||reviewed)&&<div className="bts-stats"><strong role="status">{busy?`Checking public DNS: ${progress}/${batch.length}`:done?`${sample?'Sample check':'Last check'}: ${done} unique domains`:reviewed?`All ${sheet.rows.length} rows invalid · no DNS requests sent. Correct the domains and retry.`:input?.rows.length?`${input.rows.length} rows · ${current.unique.length} unique domains`:'CSV preview · original rows + dated evidence'}</strong>
 {reviewed&&!busy&&<><span className="bts-pill">{done} checked</span><span className="bts-pill" data-tone="green">{matched} matched</span>
 {duplicates>0&&<span className="bts-pill">{duplicates} duplicate</span>}{bad>0&&<span className="bts-pill" data-tone="red">{bad} invalid</span>}</>}
 </div>}
 {busy&&<progress aria-label="Checked domains" value={progress} max={batch.length}/>}
 {reviewed&&!busy&&<><div className="bts-toolbar"><details><summary>Filter rows{filter||category!=='all'?' · active':''}</summary><input type="search" aria-label="Filter rows" placeholder="Filter rows" value={filter} onChange={e=>find(e.target.value)}/><div className="bts-filters">{Object.entries(labels).map(([key,label])=><button className="bts-cat-btn" key={key} data-cat={key} aria-pressed={category===key} onClick={()=>select(key)}>{label}</button>)}</div></details><button data-shipsite-export="csv" className="ss-primary bts-primary bts-export" disabled={!visible.length} onClick={async()=>{try{await download([headers,...visible.map(x=>x.r)],sample?'sample-preview.csv':'preview.csv');reset()}catch{error('Allow downloads and try again.')}}}>Download preview CSV</button></div>
 <strong aria-live="polite">Showing {visible.length} rows · {visible.reduce((n,v)=>n+v.chips.length,0)} {category==='all'?'vendor':labels[category]} matches</strong>
 <div className="ss-scroll"><table className="bts-results" aria-label="Domain preview results">
 <thead><tr><th>Domain</th><th>Status</th><th>Detected Stack</th><th>Checked (UTC)</th></tr></thead>
 <tbody>{visible.map(({r,host,count,status,failed,utc,records,policy,spf,chips,other})=>{
   const open=expandedRows.includes(r[0]);
   const shown=open||category!=='all'?chips:chips.slice(0,3);
   const tone=status==='Match'?'green':['Partial match','Inconclusive'].includes(status)?'amber':['Invalid','Domain not found'].includes(status)?'red':'slate';
   return <Fragment key={r[0]}><tr data-result-row="">
    <td><code>#{r[0]}</code> <b className="bts-host">{host||r[sheet.column+1]||'—'}</b>
     {sheet.fields.map((field,i)=>i!==sheet.column&&<span className="bts-meta" key={i}>{field}: {r[i+1]}</span>)}
     {parseInt(count)>1&&<span className="bts-pill">{parseInt(count)}× Duplicate</span>}</td>
    <td><span className="bts-pill" data-tone={tone}>{status}</span><div className="bts-badges">{policy&&<code>{policy}</code>}{spf&&<code>SPF</code>}</div>{failed&&<span className="bts-meta">Unavailable: {failed}</span>}</td>
    <td className="bts-col-signals"><div className="bts-chips">{shown.map(v=><span className="bts-chip" key={v.vendor} data-cat={v.category}>{v.vendor} · {Array.from(v.types,([type,n])=>type+(n>1?' ×'+n:'')).join(', ')}</span>)}{other>0&&<span className="bts-other">+{other} other vendors</span>}{!chips.length&&'—'}</div>
    {!!records.length&&<button className="bts-inspect-btn" aria-expanded={open} onClick={()=>toggle(r[0])}>{open?'Hide':`${chips.length>shown.length?`+${chips.length-shown.length} more · `:''}Inspect`} {records.length} raw DNS records</button>}</td>
    <td>{utc?<time dateTime={utc}>{new Date(utc).toLocaleDateString('en-US',{timeZone:'UTC',dateStyle:'medium'})} at {utc.slice(11,19)} UTC</time>:'—'}</td>
   </tr>{open&&<tr className="bts-inspector-row"><td colSpan={4}><Inspector host={host} records={records} close={()=>toggle(r[0])}/></td></tr>}</Fragment>
 })}</tbody></table></div>
 {!visible.length&&<span>No rows match this filter.</span>}</>}
 {!busy&&!reading&&!err&&rows.length>0&&Object.values(results).some(([status])=>status==='Match'||status==='No signal')&&<p>Was this preview useful? <a href="/contact/">Share feedback</a> without sending your list.</p>}
 </div>}/></div>
}

function download(rows:string[][],name:string){
 const csv=Papa.unparse(rows,{escapeFormulae:/^([\t\r\n]|\s*[=+@-])/});
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));link.download=name;
 try{link.click()}finally{setTimeout(()=>URL.revokeObjectURL(link.href),60000)}
}
const labels:Record<string,string>={all:'All',ai:'AI & LLMs',crm:'CRM & GTM',security:'Security & Auth',cloud:'Cloud & Dev',workspace:'Workspace & Mail'};
function classify(name:string){
 if(/^(Anthropic|OpenAI|Cursor|Perplexity)$/.test(name))return 'ai';
 if(/^(Jamf|Okta|Duo Security|Proofpoint|Mimecast|Auth0|1Password|HackerOne|Wiz|OneTrust)$/.test(name))return 'security';
 if(/^(HubSpot|Salesforce|Stripe|Pardot|Intercom|Zendesk|Mailchimp|Klaviyo|Braze|Brevo|Segment|Mixpanel|Drift|Shopify|Twilio)$/.test(name))return 'crm';
 if(/^(AWS|Cloudflare|Vercel|Netlify|Fastly|Webflow|Wix|Squarespace|WordPress|WP Engine|Datadog|Sentry|LaunchDarkly|Snowflake|Postman|GitHub|Linear|Zapier|Google site verification)/.test(name))return 'cloud';
 return 'workspace';
}
type Packet={type:string,value:string,confidence:string,vendor:string};
const intentOrder = ['ai','crm','security','cloud','workspace'];
function groupSignals(host:string,raw:string){
 const policy=/DMARC\s+(p=(?:reject|quarantine|none))/i.exec(raw)?.[1];
 let spf=false;
 const groups=new Map<string,{vendor:string,category:string,types:Map<string,number>,strength:number,self:boolean}>();
 const records:Packet[]=[];
 for(const part of raw.split(/(?<=\((?:high|medium|low)\)); /)){
   const hit=/^(.+?) · ([^:]+): ([\s\S]*) \((high|medium|low)\)$/.exec(part);
   if(!hit)continue;
   const [,vendor,source,value,confidence]=hit,type=source.split(' ')[0];
   records.push({vendor,type,value,confidence});
   const isPolicy=/^DMARC|^SPF$/i.test(vendor);
   if(vendor==='SPF')spf=true;
   if(isPolicy)continue;
   const group=groups.get(vendor)??{vendor,category:classify(vendor),types:new Map<string,number>(),strength:0,self:host.toLowerCase().split('.')[0]===vendor.toLowerCase()};
   group.strength=Math.max(group.strength,['low','medium','high'].indexOf(confidence));
   group.types.set(type,(group.types.get(type)||0)+1);groups.set(vendor,group);
 }
 return {records,policy,spf,vendors:Array.from(groups.values()).sort((a,b)=>
   Number(a.self)-Number(b.self) || intentOrder.indexOf(a.category)-intentOrder.indexOf(b.category) ||
   b.strength-a.strength || a.vendor.localeCompare(b.vendor))};
}
function Inspector({host,records,close}:{host:string,records:Packet[],close:()=>void}){
 const [tab,choose]=useState('All'),[copied,mark]=useState(-1);
 return <div className="bts-packet-drawer"><div className="bts-packet-head"><div className="bts-between"><strong>DNS Packet Inspector · {host} · {records.length} records</strong><button onClick={close}>Close</button></div>
 <div className="bts-tabs">{['All','TXT','MX','NS','CNAME','_dmarc'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>choose(t)}>{t} ({records.filter(r=>t==='All'||r.type===t).length})</button>)}</div></div>
 <small>Matched excerpts · confidence per signal</small>
 {records.map(({vendor,type,value,confidence},i)=>(tab==='All'||type===tab)&&<div key={i} className="bts-record"><span>{type}</span><div className="bts-record-data"><b>{vendor} · {confidence}</b><code title={value}>{value}</code></div><button onClick={async()=>{try{await navigator.clipboard.writeText(value);mark(i)}catch{mark(-2)}}}>{copied===i?'Copied':'Copy'}</button></div>)}
 {copied===-2&&<span role="alert">Clipboard unavailable. Select the excerpt to copy.</span>}</div>
}
const sampleHeader=['ID','Company','Owner','ARR','host'];
const accounts=[['A21','Stripe','Sam','$24k','stripe.com'],['B31','Linear','Alex','$16k','linear.app'],['C42','Figma','Jo','$32k','figma.com'],['A21','Stripe','Kim','$24k','stripe.com']];
function Example({csv,live,disabled}:{csv:boolean,live:()=>void,disabled:boolean}){
 const domains=['acme-cloud.io','northstar.dev','atlas.studio','acme-cloud.io'];
 const vendors=['Google Workspace','OpenAI','Jamf','Google Workspace'];
 return <><div className="bts-example-title"><div className="bts-between"><strong>Example output preview</strong>{!csv&&!disabled&&<button type="button" className="bts-live" data-shipsite-example="" onClick={live}>Run live on 5 domains</button>}</div><div>{csv?'RevOps CSV · Original columns kept, DNS signals appended':'4 rows · 3 unique domains · Illustrative DNS evidence'}</div></div>
 <div className="ss-scroll"><table className="bts-specimen"><thead><tr><th>Row / ID</th>{csv?<><th>Company</th><th>Owner</th><th>ARR</th><th>host</th></>:<><th>Domain</th><th>Status</th></>}<th>{csv?'DNS signals':'Detected Stack'}</th></tr></thead>
 <tbody>{accounts.map(([id,...fields],i)=><tr key={i}><td>{i+1} / {!csv&&i===3?'D48':id}</td>{csv?fields.map((v,j)=><td key={j}>{v}</td>):<><td>{domains[i]}</td><td>{i===3?'Dup → 1 lookup':'Match'}</td></>}<td><span className="bts-chip" data-cat={classify(vendors[i])}>{vendors[i]} · {i===0||i===3?'MX ×5':'TXT'}</span></td></tr>)}</tbody></table></div>
 <div className="bts-legend">{Object.entries(labels).slice(1).map(([key,name])=><span key={key} data-cat={key}>{name}</span>)}</div>
 <div className="bts-packet-drawer bts-excerpt"><strong>A21 · {csv?accounts[0][4]:domains[0]}</strong><code>MX · 1 aspmx.l.google.com. · high</code></div>
 </>
}
