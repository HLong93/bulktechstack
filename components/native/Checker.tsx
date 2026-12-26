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
 return <div data-clarity-mask="true" data-tool-id={csv?'mapped':'bulk'} data-capability={csv?'mapped':'bulk'} data-state={busy?'working':err?'error':reviewed?'success':'idle'} data-operation="check-domains"><ToolFrame id="tool" label="Domain preview" state={busy?'working':err?'error':reviewed?'success':'idle'} input={<div className="ss-stack">
 {!csv&&<label>Public domains · one domain per line<textarea placeholder={'google.com\ncloudflare.com'} data-tool-input="domains" name="domains" id="domains" rows={3} disabled={busy||reading} value={text} onChange={e=>{
   const next=e.target.value;
   if(!next.trim()&&!text)return;
   clearPreview();setFile(null);prefer(-1);setText(next);
   if(upload.current)upload.current.value='';
 }}/></label>}
 <div className="ss-fields"><div className="ss-field"><label className="ss-field-label" htmlFor="csv">{csv?'CSV file':'Or choose a CSV file'}</label>
 <input className="ss-field-control" ref={upload} type="file" data-tool-input="csv" name="csv" id="csv" accept=".csv,text/csv" disabled={busy||reading} onChange={async e=>{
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
 }}/></div>{reading&&<span role="status">Reading CSV…</span>}</div>
 {file&&<strong>Selected CSV: {file.name}</strong>}
 {notice&&<p role="alert">{notice}</p>}
 <div className="ss-fields"><div className="ss-field"><label className="ss-field-label" htmlFor="column">{t.domainColumn}</label><select className="ss-field-control" id="column" name="column" data-tool-input="column" disabled={busy||reading} value={file?.column??preferred} onChange={e=>{const column=Number(e.target.value);
   if(!file){prefer(column);return}
   if(column!==file.column){clearPreview();setFile({...file,column})}}}><option value={-1}>{file?t.chooseColumn:t.autoColumn}</option>{(file?.fields??[t.firstColumn,t.secondColumn]).map((x,i)=><option key={i} value={i}>{x}</option>)}</select></div></div>
 {(err||warning)&&<p role="alert">{err||warning}</p>}
 <small>Google Public DNS (fallback: Cloudflare) checks up to 10 unique domains. Other fields stay local.</small>
 <div className="ss-cluster"><button type="submit" data-jtbd-action="check-domains" className="ss-button" data-tool-primary="" data-primary="" disabled={busy||reading} onClick={run}>{busy?'Checking…':sample?'Check sample domains':'Check my domains'}</button>
 {!csv&&!sample&&<button data-shipsite-example="" type="button" className="ss-button ss-button--secondary" disabled={busy||reading} onClick={()=>{
   clearPreview();setFile(null);prefer(-1);if(upload.current)upload.current.value='';
   setText(sampleDomains);isSample(true);
 }}>Load sample B2B domains</button>}</div></div>} result={<div className="ss-stack" data-tool-output="" data-state={busy?'working':reviewed?'complete':'empty'}>
 <strong role="status">{busy?`Checking public DNS: ${progress}/${batch.length}`:done?`${sample?'Sample check':'Last check'}: ${done} unique domains`:reviewed?`All ${sheet.rows.length} rows invalid · no DNS requests sent. Correct the domains and retry.`:input?.rows.length?`${input.rows.length} rows · ${current.unique.length} unique domains`:'CSV preview · original rows + dated evidence'}</strong>
 {busy&&<progress aria-label="Checked domains" value={progress} max={batch.length}/>}
 {reviewed&&<><label>Filter rows<input type="search" value={filter} onChange={e=>find(e.target.value)}/></label><button disabled={!rows.length} onClick={async()=>{try{await download([headers,...rows],sample?'sample-preview.csv':'preview.csv');reset()}catch{error('Allow downloads and try again.')}}}>Download preview CSV</button><div className="ss-scroll"><table><thead><tr>{headers.map((x,i)=><th key={i}>{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r[0]} data-result-row="">{r.map((x,i)=><td key={i}>{x}</td>)}</tr>)}</tbody></table></div></>}
 {!busy&&!reading&&!err&&rows.length>0&&Object.values(results).some(([status])=>status==='Match'||status==='No signal')&&<p>Was this preview useful? <a href="/contact/">Share feedback</a> without sending your list.</p>}
 </div>}/></div>
}
