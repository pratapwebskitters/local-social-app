import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultPostScope } from '../src/lib/data/locations.ts';
import { feedFilterHref, feedHref, imageFormat, listFeed, readFeedCursor } from '../src/lib/data/posts.ts';
import { compressImage } from '../static/compress-image.js';

test('uses category defaults on the viewer location path', () => {
  const path = [
    { id: 'district', level: 'district' },
    { id: 'town', level: 'municipality' },
    { id: 'ward', level: 'ward' }
  ];
  assert.equal(defaultPostScope(path, 'alerts'), 'district');
  assert.equal(defaultPostScope(path, 'ask'), 'town');
  assert.equal(defaultPostScope(path, 'news'), 'ward');
  assert.equal(defaultPostScope(path, 'events'), 'ward');
});

test('the feed cursor continues from the last displayed row', async () => {
  const at = '2026-12-03T10:00:00+00:00';
  const ids = Array.from({ length: 13 }, (_, n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`);
  const page = await listFeed(async (path, options) => {
    assert.equal(path, '/rest/v1/rpc/list_feed');
    assert.equal(options.body.feed_category, 'news');
    return Response.json(ids.map((id, index) => ({
      scope_rank: index < 10 ? 0 : 1,
      item: { id, created_at: at }
    })));
  }, 'news', null);
  assert.equal(page.posts.length, 12);
  assert.deepEqual(page.next, { rank: 1, at, id: ids[11] });
  assert.deepEqual(readFeedCursor(new URLSearchParams({ rank: '1', at, id: ids[11] })), page.next);
  assert.throws(() => readFeedCursor(new URLSearchParams({ id: ids[0] })));
  const pageUrl = new URL(feedHref('news', page.next), 'https://egra.invalid');
  assert.equal(pageUrl.searchParams.get('category'), 'news');
  assert.equal(pageUrl.searchParams.get('lang'), null);
  assert.deepEqual(readFeedCursor(pageUrl.searchParams), page.next);
});

test('the default feed requests all categories and its pagination omits the filter', async () => {
  const cursor = { rank: 0, at: '2026-12-03T10:00:00+00:00', id: '00000000-0000-0000-0000-000000000001' };
  const categories = ['news', 'ask', 'events', 'alerts'];
  const page = await listFeed(async (path, { body }) => {
    assert.equal(path, '/rest/v1/rpc/list_feed');
    assert.equal(body.feed_category, null);
    assert.equal(body.cursor_id, cursor.id);
    return Response.json(categories.map(category => ({ item: { category } })));
  }, null, cursor);
  assert.deepEqual(page.posts.map(post => post.category), categories);
  assert.equal(feedHref(null), '/');
  const next = new URL(feedHref(null, cursor), 'https://egra.invalid');
  assert.equal(next.searchParams.get('category'), null);
  assert.deepEqual(readFeedCursor(next.searchParams), cursor);
});

test('the active filter links to the full feed and any other filter selects its category', () => {
  assert.equal(feedFilterHref('news', null), '/?category=news');
  assert.equal(feedFilterHref('news', 'news'), '/');
  assert.equal(feedFilterHref('events', 'news'), '/?category=events');
});

test('compression falls back to JPEG when WebP encoding is unavailable', async (t) => {
  t.mock.method(URL, 'createObjectURL', () => 'blob:fixture');
  t.mock.method(URL, 'revokeObjectURL', () => {});
  const formats = [];
  const oldDocument = globalThis.document;
  const oldImage = globalThis.Image;
  globalThis.Image = class {
    naturalWidth = 100;
    naturalHeight = 100;
    async decode() {}
  };
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({ fillRect() {}, drawImage() {} }),
      toBlob(callback, type) {
        formats.push(type);
        callback(type === 'image/webp' ? null : new Blob([new Uint8Array(512)], { type }));
      }
    })
  };
  try {
    const result = await compressImage(new File(['test'], 'photo.png', { type: 'image/png' }), 81920);
    assert.equal(result.type, 'image/jpeg');
    assert.equal(result.size, 512);
    assert.deepEqual(formats, ['image/webp', 'image/jpeg']);
  } finally {
    globalThis.document = oldDocument;
    globalThis.Image = oldImage;
  }
});

test('image uploads reject unknown signatures', () => {
  assert.equal(imageFormat(new Uint8Array([255, 216, 255]).buffer)?.extension, 'jpg');
  assert.equal(imageFormat(new TextEncoder().encode('RIFFxxxxWEBP').buffer)?.extension, 'webp');
  assert.equal(imageFormat(new TextEncoder().encode('<svg/>').buffer), null);
});

test('feed loads all card engagement data in one RPC', async () => {
  const item = { like_count: 4, comment_count: 3, liked_by_me: true, view_count: 1200 };
  const requests = [];
  const page = await listFeed(async (path) => {
    requests.push(path);
    return Response.json([{ scope_rank: 0, item }]);
  }, null, null);
  assert.deepEqual(requests, ['/rest/v1/rpc/list_feed']);
  assert.deepEqual(page.posts, [item]);
});
