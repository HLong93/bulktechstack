'use client';
import {useRef,useState} from 'react';
import {ToolFrame} from '../Layout';
import {pasted,prepare,download,parseList,Sheet} from './lists';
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
 function clearPreview(){reset();notify('');isSample(false);set({});save(pasted(''));find('')}
 function rejectUpload(reason:string){
   reset();
   const offerSample=!csv&&!file&&!text.trim();
   if(offerSample){setText(sampleDomains);isSample(true)}
   notify(`${reason} ${offerSample||sample?`Sample domains are shown instead. Paste your own or check the sample.`:file?'Your previous CSV is still selected.':csv?'Choose another file.':'Your pasted list is unchanged.'}`);
 }
 async function run(){
   if(busy||reading)return;
   if(input.column<0){error("Choose the domain column.");return}
   if(!input.rows.length){error("Enter at least one public domain or upload a .csv file with headers.");return}
   reset();advance(0);setBusy(true);
   try{
     const pairs=await Promise.all(batch.map(async h=>{const result=await inspect(h);advance(n=>n+1);return [h,result] as const}));
     save(input);set(Object.fromEntries(pairs));find('');
   }catch{error('DNS check failed. Check your connection and retry.')}
   finally{setBusy(false)}
 }
 const reviewed=sheet.rows.length>0;
 const headers=['Row',...sheet.fields,'Host','Occurrences','Status','Evidence & confidence','Unavailable sources','Checked UTC'];
 const rows=sheet.rows.map((row,i)=>{const h=hosts[i];return [String(i+1),...row,h,String(counts.get(h)||0)+(h&&hosts.indexOf(h)<i?' (Duplicate)':''),...(results[h]||[!h?'Invalid':'Outside preview','','',''])]}).filter(r=>r.join(' ').toLowerCase().includes(filter.toLowerCase()));
 const matched=Object.values(results).filter(([status])=>status==='Match'||status==='Partial match').length;
 const bad=hosts.filter(h=>!h).length,duplicates=hosts.length-bad-counts.size;
 return <div data-clarity-mask="true" data-tool-id={csv?'mapped':'bulk'} data-capability={csv?'mapped':'bulk'} data-state={busy?'working':err?'error':reviewed?'success':'idle'} data-operation="check-domains"><ToolFrame id="tool" label="Domain preview" state={busy?'working':err?'error':reviewed?'success':'idle'} input={<div className="bts-rail">
 <div className="bts-strip">Public DoH · Up to 10 free domains · Local CSV</div>
 {!csv&&<label>Public domains · one domain per line<textarea placeholder={'google.com\ncloudflare.com'} data-tool-input="domains" name="domains" id="domains" rows={4} disabled={busy||reading} value={text} onChange={e=>{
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
   const unsupported='Unsupported file. Choose a .csv file with a header row.';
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
 {notice&&<p className="bts-alert" role="alert">{notice}</p>}
 <label htmlFor="column">{t.domainColumn}<select id="column" name="column" data-tool-input="column" disabled={busy||reading} value={file?.column??preferred} onChange={e=>{const column=Number(e.target.value);
   if(!file){prefer(column);return}
   if(column!==file.column){clearPreview();setFile({...file,column})}}}><option value={-1}>{file?t.chooseColumn:t.autoColumn}</option>{(file?.fields??[t.firstColumn,t.secondColumn]).map((x,i)=><option key={i} value={i}>{x}</option>)}</select></label>
 {(err||warning)&&<p className="bts-alert" role="alert">{err||warning}</p>}
 <small>Google Public DNS (fallback: Cloudflare) checks up to 10 unique domains. Other fields stay local.</small>
 <div className="bts-actions"><button type="submit" data-jtbd-action="check-domains" className="ss-primary bts-primary" data-tool-primary="" data-primary="" disabled={busy||reading} onClick={run}>{busy?'Checking…':sample?'Check sample domains':'Check my domains'}</button>
 {!csv&&!sample&&<button data-shipsite-example="" type="button" className="ss-secondary" disabled={busy||reading} onClick={()=>{
   clearPreview();setFile(null);prefer(-1);if(upload.current)upload.current.value='';
   setText(sampleDomains);isSample(true);
 }}>Load sample B2B domains</button>}</div></div>} result={<div className="bts-pane" data-tool-output="" data-state={busy?'working':reviewed?'complete':'empty'}>
 <div className="bts-stats"><strong role="status">{busy?`Checking public DNS: ${progress}/${batch.length}`:done?`${sample?'Sample check':'Last check'}: ${done} unique domains`:reviewed?`All ${sheet.rows.length} rows invalid · no DNS requests sent. Correct the domains and retry.`:input?.rows.length?`${input.rows.length} rows · ${current.unique.length} unique domains`:'CSV preview · original rows + dated evidence'}</strong>
 {reviewed&&!busy&&<><span className="bts-pill">{done} checked</span><span className="bts-pill" data-tone="green">{matched} matched</span>
 {duplicates>0&&<span className="bts-pill">{duplicates} duplicate</span>}{bad>0&&<span className="bts-pill" data-tone="red">{bad} invalid</span>}</>}
 </div>
 {!reviewed&&!busy&&<>
 <div className="bts-tags">{['TXT','MX','NS+CNAME','_dmarc'].map(tag=><code key={tag}>{tag}</code>)}</div>
 {['Keep original rows and account IDs in order.','Review vendor matches, DNS excerpts and confidence.','Filter and download dated evidence as a CSV.'].map(item=><div key={item} className="bts-check"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m3 10 5 5 9-10"/></svg>{item}</div>)}
 </>}
 {busy&&<progress aria-label="Checked domains" value={progress} max={batch.length}/>}
 {reviewed&&!busy&&<><div className="bts-toolbar"><input type="search" aria-label="Filter rows" placeholder="Filter rows" value={filter} onChange={e=>find(e.target.value)}/><button className="ss-primary bts-export" disabled={!rows.length} onClick={async()=>{try{await download([headers,...rows],sample?'sample-preview.csv':'preview.csv');reset()}catch{error('Allow downloads and try again.')}}}>Download preview CSV</button></div>
 <div className="ss-scroll"><table aria-label="Domain preview results">
 <thead><tr><th>Domain</th><th>Status</th><th>Evidence &amp; confidence</th><th>Checked UTC</th></tr></thead>
 <tbody>{rows.map(r=>{
   const [host,count,status,evidence,failed,utc]=r.slice(-6);
   const tone=status==='Match'?'green':['Partial match','Inconclusive'].includes(status)?'amber':['Invalid','Domain not found'].includes(status)?'red':'slate';
   return <tr key={r[0]} data-result-row="">
    <td><code>#{r[0]}</code> <b>{host||r[sheet.column+1]||'—'}</b>
     {sheet.fields.map((field,i)=>i!==sheet.column&&<span className="bts-meta" key={i}>{field}: {r[i+1]}</span>)}
     {parseInt(count)>1&&<span className="bts-pill">{parseInt(count)}× Duplicate</span>}</td>
    <td><span className="bts-pill" data-tone={tone}>{status}</span>{failed&&<span className="bts-meta">Unavailable: {failed}</span>}</td>
    <td>{evidence?<Signals value={evidence}/>:'—'}</td>
    <td>{utc?<time title={utc} dateTime={utc}>{utc.slice(11,19)} UTC<span className="bts-meta">{utc.slice(0,10)}</span></time>:'—'}</td>
   </tr>
 })}</tbody></table></div>
 {!rows.length&&<span>No rows match this filter.</span>}</>}
 {!busy&&!reading&&!err&&rows.length>0&&Object.values(results).some(([status])=>status==='Match'||status==='No signal')&&<p>Was this preview useful? <a href="/contact/">Share feedback</a> without sending your list.</p>}
 </div>}/></div>
}

function Signals({value}:{value:string}){
 // DMARC excerpts can themselves contain semicolons.
 const signals=value.split(/(?<=\((?:high|medium|low)\)); /).map(full=>{
   const [,vendor,type,excerpt,confidence]=full.match(/^(.+?) · ([^:]+): ([\s\S]*) \((high|medium|low)\)$/)??[full,full,'','','low'];
   return {full,vendor,type,excerpt,confidence,rank:['high','medium','low'].indexOf(confidence)};
 }).sort((a,b)=>a.rank-b.rank);
 const chips=signals.map(({full,vendor,type,excerpt,confidence},i)=><span className="bts-chip" key={i} title={full}>
   <span className="bts-dot" data-confidence={confidence} role="img" aria-label={`${confidence} confidence`}/>
   <b>{vendor}</b><code>{type}</code><span>{excerpt.trim()}</span>
 </span>);
 return <><div className="bts-chips">{chips.slice(0,4)}</div>
 {chips.length>4&&<details className="bts-more"><summary>+{chips.length-4} more signals</summary><div className="bts-chips">{chips.slice(4)}</div></details>}</>
}
