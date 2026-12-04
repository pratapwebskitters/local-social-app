alter table public.businesses add column is_hidden boolean not null default false;
-- Public directory callers see only visible listings. The admin RPC uses its own access check.
alter policy businesses_read on public.businesses using (not is_hidden);

create table egra_private.moderation_handles(
  token uuid primary key default gen_random_uuid(),
  kind text not null check(kind in ('post','comment')),
  target uuid not null,
  unique(kind,target)
);
alter table egra_private.moderation_handles enable row level security;
revoke all on egra_private.moderation_handles from public,anon,authenticated;
insert into egra_private.moderation_handles(kind,target)
select 'post',id from public.posts union all select 'comment',id from public.comments;
create function egra_private.sync_moderation_handle() returns trigger
language plpgsql security definer set search_path = '' as $$
declare item text := case when tg_table_name='posts' then 'post' else 'comment' end;
begin
  if tg_op='INSERT' then
    insert into egra_private.moderation_handles(kind,target) values(item,new.id);
  else
    delete from egra_private.moderation_handles where kind=item and target=old.id;
    delete from egra_private.keyword_review where kind=item and target=old.id;
  end if;
  return null;
end
$$;
revoke all on function egra_private.sync_moderation_handle() from public,anon,authenticated;
create trigger moderation_post_handle after insert or delete on public.posts
for each row execute function egra_private.sync_moderation_handle();
create trigger moderation_comment_handle after insert or delete on public.comments
for each row execute function egra_private.sync_moderation_handle();

create function public.admin_query(section text, query_text text default '', item_filter text default '',
  category_filter text default '', page_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb; needle text := normalize(lower(btrim(coalesce(query_text,''))));
  skip integer := greatest(0,least(1000000,coalesce(page_offset,0)));
begin
  perform egra_private.console_access(section not in ('reports','posts'));
  case section
    when 'settings' then
      select jsonb_agg(to_jsonb(s) || jsonb_build_object('changed_by',p.display_name) order by s."group",s.key)
      into result from public.app_settings s left join public.profiles p on p.id=s.updated_by;
    when 'flags' then
      select jsonb_agg(to_jsonb(f) order by key) into result from public.feature_flags f;
    when 'keywords' then
      select jsonb_agg(to_jsonb(k) order by word,id) into result from (
        select * from public.abuse_keywords where strpos(word,needle)>0 order by word,id limit 26 offset skip
      ) k;
    when 'logs' then
      select jsonb_agg(to_jsonb(log) order by happened_at desc,id desc) into result from (
        select a.*,p.display_name actor_name from public.admin_audit_log a left join public.profiles p on p.id=a.actor_id
        where strpos(lower(concat_ws(' ',a.action,a.target,a.reason,p.display_name)),needle)>0
          and (coalesce(item_filter,'')='' or split_part(a.action,'.',1)=item_filter)
        order by happened_at desc,id desc limit 26 offset skip
      ) log;
    when 'locations' then
      select jsonb_agg(to_jsonb(location) order by path) into result from (
        select id,slug,path,display_en,display_bn,is_launch_zone,bn_verified from public.locations
        where strpos(lower(concat_ws(' ',display_en,display_bn,slug)),needle)>0
        order by path limit 26 offset skip
      ) location;
    when 'location_options' then
      select jsonb_agg(jsonb_build_object('id',id,'slug',slug,'display_en',display_en,'display_bn',display_bn) order by path)
        into result from public.locations;
    when 'businesses' then
      select jsonb_agg(to_jsonb(b) order by name_bn,id) into result from (
        select id,location_id,name_bn,name_en,category,address_bn,phone,whatsapp,verified_level,
          is_featured,featured_until,is_hidden from public.businesses
        where strpos(lower(concat_ws(' ',name_bn,name_en,address_bn)),needle)>0
          and (coalesce(category_filter,'')='' or category=category_filter)
          and (coalesce(item_filter,'')='' or case item_filter
            when 'hidden' then is_hidden when 'featured' then is_featured and featured_until>now()
            when 'visible' then not is_hidden else false end)
        order by name_bn,id limit 26 offset skip
      ) b;
    when 'users' then
      select jsonb_agg(to_jsonb(profile) order by created_at desc,id desc) into result from (
        select p.id,p.display_name,p.role,p.is_banned,p.created_at,p.posting_limited_until,p.posts_per_day_override,
          u.email, l.display_en as location_en,l.display_bn as location_bn,
          (select count(*) from public.posts where author_id=p.id) posts,
          (select count(*) from public.comments where author_id=p.id) comments,
          (select count(*) from public.reports where reporter_id=p.id) reports,
          coalesce((select jsonb_agg(to_jsonb(history) order by happened_at desc) from (
            select a.happened_at,a.action,a.reason from public.admin_audit_log a
            where a.target=p.id::text and a.action in ('user.ban','user.unban','user.auto_ban','user.limit')
            order by happened_at desc,id desc limit 10
          ) history),'[]'::jsonb) history
        from public.profiles p join auth.users u on u.id=p.id join public.locations l on l.id=p.location_id
        where strpos(lower(concat_ws(' ',p.display_name,u.email)),needle)>0
          and (coalesce(item_filter,'')='' or item_filter=p.role::text or (item_filter='banned' and p.is_banned))
        order by p.created_at desc,p.id desc limit 26 offset skip
      ) profile;
    when 'dashboard' then
      with bounds as (select (now() at time zone 'Asia/Kolkata')::date::timestamp at time zone 'Asia/Kolkata' as day,
        now()-interval '7 days' as week),
      p as (select count(*) filter(where created_at>=day) posts_today,count(*) filter(where created_at>=week) posts_week,
        count(distinct author_id) filter(where created_at>=week) active_posters,
        count(*) filter(where is_hidden and deleted_at is null) hidden_posts from public.posts cross join bounds),
      c as (select count(*) filter(where created_at>=day) comments_today,count(*) filter(where created_at>=week) comments_week
        from public.comments cross join bounds),
      r as (select count(*) filter(where created_at>=day) reports_today,count(*) filter(where created_at>=week) reports_week,
        count(*) filter(where dismissed_at is null) open_reports from public.reports cross join bounds),
      u as (select count(*) filter(where created_at>=day) users_today,count(*) filter(where created_at>=week) users_week,
        count(*) filter(where is_banned) bans from public.profiles cross join bounds)
      select to_jsonb(p)||to_jsonb(c)||to_jsonb(r)||to_jsonb(u)||jsonb_build_object('categories',
        (select jsonb_object_agg(category.value::text,(select count(*) from public.posts where posts.category=category.value))
          from unnest(enum_range(null::public.post_category)) category(value)))
      into result from p,c,r,u;
      return result;
    else
      if section not in ('reports','posts','comments') then raise exception 'Section unavailable' using errcode='EG001'; end if;
      with candidates as (
        select 'post'::text kind,p.id target,p.author_id,p.scope_location_id,p.title,p.body,p.created_at,
          p.category::text,p.is_hidden hidden,p.deleted_at is not null deleted,p.is_pinned pinned,p.report_count
        from public.posts p where section in ('posts','reports') and egra_private.can_moderate(p.scope_location_id)
        union all
        select 'comment',c.id,c.author_id,p.scope_location_id,null,c.body,c.created_at,
          p.category::text,c.is_hidden,c.deleted_at is not null,false,c.report_count
        from public.comments c join public.posts p on p.id=c.post_id
        where section in ('comments','reports') and egra_private.can_moderate(p.scope_location_id)
      ), filtered as (
        select h.token::text id,c.kind,a.display_name author_name,left(c.body,500) body,c.title,c.created_at,
          c.category,c.hidden,c.deleted,c.pinned,c.report_count,
          case when egra_private.is_admin() then c.author_id::text end author_id,
          a.is_banned banned,k.target is not null keyword_review,c.target
        from candidates c join public.public_profiles a_public on a_public.id=c.author_id
          join public.profiles a on a.id=a_public.id
          join egra_private.moderation_handles h on h.kind=c.kind and h.target=c.target
          left join egra_private.keyword_review k on k.kind=c.kind and k.target=c.target
        where (section<>'reports' or c.report_count>0 or k.target is not null)
          and strpos(lower(concat_ws(' ',c.title,c.body,a.display_name)),needle)>0
          and (coalesce(category_filter,'')='' or c.category=category_filter)
          and (coalesce(item_filter,'')='' or case item_filter
            when 'hidden' then c.hidden when 'deleted' then c.deleted
            when 'pinned' then c.pinned when 'reported' then c.report_count>0 or k.target is not null
            when 'visible' then not c.hidden and not c.deleted else false end)
        order by c.created_at desc,c.target desc limit 26 offset skip
      )
      select jsonb_agg((to_jsonb(filtered)-'target') || jsonb_build_object('reasons',coalesce((
        select jsonb_object_agg(reason,total) from (
          select coalesce(r.reason,'other') reason,count(*) total from public.reports r
          where r.dismissed_at is null and (r.post_id=filtered.target or r.comment_id=filtered.target)
          group by coalesce(r.reason,'other')
        ) reasons
      ),'{}'::jsonb)) order by created_at desc,target desc) into result from filtered;
  end case;
  return coalesce(result,'[]'::jsonb);
end
$$;
revoke all on function public.admin_query(text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.admin_query(text,text,text,text,integer) to authenticated;

create function egra_private.change_content(kind text, target uuid, operation text, reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare previous jsonb; current_value jsonb; scope uuid;
begin
  perform egra_private.console_access(false);
  if not egra_private.platform_writable() then raise exception 'Read-only mode' using errcode='EG002'; end if;
  if kind='post' then
    perform pg_advisory_xact_lock(734523,1);
    select to_jsonb(p),p.scope_location_id into previous,scope from public.posts p where id=target for update;
  elsif kind='comment' then
    select to_jsonb(c),p.scope_location_id into previous,scope
    from public.comments c join public.posts p on p.id=c.post_id where c.id=target for update of c;
  end if;
  if scope is null or not egra_private.can_moderate(scope) then raise exception 'Outside scope' using errcode='42501'; end if;

  if operation='dismiss' then
    update public.reports set dismissed_at=now() where dismissed_at is null
      and ((kind='post' and post_id=target) or (kind='comment' and comment_id=target));
    delete from egra_private.keyword_review k where k.kind=change_content.kind and k.target=change_content.target;
    if kind='post' then update public.posts set report_count=0,report_score=0 where id=target;
    else update public.comments set report_count=0 where id=target; end if;
  elsif operation in ('hide','unhide','delete','restore') then
    if kind='post' then
      update public.posts set
        is_hidden=case when operation in ('hide','unhide') then operation='hide' else is_hidden end,
        deleted_at=case when operation='delete' then coalesce(deleted_at,now()) when operation='restore' then null else deleted_at end,
        is_pinned=case when operation='delete' then false else is_pinned end where id=target;
    else
      update public.comments set
        is_hidden=case when operation in ('hide','unhide') then operation='hide' else is_hidden end,
        deleted_at=case when operation='delete' then coalesce(deleted_at,now()) when operation='restore' then null else deleted_at end
      where id=target;
    end if;
  elsif kind='post' and operation in ('pin','unpin') then
    if operation='pin' then
      if previous->>'deleted_at' is not null then raise exception 'Deleted post cannot be pinned' using errcode='EG001'; end if;
      if not (previous->>'is_pinned')::boolean and
         (select count(*) from public.posts where is_pinned and deleted_at is null)>=egra_private.setting_int('max_pinned_posts')
      then raise exception 'Pin limit reached' using errcode='EG010'; end if;
    end if;
    update public.posts set is_pinned=(operation='pin') where id=target;
  else raise exception 'Unknown moderation action' using errcode='EG001';
  end if;
  if kind='post' then select to_jsonb(p) into current_value from public.posts p where id=target;
  else select to_jsonb(c) into current_value from public.comments c where id=target; end if;
  perform egra_private.audit_admin(kind||'.'||operation,target::text,previous,current_value,reason);
end
$$;
revoke all on function egra_private.change_content(text,uuid,text,text) from public,anon,authenticated;

create function public.admin_content_action(handle uuid, operation text, reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare item egra_private.moderation_handles;
begin
  perform egra_private.console_access(false);
  select * into item from egra_private.moderation_handles where token=handle;
  if not found then raise exception 'Item unavailable' using errcode='42501'; end if;
  perform egra_private.change_content(item.kind,item.target,operation,left(nullif(btrim(reason),''),500));
end
$$;

create function public.admin_user_action(account_id uuid, operation text, reason text, amount integer default null)
returns void language plpgsql security definer set search_path = '' as $$
declare previous public.profiles; current_value public.profiles;
begin
  perform egra_private.console_access();
  reason := normalize(btrim(coalesce(reason,'')));
  if char_length(reason) not between 1 and 500 then raise exception 'A reason is required' using errcode='EG011'; end if;
  select * into previous from public.profiles where id=account_id for update;
  if not found or (account_id=auth.uid() and operation in ('ban','limit')) then
    raise exception 'Account action denied' using errcode='42501';
  end if;
  case operation
    when 'ban' then update public.profiles set is_banned=true where id=account_id;
    when 'unban' then update public.profiles set is_banned=false where id=account_id;
    when 'limit' then
      if amount is null or amount not between 0 and 365 then raise exception 'Invalid days' using errcode='EG001'; end if;
      update public.profiles set posting_limited_until=case when amount=0 then null else now()+amount*interval '24 hours' end
      where id=account_id;
    when 'override' then
      if amount is not null and amount not between 0 and 1000 then raise exception 'Invalid override' using errcode='EG001'; end if;
      update public.profiles set posts_per_day_override=amount where id=account_id;
    when 'reset_name' then update public.profiles set display_name='Community member' where id=account_id;
    else raise exception 'Unknown account action' using errcode='EG001';
  end case;
  select * into current_value from public.profiles where id=account_id;
  perform egra_private.audit_admin('user.'||operation,account_id::text,to_jsonb(previous),to_jsonb(current_value),reason);
end
$$;

-- Older deployed console actions are still audited during rollout.
create or replace function public.admin_set_visibility(item_kind text,item_id uuid,make_hidden boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform egra_private.console_access();
  perform egra_private.change_content(item_kind,item_id,case when make_hidden then 'hide' else 'unhide' end,null);
end
$$;
-- Older clients cannot supply the required ban reason, so use the new RPC for bans.
revoke execute on function public.admin_ban_author(uuid),public.moderate_post(uuid,boolean,boolean),
  public.moderate_comment(uuid,boolean),public.moderate_profile_ban(uuid,boolean) from public,anon,authenticated;

create function public.admin_keyword_action(keyword_id uuid, operation text, term text, match text, effect text)
returns void language plpgsql security definer set search_path = '' as $$
declare previous public.abuse_keywords; current_value public.abuse_keywords;
begin
  perform egra_private.console_access();
  if operation not in ('save','remove') then raise exception 'Invalid keyword action' using errcode='EG001'; end if;
  if keyword_id is not null then
    select * into previous from public.abuse_keywords where id=keyword_id for update;
    if not found then raise exception 'Keyword unavailable' using errcode='EG001'; end if;
  end if;
  if operation='remove' then
    if keyword_id is null then raise exception 'Keyword unavailable' using errcode='EG001'; end if;
    delete from public.abuse_keywords where id=keyword_id;
  else
    term := normalize(lower(btrim(regexp_replace(coalesce(term,''),'[[:space:]]+',' ','g'))));
    if length(term) not between 1 and 100 or match not in ('contains','whole_word') or effect not in ('block','review') then
      raise exception 'Invalid keyword' using errcode='EG001';
    end if;
    if keyword_id is null then
      insert into public.abuse_keywords(word,match_type,action) values(term,match,effect) returning * into current_value;
    else
      update public.abuse_keywords set word=term,match_type=match,action=effect where id=keyword_id returning * into current_value;
    end if;
  end if;
  perform egra_private.audit_admin('keyword.'||operation,coalesce(keyword_id,current_value.id)::text,
    to_jsonb(previous),to_jsonb(current_value));
end
$$;

create function public.admin_test_keyword(sentence text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  perform egra_private.console_access();
  if length(coalesce(sentence,'')) not between 1 and 10000 then raise exception 'Invalid sentence' using errcode='EG001'; end if;
  select jsonb_agg(jsonb_build_object('word',word,'action',action) order by word) into result from public.abuse_keywords
  where egra_private.keyword_matches(normalize(lower(sentence)),word,match_type);
  return coalesce(result,'[]'::jsonb);
end
$$;

create function public.admin_save_location(location_id uuid, bn_name text,en_name text,launch boolean,verified boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare previous public.locations; current_value public.locations;
begin
  perform egra_private.console_access();
  select * into previous from public.locations where id=location_id for update;
  if not found or char_length(btrim(bn_name)) not between 1 and 120 or char_length(btrim(en_name)) not between 1 and 120
    or launch is null or verified is null then raise exception 'Invalid location' using errcode='EG001'; end if;
  update public.locations set display_bn=normalize(btrim(bn_name)),display_en=normalize(btrim(en_name)),
    is_launch_zone=launch,bn_verified=verified where id=location_id returning * into current_value;
  perform egra_private.audit_admin('location.save',location_id::text,to_jsonb(previous),to_jsonb(current_value));
end
$$;

create function public.admin_save_business(item jsonb, business_id uuid default null, from_import boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare previous public.businesses; current_value public.businesses; proposed public.businesses; listing text; location uuid;
begin
  perform egra_private.console_access();
  if jsonb_typeof(item) is distinct from 'object' then raise exception 'Invalid business' using errcode='EG001'; end if;
  proposed := jsonb_populate_record(null::public.businesses,item);
  listing := proposed.listing_key;
  location := proposed.location_id;
  if from_import then
    if listing is null or coalesce(proposed.is_placeholder,false) then raise exception 'Invalid production listing' using errcode='EG001'; end if;
    select id into location from public.locations where slug=item->>'location_slug';
    perform pg_advisory_xact_lock(hashtextextended('business/' || listing,0));
    select id into business_id from public.businesses where listing_key=listing;
  end if;
  if location is null or not exists(select 1 from public.locations where id=location)
    or proposed.name_bn is null or char_length(btrim(proposed.name_bn)) not between 1 and 160
    or proposed.name_en is null or char_length(btrim(proposed.name_en)) not between 1 and 160
    or proposed.category is null or proposed.category not in ('food','grocery','services','health','clinic','pharmacy','coaching','electrician','transport')
    or proposed.verified_level is null or proposed.verified_level not between 0 and 2 then
    raise exception 'Invalid listing data' using errcode='EG001';
  end if;
  if business_id is not null then
    select * into previous from public.businesses where id=business_id for update;
    if not found then raise exception 'Listing unavailable' using errcode='EG001'; end if;
  end if;
  insert into public.businesses(id,listing_key,location_id,name_bn,name_en,category,phone,whatsapp,address_bn,
    verified_level,is_featured,featured_until,is_hidden,is_placeholder,landmark_bn,opening_hours)
  values(coalesce(business_id,gen_random_uuid()),coalesce(previous.listing_key,listing),location,normalize(btrim(proposed.name_bn)),
    normalize(btrim(proposed.name_en)),proposed.category,nullif(proposed.phone,''),nullif(proposed.whatsapp,''),
    nullif(normalize(btrim(proposed.address_bn)),''),proposed.verified_level,coalesce(proposed.is_featured,false),
    proposed.featured_until,coalesce(proposed.is_hidden,previous.is_hidden,false),
    coalesce(proposed.is_placeholder,previous.is_placeholder,false),
    case when from_import then proposed.landmark_bn else previous.landmark_bn end,
    case when from_import then proposed.opening_hours else previous.opening_hours end)
  on conflict(id) do update set
    location_id=excluded.location_id,name_bn=excluded.name_bn,name_en=excluded.name_en,category=excluded.category,
    phone=excluded.phone,whatsapp=excluded.whatsapp,address_bn=excluded.address_bn,verified_level=excluded.verified_level,
    is_featured=excluded.is_featured,featured_until=excluded.featured_until,is_hidden=excluded.is_hidden,
    is_placeholder=excluded.is_placeholder,landmark_bn=excluded.landmark_bn,opening_hours=excluded.opening_hours
  returning * into current_value;
  perform egra_private.audit_admin('business.save',current_value.id::text,to_jsonb(previous),to_jsonb(current_value));
  return current_value.id;
end
$$;

create function public.admin_import_businesses(listings jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare item jsonb; total integer;
begin
  perform egra_private.console_access();
  if jsonb_typeof(listings) is distinct from 'array' then raise exception 'Invalid business file' using errcode='EG001'; end if;
  total := jsonb_array_length(listings);
  if total not between 1 and 1000 or total <> (select count(distinct row->>'listing_key') from jsonb_array_elements(listings) row)
    then raise exception 'Invalid or duplicate CSV rows' using errcode='EG001'; end if;
  for item in select value from jsonb_array_elements(listings) order by value->>'listing_key' loop
    perform public.admin_save_business(item,null,true);
  end loop;
  return total;
end
$$;
revoke all on function public.admin_content_action(uuid,text,text),public.admin_user_action(uuid,text,text,integer),
  public.admin_keyword_action(uuid,text,text,text,text),public.admin_test_keyword(text),
  public.admin_save_location(uuid,text,text,boolean,boolean),public.admin_save_business(jsonb,uuid,boolean),
  public.admin_import_businesses(jsonb) from public,anon,authenticated;
grant execute on function public.admin_content_action(uuid,text,text),public.admin_user_action(uuid,text,text,integer),
  public.admin_keyword_action(uuid,text,text,text,text),public.admin_test_keyword(text),
  public.admin_save_location(uuid,text,text,boolean,boolean),public.admin_save_business(jsonb,uuid,boolean),
  public.admin_import_businesses(jsonb) to authenticated;
