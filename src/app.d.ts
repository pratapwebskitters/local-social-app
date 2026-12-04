import type { ViewerProfile } from '$lib/data/profiles';

declare global {
  namespace App {
    interface Locals {
      session: { id: string; accessToken: string } | null;
      profile: ViewerProfile | null;
    }
  }
}

export {};
