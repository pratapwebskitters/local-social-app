const reservedEnglish = /(^|[^a-z])(admin|moderator|official|police)([^a-z]|$)/i;
const reservedBengali = /অ্যাডমিন|মডারেটর|পুলিশ|পৌরসভা/u;

export function normalizeText(value: string, collapseWhitespace = true): string {
  const trimmed = value.trim();
  return (collapseWhitespace ? trimmed.replace(/\s+/gu, ' ') : trimmed).normalize('NFC');
}

export function validatePublicName(value: string):
  | { valid: true; name: string }
  | { valid: false; error: 'nameLength' | 'nameReserved' } {
  const name = normalizeText(value);
  const length = [...name].length;
  if (length < 2 || length > 30) return { valid: false, error: 'nameLength' };
  if (reservedEnglish.test(name) || reservedBengali.test(name)) {
    return { valid: false, error: 'nameReserved' };
  }
  return { valid: true, name };
}
