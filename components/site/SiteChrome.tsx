import config from '@/lib/site-config.json';
import {uiStringsFor} from '@/lib/ui-strings';
import {Header,Footer} from '../Layout';
const t=uiStringsFor(config.language);
export function SiteHeader({path}:{path:string}){
 return <><a href="#main" className="ss-skip">{t.skip}</a><Header brand={<a className="stack-name" href="/"><img src={config.brandLogo} width={30} height={30} alt=""/>{t.brand}</a>} links={config.nav.map(({href,label})=><a key={href} href={href} aria-current={path===href?'page':undefined}>{label}</a>)}/></>
}
export function SiteFooter(){
 return <Footer smallprint={config.footerNote}>{config.footerGroups.map(group=><div key={group.title}><strong>{group.title}</strong>{group.links.map(link=><a key={link.href} href={link.href}>{link.label}</a>)}</div>)}</Footer>
}
