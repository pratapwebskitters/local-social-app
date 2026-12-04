/**
 * @param {string} filename
 * @param {Blob} blob
 * @param {(percent: number) => void} onProgress
 * @param {number} [timeout]
 * @param {boolean} [retryQuickFailure]
 */
export function uploadPostImage(filename, blob, onProgress, timeout = 120_000, retryQuickFailure = false) {
  const started = performance.now();
  const attempt = (allowRetry) => new Promise((resolve, reject) => {
    const fail = (retryable) => {
      if (allowRetry && retryable && performance.now() - started < 5000) {
        attempt(false).then(resolve, reject);
      } else {
        reject(new Error('Image upload failed'));
      }
    };
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/post-images/${encodeURIComponent(filename)}`);
    xhr.timeout = Math.max(1, Math.ceil(timeout - (performance.now() - started)));
    xhr.responseType = 'json';
    xhr.setRequestHeader('Content-Type', blob.type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.min(99, Math.round(100 * event.loaded / event.total)));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response?.stored === true) resolve();
      else fail(xhr.status >= 500);
    };
    xhr.onerror = () => fail(true);
    xhr.ontimeout = xhr.onabort = () => fail(false);
    xhr.send(blob);
  });
  return attempt(retryQuickFailure);
}
