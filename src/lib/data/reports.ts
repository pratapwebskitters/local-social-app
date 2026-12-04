export const reportReasons = ['spam', 'abuse', 'misinformation', 'other'] as const;
export type ReportReason = (typeof reportReasons)[number];
export type ReportKind = 'post' | 'comment';

export function isReportReason(value: unknown): value is ReportReason {
  return reportReasons.some((reason) => reason === value);
}
