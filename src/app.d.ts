import type { Profile } from '$lib/data/profiles';

declare global {
  namespace App {
    interface Locals {
      session: { id: string; accessToken: string } | null;
      profile: Profile | null;
    }
  }
}

export {};
