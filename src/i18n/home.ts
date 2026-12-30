import { canonicalUrl } from '../pageMeta';

// Only the home group has complete translations. Other routes stay monolingual.
export const homePaths = { en: '/', es: '/es/', de: '/de/' } as const;
export const allHomePaths = {
  en: '/',
  es: '/es/',
  de: '/de/',
  fr: '/fr/',
  ja: '/ja/',
  pt: '/pt/',
} as const;
export type Language = keyof typeof homePaths;
export type Translation = Exclude<Language, 'en'>;
export type AllLanguage = keyof typeof allHomePaths;
export const languages = Object.keys(homePaths) as Language[];
export const allLanguages = Object.keys(allHomePaths) as AllLanguage[];
export const alternates = [...allLanguages, 'x-default' as const].map(lang => ({
  lang, href: canonicalUrl(allHomePaths[lang === 'x-default' ? 'en' : lang]),
}));

export function translationAt(path: string): Translation | undefined {
  if (path === '/es' || path === homePaths.es) return 'es';
  if (path === '/de' || path === homePaths.de) return 'de';
}

const validLocaleRoots = new Set<string>(Object.values(allHomePaths));
// Never let a missing localized route fall through to the English SPA shell.
export function missingTranslation(path: string): boolean {
  return /^\/(es|de|fr|ja|pt)\//.test(path) && !validLocaleRoots.has(path);
}
