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
  edited_at: string | null;
  upvote_count: number;
  scope_name: string;
  scope_name_en?: string;
  author_name: string;
  images: string[];
};

export type FeedPost = Post & {
  owned_by_me: boolean | null;
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
  view_count: number;
};

export type Comment = { id: string; body: string; created_at: string; edited_at: string | null; author_name: string; ownedByMe: boolean };
export type Cursor = { rank: number; at: string; id: string };
export type FeedPage = { posts: FeedPost[]; next: Cursor | null };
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

export async function listFeed(request: PostRequest, category: PostCategory | null, cursor: Cursor | null): Promise<FeedPage> {
  const result = await rows<{ scope_rank: number; item: FeedPost }[]>(await request('/rest/v1/rpc/list_feed', {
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

export function feedHref(category: PostCategory | null, cursor?: Cursor): string {
  const params = new URLSearchParams();
  if (category) params.set('category', category);
  if (cursor) {
    params.set('rank', String(cursor.rank));
    params.set('at', cursor.at);
    params.set('id', cursor.id);
  }
  return params.size ? `/?${params}` : '/';
}

export function feedFilterHref(filter: PostCategory, selected: PostCategory | null): string {
  return feedHref(filter === selected ? null : filter);
}

export async function publishPost(request: PostRequest, draft: Draft): Promise<{ id: string } | WriteFailure> {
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
  if (!response.ok) return writeFailure(response);
  const id: unknown = await response.json();
  return isUuid(id) ? { id } : 'failed';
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

type PostRow = Omit<Post, 'author_name' | 'scope_name' | 'scope_name_en' | 'images'> & {
  author_id: string;
  view_count: number;
  scope_location_id: string;
  post_media: { image_slot: number; object_path: string | null }[];
};
type CommentRow = Omit<Comment, 'author_name' | 'ownedByMe'> & { author_id: string };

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
    select: 'id,title,body,category,created_at,edited_at,upvote_count,view_count,author_id,scope_location_id,post_media(image_slot,object_path)',
    id: `eq.${id}`,
    is_hidden: 'eq.false',
    deleted_at: 'is.null',
    limit: '1'
  })));
  const post = posts[0];
  if (!post) return null;

  const [commentRows, location, upvoted] = await Promise.all([
    request(rest('comments', {
      select: 'id,body,created_at,edited_at,author_id', post_id: `eq.${id}`, is_hidden: 'eq.false', deleted_at: 'is.null', order: 'created_at.asc,id.asc'
    })).then(rows<CommentRow[]>),
    request(rest('locations', {
      select: 'display_bn,display_en', id: `eq.${post.scope_location_id}`, limit: '1'
    })).then(rows<{ display_bn: string; display_en: string }[]>),
    viewerId ? request(rest('upvotes', {
      select: 'post_id', post_id: `eq.${id}`, user_id: `eq.${viewerId}`, limit: '1'
    })).then(rows<unknown[]>).then((votes) => votes.length > 0) : false
  ]);
  const authors = await getAuthors(request, [post.author_id, ...commentRows.map(({ author_id }) => author_id)]);
  return {
    authorId: post.author_id,
    post: {
      id: post.id, title: post.title, body: post.body, category: post.category,
      created_at: post.created_at, edited_at: post.edited_at, upvote_count: post.upvote_count, view_count: post.view_count,
      scope_name: location[0]?.display_bn ?? '',
      scope_name_en: location[0]?.display_en,
      author_name: authors.get(post.author_id) ?? '',
      images: post.post_media.sort((a, b) => a.image_slot - b.image_slot)
        .flatMap(({ object_path }) => object_path ? [object_path] : [])
    },
    comments: commentRows.map(({ id, body, created_at, edited_at, author_id }): Comment => ({
      id, body, created_at, edited_at, ownedByMe: author_id === viewerId, author_name: authors.get(author_id) ?? ''
    })),
    upvoted
  };
}

export async function addComment(request: PostRequest, id: string, body: string) {
  const response = await request('/rest/v1/comments', { method: 'POST', body: { post_id: id, body } });
  return response.ok ? 'saved' : writeFailure(response);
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

export async function submitReport(
  request: PostRequest, kind: 'post' | 'comment', id: string, reason: string
): Promise<'saved' | 'duplicate' | 'failed'> {
  const target = kind === 'post' ? 'post_id' : 'comment_id';
  const response = await request('/rest/v1/reports', {
    method: 'POST',
    body: { [target]: id, reason }
  });
  if (response.ok) return 'saved';
  if (response.status === 409) return 'duplicate';
  return 'failed';
}

type WriteFailure = 'blocked' | 'banned' | 'rateLimited' | 'invalidScope' | 'invalidImages' | 'failed';

async function writeFailure(response: Response): Promise<WriteFailure> {
  const result = await response.json().catch(() => null);
  if (result?.code === 'PAB01') return 'blocked';
  if (result?.code === '42501' && result.message === 'Account is banned') return 'banned';
  if (result?.code === '23514') {
    switch (result.message) {
      case 'New accounts can publish three posts per day': return 'rateLimited';
      case 'Post scope must be the posting location or an ancestor': return 'invalidScope';
      case 'At most two images are allowed':
      case 'Attachment must be an existing upload owned by the author': return 'invalidImages';
    }
  }
  return 'failed';
}

export async function isPublicPostImage(request: PostRequest, path: string): Promise<boolean> {
  return rows<boolean>(await request('/rest/v1/rpc/is_public_post_image', {
    method: 'POST',
    body: { object_name: path }
  }));
}
