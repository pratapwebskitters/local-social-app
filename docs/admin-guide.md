# Admin console

Settings apply at the database when saved. Cached public controls can take up to 30 seconds to refresh. Daily counters reset at midnight in Asia/Kolkata.

| Setting | Default | Safe range | Effect |
| --- | --- | --- | --- |
| `posts_per_day_new_account` | 3 | 0–1000 | Daily allowance during the new-account period. |
| `new_account_days` | 7 | 0–365 | Days after joining that count as new. |
| `posts_per_day_established` | 10 | 0–1000 | Daily allowance after the new-account period. |
| `category_limits.news` | 0 | 0–1000 | Per person and per category. Zero means unlimited. |
| `category_post_roles.news` | "user" | user / moderator / admin | User allows everyone, moderator includes admins, admin allows admins only. |
| `category_limits.ask` | 0 | 0–1000 | Per person and per category. Zero means unlimited. |
| `category_post_roles.ask` | "user" | user / moderator / admin | User allows everyone, moderator includes admins, admin allows admins only. |
| `category_limits.events` | 0 | 0–1000 | Per person and per category. Zero means unlimited. |
| `category_post_roles.events` | "user" | user / moderator / admin | User allows everyone, moderator includes admins, admin allows admins only. |
| `category_limits.alerts` | 0 | 0–1000 | Per person and per category. Zero means unlimited. |
| `category_post_roles.alerts` | "user" | user / moderator / admin | User allows everyone, moderator includes admins, admin allows admins only. |
| `post_title_max` | 160 | 1–160 | Maximum characters in optional titles. |
| `post_body_max` | 10000 | 1–10000 | Maximum characters in a post. |
| `max_images_per_post` | 2 | 0–2 | Caps body images. Zero disables attachments. |
| `max_image_kb` | 80 | 1–80 | Caps body image uploads. Share previews keep their separate bound. |
| `comments_per_day` | 50 | 0–1000 | Includes replies. Zero disables new comments. |
| `replies_enabled` | true | true / false | Allows new replies to existing comments. |
| `comment_edit_window_minutes` | 15 | 0–1440 | Zero disables editing comments. |
| `likes_per_day` | 200 | 0–1000 | Counts new likes. Removing a like does not restore a slot. |
| `post_edit_window_hours` | 24 | 0–720 | Zero disables editing posts. |
| `allow_post_edit` | true | true / false | Controls author post editing. |
| `allow_post_delete` | true | true / false | Controls author post deletion. |
| `purge_after_days` | 30 | 30–365 | Changes when the existing purge tool can remove deleted content. No schedule is created. |
| `report_auto_hide_threshold` | 3 | 1–100 | Open report score needed to hide a post. |
| `reports_per_user_per_day` | 20 | 0–1000 | Daily reports per account. |
| `new_account_report_weight` | 1 | 0–1 | Score for a new account report. Zero keeps the report for review only. |
| `auto_ban_enabled` | false | true / false | Bans ordinary authors when a post first crosses the automatic hide score. |
| `signups_open` | true | true / false | Lets new accounts finish onboarding. |
| `display_name_change_days` | 30 | 0–365 | Minimum wait for a user to change a display name. |
| `location_change_days` | 30 | 0–365 | Minimum wait for a user to change their location. |
| `max_pinned_posts` | 3 | 0–20 | Site-wide cap for new pins. Unpin posts to lower the cap below the current count. |
| `feed_page_size` | 20 | 1–50 | Number of posts per page. |
| `view_counts_enabled` | true | true / false | Stops or starts recording new views. |
| `read_only_mode` | false | true / false | Blocks visitor writes. Admins can always turn this off. |
| `maintenance_banner_enabled` | false | true / false | Shows the site notice at the top of pages. |
| `maintenance_banner_text_en` | "" | 0–300 | Plain text only. Do not include credentials. |
| `maintenance_banner_text_bn` | "" | 0–300 | Plain text only. Do not include credentials. |
| `default_language` | "en" | en / bn | Used when the visitor has no saved language. |

## Access and workflow

Enable `admin_ui` from the database. The console keeps that flag on so admins retain access. Roles are assigned in the database. Moderators can work in Reports and Posts within their location scope. Admins can manage settings, users, businesses and locations and export reports and audit entries.

Use a reason when taking an action against an account. Audit entries record the actor, target, timestamp, reason and before/after values. A dismissed report is retained and stops contributing to moderation totals. The business import validates the entire file before applying it in one transaction. Settings changes are enforced immediately by the database. A previously opened or offline page can show the last banner it received.

The default feed page grows from 12 to 20. The default also introduces limits for established posters, comments, likes and reports. A zero category cap means unlimited. Other zero daily caps block new actions for that rule. Run retention manually through the existing purge workflow after choosing the retention setting.

## Emergency recovery from the Supabase SQL Editor

Run this as the database owner if the console is unavailable. Choose one setting per run. As pasted, it turns off read-only mode. Replace the `target_key` value with `maintenance_banner_enabled` to turn off the banner, or with any key from the table above to reset that setting to its seeded default. For `admin_ui` access problems, manage the feature flag separately in the Supabase table editor.

```sql
do $recovery$
declare
  target_key constant text := 'read_only_mode';
  setting public.app_settings%rowtype;
begin
  perform pg_advisory_xact_lock(734523, 1);
  select * into strict setting
  from public.app_settings
  where key = target_key
  for update;

  if target_key = 'max_pinned_posts' and
     (select count(*) from public.posts where is_pinned and deleted_at is null)
       > (setting."default" #>> '{}')::integer then
    raise exception 'Unpin posts before resetting the pin limit';
  end if;

  update public.app_settings
  set value = setting."default", updated_by = null, updated_at = statement_timestamp()
  where key = target_key;

  if target_key = 'max_image_kb' then
    update storage.buckets
    set file_size_limit = (setting."default" #>> '{}')::integer * 1024
    where id = 'images';
  elsif target_key = 'view_counts_enabled' then
    update public.feature_flags
    set enabled = (setting."default" #>> '{}')::boolean
    where key = 'view_counts';
  end if;

  perform egra_private.audit_admin(
    'setting.emergency_reset', target_key, setting.value, setting."default", 'Supabase SQL Editor recovery'
  );
end
$recovery$;
```

Public notices can take up to 30 seconds to refresh. Admins are exempt from read-only mode but subject to posting, comment, like, and report quotas. An authorized per-user posting override changes only the overall post quota.
