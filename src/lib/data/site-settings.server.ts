import { env } from '$env/dynamic/public';
import { defaultSiteSettings, type SiteSettings } from './site-settings';
import { hasSupabase, supabaseRequest } from './supabase.server';

let cache: { origin: string; until: number; value: SiteSettings } | undefined;
let pending: { origin: string; result: Promise<SiteSettings> } | undefined;

export function publicSiteSettings(fetcher: typeof fetch): Promise<SiteSettings> {
  const origin = env.PUBLIC_SUPABASE_URL ?? '';
  if (!hasSupabase()) return Promise.resolve(defaultSiteSettings);
  if (cache?.origin === origin && cache.until > Date.now()) return Promise.resolve(cache.value);
  if (pending?.origin === origin) return pending.result;
  const result = (async () => {
    try {
      const response = await supabaseRequest(fetcher, '/rest/v1/rpc/app_public_settings', {
        method: 'POST', body: {}, signal: AbortSignal.timeout(1500)
      });
      if (response.ok) {
        const value = { ...defaultSiteSettings, ...await response.json() } as SiteSettings;
        cache = { origin, value, until: Date.now() + 30_000 };
        return value;
      }
    } catch { /* Database controls still apply if the optional public cache is unavailable. */ }
    return cache?.origin === origin ? cache.value : defaultSiteSettings;
  })().finally(() => {
    if (pending?.result === result) pending = undefined;
  });
  pending = { origin, result };
  return result;
}
