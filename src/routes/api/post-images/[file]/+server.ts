import { json } from '@sveltejs/kit';
import type { Locale } from '$lib/i18n';
import { localizedError } from '$lib/i18n/errors.server';
import { previewDimensions } from '$lib/data/post-preview';
import { previewByteLimit, imageFormat, isImageFilename, isPreviewFilename, storePostImage } from '$lib/data/posts';
import { postRequest } from '$lib/data/supabase.server';
import type { RequestHandler } from './$types';

async function readImage(request: Request, locale: Locale, byteLimit: number): Promise<ArrayBuffer> {
  const reader = request.body?.getReader();
  if (!reader) localizedError(locale, 400);
  const buffer = new Uint8Array(byteLimit);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > buffer.length) {
        await reader.cancel();
        localizedError(locale, 413);
      }
      buffer.set(value, size);
      size += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  return buffer.buffer.slice(0, size);
}

export const POST: RequestHandler = async (event) => {
  const { file } = event.params;
  const { session, locale } = event.locals;
  if (event.request.headers.get('origin') !== event.url.origin || !session) localizedError(locale, 403);
  if (!isImageFilename(file)) localizedError(locale, 400);
  const preview = isPreviewFilename(file);
  const bytes = await readImage(event.request, locale, preview ? previewByteLimit : event.locals.settings.max_image_kb * 1024);
  const format = imageFormat(bytes);
  if (!format || !file.endsWith(`.${format.extension}`)) localizedError(locale, 415);

  if (preview) {
    const dimensions = previewDimensions(bytes);
    if (dimensions?.type !== 'image/jpeg' || Math.max(dimensions.width, dimensions.height) > 1200 ||
      !event.request.headers.get('content-type')?.startsWith('image/jpeg')) localizedError(locale, 415);
  }
  const path = `${session.id}/${file}`;
  if (!await storePostImage(postRequest(event), path, bytes, format)) localizedError(locale, 502);
  return json({ stored: true });
};
