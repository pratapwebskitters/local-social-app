import { signInDestination } from '$lib/data/auth.server';
import { schedulePostView, siteOrigin } from '$lib/data/post-engagement.server';
import { error, fail, redirect } from '@sveltejs/kit';
import { addComment, isUuid, loadPostDetail, setUpvote, submitReport } from '$lib/data/posts';
import { isReportReason } from '$lib/data/reports';
import { postRequest } from '$lib/data/supabase.server';
import { normalizeText } from '$lib/text/names';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const { id } = event.params;
  const session = event.locals.session;
  if (!isUuid(id)) error(404);
  const detail = await loadPostDetail(postRequest(event), id, session?.id);
  if (!detail) error(404);
  const { authorId, ...publicDetail } = detail;
  if (session && signInDestination(event) === event.url.pathname) signInDestination(event, true);
  schedulePostView(event, id, authorId);
  return { ...publicDetail, ownedByMe: authorId === session?.id, shareUrl: siteOrigin(event.url) + `/posts/${id}`, signedIn: !!session, banned: !!event.locals.profile?.is_banned };
};

export const actions: Actions = {
  report: async (event) => {
    if (!event.locals.session) redirect(303, '/sign-in');
    if (event.locals.profile?.is_banned) return fail(403, { issue: 'accountBanned' as const });
    const form = await event.request.formData();
    const reason = form.get('reason');
    const commentId = form.get('comment_id');
    const target = commentId ?? event.params.id;
    if (!isReportReason(reason) || !isUuid(target)) return fail(400, { issue: 'reportFailed' as const });

    const result = await submitReport(postRequest(event), commentId ? 'comment' : 'post', target, reason);
    if (result === 'failed') return fail(400, { issue: 'reportFailed' as const });
    if (!commentId && result === 'saved') redirect(303, '/?reported=1');
    return { duplicate: result === 'duplicate' };
  },
  comment: async (event) => {
    if (!event.locals.session) redirect(303, '/sign-in');
    if (!isUuid(event.params.id)) error(404);
    if (event.locals.profile?.is_banned) return fail(403, { issue: 'accountBanned' as const });
    const form = await event.request.formData();
    const body = normalizeText(String(form.get('body') ?? ''), false);
    if (!body || [...body].length > 10_000) return fail(400, { issue: 'commentTextInvalid' as const });
    const result = await addComment(postRequest(event), event.params.id, body);
    if (result !== 'saved') {
      if (result === 'banned') return fail(403, { issue: 'accountBanned' as const });
      return fail(400, { issue: result === 'blocked' ? 'textBlocked' as const : 'commentSaveFailed' as const });
    }
    return { commented: true };
  },
  vote: async (event) => {
    const session = event.locals.session;
    if (!session) redirect(303, `/sign-in?post=${event.params.id}`);
    if (event.locals.profile?.is_banned) return fail(403, { issue: 'accountBanned' as const });
    if (!isUuid(event.params.id)) error(404);
    const form = await event.request.formData();
    const vote = form.get('vote');
    if (vote !== 'yes' && vote !== 'no') return fail(400, { issue: 'voteSaveFailed' as const });
    if (!await setUpvote(postRequest(event), event.params.id, session.id, vote === 'yes')) {
      return fail(400, { issue: 'voteSaveFailed' as const });
    }
    return { voted: true };
  }
};
