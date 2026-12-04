import type { FeedCategory } from '$lib/data/posts';
import type { TranslationKey } from './index';

export const postCategoryLabels = {
  all: 'all', news: 'news', ask: 'ask', events: 'events', alerts: 'alerts'
} as const satisfies Record<FeedCategory, TranslationKey>;

const businessCategories = new Map<string, TranslationKey>([
  ['food', 'directoryFood'], ['grocery', 'directoryGrocery'], ['services', 'directoryServices'],
  ['health', 'directoryHealth'], ['clinic', 'directoryClinic'], ['pharmacy', 'directoryPharmacy'],
  ['coaching', 'directoryCoaching'], ['electrician', 'directoryElectrician'], ['transport', 'directoryTransport']
]);

const verificationLevels: readonly TranslationKey[] = ['verificationNone', 'verificationPhone', 'verificationVisit'];

export const businessCategoryLabel = (category: string): TranslationKey =>
  businessCategories.get(category) ?? 'directoryOther';

export const verificationLabel = (level: number): TranslationKey =>
  verificationLevels[level] ?? 'verificationUnknown';
