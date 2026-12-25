'use client';
import {useRef,useState} from 'react';
import {ToolFrame} from '../Layout';
import {pasted,prepare,download,parseList,Sheet} from './lists';
const signals=[['Google Workspace','aspmx.l.google.com'],['Microsoft 365','mail.protection.outlook.com'],['Cloudflare','cloudflare.com'],['Shopify','myshopify.com'],['HubSpot','hubspot'],['Salesforce','salesforce.com'],['Vercel','vercel-dns.com']];
async function inspect(h:string){
 const evidence:string[]=[],failed:string[]=[];
 await Promise.all(['MX','CNAME','TXT','NS'].map(async type=>{try{
 const r=await fetch(`https://dns.google/resolve?name=${h}&type=${type}`,{redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4200)});
 if(!r.ok)throw Error();const dns=await r.json();if(dns.Status!==0)throw Error();const source=(dns.Answer||[]).map((x:{data:string})=>x.data).join(' ')
 for(const [tech,marker] of signals)if(source.toLowerCase().includes(marker))evidence.push(`${tech} · ${type}: ${marker} (${type==='TXT'?'low':'medium'})`);
 }catch{failed.push(type)}}));
 return [evidence.length?'Match':failed.length?'Inconclusive':'No signal',evidence.join('; '),failed.join(', '),new Date().toISOString()];
}
export function Checker({csv=false,t}:{csv?:boolean,t:import('@/lib/ui-strings').UiStrings}){
 const [progress,advance]=useState(0);
 const [reading,setReading]=useState(false);
 const [preferred,prefer]=useState(-1);
 const [text,setText]=useState(''),[file,setFile]=useState<Sheet|null>(null),[busy,setBusy]=useState(false),[err,error]=useState(''),[results,set]=useState<Record<string,string[]>>({}),[filter,find]=useState('');
 const upload=useRef<HTMLInputElement>(null);
 const [sheet,save]=useState<Sheet>(pasted(''));
 const input=file??pasted(text);
 const current=prepare(input??pasted('')),batch=current.unique.slice(0,10);
 const invalid=current.hosts.filter(x=>!x).length;
 const warning=input?.column===-1?'Choose the domain column.':invalid?`${invalid} invalid ${invalid===1?'row':'rows'}. ${file?'Check the selected column.':'Enter one public domain per line, like google.com.'} Invalid rows are not checked.`:'';
 const {hosts,counts}=prepare(sheet),done=Object.keys(results).length;
 const ready=!busy&&!reading&&batch.length>0;
 function reset(){error('')}
 function clearPreview(){reset();set({});save(pasted(''));find('')}
 async function run(){
   if(!ready||!input)return;
   reset();advance(0);setBusy(true);
   try{
     const pairs=await Promise.all(batch.map(async h=>{const result=await inspect(h);advance(n=>n+1);return [h,result] as const}));
     save(input);set(Object.fromEntries(pairs));find('');
   }catch{error('DNS check failed. Check your connection and retry.')}
   finally{setBusy(false)}
 }
 const headers=['Row',...sheet.fields,'Host','Occurrences','Status','Evidence & confidence','Unavailable sources','Checked UTC'];
 const rows=sheet.rows.map((row,i)=>{const h=hosts[i];return [String(i+1),...row,h,String(counts.get(h)||0)+(h&&hosts.indexOf(h)<i?' (Duplicate)':''),...(results[h]||[!h?'Invalid':'Outside preview','','',''])]}).filter(r=>r.join(' ').toLowerCase().includes(filter.toLowerCase()));
 return <div data-clarity-mask="true" data-tool-id={csv?'mapped':'bulk'} data-capability={csv?'mapped':'bulk'} data-state={busy?'working':err?'error':done?'success':'idle'} data-operation="check-domains"><ToolFrame id="tool" label="Domain preview" state={busy?'working':err?'error':done?'success':'idle'} input={<div className="ss-stack">
 {!csv&&<label>Public domains · one domain per line<textarea placeholder={'google.com\ncloudflare.com'} data-tool-input="domains" name="domains" id="domains" rows={3} disabled={busy||reading} value={text} onChange={e=>{
   const next=e.target.value;
   if(!next.trim()&&!text)return;
   clearPreview();setFile(null);prefer(-1);setText(next);
   if(upload.current)upload.current.value='';
 }}/></label>}
 <div className="ss-fields"><div className="ss-field"><label className="ss-field-label" htmlFor="csv">{csv?'CSV file':'Or choose a CSV file'}</label>
 <input className="ss-field-control" ref={upload} type="file" data-tool-input="csv" name="csv" id="csv" accept=".csv,text/csv" disabled={busy||reading} onChange={async e=>{
   const f=e.target.files?.[0];
   if(!f){
     if(file){clearPreview();setFile(null);prefer(-1)}
     return;
   }
   clearPreview();setText('');setFile(null);prefer(-1);
   const unsupported='Unsupported file. Choose a .csv file with a header row.';
   if(!/\.csv$/i.test(f.name)||/pdf|^image\/|^audio\/|^video\//i.test(f.type))return error(unsupported);
   setReading(true);
   try{
     const source=await f.text();
     if(/^\s*%PDF-|^PK\x03\x04|\0/.test(source))return error(unsupported);
     const parsed=parseList(source,f.name);
     if(!parsed)throw Error();
     setFile(preferred<0?parsed:{...parsed,column:preferred<parsed.fields.length?preferred:-1});prefer(-1);
   }catch{error('Use a CSV with headers and consistent columns.')}
   finally{setReading(false)}
 }}/></div>{reading&&<span role="status">Reading CSV…</span>}</div>
 <div className="ss-fields"><div className="ss-field"><label className="ss-field-label" htmlFor="column">{t.domainColumn}</label><select className="ss-field-control" id="column" name="column" data-tool-input="column" disabled={busy||reading} value={file?.column??preferred} onChange={e=>{const column=Number(e.target.value);
   if(!file){prefer(column);return}
   if(column!==file.column){clearPreview();setFile({...file,column})}}}><option value={-1}>{file?t.chooseColumn:t.autoColumn}</option>{(file?.fields??[t.firstColumn,t.secondColumn]).map((x,i)=><option key={i} value={i}>{x}</option>)}</select></div></div>
 {(err||warning)&&<p role="alert">{err||warning}</p>}
 <small>Only the first 10 unique domains go to Google Public DNS. Other fields stay local.</small>
 <div className="ss-cluster"><button type="submit" data-jtbd-action="check-domains" className="ss-button" data-tool-primary="" data-primary="" disabled={!ready} onClick={run}>{busy?'Checking…':'Check my domains'}</button></div></div>} result={<div className="ss-stack" data-tool-output="" data-state={busy?'working':done?'complete':'empty'}>
 <strong role="status">{busy?`Checking public DNS: ${progress}/${batch.length}`:done?`Last check: ${done} unique domains`:input?.rows.length?`${input.rows.length} rows · ${current.unique.length} unique domains`:'CSV preview · original rows + dated evidence'}</strong>
 {busy&&<progress aria-label="Checked domains" value={progress} max={batch.length}/>}
 {!!done&&<><label>Filter rows<input type="search" value={filter} onChange={e=>find(e.target.value)}/></label><button disabled={!rows.length} onClick={async()=>{try{await download([headers,...rows]);reset()}catch{error('Allow downloads and try again.')}}}>Download preview CSV</button><div className="ss-scroll"><table><thead><tr>{headers.map((x,i)=><th key={i}>{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r[0]} data-result-row="">{r.map((x,i)=><td key={i}>{x}</td>)}</tr>)}</tbody></table></div></>}
 </div>}/></div>
}
