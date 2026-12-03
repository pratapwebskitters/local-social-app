import { isPostCategory, listFeed } from '$lib/data/posts';
import { hasSupabase, postRequest } from '$lib/data/supabase.server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const requested = event.url.searchParams.get('category');
  const category = isPostCategory(requested) ? requested : 'news';
  return {
    category,
    signedIn: !!event.locals.session,
    feed: hasSupabase()
      ? await listFeed(postRequest(event), category, null)
      : { posts: [], next: null }
  };
};
