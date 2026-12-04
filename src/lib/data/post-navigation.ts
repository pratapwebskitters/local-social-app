import { isUuid } from './posts';

export const returnPostCookie = 'egra-return-post';

export function postReturnPath(id: string | null | undefined): string {
  return isUuid(id) ? `/posts/${id}` : '/';
}
