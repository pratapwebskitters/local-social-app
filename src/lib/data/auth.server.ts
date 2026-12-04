import { error, type RequestEvent } from '@sveltejs/kit';
import { postReturnPath, returnPostCookie } from './post-navigation';
import { isUuid } from './posts';
import { supabaseRequest, supabaseUrl } from './supabase.server';

const accessCookie = 'egra-access';
const refreshCookie = 'egra-refresh';
const signedOutCookie = 'egra-signed-out';
const verifierCookie = 'egra-pkce';
const sessionPath = '/';
const callbackPath = '/auth/callback';

type Session = { id: string; accessToken: string };
type Tokens = { access_token: string; refresh_token: string; expires_in: number };

function cookieOptions(event: RequestEvent, path: string, maxAge: number) {
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(event.url.hostname);
  return {
    path, maxAge, httpOnly: true, sameSite: 'lax' as const,
    secure: event.url.protocol === 'https:' || !loopback
  };
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function googleSignInUrl(event: RequestEvent): Promise<URL> {
  const authorize = supabaseUrl('/auth/v1/authorize');
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));

  event.cookies.set(verifierCookie, verifier, cookieOptions(event, callbackPath, 600));
  const target = event.url.searchParams.get('post');
  if (isUuid(target)) event.cookies.set(returnPostCookie, target + (event.url.searchParams.has('comment') ? ':comment' : ''), cookieOptions(event, sessionPath, 600));
  else event.cookies.delete(returnPostCookie, cookieOptions(event, sessionPath, 0));
  authorize.search = new URLSearchParams({
    provider: 'google',
    redirect_to: new URL(callbackPath, event.url).href,
    code_challenge: base64url(new Uint8Array(challenge)),
    code_challenge_method: 's256'
  }).toString();
  return authorize;
}

function saveTokens(event: RequestEvent, tokens: Tokens) {
  const accessAge = Math.max(1, Math.floor(tokens.expires_in) - 30);
  event.cookies.set(accessCookie, tokens.access_token, cookieOptions(event, sessionPath, accessAge));
  event.cookies.set(refreshCookie, tokens.refresh_token, cookieOptions(event, sessionPath, 30 * 24 * 3600));
}

function clearTokens(event: RequestEvent) {
  event.cookies.delete(accessCookie, cookieOptions(event, sessionPath, 0));
  event.cookies.delete(refreshCookie, cookieOptions(event, sessionPath, 0));
}

async function exchangeTokens(
  event: RequestEvent,
  grant: 'pkce' | 'refresh_token',
  body: object
): Promise<Tokens | null> {
  const response = await supabaseRequest(event.fetch, `/auth/v1/token?grant_type=${grant}`, {
    method: 'POST',
    body
  });
  if ([400, 401, 403, 404, 422].includes(response.status)) return null;
  if (!response.ok) error(503);
  const tokens: Tokens = await response.json();
  if (!tokens.access_token || !tokens.refresh_token || !Number.isFinite(tokens.expires_in)) error(503);
  return tokens;
}

export async function finishGoogleSignIn(event: RequestEvent): Promise<boolean> {
  const verifier = event.cookies.get(verifierCookie);
  const code = event.url.searchParams.get('code');
  event.cookies.delete(verifierCookie, cookieOptions(event, callbackPath, 0));
  if (!verifier || !code) return false;

  const tokens = await exchangeTokens(event, 'pkce', { auth_code: code, code_verifier: verifier });
  if (!tokens) return false;
  saveTokens(event, tokens);
  return true;
}

async function verifyUser(event: RequestEvent, accessToken: string): Promise<Session | null> {
  const response = await supabaseRequest(event.fetch, '/auth/v1/user', { accessToken });
  if ([401, 403, 404].includes(response.status)) return null;
  if (!response.ok) error(503);
  const user: { id?: string; identities?: { provider: string }[] } = await response.json();
  if (!user.id || !user.identities?.some(({ provider }) => provider === 'google')) return null;
  return { id: user.id, accessToken };
}

export async function readSession(event: RequestEvent): Promise<Session | null> {
  const accessToken = event.cookies.get(accessCookie);
  if (accessToken) {
    const session = await verifyUser(event, accessToken);
    if (session) return session;
  }

  const refreshToken = event.cookies.get(refreshCookie);
  if (refreshToken) {
    const tokens = await exchangeTokens(event, 'refresh_token', { refresh_token: refreshToken });
    if (tokens) {
      const session = await verifyUser(event, tokens.access_token);
      if (session) {
        saveTokens(event, tokens);
        return session;
      }
    }
  }
  if (accessToken || refreshToken) clearTokens(event);
  return null;
}

export async function signOut(event: RequestEvent) {
  try {
    const session = await readSession(event);
    if (session) {
      await supabaseRequest(event.fetch, '/auth/v1/logout?scope=local', {
        accessToken: session.accessToken,
        method: 'POST'
      });
    }
  } catch {
    // Local sign-out must still work when Supabase is unavailable.
  } finally {
    clearTokens(event);
    event.cookies.delete(returnPostCookie, cookieOptions(event, sessionPath, 0));
    event.cookies.delete(verifierCookie, cookieOptions(event, callbackPath, 0));
  }
}

export function confirmSignOut(event: RequestEvent) {
  event.cookies.set(signedOutCookie, '1', cookieOptions(event, sessionPath, 60));
}

export function takeSignOutConfirmation(event: RequestEvent): boolean {
  if (event.cookies.get(signedOutCookie) !== '1') return false;
  event.cookies.delete(signedOutCookie, cookieOptions(event, sessionPath, 0));
  return !event.locals.session;
}

export function signInDestination(event: RequestEvent, consume = false): string {
  const target = event.cookies.get(returnPostCookie);
  if (consume && target) event.cookies.delete(returnPostCookie, cookieOptions(event, sessionPath, 0));
  return postReturnPath(target);
}
