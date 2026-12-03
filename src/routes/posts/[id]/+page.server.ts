import { error, fail, redirect } from '@sveltejs/kit';
import { addComment, isUuid, loadPostDetail, setUpvote } from '$lib/data/posts';
import { postRequest } from '$lib/data/supabase.server';
import { normalizeText } from '$lib/text/names';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const { id } = event.params;
  const session = event.locals.session;
  if (!isUuid(id)) error(404);
  const detail = await loadPostDetail(postRequest(event), id, session?.id);
  if (!detail) error(404);
  return { ...detail, signedIn: !!session };
};

export const actions: Actions = {
  comment: async (event) => {
    if (!event.locals.session) redirect(303, '/sign-in');
    if (!isUuid(event.params.id)) error(404);
    const form = await event.request.formData();
    const body = normalizeText(String(form.get('body') ?? ''), false);
    if (!body || [...body].length > 10_000) return fail(400, { issue: 'commentTextInvalid' as const });
    if (!await addComment(postRequest(event), event.params.id, body)) {
      return fail(400, { issue: 'commentSaveFailed' as const });
    }
    return { commented: true };
  },
  vote: async (event) => {
    const session = event.locals.session;
    if (!session) redirect(303, '/sign-in');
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
