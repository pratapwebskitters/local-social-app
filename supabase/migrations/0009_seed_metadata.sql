alter table public.locations
  add column is_placeholder boolean not null default false,
  add column bn_verified boolean not null default false;

alter table public.businesses
  add column listing_key text unique check (listing_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  add column landmark_bn text,
  add column opening_hours text,
  add column is_placeholder boolean not null default false;
