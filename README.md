# Egra Community

Bengali-first mobile PWA scaffold for Egra subdivision. The Feed (`/`), Directory
and Profile use Bengali by default. Google sign-in and onboarding use Supabase Auth
and the profile table.

## Setup

1. Install Node.js 22.12 or newer and run `npm ci`.
2. Copy `.env.example` to `.env` to enable sign-in. Set `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` from your project's API
   settings. Keep service-role and OAuth client secrets out of public variables.
3. Run `npm run dev` and open the local URL printed by Vite.

### Google sign-in

1. Apply the database migrations and import the locations before signing in.
2. Create a Google OAuth web client. Add the callback URL shown by Supabase
   (typically `https://<project-ref>.supabase.co/auth/v1/callback`) to the
   client's authorized redirect URIs. Enable Google in Supabase Auth and
   enter the OAuth client ID and secret there. Disable the other sign-in providers.
3. In Supabase Auth URL Configuration, set the deployed site URL and add the exact
   app callbacks to the redirect allow list, for example
   `http://localhost:5173/auth/callback` and `https://<app-domain>/auth/callback`.
   Use the actual local origin and port printed by Vite.
4. Set `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` as Cloudflare
   Pages environment variables for the deployed site.

The app exchanges the authorization code using PKCE and keeps the session in
HTTP-only cookies. Signed-in users complete onboarding before accessing community
routes. Anonymous visitors can still read the feed and directory. The profile
form saves the chosen public name, deepest location ID, and consent version.
Review the privacy and terms pages before publishing the first consent version.

## Checks

- `npm run check` runs strict Svelte and TypeScript diagnostics.
- `npm test` checks name validation and location path derivation.
- `npm run build` builds the Cloudflare Pages output. Prerendering uses a local
  Cloudflare emulator that needs permission to bind to loopback.
- `npm run check:size` builds and checks the cold-load JavaScript for the
  server-rendered feed. It sums the gzipped sizes of the initial modules and their
  static dependencies, counting each file once, plus gzipped inline bootstrap
  code. The command fails above 50,000 bytes. It excludes the service worker
  and its background precache, which start after the page load.

## Cloudflare Pages

Set the build command to `npm run check:size` and the output directory to
`.svelte-kit/cloudflare`. The adapter writes the Pages worker and routing files
into that directory. Enable the `nodejs_compat` compatibility flag in Pages
and use HTTPS in production for service worker support.

The production service worker caches the app shell and will precache
`static/locations.v1.json` when the versioned location data is supplied.

## Database migrations and locations

1. Apply the numbered migrations with the Supabase CLI (`supabase db push`
   after `supabase init` and `supabase link --project-ref <project-ref>`). On a running local Supabase stack,
   use `supabase migration up --local`.
2. Install PostgreSQL's `psql` client and configure an operator connection
   using standard libpq settings such as `PGHOST`, `PGPORT`, `PGUSER`,
   `PGDATABASE`, `PGSSLMODE`, and a password file. Run
   `npm run seed:locations` to import [the CSV](data/locations.csv) and
   regenerate `static/locations.v1.json`. The loader uses PostgreSQL 15 or
   newer. Use the database connection details, rather than the Supabase API key.
3. Replace the clearly marked placeholders with verified data before enabling
   any launch zone. Set `is_launch_zone` in the database and rerun the loader
   to include those flags in the export. Keep parent references and slugs
   stable once real location IDs are in use. Seed slugs come from the English
   names and must be globally unique within the CSV. A ward number can be left
   blank while placeholder data is in use.

Location paths are slash-delimited and include the location itself. A post
retains its publishing location and scope. The scope can be the publishing
location or an ancestor.
An omitted scope uses the widest ancestor for alerts and the municipality or
block for questions when available. News and events fall back to the author's
location when callers omit the scope. The new-account quota uses Indian
calendar days and counts successfully created posts even after deletion.

The public profile view is `public_profiles`. Use `moderate_post`,
`moderate_comment`, and `moderate_profile_ban` for scoped moderator actions.
Manage moderator roles and badges as a trusted database operator. App bans block posting, commenting, reporting, and voting. They
use a hash of the verified Google provider identity. Configure Supabase Auth to allow Google sign-in only.

The `images` bucket is private and accepts WebP and JPEG files up to 80 KiB.
Use fresh object names such as `<user-uuid>/<random-id>.webp` and attach up to
two images using slots 1 and 2. Downloads go through the Storage API with RLS.
Unused or abandoned uploads can be removed through Storage.


## Feed and posts

Apply migration `0005_feed_and_publish.sql` before using the feed and composer.
The signed-in feed moves from the viewer's deepest location through its
ancestors. Each area is newest first. Visitors without a location see a public
category overview. Pull down at the top of the feed or use its refresh button
to fetch the latest posts.

The composer compresses up to two photos in the browser to 80 KiB each.
It uses WebP when supported and JPEG as a fallback. Upload progress is shown
per photo. Retry in the same draft to resend only failed uploads. The upload
queue is held in memory, so leaving the composer clears the queue.
