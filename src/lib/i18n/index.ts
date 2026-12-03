import bn from './bn.json';
import en from './en.json';

export type TranslationKey = keyof typeof bn;
const messages = { bn, en } satisfies Record<string, Record<TranslationKey, string>>;
export type Locale = keyof typeof messages;

export function t(key: TranslationKey, locale: Locale = 'bn'): string {
  return messages[locale][key];
}
