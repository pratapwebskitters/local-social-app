import type { Locale } from './index';

export const localeCookie = 'egra-language';

export function readLocale(value: string | undefined): Locale {
  return value === 'bn' ? 'bn' : 'en';
}

export function languageReturnTo(value: FormDataEntryValue | null, origin: string): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  let target: URL;
  try {
    target = new URL(value, origin);
  } catch {
    return '/';
  }
  if (target.origin !== origin || target.pathname.startsWith('//') || target.pathname === '/language') return '/';
  target.searchParams.delete('lang');
  return target.pathname + target.search;
}
