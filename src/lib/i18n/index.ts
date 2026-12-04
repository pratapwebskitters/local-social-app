import bn from './bn.json';
import en from './en.json';

export type TranslationKey = keyof typeof en;
export type Locale = 'bn' | 'en';

const dictionaries: Record<Locale, Record<TranslationKey, string>> = { en, bn };

export function t(key: TranslationKey, locale: Locale = 'en'): string {
  return dictionaries[locale][key];
}

export function statusMessage(status: number): TranslationKey {
  switch (status) {
    case 400: return 'badRequest';
    case 403: return 'accessDenied';
    case 404: return 'notFound';
    case 413: return 'requestTooLarge';
    case 415: return 'unsupportedImage';
    case 502:
    case 503: return 'unavailable';
    default: return 'unexpectedError';
  }
}
