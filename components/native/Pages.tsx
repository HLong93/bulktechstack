import type {NativeRouteProps as Props} from './registry';
import {Header,Footer,Container,Faq,Section} from '../Layout';
import {Support} from './Support';
import type {ReactNode} from 'react';
const links=[['/','Bulk checker'],['/csv-tech-stack-checker/','CSV checker'],['/pricing/','Pricing'],['/about/','How detection works'],['/contact/','Contact'],['/builtwith-alternative/','BuiltWith alternative'],['/wappalyzer-alternative/','Wappalyzer alternative'],['/privacy/','Privacy'],['/cookies/','Cookies'],['/terms/','Terms'],['/refunds/','Refund policy'],['/refund/','Request a refund']];
function nav(start:number,end?:number){return links.slice(start,end).map(([href,label])=><a key={href} href={href}>{label}</a>)}
function Page({content:c,children,route}:Props & {children?:ReactNode}){return <><a href="#main" className="ss-skip">Skip to content</a><Header brand={<a href="/">BulkTechStack</a>} links={nav(1,5)}/><main id="main"><Container><h1>{c.h1}</h1>{children}<p>{c.heroText}</p>{c.sections.map(s=><Section key={s.id} id={s.id} title={s.title} lead={s.body}>{s.steps&&<ol>{s.steps.map(i=><li key={i.title}><strong>{i.title}</strong><p>{i.body}</p></li>)}</ol>}{s.items&&<div className="ss-grid">{s.items.map(i=><article key={i.title}><h3>{i.title}</h3><p>{i.body}</p>{route.path==='/pricing/'&&(i.title==='Free'?<a href="/">Start free</a>:<strong>Coming soon</strong>)}</article>)}</div>}{s.table&&<div className="ss-scroll"><table><caption>{s.table.caption}</caption><thead><tr>{s.table.columns.map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{s.table.rows.map((r,j)=><tr key={j}>{r.cells.map((x,k)=><td key={k}>{x}</td>)}</tr>)}</tbody></table></div>}</Section>)}{c.faq?.length?<Faq items={c.faq}/>:null}</Container></main><Footer>{nav(0)}</Footer></>}
export function Contact(p:Props){return <Page {...p}><Support/></Page>}
export function About(p:Props){return <Page {...p}><a href="/">Check your list</a></Page>}
export function Pricing(p:Props){return <Page {...p}><strong>Free previews are available now. Paid plans are coming soon.</strong></Page>}
export function Terms(p:Props){return <Page {...p}><a href="/privacy/">List privacy</a></Page>}
export function Privacy(p:Props){return <Page {...p}><a href="/cookies/">Cookie policy</a></Page>}
export function Cookies(p:Props){return <Page {...p}><a href="/privacy/">List privacy</a></Page>}
export function Refunds(p:Props){return <Page {...p}><a href="/refund/">Request a refund</a></Page>}
export function Refund(p:Props){return <Page {...p}><a href="/contact/">Contact support</a></Page>}
export function BuiltWith(p:Props){return <Page {...p}><a href="/">Preview a list</a></Page>}
export function Wappalyzer(p:Props){return <Page {...p}><a href="/csv-tech-stack-checker/">Check a CSV</a></Page>}
export {Page};
import {Checker} from './Checker';
export function Home(p:Props){return <Page {...p}><Checker/></Page>}
export function Csv(p:Props){return <Page {...p}><Checker csv/></Page>}
