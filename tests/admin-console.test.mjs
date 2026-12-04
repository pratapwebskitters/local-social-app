import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runSql } from '../scripts/lib/seed-csv.mjs';

test('admin settings, moderation scope, quotas, keyword updates and audit are enforced in the database', {
  skip: process.env.EGRA_TEST_FEED_DATABASE !== '1'
}, () => {
  const fixtures = readFileSync(new URL('./feed-scope.sql', import.meta.url), 'utf8');
  const setup = fixtures.slice(0, fixtures.indexOf('set local role anon;'));
  const checks = readFileSync(new URL('./admin-console.sql', import.meta.url), 'utf8');
  runSql(setup + checks + '\nrollback;');
});

test('built settings page renders all settings and confirms mutations before writing', {
  skip: process.env.EGRA_TEST_BUILT_ROUTES !== '1'
}, async () => {
  const output = new URL('../.svelte-kit/output/server/', import.meta.url);
  const { Server } = await import(new URL('index.js', output));
  const { manifest } = await import(new URL('manifest.js', output));
  const { backend, fixtureFetch, origin } = await import('../scripts/lib/bundle-fixtures.mjs');
  const { strict: assert } = await import('node:assert');
  const server = new Server(manifest);
  await server.init({ env: { PUBLIC_SITE_URL: origin, PUBLIC_SUPABASE_URL: backend, PUBLIC_SUPABASE_ANON_KEY: 'test' } });

  const settings = Array.from({ length: 35 }, (_, index) => ({
    key: 'test_' + index, type: 'int', group: 'posting', label_en: 'Fixture setting ' + index,
    label_bn: 'বাংলা সেটিং ' + index, description_en: 'Fixture', description_bn: 'বাংলা বিবরণ', value: 3, default: 3, min: 0, max: 10
  }));
  const realFetch = globalThis.fetch;
  let writes = 0;
  globalThis.fetch = async (request) => {
    const pathname = new URL(request.url).pathname;
    if (pathname === '/rest/v1/rpc/app_public_settings') return Response.json({ read_only_mode: true });
    if (pathname === '/rest/v1/rpc/admin_query') {
      const { section } = await request.clone().json();
      if (section === 'settings') return Response.json(settings);
    }
    if (pathname === '/rest/v1/rpc/admin_save_settings') {
      const { changes } = await request.json();
      if (changes.test_34 > 10) return Response.json({ code: 'EG001', details: 'test_34' }, { status: 400 });
      writes++;
      return new Response(null, { status: 204 });
    }
    return fixtureFetch(request);
  };
  try {
    const request = (cookie, form, requestOrigin = origin) => server.respond(new Request(origin + '/admin/settings', {
      headers: { cookie: 'egra-access=' + cookie + '; egra-language=bn', origin: requestOrigin, accept: 'text/html' },
      ...(form ? { body: new URLSearchParams(form), method: 'POST' } : {})
    }), { getClientAddress: () => '127.0.0.1' });

    const html = await (await request('admin')).text();
    assert.match(html, /<html lang="en">/);
    assert.match(html, /Fixture setting 34/);
    assert.match(html, /admin-read-only/);
    assert.doesNotMatch(html, /বাংলা সেটিং|action="\/language"/);
    assert.equal((await request('member')).status, 403);
    assert.equal((await request('moderator')).status, 403);
    assert.equal((await request('guest')).status, 403);
    const queue = (role) => server.respond(new Request(origin + '/admin/posts', {
      headers: { cookie: 'egra-access=' + role + '; egra-language=bn' }
    }), { getClientAddress: () => '127.0.0.1' });
    assert.equal((await queue('member')).status, 403);
    const moderator = await queue('moderator');
    assert.equal(moderator.status, 200);
    const queueHtml = await moderator.text();
    assert.match(queueHtml, /বাজারের খবর/);
    assert.match(queueHtml, /<table/);
    assert.doesNotMatch(queueHtml, /href="\/admin\/(settings|users|logs)"/);
    const form = { op: 'save_settings', group: 'posting', 'setting:int:test_34': '4' };
    assert.equal((await request('admin', form, 'https://elsewhere.invalid')).status, 403);
    assert.match(await (await request('admin', form)).text(), /name="confirmed"/);
    assert.equal(writes, 0);
    const rejected = await request('admin', { ...form, 'setting:int:test_34': '11', confirmed: 'yes' });
    assert.equal(rejected.status, 400);
    assert.match(await rejected.text(), /aria-describedby="issue-test_34"/);
    assert.equal((await request('admin', { ...form, confirmed: 'yes' })).status, 303);
    assert.equal(writes, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});
