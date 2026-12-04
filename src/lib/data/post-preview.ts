export function previewText(title: string | null, body: string) {
  const normalized = body.normalize('NFC').trim().replace(/\s+/gu, ' ');
  const characters = Array.from(normalized);
  return {
    title: title?.normalize('NFC').trim().replace(/\s+/gu, ' ') || normalized.split(' ').slice(0, 8).join(' '),
    description: characters.length > 120 ? characters.slice(0, 120).join('') + '…' : normalized,
    locale: /\p{Script=Bengali}/u.test(normalized || title || '') ? 'bn_IN' : 'en_US'
  };
}

type ImageDimensions = { width: number; height: number; type: 'image/jpeg' | 'image/webp' };

export function previewDimensions(buffer: ArrayBuffer): ImageDimensions | null {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP' && bytes.length >= 25) {
    switch (tag(12)) {
      case 'VP8X':
        if (bytes.length >= 30) {
          const uint24 = (at: number) => bytes[at] | bytes[at + 1] << 8 | bytes[at + 2] << 16;
          return { width: uint24(24) + 1, height: uint24(27) + 1, type: 'image/webp' };
        }
        break;
      case 'VP8L':
        if (bytes[20] === 0x2f) {
          const dimensions = view.getUint32(21, true);
          return { width: (dimensions & 0x3fff) + 1, height: ((dimensions >>> 14) & 0x3fff) + 1, type: 'image/webp' };
        }
        break;
      case 'VP8 ':
        if (bytes.length >= 30 && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
          const width = view.getUint16(26, true) & 0x3fff;
          const height = view.getUint16(28, true) & 0x3fff;
          if (width && height) return { width, height, type: 'image/webp' };
        }
    }
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let at = 2; at + 4 < bytes.length && bytes[at] === 0xff;) {
      const marker = bytes[at + 1];
      if (marker === 0xff) { at++; continue; }
      if (marker === 0xda || marker === 0xd9) break;
      const length = view.getUint16(at + 2);
      if (length < 2 || at + 2 + length > bytes.length) break;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker) && length >= 7) {
        const height = view.getUint16(at + 5);
        const width = view.getUint16(at + 7);
        if (width && height) return { width, height, type: 'image/jpeg' };
      }
      at += 2 + length;
    }
  }
  return null;
}
