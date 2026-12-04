import assert from 'node:assert/strict';
import test from 'node:test';
import { backend, fixtureFetch, origin } from '../scripts/lib/bundle-fixtures.mjs';

test('guest Like redirects to sign-in with the post as its return target', {
  skip: process.env.EGRA_TEST_BUILT_ROUTES !== '1'
}, async (t) => {
  const output = new URL('../.svelte-kit/output/server/', import.meta.url);
  const { Server } = await import(new URL('index.js', output));
  const { manifest } = await import(new URL('manifest.js', output));
  const server = new Server(manifest);
  await server.init({ env: { PUBLIC_SITE_URL: origin, PUBLIC_SUPABASE_URL: backend, PUBLIC_SUPABASE_ANON_KEY: 'test' } });
  t.mock.method(globalThis, 'fetch', fixtureFetch);

  const id = '20000000-0000-4000-8000-000000000000';
  const submit = (accept, formOrigin = origin) => server.respond(new Request(origin + '/feed/like', {
    method: 'POST',
    headers: { origin: formOrigin, accept },
    body: new URLSearchParams({ post_id: id, vote: 'yes', feed_query: 'category=events' })
  }), { getClientAddress: () => '127.0.0.1' });

  const native = await submit('text/html');
  assert.equal(native.status, 303);
  assert.equal(native.headers.get('location'), '/sign-in?post=' + id);
  const enhanced = await submit('application/json');
  assert.equal(enhanced.status, 401);
  assert.deepEqual(await enhanced.json(), { signIn: '/sign-in?post=' + id });
  assert.equal((await submit('text/html', 'https://elsewhere.invalid')).status, 403);
});
