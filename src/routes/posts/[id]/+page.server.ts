import { signInDestination } from '$lib/data/auth.server';
import { commentHref, commentPage } from '$lib/data/comment-links';
import { schedulePostView, siteOrigin } from '$lib/data/post-engagement.server';
import { postPreview } from '$lib/data/post-preview.server';
import { error, fail, redirect } from '@sveltejs/kit';
import { addComment, commentThreads, isUuid, loadPostDetail, setUpvote, submitReport } from '$lib/data/posts';
import { isRuleIssue } from '$lib/data/rule-failures';
import { isReportReason } from '$lib/data/reports';
import { postRequest } from '$lib/data/supabase.server';
import { normalizeText } from '$lib/text/names';
import type { Actions, PageServerLoad } from './$types';

export const csr = true;

export const load: PageServerLoad = async (event) => {
  const { id } = event.params;
  const session = event.locals.session;
  if (!isUuid(id)) error(404);
  const query = event.url.searchParams;
  const expanded = query.get('replies');
  const at = query.get('at');
  const reply = query.get('reply');
  const focus = isUuid(reply) ? reply : isUuid(at) ? at : null;
  const topPage = commentPage(query.get('comments'));
  const replyPage = commentPage(query.get('replyPage'));
  const request = postRequest(event);
  const [detail, discussion] = await Promise.all([
    loadPostDetail(request, id, session?.id),
    commentThreads(request, id, { topPage, replyPage, expandedRoot: isUuid(expanded) ? expanded : null, focus })
  ]);
  if (!detail || !discussion) error(404);
  const { authorId, ...publicDetail } = detail;
  if (session && signInDestination(event).split('?')[0] === event.url.pathname) signInDestination(event, true);
  const origin = siteOrigin(event.url);
  const preview = await postPreview(event, origin, detail.post);
  schedulePostView(event, id, authorId);
  return { ...publicDetail, discussion, replyTarget: event.locals.settings.replies_enabled && isUuid(reply) && discussion.focusName ? reply : null,
    focusComposer: query.has('comment') || isUuid(reply), replyMissing: event.locals.settings.replies_enabled && isUuid(reply) && !discussion.focusName, ownedByMe: authorId === session?.id, preview, shareUrl: origin + `/posts/${id}`, signedIn: !!session, banned: !!event.locals.profile?.is_banned };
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
    if (isRuleIssue(result)) return fail(400, { issue: result });
    if (result === 'failed') return fail(400, { issue: 'reportFailed' as const });
    if (!commentId && result === 'saved') redirect(303, '/?reported=1');
    return { duplicate: result === 'duplicate' };
  },
  comment: async (event) => {
    const { id } = event.params;
    if (!isUuid(id)) error(404);
    if (event.request.headers.get('origin') !== event.url.origin) error(403);
    if (!event.locals.session) redirect(303, `/sign-in?post=${id}&comment=1`);
    if (event.locals.profile?.is_banned) return fail(403, { issue: 'accountBanned' as const });
    const form = await event.request.formData();
    const body = normalizeText(String(form.get('body') ?? ''), false);
    const parent = form.get('parent');
    if (parent !== null && !isUuid(parent)) return fail(400, { issue: 'replyUnavailable' as const });
    if (!body || [...body].length > 10_000) return fail(400, { body, issue: 'commentTextInvalid' as const });
    const result = await addComment(postRequest(event), id, body, parent);
    if (typeof result === 'string') {
      if (isRuleIssue(result)) return fail(400, { body, issue: result });
      if (result === 'banned') return fail(403, { body, issue: 'accountBanned' as const });
      if (result === 'rateLimited') return fail(429, { body, issue: 'replyRateLimit' as const });
      if (result === 'blocked') return fail(400, { body, issue: 'textBlocked' as const });
      if (result === 'replyUnavailable') return fail(400, { body, issue: 'replyUnavailable' as const });
      return fail(400, { body, issue: 'commentSaveFailed' as const });
    }
    redirect(303, commentHref(id, { at: result.id }, 'comment-' + result.id));
  },
  vote: async (event) => {
    const session = event.locals.session;
    if (!session) redirect(303, `/sign-in?post=${event.params.id}`);
    if (event.locals.profile?.is_banned) return fail(403, { issue: 'accountBanned' as const });
    if (!isUuid(event.params.id)) error(404);
    const form = await event.request.formData();
    const vote = form.get('vote');
    if (vote !== 'yes' && vote !== 'no') return fail(400, { issue: 'voteSaveFailed' as const });
    const result = await setUpvote(postRequest(event), event.params.id, session.id, vote === 'yes');
    if (result !== 'saved') return fail(400, { issue: isRuleIssue(result) ? result : 'voteSaveFailed' as const });
    return { voted: true };
  }
};
