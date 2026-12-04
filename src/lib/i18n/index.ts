import bn from './bn.json';

export type TranslationKey = keyof typeof bn;
export type Locale = 'bn' | 'en';

export const feedLocale = (params: URLSearchParams): Locale => params.get('lang') === 'en' ? 'en' : 'bn';
type Dictionary = Record<TranslationKey, string>;

let english: Promise<Dictionary> | undefined;
let en: Dictionary | undefined;

export async function loadLocale(locale: Locale): Promise<Dictionary> {
  if (locale === 'bn') return bn;
  english ??= import('./en.json').then(({ default: dictionary }) => {
    en = dictionary;
    return dictionary;
  }).catch((error) => {
    english = undefined;
    throw error;
  });
  return english;
}

export function t(key: TranslationKey, locale: Locale = 'bn'): string {
  return ((locale === 'en' && en) || bn)[key];
}
