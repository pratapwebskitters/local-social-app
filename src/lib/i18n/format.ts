const dateTime = new Intl.DateTimeFormat('bn-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata'
});
const number = new Intl.NumberFormat('bn-IN');
const percent = new Intl.NumberFormat('bn-IN', { style: 'percent' });

export const formatDate = (value: string) => dateTime.format(new Date(value));
export const formatNumber = (value: number) => number.format(value);
export const formatProgress = (value: number) => percent.format(value / 100);
