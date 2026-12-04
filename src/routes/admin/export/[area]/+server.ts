import { error } from '@sveltejs/kit';
import { adminFilters, consoleData, requireConsole, type AdminFilters, type AdminRow } from '$lib/data/moderation.server';
import type { RequestHandler } from './$types';

const field = (value: unknown): string => {
  const source = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  const safe = /^[\t\r\n ]*[=+@-]/.test(source) ? "'" + source : source;
  return '"' + safe.replaceAll('"', '""') + '"';
};

export const GET: RequestHandler = async (event) => {
  const area = event.params.area;
  if (area !== 'reports' && area !== 'logs') error(404);
  await requireConsole(event, 'logs');
  const filters = adminFilters(event.url);
  const columns = area === 'logs' ? ['happened_at','actor_name','action','target','old_value','new_value','reason'] as const
    : ['kind','author_name','title','body','report_count','reasons','hidden','deleted','created_at'] as const;
  let page = 1;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(encoder.encode(columns.join(',') + '\r\n')); },
    async pull(controller) {
      const request: AdminFilters = { ...filters, page: page++ };
      const rows = await consoleData<AdminRow[]>(event, area, request);
      if (rows.length) controller.enqueue(encoder.encode(rows.slice(0, 25)
        .map(row => columns.map(column => field(row[column])).join(',')).join('\r\n') + '\r\n'));
      if (rows.length <= 25) controller.close();
    }
  });
  return new Response(stream, { headers: {
    'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="egra-${area}.csv"`
  } });
};
