import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runSql } from '../scripts/lib/seed-csv.mjs';

test('author mutations enforce ownership, edit windows, revision access, and retention', {
  skip: process.env.EGRA_TEST_FEED_DATABASE !== '1'
}, () => {
  const fixtures = readFileSync(new URL('./feed-scope.sql', import.meta.url), 'utf8');
  const setup = fixtures.slice(0, fixtures.indexOf('update public.feature_flags set enabled = false'));
  const checks = readFileSync(new URL('./author-content.sql', import.meta.url), 'utf8');
  runSql(setup + checks + '\nrollback;');
});
