'use client';
import type {SiteConfig} from '@/lib/site-config';
import {usePathname} from 'next/navigation';
import {uiStringsFor} from '@/lib/ui-strings';
import {Header,Footer} from '../Layout';
export function SiteHeader({config,currentPath}: {config: SiteConfig; currentPath?: string}){
 const pathname=usePathname();
 const path=currentPath ?? pathname;
 const t=uiStringsFor(config.language);
 return <><a href="#main" className="ss-skip">{t.skip}</a><Header brand={<a className="stack-name" href="/"><img src={config.brandLogo ?? undefined} width={30} height={30} alt=""/>{t.brand}</a>} links={config.nav.map(({href,label})=><a key={href} href={href} aria-current={path===href?'page':undefined}>{label}</a>)}/></>
}
export function SiteFooter({config}: {config: SiteConfig}){
 return <Footer smallprint={config.footerNote}>{config.footerGroups?.map(group=><div key={group.title}><strong>{group.title}</strong>{group.links.map(link=><a key={link.href} href={link.href}>{link.label}</a>)}</div>)}</Footer>
}
