import { error, fail, redirect } from '@sveltejs/kit';
import { commentHref } from '$lib/data/comment-links';
import { authorContent, removeRetiredPreview, updateAuthorContent } from '$lib/data/author-content.server';
import { ruleIssue } from '$lib/data/rule-failures';
import { isPostCategory, sharePreviewFilename } from '$lib/data/posts';
import { normalizeText } from '$lib/text/names';
import type { Actions, PageServerLoad } from './$types';
import type { RequestEvent } from '@sveltejs/kit';

export const csr = false;

async function subject(event: RequestEvent<{ id: string; operation: string }>) {
  const { id, operation } = event.params;
  if (operation !== 'edit' && operation !== 'delete') error(404);
  const commentId = event.url.searchParams.get('comment');
  const { post, comment } = await authorContent(event, id, commentId);
  const content = comment ?? post!;
  const settings = event.locals.settings;
  const expired = Date.now() >= Date.parse(content.created_at) +
    (comment ? settings.comment_edit_window_minutes * 60_000 : settings.post_edit_window_hours * 60 * 60_000);
  return { id, operation, comment, post, hidden: content.is_hidden, expired };
}

export const load: PageServerLoad = subject;

export const actions: Actions = {
  default: async (event) => {
    if (event.request.headers.get('origin') !== event.url.origin) error(403);
    const { id, operation, comment, post } = await subject(event);
    let body: Record<string, string | string[] | null> = comment
      ? { target: comment.id, parent_post: id } : { target: id };
    if (operation === 'edit') {
      const values = await event.request.formData();
      const text = normalizeText(String(values.get('body') ?? ''), false);
      if (!text || [...text].length > (comment ? 10_000 : event.locals.settings.post_body_max)) {
        return fail(400, { issue: comment ? 'commentTextInvalid' as const : 'postTextInvalid' as const });
      }
      if (post) {
        const title = normalizeText(String(values.get('title') ?? ''), false);
        const category = values.get('category');
        if (!isPostCategory(category) || [...title].length > event.locals.settings.post_title_max) return fail(400, { issue: 'postTextInvalid' as const });
        const removed = values.getAll('remove_image').map(String);
        if (removed.length > 2 || removed.some(path => !post.post_media.some(image => image.kind === 'image' && image.object_path === path))) {
          return fail(400, { issue: 'postImagesInvalid' as const });
        }
        body = { ...body, new_body: text, new_title: title || null, new_category: category, remove_images: removed };
      } else {
        body.new_body = text;
      }
    }
    const result = await updateAuthorContent(event, operation === 'edit' ? 'edit' : 'remove',
      comment ? 'comment' : 'post', body);
    if (!result.ok) {
      const payload = await result.json().catch(() => ({})) as { code?: string; details?: string };
      const configured = ruleIssue(payload);
      if (configured) return fail(payload.code === 'PEG04' ? 429 : 403, { issue: configured });
      switch (payload?.code) {
        case 'PEG01': error(404);
        case 'PEG02': return fail(403, { issue: 'hiddenEditBlocked' as const });
        case 'PEG03': return fail(409, { issue: comment ? 'commentEditExpired' as const : 'postEditExpired' as const });
        case 'PEG04': return fail(429, { issue: 'editRateLimit' as const });
        case 'PAB01': return fail(400, { issue: 'textBlocked' as const });
        case '42501': return fail(403, { issue: 'accessDenied' as const });
        default: return fail(400, { issue: 'contentChangeFailed' as const });
      }
    }
    if (post) {
      const preview = post.post_media.find(media => media.kind === 'og')?.object_path;
      const removed = Array.isArray(body.remove_images) ? body.remove_images : [];
      if (preview && (operation === 'delete' || removed.some(path => sharePreviewFilename(path) === preview))) {
        await removeRetiredPreview(event, preview);
      }
    }
    if (operation === 'delete') {
      event.cookies.set('egra-delete-confirmation', comment ? 'comment' : 'post', {
        path: '/', maxAge: 60, httpOnly: true, sameSite: 'lax',
        secure: event.url.protocol === 'https:' || !['localhost', '127.0.0.1', '[::1]'].includes(event.url.hostname)
      });
      redirect(303, '/');
    }
    redirect(303, comment ? commentHref(id, { at: comment.id }, 'comment-' + comment.id) : `/posts/${id}`);
  }
};
