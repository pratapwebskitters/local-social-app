import { readFileSync } from 'node:fs';

export const origin = 'https://egra.invalid';
export const backend = 'https://bundle-fixtures.invalid';
const post = '20000000-0000-4000-8000-000000000000';
const user = '30000000-0000-4000-8000-000000000001';
const other = '30000000-0000-4000-8000-000000000002';
const locations = JSON.parse(readFileSync(new URL('../../static/locations.v2.json', import.meta.url), 'utf8')).locations;
const location = locations.find(({ slug }) => slug === 'egra-mun-ward-1');
const createdAt = '2026-12-04T06:00:00Z';

export const routes = [
  { budget: 15000, label: 'Feed', path: '/' },
  { budget: 15000, label: 'Install app', path: '/install', staticHtml: true },
  { budget: 15000, label: 'Offline', path: '/offline', staticHtml: true },
  { budget: 15000, label: 'Not found', path: '/bundle-audit-missing-page', status: 404, staticHtml: true },
  { budget: 15000, label: 'Server error', path: '/directory?category=bundle-audit-error', status: 500, staticHtml: true },
  { budget: 15000, label: 'Privacy', path: '/privacy', staticHtml: true },
  { budget: 15000, label: 'Grievance', path: '/grievance', staticHtml: true },
  { budget: 15000, label: 'Terms', path: '/terms', staticHtml: true },
  { budget: 15000, label: 'Sign in', path: '/sign-in', staticHtml: true },
  { budget: 15000, label: 'Profile', path: '/profile', cookie: 'member', staticHtml: true },
  { budget: 70000, label: 'Post detail', path: `/posts/${post}`, cookie: 'member' },
  { budget: 70000, label: 'Edit post', path: `/posts/${post}/manage/edit`, cookie: 'member', staticHtml: true },
  { budget: 70000, label: 'Delete confirmation', path: `/posts/${post}/manage/delete`, cookie: 'member', staticHtml: true },
  { budget: 70000, label: 'Create post', path: '/posts/new', cookie: 'member' },
  { budget: 70000, label: 'Onboarding', path: '/onboarding', cookie: 'new-member' },
  { budget: 70000, label: 'Directory', path: '/directory' },
  ...['dashboard', 'settings', 'flags', 'keywords', 'reports', 'posts', 'comments', 'businesses', 'locations', 'users', 'logs'].map(section => ({
    budget: 70000, label: 'Admin ' + section, path: section === 'dashboard' ? '/admin' : '/admin/' + section,
    cookie: 'admin', staticHtml: true
  }))
];

export async function fixtureFetch(input) {
  const url = new URL(input.url);
  if (url.origin !== backend) throw new Error(`Unexpected bundle-audit request to ${url.origin}`);
  const role = input.headers.get('authorization')?.split(' ').at(-1);
  switch (url.pathname) {
    case '/auth/v1/user':
      return Response.json({ id: user, identities: [{ provider: 'google' }] });
    case '/rest/v1/profiles':
      return Response.json(role === 'new-member' ? [] : [{
        display_name: 'নমুনা', location_id: location.id, role: ['admin', 'moderator'].includes(role) ? role : 'user', is_banned: false
      }]);
    case '/rest/v1/rpc/list_feed':
      return Response.json([{ scope_rank: 0, item: {
        id: post, title: 'Fixture post', body: 'Fixture', category: 'news', created_at: createdAt,
        upvote_count: 1, like_count: 1, comment_count: 1, liked_by_me: false, view_count: 1200,
        scope_name: location.display_bn, scope_name_en: location.display_en, author_name: 'Fixture user', images: []
      } }]);
    case '/rest/v1/rpc/record_post_view':
      return Response.json(true);
    case '/rest/v1/posts':
      return Response.json([{
        id: post, title: 'স্থানীয় খবর', body: 'নমুনা পোস্ট', category: 'news', created_at: createdAt,
        upvote_count: 1, view_count: 1200, author_id: url.searchParams.has('author_id') ? user : other, scope_location_id: location.id, post_media: []
      }]);
    case '/rest/v1/rpc/list_comment_threads':
      return Response.json({
        total: 1, topPage: 1, replyPage: 1, expandedRoot: null, moreTop: false, focusName: null,
        threads: [{ id: other, body: 'নমুনা মন্তব্য', created_at: createdAt, edited_at: null,
          author_name: 'Fixture user', ownedByMe: true, placeholder: null, replyCount: 1, replies: [] }]
      });
    case '/rest/v1/comments':
      return Response.json([{ id: other, body: 'নমুনা মন্তব্য', created_at: createdAt, author_id: user }]);
    case '/rest/v1/locations':
      return Response.json([{ display_bn: location.display_bn, display_en: location.display_en }]);
    case '/rest/v1/public_profiles':
      return Response.json([{ id: user, display_name: 'নমুনা' }, { id: other, display_name: 'প্রতিবেশী' }]);
    case '/rest/v1/upvotes':
      return Response.json([]);
    case '/rest/v1/rpc/list_businesses': {
      const { directory_category } = await input.clone().json();
      if (directory_category === 'bundle-audit-error') return Response.json({}, { status: 503 });
      return Response.json({
        categories: ['food'],
        businesses: [
          { phone: '+919123450001', whatsapp: '919123450001', verified_level: 1, featured: true },
          { phone: '+919123450002', whatsapp: null, verified_level: 0, featured: false },
          { phone: null, whatsapp: '919123450003', verified_level: 2, featured: false },
          { phone: null, whatsapp: null, verified_level: 0, featured: false }
        ].map((contact, index) => ({
          id: other + index, name_bn: 'নমুনা দোকান', name_en: 'Sample shop ' + (index + 1), category: 'food',
          address_bn: 'নমুনা ঠিকানা', area_bn: location.display_bn, area_en: location.display_en, ...contact
        }))
      });
    }
    case '/rest/v1/feature_flags':
      return Response.json([{ enabled: true }]);
    case '/rest/v1/rpc/app_public_settings':
      return Response.json({});
    case '/rest/v1/rpc/admin_query': {
      const { section } = await input.json();
      const common = { id: post, changed_by: 'নমুনা', updated_by: user, updated_at: createdAt };
      const sample = { ...common, title: 'বাজারের খবর', body: 'স্থানীয় পোস্টের নমুনা।',
        kind: section === 'comments' ? 'comment' : 'post', category: 'news', author_name: 'নমুনা',
        author_id: role === 'moderator' ? null : other, created_at: createdAt, hidden: true, deleted: false,
        pinned: true, banned: false, report_count: 3, keyword_review: false, reasons: { spam: 3 } };
      const locationOption = { id: location.id, display_en: location.display_en, display_bn: location.display_bn,
        path: location.path, is_launch_zone: true, bn_verified: true };
      const fixtures = {
        dashboard: { open_reports: 7, hidden_posts: 2, users_today: 4, users_week: 21,
          posts_today: 6, posts_week: 45, comments_today: 13, comments_week: 62, active_posters: 12,
          reports_today: 3, reports_week: 8, bans: 1, categories: { news: 19, ask: 9, events: 12, alerts: 5 } },
        reports: [sample], posts: [sample], comments: [sample],
        users: [{ ...common, id: other, display_name: 'প্রতিবেশী', email: 'member@example.invalid', role: 'user',
          location_en: location.display_en, created_at: createdAt, is_banned: true, posts: 2, comments: 4,
          reports: 1, posts_per_day_override: null, history: [] }],
        settings: [
          { ...common, key: 'posts_per_day_new_account', group: 'posting', type: 'int', min: 0, max: 1000,
            value: 3, default: 3, label_en: 'Daily posts for new accounts', label_bn: 'নতুন অ্যাকাউন্টের পোস্ট',
            description_en: 'Daily allowance during the new-account period.', description_bn: 'দৈনিক সীমা।' },
          { ...common, key: 'read_only_mode', group: 'site', type: 'bool', value: false, default: false,
            min: null, max: null, label_en: 'Read-only mode', description_en: 'Pause writes for community members.' },
          { ...common, key: 'view_counts_enabled', group: 'feed', type: 'bool', value: true, default: true,
            min: null, max: null, label_en: 'View counts', description_en: 'Record views on detail pages.' }
        ],
        flags: [{ key: 'admin_ui', enabled: true, description_en: 'Controls access to the console.' },
          { key: 'view_counts', enabled: true, description_en: 'Records views on detail pages.' }],
        keywords: [{ ...common, word: 'fixture', match_type: 'whole_word', action: 'review' }],
        businesses: [{ ...common, location_id: location.id, name_bn: 'নমুনা দোকান', name_en: 'Sample shop',
          category: 'food', address_bn: 'নমুনা ঠিকানা', is_featured: true, verified_level: 1 }],
        locations: [locationOption], location_options: [locationOption],
        logs: [{ ...common, action: 'setting.save', actor_name: 'নমুনা', target: 'read_only_mode',
          happened_at: createdAt, old_value: false, new_value: true, reason: 'Fixture change' }]
      };
      return Response.json(fixtures[section] ?? []);
    }
    case '/rest/v1/rpc/admin_report_queue':
      return Response.json([{
        kind: 'post', target_id: post, post_id: post, author_id: other, author_name: 'প্রতিবেশী',
        body: 'নমুনা পোস্ট', hidden: true, banned: false, report_count: 3, reasons: ['spam']
      }]);
    default:
      throw new Error(`Missing bundle fixture for ${url.pathname}`);
  }
}
