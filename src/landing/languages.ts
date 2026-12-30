export const languages = [
  { lang: 'en', path: '/', name: 'English', label: 'Languages' },
  { lang: 'es', path: '/es/', name: 'Español', label: 'Idiomas' },
  { lang: 'de', path: '/de/', name: 'Deutsch', label: 'Sprachen' },
  { lang: 'fr', path: '/fr/', name: 'Français', label: 'Langues' },
  { lang: 'ja', path: '/ja/', name: '日本語', label: '言語' },
  { lang: 'pt', path: '/pt/', name: 'Português', label: 'Idiomas' },
] as const;

export type Language = typeof languages[number]['lang'];
export type Locale = 'fr' | 'ja' | 'pt';
export const staticLandingLocales: readonly Locale[] = ['fr', 'ja', 'pt'];
export const alternates = [...languages, { lang: 'x-default', path: '/' }] as const;

export function isStaticLandingLocale(lang: string): lang is Locale {
  return lang === 'fr' || lang === 'ja' || lang === 'pt';
}

// Remember only an explicit collapse, never a preferred route or a browser language.
export function rememberBar(bar: HTMLDetailsElement) {
  const key = 'bts_languages_collapsed';
  try { bar.open = localStorage.getItem(key) !== '1'; } catch { /* storage is optional */ }
  const save = () => {
    try {
      if (bar.open) localStorage.removeItem(key);
      else localStorage.setItem(key, '1');
    } catch { /* the native disclosure still works */ }
  };
  bar.addEventListener('toggle', save);
  return () => bar.removeEventListener('toggle', save);
}
