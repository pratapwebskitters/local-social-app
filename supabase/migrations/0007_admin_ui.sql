insert into public.feature_flags (key, enabled) values ('admin_ui', false)
on conflict (key) do nothing;

create function egra_private.require_admin_ui() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
      and not egra_private.current_user_is_banned()
  ) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.feature_flags where key = 'admin_ui' and enabled) then
    raise exception 'Admin UI is disabled' using errcode = '42501';
  end if;
end;
$$;
revoke all on function egra_private.require_admin_ui() from public, anon, authenticated;

create function public.admin_report_queue()
returns table (
  kind text, target_id uuid, post_id uuid, author_id uuid, author_name text,
  body text, hidden boolean, banned boolean, report_count integer, reasons text[]
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform egra_private.require_admin_ui();

  return query
    with reported as (
      select r.post_id as post_target, r.comment_id as comment_target,
        count(*)::integer as total, max(r.created_at) as latest,
        array_agg(distinct r.reason order by r.reason) filter (where r.reason is not null) as reason_codes
      from public.reports r group by r.post_id, r.comment_id
      order by latest desc, r.post_id, r.comment_id limit 100
    )
    select case when r.post_target is null then 'comment' else 'post' end,
      coalesce(p.id, c.id), coalesce(p.id, c.post_id), a.id, a.display_name,
      left(coalesce(p.body, c.body), 500), coalesce(p.is_hidden, c.is_hidden),
      egra_private.is_account_banned(a.id), r.total, coalesce(r.reason_codes, array[]::text[])
    from reported r
    left join public.posts p on p.id = r.post_target
    left join public.comments c on c.id = r.comment_target
    join public.profiles a on a.id = coalesce(p.author_id, c.author_id)
    order by r.latest desc, r.post_target, r.comment_target;
end;
$$;

create function public.admin_set_visibility(item_kind text, item_id uuid, make_hidden boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform egra_private.require_admin_ui();
  if item_kind = 'post' then
    update public.posts set is_hidden = make_hidden where id = item_id;
  elsif item_kind = 'comment' then
    perform public.moderate_comment(item_id, make_hidden);
    return;
  else
    raise exception 'Invalid report target' using errcode = '22023';
  end if;
  if not found then
    raise exception 'Report target does not exist' using errcode = '22023';
  end if;
end;
$$;

create function public.admin_ban_author(account_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform egra_private.require_admin_ui();
  if account_id = auth.uid() then
    raise exception 'Cannot ban your own account' using errcode = '22023';
  end if;
  perform public.moderate_profile_ban(account_id, true);
end;
$$;

revoke all on function public.admin_report_queue(), public.admin_set_visibility(text, uuid, boolean),
  public.admin_ban_author(uuid) from public, anon, authenticated;
grant execute on function public.admin_report_queue(), public.admin_set_visibility(text, uuid, boolean),
  public.admin_ban_author(uuid) to authenticated;
