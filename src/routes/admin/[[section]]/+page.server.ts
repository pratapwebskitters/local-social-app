import { error, fail, redirect } from '@sveltejs/kit';
import { adminSections, type AdminSection } from '$lib/data/admin-sections';
import { adminFilters, consoleDashboard, consoleData, consoleRpc, invalidateDashboard,
  requireConsole, type AdminRow } from '$lib/data/moderation.server';
import { parseBusinesses } from '../../../../scripts/lib/business-data.mjs';
import { normalizeText } from '$lib/text/names';
import { isUuid } from '$lib/data/posts';
import type { Actions, PageServerLoad } from './$types';

export const csr = false;
const sectionOf = (name: string | undefined): AdminSection => {
  if (!name) return 'dashboard';
  const section = adminSections.find(item => item === name);
  if (!section) error(404);
  return section;
};

export const load: PageServerLoad = async (event) => {
  if (!event.params.section && event.locals.profile?.role === 'moderator') {
    await requireConsole(event, 'reports');
    redirect(303, '/admin/reports');
  }
  const section = sectionOf(event.params.section);
  const admin = await requireConsole(event, section);
  const filters = adminFilters(event.url);
  const items = section === 'dashboard' ? [] : await consoleData<AdminRow[]>(event, section, filters);
  const paginated = !['settings', 'flags'].includes(section);
  return {
    section, admin, filters, items: paginated ? items.slice(0, 25) : items, more: paginated && items.length > 25,
    dashboard: section === 'dashboard' ? await consoleDashboard(event) : null,
    locations: section === 'businesses' ? await consoleData<AdminRow[]>(event, 'location_options') : [],
    viewCountSetting: section === 'flags'
      ? (await consoleData<AdminRow[]>(event, 'settings')).find(row => row.key === 'view_counts_enabled') ?? null : null,
    saved: event.url.searchParams.get('saved') === '1',
    viewerId: admin ? event.locals.session?.id : undefined
  };
};

export const actions: Actions = {
  default: async (event) => {
    if (event.request.headers.get('origin') !== event.url.origin) error(403);
    const section = sectionOf(event.params.section);
    await requireConsole(event, section);
    const fields = await event.request.formData();
    const get = (key: string) => {
      const value = fields.get(key);
      return typeof value === 'string' ? value : '';
    };
    const op = get('op');
    const id = get('id');
    const reason = normalizeText(get('reason'));
    if (op === 'test_keyword' && section === 'keywords') {
      const response = await consoleRpc(event, 'admin_test_keyword', { sentence: normalizeText(get('sentence')) });
      if (!response.ok) return fail(400, { issue: 'adminInvalid' as const });
      return { matches: await response.json() as { word: string; action: string }[] };
    }
    let rpc: string;
    let args: object;
    let confirmation = false;
    switch (op) {
      case 'save_settings':
      case 'reset_settings': {
        if (section !== 'settings') error(403);
        const changes: Record<string, unknown> = {};
        for (const [key, value] of fields) {
          if (!key.startsWith('setting:') || typeof value !== 'string') continue;
          const [, type, name] = key.split(':');
          if (!name || Object.hasOwn(changes, name)) return fail(400, { issue: 'adminInvalid' as const });
          changes[name] = type === 'bool' ? (value === 'true' ? true : value === 'false' ? false : null)
            : type === 'int' ? (/^\d{1,9}$/.test(value) ? Number(value) : null) : value;
        }
        rpc = 'admin_save_settings';
        args = { setting_group: get('group'), changes, reset_group: op === 'reset_settings' };
        confirmation = true;
        break;
      }
      case 'flag':
        if (section !== 'flags') error(403);
        rpc = 'admin_set_flag'; args = { flag_key: get('flag'), new_value: get('enabled') === 'true' };
        confirmation = true;
        break;
      case 'content':
        if (!['posts', 'comments', 'reports'].includes(section) || !isUuid(id)) error(403);
        rpc = 'admin_content_action'; args = { handle: id, operation: get('operation'), reason };
        confirmation = ['delete', 'restore', 'dismiss'].includes(get('operation'));
        break;
      case 'user': {
        if (!['reports', 'users'].includes(section) || !isUuid(id)) error(403);
        const operation = get('operation');
        const raw = get('amount');
        if (!reason) return fail(400, { issue: 'adminReasonRequired' as const });
        if (raw && !/^\d{1,4}$/.test(raw)) return fail(400, { issue: 'adminInvalid' as const });
        rpc = 'admin_user_action'; args = { account_id: id, operation, reason, amount: raw ? Number(raw) : null };
        confirmation = true;
        break;
      }
      case 'keyword':
        if (section !== 'keywords' || (id && !isUuid(id))) error(403);
        rpc = 'admin_keyword_action'; args = { keyword_id: id || null, operation: get('operation'),
          term: normalizeText(get('term')), match: get('match'), effect: get('effect') };
        confirmation = get('operation') === 'remove';
        break;
      case 'location':
        if (section !== 'locations' || !isUuid(id)) error(403);
        rpc = 'admin_save_location'; args = { location_id: id, bn_name: normalizeText(get('name_bn')),
          en_name: normalizeText(get('name_en')), launch: get('launch') === 'on', verified: get('verified') === 'on' };
        break;
      case 'business': {
        if (section !== 'businesses' || (id && !isUuid(id))) error(403);
        const date = get('featured_until');
        if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail(400, { issue: 'adminInvalid' as const });
        rpc = 'admin_save_business';
        args = { business_id: id || null, item: {
          location_id: get('location_id'), name_bn: normalizeText(get('name_bn')), name_en: normalizeText(get('name_en')),
          category: get('category'), address_bn: normalizeText(get('address_bn')), phone: get('phone'),
          whatsapp: get('whatsapp'), verified_level: Number(get('verified_level')), is_hidden: get('hidden') === 'on',
          is_featured: get('featured') === 'on', featured_until: date ? date + 'T23:59:59+05:30' : null
        } };
        break;
      }
      case 'import': {
        if (section !== 'businesses') error(403);
        const file = fields.get('csv');
        if (!file || typeof file === 'string' || file.size > 750_000) return fail(400, { issue: 'adminCsvInvalid' as const });
        const locations = await consoleData<AdminRow[]>(event, 'location_options');
        try {
          args = { listings: parseBusinesses(await file.text(), locations, { prod: true }) };
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : '';
          const line = /\b(?:Line |lines )(\d+)/.exec(message)?.[1];
          return fail(400, { issue: 'adminCsvInvalid' as const, line });
        }
        rpc = 'admin_import_businesses';
        break;
      }
      default: return fail(400, { issue: 'adminInvalid' as const });
    }
    if (confirmation && get('confirmed') !== 'yes') {
      return { pending: Array.from(fields.entries()).filter((entry): entry is [string, string] => typeof entry[1] === 'string') };
    }
    const response = await consoleRpc(event, rpc, args);
    if (!response.ok) {
      const { code, details } = await response.json().catch(() => ({})) as { code?: string; details?: string };
      if (code === 'EG001' && (op === 'save_settings' || op === 'reset_settings') && details) {
        return fail(400, { issue: 'adminInvalid' as const, field: details });
      }
      if (code === 'EG001' && op === 'flag') {
        return fail(400, { issue: 'adminInvalid' as const, field: get('flag') });
      }
      if (code === 'EG002') return fail(403, { issue: 'readOnlyNotice' as const });
      if (code === '42501') return fail(403, { issue: 'accessDenied' as const });
      if (code === 'EG010') return fail(400, { issue: 'adminPinLimit' as const });
      if (code === 'EG011') return fail(400, { issue: 'adminReasonRequired' as const });
      if (op === 'import') return fail(400, { issue: 'adminCsvInvalid' as const });
      return fail(400, { issue: 'adminInvalid' as const });
    }
    invalidateDashboard();
    const next = new URL(event.url);
    next.searchParams.set('saved', '1');
    redirect(303, next.pathname + next.search);
  }
};
