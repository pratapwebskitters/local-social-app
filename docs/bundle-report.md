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

| Route | Gzipped bytes | Budget bytes | Initial entries | Result |
| --- | ---: | ---: | ---: | --- |
| Feed (`/`) | 2,238 | 15,000 | 2 | Pass |
| Offline (`/offline`) | 0 | 15,000 | 0 | Pass |
| Privacy (`/privacy`) | 0 | 15,000 | 0 | Pass |
| Grievance (`/grievance`) | 0 | 15,000 | 0 | Pass |
| Terms (`/terms`) | 0 | 15,000 | 0 | Pass |
| Sign in (`/sign-in`) | 0 | 15,000 | 0 | Pass |
| Profile (`/profile`) | 0 | 15,000 | 0 | Pass |
| Post detail (`/posts/[id]`) | 60,001 | 70,000 | 28 | Pass |
| Edit post (`/posts/[id]/manage/edit`) | 0 | 70,000 | 0 | Pass |
| Delete confirmation (`/posts/[id]/manage/delete`) | 0 | 70,000 | 0 | Pass |
| Create post (`/posts/new`) | 56,481 | 70,000 | 27 | Pass |
| Onboarding (`/onboarding`) | 55,382 | 70,000 | 23 | Pass |
| Directory (`/directory`) | 51,305 | 70,000 | 21 | Pass |
| Admin (`/admin`) | 52,457 | 70,000 | 23 | Pass |

## Shared chunks

The five hydrated routes each load these chunks.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| index-client | `_app/immutable/chunks/DWEibFYH.js` | 15,211 |
| entry | `_app/immutable/chunks/I9sF1oqH.js` | 10,803 |
| index | `_app/immutable/chunks/C0MCCXOZ.js` | 7,822 |
| entry/app | `_app/immutable/entry/app.BbA7jCup.js` | 3,588 |
| attributes | `_app/immutable/chunks/c4TA4vRp.js` | 2,889 |
| state.svelte | `_app/immutable/chunks/CFY1pyHq.js` | 2,836 |
| nodes/0 | `_app/immutable/nodes/0.BFfHyA1z.js` | 1,229 |
| routing | `_app/immutable/chunks/DhUA9Vhk.js` | 1,096 |
| if | `_app/immutable/chunks/D_QvMHsA.js` | 892 |
| props | `_app/immutable/chunks/DqPSrKC1.js` | 599 |
| LegalLinks | `_app/immutable/chunks/dvi61IMG.js` | 373 |
| svelte-head | `_app/immutable/chunks/KkmbDMux.js` | 323 |
| client | `_app/immutable/chunks/FFIlhhLp.js` | 301 |
| this | `_app/immutable/chunks/CWhHxG44.js` | 290 |
| snippet | `_app/immutable/chunks/Cb1r17oR.js` | 170 |
| index | `_app/immutable/chunks/CXAvkJnX.js` | 142 |
| disclose-version | `_app/immutable/chunks/o9mSae_D.js` | 137 |
| entry/start | `_app/immutable/entry/start.B2GV1pKd.js` | 108 |

### Feed

The feed loads two small scripts without Svelte hydration. The three legal pages, edit and delete confirmation also render without hydration.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| Post actions | `post-actions.js` | 1,154 |
| Feed interactions | `feed.js` | 1,084 |

### Post detail

These entries load alongside the shared chunks.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| nodes/10 | `_app/immutable/nodes/10.DGzrBVDw.js` | 5,002 |
| PostImages | `_app/immutable/chunks/BW-ezIIZ.js` | 1,712 |
| Post actions | `post-actions.js` | 1,154 |
| Inline scripts | `—` | 1,086 |
| forms | `_app/immutable/chunks/Bw3jqGMG.js` | 1,012 |
| posts | `_app/immutable/chunks/DGFC7Atm.js` | 335 |
| format | `_app/immutable/chunks/Cm-TlTC3.js` | 324 |
| labels | `_app/immutable/chunks/r96sQEfb.js` | 279 |
| comment-links | `_app/immutable/chunks/CRO3MLMq.js` | 174 |
| reports | `_app/immutable/chunks/B4f30OlR.js` | 114 |

### Create post

These entries load alongside the shared chunks.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| nodes/12 | `_app/immutable/nodes/12.Nm1KhWdm.js` | 3,182 |
| forms | `_app/immutable/chunks/Bw3jqGMG.js` | 1,012 |
| Inline scripts | `—` | 932 |
| PostTextFields | `_app/immutable/chunks/GeI7KF1F.js` | 761 |
| select | `_app/immutable/chunks/DXcq5esb.js` | 585 |
| posts | `_app/immutable/chunks/DGFC7Atm.js` | 335 |
| format | `_app/immutable/chunks/Cm-TlTC3.js` | 324 |
| labels | `_app/immutable/chunks/r96sQEfb.js` | 279 |
| locations | `_app/immutable/chunks/BDUrEyQP.js` | 262 |

### Onboarding

These entries load alongside the shared chunks.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| nodes/9 | `_app/immutable/nodes/9.BpU1QNev.js` | 4,137 |
| forms | `_app/immutable/chunks/Bw3jqGMG.js` | 1,012 |
| select | `_app/immutable/chunks/DXcq5esb.js` | 585 |
| Inline scripts | `—` | 577 |
| locations | `_app/immutable/chunks/BDUrEyQP.js` | 262 |

### Directory

These entries load alongside the shared chunks.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| nodes/4 | `_app/immutable/nodes/4.BxpS_2Af.js` | 1,451 |
| Inline scripts | `—` | 766 |
| labels | `_app/immutable/chunks/r96sQEfb.js` | 279 |

### Admin

These entries load alongside the shared chunks.

| Module | File | Gzipped bytes |
| --- | --- | ---: |
| nodes/3 | `_app/immutable/nodes/3.D5cJiQon.js` | 1,479 |
| forms | `_app/immutable/chunks/Bw3jqGMG.js` | 1,012 |
| Inline scripts | `—` | 719 |
| format | `_app/immutable/chunks/Cm-TlTC3.js` | 324 |
| reports | `_app/immutable/chunks/B4f30OlR.js` | 114 |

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
