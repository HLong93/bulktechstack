import { useEffect, useState } from 'react';
import { Contrast, FileSpreadsheet, Radar } from 'lucide-react';
import { LanguageMenu, LocaleHint } from './Language';
import { copy } from './copy';
import { homePaths, type Translation } from './home';

function toggleTheme() {
  const root = document.documentElement;
  const light = root.dataset.theme !== 'daylight';
  root.dataset.theme = light ? 'daylight' : 'obsidian';
  root.style.colorScheme = light ? 'light' : 'dark';
  root.style.backgroundColor = light ? '#EFEFED' : '#090A0C';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', root.style.backgroundColor);
  try { localStorage.setItem('bts_theme', root.dataset.theme); } catch { /* Storage is optional. */ }
}

function Example({ lang }: { lang: Translation }) {
  const t = copy[lang];
  const rows = lang === 'es' ? [
    ['MX', '10', 'mx1.example.org'], ['MX', '20', 'mx2.example.org'], ['DMARC', 'TXT', 'v=DMARC1; p=none'],
  ] : [
    ['CSV', 'K-104', 'example.org'], ['CSV', 'K-280', 'example.org'], ['MX', '10', 'mx1.example.org'],
  ];
  return (
    <figure className="local-example">
      <figcaption>{t.example}</figcaption>
      <table aria-label={t.example}><tbody>
        {rows.map(([kind, key, value]) => (
          <tr key={key}><th scope="row">{kind}</th><td>{key}</td><td>{value}</td></tr>
        ))}
      </tbody></table>
      <p>{t.caption}</p>
    </figure>
  );
}

export function Landing({ lang }: { lang: Translation }) {
  const t = copy[lang];
  const [interactive, setInteractive] = useState(false);
  useEffect(() => setInteractive(true), []);
  const policyLinks = ['/privacy/', '/terms/', '/refunds/', '/cookies/', '/contact/'];
  const csv = { href: '/csv-tech-stack-checker/', label: t.csv, Icon: FileSpreadsheet };
  const domain = { href: '/', label: t.domain, Icon: Radar };
  const actions = lang === 'es' ? [domain, csv] : [csv, domain];
  return (
    <div className="local-home">
      <a className="bts-skip-link" href="#main-content">{t.skip}</a>
      <LocaleHint lang={lang} />
      <header className="bts-header">
        <div className="bts-container bts-header-inner">
          <a href={homePaths[lang]} id="site-home" className="bts-brand">
            <img src="/favicon.svg" loading="lazy" alt="" width="26" height="26" />
            <span className="bts-brand-name">BulkTechStack</span>
          </a>
          <nav aria-label={t.navigation}>
            <a href="#csv-pack">CSV Pack</a>
            <a href="#faq">FAQ</a>
            {interactive && <button className="bts-btn bts-btn-ghost" type="button" aria-label={t.theme} onClick={toggleTheme}>
              <Contrast size={18} aria-hidden="true" />
            </button>}
          </nav>
        </div>
      </header>
      <main id="main-content">
        <div className="local-hero-band">
          <div className="bts-container local-hero">
            <div>
              <h1 className="bts-display">{t.h1}</h1>
              <p>{t.lead}</p>
              <div className="local-actions">
                {actions.map(({ href, label, Icon }, index) => (
                  <a key={href} href={href} hrefLang="en" aria-describedby="tools-language"
                    className={`bts-btn bts-btn-${index ? 'secondary' : 'primary'}`}>
                    <Icon size={16} aria-hidden="true" />{label}
                  </a>
                ))}
                <small id="tools-language">{t.english}</small>
              </div>
            </div>
            <Example lang={lang} />
          </div>
          <div className="bts-container">
            <ul className="local-facts">{t.badges.map(item => <li key={item}>{item}</li>)}</ul>
          </div>
        </div>
        <div className="bts-container local-sections">
          <section>
            <h2>{t.headings[0]}</h2>
            <div className="local-features">
              {t.features.map(([title, body]) => <div key={title} className="local-feature-cell"><h3>{title}</h3><p>{body}</p></div>)}
            </div>
          </section>
          <section>
            <h2>{t.headings[1]}</h2>
            <ol className="local-steps">{t.steps.map(step => <li key={step}>{step}</li>)}</ol>
          </section>
          <section id="csv-pack">
            <h2>{t.headings[2]}</h2>
            <div className="local-pack-plate">
              <div className="local-pack-head">
                <h3 className="bts-mono">CSV Pack · $29</h3>
                <span className="bts-badge bts-badge-signal bts-mono">5 × 250 hosts</span>
              </div>
              <p>{t.offer}</p>
              <p className="local-pack-trust">{t.trust}</p>
              <div className="local-actions">
                <a className="bts-btn bts-btn-primary" href="/pricing/" hrefLang="en" aria-describedby="pricing-language">{t.pricing}</a>
                <small id="pricing-language">{t.english}</small>
              </div>
            </div>
          </section>
          <section id="faq">
            <h2>{t.headings[3]}</h2>
            <div className="local-faq-list">{t.faq.map(([question, answer]) => (
              <article key={question}><h3>{question}</h3><p>{answer}</p></article>
            ))}</div>
          </section>
        </div>
      </main>
      <footer className="bts-footer">
        <div className="bts-container">
          <nav aria-label={t.legal}>
            {policyLinks.map((path, i) => <a key={path} href={path} hrefLang="en" aria-describedby="legal-language">{t.policies[i]}</a>)}
            <small id="legal-language">{t.english}</small>
          </nav>
          <LanguageMenu lang={lang} />
        </div>
      </footer>
    </div>
  );
}
