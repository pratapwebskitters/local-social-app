import { booleanField, parseCsv, productionCheck, requiredText, slugPattern } from './seed-csv.mjs';

const parentLevels = {
  district: [], subdivision: ['district'], block: ['subdivision'], municipality: ['subdivision'],
  ward: ['municipality'], gram_panchayat: ['block'], village: ['gram_panchayat'], para: ['ward', 'village']
};

export function parseLocations(csv, { prod = false } = {}) {
  const rows = parseCsv(csv, [
    'slug', 'level', 'parent_slug', 'name_bn', 'name_en', 'ward_no',
    'is_launch_zone', 'is_placeholder', 'bn_verified', 'notes'
  ], ['display_bn', 'display_en']);
  if (!rows.length) throw new Error('No location rows');
  const bySlug = new Map();
  const wards = new Set();
  for (const row of rows) {
    const { slug, level, line } = row;
    if (!slugPattern.test(slug)) throw new Error(`Line ${line}: invalid slug`);
    if (bySlug.has(slug)) throw new Error(`Line ${line}: duplicate slug "${slug}" (first at line ${bySlug.get(slug).line})`);
    if (!Object.hasOwn(parentLevels, level)) throw new Error(`Line ${line}: invalid level "${level}"`);
    if (row.ward_no && (level !== 'ward' || !/^[1-9]\d*$/.test(row.ward_no) || Number(row.ward_no) > 2147483647)) {
      throw new Error(`Line ${line}: invalid ward number`);
    }
    if (row.ward_no) {
      const ward = `${row.parent_slug}/${row.ward_no}`;
      if (wards.has(ward)) throw new Error(`Line ${line}: duplicate ward number under "${row.parent_slug}"`);
      wards.add(ward);
    }
    const name_bn = requiredText(row, 'name_bn');
    const name_en = requiredText(row, 'name_en');
    bySlug.set(slug, {
      line, slug, level, parent_slug: row.parent_slug || null, name_bn, name_en,
      display_bn: row.display_bn?.normalize('NFC') || name_bn,
      display_en: row.display_en?.normalize('NFC') || name_en,
      ward_no: row.ward_no ? Number(row.ward_no) : null,
      is_launch_zone: booleanField(row, 'is_launch_zone'),
      is_placeholder: booleanField(row, 'is_placeholder'),
      bn_verified: booleanField(row, 'bn_verified')
    });
  }

  productionCheck([...bySlug.values()], prod);
  const resolved = new Map();
  function resolve(row) {
    if (resolved.has(row.slug)) return resolved.get(row.slug);
    const levels = parentLevels[row.level];
    const parent = bySlug.get(row.parent_slug);
    if ((!row.parent_slug && levels.length) || (row.parent_slug && !parent)) {
      throw new Error(`Line ${row.line}: missing parent_slug "${row.parent_slug ?? ''}" for "${row.slug}"`);
    }
    if (parent && !levels.includes(parent.level)) {
      throw new Error(`Line ${row.line}: invalid parent level "${parent.level}" for "${row.level}"`);
    }
    const path = `${parent ? resolve(parent).path : '/'}${row.slug}/`;
    const location = { ...row, path };
    resolved.set(row.slug, location);
    return location;
  }

  for (const row of bySlug.values()) resolve(row);
  return [...resolved.values()];
}
