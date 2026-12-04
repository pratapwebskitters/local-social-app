-- Editable abuse list. Add terms here before applying this migration, or replace
-- this function in a later migration. Keep terms in NFC and lowercase.
create function egra_private.contains_abuse(value text) returns boolean
language sql immutable set search_path = '' as $$
  select normalize(lower(coalesce(value, ''))) ~
    '(^|[[:space:][:punct:]])(fuck|fucking|motherfucker|bitch|asshole|whore|চোদনা|মাদারচোদ|খানকি|হারামজাদা|বালছাল)($|[[:space:][:punct:]])'
$$;

create function egra_private.reject_abusive_text() returns trigger
language plpgsql set search_path = '' as $$
begin
  if egra_private.contains_abuse(new.body) then
    raise exception 'Text contains a blocked word' using errcode = 'PAB01';
  end if;
  if tg_table_name = 'posts' then
    if egra_private.contains_abuse(new.title) then
      raise exception 'Text contains a blocked word' using errcode = 'PAB01';
    end if;
  end if;
  return new;
end;
$$;

-- These run after prepare_post and prepare_comment, which normalize the text.
create trigger zz_reject_abusive_text before insert or update of body, title
on public.posts for each row execute function egra_private.reject_abusive_text();
create trigger zz_reject_abusive_text before insert or update of body
on public.comments for each row execute function egra_private.reject_abusive_text();

revoke all on function egra_private.reject_abusive_text() from public;
