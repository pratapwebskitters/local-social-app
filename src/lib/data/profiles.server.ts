import { error } from '@sveltejs/kit';
import type { Profile, ViewerProfile } from './profiles';
import { supabaseRequest } from './supabase.server';

type Session = { id: string; accessToken: string };

export async function getProfile(fetcher: typeof fetch, session: Session): Promise<ViewerProfile | null> {
  const query = new URLSearchParams({
    select: 'display_name,location_id,role,is_banned,posting_limited_until',
    id: `eq.${session.id}`,
    limit: '1'
  });
  const response = await supabaseRequest(fetcher, `/rest/v1/profiles?${query}`, session);
  if (!response.ok) error(503);
  const profiles: ViewerProfile[] = await response.json();
  return profiles[0] ?? null;
}

export async function createProfile(
  fetcher: typeof fetch,
  session: Session,
  profile: Profile,
  consentVersion: string
): Promise<'created' | 'alreadyExists' | 'rejected' | 'unavailable' | 'closed' | 'readOnly'> {
  const response = await supabaseRequest(fetcher, '/rest/v1/profiles', {
    accessToken: session.accessToken,
    method: 'POST',
    body: {
      id: session.id,
      display_name: profile.display_name,
      location_id: profile.location_id,
      consent_version: consentVersion
    }
  });
  if (response.ok) return 'created';
  if (response.status === 409 && await getProfile(fetcher, session)) return 'alreadyExists';
  if ([400, 403, 409].includes(response.status)) {
    const result = await response.json().catch(() => null);
    if (result?.code === 'EG003') return 'closed';
    if (result?.code === 'EG002') return 'readOnly';
    return 'rejected';
  }
  return 'unavailable';
}
