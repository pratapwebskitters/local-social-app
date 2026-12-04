import tree from '../../../static/locations.v2.json';
import type { Location, LocationTree } from './locations';
import { hasSupabase, supabaseRequest } from './supabase.server';

export const locationTree = tree as LocationTree;


type Labels = Pick<Location, 'id' | 'display_bn' | 'display_en'>;

export async function locationLabels(fetcher: typeof fetch, ids?: string[]): Promise<Labels[]> {
  if (!hasSupabase()) return [];
  const params = new URLSearchParams({ select: 'id,display_bn,display_en' });
  if (ids) params.set('id', 'in.(' + ids.join(',') + ')');
  try {
    const response = await supabaseRequest(fetcher, '/rest/v1/locations?' + params, { signal: AbortSignal.timeout(1500) });
    if (!response.ok) return [];
    const rows: Labels[] = await response.json();
    return rows.filter(row => typeof row.id === 'string' && typeof row.display_bn === 'string' && typeof row.display_en === 'string');
  } catch {
    return [];
  }
}
