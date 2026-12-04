/** @param {string} filename @param {Blob} blob @param {(percent: number) => void} onProgress @param {number} [timeout] @returns {Promise<void>} */
export function uploadPostImage(filename, blob, onProgress, timeout = 120_000) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/post-images/${encodeURIComponent(filename)}`);
    xhr.timeout = timeout;
    xhr.responseType = 'json';
    xhr.setRequestHeader('Content-Type', blob.type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.min(99, Math.round(100 * event.loaded / event.total)));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response?.stored === true) resolve();
      else reject(new Error('Image upload failed'));
    };
    xhr.onerror = xhr.ontimeout = xhr.onabort = () => reject(new Error('Image upload interrupted'));
    xhr.send(blob);
  });
}
