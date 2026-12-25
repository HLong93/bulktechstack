'use client';
import {useState} from 'react';
import {ToolFrame} from '../Layout';
import {prepare,download,parseList,Sheet} from './lists';
const signals=[['Google Workspace','aspmx.l.google.com'],['Microsoft 365','mail.protection.outlook.com'],['Cloudflare','cloudflare.com'],['Shopify','myshopify.com'],['WordPress','wp-content/'],['HubSpot','hubspot'],['Google Tag Manager','googletagmanager.com'],['Salesforce','salesforce.com'],['Stripe','js.stripe.com'],['Google Analytics','google-analytics.com'],['Vercel','vercel-dns.com']];
async function inspect(h:string){
 const evidence:string[]=[],failed:string[]=[];
 await Promise.all(['MX','CNAME','TXT','NS','HTML'].map(async type=>{try{
 const web=type==='HTML';const r=await fetch(web?`https://${h}/`:`https://dns.google/resolve?name=${h}&type=${type}`,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4200)});
 if(!r.ok)throw Error();let source='';if(web)source=await r.text();else{const dns=await r.json();if(dns.Status!==0)throw Error();source=(dns.Answer||[]).map((x:{data:string})=>x.data).join(' ')}
 for(const [tech,marker] of signals)if(source.toLowerCase().includes(marker))evidence.push(`${tech} · ${type}: ${marker} (${type==='TXT'?'low':'medium'})`);
 }catch{failed.push(type)}}));
 return [evidence.length?'Match':failed.length?'Inconclusive':'No signal',evidence.join('; '),failed.join(', '),new Date().toISOString()];
}
export function Checker({csv=false}){
 const [text,setText]=useState(''),[file,setFile]=useState<Sheet|null>(null),[busy,setBusy]=useState(false),[err,error]=useState(''),[results,set]=useState<Record<string,string[]>>({}),[filter,find]=useState('');
 const sheet=file||{name:'',column:0,fields:['Domain'],rows:text.trim()?text.trim().split(/\r?\n/).map(x=>[x]):[]};
 const {hosts,counts,unique}=prepare(sheet),batch=unique.slice(0,10),done=Object.keys(results).length;
 function reset(){set({});error('');find('')}
 async function run(){reset();if(sheet.column<0)return error('Choose the domain column.');if(!batch.length)return error('Add at least one public domain.');setBusy(true);await Promise.all(batch.map(async h=>{const data=await inspect(h);set(prev=>({...prev,[h]:data}))}));setBusy(false)}
 const headers=['Row',...sheet.fields,'Host','Occurrences','Status','Evidence & confidence','Unavailable sources','Checked UTC'];
 const rows=sheet.rows.map((row,i)=>{const h=hosts[i];return [String(i+1),...row,h,String(counts.get(h)||0),...(results[h]||[!h?'Invalid':batch.includes(h)?'Checking':'Outside preview','','',''])]}).filter(r=>r.join(' ').toLowerCase().includes(filter.toLowerCase()));
 return <div data-clarity-mask="true" data-tool-id={csv?'csv':'batch'} data-capability={csv?'csv':'batch'} data-state={busy?'working':err?'error':done?'success':'idle'} data-operation="check-domains"><ToolFrame id="tool" label="Domain preview" state={busy?'working':err?'error':done?'success':'idle'} input={<div className="ss-stack">{!csv&&<label>One domain per line<textarea data-tool-input="domains" name="domains" id="domains" rows={4} disabled={busy} value={text} onChange={e=>{reset();setFile(null);setText(e.target.value)}}/></label>}
 <label>Upload CSV<input type="file" data-tool-input="file" name="file" id="file" accept=".csv,text/csv" disabled={busy} onChange={async e=>{const f=e.target.files?.[0];if(!f)return;e.target.value='';reset();setText('');setFile(null);try{const parsed=parseList(await f.text(),f.name);if(!parsed)throw Error();setFile(parsed)}catch{error('Use a CSV with headers and consistent columns.')}}}/></label>
 {file&&<label>{file.name} · Domain column<select disabled={busy} value={file.column} onChange={e=>{reset();setFile({...file,column:Number(e.target.value)})}}><option value={-1}>Choose column</option>{file.fields.map((x,i)=><option key={i} value={i}>{x}</option>)}</select></label>}
 <small>First 10 unique domains go to Google Public DNS and the sites themselves. Other fields stay local.</small>
 <button type="submit" data-jtbd-action="check-domains" className="ss-button" data-tool-primary="" data-primary="" disabled={busy} onClick={run}>{busy?'Checking…':'Check my domains'}</button>{err&&<p role="alert">{err}</p>}</div>} result={<div className="ss-stack" data-tool-output="" data-state={busy?'working':done?'complete':'empty'}>
 <strong role="status">{busy?`Checking DNS and public pages · ${done}/${batch.length}`:done?`${done} domains checked`:sheet.rows.length?`${sheet.rows.length} rows · ${unique.length} unique domains`:'CSV preview · original rows + dated evidence'}</strong>
 {busy&&<progress aria-label="Checked domains" value={done} max={batch.length}/>}
 {!!done&&<><label>Filter rows<input type="search" value={filter} onChange={e=>find(e.target.value)}/></label><button disabled={!rows.length} onClick={()=>download([headers,...rows])}>Download preview CSV</button><div className="ss-scroll"><table><thead><tr>{headers.map((x,i)=><th key={i}>{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r[0]} data-result-row="">{r.map((x,i)=><td key={i}>{x}</td>)}</tr>)}</tbody></table></div></>}
 </div>}/></div>
}
