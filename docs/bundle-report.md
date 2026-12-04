# Initial JavaScript by route

`npm run check:size` builds the app, renders the pages in both languages with deterministic Supabase fixtures,
and reports the larger measurement for each route. It counts each emitted JavaScript file and its static imports once per
route, plus inline scripts. Inline hydration data can vary with real content.
CSS, HTML, images, the service worker, and modules loaded after user actions
are outside this measurement.

The build fails on any measured breach. Feed and read-only pages have a
15,000-byte limit. Post detail, create post, onboarding, directory, and admin
have a 70,000-byte limit. Use `node scripts/check-feed-size.mjs --json` after a
build for machine-readable output.

| Route | Gzipped bytes | Budget bytes | Initial entries | Result |
| --- | ---: | ---: | ---: | --- |
| Feed (`/`) | 1,084 | 15,000 | 1 | Pass |
| Offline (`/offline`) | 0 | 15,000 | 0 | Pass |
| Privacy (`/privacy`) | 0 | 15,000 | 0 | Pass |
| Terms (`/terms`) | 0 | 15,000 | 0 | Pass |
| Sign in (`/sign-in`) | 0 | 15,000 | 0 | Pass |
| Profile (`/profile`) | 0 | 15,000 | 0 | Pass |
| Post detail (`/posts/[id]`) | 52,724 | 70,000 | 23 | Pass |
| Create post (`/posts/new`) | 53,069 | 70,000 | 22 | Pass |
| Onboarding (`/onboarding`) | 52,699 | 70,000 | 19 | Pass |
| Directory (`/directory`) | 48,799 | 70,000 | 18 | Pass |
| Admin (`/admin`) | 49,889 | 70,000 | 20 | Pass |

## Shared chunks

The five hydrated routes each load these chunks.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| index-client | `_app/immutable/chunks/C-manCEI.js` | 15,103 |
| entry | `_app/immutable/chunks/BCtvamAR.js` | 10,760 |
| index | `_app/immutable/chunks/2bBxzIOq.js` | 6,380 |
| entry/app | `_app/immutable/entry/app.BdpywhhU.js` | 3,585 |
| attributes | `_app/immutable/chunks/DcetR92a.js` | 2,888 |
| state.svelte | `_app/immutable/chunks/5_gpKRqT.js` | 2,834 |
| nodes/0 | `_app/immutable/nodes/0.B_EOOdNF.js` | 1,172 |
| routing | `_app/immutable/chunks/Dkk-v1pc.js` | 1,097 |
| if | `_app/immutable/chunks/SVvtvSsd.js` | 888 |
| props | `_app/immutable/chunks/CY1hEAyR.js` | 592 |
| svelte-head | `_app/immutable/chunks/axhKxEE1.js` | 314 |
| client | `_app/immutable/chunks/Cc-Y8ieP.js` | 301 |
| index | `_app/immutable/chunks/BGTwSXCO.js` | 143 |
| disclose-version | `_app/immutable/chunks/lD6LyCzH.js` | 135 |
| entry/start | `_app/immutable/entry/start.C8S7lQAb.js` | 108 |

### Feed

The feed uses only this script. Offline, privacy, terms, sign-in, and profile deliver no initial JavaScript.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| Feed interactions | `feed.js` | 1,084 |

### Post detail

These entries load alongside the shared chunks.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| nodes/9 | `_app/immutable/nodes/9.B6Kl8_Qc.js` | 2,804 |
| forms | `_app/immutable/chunks/BwXW0eQA.js` | 1,015 |
| PostImages | `_app/immutable/chunks/BDUPIFSY.js` | 834 |
| Inline scripts | `—` | 824 |
| labels | `_app/immutable/chunks/CjovysXU.js` | 285 |
| posts | `_app/immutable/chunks/Bq61-nsp.js` | 281 |
| format | `_app/immutable/chunks/C8qu5ykH.js` | 267 |
| reports | `_app/immutable/chunks/B4f30OlR.js` | 114 |

### Create post

These entries load alongside the shared chunks.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| nodes/10 | `_app/immutable/nodes/10.DDIZBfTc.js` | 3,219 |
| forms | `_app/immutable/chunks/BwXW0eQA.js` | 1,015 |
| Inline scripts | `—` | 930 |
| locations | `_app/immutable/chunks/CGzB9fWT.js` | 772 |
| labels | `_app/immutable/chunks/CjovysXU.js` | 285 |
| posts | `_app/immutable/chunks/Bq61-nsp.js` | 281 |
| format | `_app/immutable/chunks/C8qu5ykH.js` | 267 |

### Onboarding

These entries load alongside the shared chunks.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| nodes/8 | `_app/immutable/nodes/8.DWw9pZHj.js` | 4,038 |
| forms | `_app/immutable/chunks/BwXW0eQA.js` | 1,015 |
| locations | `_app/immutable/chunks/CGzB9fWT.js` | 772 |
| Inline scripts | `—` | 574 |

### Directory

These entries load alongside the shared chunks.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| nodes/4 | `_app/immutable/nodes/4.D1P1S9-N.js` | 1,451 |
| Inline scripts | `—` | 763 |
| labels | `_app/immutable/chunks/CjovysXU.js` | 285 |

### Admin

These entries load alongside the shared chunks.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| nodes/3 | `_app/immutable/nodes/3.NO9SkQik.js` | 1,476 |
| forms | `_app/immutable/chunks/BwXW0eQA.js` | 1,015 |
| Inline scripts | `—` | 717 |
| format | `_app/immutable/chunks/C8qu5ykH.js` | 267 |
| reports | `_app/immutable/chunks/B4f30OlR.js` | 114 |

## Feed with and without JavaScript

- **Without JavaScript:** Read the first page and follow category, language,
  post, and navigation links. Refresh and Load more work as full-page links.
- **With JavaScript:** Pull-to-refresh and in-place refresh replace the list,
  Load more appends results, and request progress and failure messages
  appear in place. The feed script also registers the offline service worker.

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
  endpoints and the language switch also require an exact same-origin `Origin` header. Session
  verification and Supabase RLS enforce authorization separately.

## Cache headers

| Routes or assets | Cache-Control |
| --- | --- |
| Feed, `/directory`, `/profile`, `/onboarding`, `/sign-in`, `/posts/new`, `/posts/[id]`, `/admin` | `private, no-store` on normal handler responses |
| `/api/feed`, `/api/post-images/[file]` | `private, no-store` on normal handler responses |
| `/media/[owner]/[file]` for a visible post by an active author | `public, max-age=3600` with a strong ETag on 200 and 304 |
| `/media/[owner]/[file]` for missing, unattached, hidden, or banned-author images | 404 with `private, no-store`, without an ETag |
| `/auth/callback`, `/auth/sign-out`, `/language` | `private, no-store`, including the handler redirects |
| `/_app/*` outside the immutable subtree | `no-cache` from generated Cloudflare Pages headers |
| `/_app/immutable/*` | `public, immutable, max-age=31536000` from generated Cloudflare Pages headers |
| `/offline`, `/privacy`, `/terms`, and `/manifest.webmanifest` | `private, no-store` for cookie-dependent responses |
| Prerendered offline snapshots and public static files such as `/feed.js`, location JSON, icons, and service worker | Platform defaults for static assets |

Both `/profile` redirects (to sign-in or onboarding) now carry
`private, no-store`. Chrome 155 at a 360px mobile-emulated viewport restored
the feed from its back-forward cache for guest and signed-in sessions.
The `pageshow.persisted` flag was true and the feed made no new request, so
the feed retains `private, no-store`. The service worker separately precaches
the offline shell and selected static assets.

A media request checks current public visibility before returning bytes or
honoring an ETag. A copy already cached while visible may be reused for the
rest of its one-hour lifetime.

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
