import { chromium, webkit } from 'playwright';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const {SHIPSITE_URL:baseURL, SHIPSITE_BROWSER:engine,SHIPSITE_FIXTURES:manifest}=process.env;
const b=await ({chromium,webkit})[engine].launch();
const report={controls:[],downloads:[],overflow:[],consoleErrors:[],failedRequests:[],realInput:[]};
const check=(name,ok,detail)=>report.controls.push({name,ok,detail});
try{
 for(const width of engine==='chromium'?[1440,390]:[1440]){
 const p=await b.newPage({baseURL,viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390});
 if(width===390)await p.addInitScript(()=>{delete Navigator.prototype.gpu});
 p.on('console',m=>{if(m.type()==='error'&&!/Report Only|report-only mode/i.test(m.text()))report.consoleErrors.push(m.text())});
 p.on('pageerror',e=>report.consoleErrors.push(e.message));
 const failed=r=>{if(new URL(r.url()).origin===new URL(baseURL).origin)report.failedRequests.push(r.url())};p.on('requestfailed',failed);p.on('response',r=>{if(r.status()>=400)failed(r)});
 async function measure(){if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))report.overflow.push(p.url())}
 for(const [tool,url] of [['bulk','/'],['mapped','/csv-tech-stack-checker/']]){
 await p.goto(url);await measure();const go=p.locator('[data-tool-primary]');
 if(width===1440&&manifest&&engine==='chromium'){
 const m=JSON.parse(await readFile(manifest,'utf8')),fixtures=m.assignments.filter(a=>a.tool===tool).map(a=>a.fixture),start=Date.now();let ok=true;
 for(const key of fixtures){const f=m.fixtures[key],file=path.join(process.cwd(),m.dir,f.file);
 if(f.file.endsWith('.txt')){await p.fill('#domains',await readFile(file,'utf8'));await go.click();ok&&=await p.getByRole('alert').filter({hasText:'public domain'}).count()>0}
 else {await p.setInputFiles('#csv',file);await p.getByText('Use a CSV with headers and consistent columns.').waitFor();await go.click();ok&&=await p.locator('[data-result-row]').count()===0}
 }
 report.realInput.push({tool,fixtures,ok:ok&&fixtures.length>0,finished:true,seconds:(Date.now()-start)/1000,detail:'Assigned prose/PDF: invalid-input validation only, not domain data'});
 }
 if(tool==='bulk')await p.fill('#domains','example.org\nexample.org');else{
 await p.setInputFiles('#csv',{name:'accounts.csv',mimeType:'text/csv',buffer:Buffer.from('Account,Address\nA,example.org\nB,example.org')});await p.selectOption('#tool select','1')}
 await go.click();await p.locator('[data-tool-output][data-state=complete]').waitFor();await measure();
 const rows=p.locator('[data-result-row]');check(tool,await rows.count()===2&&/example.org/.test(await rows.last().innerText()),'two original rows');
 if(width===1440){await p.evaluate(()=>scrollTo(0,0));const edge=await p.locator('#tool input,#tool textarea,#tool select,[data-tool-primary],[data-tool-output] button,[data-result-row]:first-child').evaluateAll(es=>Math.max(...es.map(e=>e.getBoundingClientRect().bottom)));check('first screen',edge<=900,String(edge))}
 const search=p.locator('#tool input[type=search]');await search.fill('not-found');check('filter',await rows.count()===0,'empty subset');await search.fill('');
 const pending=p.waitForEvent('download');await p.getByText('Download preview CSV').click();const d=await pending,bytes=await readFile(await d.path()),s=bytes.toString('utf8').replace(/^\uFEFF/,'');report.downloads.push({name:d.suggestedFilename(),ok:s.startsWith('Row,')&&s.split(/\r?\n/).length===3&&s.includes('example.org,2,')&&(tool==='bulk'||s.includes('2,B,example.org')),type:'text/csv',bytes:bytes.length});
 }
 await p.goto('/contact/');await measure();if(width===1440){await p.fill('[name=email]','qa@example.org');await p.fill('[name=message]','Preview verification of contact storage. No reply needed.');await p.click('form[data-shipsite-contact] button');await p.getByText(/Message saved|Message not confirmed/).waitFor();check('contact',/saved/.test(await p.locator('[data-shipsite-status]').innerText()),'D1 confirmation')}
 await p.close();
 }
}catch(e){check('flow',false,e.message.slice(0,350))}finally{await b.close()}
console.log('VERIFY_LIVE '+JSON.stringify(report));if([...report.controls,...report.downloads,...report.realInput].some(c=>!c.ok)||report.overflow.length+report.consoleErrors.length+report.failedRequests.length)process.exitCode=1;
