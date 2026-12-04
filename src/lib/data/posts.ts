import { ruleIssue, type RuleIssue } from './rule-failures.ts';

export const postCategories = ['news', 'ask', 'events', 'alerts'] as const;
export type PostCategory = (typeof postCategories)[number];

export const imageByteLimit = 80 * 1024;
export const previewByteLimit = 200_000;
const previewFilenamePattern = /^[0-9a-f-]{36}-og\.jpg$/;
export const isPreviewFilename = (file: string) => previewFilenamePattern.test(file);
export const sharePreviewFilename = (bodyFilename: string) => bodyFilename.replace(/\.(jpg|webp)$/, '-og.jpg');

function imageBucket(path: string): 'images' | 'post-previews' {
  return isPreviewFilename(path.slice(path.lastIndexOf('/') + 1)) ? 'post-previews' : 'images';
}
const legacyPageSize = 12;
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
  page_size?: number;
  pinned?: boolean;
  owned_by_me: boolean | null;
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
  view_count: number;
};

export type Comment = {
  id: string; body: string | null; created_at: string; edited_at: string | null;
  author_name: string | null; ownedByMe: boolean; reply_to_name?: string | null;
};
export type CommentThread = Comment & {
  placeholder: 'removed' | 'deleted' | null; replyCount: number; replies: Comment[];
};
export type CommentThreads = {
  threads: CommentThread[]; total: number; topPage: number; replyPage: number; moreTop: boolean;
  expandedRoot: string | null; focusName: string | null;
};
export type Cursor = { rank: number; at: string; id: string };
export type FeedPage = { posts: FeedPost[]; next: Cursor | null };
type PostRequest = (
  path: string,
  options?: { method?: string; body?: object; binary?: ArrayBuffer; headers?: HeadersInit; signal?: AbortSignal }
) => Promise<Response>;
type Draft = { id: string; category: PostCategory; scope: string; title: string; body: string; images: string[]; preview?: string };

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

  const pageSize = result[0]?.item.page_size ?? legacyPageSize;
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
  const response = await request(draft.preview ? '/rest/v1/rpc/publish_post_with_preview' : '/rest/v1/rpc/publish_post', {
    method: 'POST',
    body: {
      post_id: draft.id,
      post_category: draft.category,
      post_scope: draft.scope,
      post_title: draft.title || null,
      post_body: draft.body,
      image_paths: draft.images,
      ...(draft.preview ? { preview_path: draft.preview } : {})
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
  return request(`/storage/v1/object/authenticated/${imageBucket(path)}/${path}`);
}

export async function storePostImage(request: PostRequest, path: string, bytes: ArrayBuffer, format: StorageFormat) {
  const response = await request(`/storage/v1/object/${imageBucket(path)}/${path}`, {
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
  post_media: { kind: 'image' | 'og' | 'link'; image_slot: number; object_path: string | null }[];
};
function rest(table: string, params: Record<string, string>) {
  return `/rest/v1/${table}?${new URLSearchParams(params)}`;
}

export function commentThreads(request: PostRequest, id: string, query: {
  topPage: number; replyPage: number; expandedRoot: string | null; focus: string | null;
}) {
  return request('/rest/v1/rpc/list_comment_threads', {
    method: 'POST', body: {
      target_post: id, top_page: query.topPage, reply_page: query.replyPage,
      expanded_root: query.expandedRoot, focus_comment: query.focus
    }
  }).then(rows<CommentThreads | null>);
}

export async function loadPostDetail(request: PostRequest, id: string, viewerId?: string) {
  const posts = await rows<PostRow[]>(await request(rest('posts', {
    select: 'id,title,body,category,created_at,edited_at,upvote_count,view_count,author_id,scope_location_id,post_media(kind,image_slot,object_path)',
    id: `eq.${id}`,
    is_hidden: 'eq.false',
    deleted_at: 'is.null',
    limit: '1'
  })));
  const post = posts[0];
  if (!post) return null;

  const [location, upvoted, authors] = await Promise.all([
    request(rest('locations', {
      select: 'display_bn,display_en', id: `eq.${post.scope_location_id}`, limit: '1'
    })).then(rows<{ display_bn: string; display_en: string }[]>),
    viewerId ? request(rest('upvotes', {
      select: 'post_id', post_id: `eq.${id}`, user_id: `eq.${viewerId}`, limit: '1'
    })).then(rows<unknown[]>).then((votes) => votes.length > 0) : false,
    request(rest('public_profiles', {
      select: 'display_name', id: `eq.${post.author_id}`, limit: '1'
    })).then(rows<{ display_name: string }[]>)
  ]);
  const images = post.post_media.filter(media => media.kind === 'image').sort((a, b) => a.image_slot - b.image_slot)
    .flatMap(({ object_path }) => object_path ? [object_path] : []);
  const expectedPreview = images[0] && sharePreviewFilename(images[0]);
  const previewPath = post.post_media.find(media => media.kind === 'og' && media.object_path === expectedPreview)?.object_path ?? null;

  return {
    authorId: post.author_id,
    post: {
      id: post.id, title: post.title, body: post.body, category: post.category,
      created_at: post.created_at, edited_at: post.edited_at, upvote_count: post.upvote_count, view_count: post.view_count,
      scope_name: location[0]?.display_bn ?? '',
      scope_name_en: location[0]?.display_en,
      author_name: authors[0]?.display_name ?? '',
      previewPath, images
    },
    upvoted
  };
}

export async function addComment(request: PostRequest, id: string, body: string, parent: string | null) {
  const response = await request('/rest/v1/comments?select=id', {
    method: 'POST', headers: { Prefer: 'return=representation' },
    body: { post_id: id, body, parent_comment_id: parent }
  });
  if (!response.ok) return writeFailure(response);
  const [comment]: { id: string }[] = await response.json();
  return comment && isUuid(comment.id) ? comment : 'failed';
}

export async function setUpvote(request: PostRequest, postId: string, voterId: string, upvoted: boolean) {
  const response = upvoted
    ? await request(rest('upvotes', { on_conflict: 'post_id,user_id' }), {
      method: 'POST',
      body: { post_id: postId, user_id: voterId },
      headers: { Prefer: 'resolution=ignore-duplicates' }
    })
    : await request(rest('upvotes', { post_id: `eq.${postId}`, user_id: `eq.${voterId}` }), { method: 'DELETE' });
  return response.ok ? 'saved' : ruleIssue(await response.json().catch(() => null)) ?? 'failed';
}

export async function submitReport(
  request: PostRequest, kind: 'post' | 'comment', id: string, reason: string
): Promise<'saved' | 'duplicate' | 'failed' | RuleIssue> {
  const target = kind === 'post' ? 'post_id' : 'comment_id';
  const response = await request('/rest/v1/reports', {
    method: 'POST',
    body: { [target]: id, reason }
  });
  if (response.ok) return 'saved';
  if (response.status === 409) return 'duplicate';
  return ruleIssue(await response.json().catch(() => null)) ?? 'failed';
}

type WriteFailure = RuleIssue | 'replyUnavailable' | 'blocked' | 'banned' | 'rateLimited' | 'invalidScope' | 'invalidImages' | 'failed';

async function writeFailure(response: Response): Promise<WriteFailure> {
  const result = await response.json().catch(() => null);
  const configuredIssue = ruleIssue(result);
  if (configuredIssue) return configuredIssue;
  if (result?.code === 'PEG05') return 'replyUnavailable';
  if (result?.code === 'PEG04') return 'rateLimited';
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
