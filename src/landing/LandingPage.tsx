import { FileSpreadsheet, SunMoon } from 'lucide-react';
import { LanguageBar } from './LanguageBar';
import { copy } from './copy';
import type { Locale } from './languages';

function Sample({ locale }: { locale: Locale }) {
  const t = copy[locale];
  return (
    <figure className="landing-sample">
      <figcaption>{t.example}</figcaption>
      <svg viewBox="0 0 370 166" role="img" aria-label={t.caption}>
        <g fill="var(--bts-ink-muted)" fontSize="13">
          <text x="6" y="20">CRM ID</text><text x="127" y="20">DNS</text><text x="286" y="20">DMARC</text>
        </g>
        <path d="M0 34H370 M0 116H370" stroke="var(--bts-border-default)" />
        <g stroke="var(--bts-signal)" strokeWidth="1.5" fill="none">
          <path d="M58 56H76L96 76H118 M58 96H76L96 76 M250 76H278 M58 141H118 M250 141H278" />
          {[56, 96, 141].map(y => <circle key={y} cx="54" cy={y} r="3" />)}
          <circle fill="var(--bts-signal)" cx="96" cy="76" r="3" />
        </g>
        <g fill="currentColor" fontSize="15">
          <text x="6" y="61">0041</text><text x="6" y="101">0042</text><text x="6" y="146">0043</text>
          <text x="127" y="81">atlas.example</text><text x="127" y="146">nova.example</text>
          <text x="286" y="81" fill="var(--bts-signal-bright)" fontWeight="600">reject</text>
          <text x="286" y="146" fill="var(--bts-ink-muted)">none</text>
        </g>
      </svg>
      <p>{t.caption}</p>
    </figure>
  );
}

export function LandingPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  return (
    <div className="landing bts-container">
      <header>
        <a className="bts-brand" href="/" hrefLang="en">
          <img src="/favicon.svg" alt="" width="26" height="26" loading="lazy" />
          <span className="bts-brand-name">BulkTechStack</span>
        </a>
        <LanguageBar current={locale} />
        <button id="landing-theme" type="button" aria-label={t.theme} title={t.theme} hidden>
          <SunMoon size={21} aria-hidden="true" />
        </button>
      </header>
      <main>
        <section className="landing-hero">
          <div>
            <h1>{Array.isArray(t.headline) ? t.headline.map(phrase => <span key={phrase}>{phrase}</span>) : t.headline}</h1>
            <p>{t.intro}</p>
            <div className="landing-start">
              <a className="bts-btn bts-btn-primary" href="/csv-tech-stack-checker/" hrefLang="en">
                <FileSpreadsheet size={19} aria-hidden="true" />{t.start}
              </a>
              <strong>{t.free}</strong>
            </div>
            <small>{t.english}</small>
          </div>
          <Sample locale={locale} />
        </section>
        <section className="landing-workflow">
          <h2>{t.workflow}</h2>
          <ol>{t.steps.map(step => <li key={step}>{step}</li>)}</ol>
          <p>{t.caveat}</p>
        </section>
        <section className="landing-pack">
          <div>
            <h2>{t.pack}</h2>
            <p>{t.terms}</p>
            <p>{t.debit}</p>
          </div>
          <div>
            <strong className="bts-mono">{t.price}</strong>
            <a className="bts-btn bts-btn-primary" href="/pricing/" hrefLang="en">{t.pricing}</a>
            <small>{t.english}</small>
          </div>
        </section>
      </main>
      <footer>
        <a href="/privacy/" hrefLang="en">{t.privacy}</a>
        <a href="/terms/" hrefLang="en">{t.legal}</a>
      </footer>
    </div>
  );
}
