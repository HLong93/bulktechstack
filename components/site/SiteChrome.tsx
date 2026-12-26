'use client';
import type {SiteConfig} from '@/lib/site-config';
import {usePathname} from 'next/navigation';
import {uiStringsFor} from '@/lib/ui-strings';
import {Header,Footer,Brand} from '../Layout';

export function SiteHeader({config,currentPath}: {config: SiteConfig; currentPath?: string}) {
  const pathname = usePathname();
  const path = currentPath ?? pathname;
  const t = uiStringsFor(config.language);
  return <>
    <a href="#main" className="ss-skip">{t.skip}</a>
    <Header className="bts-header"
      brand={<Brand name={t.brand} logo={config.brandLogo ?? '/brand/logo.svg'}/>}
      links={config.nav.map(({href,label}) => <a key={href} href={href}
        aria-current={path === href || path + '/' === href ? 'page' : undefined}>{label}</a>)}
      actions={path !== '/' && <a className="bts-try" href="/#tool">Try free</a>}
    />
  </>;
}

export function SiteFooter({config}: {config: SiteConfig}) {
  return <Footer className="bts-footer" smallprint={<>
    <span>{config.footerNote}</span>
    <span className="bts-update">Updated Dec 2026 · Public DNS-over-HTTPS only</span>
  </>}>
    <div className="bts-footer-brand">
      <Brand name={uiStringsFor(config.language).brand} logo={config.brandLogo ?? '/brand/logo.svg'}/>
      <p>Auditable B2B tech stack signals from public DNS records. Zero website scraping, zero browser-extension blind spots.</p>
      <div className="bts-resolvers"><code>dns.google</code><code>cloudflare-dns.com</code></div>
    </div>
    {config.footerGroups?.map(group => <div key={group.title}>
      <strong>{group.title}</strong>
      {group.links.map(link => <a key={link.href} href={link.href}>{link.label}</a>)}
      {group.title === 'Support' && config.contactEmail && <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>}
    </div>)}
  </Footer>;
}
