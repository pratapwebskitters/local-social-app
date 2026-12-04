import { version } from '$app/environment';
import { asset } from '$app/paths';

type ImageModules = {
  'compress-image.js': {
    compressImage: (file: File, byteLimit: number) => Promise<Blob>;
    compressPreview: (file: File, byteLimit: number) => Promise<Blob>;
  };
  'upload-image.js': {
    uploadPostImage: (filename: string, blob: Blob, onProgress: (percent: number) => void, timeout?: number, retryQuickFailure?: boolean) => Promise<void>;
  };
};

const loaded = new Map<keyof ImageModules, Promise<unknown>>();
const attempts = new Map<keyof ImageModules, number>();

function importImageModule<K extends keyof ImageModules>(name: K): Promise<ImageModules[K]> {
  const attempt = attempts.get(name) ?? 0;
  attempts.set(name, attempt + 1);
  const url = new URL(asset(`/${name}`), location.href);
  url.searchParams.set('v', version);
  // Module failures are memoized per URL by browsers.
  if (attempt) url.searchParams.set('retry', String(attempt));
  return import(/* @vite-ignore */ url.href);
}

export function loadImageModule<K extends keyof ImageModules>(name: K): Promise<ImageModules[K]> {
  let promise = loaded.get(name);
  if (!promise) {
    promise = importImageModule(name).catch(() => importImageModule(name)).catch((cause) => {
      loaded.delete(name);
      throw cause;
    });
    loaded.set(name, promise);
  }
  return promise as Promise<ImageModules[K]>;
}
