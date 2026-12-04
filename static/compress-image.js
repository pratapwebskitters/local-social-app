/** @param {File} file */
async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { image, dispose: () => image.close() };
    } catch {
      // Some decoders only support the selected format through an image element.
    }
  }
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    return { image, dispose: () => URL.revokeObjectURL(source) };
  } catch (cause) {
    URL.revokeObjectURL(source);
    throw cause;
  }
}

/** @param {HTMLCanvasElement} canvas @param {string} type @param {number} quality */
function encode(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(resolve, type, quality);
    } catch (cause) {
      reject(cause);
    }
  });
}

/**
 * @param {File} file @param {number} byteLimit @param {number} maxEdge
 * @param {string[]} formats @param {number[]} qualities @returns {Promise<Blob>}
 */
async function compress(file, byteLimit, maxEdge, formats, qualities) {
  if (file.type === 'image/svg+xml') throw new Error('Unsupported image format');
  const { image, dispose } = await decode(file);
  const canvas = document.createElement('canvas');
  try {
    const context = canvas.getContext('2d', { alpha: false });
    const width = 'naturalWidth' in image ? image.naturalWidth : image.width;
    const height = 'naturalHeight' in image ? image.naturalHeight : image.height;
    if (!context || !width || !height) throw new Error('Image cannot be drawn');

    const initialScale = Math.min(1, maxEdge / Math.max(width, height));

    for (const type of formats) {
      for (let scale = initialScale; scale * Math.max(width, height) >= 32 || scale === initialScale; scale *= 0.72) {
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        let supported = true;
        for (const quality of qualities) {
          const blob = await encode(canvas, type, quality).catch(() => null);
          if (!blob || blob.type !== type) {
            supported = false;
            break;
          }
          if (blob.size <= byteLimit) return blob;
        }
        if (!supported) break;
      }
    }
    throw new Error('Image cannot fit under the upload limit');
  } finally {
    dispose();
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** @param {File} file @param {number} byteLimit @returns {Promise<Blob>} */
export function compressImage(file, byteLimit) {
  return compress(file, byteLimit, 1280, ['image/webp', 'image/jpeg'], [0.82, 0.66, 0.5, 0.36]);
}

/** @param {File} file @param {number} byteLimit @returns {Promise<Blob>} */
export function compressPreview(file, byteLimit) {
  return compress(file, byteLimit, 1200, ['image/jpeg'], [0.88, 0.8, 0.7, 0.59, 0.46]);
}
