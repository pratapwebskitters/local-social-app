import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { commentHref } from '../src/lib/data/comment-links.ts';
import { runSql } from '../scripts/lib/seed-csv.mjs';

test('comment URLs target the composer, reply thread or newly posted comment', () => {
  assert.equal(commentHref('post', { comment: 1 }), '/posts/post?comment=1#comment-box');
  assert.equal(commentHref('post', { replies: 'xyz', replyPage: 2 }, 'replies-xyz'),
    '/posts/post?replies=xyz&replyPage=2#replies-xyz');
  assert.equal(commentHref('post', { at: 'xyz' }, 'comment-xyz'), '/posts/post?at=xyz#comment-xyz');
});

test('reply triggers and thread queries enforce depth, visibility, limits and pagination', {
  skip: process.env.EGRA_TEST_FEED_DATABASE !== '1'
}, () => {
  const fixtures = readFileSync(new URL('./feed-scope.sql', import.meta.url), 'utf8');
  const setup = fixtures.slice(0, fixtures.indexOf('set local role anon;'));
  const checks = readFileSync(new URL('./comment-threads.sql', import.meta.url), 'utf8');
  runSql(setup + checks + '\nrollback;');
});
