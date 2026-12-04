import { env } from '$env/dynamic/public';
import { error, type RequestEvent } from '@sveltejs/kit';

export function hasSupabase(): boolean {
  return Boolean(env.PUBLIC_SUPABASE_URL && env.PUBLIC_SUPABASE_ANON_KEY);
}

export function supabaseUrl(path: string): URL {
  if (!env.PUBLIC_SUPABASE_URL || !env.PUBLIC_SUPABASE_ANON_KEY) error(503);
  return new URL(path, env.PUBLIC_SUPABASE_URL);
}

export async function supabaseRequest(
  fetcher: typeof fetch,
  path: string,
  options: { accessToken?: string; method?: string; body?: object; binary?: ArrayBuffer; headers?: HeadersInit; signal?: AbortSignal } = {}
): Promise<Response> {
  const url = supabaseUrl(path);
  const headers = new Headers(options.headers);
  headers.set('apikey', env.PUBLIC_SUPABASE_ANON_KEY!);
  const anonKey = env.PUBLIC_SUPABASE_ANON_KEY;
  if (options.accessToken || anonKey?.startsWith('eyJ')) {
    headers.set('Authorization', `Bearer ${options.accessToken ?? anonKey}`);
  }
  if (options.body) headers.set('Content-Type', 'application/json');

  let response: Response;
  try {
    response = await fetcher(url, {
      method: options.method,
      body: options.binary ?? (options.body ? JSON.stringify(options.body) : undefined),
      headers,
      signal: options.signal,
      redirect: 'manual',
      credentials: 'omit'
    });
  } catch {
    error(503);
  }
  if (response.status >= 300 && response.status < 400) error(503);
  return response;
}

export function postRequest(event: Pick<RequestEvent, 'fetch' | 'locals'>) {
  return (path: string, options?: Parameters<typeof supabaseRequest>[2]) =>
    supabaseRequest(event.fetch, path, { ...options, accessToken: event.locals.session?.accessToken });
}
