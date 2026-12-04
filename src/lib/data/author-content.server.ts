import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import { localizedError } from '$lib/i18n/errors.server';
import { isPreviewFilename, isUuid, type PostCategory } from './posts';
import { postRequest } from './supabase.server';

type EditablePost = {
  id: string; title: string | null; body: string; category: PostCategory; created_at: string;
  is_hidden: boolean; post_media: { kind: 'image' | 'og' | 'link'; image_slot: number | null; object_path: string | null }[];
};
type EditableComment = {
  id: string; body: string; created_at: string; is_hidden: boolean;
};

export async function authorContent(event: RequestEvent, id: string, commentId: string | null) {
  const { session, profile, locale } = event.locals;
  if (!isUuid(id) || (commentId !== null && !isUuid(commentId))) error(404);
  if (!session) redirect(303, `/sign-in?post=${id}`);
  if (profile?.is_banned) localizedError(locale, 403);
  const request = postRequest(event);
  const filters = new URLSearchParams({ author_id: `eq.${session.id}`, deleted_at: 'is.null', id: `eq.${commentId ?? id}` });
  if (commentId) {
    filters.set('select', 'id,body,created_at,is_hidden');
    filters.set('post_id', `eq.${id}`);
    const response = await request('/rest/v1/comments?' + filters);
    if (!response.ok) error(503);
    const [comment]: EditableComment[] = await response.json();
    if (!comment) error(404);
    return { comment, post: null };
  }
  filters.set('select', 'id,title,body,category,created_at,is_hidden,post_media(kind,image_slot,object_path)');
  const response = await request('/rest/v1/posts?' + filters);
  if (!response.ok) error(503);
  const [post]: EditablePost[] = await response.json();
  if (!post) error(404);
  return { comment: null, post };
}

export function updateAuthorContent(event: RequestEvent, operation: 'edit' | 'remove', kind: 'post' | 'comment', body: object) {
  return postRequest(event)(`/rest/v1/rpc/author_${operation}_${kind}`, { method: 'POST', body });
}

export async function removeRetiredPreview(event: RequestEvent, path: string) {
  const [owner, filename, extra] = path.split('/');
  if (owner !== event.locals.session?.id || !isPreviewFilename(filename ?? '') || extra !== undefined) return;

  const remove = async () => {
    try {
      const response = await postRequest(event)(`/storage/v1/object/post-previews/${owner}/${filename}`, {
        method: 'DELETE', signal: AbortSignal.timeout(5000)
      });
      if (!response.ok && response.status !== 404) console.warn('Retired preview removal failed; the post purge can retry.');
      await response.body?.cancel();
    } catch {
      console.warn('Retired preview removal failed; the post purge can retry.');
    }
  };
  if (event.platform?.ctx) event.platform.ctx.waitUntil(remove());
  else await remove();
}
