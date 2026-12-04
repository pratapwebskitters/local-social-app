import type { Locale } from '$lib/i18n';
import type { ViewerProfile } from '$lib/data/profiles';

import type { SiteSettings } from '$lib/data/site-settings';

declare global {
  namespace App {
    interface Platform {
      ctx?: { waitUntil(promise: Promise<unknown>): void };
    }

    interface Locals {
      locale: Locale;
      settings: SiteSettings;
      session: { id: string; accessToken: string } | null;
      profile: ViewerProfile | null;
    }
  }
}

export {};
