import assert from 'node:assert/strict';
import test from 'node:test';
import { deriveLocationPath, isSelectableLocation } from '../src/lib/data/locations.ts';
import { normalizeText, validatePublicName } from '../src/lib/text/names.ts';

function location(level, parent = null) {
  return {
    level, id: level, slug: level, parent_id: parent?.id ?? null,
    path: `${parent?.path ?? '/'}${level}/`
  };
}

const district = location('district');
const subdivision = location('subdivision', district);
const municipality = location('municipality', subdivision);
const ward = location('ward', municipality);
const block = location('block', subdivision);
const gp = location('gram_panchayat', block);
const village = location('village', gp);
const para = location('para', village);
const locations = [district, subdivision, municipality, ward, block, gp, village, para];

test('normalizes whitespace and Unicode to NFC', () => {
  assert.equal(normalizeText('  Cafe\u0301 \n নদী '), 'Café নদী');
  assert.deepEqual(validatePublicName('  নদীর  সুর '), { valid: true, name: 'নদীর সুর' });
});

test('enforces inclusive normalized length in code points', () => {
  for (const value of ['', ' a ', 'ক'.repeat(31)]) {
    assert.deepEqual(validatePublicName(value), { valid: false, error: 'nameLength' });
  }
  for (const value of ['🙂🙂', 'ক'.repeat(30)]) {
    assert.equal(validatePublicName(value).valid, true);
  }
});

test('blocks reserved English and Bengali names without blocking English substrings', () => {
  for (const name of ['Admin', 'local MODERATOR', 'official.ward', 'police-এগরা', 'এগরা পৌরসভা', 'পুলিশ']) {
    assert.deepEqual(validatePublicName(name), { valid: false, error: 'nameReserved' });
  }
  assert.equal(validatePublicName('Badminton').valid, true);
});

test('derives municipality and GP paths from only the deepest ID', () => {
  const levels = (row) => deriveLocationPath(locations, row.id)?.map(({ level }) => level);
  assert.deepEqual(levels(ward), ['district', 'subdivision', 'municipality', 'ward']);
  assert.deepEqual(levels(para), ['district', 'subdivision', 'block', 'gram_panchayat', 'village', 'para']);
  assert.equal(isSelectableLocation(locations, municipality.id), true);
  assert.equal(isSelectableLocation(locations, gp.id), true);
  assert.equal(isSelectableLocation(locations, block.id), false);
});

test('invalid, cyclic and stale paths cannot be selected', () => {
  assert.equal(deriveLocationPath(locations, 'missing'), null);
  assert.equal(deriveLocationPath([{ ...ward, parent_id: ward.id }], ward.id), null);
  assert.equal(deriveLocationPath(
    locations.map((row) => row === ward ? { ...ward, path: '/invalid/' } : row), ward.id
  ), null);
});
