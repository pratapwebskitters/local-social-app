import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runSql } from '../scripts/lib/seed-csv.mjs';

test('the feed RPC enforces location scopes, returns action counts and deduplicates views', {
  skip: process.env.EGRA_TEST_FEED_DATABASE !== '1'
}, () => {
  runSql(readFileSync(new URL('./feed-scope.sql', import.meta.url), 'utf8'));
});
