import { error, json } from '@sveltejs/kit';
import { imageByteLimit, imageFormat, isImageFilename, storePostImage } from '$lib/data/posts';
import { postRequest } from '$lib/data/supabase.server';
import type { RequestHandler } from './$types';

async function readImage(request: Request): Promise<ArrayBuffer> {
  const reader = request.body?.getReader();
  if (!reader) error(400);
  const buffer = new Uint8Array(imageByteLimit);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > buffer.length) {
        await reader.cancel();
        error(413);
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
  const session = event.locals.session;
  if (event.request.headers.get('origin') !== event.url.origin || !session) error(403);
  if (!isImageFilename(file)) error(400);
  const bytes = await readImage(event.request);
  const format = imageFormat(bytes);
  if (!format || !file.endsWith(`.${format.extension}`)) error(415);

  const path = `${session.id}/${file}`;
  if (!await storePostImage(postRequest(event), path, bytes, format)) error(502);
  return json({ stored: true });
};
