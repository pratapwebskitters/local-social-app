import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runSql } from '../scripts/lib/seed-csv.mjs';

test('the feed RPC respects guest and signed-in location scopes', {
  skip: process.env.EGRA_TEST_FEED_DATABASE !== '1'
}, () => {
  runSql(readFileSync(new URL('./feed-scope.sql', import.meta.url), 'utf8'));
});
