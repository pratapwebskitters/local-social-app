# Egra Community

Bengali-first mobile PWA scaffold for Egra subdivision. The Feed (`/`), Directory
and Profile render localized empty states. The app has no backend calls yet.

## Setup

1. Install Node.js 22.12 or newer and run `npm ci`.
2. Optionally copy `.env.example` to `.env`. For future Supabase integration,
   set `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` from your project's API
   settings. Keep service-role and OAuth client secrets out of public variables.
3. Run `npm run dev` and open the local URL printed by Vite.

When wiring Google sign-in, create a Google OAuth web client, register the
callback URL shown by Supabase with Google, and enable Google in Supabase Auth
with the OAuth credentials. Set the site URL and allowed application callback
URLs in Supabase Auth for local and deployed environments.

## Checks

- `npm run check` runs strict Svelte and TypeScript diagnostics.
- `npm run build` builds the Cloudflare Pages output. Prerendering uses a local
  Cloudflare emulator that needs permission to bind to loopback.
- `npm run check:size` builds and checks the cold-load JavaScript for the
  prerendered feed. It sums the gzipped sizes of the initial modules and their
  static dependencies, counting each file once, plus gzipped inline bootstrap
  code. The command fails above 50,000 bytes. It excludes the service worker
  and its background precache, which start after the page load.

## Cloudflare Pages

Set the build command to `npm run check:size` and the output directory to
`.svelte-kit/cloudflare`. The adapter writes the Pages worker and routing files
into that directory. Use HTTPS in production for service worker support.

The production service worker caches the app shell and will precache
`static/locations.v1.json` when the versioned location data is supplied.
