import { t } from '$lib/i18n';

const suggestions = [
  t('suggestionRiver'), t('suggestionFlower'), t('suggestionSky'),
  t('suggestionRain'), t('suggestionBird'), t('suggestionMorning')
];

export function suggestName(previous?: string): string {
  const options = suggestions.filter((name) => name !== previous);
  return options[Math.floor(Math.random() * options.length)];
}
