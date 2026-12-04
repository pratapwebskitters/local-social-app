# Egra Community

Mobile PWA for Egra subdivision. English is the default, and the header switches between English and Bengali. Google sign-in and onboarding use Supabase Auth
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
4. Set `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` as runtime variables in the
   deployed Cloudflare Worker’s settings. Wrangler preserves dashboard variables
   through `keep_vars`. It declares `PUBLIC_SITE_URL` as a public runtime binding.
   Supabase variables are read at runtime and the app currently derives its
   origin from the request URL.

The app exchanges the authorization code using PKCE and keeps the session in
HTTP-only cookies. Signed-in users complete onboarding before accessing community
routes. Anonymous visitors can still read the feed and directory. The profile
form saves the chosen public name, deepest location ID, and consent version.
Review the privacy and terms pages before publishing the first consent version.

## Checks

- `npm run check` runs strict Svelte and TypeScript diagnostics.
- `npm test` checks name validation and location path derivation.
- `npm run build` builds the Cloudflare Workers output. Prerendering uses a local
  Cloudflare emulator that needs permission to bind to loopback.
- `npm run check:size` builds and lists cold-load gzipped JavaScript for the
  feed, offline, privacy, terms, post detail, composer, onboarding, directory,
  and admin. It enforces 15 kB for the feed and read-only pages and 70 kB for
  the five interactive routes. See the [bundle report](docs/bundle-report.md).

## Cloudflare Workers

In the Worker’s **Settings → Builds**, use the repository root and enter:

| Setting | Value |
| --- | --- |
| Build command | `npm run check:size` |
| Deploy command | `npx wrangler deploy` |

The checked-in `wrangler.jsonc` targets the Worker named `local-social-app`.
Match its `name` to the Worker connected in the dashboard. The adapter writes
the Worker entry to `.svelte-kit/cloudflare/_worker.js` and static assets to
`.svelte-kit/cloudflare`, bound as `ASSETS`. Use HTTPS in production for service
worker support.

The production service worker caches the app shell and will precache
`static/locations.v2.json` when the versioned location data is supplied.

## Database migrations and locations

1. Apply the numbered migrations with the Supabase CLI (`supabase db push`
   after `supabase init` and `supabase link --project-ref <project-ref>`). On a running local Supabase stack,
   use `supabase migration up --local`.
2. Install PostgreSQL's `psql` client and configure an operator connection
   using standard libpq settings such as `PGHOST`, `PGPORT`, `PGUSER`,
   `PGDATABASE`, `PGSSLMODE`, and a password file. Run
   `npm run seed:locations` to import [the CSV](data/locations.csv) and
   regenerate `static/locations.v2.json`. The loader uses PostgreSQL 15 or
   newer. Use the database connection details, rather than the Supabase API key.
3. Set launch zones and verification flags in the CSV. Keep explicit slugs and
   parent references stable once location IDs are in use. Each slug must be
   unique within the CSV.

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

The feed and offline shell render on the server. A small standalone script
adds pull-to-refresh and cursor pagination to the feed. The opening feed
defaults to English. The language switch uses a one-year cookie so the server
can render the selected language on the first request.
Run `npm run check:size` for the sorted initial module sizes.


Apply the numbered migrations through `0013_localized_feed_and_directory.sql` before deploying the localized feed and directory.
The signed-in feed moves from the viewer's deepest location through its
ancestors. Each area is newest first. Visitors without a location see posts
scoped to launch subdivisions and their ancestors. The unfiltered feed at `/` shows every category in those scopes. The four category links
filter by category. Apply migrations `0011_guest_feed_scope.sql` and
`0012_all_feed_categories.sql` before deploying the unfiltered feed. Pull down at the top of the feed or use its refresh button
to fetch the latest posts.

The composer compresses up to two photos in the browser to 80 KiB each.
It uses WebP when supported and JPEG as a fallback. Upload progress is shown
per photo. Retry in the same draft to resend only failed uploads. The upload
queue is held in memory, so leaving the composer clears the queue.

## Moderation

Apply migrations 0006 and 0007 for the abuse filter and report dashboard.
Reports are unique per account and item. A third distinct report hides a post
while retaining the post and its reports for review. Comments can be hidden
from the dashboard.

The Bengali and English keyword list lives in
[`0006_abuse_keywords.sql`](supabase/migrations/0006_abuse_keywords.sql).
After deploying it, use a new migration to update the list. The database
checks normalized post titles, post bodies, and comments.

Set `feature_flags.admin_ui` to true to enable `/admin` for accounts with the
`admin` role. The dashboard shows up to 100 recently reported items.

## Business directory

Apply migration `0008_business_directory.sql` and seed locations before importing
businesses. With the same operator connection used for the location seed, run
`npm run seed:businesses` to import [the CSV](data/businesses.csv). It includes
five sample listings marked as placeholders.

For real listings, provide the Bengali display name and address, a category
slug, and a location slug from the location tree. Keep each `listing_key`
stable so a repeat import updates the same listing. Phone is required and WhatsApp is optional. Each supplied number
must be a 10-digit Indian mobile number starting with 6–9. The importer adds
the country code. An invalid number or unknown location rolls back the whole import.

A listing appears as featured while `is_featured` is true and
`featured_until` is in the future. The directory is read-only.

Apply migration `0009_seed_metadata.sql` before running the updated importers.
Pass `-- --prod` to either npm seed command to reject placeholder rows.
Unverified Bengali location names produce a warning. The seed records retain
location and business flags. CSV editorial notes stay in the source files.
Existing records absent from a CSV remain in the database. The location export
includes only rows from the current location CSV. Business verification maps
`none` to 0, `phone_called` to 1, and `visited` to 2.

To exercise repeat imports, run `EGRA_TEST_IMPORT_DATABASE=1 npm test` with
libpq settings pointing to a disposable migrated database.

Apply migration `0010_public_post_image_visibility.sql` before deploying the
public media cache. Visible post images use ETag revalidation on each reuse. Hidden, banned-author,
and deleted images return an uncached 404 at the origin.

For feed scope regression tests, run `EGRA_TEST_FEED_DATABASE=1 npm test`
against an empty disposable Supabase database with all migrations applied.

### Post actions and view counts

Apply `0014_feed_actions_and_views.sql` before deploying feed-card actions.
Likes use the existing upvote storage and RLS. The feed RPC returns likes,
visible comments, the viewer's like state, and views with each post. Comment
links open the detail page at its comments. Set `PUBLIC_SITE_URL` to the
production site origin so Share always uses the canonical URL.

A successful new view costs one asynchronous Supabase RPC request and two
row writes in one transaction: a deduplication record and an atomic post
counter increment. Repeat views and disabled views can still call the RPC,
but write no rows. Feed impressions, detectable bots and signed-in authors'
own visits make no view RPC. An author visiting anonymously is treated as a
guest. Guest deduplication uses a random, HttpOnly browser cookie that
expires at UTC midnight. A guest who clears cookies can be counted again.
The displayed count can lag the current visit because the write is asynchronous.

On the free tier, watch database size, IO and contention on frequently
viewed posts. Each distinct signed-in reader/post pair retains one ledger
row. Expired guest ledger rows can be removed periodically in the SQL
editor without resetting the counters:

```sql
delete from egra_private.guest_post_views
where view_day < (now() at time zone 'UTC')::date;
```

To stop recording new views, disable the flag in the table editor or run:

```sql
update public.feature_flags set enabled = false where key = 'view_counts';
```

Existing view totals remain visible. The anonymous RPC cannot verify whether
a caller has kept its browser cookie, so these counts are approximate and
should not be used as a security or billing signal.

### Author edits and retention

Migration `0015_author_edits_and_deletion.sql` gives authors 24 hours to edit posts
and 15 minutes to edit comments. Post scope is fixed. Post edits retain prior
text, category and edit timestamp for in-scope moderators and administrators.
Successful edits use the existing new-account write allowance of three daily
writes during the first seven days, shared with publishing posts. Removing an
image hides it immediately at the origin and retains its object for purge.

Author deletion is separate from moderator hiding. A fresh request for a
deleted post or its media returns 404. Clients that cached an image under the previous policy can retain it until
that one-hour cache entry expires.

**No purge is scheduled.** Finalize the retention language marked `[FILL IN]`
before enabling automated cleanup. Set `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY` in the process environment through your secret
manager. Preview the first batch with `node scripts/purge-deleted-content.mjs`.
Once approved, append `--apply` to delete eligible items. The runner uses the
Storage API for images, then finalizes the expired database rows. It never
purges posts deleted less than 30 days ago, and leaves posts intact if their
image objects still exist. Post revisions and reports cascade with the post.

An existing always-on machine can run the command on its OS scheduler at no
additional service cost. For example, set a daily cron entry at 02:00 in the
machine's timezone, invoking a restricted wrapper that supplies the two
environment variables and runs `/absolute/path/to/node /absolute/path/to/repo/scripts/purge-deleted-content.mjs --apply`.
Run more batches per day if more than 100 posts or 100 comments expire daily.
A Supabase Cron job can also invoke an Edge Function wrapper within the
project's free quotas. The wrapper must call Storage before the finalizing
RPC. A SQL-only job cannot remove the underlying image files.

### Comment threads

Apply migration `0016_comment_threads.sql` before deploying the threaded
comment UI. Top-level comments keep their oldest-first ordering (20 per
page). Replies are oldest first and collapsed by default (5 per page when
opened). A reply to a reply belongs to the same root and shows the addressed
person's public display name as plain text.

Deleting a root leaves a redacted marker while its visible replies remain.
Moderator hiding keeps a removed marker for a root with otherwise-visible
replies, but suppresses the reply text and counts for that whole thread.
The purge scrubs old deleted root text while keeping a marker if child
records still depend on it.

Replies from accounts in their first seven days share the existing daily
write allowance with posts and edits. The database rejects cross-post
parents, abusive text, and writes from banned users.

### Public previews and legal release gate

Set `PUBLIC_SITE_URL` as an HTTPS origin in the Worker runtime. Shared URLs,
canonical links and preview image URLs use this binding. The Worker fails on
a missing or invalid binding in production. New photo posts use a browser-generated JPEG of the first attachment in
both Open Graph and Twitter metadata. Its long edge is at most 1200 px and
the upload cap is 200,000 bytes. Canvas strips EXIF. The preview is stored
in the private `post-previews` bucket, separately from the body images'
80 KiB limit. If a preview is unavailable, the 1200×630 app JPEG is used.

Removing an image or deleting the post retires the preview immediately at
the media proxy and requests deletion of its Storage object. Post purge
also covers the preview bucket and keeps the database record until both
buckets are clear. Original post images keep the existing retention
behavior. Existing posts are eligible for a separate backfill.


The production build fails while either language in `src/lib/legal/` contains
`[FILL IN]`. Complete both languages and review the updated consent version
before releasing. The legal pages remain server-rendered in the selected
language, with both language variants cached as an offline fallback.

- Local development runs with `npm run dev`.
- To build a local or non-main Cloudflare preview, set `LEGAL_BUILD_MODE=preview`
  in that environment. For example, run `LEGAL_BUILD_MODE=preview npm run check:size`.
  The override is rejected for placeholder text on the production main branch.
- In Cloudflare, set it only under **Settings → Build → Preview configuration →
  Build variables and secrets**. Leave it unset on the production build.
  Once the placeholders are resolved, production uses the existing build
  and deploy commands.

### Browser layout regression check

After `npm run build`, run `node scripts/check-layout.mjs` with Playwright Core
and Chromium available on your machine. If they are installed outside this
project, set `EGRA_PLAYWRIGHT_MODULE` to the absolute path to Playwright
Core's `index.mjs` and `EGRA_CHROMIUM` to the browser executable. Set
`EGRA_LAYOUT_OUTPUT` to save screenshots and a CSS/typography report.
The check uses a local fixture server and synthetic data. It does not use
hosted Supabase or a real account.
