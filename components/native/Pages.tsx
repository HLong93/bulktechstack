import type {NativeRouteProps as Props} from './registry';
import {HeroTool,Points,Cards,Closing,Plans,PlanCard,Faq,Section,inline} from '../Layout';
import {Support} from './Support';
import type {ReactNode} from 'react';
import {SiteHeader,SiteFooter} from '../site/SiteChrome';
import {uiStringsFor} from '@/lib/ui-strings';
const t=uiStringsFor('en');

function RowRejoinDiagram(){return <svg className="bts-diagram" viewBox="0 0 360 286" role="img" aria-label="Three CRM accounts share one domain check. All three IDs return with the same UTC timestamp, illustrated.">
<text x="18" y="25">CRM input · Account ID</text>
{['A21','B31','C42'].map((id,i)=><g key={id} transform={'translate('+(18+i*111)+',36)'}>
<rect width="102" height="50" rx="6" fill="var(--secondary-soft)" stroke="var(--secondary-line)"/><text x="10" y="20">{id}</text><text x="10" y="38">stripe.com</text>
<path d={'M51 50V60H'+(162-i*111)+'V74'} fill="none" stroke="var(--secondary)"/>
<path d={'M'+(162-i*111)+' 126V140H51V154'} fill="none" stroke="var(--accent)"/>
<rect y="154" width="102" height="57" rx="6" fill="var(--accent-soft)" stroke="var(--accent-line)"/><text x="10" y="177">{id}</text><text x="10" y="197">14:05 UTC</text></g>)}
<rect x="48" y="110" width="264" height="52" rx="8" fill="var(--text)"/><text x="180" y="141" textAnchor="middle" fill="white">1 DoH lookup · stripe.com</text><text x="18" y="271">CSV output · 3 rows · example time</text></svg>}
function DnsSignalLayersDiagram(){return <svg className="bts-diagram" viewBox="0 0 360 246" role="img" aria-label="Five DNS queries over HTTPS feed 68 B2B SaaS and AI signal rules">
{['TXT','MX','NS','CNAME','_dmarc'].map((label,i)=><g key={label} transform={'translate(16,'+(16+i*44)+')'}><rect width="82" height="36" rx="6" fill="var(--secondary-soft)" stroke="var(--secondary-line)"/><text x="41" y="23" textAnchor="middle" fill="var(--secondary)">{label}</text><path d={'M82 18H100L130 '+(106-i*44)+'H146'} fill="none" stroke="var(--secondary)"/></g>)}
<rect x="162" y="45" width="182" height="154" rx="10" fill="var(--accent-soft)" stroke="var(--accent-line)"/><g textAnchor="middle" fill="var(--accent)"><text x="253" y="98" fontSize="44">68</text><text x="253" y="125">B2B SaaS &amp; AI</text><text x="253" y="143">Signals</text><text x="253" y="178">DoH Only</text></g></svg>}
function Tiers(){const paused=<strong>Coming soon</strong>;return <Plans periods={{month:'Monthly',year:'Yearly · Save 16.7%'}}>
<PlanCard name="Free" price="$0" terms="No account required" features={['Preview up to 10 domains','Inspect matched DNS excerpts and see why a row returned no result.']} action={<a className="ss-primary" href="/#tool">Start free</a>}/>
<PlanCard name="One-Time CSV Pack" price="$29" period="once" terms="No subscription or renewal" features={['1,000 domains per batch and 1,000 total','Keep your original rows and columns in a CSV export.']} action={paused}/>
{(['month','year'] as const).flatMap(billing=>{const yearly=billing==='year';return [
<PlanCard key={'pro'+billing} name="Pro" featured billing={billing} price={yearly?'$40.83':'$49'} period={yearly?'/mo equivalent':'/mo'} terms={yearly?'Billed $490 yearly. Renews yearly.':'Renews monthly.'} features={['5,000 scans per month','5,000 domains per batch','250 watched domains weekly','CSV export']} action={paused}/>,
<PlanCard key={'agency'+billing} name="Agency" billing={billing} price={yearly?'$82.50':'$99'} period={yearly?'/mo equivalent':'/mo'} terms={yearly?'Billed $990 yearly. Renews yearly.':'Renews monthly.'} features={['20,000 scans per month','20,000 domains per batch','1,000 watched domains weekly','CSV export and 1 API key']} action={paused}/>]})}</Plans>}
function answer(text:string){return text.split(/(List Privacy|Refunds and Cancellation|bulk tech stack checker)/ig).map((part,i)=>i%2?<a key={i} href={/^list/i.test(part)?'/privacy/':/^refund/i.test(part)?'/refunds/':'/'}>{part}</a>:part)}
function Page(props:Props & {children?:ReactNode}){
 const {config,route}=props;
 return <>
 <SiteHeader config={config} currentPath={route.path}/>
 <main id="main"><PageContent {...props}/></main>
 <SiteFooter config={config}/>
 </>
}
function PageContent({content:c,children,route}:Props & {children?:ReactNode}){
 const home=route.path==='/', csv=route.path==='/csv-tech-stack-checker/', tool=home||csv, pricing=route.path==='/pricing/';
 const closing=c.sections.find(s=>s.id==='return'), faq=c.sections.find(s=>s.id==='faq');
 return <>
 {tool?<HeroTool title={c.h1} intro={inline(c.heroText)}>{children}</HeroTool>:<Section level={1} title={c.h1} lead={inline(c.heroText)}>{children}</Section>}
 {c.sections.map((s,i)=>{
 if(s.id==='return'||(s.id==='faq'&&c.faq?.length))return null;
 const aside=(home&&s.id==='preview'||csv&&s.id==='mapping')?<RowRejoinDiagram/>:(home&&s.id==='records'||route.path==='/about/'&&s.id==='method')?<DnsSignalLayersDiagram/>:undefined;
 return <Section key={s.id} id={s.id} title={s.title} lead={inline(s.body)} band={i%2===0} aside={aside}>
 {s.steps&&<Points ordered items={s.steps.map(p=>({title:p.title,text:p.body}))}/>}
 {pricing&&s.id==='plans'?<><p>All prices in USD. Subscriptions renew until canceled.</p><Tiers/></>:s.items&&<Cards>{s.items.map(p=><article className="bts-card" key={p.title}><h3>{p.title}</h3><p>{inline(p.body)}</p></article>)}</Cards>}
 {s.table&&<div className="ss-scroll"><table><caption>{s.table.caption}</caption><thead><tr>{s.table.columns.map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{s.table.rows.map((r,j)=><tr key={j}>{r.cells.map((x,k)=><td key={k}>{x}</td>)}</tr>)}</tbody></table></div>}
 </Section>})}
 {pricing&&<Section id="sample" title="One domain, three account rows" aside={<RowRejoinDiagram/>}>
 <p>Save these lines as a CSV. In the <a href="/csv-tech-stack-checker/#tool">free checker</a>, upload it, select Domain and run “Check my domains”. Download the CSV and compare Account IDs.</p>
 <pre>Account ID,Domain{'\n'}A21,stripe.com{'\n'}B31,stripe.com{'\n'}C42,stripe.com</pre>
 <p>Expect one domain check and three rows in order with the same UTC check time. DNS matches can change. The Pack scales this export to 1,000 domains; Pro adds weekly checks for 250 watched domains.</p></Section>}
 {c.faq?.length?<Section id="faq" title={faq?.title??'Frequently asked questions'} lead={faq?.body&&inline(faq.body)}><Faq items={c.faq.map(f=>({...f,answer:answer(f.answer)}))}/></Section>:null}
 {(closing||pricing||tool)&&<Closing id="return" title={closing?.title??'Check your first list free'} line={closing?.body&&inline(closing.body)} action={<a className="ss-primary" href={tool?'#tool':'/#tool'}>{t.checkList}</a>}/>}
 </>}
export function Contact(p:Props){return <Page {...p}><Support/></Page>}
export function About(p:Props){return <Page {...p}><a href="/">Check your list</a></Page>}
export function Pricing(p:Props){return <Page {...p}/>}
export function Terms(p:Props){return <Page {...p}><a href="/privacy/">List privacy</a></Page>}
export function Privacy(p:Props){return <Page {...p}><a href="/cookies/">Cookie policy</a></Page>}
export function Cookies(p:Props){return <Page {...p}><a href="/privacy/">List privacy</a></Page>}
export function Refunds(p:Props){return <Page {...p}><a href="/refund/">Request a refund</a></Page>}
export function Refund(p:Props){return <Page {...p}><a href="/contact/">Contact support</a></Page>}
export function BuiltWith(p:Props){return <Page {...p}><a href="/">Preview a list</a></Page>}
export function Wappalyzer(p:Props){return <Page {...p}><a href="/csv-tech-stack-checker/">Check a CSV</a></Page>}
export {Page};
import {Checker} from './Checker';
export function Home(p:Props){return <Page {...p}><Checker t={t}/></Page>}
export function Csv(p:Props){return <Page {...p}><Checker csv t={t}/></Page>}
