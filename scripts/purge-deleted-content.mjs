// Pass --apply explicitly. Without it, only list the size of the first eligible batch.
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the execution environment.');
}
const base = new URL(SUPABASE_URL);
const headers = {
  apikey: SUPABASE_SERVICE_ROLE_KEY,
  Authorization: 'Bearer ' + SUPABASE_SERVICE_ROLE_KEY,
  'Content-Type': 'application/json'
};

async function request(path, method, body) {
  const response = await fetch(new URL(path, base), {
    method, headers, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error(`Purge request failed with HTTP ${response.status}.`);
  return response.json();
}

const batch = await request('/rest/v1/rpc/expired_post_media', 'POST', {});
const images = [...new Set(batch.flatMap(post => post.image_paths))];
if (!process.argv.includes('--apply')) {
  console.log(`Preview: ${batch.length} expired posts and ${images.length} associated image paths in the first batch.`);
} else {
  const isPreview = (path) => /\/[0-9a-f-]{36}-og\.jpg$/.test(path);
  for (const [bucket, prefixes] of [['images', images.filter(path => !isPreview(path))],
    ['post-previews', images.filter(isPreview)]]) {
    if (prefixes.length) await request('/storage/v1/object/' + bucket, 'DELETE', { prefixes });
  }
  const removed = await request('/rest/v1/rpc/purge_deleted_content', 'POST', {
    target_posts: batch.map(post => post.post_id)
  });
  if (removed !== batch.length) throw new Error(`Removed ${removed} of ${batch.length} posts. Retry to finish the batch.`);
  console.log(`Removed ${removed} expired posts and processed up to 100 expired comments.`);
}
