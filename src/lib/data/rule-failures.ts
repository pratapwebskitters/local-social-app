const messages = {
  EG002: 'readOnlyNotice', EG003: 'signupsClosed', EG004: 'configuredPostLength',
  EG005: 'categoryRoleRequired', EG006: 'postingRestricted', EG007: 'configuredImages',
  EG008: 'authorDeletionDisabled', EG009: 'repliesDisabled'
} as const;

const limits = {
  posts_per_day_new_account: 'postNewDaily', posts_per_day_established: 'postEstablishedDaily',
  comments_per_day: 'commentDaily', likes_per_day: 'likeDaily', reports_per_user_per_day: 'reportDaily'
} as const;
export type RuleIssue = typeof messages[keyof typeof messages] | typeof limits[keyof typeof limits] | 'categoryDaily';

export function ruleIssue(result: { code?: string; details?: string } | null): RuleIssue | undefined {
  if (!result) return;
  const code = result.code ?? '';
  if (Object.hasOwn(messages, code)) return messages[code as keyof typeof messages];
  if (code === 'PEG04') {
    const detail = result.details ?? '';
    if (detail.startsWith('category_limits.')) return 'categoryDaily';
    if (Object.hasOwn(limits, detail)) return limits[detail as keyof typeof limits];
  }
}

export function isRuleIssue(value: string | null): value is RuleIssue {
  return Boolean(value && [...Object.values(messages), ...Object.values(limits), 'categoryDaily'].some(issue => issue === value));
}
