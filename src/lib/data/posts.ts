export const postCategories = ['news', 'ask', 'events', 'alerts'] as const;
export type PostCategory = (typeof postCategories)[number];

export const imageByteLimit = 80 * 1024;
const pageSize = 12;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const imageFilenamePattern = /^[a-z0-9_-]{1,100}\.(webp|jpg)$/i;

export type Post = {
  id: string;
  title: string | null;
  body: string;
  category: PostCategory;
  created_at: string;
  upvote_count: number;
  scope_name: string;
  author_name: string;
  images: string[];
};

export type Comment = { id: string; body: string; created_at: string; author_name: string };
export type Cursor = { rank: number; at: string; id: string };
export type FeedPage = { posts: Post[]; next: Cursor | null };
type PostRequest = (
  path: string,
  options?: { method?: string; body?: object; binary?: ArrayBuffer; headers?: HeadersInit }
) => Promise<Response>;
type Draft = { id: string; category: PostCategory; scope: string; title: string; body: string; images: string[] };

export function isPostCategory(value: unknown): value is PostCategory {
  return postCategories.some((category) => category === value);
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && uuidPattern.test(value);
}

export function isImageFilename(value: string): boolean {
  return imageFilenamePattern.test(value);
}

export function readFeedCursor(params: URLSearchParams): Cursor | null {
  const rank = params.get('rank');
  const at = params.get('at');
  const id = params.get('id');
  if (rank === null && at === null && id === null) return null;
  if (
    rank === null || !/^\d{1,2}$/.test(rank) || !at || !Number.isFinite(Date.parse(at)) || !isUuid(id)
  ) throw new Error('Invalid feed cursor');
  return { rank: Number(rank), at, id };
}

export function postImageUrl(path: string): string {
  return `/media/${path.split('/').map(encodeURIComponent).join('/')}`;
}

async function rows<T>(response: Response): Promise<T> {
  if (!response.ok) throw new Error('Supabase query failed');
  return response.json() as Promise<T>;
}

export async function listFeed(request: PostRequest, category: PostCategory, cursor: Cursor | null): Promise<FeedPage> {
  const result = await rows<{ scope_rank: number; item: Post }[]>(await request('/rest/v1/rpc/list_feed', {
    method: 'POST',
    body: {
      feed_category: category,
      cursor_rank: cursor?.rank ?? null,
      cursor_created_at: cursor?.at ?? null,
      cursor_id: cursor?.id ?? null
    }
  }));

  const page = result.slice(0, pageSize);
  const last = page.at(-1);
  return {
    posts: page.map(({ item }) => item),
    next: result.length > pageSize && last
      ? { rank: last.scope_rank, at: last.item.created_at, id: last.item.id }
      : null
  };
}

export async function fetchFeedPage(fetcher: typeof fetch, category: PostCategory, cursor?: Cursor): Promise<FeedPage> {
  const params = new URLSearchParams({ category });
  if (cursor) {
    params.set('rank', String(cursor.rank));
    params.set('at', cursor.at);
    params.set('id', cursor.id);
  }
  return rows<FeedPage>(await fetcher(`/api/feed?${params}`));
}

export async function publishPost(request: PostRequest, draft: Draft): Promise<string | null> {
  const response = await request('/rest/v1/rpc/publish_post', {
    method: 'POST',
    body: {
      post_id: draft.id,
      post_category: draft.category,
      post_scope: draft.scope,
      post_title: draft.title || null,
      post_body: draft.body,
      image_paths: draft.images
    }
  });
  if (!response.ok) return null;
  const id: unknown = await response.json();
  return isUuid(id) ? id : null;
}

type StorageFormat = { contentType: 'image/webp' | 'image/jpeg'; extension: 'webp' | 'jpg' };

export function imageFormat(bytes: ArrayBuffer): StorageFormat | null {
  const prefix = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 12));
  if (prefix[0] === 255 && prefix[1] === 216 && prefix[2] === 255) {
    return { contentType: 'image/jpeg', extension: 'jpg' };
  }
  if (
    String.fromCharCode(...prefix.slice(0, 4)) === 'RIFF'
    && String.fromCharCode(...prefix.slice(8, 12)) === 'WEBP'
  ) {
    return { contentType: 'image/webp', extension: 'webp' };
  }
  return null;
}

export function getPostImage(request: PostRequest, path: string) {
  return request(`/storage/v1/object/authenticated/images/${path}`);
}

export async function storePostImage(request: PostRequest, path: string, bytes: ArrayBuffer, format: StorageFormat) {
  const response = await request(`/storage/v1/object/images/${path}`, {
    method: 'POST',
    binary: bytes,
    headers: { 'Content-Type': format.contentType, 'Cache-Control': 'max-age=0', 'x-upsert': 'false' }
  });
  if (response.ok) return true;
  if (response.status !== 400 && response.status !== 409) return false;

  // A lost response can leave the completed upload in Storage. Accept the same bytes on retry.
  const previous = await getPostImage(request, path);
  if (!previous.ok) return false;
  const stored = new Uint8Array(await previous.arrayBuffer());
  const expected = new Uint8Array(bytes);
  return stored.length === expected.length && stored.every((byte, index) => byte === expected[index]);
}

export function uploadPostImage(filename: string, blob: Blob, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/post-images/${encodeURIComponent(filename)}`);
    xhr.timeout = 120_000;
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

type PostRow = Omit<Post, 'author_name' | 'scope_name' | 'images'> & {
  author_id: string;
  scope_location_id: string;
  post_media: { image_slot: number; object_path: string | null }[];
};
type CommentRow = Omit<Comment, 'author_name'> & { author_id: string };

function rest(table: string, params: Record<string, string>) {
  return `/rest/v1/${table}?${new URLSearchParams(params)}`;
}

async function getAuthors(request: PostRequest, ids: string[]) {
  const uniqueIds = [...new Set(ids)];
  const batches: Promise<{ id: string; display_name: string }[]>[] = [];
  for (let start = 0; start < uniqueIds.length; start += 80) {
    batches.push(request(rest('public_profiles', {
      select: 'id,display_name',
      id: `in.(${uniqueIds.slice(start, start + 80).join(',')})`
    })).then(rows<{ id: string; display_name: string }[]>));
  }
  const authors = (await Promise.all(batches)).flat();
  return new Map(authors.map(({ id, display_name }) => [id, display_name]));
}

export async function loadPostDetail(request: PostRequest, id: string, viewerId?: string) {
  const posts = await rows<PostRow[]>(await request(rest('posts', {
    select: 'id,title,body,category,created_at,upvote_count,author_id,scope_location_id,post_media(image_slot,object_path)',
    id: `eq.${id}`,
    is_hidden: 'eq.false',
    limit: '1'
  })));
  const post = posts[0];
  if (!post) return null;

  const [commentRows, location, upvoted] = await Promise.all([
    request(rest('comments', {
      select: 'id,body,created_at,author_id', post_id: `eq.${id}`, is_hidden: 'eq.false', order: 'created_at.asc,id.asc'
    })).then(rows<CommentRow[]>),
    request(rest('locations', {
      select: 'display_bn', id: `eq.${post.scope_location_id}`, limit: '1'
    })).then(rows<{ display_bn: string }[]>),
    viewerId ? request(rest('upvotes', {
      select: 'post_id', post_id: `eq.${id}`, user_id: `eq.${viewerId}`, limit: '1'
    })).then(rows<unknown[]>).then((votes) => votes.length > 0) : false
  ]);
  const authors = await getAuthors(request, [post.author_id, ...commentRows.map(({ author_id }) => author_id)]);
  return {
    post: {
      id: post.id, title: post.title, body: post.body, category: post.category,
      created_at: post.created_at, upvote_count: post.upvote_count,
      scope_name: location[0]?.display_bn ?? '',
      author_name: authors.get(post.author_id) ?? '',
      images: post.post_media.sort((a, b) => a.image_slot - b.image_slot)
        .flatMap(({ object_path }) => object_path ? [object_path] : [])
    },
    comments: commentRows.map(({ id, body, created_at, author_id }): Comment => ({
      id, body, created_at, author_name: authors.get(author_id) ?? ''
    })),
    upvoted
  };
}

export async function addComment(request: PostRequest, id: string, body: string) {
  return (await request('/rest/v1/comments', { method: 'POST', body: { post_id: id, body } })).ok;
}

export async function setUpvote(request: PostRequest, postId: string, voterId: string, upvoted: boolean) {
  const response = upvoted
    ? await request(rest('upvotes', { on_conflict: 'post_id,user_id' }), {
      method: 'POST',
      body: { post_id: postId, user_id: voterId },
      headers: { Prefer: 'resolution=ignore-duplicates' }
    })
    : await request(rest('upvotes', { post_id: `eq.${postId}`, user_id: `eq.${voterId}` }), { method: 'DELETE' });
  return response.ok;
}
