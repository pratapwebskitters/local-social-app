create function egra_private.current_user_is_banned() returns boolean
language sql stable security definer set search_path = '' as $$
  select egra_private.is_account_banned(auth.uid())
$$;

create function egra_private.can_moderate(target_location uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles as moderator
    left join public.locations as scope on scope.id = moderator.scope_location_id
    join public.locations as target on target.id = target_location
    where moderator.id = (select auth.uid())
      and not egra_private.is_account_banned(moderator.id)
      and (
        moderator.role = 'admin'
        or (moderator.role = 'moderator' and
          (moderator.scope_location_id is null or target.path like scope.path || '%'))
      )
  )
$$;

create function egra_private.is_post_public(target_post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts where id = target_post and not is_hidden)
$$;

create function egra_private.is_comment_public(target_comment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.comments c join public.posts p on p.id = c.post_id
    where c.id = target_comment and not c.is_hidden and not p.is_hidden
  )
$$;

-- RPCs isolate moderation fields from the ordinary content edit grants.
create function public.moderate_post(target_id uuid, hidden boolean, pinned boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.posts
  set is_hidden = hidden, is_pinned = pinned
  where id = target_id and egra_private.can_moderate(scope_location_id);
  if not found then
    raise exception 'Post moderation is outside your scope' using errcode = '42501';
  end if;
end;
$$;

create function public.moderate_comment(target_id uuid, hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.comments as comment
  set is_hidden = hidden
  from public.posts as post
  where comment.id = target_id and post.id = comment.post_id
    and egra_private.can_moderate(post.scope_location_id);
  if not found then
    raise exception 'Comment moderation is outside your scope' using errcode = '42501';
  end if;
end;
$$;

create function public.moderate_profile_ban(target_id uuid, banned boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
  set is_banned = banned
  where id = target_id and egra_private.can_moderate(location_id);
  if not found then
    raise exception 'Profile moderation is outside your scope' using errcode = '42501';
  end if;
end;
$$;

revoke execute on all functions in schema egra_private from public, anon, authenticated, service_role;
grant usage on schema egra_private to anon, authenticated;
grant execute on function egra_private.can_moderate(uuid),
  egra_private.is_post_public(uuid) to anon, authenticated;
grant execute on function egra_private.is_comment_public(uuid),
  egra_private.current_user_is_banned() to authenticated;

revoke all on function public.moderate_post(uuid, boolean, boolean),
  public.moderate_comment(uuid, boolean), public.moderate_profile_ban(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.moderate_post(uuid, boolean, boolean),
  public.moderate_comment(uuid, boolean), public.moderate_profile_ban(uuid, boolean)
  to authenticated;

alter table public.locations enable row level security;
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.comments enable row level security;
alter table public.upvotes enable row level security;
alter table public.reports enable row level security;
alter table public.businesses enable row level security;
alter table public.feature_flags enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.name_change_log enable row level security;
alter table public.banned_accounts enable row level security;
alter table egra_private.daily_post_usage enable row level security;

revoke all on public.locations, public.profiles, public.posts, public.post_media,
  public.comments, public.upvotes, public.reports, public.businesses, public.feature_flags,
  public.notifications, public.push_subscriptions, public.name_change_log, public.banned_accounts
  from public, anon, authenticated;
grant all on public.locations, public.profiles, public.posts, public.post_media,
  public.comments, public.upvotes, public.reports, public.businesses, public.feature_flags,
  public.notifications, public.push_subscriptions, public.name_change_log, public.banned_accounts
  to service_role;

-- The view owner can read the base rows. Clients receive only these five columns.
create view public.public_profiles with (security_barrier = true) as
select id, display_name, badge, location_id, created_at from public.profiles;
revoke all on public.public_profiles from public, anon, authenticated;
grant select on public.public_profiles to anon, authenticated, service_role;

grant select on public.locations, public.posts, public.post_media, public.comments,
  public.businesses, public.feature_flags to anon, authenticated;
grant select on public.profiles, public.upvotes, public.reports, public.notifications,
  public.push_subscriptions, public.name_change_log to authenticated;

grant insert (id, display_name, location_id, consent_version),
  update (display_name, location_id) on public.profiles to authenticated;
grant insert (author_id, scope_location_id, category, title, body),
  update (category, title, body), delete on public.posts to authenticated;
grant insert (post_id, kind, image_slot, object_path, link_url), delete
  on public.post_media to authenticated;
grant insert (post_id, author_id, body), update (body), delete on public.comments to authenticated;
grant insert (post_id, user_id), delete on public.upvotes to authenticated;
grant insert (post_id, comment_id, reporter_id, reason) on public.reports to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert (user_id, endpoint, p256dh, auth_secret), update (p256dh, auth_secret), delete
  on public.push_subscriptions to authenticated;

-- Anyone can read the location tree for onboarding, scope selection and the directory.
create policy locations_read on public.locations for select to anon, authenticated using (true);

-- A signed-in user can see their own private fields. Other users use public_profiles.
create policy profiles_own_read on public.profiles for select to authenticated
using (id = (select auth.uid()));

-- Google users can create their own onboarding row with database-stamped consent time.
create policy profiles_own_insert on public.profiles for insert to authenticated
with check (id = (select auth.uid()));

-- Profile owners can edit their name and location subject to the cooldown triggers.
create policy profiles_own_update on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Public posts are visible to everyone. Authors and in-scope moderators can see hidden posts.
create policy posts_read on public.posts for select to anon, authenticated
using (not is_hidden or author_id = (select auth.uid()) or egra_private.can_moderate(scope_location_id));

-- Signed-in authors can publish under their own ID if their Google account is eligible.
create policy posts_own_insert on public.posts for insert to authenticated
with check (author_id = (select auth.uid()) and not (select egra_private.current_user_is_banned()));

-- Authors can edit their own content. Moderation fields and counters have no client write grants.
create policy posts_own_update on public.posts for update to authenticated
using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));

-- Only authors can delete their own posts through the client.
create policy posts_own_delete on public.posts for delete to authenticated
using (author_id = (select auth.uid()));

-- Media metadata inherits its parent post's visibility through the posts SELECT policy.
create policy media_read on public.post_media for select to anon, authenticated
using (exists (select 1 from public.posts where id = post_id));

-- Post authors can attach links and their own uploads, within the database's two-image limit.
create policy media_own_insert on public.post_media for insert to authenticated
with check (
  not (select egra_private.current_user_is_banned())
  and exists (select 1 from public.posts where id = post_id and author_id = (select auth.uid()))
  and (kind = 'link' or split_part(object_path, '/', 1) = (select auth.uid())::text)
);

-- Post authors may detach media from their own posts.
create policy media_own_delete on public.post_media for delete to authenticated
using (exists (select 1 from public.posts where id = post_id and author_id = (select auth.uid())));

-- Public comments require a visible parent. Comment authors and in-scope moderators may see hidden comments.
create policy comments_read on public.comments for select to anon, authenticated
using (
  author_id = (select auth.uid())
  or (not is_hidden and egra_private.is_post_public(post_id))
  or exists (select 1 from public.posts where id = post_id and egra_private.can_moderate(scope_location_id))
);

-- Eligible signed-in users can comment as themselves on visible posts.
create policy comments_own_insert on public.comments for insert to authenticated
with check (
  author_id = (select auth.uid()) and not (select egra_private.current_user_is_banned())
  and egra_private.is_post_public(post_id)
);

-- Comment owners can edit the body of their own comments.
create policy comments_own_update on public.comments for update to authenticated
using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));

-- Comment owners can delete their own comments.
create policy comments_own_delete on public.comments for delete to authenticated
using (author_id = (select auth.uid()));

-- Users see their own vote state. Other vote information is limited to aggregate post counts.
create policy upvotes_own_read on public.upvotes for select to authenticated
using (user_id = (select auth.uid()));

-- Eligible users can cast one vote each on a visible post as themselves.
create policy upvotes_own_insert on public.upvotes for insert to authenticated
with check (
  user_id = (select auth.uid()) and not (select egra_private.current_user_is_banned())
  and egra_private.is_post_public(post_id)
);

-- Users can remove their own vote, including after a post is hidden.
create policy upvotes_own_delete on public.upvotes for delete to authenticated
using (user_id = (select auth.uid()));

-- Report details and reporter identities are private to the reporter and trusted operators.
create policy reports_own_read on public.reports for select to authenticated
using (reporter_id = (select auth.uid()));

-- Eligible signed-in users can report visible posts or visible comments as themselves.
create policy reports_own_insert on public.reports for insert to authenticated
with check (
  reporter_id = (select auth.uid()) and not (select egra_private.current_user_is_banned())
  and ((post_id is not null and egra_private.is_post_public(post_id))
    or (comment_id is not null and egra_private.is_comment_public(comment_id)))
);

-- The directory is public. Only trusted operators can import or edit business listings.
create policy businesses_read on public.businesses for select to anon, authenticated using (true);

-- Clients can read startup flags. Trusted operators control changes.
create policy flags_read on public.feature_flags for select to anon, authenticated using (true);

-- Notification contents are visible only to the recipient.
create policy notifications_own_read on public.notifications for select to authenticated
using (user_id = (select auth.uid()));

-- Recipients may update their read timestamp. Notification creation is server-only.
create policy notifications_own_update on public.notifications for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Push subscriptions contain private delivery keys and remain accessible to their owner only.
create policy subscriptions_own_read on public.push_subscriptions for select to authenticated
using (user_id = (select auth.uid()));

-- Users can register push subscriptions only for their own account.
create policy subscriptions_own_insert on public.push_subscriptions for insert to authenticated
with check (user_id = (select auth.uid()));

-- Users can rotate delivery keys on their own subscriptions.
create policy subscriptions_own_update on public.push_subscriptions for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Users can unregister their own subscriptions.
create policy subscriptions_own_delete on public.push_subscriptions for delete to authenticated
using (user_id = (select auth.uid()));

-- Users can read their own name history. Only the profile trigger and trusted operators can write it.
create policy name_changes_own_read on public.name_change_log for select to authenticated
using (profile_id = (select auth.uid()));

-- The Google hash registry and posting quota have no client policies or grants.
