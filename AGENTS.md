# Project: Egra Community (working name) — Hyperlocal community + local directory

## Goal
Ultra-lightweight Bengali-first mobile web app (PWA) for Egra subdivision, Purba Medinipur, West Bengal.
Residents post local updates and questions; they discover local businesses. Launch in ONE area first, but the
design must allow adding more towns/districts later by adding DATA, not code.

## Users and conditions
- Low-end Android phones, patchy 4G, limited data. Mostly Bengali speakers.
- Solo developer, near-zero budget: free tiers only (Cloudflare Workers, Supabase free, Google OAuth).

## Stack (do not change without asking)
- SvelteKit (Svelte 5, TypeScript), adapter-cloudflare
- Supabase: Postgres, Auth (Google only), Storage, Row Level Security
- Plain CSS (no UI framework). Minimal dependencies; justify every new package.
- PWA: manifest + service worker (offline shell, cached locations JSON)

## Hard constraints
- Initial JS budgets are 15 kB gzipped for the feed and read-only pages and 70 kB gzipped for post detail, create post, onboarding, directory, and admin. The build check fails if any audited route exceeds its budget.
- Lazy-load anything heavy: image compression, transliteration, Bengali font subset.
- No realtime subscriptions. Feed refreshes on open and pull-to-refresh.
- No video. Images only (max 2 per post), compressed client-side to WebP under ~80KB, EXIF stripped.
- No secrets in client code. Only public Supabase anon key in the browser. Never expose auth.users.
- Every user-visible string goes through i18n (src/lib/i18n/bn.json, en.json). English is the default; Bengali is selectable on every screen; the choice is remembered.
- All dates/numbers displayed in a locale-aware way (Bengali digits when language is bn).

## Identity and privacy
- Login: Google sign-in only. Google name/photo are NEVER shown publicly.
- Public name: free-form, 2–30 chars, chosen at onboarding (offer a random Bengali suggestion).
- Normalize names (trim, collapse spaces, NFC). Block reserved words (admin, moderator, official, police,
  পৌরসভা, etc.) unless the account has the matching badge.
- Rename allowed once per 30 days; keep a name-change log.
- Bans attach to the Google account (store a hash of the Google sub), not the display name.
- Pages required: privacy policy, terms, grievance contact. Show consent at signup (DPDP Act).

## Location model (generic hierarchy, data-driven)
- Table `locations`: id, parent_id, level, name_bn, name_en, display_bn, display_en, slug, ward_no, path, is_launch_zone.
- Levels: district, subdivision, block, municipality, ward, gram_panchayat, village, para.
- User stores ONLY the deepest location_id. Parents derived from `path` (prefix match). Never duplicate ward/block/GP columns.
- Onboarding cascade: "Municipality or Village/GP?" ->
  Municipality: ward dropdown (+ "I don't know, use whole municipality").
  GP: block dropdown -> GP dropdown (filtered). Optional village/para.
- Load the whole tree once as versioned static JSON (locations.v1.json), cached by the service worker. Filter client-side.
- Changing location is rate-limited (once per 30 days).
- Seed data comes from a CSV (level,parent_slug,name_bn,name_en,ward_no) via one loader script. Do NOT invent real
  ward/GP names; use clearly marked placeholder rows until real data is supplied.

## Features in Phase 1 (MVP)
1. Google login + onboarding (public name, location, consent).
2. Feed with categories: news, ask, events, alerts. Newest first. Scope: user's area, then wider levels.
   Alerts default to widest scope; ask defaults to municipality/block; poster picks for news/events.
3. Create post: title optional, body required, up to 2 images, category, scope.
4. Comments with one level of replies. Upvote on posts (one per user).
5. Report button on posts/comments. DB trigger auto-hides a post after 3 distinct reports.
6. Directory (read-only): list by category, call button (tel:), WhatsApp button (wa.me). Seeded via CSV import.
7. Admin = Supabase table editor for now (is_hidden, is_banned, is_pinned). A tiny /admin route is OPTIONAL later.
8. Share link with server-rendered Open Graph tags per post (for WhatsApp previews).
9. Static pages: privacy, terms, grievance.

## Explicitly NOT in Phase 1 (but design so they can be added)
Search, web push, business self-onboarding, payments/featured placement UI, reviews, DMs, video,
phone OTP, multi-town switcher, Capacitor/TWA packaging, admin dashboard, transliteration toggle (বাং|EN).

## Future-proofing rules (build these hooks NOW)
- Data access only through src/lib/data/* modules (posts.ts, locations.ts, businesses.ts, profiles.ts).
  UI components never call supabase directly. This keeps the backend swappable.
- `post_media` table (kind: image|video|link) instead of a single image_url column. Validate only image/link for now.
- `posts.scope_location_id` + `locations.path` for scoped feeds.
- `businesses` has is_featured, featured_until, verified_level, owner_id (nullable), so paid listings and self-onboarding need no migration.
- `feature_flags` table (key, enabled) read at startup. New features ship behind flags.
- `notifications` and `push_subscriptions` tables created now (empty, unused) for web push later.
- `profiles.role` (user|moderator|admin) and `profiles.scope_location_id` for scoped volunteer moderators.
- Text normalization (NFC) and a single `normalizeText()` util used for save, search, moderation checks.
- Keep core logic client-friendly (no server-only assumptions) so the app can later be wrapped via TWA or Capacitor.
  Use environment-agnostic fetch; keep SSR only for OG tags and initial render.
- Money-related fields use integer paise, never floats.

## Security / RLS rules
- RLS ON for every table. Users edit/delete only their own posts/comments.
- Only moderators/admins can set is_hidden/is_banned/is_pinned. Moderators limited to their scope when set.
- Banned users cannot insert posts, comments, reports, or upvotes.
- New accounts: max 3 posts per day for the first 7 days (enforce in DB, not just UI).
- Storage: images bucket with size/type limits and per-user path prefix policies.
- Public profile exposed through a VIEW with only id, display_name, badge, location_id, created_at.

## Code conventions
- TypeScript strict. Small files. Comments only where intent isn't obvious.
- Write SQL as numbered migration files in /supabase/migrations.
- Add a README with setup steps (env vars, Google OAuth, Supabase, deploy).
- Add basic tests for: normalizeText, name validation, location path derivation, image compression fallback.
- After each task: run typecheck and build, list what changed, and note any assumptions.
- Ask before adding dependencies over ~5KB gzipped.

## Definition of done (per task)
Builds cleanly, typechecks, works on a 360px-wide viewport, all strings in i18n, RLS considered, no secrets committed.