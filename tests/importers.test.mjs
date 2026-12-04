import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseLocations } from '../scripts/lib/location-data.mjs';
import { parseBusinesses } from '../scripts/lib/business-data.mjs';
import { runSql } from '../scripts/lib/seed-csv.mjs';

const locationCsv = readFileSync(new URL('../data/locations.csv', import.meta.url), 'utf8');
const businessCsv = readFileSync(new URL('../data/businesses.csv', import.meta.url), 'utf8');

test('location CSV resolves all parents and produces the same paths in reverse order', () => {
  const rows = parseLocations(locationCsv, { prod: true });
  assert.equal(rows.length, 64);
  assert.deepEqual(
    ['ward', 'gram_panchayat', 'block'].map((level) => rows.filter((row) => row.level === level).length),
    [14, 42, 5]
  );
  assert.equal(rows.filter(({ bn_verified }) => !bn_verified).length, 47);
  const index = new Map(rows.map((row) => [row.slug, row]));
  for (const { slug, parent_slug, path } of rows) {
    if (parent_slug) assert.ok(index.has(parent_slug));
    assert.equal(path, `${parent_slug ? index.get(parent_slug).path : '/'}${slug}/`);
  }
  assert.equal(index.get('egra-1-barida').path, '/pm/egra-sub/egra-1/egra-1-barida/');
  const [header, ...lines] = locationCsv.trim().split(/\r?\n/);
  const reversed = parseLocations([header, ...lines.reverse()].join('\n'));
  assert.deepEqual(reversed.map(({ path }) => path).sort(), rows.map(({ path }) => path).sort());
});

test('location diagnostics show line numbers and production rejects placeholders', () => {
  const [header, district, subdivision] = locationCsv.split(/\r?\n/);
  assert.throws(() => parseLocations([header, district, district].join('\n')), /Line 3: duplicate slug/);
  assert.throws(() => parseLocations([header, subdivision].join('\n')), /Line 2: missing parent_slug/);
  assert.throws(() => parseLocations([header, district.replace(',district,', ',invalid,')].join('\n')), /Line 2: invalid level/);
  assert.throws(() => parseLocations([header, district.replace(',false,false,true,', ',false,true,true,')].join('\n'), { prod: true }), /placeholder rows at lines 2/);
});

test('business CSV validates keys and locations and rejects sample rows in production', () => {
  const locations = parseLocations(locationCsv);
  const listings = parseBusinesses(businessCsv, locations);
  assert.equal(listings.length, 5);
  assert.ok(listings.every(({ phone }) => /^\+91[6-9]\d{9}$/.test(phone)));
  assert.throws(() => parseBusinesses(businessCsv, locations, { prod: true }), /placeholder rows/);
  const [header, first] = businessCsv.split(/\r?\n/);
  assert.throws(() => parseBusinesses([header, first, first].join('\n'), locations), /Line 3: duplicate listing_key/);
  assert.throws(() => parseBusinesses([header, first].join('\n'), []), /Line 2: unknown location_slug/);
});

test('database imports keep stable keys and row IDs on repeat runs', {
  skip: process.env.EGRA_TEST_IMPORT_DATABASE !== '1'
}, () => {
  const seed = (script) => execFileSync(process.execPath, [`scripts/seed-${script}.mjs`], { stdio: 'pipe' });
  const snapshot = () => JSON.parse(runSql(`
    select jsonb_build_object(
      'locations', (select jsonb_object_agg(slug, to_jsonb(l)) from public.locations l),
      'businesses', (select jsonb_object_agg(listing_key, to_jsonb(b)) from public.businesses b where listing_key is not null)
    );`));
  seed('locations');
  seed('businesses');
  const first = snapshot();
  seed('locations');
  seed('businesses');
  assert.deepEqual(snapshot(), first);
  for (const { slug, path } of parseLocations(locationCsv)) assert.equal(first.locations[slug].path, path);
  for (const { listing_key } of parseBusinesses(businessCsv, parseLocations(locationCsv))) {
    assert.equal(first.businesses[listing_key].listing_key, listing_key);
  }
});
