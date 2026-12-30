import { useEffect, useRef, useState } from 'react';
import { Check, ChevronUp, Globe, X } from 'lucide-react';
import { allHomePaths, allLanguages, homePaths, languages, type AllLanguage, type Language } from './home';

const labels: Record<AllLanguage, { name: string; menu: string; question: string; action: string; close: string }> = {
  en: { name: 'English', menu: 'Language', question: 'Would you prefer this page in English?', action: 'Switch to English', close: 'Close' },
  es: { name: 'Español', menu: 'Idioma', question: '¿Prefieres ver esta página en español?', action: 'Cambiar a español', close: 'Cerrar' },
  de: { name: 'Deutsch', menu: 'Sprache', question: 'Möchten Sie diese Seite auf Deutsch lesen?', action: 'Zu Deutsch wechseln', close: 'Schließen' },
  fr: { name: 'Français', menu: 'Langue', question: 'Préférez-vous cette page en français ?', action: 'Passer en français', close: 'Fermer' },
  ja: { name: '日本語', menu: '言語', question: 'このページを日本語で表示しますか？', action: '日本語に切り替える', close: '閉じる' },
  pt: { name: 'Português', menu: 'Idioma', question: 'Prefere ver esta página em português?', action: 'Mudar para português', close: 'Fechar' },
};

export function LocaleHint({ lang }: { lang: Language }) {
  const [suggestion, setSuggestion] = useState<Language>();
  // No consent for persistent language preferences: dismiss for this visit only.
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    function refresh() {
      const base = navigator.language?.split('-')[0].toLowerCase();
      setSuggestion(languages.find(code => code === base && code !== lang));
    }
    refresh();
    window.addEventListener('languagechange', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      window.removeEventListener('languagechange', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [lang]);
  if (!suggestion || dismissed) return null;
  const words = labels[suggestion];
  return (
    <aside className="locale-hint" lang={suggestion} aria-label={words.menu}>
      <div className="bts-container">
        <div><span>{words.question}</span><a href={homePaths[suggestion]} hrefLang={suggestion}>{words.action}</a></div>
        <button type="button" aria-label={words.close} onClick={() => {
          setDismissed(true);
          document.getElementById('site-home')?.focus({ preventScroll: true });
        }}><X size={18} aria-hidden="true" /></button>
      </div>
    </aside>
  );
}

export function LanguageMenu({ lang }: { lang: Language }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const words = labels[lang];
  useEffect(() => {
    const details = menu.current!;
    function outside(event: Event) {
      if (details.open && !details.contains(event.target as Node)) details.open = false;
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, []);

  const links = (
    <nav aria-label={words.menu}>
      {allLanguages.map(code => (
        <a key={code} lang={code} hrefLang={code} href={allHomePaths[code]} aria-current={code === lang ? 'page' : undefined}>
          {labels[code].name}{code === lang && <Check size={16} aria-hidden="true" />}
        </a>
      ))}
    </nav>
  );
  return (
    <div className="locale-menu">
      <details ref={menu} onKeyDown={event => {
        if (event.key === 'Escape' && event.currentTarget.open) {
          event.currentTarget.open = false;
          event.currentTarget.querySelector('summary')?.focus();
        }
      }}>
        <summary onClick={event => {
          if (sheet.current?.showModal && window.matchMedia('(max-width: 600px)').matches) {
            event.preventDefault();
            sheet.current.showModal();
          }
        }}>
          <Globe size={16} aria-hidden="true" /><span className="bts-sr-only">{words.menu}: </span>
          {words.name}<ChevronUp size={14} aria-hidden="true" />
        </summary>
        {links}
      </details>
      <dialog ref={sheet} aria-label={words.menu} onClick={event => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}>
        <div><strong>{words.menu}</strong><button type="button" aria-label={words.close} onClick={() => sheet.current?.close()}>
          <X size={18} aria-hidden="true" />
        </button></div>
        {links}
      </dialog>
    </div>
  );
}
