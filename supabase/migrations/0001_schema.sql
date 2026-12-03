create schema if not exists egra_private;
revoke all on schema egra_private from public;

create type public.location_level as enum (
  'district', 'subdivision', 'block', 'municipality', 'ward', 'gram_panchayat', 'village', 'para'
);
create type public.profile_role as enum ('user', 'moderator', 'admin');
create type public.profile_badge as enum ('admin', 'moderator', 'official', 'police', 'municipality');
create type public.post_category as enum ('news', 'ask', 'events', 'alerts');
create type public.media_kind as enum ('image', 'video', 'link');

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.locations(id),
  level public.location_level not null,
  name_bn text not null check (btrim(name_bn) <> ''),
  name_en text not null check (btrim(name_en) <> ''),
  display_bn text not null check (btrim(display_bn) <> ''),
  display_en text not null check (btrim(display_en) <> ''),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  ward_no integer check (ward_no is null or (level = 'ward' and ward_no > 0)),
  path text not null unique,
  is_launch_zone boolean not null default false,
  unique (parent_id, ward_no)
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  display_name text not null check (char_length(display_name) between 2 and 30),
  badge public.profile_badge,
  location_id uuid not null references public.locations(id),
  created_at timestamptz not null default now(),
  consent_version text not null check (btrim(consent_version) <> ''),
  consent_at timestamptz not null default now(),
  role public.profile_role not null default 'user',
  scope_location_id uuid references public.locations(id),
  is_banned boolean not null default false,
  name_changed_at timestamptz,
  location_changed_at timestamptz
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  location_id uuid not null references public.locations(id),
  scope_location_id uuid not null references public.locations(id),
  category public.post_category not null,
  title text check (char_length(title) between 1 and 160),
  body text not null check (char_length(body) between 1 and 10000),
  created_at timestamptz not null default now(),
  is_hidden boolean not null default false,
  is_pinned boolean not null default false,
  upvote_count integer not null default 0 check (upvote_count >= 0),
  report_count integer not null default 0 check (report_count >= 0)
);

create table public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  kind public.media_kind not null,
  image_slot smallint,
  object_path text,
  link_url text,
  unique (post_id, image_slot),
  unique (object_path),
  check (
    (kind = 'image' and image_slot is not null and image_slot between 1 and 2
      and object_path is not null and object_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]+[.]webp$'
      and link_url is null)
    or
    (kind = 'link' and image_slot is null and object_path is null
      and link_url is not null and link_url ~ '^https?://[^[:space:]]+$')
  )
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  body text not null check (char_length(body) between 1 and 10000),
  created_at timestamptz not null default now(),
  is_hidden boolean not null default false,
  report_count integer not null default 0 check (report_count >= 0)
);

create table public.upvotes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references public.posts(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  reason text check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, comment_id) = 1)
);
create unique index reports_post_reporter_idx on public.reports(post_id, reporter_id) where post_id is not null;
create unique index reports_comment_reporter_idx on public.reports(comment_id, reporter_id) where comment_id is not null;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id),
  owner_id uuid references public.profiles(id) on delete set null,
  name_bn text not null check (btrim(name_bn) <> ''),
  name_en text not null check (btrim(name_en) <> ''),
  category text not null check (btrim(category) <> ''),
  phone text check (phone ~ '^[+][1-9][0-9]{6,14}$'),
  whatsapp text check (whatsapp ~ '^[1-9][0-9]{6,14}$'),
  is_featured boolean not null default false,
  featured_until timestamptz,
  verified_level smallint not null default 0 check (verified_level >= 0),
  created_at timestamptz not null default now()
);

create table public.feature_flags (
  key text primary key,
  enabled boolean not null default false
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  endpoint text not null unique check (endpoint ~ '^https://[^[:space:]]+$'),
  p256dh text not null,
  auth_secret text not null,
  created_at timestamptz not null default now()
);

create table public.name_change_log (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  old_name text not null,
  new_name text not null,
  created_at timestamptz not null default now()
);

create table public.banned_accounts (
  google_sub_hash text primary key check (google_sub_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now()
);

create table egra_private.daily_post_usage (
  account_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  used integer not null check (used between 1 and 3),
  primary key (account_id, day)
);

create index locations_path_prefix_idx on public.locations(path text_pattern_ops);
create index locations_parent_idx on public.locations(parent_id);
create index posts_location_created_idx on public.posts(location_id, created_at desc);
create index posts_scope_created_idx on public.posts(scope_location_id, created_at desc);
create index posts_author_idx on public.posts(author_id);
create index comments_post_created_idx on public.comments(post_id, created_at);
create index comments_author_idx on public.comments(author_id);
create index businesses_location_created_idx on public.businesses(location_id, created_at desc);
create index businesses_category_location_idx on public.businesses(category, location_id);
create index notifications_user_created_idx on public.notifications(user_id, created_at desc);
create index subscriptions_user_idx on public.push_subscriptions(user_id);
create index name_changes_profile_idx on public.name_change_log(profile_id, created_at desc);
create index reports_reporter_idx on public.reports(reporter_id);
create index upvotes_user_idx on public.upvotes(user_id);
