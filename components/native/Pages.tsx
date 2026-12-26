import type {NativeRouteProps as Props} from './registry';
import {Container,Faq,Section,inline} from '../Layout';
import {Support} from './Support';
import type {ReactNode} from 'react';
import {SiteHeader,SiteFooter} from '../site/SiteChrome';
import {uiStringsFor} from '@/lib/ui-strings';
const t=uiStringsFor('en');
function Page({content:c,children,route,config}:Props & {children?:ReactNode}){return <><SiteHeader config={config} currentPath={route.path}/><main id="main"><Container><h1>{c.h1}</h1>{children}<p>{inline(c.heroText)}</p>{c.sections.map(s=><Section key={s.id} id={s.id} title={s.title} lead={s.body}>{s.steps&&<ol>{s.steps.map(i=><li key={i.title}><strong>{i.title}</strong><p>{inline(i.body)}</p></li>)}</ol>}{s.items&&<div className="ss-grid">{s.items.map(i=><article key={i.title}><h3>{i.title}</h3><p>{inline(i.body)}</p>{route.path==='/pricing/'&&(i.title.startsWith('Free ')?<a href="/">{t.start}</a>:<strong>{t.paused}</strong>)}</article>)}</div>}{s.table&&<div className="ss-scroll"><table><caption>{s.table.caption}</caption><thead><tr>{s.table.columns.map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{s.table.rows.map((r,j)=><tr key={j}>{r.cells.map((x,k)=><td key={k}>{x}</td>)}</tr>)}</tbody></table></div>}</Section>)}{route.path==='/pricing/'&&<Section id="sample" title="Try five domains before choosing a plan"><p>In the <a href="/#tool">free checker</a>, select “Load sample B2B domains”, then “Check my domains”. You’ll check stripe.com, linear.app, figma.com, vercel.com and hubspot.com. Compare each match with its DNS evidence. Records can change, and configuration doesn’t prove active use.</p><p>For a one-off list of 1,000 domains, the Pack covers the batch. To watch 250 domains weekly for changes, compare Pro instead. Paid plans are coming soon.</p></Section>}{c.faq?.length?<Faq items={c.faq}/>:null}{['/','/csv-tech-stack-checker/'].includes(route.path)&&<a href="#tool">{t.checkList}</a>}</Container></main><SiteFooter config={config}/></>}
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
