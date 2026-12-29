import { canonicalUrl } from '../pageMeta';

// Only the home group has complete translations. Other routes stay monolingual.
export const homePaths = { en: '/', es: '/es/', de: '/de/' } as const;
export type Language = keyof typeof homePaths;
export type Translation = Exclude<Language, 'en'>;
export const languages = Object.keys(homePaths) as Language[];
export const alternates = [...languages, 'x-default' as const].map(lang => ({
  lang, href: canonicalUrl(homePaths[lang === 'x-default' ? 'en' : lang]),
}));

export function translationAt(path: string): Translation | undefined {
  if (path === '/es' || path === homePaths.es) return 'es';
  if (path === '/de' || path === homePaths.de) return 'de';
}

// Never let a missing localized route fall through to the English SPA shell.
export function missingTranslation(path: string): boolean {
  return /^\/(es|de)\//.test(path) && !translationAt(path);
}
