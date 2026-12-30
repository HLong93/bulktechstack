import { useEffect, useRef } from 'react';
import { Globe2 } from 'lucide-react';
import { languages, rememberBar, type Language } from './languages';

export function LanguageBar({ current }: { current: Language }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (ref.current) return rememberBar(ref.current);
  }, []);
  const label = languages.find(item => item.lang === current)!.label;
  return (
    <details className="language-bar" ref={ref} open>
      <summary aria-label={label}>
        <Globe2 size={17} aria-hidden="true" />
        <span>{label}</span>
        <span className="language-indicator" aria-hidden="true" />
      </summary>
      <nav aria-label={label}>
        {languages.map(({ lang, name, path }) => (
          <a key={lang} lang={lang} hrefLang={lang} href={path} aria-current={lang === current ? 'page' : undefined}>
            {name}
          </a>
        ))}
      </nav>
    </details>
  );
}
