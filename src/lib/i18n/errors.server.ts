import { error } from '@sveltejs/kit';
import { statusMessage, t, type Locale } from './index';

export function localizedError(locale: Locale, status: number): never {
  error(status, t(statusMessage(status), locale));
}
