import { commentHref } from './comment-links';
import { isUuid } from './posts';

export const returnPostCookie = 'egra-return-post';

export function postReturnPath(value: string | null | undefined, comment = false): string {
  const [id, intent] = value?.split(':') ?? [];
  if (!isUuid(id)) return '/';
  return comment || intent === 'comment' ? commentHref(id, { comment: 1 }) : `/posts/${id}`;
}

export function postSignInRetry(value: string | undefined): string {
  const [id, intent] = value?.split(':') ?? [];
  if (!isUuid(id)) return '/sign-in?failed=1';
  return `/sign-in?failed=1&post=${id}${intent === 'comment' ? '&comment=1' : ''}`;
}
