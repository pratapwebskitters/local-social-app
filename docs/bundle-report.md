# Initial JavaScript by route

`npm run check:size` builds the app, renders the pages in both languages with deterministic Supabase fixtures,
and reports the larger measurement for each route. It counts each emitted JavaScript file and its static imports once per
route, plus inline scripts. Inline hydration data can vary with real content.
CSS, HTML, images, the service worker, and modules loaded after user actions
are outside this measurement.

The build fails on any measured breach. With unfinished legal copy, use `LEGAL_BUILD_MODE=preview npm run check:size` locally. Feed and read-only pages have a
15,000-byte limit. Post detail, create post, onboarding, directory, and admin
have a 70,000-byte limit. Use `node scripts/check-feed-size.mjs --json` after a
build for machine-readable output.

| Route | JS (gzip bytes) | JS budget | CSS (gzip bytes) | Initial JS entries | Result |
| --- | ---: | ---: | ---: | ---: | --- |
| Feed (`/`) | 2,176 | 15,000 | 6,082 | 2 | Pass |
| Offline (`/offline`) | 0 | 15,000 | 5,705 | 0 | Pass |
| Not found (`/bundle-audit-missing-page`) | 0 | 15,000 | 5,705 | 0 | Pass |
| Server error (`/directory?category=bundle-audit-error`) | 0 | 15,000 | 5,705 | 0 | Pass |
| Privacy (`/privacy`) | 0 | 15,000 | 5,705 | 0 | Pass |
| Grievance (`/grievance`) | 0 | 15,000 | 5,705 | 0 | Pass |
| Terms (`/terms`) | 0 | 15,000 | 5,705 | 0 | Pass |
| Sign in (`/sign-in`) | 0 | 15,000 | 5,705 | 0 | Pass |
| Profile (`/profile`) | 0 | 15,000 | 5,705 | 0 | Pass |
| Post detail (`/posts/[id]`) | 67,696 | 70,000 | 6,239 | 33 | Pass |
| Edit post (`/posts/[id]/manage/edit`) | 0 | 70,000 | 5,857 | 0 | Pass |
| Delete confirmation (`/posts/[id]/manage/delete`) | 0 | 70,000 | 5,857 | 0 | Pass |
| Create post (`/posts/new`) | 64,171 | 70,000 | 5,705 | 31 | Pass |
| Onboarding (`/onboarding`) | 63,902 | 70,000 | 5,705 | 29 | Pass |
| Directory (`/directory`) | 59,687 | 70,000 | 5,705 | 27 | Pass |
| Admin dashboard (`/admin`) | 0 | 70,000 | 5,705 | 0 | Pass |
| Admin settings (`/admin/settings`) | 0 | 70,000 | 5,705 | 0 | Pass |
| Admin flags (`/admin/flags`) | 0 | 70,000 | 5,705 | 0 | Pass |
| Admin keywords (`/admin/keywords`) | 0 | 70,000 | 5,705 | 0 | Pass |
| Admin reports (`/admin/reports`) | 0 | 70,000 | 5,705 | 0 | Pass |
| Admin posts (`/admin/posts`) | 0 | 70,000 | 5,705 | 0 | Pass |
| Admin comments (`/admin/comments`) | 0 | 70,000 | 5,705 | 0 | Pass |
| Admin businesses (`/admin/businesses`) | 0 | 70,000 | 5,705 | 0 | Pass |
| Admin locations (`/admin/locations`) | 0 | 70,000 | 5,705 | 0 | Pass |
| Admin users (`/admin/users`) | 0 | 70,000 | 5,705 | 0 | Pass |
| Admin logs (`/admin/logs`) | 0 | 70,000 | 5,705 | 0 | Pass |

Hyperlocal Pulse CSS measurements use the largest browser result per route at 360px or 1280px in English or Bengali. The shared stylesheet is 5,576 bytes gzipped and the union of audited CSS is 6,391 bytes gzipped. Font bytes are tracked separately.

## Initial chunks

### Shared by the hydrated routes

| Chunk | Gzipped bytes |
| --- | ---: |
| `_app/immutable/chunks/CF8vx9ct.js` | 15,069 |
| `_app/immutable/chunks/RB-SLpcm.js` | 12,364 |
| `_app/immutable/chunks/DUOXLUPr.js` | 10,810 |
| `_app/immutable/entry/app.6AN_m9aP.js` | 3,615 |
| `_app/immutable/nodes/0.W7CYG7b9.js` | 2,869 |
| `_app/immutable/chunks/BqCvrx20.js` | 2,851 |
| `_app/immutable/chunks/JaXUUhHW.js` | 2,266 |
| `—` | 1,266 |
| `_app/immutable/chunks/CWGINF2e.js` | 1,094 |
| `_app/immutable/chunks/DYplW_8s.js` | 890 |
| `_app/immutable/chunks/iyBFsvSm.js` | 757 |
| `_app/immutable/chunks/T5jr-Yt4.js` | 618 |
| `_app/immutable/chunks/DPV-kEXq.js` | 600 |
| `_app/immutable/chunks/C9bldHdJ.js` | 422 |
| `_app/immutable/chunks/Bm_Hi70q.js` | 367 |
| `_app/immutable/chunks/DX-gmJ_2.js` | 325 |
| `_app/immutable/chunks/CZz3G9YQ.js` | 324 |
| `_app/immutable/chunks/Nn9-591W.js` | 324 |
| `_app/immutable/chunks/CKvnTfAR.js` | 301 |
| `_app/immutable/chunks/M2FfFbEF.js` | 292 |
| `_app/immutable/chunks/CtLpaKOi.js` | 168 |
| `_app/immutable/chunks/D7E9Fkfk.js` | 140 |
| `_app/immutable/chunks/B2v-XVco.js` | 136 |
| `_app/immutable/entry/start.DP75WE2g.js` | 108 |
| `_app/immutable/chunks/7yJf-7bb.js` | 59 |

### Feed

| Chunk | Gzipped bytes |
| --- | ---: |
| `post-actions.js` | 1,092 |
| `feed.js` | 1,084 |

### Post detail

| Chunk | Gzipped bytes |
| --- | ---: |
| `_app/immutable/nodes/10.B5ULNWPz.js` | 5,187 |
| `_app/immutable/chunks/BUmtD24x.js` | 1,516 |
| `post-actions.js` | 1,092 |
| `_app/immutable/chunks/CR7KBS6T.js` | 1,014 |
| `_app/immutable/chunks/CYXp4rh5.js` | 285 |
| `_app/immutable/chunks/r96sQEfb.js` | 279 |
| `_app/immutable/chunks/CRO3MLMq.js` | 174 |
| `_app/immutable/chunks/B4f30OlR.js` | 114 |

### Create post

| Chunk | Gzipped bytes |
| --- | ---: |
| `_app/immutable/nodes/12.BWTRXDC5.js` | 3,331 |
| `_app/immutable/chunks/CR7KBS6T.js` | 1,014 |
| `_app/immutable/chunks/DpIkAwTm.js` | 799 |
| `_app/immutable/chunks/DJNpBahm.js` | 584 |
| `_app/immutable/chunks/r96sQEfb.js` | 279 |
| `_app/immutable/chunks/BDUrEyQP.js` | 262 |

### Onboarding

| Chunk | Gzipped bytes |
| --- | ---: |
| `_app/immutable/nodes/9.QKgIqLfP.js` | 4,495 |
| `_app/immutable/chunks/CR7KBS6T.js` | 1,014 |
| `_app/immutable/chunks/DJNpBahm.js` | 584 |
| `_app/immutable/chunks/BDUrEyQP.js` | 262 |

### Directory

| Chunk | Gzipped bytes |
| --- | ---: |
| `_app/immutable/nodes/4.CpSZWRhX.js` | 1,602 |
| `_app/immutable/chunks/r96sQEfb.js` | 279 |

## Feed with and without JavaScript

- Without JavaScript, the feed renders the cards and counts, category filters,
  pagination, Like form submissions, comment links, the author menu, edit and
  delete confirmation pages, and a selectable
  canonical link in the Share disclosure.
- JavaScript adds pull-to-refresh, inline pagination, optimistic Like updates
  with rollback, delete confirmation dialogs, and the system share sheet or clipboard copy.
- View recording runs asynchronously on the server for eligible post detail
  loads. Feed impressions do not trigger the view RPC.

## Session cookies and CSRF

- `egra-access` and `egra-refresh` are host-only cookies on `/` with
  `HttpOnly`, `SameSite=Lax`, and `Secure` on HTTPS and on non-loopback
  hosts. Plain HTTP on localhost, 127.0.0.1, and IPv6 loopback is the
  development exception to `Secure`.
- The OAuth verifier cookie `egra-pkce` has the same flags and is scoped to
  `/auth/callback` for ten minutes. The callback exchanges the authorization
  code using PKCE and clears the verifier.
- SvelteKit's production Origin check rejects cross-origin and missing-Origin
  form writes. Sign-in, onboarding, post creation, comments, votes, reports,
  and admin actions use those form protections. The upload and sign-out
  endpoints, the feed Like form, author edit and delete forms, and the language switch also require an exact same-origin `Origin` header. Session
  verification and Supabase RLS enforce authorization separately.

## Cache headers

| Routes or assets | Cache-Control |
| --- | --- |
| Feed, `/directory`, `/profile`, `/onboarding`, `/sign-in`, `/posts/new`, `/posts/[id]`, `/posts/[id]/manage/[operation]`, `/admin` | `private, no-store` on normal handler responses |
| `/api/feed`, `/feed/like`, `/api/post-images/[file]` | `private, no-store` on normal handler responses |
| `/media/[owner]/[file]` for a visible post by an active author | `public, max-age=0, must-revalidate` with a strong ETag on 200 and 304 |
| `/media/[owner]/[file]` for missing, unattached, hidden, or banned-author images | 404 with `private, no-store`, without an ETag |
| `/auth/callback`, `/auth/sign-out`, `/language` | `private, no-store`, including the handler redirects |
| `/_app/*` outside the immutable subtree | `no-cache` from generated Cloudflare Pages headers |
| `/_app/immutable/*` | `public, immutable, max-age=31536000` from generated Cloudflare Pages headers |
| `/offline`, `/privacy`, `/terms`, `/grievance`, and `/manifest.webmanifest` | `private, no-store` for cookie-dependent responses |
| Prerendered offline snapshots and public static files such as `/feed.js`, location JSON, icons, and service worker | Platform defaults for static assets |

Both `/profile` redirects (to sign-in or onboarding) now carry
`private, no-store`. Chrome 155 at a 360px mobile-emulated viewport restored
the feed from its back-forward cache for guest and signed-in sessions.
The `pageshow.persisted` flag was true and the feed made no new request, so
the feed retains `private, no-store`. The service worker separately precaches
the offline shell and selected static assets.

Post pages are private and uncached for guests as well as members. Their
HTML includes language, discussion or session context, and live visibility.
A media request checks public visibility before returning bytes or honoring
an ETag. Clients that cached an image under the earlier one-hour policy can
retain that copy until it expires.

## Composer and onboarding

To pass the previous 50 kB check, the composer deferred its upload helper
until the first queued upload and serialized only each scope's ID, level,
and Bengali display name. Compression was already deferred until photo
selection. The composer and onboarding picker replaced Svelte select bindings
with equivalent value and change handlers, removing the shared select-binding
runtime from those routes. Onboarding validation and submission stayed eager.

Both image modules now retry once with a fresh URL. If that fails, the composer
shows a Bengali error and keeps the selected files or prepared upload queue
for a manual retry. A text-only post does not load either image module.

Server actions validate the session, selected location or scope, consent,
and normalized form inputs independently of browser code. The upload endpoint
checks origin, authentication, byte limit, and file signature. Database rules
enforce bans, posting limits, abuse filtering, and attachment ownership and
existence.

## Prior feed-only audit


The measurement sums gzip sizes for the signed-out production feed's initial JavaScript. Sizes are per emitted module, so a Vite chunk can include several source files. The separate service worker, CSS, images, and HTML markup are outside the JavaScript budget.

| Measurement | Gzipped bytes | kB |
| --- | ---: | ---: |
| Before | 49,785 | 49.78 |
| After | 1,084 | 1.08 |
| Saved | 48,701 | 48.70 |

## Before

| Module | Emitted file | Gzipped bytes |
| --- | --- | ---: |
| `render` | `_app/immutable/chunks/CMrq115G.js` | 13,738 |
| `entry` | `_app/immutable/chunks/EadvuoN1.js` | 10,762 |
| `index` | `_app/immutable/chunks/e1S-1uiu.js` | 5,389 |
| `state.svelte` | `_app/immutable/chunks/Dm3cmlAt.js` | 3,785 |
| `attributes` | `_app/immutable/chunks/C3Xz-lYR.js` | 2,896 |
| `entry/app` | `_app/immutable/entry/app.DnDThqIQ.js` | 2,878 |
| `nodes/2` | `_app/immutable/nodes/2.DTtGPlbJ.js` | 1,946 |
| `sources` | `_app/immutable/chunks/B-qgHp2g.js` | 1,565 |
| `if` | `_app/immutable/chunks/heHsYktr.js` | 892 |
| `PostImages` | `_app/immutable/chunks/D4lv3YDj.js` | 824 |
| `nodes/0` | `_app/immutable/nodes/0.BPQ71cIM.js` | 811 |
| `preload-helper` | `_app/immutable/chunks/PPVm8Dsz.js` | 715 |
| `props` | `_app/immutable/chunks/BYBE168M.js` | 603 |
| `posts` | `_app/immutable/chunks/CZIo_qn3.js` | 593 |
| `Inline scripts` | `—` | 580 |
| `index-client` | `_app/immutable/chunks/CKRJV7nc.js` | 421 |
| `legacy` | `_app/immutable/chunks/D2qD57eQ.js` | 345 |
| `svelte-head` | `_app/immutable/chunks/D_7DJcFt.js` | 317 |
| `client` | `_app/immutable/chunks/V6YjOrZv.js` | 286 |
| `format` | `_app/immutable/chunks/DNbH38i0.js` | 195 |
| `disclose-version` | `_app/immutable/chunks/B87I_66p.js` | 136 |
| `entry/start` | `_app/immutable/entry/start.CZiBWmE6.js` | 108 |

## After

| Module | Emitted file | Gzipped bytes |
| --- | --- | ---: |
| Feed refresh and pagination | `feed.js` | 1,084 |

The first feed screen is server-rendered. Category links and cursor pagination work as regular links. The standalone script adds in-place refresh and pagination. Auth and onboarding UI, reporting, image compression, and directory scripts load with their associated routes or actions. English renders by default. A POST from the header saves the language cookie, and the next response renders in the selected language.

The application already uses plain fetch for Supabase Auth and PostgREST. There is no `@supabase/supabase-js` client dependency to replace, so the estimated saving from that change is 0 bytes.

Run `npm run check:size -- --report` to reproduce the sorted report. The hard limit at the time of that audit was 50,000 bytes.
