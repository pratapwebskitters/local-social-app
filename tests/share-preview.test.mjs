import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compressPreview } from '../static/compress-image.js';
import { runSql } from '../scripts/lib/seed-csv.mjs';

test('preview compression preserves aspect ratio and tries lower JPEG quality before shrinking', async (t) => {
  const renders = [];
  const originalDecoder = globalThis.createImageBitmap;
  globalThis.createImageBitmap = async () => ({ width: 2000, height: 1000, close() {} });
  t.after(() => {
    if (originalDecoder) globalThis.createImageBitmap = originalDecoder;
    else delete globalThis.createImageBitmap;
  });
  const previous = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      width: 0, height: 0,
      getContext: () => ({ fillRect() {}, drawImage() {} }),
      toBlob(callback, type, quality) {
        renders.push({ type, quality, width: this.width, height: this.height });
        callback(new Blob([new Uint8Array(quality > 0.8 ? 220_000 : 150_000)], { type }));
      }
    })
  };
  try {
    const preview = await compressPreview(new File(['source'], 'first.png'), 200_000);
    assert.equal(preview.type, 'image/jpeg');
    assert.equal(preview.size, 150_000);
    assert.deepEqual(renders.map(({ width, height }) => [width, height]), [[1200, 600], [1200, 600]]);
    assert.ok(renders.every(render => render.type === 'image/jpeg'));
  } finally {
    globalThis.document = previous;
  }
});

test('preview publication enforces ownership, visibility and purge rules', {
  skip: process.env.EGRA_TEST_FEED_DATABASE !== '1'
}, () => {
  const fixtures = readFileSync(new URL('./feed-scope.sql', import.meta.url), 'utf8');
  const setup = fixtures.slice(0, fixtures.indexOf('set local role anon;'));
  const checks = readFileSync(new URL('./share-preview.sql', import.meta.url), 'utf8');
  runSql(setup + checks + '\nrollback;');
});
