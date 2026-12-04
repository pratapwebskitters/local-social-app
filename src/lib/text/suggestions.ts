import { t, type Locale } from '$lib/i18n';

const suggestions = [
  'suggestionRiver', 'suggestionFlower', 'suggestionSky',
  'suggestionRain', 'suggestionBird', 'suggestionMorning'
] as const;

export function suggestName(locale: Locale, previous?: string): string {
  const options = suggestions.map((key) => t(key, locale)).filter((name) => name !== previous);
  return options[Math.floor(Math.random() * options.length)];
}
