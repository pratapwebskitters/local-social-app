create function egra_private.set_location_path() returns trigger
language plpgsql set search_path = '' as $$
declare
  parent public.locations;
begin
  if tg_op = 'UPDATE' then
    if (new.slug, new.parent_id, new.level, new.path)
       is distinct from (old.slug, old.parent_id, old.level, old.path) then
      raise exception 'Location hierarchy fields are immutable' using errcode = '23514';
    end if;
    return new;
  end if;

  if new.parent_id is null then
    if new.level <> 'district' then
      raise exception 'Only districts can be root locations' using errcode = '23514';
    end if;
    new.path := '/' || new.slug || '/';
    return new;
  end if;

  select * into strict parent from public.locations where id = new.parent_id;
  if not (case new.level
    when 'subdivision' then parent.level = 'district'
    when 'block' then parent.level = 'subdivision'
    when 'municipality' then parent.level = 'subdivision'
    when 'ward' then parent.level = 'municipality'
    when 'gram_panchayat' then parent.level = 'block'
    when 'village' then parent.level = 'gram_panchayat'
    when 'para' then parent.level in ('ward', 'village')
    else false
  end) then
    raise exception 'Invalid parent level for location %', new.slug using errcode = '23514';
  end if;
  new.path := parent.path || new.slug || '/';
  return new;
end;
$$;

create trigger location_path before insert or update of slug, parent_id, level, path
on public.locations for each row execute function egra_private.set_location_path();

create function egra_private.google_hash(account uuid) returns text
language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to(provider_id, 'UTF8')), 'hex')
  from auth.identities
  where user_id = account and provider = 'google'
  order by created_at, id
  limit 1
$$;

create function egra_private.is_account_banned(account uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = account and is_banned)
    or exists (
      select 1 from public.banned_accounts
      where google_sub_hash = egra_private.google_hash(account)
    )
$$;

create function egra_private.prepare_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  google_hash text;
  normalized_name text;
  required_badge public.profile_badge;
begin
  if tg_op = 'INSERT' then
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
      if statement_timestamp() < coalesce(old.name_changed_at, old.created_at) + interval '720 hours' then
        raise exception 'Display name can change once per 30 days' using errcode = '23514';
      end if;
      new.name_changed_at := statement_timestamp();
      insert into public.name_change_log(profile_id, old_name, new_name)
      values (old.id, old.display_name, new.display_name);
    end if;
    if new.location_id is distinct from old.location_id then
      if statement_timestamp() < coalesce(old.location_changed_at, old.created_at) + interval '720 hours' then
        raise exception 'Location can change once per 30 days' using errcode = '23514';
      end if;
      new.location_changed_at := statement_timestamp();
    end if;
  end if;
  return new;
end;
$$;

create trigger profile_identity before insert or update of display_name, location_id, badge
on public.profiles for each row execute function egra_private.prepare_profile();

create function egra_private.sync_profile_ban() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  sub_hash text := egra_private.google_hash(new.id);
begin
  if sub_hash is null then
    raise exception 'A linked Google identity is required to change account bans' using errcode = '23514';
  end if;
  if new.is_banned then
    insert into public.banned_accounts(google_sub_hash) values (sub_hash) on conflict do nothing;
  else
    delete from public.banned_accounts where google_sub_hash = sub_hash;
  end if;
  return new;
end;
$$;

create trigger sync_initial_ban after insert on public.profiles
for each row when (new.is_banned) execute function egra_private.sync_profile_ban();
create trigger sync_changed_ban after update of is_banned on public.profiles
for each row when (old.is_banned is distinct from new.is_banned)
execute function egra_private.sync_profile_ban();

create function egra_private.prepare_post() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  origin public.locations;
  account_created timestamptz;
  posted_at timestamptz := statement_timestamp();
begin
  new.title := nullif(normalize(regexp_replace(new.title, '^[[:space:]]+|[[:space:]]+$', '', 'g')), '');
  new.body := normalize(regexp_replace(new.body, '^[[:space:]]+|[[:space:]]+$', '', 'g'));

  if tg_op = 'UPDATE' then
    if (new.location_id, new.scope_location_id) is distinct from (old.location_id, old.scope_location_id) then
      raise exception 'Post location and scope are fixed at publication' using errcode = '23514';
    end if;
    return new;
  end if;

  new.created_at := posted_at;
  select coalesce(account.created_at, profile.created_at) into strict account_created
  from auth.users account join public.profiles profile on profile.id = account.id
  where account.id = new.author_id;
  if posted_at < account_created + interval '168 hours' then
    -- A transactional counter survives post deletion and serializes concurrent inserts.
    insert into egra_private.daily_post_usage as usage (account_id, day, used)
    values (new.author_id, (posted_at at time zone 'Asia/Kolkata')::date, 1)
    on conflict (account_id, day) do update set used = usage.used + 1 where usage.used < 3;
    if not found then
      raise exception 'New accounts can publish three posts per day' using errcode = '23514';
    end if;
  end if;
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

create trigger prepare_post before insert or update of title, body, location_id, scope_location_id
on public.posts for each row execute function egra_private.prepare_post();

create function egra_private.prepare_comment() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.body := normalize(regexp_replace(new.body, '^[[:space:]]+|[[:space:]]+$', '', 'g'));
  return new;
end;
$$;

create trigger prepare_comment before insert or update of body on public.comments
for each row execute function egra_private.prepare_comment();

create function egra_private.require_unbanned_writer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  writer uuid;
begin
  case tg_table_name
    when 'posts', 'comments' then writer := new.author_id;
    when 'reports' then writer := new.reporter_id;
    when 'upvotes' then writer := new.user_id;
  end case;
  if egra_private.is_account_banned(writer) then
    raise exception 'Account is banned' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- BEFORE triggers run in name order, so check bans before charging the posting quota.
create trigger check_writer_ban before insert on public.posts
for each row execute function egra_private.require_unbanned_writer();
create trigger check_writer_ban before insert on public.comments
for each row execute function egra_private.require_unbanned_writer();
create trigger check_writer_ban before insert on public.reports
for each row execute function egra_private.require_unbanned_writer();
create trigger check_writer_ban before insert on public.upvotes
for each row execute function egra_private.require_unbanned_writer();

create function egra_private.count_upvote() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set upvote_count = upvote_count + 1 where id = new.post_id;
  else
    update public.posts set upvote_count = upvote_count - 1 where id = old.post_id;
  end if;
  return null;
end;
$$;

create trigger count_upvote after insert or delete on public.upvotes
for each row execute function egra_private.count_upvote();

create function egra_private.count_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.post_id is not null then
      update public.posts
      set report_count = report_count + 1, is_hidden = is_hidden or report_count + 1 >= 3
      where id = new.post_id;
    else
      update public.comments set report_count = report_count + 1 where id = new.comment_id;
    end if;
  elsif old.post_id is not null then
    update public.posts set report_count = report_count - 1 where id = old.post_id;
  else
    update public.comments set report_count = report_count - 1 where id = old.comment_id;
  end if;
  return null;
end;
$$;

create trigger count_report after insert or delete on public.reports
for each row execute function egra_private.count_report();

create function egra_private.keep_interaction_target() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Delete and recreate interactions to change their target or author' using errcode = '23514';
end;
$$;

create trigger upvote_target_immutable before update of post_id, user_id on public.upvotes
for each row when ((old.post_id, old.user_id) is distinct from (new.post_id, new.user_id))
execute function egra_private.keep_interaction_target();

create trigger report_target_immutable before update of post_id, comment_id, reporter_id on public.reports
for each row when ((old.post_id, old.comment_id, old.reporter_id)
  is distinct from (new.post_id, new.comment_id, new.reporter_id))
execute function egra_private.keep_interaction_target();
