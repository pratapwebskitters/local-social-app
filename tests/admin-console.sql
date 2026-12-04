update public.feature_flags set enabled=true where key='admin_ui';
update auth.users set email='fixture-admin@example.invalid' where id='62000000-0000-0000-0000-000000000001';
update public.profiles set role='admin' where id='62000000-0000-0000-0000-000000000001';
update public.profiles set role='moderator',scope_location_id=location_id where id='62000000-0000-0000-0000-000000000002';
update auth.users set created_at=now() where id='62000000-0000-0000-0000-000000000003';
update public.profiles set created_at=now() where id='62000000-0000-0000-0000-000000000003';

create function pg_temp.reject(statement text, expected text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'Expected SQLSTATE %, but statement succeeded: %', expected, statement;
exception when others then
  if sqlstate <> expected then raise; end if;
end
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','62000000-0000-0000-0000-000000000001',true);
select pg_temp.assert(jsonb_typeof(public.admin_query('settings'))='array','admin can read settings');
select pg_temp.assert(public.admin_query('dashboard')->'categories' ? 'events','dashboard includes event count');
select pg_temp.assert(public.admin_query('users')::text like '%fixture-admin@example.invalid%','admin can read email');
select pg_temp.reject($cmd$select public.admin_save_settings('posting','{"posts_per_day_new_account":1001}')$cmd$,'EG001');
select pg_temp.reject($cmd$select public.admin_user_action('62000000-0000-0000-0000-000000000001','ban','Reason')$cmd$,'42501');
select public.admin_save_settings('posting','{"posts_per_day_new_account":1,"category_post_roles.alerts":"admin","category_limits.events":1}');
select public.admin_keyword_action(null,'save','qafilterfixture','contains','block');
select pg_temp.assert(jsonb_array_length(public.admin_test_keyword('QAFILTERFIXTURE test'))=1,'keyword takes effect immediately');

select set_config('request.jwt.claim.sub','62000000-0000-0000-0000-000000000002',true);
select pg_temp.reject($cmd$select public.admin_query('settings')$cmd$,'42501');
select pg_temp.reject($cmd$select public.admin_save_settings('posting','{"posts_per_day_new_account":999}')$cmd$,'42501');
select pg_temp.reject($cmd$select public.admin_query('users')$cmd$,'42501');
select pg_temp.assert(jsonb_array_length(public.admin_query('posts'))=1,'moderator sees only posts in assigned scope');
select pg_temp.assert(public.admin_query('posts')::text not like '%62000000%' and
  public.admin_query('posts')::text not like '%63000000%', 'moderator has no account or raw post IDs');

select set_config('request.jwt.claim.sub','62000000-0000-0000-0000-000000000003',true);
select pg_temp.reject($cmd$select public.admin_query('posts')$cmd$,'42501');
select pg_temp.reject($cmd$insert into public.posts(author_id,scope_location_id,category,body) values
  ('62000000-0000-0000-0000-000000000003','61000000-0000-0000-0000-000000000002','alerts','Only admins can post alerts')$cmd$,'EG005');
select pg_temp.reject($cmd$insert into public.posts(author_id,scope_location_id,category,body) values
  ('62000000-0000-0000-0000-000000000003','61000000-0000-0000-0000-000000000002','news','qafilterfixture')$cmd$,'PAB01');
insert into public.posts(author_id,scope_location_id,category,body) values
  ('62000000-0000-0000-0000-000000000003','61000000-0000-0000-0000-000000000002','events','First new account post');
select pg_temp.reject($cmd$insert into public.posts(author_id,scope_location_id,category,body) values
  ('62000000-0000-0000-0000-000000000003','61000000-0000-0000-0000-000000000002','news','Second new account post')$cmd$,'PEG04');

select set_config('request.jwt.claim.sub','62000000-0000-0000-0000-000000000001',true);
select public.admin_save_settings('posting','{"posts_per_day_new_account":3}');
select public.admin_save_settings('site','{"read_only_mode":true}');
select set_config('request.jwt.claim.sub','62000000-0000-0000-0000-000000000003',true);
select pg_temp.assert(exists(select 1 from public.list_feed(null)), 'read-only preserves feed reads');
select pg_temp.reject($cmd$insert into public.upvotes(post_id) values ('63000000-0000-0000-0000-000000000001')$cmd$,'EG002');
select set_config('request.jwt.claim.sub','62000000-0000-0000-0000-000000000001',true);
select public.admin_save_settings('site','{"read_only_mode":false}');
select set_config('request.jwt.claim.sub','62000000-0000-0000-0000-000000000003',true);
select pg_temp.reject($cmd$insert into public.posts(author_id,scope_location_id,category,body) values
  ('62000000-0000-0000-0000-000000000003','61000000-0000-0000-0000-000000000002','events','Second event')$cmd$,'PEG04');
insert into public.upvotes(post_id) values ('63000000-0000-0000-0000-000000000001');
select set_config('request.jwt.claim.sub','62000000-0000-0000-0000-000000000001',true);
select pg_temp.assert(jsonb_array_length(public.admin_query('logs'))=7,'every accepted admin change is audited exactly once');
select pg_temp.reject($cmd$delete from public.admin_audit_log$cmd$,'42501');

select public.admin_save_location('61000000-0000-0000-0000-000000000002','Test BN','Test EN',true,true);
select pg_temp.assert(exists(select 1 from public.locations where slug='test-subdivision' and display_en='Test EN' and bn_verified),
  'location names and verification are saved');
select public.admin_save_business('{"location_id":"61000000-0000-0000-0000-000000000002","name_bn":"Fixture business","name_en":"Fixture business","category":"food","phone":"+919000000000","verified_level":0}');
select pg_temp.assert(jsonb_array_length(public.admin_query('businesses','Fixture business'))=1,'manual business appears in admin');
select public.admin_import_businesses('[{"listing_key":"fixture-listing","location_slug":"test-subdivision","name_bn":"Fixture import","name_en":"Fixture import","category":"food","phone":"+919000000000","verified_level":0}]');
select pg_temp.assert(jsonb_array_length(public.admin_query('businesses','Fixture import'))=1,'directory import works');
select pg_temp.reject($cmd$select public.admin_import_businesses('[
  {"listing_key":"fixture-atomic","location_slug":"test-subdivision","name_bn":"Fixture atomic","name_en":"Fixture atomic","category":"food","verified_level":0},
  {"listing_key":"fixture-invalid","location_slug":"test-subdivision","name_bn":"Fixture invalid","name_en":"Fixture invalid","category":"invalid","verified_level":0}]')$cmd$,'EG001');
select pg_temp.assert(jsonb_array_length(public.admin_query('businesses','Fixture atomic'))=0,'failed CSV import rolls back');
select public.admin_content_action((public.admin_query('posts','First GP event')->0->>'id')::uuid,'hide');
select pg_temp.assert((public.admin_query('posts','First GP event')->0->>'hidden')::boolean,'staff can hide a post');
select public.admin_content_action((public.admin_query('posts','First GP event')->0->>'id')::uuid,'unhide');
select public.admin_user_action('62000000-0000-0000-0000-000000000003','limit','Test temporary pause',2);
select set_config('request.jwt.claim.sub','62000000-0000-0000-0000-000000000003',true);
select pg_temp.reject($cmd$insert into public.posts(author_id,scope_location_id,category,body) values
  ('62000000-0000-0000-0000-000000000003','61000000-0000-0000-0000-000000000002','news','Temporary restriction')$cmd$,'EG006');
