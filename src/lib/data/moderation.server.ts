import { error, type RequestEvent } from '@sveltejs/kit';
import { postRequest } from './supabase.server';
import type { ReportKind } from './reports';

type ReportedItem = {
  kind: ReportKind;
  target_id: string;
  post_id: string;
  author_id: string;
  author_name: string;
  body: string;
  hidden: boolean;
  banned: boolean;
  report_count: number;
  reasons: string[];
};

export async function requireAdminUi(event: RequestEvent) {
  if (event.locals.profile?.role !== 'admin' || event.locals.profile.is_banned) error(403);
  const response = await postRequest(event)('/rest/v1/feature_flags?select=enabled&key=eq.admin_ui');
  if (!response.ok) error(503);
  const flags: { enabled: boolean }[] = await response.json();
  if (!flags[0]?.enabled) error(404);
}

export async function listReportedItems(event: RequestEvent): Promise<ReportedItem[]> {
  const response = await postRequest(event)('/rest/v1/rpc/admin_report_queue', { method: 'POST', body: {} });
  if (!response.ok) error(response.status === 403 ? 403 : 503);
  return response.json();
}

export async function setReportedItemVisibility(event: RequestEvent, kind: ReportKind, id: string, hidden: boolean) {
  return (await postRequest(event)('/rest/v1/rpc/admin_set_visibility', {
    method: 'POST', body: { item_kind: kind, item_id: id, make_hidden: hidden }
  })).ok;
}

export async function banAuthor(event: RequestEvent, id: string) {
  return (await postRequest(event)('/rest/v1/rpc/admin_ban_author', {
    method: 'POST', body: { account_id: id }
  })).ok;
}
