const dateTime = new Intl.DateTimeFormat('bn-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata'
});
const number = new Intl.NumberFormat('bn-IN');
const percent = {
  bn: new Intl.NumberFormat('bn-IN', { style: 'percent' }),
  en: new Intl.NumberFormat('en-IN', { style: 'percent' })
};

let englishDateTime: Intl.DateTimeFormat | undefined;
const dateFor = (locale: 'bn' | 'en') => locale === 'bn' ? dateTime : (englishDateTime ??= new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata'
}));
export const formatDate = (value: string, locale: 'bn' | 'en' = 'en') => dateFor(locale).format(new Date(value));
export const formatNumber = (value: number, locale: 'bn' | 'en' = 'en') =>
  locale === 'bn' ? number.format(value) : value.toLocaleString('en-IN');
export const formatProgress = (value: number, locale: 'bn' | 'en') => percent[locale].format(value / 100);

const compactCount = {
  en: new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }),
  bn: new Intl.NumberFormat('bn-IN', { notation: 'compact', maximumFractionDigits: 1 })
};

export const formatCompactCount = (value: number, locale: 'bn' | 'en') => compactCount[locale].format(value);
