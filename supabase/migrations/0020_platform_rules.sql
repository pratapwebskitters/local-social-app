alter table public.profiles add column posting_limited_until timestamptz;
alter table public.profiles add column posts_per_day_override integer check (posts_per_day_override between 0 and 1000);
-- Private account controls must not become visible through the existing table-wide SELECT grant.
revoke select on public.profiles from authenticated;
grant select (id,display_name,badge,location_id,created_at,consent_version,consent_at,role,scope_location_id,
  is_banned,name_changed_at,location_changed_at,posting_limited_until) on public.profiles to authenticated;

alter table egra_private.daily_post_usage drop constraint daily_post_usage_used_check;
alter table egra_private.daily_post_usage add check (used > 0);
create table egra_private.daily_rule_usage(
  account_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  metric text not null,
  used integer not null check (used > 0),
  primary key(account_id,day,metric)
);
alter table egra_private.daily_rule_usage enable row level security;
revoke all on egra_private.daily_rule_usage from public, anon, authenticated;

create function egra_private.is_new_account(actor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from auth.users u join public.profiles p on p.id=u.id
    where u.id=actor and statement_timestamp() < coalesce(u.created_at,p.created_at)
      + egra_private.setting_int('new_account_days') * interval '24 hours')
$$;

create function egra_private.enforce_quota(actor uuid, metric text, allowance int)
returns void language plpgsql security definer set search_path = '' as $$
declare today date := (statement_timestamp() at time zone 'Asia/Kolkata')::date;
begin
  if allowance > 0 then
    insert into egra_private.daily_rule_usage as usage values(actor,today,metric,1)
      on conflict on constraint daily_rule_usage_pkey do update set used=usage.used+1 where usage.used < allowance;
    if found then return; end if;
  end if;
  raise exception 'Daily limit reached' using errcode='PEG04',detail=metric,
    hint=((today+1)::timestamp at time zone 'Asia/Kolkata')::text;
end
$$;
create function egra_private.enforce_post_quota(actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare today date := (statement_timestamp() at time zone 'Asia/Kolkata')::date;
  metric text := case when egra_private.is_new_account(actor) then 'posts_per_day_new_account' else 'posts_per_day_established' end;
  allowance integer;
begin
  select coalesce(posts_per_day_override,egra_private.setting_int(metric)) into allowance from public.profiles where id=actor;
  if allowance > 0 then
    insert into egra_private.daily_post_usage as usage values(actor,today,1)
      on conflict(account_id,day) do update set used=usage.used+1 where usage.used < allowance;
    if found then return; end if;
  end if;
  raise exception 'Daily limit reached' using errcode='PEG04', detail=metric,
    hint=((today+1)::timestamp at time zone 'Asia/Kolkata')::text;
end
$$;

-- Existing writes on the current Kolkata day still count toward the new limits.
insert into egra_private.daily_post_usage(account_id,day,used)
select author_id,(created_at at time zone 'Asia/Kolkata')::date,count(*) from public.posts
where (created_at at time zone 'Asia/Kolkata')::date=(now() at time zone 'Asia/Kolkata')::date
group by author_id,(created_at at time zone 'Asia/Kolkata')::date
on conflict(account_id,day) do update set used=greatest(egra_private.daily_post_usage.used,excluded.used);

insert into egra_private.daily_rule_usage
select actor,(created_at at time zone 'Asia/Kolkata')::date,metric,count(*) from (
  select author_id actor,created_at,'category_limits.'||category metric from public.posts union all
  select author_id,created_at,'comments_per_day' from public.comments union all
  select user_id,created_at,'likes_per_day' from public.upvotes union all
  select reporter_id,created_at,'reports_per_user_per_day' from public.reports
) history where (created_at at time zone 'Asia/Kolkata')::date=(now() at time zone 'Asia/Kolkata')::date
group by actor,(created_at at time zone 'Asia/Kolkata')::date,metric;

create function egra_private.check_platform_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (auth.uid() is not null or auth.role()='anon') and not egra_private.platform_writable() then
    raise exception 'Read-only mode' using errcode='EG002';
  end if;
  return case when tg_op='DELETE' then old else new end;
end
$$;
do $$
declare item text;
begin
  foreach item in array array['profiles','posts','comments','reports','upvotes','post_media','notifications','push_subscriptions']
  loop
    execute format('create trigger aa_platform_writable before insert or update or delete on public.%I for each row execute function egra_private.check_platform_write()',item);
  end loop;
end
$$;
create function egra_private.check_signup_open() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not egra_private.setting_enabled('signups_open') then
    raise exception 'Signups closed' using errcode='EG003';
  end if;
  if egra_private.setting_enabled('read_only_mode') then
    raise exception 'Read-only mode' using errcode='EG002';
  end if;
  return new;
end
$$;
create trigger egra_check_signup_open before insert on auth.users
for each row execute function egra_private.check_signup_open();

-- Storage operations are separately guarded, including direct authenticated requests.
create policy egra_platform_upload on storage.objects as restrictive for insert to authenticated
with check (bucket_id not in ('images','post-previews') or egra_private.platform_writable());
create policy egra_platform_replace on storage.objects as restrictive for update to authenticated
using (bucket_id not in ('images','post-previews') or egra_private.platform_writable())
with check (bucket_id not in ('images','post-previews') or egra_private.platform_writable());
create policy egra_platform_remove on storage.objects as restrictive for delete to authenticated
using (bucket_id not in ('images','post-previews') or egra_private.platform_writable());

create function egra_private.charge_interaction() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  case tg_table_name
    when 'comments' then
      perform egra_private.enforce_quota(new.author_id,'comments_per_day',egra_private.setting_int('comments_per_day'));
    when 'upvotes' then
      perform egra_private.enforce_quota(new.user_id,'likes_per_day',egra_private.setting_int('likes_per_day'));
    when 'reports' then
      perform egra_private.enforce_quota(new.reporter_id,'reports_per_user_per_day',egra_private.setting_int('reports_per_user_per_day'));
  end case;
  return null;
end
$$;
create trigger aa_charge_comment after insert on public.comments for each row execute function egra_private.charge_interaction();
create trigger aa_charge_like after insert on public.upvotes for each row execute function egra_private.charge_interaction();
create trigger aa_charge_report after insert on public.reports for each row execute function egra_private.charge_interaction();

create or replace function egra_private.author_edit_slot(actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if egra_private.is_new_account(actor) then perform egra_private.enforce_post_quota(actor); end if;
end
$$;

create table public.abuse_keywords(
  id uuid primary key default gen_random_uuid(),
  word text not null check (char_length(word) between 1 and 100),
  match_type text not null check (match_type in ('contains','whole_word')),
  action text not null check (action in ('block','review')),
  unique(word,match_type)
);
alter table public.abuse_keywords enable row level security;
revoke all on public.abuse_keywords from public,anon,authenticated;
insert into public.abuse_keywords(word,match_type,action)
select word,'whole_word','block' from unnest(array[
  'fuck','fucking','motherfucker','bitch','asshole','whore','চোদনা','মাদারচোদ','খানকি','হারামজাদা','বালছাল'
]) word;

create table egra_private.keyword_review (
  kind text check (kind in ('post','comment')),
  target uuid,
  matched_at timestamptz not null default now(),
  primary key(kind,target)
);
alter table egra_private.keyword_review enable row level security;
revoke all on egra_private.keyword_review from public,anon,authenticated;

create function egra_private.keyword_matches(sentence text, needle text, mode text)
returns boolean language plpgsql immutable set search_path = '' as $$
declare offset_at int := 1; hit int; candidate int;
begin
  if needle = '' then return false; end if;
  if mode='contains' then return strpos(sentence,needle)>0; end if;
  loop
    hit := strpos(substr(sentence,offset_at),needle);
    if hit=0 then return false; end if;
    candidate := offset_at+hit-1;
    if (candidate=1 or substr(sentence,candidate-1,1) !~ '[[:alnum:]_ঀ-৿]')
      and substr(sentence,candidate+length(needle),1) !~ '[[:alnum:]_ঀ-৿]' then return true; end if;
    offset_at := candidate+1;
  end loop;
end
$$;

create or replace function egra_private.contains_abuse(value text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.abuse_keywords where action='block'
    and egra_private.keyword_matches(normalize(lower(coalesce(value,''))),word,match_type))
$$;

create function egra_private.queue_keyword_match() returns trigger
language plpgsql security definer set search_path = '' as $$
declare contents text := new.body;
begin
  if tg_table_name='posts' then contents := coalesce(new.title,'') || ' ' || contents; end if;
  if exists(select 1 from public.abuse_keywords where action='review'
    and egra_private.keyword_matches(normalize(lower(contents)),word,match_type)) then
    insert into egra_private.keyword_review(kind,target)
      values(case when tg_table_name='posts' then 'post' else 'comment' end,new.id) on conflict do nothing;
  end if;
  return null;
end
$$;
create trigger queue_post_keyword_review after insert or update of title,body on public.posts
for each row execute function egra_private.queue_keyword_match();
create trigger queue_comment_keyword_review after insert or update of body on public.comments
for each row execute function egra_private.queue_keyword_match();

alter table public.posts add column report_score integer not null default 0 check(report_score>=0);
update public.posts set report_score=report_count;
alter table public.reports add column score smallint not null default 1 check(score between 0 and 1), add column dismissed_at timestamptz;
create function egra_private.weight_report() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.score := case when egra_private.is_new_account(new.reporter_id)
    then egra_private.setting_int('new_account_report_weight') else 1 end;
  return new;
end
$$;
create trigger report_weight before insert on public.reports for each row execute function egra_private.weight_report();

create or replace function egra_private.count_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare target public.posts; delta int;
begin
  if tg_op = 'DELETE' and old.dismissed_at is not null then return null; end if;
  if tg_op = 'INSERT' then
    if new.post_id is not null then
      update public.posts set report_count=report_count+1, report_score=report_score+new.score,
        is_hidden=is_hidden or report_score+new.score>=egra_private.setting_int('report_auto_hide_threshold')
      where id=new.post_id returning * into target;
      if found and new.score>0 and target.report_score>=egra_private.setting_int('report_auto_hide_threshold')
         and target.report_score-new.score<egra_private.setting_int('report_auto_hide_threshold') then
        perform egra_private.audit_admin('post.auto_hide',target.id::text,null,jsonb_build_object('score',target.report_score),'Weighted reports');
        if egra_private.setting_enabled('auto_ban_enabled') then
          update public.profiles set is_banned=true where id=target.author_id and role='user' and not is_banned;
          if found then
            perform egra_private.audit_admin('user.auto_ban',target.author_id::text,to_jsonb(false),to_jsonb(true),'Weighted reports');
          end if;
        end if;
      end if;
    else update public.comments set report_count=report_count+1 where id=new.comment_id; end if;
  elsif old.post_id is not null then
    update public.posts set report_count=greatest(0,report_count-1),report_score=greatest(0,report_score-old.score)
      where id=old.post_id;
  else update public.comments set report_count=greatest(0,report_count-1) where id=old.comment_id; end if;
  return null;
end
$$;

revoke all on function egra_private.is_new_account(uuid),egra_private.enforce_quota(uuid,text,integer),
  egra_private.enforce_post_quota(uuid),egra_private.check_platform_write(),egra_private.charge_interaction(),
  egra_private.keyword_matches(text,text,text),egra_private.queue_keyword_match(),egra_private.weight_report()
  from public,anon,authenticated;

create or replace function egra_private.prepare_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  google_hash text;
  normalized_name text;
  required_badge public.profile_badge;
begin
  if tg_op = 'INSERT' then
    if not egra_private.setting_enabled('signups_open') then raise exception 'Signups closed' using errcode='EG003'; end if;
    google_hash := egra_private.google_hash(new.id);
    if google_hash is null then
      raise exception 'A linked Google identity is required' using errcode = '23514';
    end if;
    new.is_banned := new.is_banned or exists (
      select 1 from public.banned_accounts where google_sub_hash = google_hash
    );
  end if;

  new.display_name := normalize(btrim(regexp_replace(new.display_name, '[[:space:]]+', ' ', 'g')));
  normalized_name := lower(new.display_name);

  for required_badge in
    select distinct reserved.badge from (values
      ('admin', 'admin'::public.profile_badge),
      ('অ্যাডমিন', 'admin'),
      ('moderator', 'moderator'),
      ('মডারেটর', 'moderator'),
      ('official', 'official'),
      ('police', 'police'),
      ('পুলিশ', 'police'),
      ('পৌরসভা', 'municipality')
    ) as reserved(word, badge)
    where case when reserved.word ~ '^[a-z]+$'
      then normalized_name ~ ('(^|[^a-z])' || reserved.word || '([^a-z]|$)')
      else strpos(normalized_name, reserved.word) > 0
    end
  loop
    if new.badge is distinct from required_badge then
      raise exception 'Display name contains a reserved word' using errcode = '23514';
    end if;
  end loop;

  if tg_op = 'UPDATE' then
    if new.display_name is distinct from old.display_name then
      if not egra_private.is_admin() and statement_timestamp() < coalesce(old.name_changed_at, old.created_at) + egra_private.setting_int('display_name_change_days') * interval '24 hours' then
        raise exception 'Display name can change once per 30 days' using errcode = '23514';
      end if;
      new.name_changed_at := statement_timestamp();
      insert into public.name_change_log(profile_id, old_name, new_name)
      values (old.id, old.display_name, new.display_name);
    end if;
    if new.location_id is distinct from old.location_id then
      if statement_timestamp() < coalesce(old.location_changed_at, old.created_at) + egra_private.setting_int('location_change_days') * interval '24 hours' then
        raise exception 'Location can change once per 30 days' using errcode = '23514';
      end if;
      new.location_changed_at := statement_timestamp();
    end if;
  end if;
  return new;
end;
$$;

create or replace function egra_private.prepare_post() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  origin public.locations;
  actor_role public.profile_role;
  category_role public.profile_role;
  cap integer;
  posted_at timestamptz := statement_timestamp();
begin
  new.title := nullif(normalize(regexp_replace(new.title, '^[[:space:]]+|[[:space:]]+$', '', 'g')), '');
  new.body := normalize(regexp_replace(new.body, '^[[:space:]]+|[[:space:]]+$', '', 'g'));

  if (new.title is not null and char_length(new.title) > egra_private.setting_int('post_title_max'))
     or char_length(new.body) > egra_private.setting_int('post_body_max') then
    raise exception 'Post exceeds configured length' using errcode='EG004';
  end if;
  select role into actor_role from public.profiles where id=new.author_id;
  category_role := (egra_private.get_setting('category_post_roles.'||new.category) #>> '{}')::public.profile_role;
  if actor_role < category_role then raise exception 'Category requires another role' using errcode='EG005'; end if;
  if tg_op = 'UPDATE' then
    if (new.location_id, new.scope_location_id) is distinct from (old.location_id, old.scope_location_id) then
      raise exception 'Post location and scope are fixed at publication' using errcode = '23514';
    end if;
    if new.category is distinct from old.category then
      cap := egra_private.setting_int('category_limits.'||new.category);
      perform egra_private.enforce_quota(new.author_id,'category_limits.'||new.category,case when cap=0 then 2147483647 else cap end);
    end if;
    return new;
  end if;

  new.created_at := posted_at;
  if exists(select 1 from public.profiles where id=new.author_id and posting_limited_until > posted_at) then
    raise exception 'Posting restricted' using errcode='EG006',
      hint=(select posting_limited_until::text from public.profiles where id=new.author_id);
  end if;
  perform egra_private.enforce_post_quota(new.author_id);
  cap := egra_private.setting_int('category_limits.'||new.category);
  perform egra_private.enforce_quota(new.author_id,'category_limits.'||new.category,case when cap=0 then 2147483647 else cap end);
  select l.* into strict origin from public.locations l
  join public.profiles p on p.location_id = l.id where p.id = new.author_id;
  new.location_id := origin.id;

  if new.scope_location_id is null then
    select id into new.scope_location_id from public.locations
    where origin.path like path || '%'
      and (new.category = 'alerts' or
           (new.category = 'ask' and level in ('municipality', 'block')))
    order by char_length(path) limit 1;
    new.scope_location_id := coalesce(new.scope_location_id, origin.id);
  end if;

  if not exists (
    select 1 from public.locations
    where id = new.scope_location_id and origin.path like path || '%'
  ) then
    raise exception 'Post scope must be the posting location or an ancestor' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger prepare_post on public.posts;
create trigger prepare_post before insert or update of title,body,category,location_id,scope_location_id
on public.posts for each row execute function egra_private.prepare_post();

create or replace function public.publish_post(
  post_id uuid,
  post_category public.post_category,
  post_scope uuid,
  post_title text,
  post_body text,
  image_paths text[]
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  publisher uuid := auth.uid();
  attachment text;
  attachment_count integer := coalesce(cardinality(image_paths), 0);
  position smallint := 0;
begin
  if publisher is null or post_id is null then
    raise exception 'Sign-in and a post ID are required' using errcode = '42501';
  end if;

  -- Serialize retries so a lost response never creates a second post or uses a second daily slot.
  perform pg_advisory_xact_lock(hashtextextended(publisher::text || '/' || post_id::text, 0));
  if exists (select 1 from public.posts where id = post_id and author_id = publisher) then
    return post_id;
  end if;

  if attachment_count > egra_private.setting_int('max_images_per_post') then
    raise exception 'Image cap reached' using errcode = 'EG007';
  end if;

  insert into public.posts (id, author_id, category, scope_location_id, title, body)
  values (post_id, publisher, post_category, post_scope, post_title, post_body);

  foreach attachment in array coalesce(image_paths, array[]::text[]) loop
    if attachment is null or split_part(attachment, '/', 1) <> publisher::text
      or not exists (
        select 1 from storage.objects
        where bucket_id = 'images' and name = attachment
          and coalesce((metadata->>'size')::integer,0) <= egra_private.setting_int('max_image_kb') * 1024
      ) then
      raise exception 'Attachment must be an existing upload owned by the author' using errcode = '23514';
    end if;

    position := position + 1;
    insert into public.post_media (post_id, kind, image_slot, object_path)
    values (publish_post.post_id, 'image', position, attachment);
  end loop;
  return post_id;
end;
$$;

create or replace function public.author_edit_post(target uuid, new_title text, new_body text,
  new_category public.post_category, remove_images text[] default array[]::text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  previous public.posts;
begin
  if actor is null or egra_private.is_account_banned(actor) then
    raise exception 'Author access required' using errcode = '42501';
  end if;
  select * into previous from public.posts where id = target and author_id = actor and deleted_at is null for update;
  if not found then raise exception 'Post unavailable' using errcode = 'PEG01'; end if;
  if previous.is_hidden then raise exception 'Post hidden' using errcode = 'PEG02'; end if;
  if not egra_private.setting_enabled('allow_post_edit') or statement_timestamp() >= previous.created_at + egra_private.setting_int('post_edit_window_hours') * interval '1 hour' then
    raise exception 'Post edit window expired' using errcode = 'PEG03';
  end if;
  if exists (select 1 from unnest(remove_images) as image(path) where not exists (
    select 1 from public.post_media where post_id = target and kind = 'image'
      and object_path = image.path and removed_at is null
  )) then raise exception 'Invalid image selection' using errcode = '23514'; end if;

  perform egra_private.author_edit_slot(actor);
  insert into public.post_revisions (post_id, title, body, category, edited_at)
  values (target, previous.title, previous.body, previous.category, previous.edited_at);
  -- Existing triggers normalize text and reject abuse. Any error rolls back the slot and revision.
  update public.posts set title = new_title, body = new_body, category = new_category,
    edited_at = statement_timestamp() where id = target;
  update public.post_media set removed_at = statement_timestamp()
    where post_id = target and kind = 'image' and object_path = any(remove_images);
end
$$;

create or replace function public.author_remove_post(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or egra_private.is_account_banned(actor) then
    raise exception 'Author access required' using errcode = '42501';
  end if;
  if not egra_private.setting_enabled('allow_post_delete') then raise exception 'Author deletion disabled' using errcode='EG008'; end if;
  update public.posts set deleted_at = statement_timestamp()
    where id = target and author_id = actor and deleted_at is null;
  if not found then raise exception 'Post unavailable' using errcode = 'PEG01'; end if;
end
$$;

create or replace function public.author_edit_comment(target uuid, parent_post uuid, new_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  previous public.comments;
begin
  if actor is null or egra_private.is_account_banned(actor) then
    raise exception 'Author access required' using errcode = '42501';
  end if;
  select * into previous from public.comments where id = target and post_id = parent_post
    and author_id = actor and deleted_at is null for update;
  if not found then raise exception 'Comment unavailable' using errcode = 'PEG01'; end if;
  if previous.is_hidden or not egra_private.is_post_public(parent_post)
    or not egra_private.comment_thread_open(previous.parent_comment_id) then
    raise exception 'Comment hidden' using errcode = 'PEG02';
  end if;
  if statement_timestamp() >= previous.created_at + egra_private.setting_int('comment_edit_window_minutes') * interval '1 minute' then
    raise exception 'Comment edit window expired' using errcode = 'PEG03';
  end if;
  perform egra_private.author_edit_slot(actor);
  update public.comments set body = new_body, edited_at = statement_timestamp() where id = target;
end
$$;

create or replace function egra_private.thread_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  addressed public.comments;
  root public.comments;
begin
  if tg_op = 'UPDATE' then
    if (new.post_id, new.parent_comment_id, new.reply_to_name) is distinct from
       (old.post_id, old.parent_comment_id, old.reply_to_name) then
      raise exception 'Comment thread is immutable' using errcode = 'PEG05';
    end if;
    return new;
  end if;

  new.reply_to_name := null;
  if new.parent_comment_id is null then return new; end if;
  if not egra_private.setting_enabled('replies_enabled') then raise exception 'Replies disabled' using errcode='EG009'; end if;
  select * into addressed from public.comments where id = new.parent_comment_id
    and post_id = new.post_id and not is_hidden and deleted_at is null for share;
  if not found then raise exception 'Reply target unavailable' using errcode = 'PEG05'; end if;

  if addressed.parent_comment_id is not null then
    select * into root from public.comments where id = addressed.parent_comment_id
      and post_id = new.post_id and parent_comment_id is null and not is_hidden for share;
    if not found then raise exception 'Reply thread unavailable' using errcode = 'PEG05'; end if;
    select display_name into new.reply_to_name from public.public_profiles where id = addressed.author_id;
    new.parent_comment_id := root.id;
  end if;

  perform egra_private.author_edit_slot(new.author_id);
  return new;
end
$$;

create or replace function public.record_post_view(target_post uuid, guest_browser uuid default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
begin
  if not egra_private.platform_writable() or not exists (select 1 from public.feature_flags where key = 'view_counts' and enabled) then
    return false;
  end if;

  if not exists (
    select 1 from public.posts
    where id = target_post and author_id is distinct from viewer
      and deleted_at is null and not is_hidden and not egra_private.is_account_banned(author_id)
  ) then
    return false;
  end if;

  if viewer is not null then
    insert into egra_private.member_post_views (post_id, viewer_id)
    values (target_post, viewer) on conflict do nothing;
  elsif guest_browser is not null then
    insert into egra_private.guest_post_views (post_id, view_day, browser_id)
    values (target_post, (now() at time zone 'UTC')::date, guest_browser) on conflict do nothing;
  else
    return false;
  end if;
  if not found then return false; end if;

  update public.posts set view_count = view_count + 1 where id = target_post;
  return true;
end
$$;

create or replace function public.expired_post_media()
returns table (post_id uuid, image_paths text[]) language sql stable security definer set search_path = '' as $$
  select post.id, coalesce(array_agg(media.object_path) filter (where media.object_path is not null), array[]::text[])
  from public.posts post left join public.post_media media on media.post_id = post.id and media.kind in ('image', 'og')
  where post.deleted_at < statement_timestamp() - egra_private.setting_int('purge_after_days') * interval '24 hours'
  group by post.id order by min(post.deleted_at), post.id limit 100
$$;

create or replace function public.purge_deleted_content(target_posts uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare removed integer;
begin
  delete from public.posts post
    where post.id = any(target_posts) and post.deleted_at < statement_timestamp() - egra_private.setting_int('purge_after_days') * interval '24 hours'
    and not exists (
      select 1 from public.post_media media join storage.objects object
      on object.bucket_id = case when media.kind = 'og' then 'post-previews' else 'images' end and object.name = media.object_path
      where media.post_id = post.id and media.kind in ('image', 'og')
    );
  get diagnostics removed = row_count;
  delete from public.comments where id in (
    select c.id from public.comments c where c.deleted_at < statement_timestamp() - egra_private.setting_int('purge_after_days') * interval '24 hours'
      and not exists (select 1 from public.comments child where child.parent_comment_id = c.id)
    order by c.deleted_at, c.id limit 100
  );
  update public.comments set body = '–'
    where id in (
      select c.id from public.comments c where c.deleted_at < statement_timestamp() - egra_private.setting_int('purge_after_days') * interval '24 hours'
        and c.body <> '–' and exists (select 1 from public.comments child where child.parent_comment_id = c.id)
      order by c.deleted_at, c.id limit 100
    );
  return removed;
end
$$;

create or replace function public.list_feed(
  feed_category public.post_category,
  cursor_rank integer default null,
  cursor_created_at timestamptz default null,
  cursor_id uuid default null
) returns table (scope_rank integer, item jsonb)
language sql stable security invoker set search_path = '' as $$
  with viewer as (
    select location.path from public.public_profiles profile
    join public.locations location on location.id = profile.location_id
    where profile.id = (select auth.uid())
  ),
  scopes as (
    select location.id,
      (row_number() over (order by length(location.path) desc) - 1)::integer as rank
    from public.locations location join viewer on viewer.path like location.path || '%'
    union all
    -- Guests have no neighborhood. Start at each launch subdivision, then include its ancestors.
    select location.id, case when location.level = 'subdivision' then 0 else 1 end
    from public.locations location
    where (select auth.uid()) is null
      and exists (
        select 1 from public.locations launch
        where launch.level = 'subdivision' and launch.is_launch_zone
          and launch.path like location.path || '%'
      )
  ),
  page as (
    select posts.*, scopes.rank*2+case when priority.pinned then 0 else 1 end as rank, settings.size
    from scopes
    cross join (select egra_private.setting_int('feed_page_size') as size) settings
    cross join (values (true),(false)) priority(pinned)
    cross join lateral (
      select post.* from public.posts post
      where post.deleted_at is null and not post.is_hidden and egra_private.is_post_public(post.id)
        and (feed_category is null or post.category = feed_category)
        and post.scope_location_id = scopes.id and post.is_pinned = priority.pinned
        and (cursor_rank is null or scopes.rank*2+case when priority.pinned then 0 else 1 end > cursor_rank or
          (scopes.rank*2+case when priority.pinned then 0 else 1 end = cursor_rank and (post.created_at, post.id) < (cursor_created_at, cursor_id)))
      order by post.created_at desc, post.id desc limit (egra_private.setting_int('feed_page_size')+1)
    ) posts
    order by rank, posts.created_at desc, posts.id desc limit (egra_private.setting_int('feed_page_size')+1)
  )
  select page.rank,
    jsonb_build_object(
      'id', page.id, 'page_size', page.size, 'pinned', page.is_pinned, 'title', page.title, 'body', left(page.body, 500),
      'category', page.category, 'created_at', page.created_at, 'upvote_count', page.upvote_count,
      'like_count', page.upvote_count, 'comment_count', visible_comments.total,
      'liked_by_me', egra_private.feed_post_liked(page.id), 'view_count', page.view_count,
      'edited_at', page.edited_at, 'owned_by_me', page.author_id = (select auth.uid()),
      'scope_name', location.display_bn, 'scope_name_en', location.display_en, 'author_name', author.display_name,
      'images', coalesce(images.paths, '[]'::jsonb)
    )
  from page join public.locations location on location.id = page.scope_location_id
  join public.public_profiles author on author.id = page.author_id
  left join lateral (
    select jsonb_agg(media.object_path order by media.image_slot) paths
    from public.post_media media where media.post_id = page.id and media.kind = 'image' and media.removed_at is null
  ) images on true
  cross join lateral (
    select count(*) as total from public.comments comment
    where comment.post_id = page.id and not comment.is_hidden and comment.deleted_at is null
      and egra_private.comment_thread_open(comment.parent_comment_id)
  ) visible_comments
  order by page.rank, page.created_at desc, page.id desc
$$;

grant execute on function egra_private.setting_int(text) to anon, authenticated;
