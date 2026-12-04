import { fail } from '@sveltejs/kit';
import { banAuthor, listReportedItems, requireAdminUi, setReportedItemVisibility } from '$lib/data/moderation.server';
import { isUuid } from '$lib/data/posts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  await requireAdminUi(event);
  return { items: await listReportedItems(event), viewerId: event.locals.session?.id };
};

export const actions: Actions = {
  visibility: async (event) => {
    await requireAdminUi(event);
    const form = await event.request.formData();
    const id = form.get('id');
    const kind = form.get('kind');
    const hidden = form.get('hidden');
    if (!isUuid(id) || (kind !== 'post' && kind !== 'comment') || (hidden !== 'yes' && hidden !== 'no')) {
      return fail(400, { failed: true });
    }
    if (!await setReportedItemVisibility(event, kind, id, hidden === 'yes')) {
      return fail(400, { failed: true });
    }
    return { saved: true };
  },
  ban: async (event) => {
    await requireAdminUi(event);
    const id = (await event.request.formData()).get('author');
    if (!isUuid(id) || !await banAuthor(event, id)) return fail(400, { failed: true });
    return { saved: true };
  }
};
