export type LocationLevel =
  | 'district' | 'subdivision' | 'municipality' | 'ward'
  | 'block' | 'gram_panchayat' | 'village' | 'para';

export type Location = {
  id: string;
  parent_id: string | null;
  slug: string;
  path: string;
  level: LocationLevel;
  display_bn: string;
  display_en: string;
  is_launch_zone: boolean;
  is_placeholder: boolean;
  bn_verified: boolean;
};

export type LocationTree = { version: 2; locations: Location[] };

export function deriveLocationPath(locations: readonly Location[], id: string): Location[] | null {
  const byId = new Map(locations.map((location) => [location.id, location]));
  const visited = new Set<string>();
  const ancestors: Location[] = [];
  let next: string | null = id;

  while (next !== null) {
    const location = byId.get(next);
    if (!location || visited.has(next)) return null;
    visited.add(next);
    ancestors.push(location);
    next = location.parent_id;
  }

  ancestors.reverse();
  let path = '/';
  for (const location of ancestors) {
    path += `${location.slug}/`;
    if (location.path !== path) return null;
  }
  return ancestors;
}

export function isSelectableLocation(locations: readonly Location[], id: string): boolean {
  const levels = deriveLocationPath(locations, id)?.map(({ level }) => level).join('/');
  return levels === 'district/subdivision/municipality'
    || levels === 'district/subdivision/municipality/ward'
    || levels === 'district/subdivision/block/gram_panchayat'
    || levels === 'district/subdivision/block/gram_panchayat/village'
    || levels === 'district/subdivision/block/gram_panchayat/village/para';
}

export async function loadLocationTree(fetcher: typeof fetch, url: string): Promise<LocationTree> {
  const response = await fetcher(url);
  if (!response.ok) throw new Error('Location tree unavailable');
  const tree: LocationTree = await response.json();
  if (tree.version !== 2 || !Array.isArray(tree.locations)) throw new Error('Invalid location tree');
  return tree;
}

export function defaultPostScope(
  path: readonly Pick<Location, 'id' | 'level'>[],
  category: 'news' | 'ask' | 'events' | 'alerts'
): string {
  const home = path.at(-1)?.id ?? '';
  if (category === 'alerts') return path[0]?.id ?? home;
  if (category === 'ask') {
    return path.find(({ level }) => level === 'municipality' || level === 'block')?.id ?? home;
  }
  return home;
}
