import { error, type RequestEvent } from '@sveltejs/kit';
import { postRequest } from './supabase.server';

import type { AdminSection } from './admin-sections';

export type AdminFilters = { q: string; filter: string; category: string; page: number };

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
export type AdminRow = {
  id: string; key: string; kind: 'post' | 'comment'; body: string; title: string | null;
  author_name: string; author_id: string | null; actor_name: string | null; happened_at: string;
  action: string; target: string; reason: string | null; old_value: Json; new_value: Json;
  created_at: string; category: string; hidden: boolean; deleted: boolean; pinned: boolean;
  banned: boolean; report_count: number; keyword_review: boolean; reasons: Record<string, number>;
  word: string; match_type: string; enabled: boolean; description_en: string; description_bn: string;
  display_name: string; email: string | null; role: string; is_banned: boolean;
  location_en: string; location_bn: string; posting_limited_until: string | null; posts_per_day_override: number | null;
  posts: number; comments: number; reports: number; history: AdminRow[];
  display_en: string; display_bn: string; path: string; slug: string; is_launch_zone: boolean; bn_verified: boolean;
  name_en: string; name_bn: string; location_id: string; address_bn: string | null; phone: string | null;
  whatsapp: string | null; verified_level: number; is_featured: boolean; featured_until: string | null; is_hidden: boolean;
  value: string | number | boolean; default: string | number | boolean; group: string; type: 'int'|'bool'|'text'|'enum';
  min: number | null; max: number | null; choices: string[] | null; label_en: string; label_bn: string;
  changed_by: string | null; updated_at: string; updated_by: string | null;
};

export async function requireConsole(event: RequestEvent, section: AdminSection) {
  const profile = event.locals.profile;
  const admin = profile?.role === 'admin';
  if (profile?.is_banned || (!admin && (profile?.role !== 'moderator' || !['reports', 'posts'].includes(section)))) error(403);
  const response = await postRequest(event)('/rest/v1/feature_flags?select=enabled&key=eq.admin_ui');
  if (!response.ok) error(503);
  const flags: { enabled: boolean }[] = await response.json();
  if (!flags[0]?.enabled) error(404);
  return admin;
}

export function consoleRpc(event: RequestEvent, functionName: string, body: object) {
  return postRequest(event)('/rest/v1/rpc/' + functionName, { method: 'POST', body });
}

export async function consoleData<T>(event: RequestEvent, section: AdminSection | 'location_options',
  filters?: AdminFilters): Promise<T> {
  const response = await consoleRpc(event, 'admin_query', {
    section, query_text: filters?.q ?? '', item_filter: filters?.filter ?? '',
    category_filter: filters?.category ?? '', page_offset: ((filters?.page ?? 1) - 1) * 25
  });
  if (!response.ok) error(response.status === 403 ? 403 : 503);
  return response.json() as Promise<T>;
}

export type Dashboard = Record<string, number> & { categories: Record<string, number> };
let dashboardCache: { value: Dashboard; until: number } | undefined;
export async function consoleDashboard(event: RequestEvent) {
  if (dashboardCache && dashboardCache.until > Date.now()) return dashboardCache.value;
  const value = await consoleData<Dashboard>(event, 'dashboard');
  dashboardCache = { value, until: Date.now() + 30_000 };
  return value;
}
export function invalidateDashboard() { dashboardCache = undefined; }

export function adminFilters(url: URL): AdminFilters {
  const get = (name: string, max: number) => (url.searchParams.get(name) ?? '').trim().slice(0, max);
  const page = get('page', 5);
  return { q: get('q', 120), filter: get('filter', 20), category: get('category', 40),
    page: /^\d+$/.test(page) ? Math.max(1, Math.min(40001, Number(page))) : 1 };
}
