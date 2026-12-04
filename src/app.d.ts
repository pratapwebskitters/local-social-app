import type { Locale } from '$lib/i18n';
import type { ViewerProfile } from '$lib/data/profiles';

declare global {
  namespace App {
    interface Platform {
      ctx?: { waitUntil(promise: Promise<unknown>): void };
    }

    interface Locals {
      locale: Locale;
      session: { id: string; accessToken: string } | null;
      profile: ViewerProfile | null;
    }
  }
}

export {};
