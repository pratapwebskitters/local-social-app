create table public.app_settings (
  key text primary key,
  value jsonb not null,
  type text not null check (type in ('int','bool','text','enum')),
  min integer,
  max integer,
  "default" jsonb not null,
  "group" text not null,
  label_en text not null, label_bn text not null,
  description_en text not null, description_bn text not null,
  choices text[],
  updated_by uuid,
  updated_at timestamptz not null default statement_timestamp()
);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from public, anon, authenticated;
insert into public.app_settings (key, value, type, min, max, "default", "group", label_en, label_bn, description_en, description_bn, choices) values
  ('posts_per_day_new_account', '3'::jsonb, 'int', 0, 1000, '3'::jsonb, 'posting', 'New account daily posts', 'নতুন অ্যাকাউন্টের দৈনিক পোস্ট', 'Daily allowance during the new-account period.', 'নতুন অ্যাকাউন্টে দিনে কতগুলি পোস্ট করা যাবে।', null),
  ('new_account_days', '7'::jsonb, 'int', 0, 365, '7'::jsonb, 'posting', 'New account days', 'নতুন অ্যাকাউন্টের দিন', 'Days after joining that count as new.', 'যোগ দেওয়ার পর কত দিন নতুন ধরা হবে।', null),
  ('posts_per_day_established', '10'::jsonb, 'int', 0, 1000, '10'::jsonb, 'posting', 'Established account daily posts', 'পুরনো অ্যাকাউন্টের দৈনিক পোস্ট', 'Daily allowance after the new-account period.', 'নতুন অ্যাকাউন্টের সময় পেরোলে দৈনিক পোস্টের সীমা।', null),
  ('category_limits.news', '0'::jsonb, 'int', 0, 1000, '0'::jsonb, 'posting', 'News daily cap', 'খবর পোস্টের দৈনিক সীমা', 'Per person and per category. Zero means unlimited.', 'প্রতি ব্যক্তি ও বিভাগে প্রযোজ্য। শূন্য মানে সীমা নেই।', null),
  ('category_post_roles.news', '"user"'::jsonb, 'enum', null, null, '"user"'::jsonb, 'posting', 'News minimum role', 'খবর পোস্টের ন্যূনতম ভূমিকা', 'User allows everyone, moderator includes admins, admin allows admins only.', 'ব্যবহারকারী মানে সবাই, মডারেটর মানে মডারেটর ও অ্যাডমিন, অ্যাডমিন মানে শুধু অ্যাডমিন।', array['user', 'moderator', 'admin']),
  ('category_limits.ask', '0'::jsonb, 'int', 0, 1000, '0'::jsonb, 'posting', 'Ask daily cap', 'প্রশ্ন পোস্টের দৈনিক সীমা', 'Per person and per category. Zero means unlimited.', 'প্রতি ব্যক্তি ও বিভাগে প্রযোজ্য। শূন্য মানে সীমা নেই।', null),
  ('category_post_roles.ask', '"user"'::jsonb, 'enum', null, null, '"user"'::jsonb, 'posting', 'Ask minimum role', 'প্রশ্ন পোস্টের ন্যূনতম ভূমিকা', 'User allows everyone, moderator includes admins, admin allows admins only.', 'ব্যবহারকারী মানে সবাই, মডারেটর মানে মডারেটর ও অ্যাডমিন, অ্যাডমিন মানে শুধু অ্যাডমিন।', array['user', 'moderator', 'admin']),
  ('category_limits.events', '0'::jsonb, 'int', 0, 1000, '0'::jsonb, 'posting', 'Events daily cap', 'অনুষ্ঠান পোস্টের দৈনিক সীমা', 'Per person and per category. Zero means unlimited.', 'প্রতি ব্যক্তি ও বিভাগে প্রযোজ্য। শূন্য মানে সীমা নেই।', null),
  ('category_post_roles.events', '"user"'::jsonb, 'enum', null, null, '"user"'::jsonb, 'posting', 'Events minimum role', 'অনুষ্ঠান পোস্টের ন্যূনতম ভূমিকা', 'User allows everyone, moderator includes admins, admin allows admins only.', 'ব্যবহারকারী মানে সবাই, মডারেটর মানে মডারেটর ও অ্যাডমিন, অ্যাডমিন মানে শুধু অ্যাডমিন।', array['user', 'moderator', 'admin']),
  ('category_limits.alerts', '0'::jsonb, 'int', 0, 1000, '0'::jsonb, 'posting', 'Alerts daily cap', 'সতর্কতা পোস্টের দৈনিক সীমা', 'Per person and per category. Zero means unlimited.', 'প্রতি ব্যক্তি ও বিভাগে প্রযোজ্য। শূন্য মানে সীমা নেই।', null),
  ('category_post_roles.alerts', '"user"'::jsonb, 'enum', null, null, '"user"'::jsonb, 'posting', 'Alerts minimum role', 'সতর্কতা পোস্টের ন্যূনতম ভূমিকা', 'User allows everyone, moderator includes admins, admin allows admins only.', 'ব্যবহারকারী মানে সবাই, মডারেটর মানে মডারেটর ও অ্যাডমিন, অ্যাডমিন মানে শুধু অ্যাডমিন।', array['user', 'moderator', 'admin']),
  ('post_title_max', '160'::jsonb, 'int', 1, 160, '160'::jsonb, 'posting', 'Maximum title length', 'শিরোনামের সর্বোচ্চ দৈর্ঘ্য', 'Maximum characters in optional titles.', 'ঐচ্ছিক শিরোনামে সর্বোচ্চ অক্ষর।', null),
  ('post_body_max', '10000'::jsonb, 'int', 1, 10000, '10000'::jsonb, 'posting', 'Maximum post length', 'পোস্টের সর্বোচ্চ দৈর্ঘ্য', 'Maximum characters in a post.', 'পোস্টে সর্বোচ্চ অক্ষর।', null),
  ('max_images_per_post', '2'::jsonb, 'int', 0, 2, '2'::jsonb, 'posting', 'Images per post', 'প্রতি পোস্টে ছবি', 'Caps body images. Zero disables attachments.', 'মূল ছবির সীমা। শূন্য দিলে ছবি যোগ করা যাবে না।', null),
  ('max_image_kb', '80'::jsonb, 'int', 1, 80, '80'::jsonb, 'posting', 'Image size in KiB', 'ছবির মাপ KiB-তে', 'Caps body image uploads. Share previews keep their separate bound.', 'মূল ছবি আপলোডের সীমা। শেয়ারের ছবির আলাদা সীমা আছে।', null),
  ('comments_per_day', '50'::jsonb, 'int', 0, 1000, '50'::jsonb, 'comments', 'Daily comments', 'দৈনিক মন্তব্য', 'Includes replies. Zero disables new comments.', 'উত্তরও ধরা হয়। শূন্য দিলে নতুন মন্তব্য বন্ধ।', null),
  ('replies_enabled', 'true'::jsonb, 'bool', null, null, 'true'::jsonb, 'comments', 'Replies', 'উত্তর', 'Allows new replies to existing comments.', 'আগের মন্তব্যে নতুন উত্তর দেওয়া যায়।', null),
  ('comment_edit_window_minutes', '15'::jsonb, 'int', 0, 1440, '15'::jsonb, 'comments', 'Comment edit window in minutes', 'মন্তব্য এডিটের সময় মিনিটে', 'Zero disables editing comments.', 'শূন্য দিলে মন্তব্য এডিট বন্ধ।', null),
  ('likes_per_day', '200'::jsonb, 'int', 0, 1000, '200'::jsonb, 'reactions', 'Daily likes', 'দৈনিক লাইক', 'Counts new likes. Removing a like does not restore a slot.', 'নতুন লাইক গোনা হয়। লাইক সরালে সুযোগ ফেরত আসে না।', null),
  ('post_edit_window_hours', '24'::jsonb, 'int', 0, 720, '24'::jsonb, 'editing', 'Post edit window in hours', 'পোস্ট এডিটের সময় ঘণ্টায়', 'Zero disables editing posts.', 'শূন্য দিলে পোস্ট এডিট বন্ধ।', null),
  ('allow_post_edit', 'true'::jsonb, 'bool', null, null, 'true'::jsonb, 'editing', 'Allow author edits', 'লেখক পোস্ট এডিট করতে পারবেন', 'Controls author post editing.', 'লেখকের পোস্ট এডিট চালু বা বন্ধ করে।', null),
  ('allow_post_delete', 'true'::jsonb, 'bool', null, null, 'true'::jsonb, 'editing', 'Allow author deletion', 'লেখক পোস্ট মুছতে পারবেন', 'Controls author post deletion.', 'লেখকের পোস্ট মোছা চালু বা বন্ধ করে।', null),
  ('purge_after_days', '30'::jsonb, 'int', 30, 365, '30'::jsonb, 'editing', 'Purge eligibility in days', 'পুরোপুরি মোছার অপেক্ষার দিন', 'Changes when the existing purge tool can remove deleted content. No schedule is created.', 'মুছে দেওয়া লেখা কখন স্থায়ীভাবে সরানো যাবে তা ঠিক করে। কোনও সময়সূচি তৈরি হয় না।', null),
  ('report_auto_hide_threshold', '3'::jsonb, 'int', 1, 100, '3'::jsonb, 'moderation', 'Automatic hide score', 'নিজে থেকে লুকানোর স্কোর', 'Open report score needed to hide a post.', 'একটি পোস্ট লুকোতে সক্রিয় রিপোর্টের কত স্কোর লাগবে।', null),
  ('reports_per_user_per_day', '20'::jsonb, 'int', 0, 1000, '20'::jsonb, 'moderation', 'Daily reports', 'দৈনিক রিপোর্ট', 'Daily reports per account.', 'প্রতি অ্যাকাউন্টের দৈনিক রিপোর্ট।', null),
  ('new_account_report_weight', '1'::jsonb, 'int', 0, 1, '1'::jsonb, 'moderation', 'New account report weight', 'নতুন অ্যাকাউন্টের রিপোর্টের ওজন', 'Score for a new account report. Zero keeps the report for review only.', 'নতুন অ্যাকাউন্টের রিপোর্টের স্কোর। শূন্য হলে শুধু দেখার জন্য রাখা হয়।', null),
  ('auto_ban_enabled', 'false'::jsonb, 'bool', null, null, 'false'::jsonb, 'moderation', 'Automatic bans', 'নিজে থেকে ব্যান', 'Bans ordinary authors when a post first crosses the automatic hide score.', 'পোস্ট প্রথমবার নিজে থেকে লুকানোর স্কোর পেরোলে সাধারণ লেখককে ব্যান করে।', null),
  ('signups_open', 'true'::jsonb, 'bool', null, null, 'true'::jsonb, 'accounts', 'New profiles', 'নতুন প্রোফাইল', 'Lets new accounts finish onboarding.', 'নতুন অ্যাকাউন্ট প্রোফাইল তৈরি করতে পারে।', null),
  ('display_name_change_days', '30'::jsonb, 'int', 0, 365, '30'::jsonb, 'accounts', 'Days between name changes', 'নাম বদলের মাঝে দিন', 'Minimum wait for a user to change a display name.', 'ব্যবহারকারীর নাম বদলের ন্যূনতম অপেক্ষা।', null),
  ('location_change_days', '30'::jsonb, 'int', 0, 365, '30'::jsonb, 'accounts', 'Days between location changes', 'এলাকা বদলের মাঝে দিন', 'Minimum wait for a user to change their location.', 'ব্যবহারকারীর এলাকা বদলের ন্যূনতম অপেক্ষা।', null),
  ('max_pinned_posts', '3'::jsonb, 'int', 0, 20, '3'::jsonb, 'feed', 'Maximum pinned posts', 'পিন করা পোস্টের সর্বোচ্চ সংখ্যা', 'Site-wide cap for new pins. Unpin posts to lower the cap below the current count.', 'পুরো সাইটে মোট পিনের সীমা। আরও কমাতে আগে কিছু পিন খুলুন।', null),
  ('feed_page_size', '20'::jsonb, 'int', 1, 50, '20'::jsonb, 'feed', 'Posts per feed page', 'ফিডের প্রতি পাতায় পোস্ট', 'Number of posts per page.', 'ফিডের প্রতি পাতায় দেখানো পোস্টের সংখ্যা।', null),
  ('view_counts_enabled', 'true'::jsonb, 'bool', null, null, 'true'::jsonb, 'feed', 'Count post views', 'পোস্টের ভিউ গুনুন', 'Stops or starts recording new views.', 'নতুন ভিউ গোনা চালু বা বন্ধ করে।', null),
  ('read_only_mode', 'false'::jsonb, 'bool', null, null, 'false'::jsonb, 'site', 'Read-only mode', 'শুধু পড়ার মোড', 'Blocks visitor writes. Admins can always turn this off.', 'সাধারণ ব্যবহারকারীর পরিবর্তন আটকায়। অ্যাডমিন বন্ধ করতে পারেন।', null),
  ('maintenance_banner_enabled', 'false'::jsonb, 'bool', null, null, 'false'::jsonb, 'site', 'Maintenance banner', 'রক্ষণাবেক্ষণের বার্তা', 'Shows the site notice at the top of pages.', 'পাতার উপরে নোটিস দেখায়।', null),
  ('maintenance_banner_text_en', '""'::jsonb, 'text', 0, 300, '""'::jsonb, 'site', 'English banner text', 'ইংরেজি নোটিস', 'Plain text only. Do not include credentials.', 'শুধু সাধারণ লেখা। গোপন তথ্য দেবেন না।', null),
  ('maintenance_banner_text_bn', '""'::jsonb, 'text', 0, 300, '""'::jsonb, 'site', 'Bengali banner text', 'বাংলা নোটিস', 'Plain text only. Do not include credentials.', 'শুধু সাধারণ লেখা। গোপন তথ্য দেবেন না।', null),
  ('default_language', '"en"'::jsonb, 'enum', null, null, '"en"'::jsonb, 'site', 'Default language', 'ডিফল্ট ভাষা', 'Used when the visitor has no saved language.', 'ভাষার পছন্দ সেভ না থাকলে ব্যবহৃত হয়।', array['en', 'bn']);

create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  happened_at timestamptz not null default clock_timestamp(),
  action text not null,
  target text not null,
  old_value jsonb,
  new_value jsonb,
  reason text
);
alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from public, anon, authenticated;

create function egra_private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin'
    and not egra_private.is_account_banned(id))
$$;

create function egra_private.get_setting(setting_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select value from public.app_settings where key = setting_key
$$;

create function egra_private.setting_int(key text) returns integer language sql stable security definer set search_path = '' as $$
  select (egra_private.get_setting(key) #>> '{}')::integer
$$;

create function egra_private.setting_enabled(key text) returns boolean language sql stable security definer set search_path = '' as $$
  select (egra_private.get_setting(key) #>> '{}')::boolean
$$;

create function egra_private.platform_writable() returns boolean language sql stable security definer set search_path = '' as $$
  select not egra_private.setting_enabled('read_only_mode') or egra_private.is_admin()
$$;

-- Clients have no table writes; their settings edits pass through a guarded, audited RPC.
create function egra_private.validate_setting() returns trigger language plpgsql set search_path = '' as $$
declare val text := new.value #>> '{}';
begin
  if not coalesce(case new.type
    when 'int' then jsonb_typeof(new.value) = 'number' and val ~ '^-?[0-9]+$'
      and val::numeric between new.min and new.max
    when 'bool' then jsonb_typeof(new.value) = 'boolean'
    when 'text' then jsonb_typeof(new.value) = 'string' and char_length(val) between new.min and new.max
      and val !~* '(service[_ -]?role|bearer[[:space:]]+[A-Za-z0-9]|sb_secret_|[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,})'
    when 'enum' then jsonb_typeof(new.value) = 'string' and val = any(new.choices)
  end, false) then
    raise exception 'Invalid setting value' using errcode='EG001', detail=new.key;
  end if;
  return new;
end
$$;
create trigger app_settings_validation before insert or update on public.app_settings
for each row execute function egra_private.validate_setting();

create function egra_private.audit_admin(action text,target text,before_value jsonb,after_value jsonb,reason text default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.admin_audit_log(actor_id,action,target,old_value,new_value,reason)
  values(auth.uid(),action,target,before_value,after_value,reason)
$$;

create function egra_private.console_access(admin_only boolean default true) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.feature_flags where key='admin_ui' and enabled) then
    raise exception 'Console disabled' using errcode='42501';
  end if;
  if not egra_private.is_admin() and (admin_only or not exists (
    select 1 from public.profiles where id=auth.uid() and role='moderator' and not egra_private.is_account_banned(id)
  )) then raise exception 'Console access required' using errcode='42501'; end if;
end
$$;
revoke all on function egra_private.is_admin(), egra_private.get_setting(text), egra_private.setting_int(text),
  egra_private.setting_enabled(text), egra_private.platform_writable(), egra_private.validate_setting(),
  egra_private.audit_admin(text,text,jsonb,jsonb,text), egra_private.console_access(boolean) from public, anon, authenticated;
grant execute on function egra_private.platform_writable() to anon, authenticated;

create function public.app_public_settings() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(key,value) from public.app_settings where key in (
    'read_only_mode','maintenance_banner_text_en','maintenance_banner_text_bn','maintenance_banner_enabled',
    'default_language','signups_open','max_images_per_post','max_image_kb','post_title_max','post_body_max',
    'comment_edit_window_minutes','post_edit_window_hours','replies_enabled','allow_post_edit','allow_post_delete'
  )
$$;
revoke all on function public.app_public_settings() from public;
grant execute on function public.app_public_settings() to anon, authenticated;

create function public.admin_save_settings(setting_group text, changes jsonb, reset_group boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare row public.app_settings; proposed jsonb; seen integer := 0;
begin
  perform egra_private.console_access();
  if jsonb_typeof(changes) is distinct from 'object' then raise exception 'Invalid settings' using errcode='EG001'; end if;
  perform pg_advisory_xact_lock(734523,1);
  for row in select * from public.app_settings where "group"=setting_group
    and (reset_group or changes ? key) order by key for update
  loop
    seen := seen + 1;
    proposed := case when reset_group then row."default" else changes->row.key end;
    if proposed is not distinct from row.value then continue; end if;
    update public.app_settings set value=proposed,updated_by=auth.uid(),updated_at=statement_timestamp() where key=row.key;
    if row.key='max_pinned_posts' and (select count(*) from public.posts where is_pinned and deleted_at is null) > (proposed #>> '{}')::integer then
      raise exception 'Unpin posts before lowering the cap' using errcode='EG001', detail=row.key;
    elsif row.key='max_image_kb' then
      update storage.buckets set file_size_limit=(proposed #>> '{}')::integer * 1024 where id='images';
    elsif row.key='view_counts_enabled' then
      update public.feature_flags set enabled=(proposed #>> '{}')::boolean where key='view_counts';
    end if;
    perform egra_private.audit_admin('setting.save',row.key,row.value,proposed);
  end loop;
  if seen=0 or (not reset_group and seen <> (select count(*) from jsonb_object_keys(changes))) then
    raise exception 'Unknown settings in this group' using errcode='EG001';
  end if;
end
$$;
revoke all on function public.admin_save_settings(text,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.admin_save_settings(text,jsonb,boolean) to authenticated;

alter table public.feature_flags add column description_en text not null default '', add column description_bn text not null default '';
update public.feature_flags set description_en='Access to the moderation console. Managed from the database to protect access.',
  description_bn='মডারেশন কনসোলের অনুমতি। অ্যাক্সেস সুরক্ষিত রাখতে ডেটাবেস থেকে বদলানো যায়।' where key='admin_ui';
update public.feature_flags set description_en='Records new views on detail pages.', description_bn='পোস্ট খুললে নতুন ভিউ গোনা হয়।' where key='view_counts';
update public.app_settings set value=to_jsonb((select enabled from public.feature_flags where key='view_counts'))
where key='view_counts_enabled';

create function public.admin_set_flag(flag_key text,new_value boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare previous boolean;
begin
  perform egra_private.console_access();
  if flag_key='admin_ui' or new_value is null then raise exception 'Protected flag' using errcode='EG001'; end if;
  if flag_key='view_counts' then perform public.admin_save_settings('feed',jsonb_build_object('view_counts_enabled',new_value),false); return; end if;
  select enabled into previous from public.feature_flags where key=flag_key for update;
  if not found then raise exception 'Unknown flag' using errcode='EG001'; end if;
  update public.feature_flags set enabled=new_value where key=flag_key;
  perform egra_private.audit_admin('flag.save',flag_key,to_jsonb(previous),to_jsonb(new_value));
end
$$;
revoke all on function public.admin_set_flag(text,boolean) from public, anon, authenticated;
grant execute on function public.admin_set_flag(text,boolean) to authenticated;
