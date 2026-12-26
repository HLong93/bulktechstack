import * as Wave from './Sections';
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
<rect y="154" width="102" height="57" rx="6" fill="var(--accent-soft)" stroke="var(--accent-line)"/><text x="10" y="177">{id}</text><text x="10" y="197">Same UTC</text></g>)}
<rect x="48" y="110" width="264" height="52" rx="8" fill="var(--text)"/><text x="180" y="141" textAnchor="middle" fill="white">1 DoH lookup · stripe.com</text><text x="18" y="271">CSV output · 3 rows · example time</text></svg>}
function PricingTiersSection(){const paused=<><strong>Coming soon</strong><a className="ss-secondary" href="/contact/?topic=launch">Notify me at launch</a></>;return <Plans periods={{month:'Monthly',year:'Yearly · 2 mo free'}}>
<PlanCard name="Free" price="$0" terms="No account required" features={['Preview up to 10 domains','Inspect matched DNS excerpts and see why a row returned no result.']} action={<a className="ss-primary" href="/#tool">Start free</a>}/>
<PlanCard name="One-Time CSV Pack" price="$29" period="once" terms="No subscription or renewal" features={['Up to 1,000 total domains','Keep your original rows and columns in a CSV export.']} action={paused}/>
{(['month','year'] as const).flatMap(billing=>{const yearly=billing==='year';return [
<PlanCard key={'pro'+billing} name="Pro" featured billing={billing} price={yearly?'$40.83':'$49'} period={yearly?'/mo equivalent':'/mo'} terms={yearly?'Billed $490 yearly. Renews yearly.':'Renews monthly. $490/year billed yearly.'} features={['5,000 scans per month','5,000 domains per batch','250 watched domains weekly','CSV export']} action={paused}/>,
<PlanCard key={'agency'+billing} name="Agency" billing={billing} price={yearly?'$82.50':'$99'} period={yearly?'/mo equivalent':'/mo'} terms={yearly?'Billed $990 yearly. Renews yearly.':'Renews monthly. $990/year billed yearly.'} features={['20,000 scans per month','20,000 domains per batch','1,000 watched domains weekly','CSV export and 1 API key']} action={paused}/>]})}</Plans>}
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
 {tool?<HeroTool title={c.h1} intro={home?"Paste a list or upload a CSV to find DNS-verified B2B tech stack signals. A match shows configuration, not active use.":inline(c.heroText)}>{children}</HeroTool>:<Section level={1} title={c.h1} lead={inline(c.heroText)}>{pricing&&<small>Last updated <time dateTime="2026-12-26">December 26, 2026</time></small>}{children}</Section>}
 {c.sections.map((s,i)=>{
 if(s.id==='return'||(s.id==='faq'&&c.faq?.length))return null;
 if(home||route.path==='/contact/')return null;
 const aside=csv&&s.id==='mapping'?<RowRejoinDiagram/>:undefined;
 return <Section key={s.id} id={s.id} title={s.title} lead={inline(s.body)} band={i%2===0} aside={aside}>
 {s.steps&&<Points ordered items={s.steps.map(p=>({title:p.title,text:p.body}))}/>}
 {pricing&&s.id==='plans'?<><p>All prices in USD. Subscriptions renew until canceled.</p><PricingTiersSection/></>:s.items&&<Cards>{s.items.map(p=><article className="bts-card" key={p.title}><h3>{p.title}</h3><p>{inline(p.body)}</p></article>)}</Cards>}
 {s.table&&<div className="ss-scroll"><table><caption>{s.table.caption}</caption><thead><tr>{s.table.columns.map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{s.table.rows.map((r,j)=><tr key={j}>{r.cells.map((x,k)=><td key={k}>{x}</td>)}</tr>)}</tbody></table></div>}
 </Section>})}
 {pricing&&<Wave.PricingSampleBand/>}
 {home&&<><Wave.BentoBand/><Wave.SignalBuyerMatrix/><Wave.WorkflowEvidenceSplit/><Wave.HonestyAndExceptionsGrid/><Wave.OutboundHandoffShowcase/><Wave.HomePricingSnapshot/></>}
 {c.faq?.length?<Section id="faq" title={faq?.title??'Frequently asked questions'} lead={faq?.body&&inline(faq.body)}><Faq items={c.faq.map(f=>({...f,answer:answer(f.answer)}))}/></Section>:null}
 {(closing||pricing||tool)&&<Closing id="return" line={home?"Paste domains or upload a CSV. No account required.":undefined} title={home?"Check your first 10 domains free":closing?.title??'Check your first list free'}  action={<a className="ss-primary" href={tool?'#tool':'/#tool'}>{t.checkList}</a>}/>}
 </>}
export function Contact(p:Props){return <Page {...p}><Cards><Support/><aside className="ss-flow">{p.content.sections.map(s=><article key={s.id} id={s.id} className="wave-panel"><h2>{s.title}</h2><p>{inline(s.body)}</p></article>)}</aside></Cards></Page>}
export function About(p:Props){return <Page {...p}><Cards className="wave-stats">{[['68','Vendor rules'],['2','Email policies'],['0','Website fetches'],['2','Public resolvers']].map(([n,label])=><div className="wave-panel" key={label}><strong className="wave-stat">{n}</strong>{label}</div>)}</Cards><a className="ss-primary" href="/#tool">Check your list</a></Page>}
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
