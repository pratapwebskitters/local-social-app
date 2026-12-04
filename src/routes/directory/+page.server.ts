import { listBusinesses } from '$lib/data/businesses';
import { hasSupabase, postRequest } from '$lib/data/supabase.server';
import type { PageServerLoad } from './$types';

export const csr = true;

export const load: PageServerLoad = async (event) => {
  const category = event.url.searchParams.get('category');
  const selected = category && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category) ? category : null;
  return {
    selected,
    directory: hasSupabase()
      ? await listBusinesses(postRequest(event), selected)
      : { categories: [], businesses: [] }
  };
};
