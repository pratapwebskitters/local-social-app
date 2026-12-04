import { error, fail, redirect } from '@sveltejs/kit';
import { defaultPostScope, deriveLocationPath } from '$lib/data/locations';
import { locationLabels, locationTree } from '$lib/data/locations.server';
import { isImageFilename, isPreviewFilename, sharePreviewFilename, isPostCategory, isUuid, publishPost } from '$lib/data/posts';
import { postRequest } from '$lib/data/supabase.server';
import { isRuleIssue } from '$lib/data/rule-failures';
import { normalizeText } from '$lib/text/names';
import type { Actions, PageServerLoad } from './$types';

export const csr = true;

function scopes(location: string) {
  const path = deriveLocationPath(locationTree.locations, location);
  if (!path) error(503);
  return path;
}

export const load: PageServerLoad = async (event) => {
  const profile = event.locals.profile;
  if (!profile) redirect(303, '/onboarding');
  const requested = event.url.searchParams.get('category');
  const category = isPostCategory(requested) ? requested : 'news';
  const ancestors = scopes(profile.location_id);
  const live = new Map((await locationLabels(event.fetch, ancestors.map(row => row.id))).map(row => [row.id, row]));
  const path = ancestors.map(row => ({ ...row, ...live.get(row.id) })).map(({ id, level, display_bn, display_en }) => ({ id, level, display_bn, display_en }));
  return { category, banned: profile.is_banned, draftId: crypto.randomUUID(), path, settings: event.locals.settings };
};

export const actions: Actions = {
  default: async (event) => {
    const { session, profile } = event.locals;
    if (!session) redirect(303, '/sign-in');
    if (!profile) redirect(303, '/onboarding');

    if (profile.is_banned) return fail(403, { issue: 'accountBanned' as const });

    const form = await event.request.formData();
    const value = (key: string) => {
      const field = form.get(key);
      return typeof field === 'string' ? field : '';
    };
    const id = value('draft_id');
    const category = value('category');
    const title = normalizeText(value('title'), false);
    const body = normalizeText(value('body'), false);

    if (!isUuid(id) || !isPostCategory(category)) return fail(400, { issue: 'postSaveFailed' as const });
    if (!body || [...body].length > event.locals.settings.post_body_max || [...title].length > event.locals.settings.post_title_max) {
      return fail(400, { issue: 'postTextInvalid' as const });
    }

    const path = scopes(profile.location_id);
    const scope = value('scope') || defaultPostScope(path, category);
    if (!path.some((location) => location.id === scope)) {
      return fail(400, { issue: 'postScopeInvalid' as const });
    }

    const images: string[] = [];
    for (const file of form.getAll('image')) {
      if (typeof file !== 'string' || !isImageFilename(file) || isPreviewFilename(file)) {
        return fail(400, { issue: 'postImagesInvalid' as const });
      }
      images.push(`${session.id}/${file}`);
    }
    if (images.length > event.locals.settings.max_images_per_post || new Set(images).size !== images.length) {
      return fail(400, { issue: 'postImagesInvalid' as const });
    }

    const previewName = value('preview_image');
    const preview = images[0] && isPreviewFilename(previewName) &&
      sharePreviewFilename(images[0]) === `${session.id}/${previewName}` ? `${session.id}/${previewName}` : undefined;
    const published = await publishPost(postRequest(event), { id, category, scope, title, body, images, preview });
    if (typeof published === 'string') {
      if (isRuleIssue(published)) return fail(400, { issue: published });
      const issues = {
        blocked: 'textBlocked', banned: 'accountBanned', rateLimited: 'postRateLimit',
        invalidScope: 'postScopeInvalid', invalidImages: 'postImagesInvalid', replyUnavailable: 'postSaveFailed', failed: 'postSaveFailed'
      } as const;
      return fail(published === 'banned' ? 403 : published === 'rateLimited' ? 429 : 400, {
        issue: issues[published]
      });
    }
    redirect(303, `/posts/${published.id}`);
  }
};
