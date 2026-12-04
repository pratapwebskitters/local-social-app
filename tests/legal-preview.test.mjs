import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { enforceLegalBuild, legalIssues } from '../scripts/lib/legal-build.mjs';
import { previewDimensions, previewText } from '../src/lib/data/post-preview.ts';
import { fixtureFetch, backend, origin } from '../scripts/lib/bundle-fixtures.mjs';

const legal = Object.fromEntries(['en', 'bn'].map(locale => [locale,
  JSON.parse(readFileSync(new URL(`../src/lib/legal/${locale}.json`, import.meta.url), 'utf8'))
]));
const jpegPreview = readFileSync(new URL('./fixtures/share-preview.jpg', import.meta.url));
const image = readFileSync(new URL('../static/share-card.jpg', import.meta.url));
const webp = new Uint8Array(30);
for (const [at, tag] of [[0, 'RIFF'], [8, 'WEBP'], [12, 'VP8X']]) webp.set(Buffer.from(tag), at);
webp[24] = 0x7f; webp[25] = 0x02;
webp[27] = 0xdf; webp[28] = 0x01;

test('share text flattens whitespace, uses eight title words and limits the summary by Unicode characters', () => {
  assert.deepEqual(previewText(null, ' এক  দুই\nতিন চার পাঁচ ছয় সাত আট নয় '), {
    title: 'এক দুই তিন চার পাঁচ ছয় সাত আট', description: 'এক দুই তিন চার পাঁচ ছয় সাত আট নয়', locale: 'bn_IN'
  });
  assert.equal(previewText('Title', '😀'.repeat(121)).description, '😀'.repeat(120) + '…');
  assert.equal(previewText('বাংলা শিরোনাম', 'English body').locale, 'en_US');
  assert.deepEqual(previewDimensions(webp.buffer), { width: 640, height: 480, type: 'image/webp' });
  assert.ok(image.length < 300_000);
  const bytes = image.buffer.slice(image.byteOffset, image.byteOffset + image.byteLength);
  assert.deepEqual(previewDimensions(bytes), { width: 1200, height: 630, type: 'image/jpeg' });
});

test('legal sections match and placeholders block release even with a preview flag on main', () => {
  assert.deepEqual(Object.keys(legal.en), Object.keys(legal.bn));
  for (const page of Object.keys(legal.en)) {
    assert.deepEqual(Object.keys(legal.en[page]), Object.keys(legal.bn[page]));
  }
  const draft = { en: { privacy: ['Text', 'Contact [FILL IN]'] } };
  assert.deepEqual(legalIssues(legal), []);
  assert.doesNotThrow(() => enforceLegalBuild(legal, { WORKERS_CI_BRANCH: 'main' }));
  assert.deepEqual(legalIssues(draft), ['en.privacy.1']);
  assert.throws(() => enforceLegalBuild(draft, {}), /Production legal text/);
  assert.throws(() => enforceLegalBuild(draft, { LEGAL_BUILD_MODE: 'preview', WORKERS_CI_BRANCH: 'main' }), /Production legal text/);
  assert.doesNotThrow(() => enforceLegalBuild(draft, { LEGAL_BUILD_MODE: 'preview', WORKERS_CI_BRANCH: 'draft' }));
  assert.doesNotThrow(() => enforceLegalBuild({ en: { privacy: ['Text', 'Contact us'] } }, { WORKERS_CI_BRANCH: 'main' }));
});

test('robots permits public pages and lists every private route prefix', () => {
  const robots = readFileSync(new URL('../static/robots.txt', import.meta.url), 'utf8').split('\n');
  assert.ok(robots.includes('User-agent: *') && robots.includes('Allow: /'));
  for (const path of ['/admin', '/profile', '/onboarding', '/sign-in', '/posts/new', '/api/']) {
    assert.ok(robots.includes('Disallow: ' + path), path);
  }
});

test('built routes emit safe, canonical previews, crawler exclusions, and both legal locales', {
  skip: process.env.EGRA_TEST_BUILT_ROUTES !== '1'
}, async (t) => {
  const output = new URL('../.svelte-kit/output/server/', import.meta.url);
  const { Server } = await import(new URL('index.js', output));
  const { manifest } = await import(new URL('manifest.js', output));
  const server = new Server(manifest);
  const canonical = 'https://canonical.egra.invalid';
  await server.init({ env: { PUBLIC_SITE_URL: canonical, PUBLIC_SUPABASE_URL: backend, PUBLIC_SUPABASE_ANON_KEY: 'test' } });
  const ids = {
    visible: '20000000-0000-4000-8000-000000000000', imageless: '20000000-0000-4000-8000-000000000001',
    hidden: '20000000-0000-4000-8000-000000000002', banned: '20000000-0000-4000-8000-000000000003',
    deleted: '20000000-0000-4000-8000-000000000004', missing: '20000000-0000-4000-8000-000000000005',
    legacy: '20000000-0000-4000-8000-000000000006',
    two: '20000000-0000-4000-8000-000000000007', stale: '20000000-0000-4000-8000-000000000008'
  };
  const imageOwner = '30000000-0000-4000-8000-000000000002';
  const path = imageOwner + '/20000000-0000-4000-8000-000000000000-og.jpg';
  const title = `Angle <x> "quotes" & 'apostrophe'`;
  const description = `Body <b> "text" & 'apostrophe'`;
  const confidential = 'private post fixture (do not show)';
  let views = 0, imageReads = 0;
  const none = { total: 0, topPage: 1, replyPage: 1, expandedRoot: null, moreTop: false, focusName: null, threads: [] };
  t.mock.method(globalThis, 'fetch', async (request) => {
    const url = new URL(request.url);
    if (url.pathname === '/rest/v1/posts') {
      const id = url.searchParams.get('id')?.slice(3);
      if ([ids.hidden, ids.deleted, ids.missing].includes(id)) return Response.json([]);
      return Response.json([{
        id, title: id === ids.banned ? confidential : id === ids.imageless ? null : title,
        body: id === ids.banned ? confidential : id === ids.imageless ? 'বাংলা পোস্টের লেখা' : description,
        category: 'events', created_at: '2026-12-04T06:00:00Z', upvote_count: 0, view_count: 0,
        author_id: imageOwner, scope_location_id: '60000000-0000-4000-8000-000000000002',
        post_media: id === ids.imageless ? [] : [
          ...(id === ids.two ? [{ kind: 'image', image_slot: 2, object_path: imageOwner + '/other.webp' }] : []),
          { kind: 'image', image_slot: 1, object_path: imageOwner + '/' + (id === ids.stale ? ids.stale : ids.visible) + '.webp' },
          ...(id === ids.legacy ? [] : [{ kind: 'og', image_slot: null, object_path: path }])
        ]
      }]);
    }
    if (url.pathname.endsWith('/rpc/list_comment_threads')) {
      const { target_post } = await request.json();
      return Response.json([ids.visible, ids.imageless, ids.legacy, ids.two, ids.stale].includes(target_post) ? none : null);
    }
    if (url.pathname.endsWith('/rpc/record_post_view')) { views++; return Response.json(true); }
    if (url.pathname.endsWith('/rpc/is_public_post_image')) {
      return Response.json((await request.json()).object_name === path);
    }
    if (url.pathname.startsWith('/storage/v1/object/authenticated/post-previews/')) {
      imageReads++;
      return new Response(jpegPreview);
    }
    return fixtureFetch(request);
  });

  const get = (path, headers = {}) => server.respond(new Request(origin + path, { headers }),
    { getClientAddress: () => '127.0.0.1' });
  const attributes = (html, key) => [...html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)"/g)]
    .filter(match => match[1] === key).map(match => match[2].replace(/&quot;|&#34;|&lt;|&gt;|&#39;|&amp;/g,
      character => ({ '&quot;': '"', '&#34;': '"', '&lt;': '<', '&gt;': '>', '&#39;': "'", '&amp;': '&' })[character]));

  for (const agent of ['WhatsApp/2.26', 'facebookexternalhit/1.1']) {
    const response = await get('/posts/' + ids.visible, { 'user-agent': agent, cookie: 'egra-language=bn' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const html = await response.text();
    assert.deepEqual(attributes(html, 'og:title'), [title]);
    assert.deepEqual(attributes(html, 'og:description'), [description]);
    assert.deepEqual(attributes(html, 'og:locale'), ['en_US']);
    assert.deepEqual(attributes(html, 'og:type'), ['article']);
    assert.deepEqual(attributes(html, 'og:site_name'), ['Egra Community']);
    assert.deepEqual(attributes(html, 'og:url'), [canonical + '/posts/' + ids.visible]);
    assert.deepEqual(attributes(html, 'og:image'), [canonical + '/media/' + path]);
    assert.deepEqual(attributes(html, 'og:image:width'), ['640']);
    assert.deepEqual(attributes(html, 'og:image:height'), ['336']);
    assert.deepEqual(attributes(html, 'og:image:type'), ['image/jpeg']);
    assert.ok(html.includes('/media/' + imageOwner + '/' + ids.visible + '.webp'));
    assert.ok(!html.includes('<img src="' + '/media/' + path));
    assert.deepEqual(attributes(html, 'twitter:card'), ['summary_large_image']);
    assert.deepEqual(attributes(html, 'twitter:title'), [title]);
    assert.deepEqual(attributes(html, 'twitter:description'), [description]);
    assert.deepEqual(attributes(html, 'twitter:image'), [canonical + '/media/' + path]);
    assert.ok(html.includes(`rel="canonical" href="${canonical}/posts/${ids.visible}"`));
    assert.ok(html.includes('&quot;quotes&quot;'));
    assert.ok(!html.includes('<x>') && !html.includes('<b>'));
  }
  assert.equal(views, 0);

  const two = await get('/posts/' + ids.two, { 'user-agent': 'WhatsApp/2.26' });
  assert.equal(two.status, 200);
  const twoHtml = await two.text();
  for (const [key, value] of [
    ['og:image', canonical + '/media/' + path], ['twitter:image', canonical + '/media/' + path],
    ['og:image:width', '640'], ['og:image:height', '336'], ['og:image:type', 'image/jpeg']
  ]) assert.deepEqual(attributes(twoHtml, key), [value]);
  const first = twoHtml.indexOf('/media/' + imageOwner + '/' + ids.visible + '.webp');
  assert.ok(first >= 0 && twoHtml.indexOf('/media/' + imageOwner + '/other.webp') > first);

  const stale = await get('/posts/' + ids.stale, { 'user-agent': 'WhatsApp/2.26' });
  assert.deepEqual(attributes(await stale.text(), 'og:image'), [canonical + '/share-card.jpg']);

  const imageless = await get('/posts/' + ids.imageless, { 'user-agent': 'Mozilla/5.0' });
  const html = await imageless.text();
  assert.deepEqual(attributes(html, 'og:image'), [canonical + '/share-card.jpg']);
  assert.deepEqual(attributes(html, 'og:locale'), ['bn_IN']);
  for (const [key, value] of [
    ['twitter:image', canonical + '/share-card.jpg'], ['og:image:width', '1200'],
    ['og:image:height', '630'], ['og:image:type', 'image/jpeg']
  ]) assert.deepEqual(attributes(html, key), [value]);
  assert.equal(views, 1);

  const before = imageReads;
  const legacy = await get('/posts/' + ids.legacy, { 'user-agent': 'WhatsApp/2.26' });
  assert.equal(legacy.status, 200);
  assert.deepEqual(attributes(await legacy.text(), 'og:image'), [canonical + '/share-card.jpg']);
  for (const reason of ['hidden', 'banned', 'deleted', 'missing']) {
    const response = await get('/posts/' + ids[reason], { 'user-agent': 'facebookexternalhit/1.1' });
    assert.equal(response.status, 404, reason);
    const body = await response.text();
    assert.ok(!body.includes('og:title') && !body.includes('og:image') && !body.includes(confidential), reason);
    const media = await get(`/media/${imageOwner}/${ids[reason]}-og.jpg`);
    assert.equal(media.status, 404, reason);
    assert.equal(media.headers.get('cache-control'), 'private, no-store');
    assert.equal(await media.text(), '');
  }
  assert.equal(imageReads, before);
  const media = await get('/media/' + path);
  assert.equal(media.status, 200);
  assert.equal(media.headers.get('content-type'), 'image/jpeg');
  assert.ok((await media.arrayBuffer()).byteLength < 300_000);
  assert.equal(media.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
  assert.equal((await get('/media/' + path, { 'if-none-match': media.headers.get('etag') })).status, 304);

  for (const locale of ['en', 'bn']) for (const page of ['privacy', 'terms', 'grievance']) {
    const response = await get('/' + page, { cookie: 'egra-language=' + locale });
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.ok(html.includes(`<html lang="${locale}">`) && !html.includes('node_ids:'));
    for (const section of Object.keys(legal[locale][page])) assert.ok(html.includes(`id="legal-${section}"`));
  }
  const logged = [];
  t.mock.method(console, 'error', (message) => logged.push(String(message)));
  const unconfigured = new Server(manifest);
  await unconfigured.init({ env: { PUBLIC_SUPABASE_URL: backend, PUBLIC_SUPABASE_ANON_KEY: 'test' } });
  const blocked = await unconfigured.respond(new Request(origin + '/posts/' + ids.visible), {
    getClientAddress: () => '127.0.0.1'
  });
  assert.equal(blocked.status, 500);
  assert.match(logged.join(' '), /PUBLIC_SITE_URL/);
  assert.ok(!(await blocked.text()).includes('og:title'));

});
