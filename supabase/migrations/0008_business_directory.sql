alter table public.businesses add column address_bn text
  check (address_bn is null or btrim(address_bn) <> '');

create function public.list_businesses(directory_category text default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with listings as (
    select business.id, business.name_bn, business.category, business.address_bn,
      location.display_bn as area_bn, business.phone, business.whatsapp,
      coalesce(business.is_featured and business.featured_until > now(), false) as featured
    from public.businesses business
    join public.locations location on location.id = business.location_id
    where directory_category is null or business.category = directory_category
  )
  select jsonb_build_object(
    'categories', coalesce((
      select jsonb_agg(category order by category)
      from (select distinct category from public.businesses) categories
    ), '[]'::jsonb),
    'businesses', coalesce((
      select jsonb_agg(to_jsonb(listings) order by featured desc, name_bn, id) from listings
    ), '[]'::jsonb)
  )
$$;

-- The directory uses existing public-read policies and returns only card fields.
revoke all on function public.list_businesses(text) from public;
grant execute on function public.list_businesses(text) to anon, authenticated;
