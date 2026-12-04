import { dev } from '$app/environment';
import { env } from '$env/dynamic/public';
import type { RequestEvent } from '@sveltejs/kit';
import { isUuid } from './posts';
import { postRequest } from './supabase.server';

const browserCookie = 'egra-view-browser';
const robot = /bot\b|crawler|spider|slurp|preview|facebookexternalhit|headless|whatsapp|curl|wget/i;

export function siteOrigin(url: URL): string {
  const configured = env.PUBLIC_SITE_URL;
  if (configured && URL.canParse(configured)) {
    const site = new URL(configured);
    if ((site.protocol === 'https:' || (dev && site.protocol === 'http:')) &&
      !site.username && !site.password && site.pathname === '/' && !site.search && !site.hash) return site.origin;
  }
  if (dev && !configured) return url.origin;
  throw new Error('PUBLIC_SITE_URL must be configured as the canonical HTTPS origin.');
}

export function schedulePostView(event: RequestEvent, postId: string, authorId: string): void {
  const { cookies, locals: { session }, request, url, platform } = event;
  const agent = request.headers.get('user-agent');
  if (request.method !== 'GET' || !agent || robot.test(agent) || session?.id === authorId ||
    request.headers.has('sec-purpose') || request.headers.get('purpose') === 'prefetch') return;

  let guestBrowser: string | null = null;
  if (!session) {
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const saved = cookies.get(browserCookie);
    const valid = saved?.startsWith(day + '/') ? saved.slice(day.length + 1) : null;
    guestBrowser = isUuid(valid) ? valid : crypto.randomUUID();
    if (!valid || valid !== guestBrowser) {
      const midnight = new Date(now);
      midnight.setUTCHours(24, 0, 0, 0);
      cookies.set(browserCookie, day + '/' + guestBrowser, {
        path: '/', expires: midnight, httpOnly: true, sameSite: 'lax',
        secure: url.protocol === 'https:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      });
    }
  }

  const write = postRequest(event)('/rest/v1/rpc/record_post_view', {
    method: 'POST', body: { target_post: postId, guest_browser: guestBrowser }
  }).then(response => response.body?.cancel()).catch(() => {});
  platform?.ctx?.waitUntil(write);
}
