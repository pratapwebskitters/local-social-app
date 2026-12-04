import { booleanField, parseCsv, productionCheck, requiredText, slugPattern } from '../../src/lib/data/seed-csv.mjs';

const categories = new Set([
  'food', 'grocery', 'services', 'health', 'clinic', 'pharmacy', 'coaching', 'electrician', 'transport'
]);
const verificationLevels = { none: 0, phone_called: 1, visited: 2 };
const mobile = /^[6-9]\d{9}$/;

export function parseBusinesses(csv, locations, { prod = false } = {}) {
  const rows = parseCsv(csv, [
    'listing_key', 'name_bn', 'name_en', 'category', 'location_slug', 'phone', 'whatsapp',
    'address_bn', 'landmark_bn', 'opening_hours', 'verified_level', 'is_featured',
    'featured_until', 'source_notes', 'is_placeholder'
  ]);
  if (!rows.length) throw new Error('No business rows');
  const keys = new Map();
  const slugs = new Set(locations.map(({ slug }) => slug));
  const listings = rows.map((row) => {
    const { line, listing_key, category, location_slug, phone, whatsapp, verified_level } = row;
    if (!slugPattern.test(listing_key)) throw new Error(`Line ${line}: invalid listing_key`);
    if (keys.has(listing_key)) {
      throw new Error(`Line ${line}: duplicate listing_key "${listing_key}" (first at line ${keys.get(listing_key)})`);
    }
    keys.set(listing_key, line);
    if (!slugs.has(location_slug)) throw new Error(`Line ${line}: unknown location_slug "${location_slug}"`);
    if (!categories.has(category)) throw new Error(`Line ${line}: invalid category "${category}"`);
    if (!Object.hasOwn(verificationLevels, verified_level)) throw new Error(`Line ${line}: invalid verified_level`);
    if (!mobile.test(phone)) throw new Error(`Line ${line}: phone must be a 10-digit Indian mobile number`);
    if (whatsapp && !mobile.test(whatsapp)) throw new Error(`Line ${line}: invalid WhatsApp mobile number`);
    const until = row.featured_until ? new Date(row.featured_until) : null;
    if (until && !Number.isFinite(until.getTime())) throw new Error(`Line ${line}: invalid featured_until date`);

    return {
      line, listing_key, category, location_slug,
      name_bn: requiredText(row, 'name_bn'),
      name_en: requiredText(row, 'name_en'),
      phone: `+91${phone}`,
      whatsapp: whatsapp ? `91${whatsapp}` : null,
      address_bn: requiredText(row, 'address_bn'),
      landmark_bn: row.landmark_bn.normalize('NFC') || null,
      opening_hours: row.opening_hours.normalize('NFC') || null,
      verified_level: verificationLevels[verified_level],
      is_featured: booleanField(row, 'is_featured'),
      featured_until: until?.toISOString() ?? null,
      is_placeholder: booleanField(row, 'is_placeholder')
    };
  });
  productionCheck(listings, prod);
  return listings;
}
