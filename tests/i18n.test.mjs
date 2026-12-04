import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { formatDate, formatNumber, formatProgress } from '../src/lib/i18n/format.ts';
import { languageReturnTo, readLocale } from '../src/lib/i18n/preferences.ts';

const src = new URL('../src/', import.meta.url);

test('translation dictionaries have the same keys and non-empty values', () => {
  const dictionaries = ['en', 'bn'].map((locale) =>
    JSON.parse(readFileSync(new URL(`lib/i18n/${locale}.json`, src), 'utf8')));
  assert.deepEqual(Object.keys(dictionaries[0]).sort(), Object.keys(dictionaries[1]).sort());
  for (const dictionary of dictionaries) {
    for (const [key, value] of Object.entries(dictionary)) {
      assert.ok(typeof value === 'string' && value.trim(), key);
    }
  }
});

test('Svelte source contains no hardcoded Bengali text', () => {
  const bengali = /\p{Script=Bengali}/u;
  for (const entry of readdirSync(src, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.svelte')) continue;
    const path = `${entry.parentPath}/${entry.name}`;
    const lines = readFileSync(path, 'utf8').split('\n');
    for (const [index, line] of lines.entries()) {
      assert.doesNotMatch(line, bengali, `${path}:${index + 1}`);
    }
  }
});

test('locale defaults to English and only allows safe same-site return URLs', () => {
  const origin = 'https://egra.invalid';
  assert.equal(readLocale(undefined), 'en');
  assert.equal(readLocale('anything'), 'en');
  assert.equal(readLocale('bn'), 'bn');
  assert.equal(languageReturnTo('/?category=events&lang=bn', origin), '/?category=events');
  for (const target of ['//evil.invalid/', '/\\evil.invalid/', '/.//evil.invalid/', '/language', 'https://evil.invalid/']) {
    assert.equal(languageReturnTo(target, origin), '/');
  }
});

test('Bengali uses Bengali digits for dates, counts and progress', () => {
  const at = '2026-12-04T06:00:00Z';
  assert.match(formatDate(at, 'bn'), /[০-৯]/);
  assert.doesNotMatch(formatDate(at, 'en'), /[০-৯]/);
  assert.equal(formatNumber(123, 'bn'), '১২৩');
  assert.equal(formatNumber(123, 'en'), '123');
  assert.equal(formatProgress(35, 'bn'), '৩৫%');
  assert.equal(formatProgress(35, 'en'), '35%');
});
