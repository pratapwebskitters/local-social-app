<script lang="ts">
  import AuthorMenu from './AuthorMenu.svelte';
  import ShareButton from './ShareButton.svelte';
  import PostImages from './PostImages.svelte';
  import type { RuleIssue } from '$lib/data/rule-failures';
  import { previewText } from '$lib/data/post-preview';
  import { commentHref } from '$lib/data/comment-links';
  import { feedHref, type FeedPage, type PostCategory } from '$lib/data/posts';
  import { t, type Locale } from '$lib/i18n';
  import { formatCompactCount, formatDate, formatNumber } from '$lib/i18n/format';

  let { feed, category, locale, signedIn, banned, siteOrigin, feedQuery, likeError, likeIssue }:
    { feed: FeedPage; category: PostCategory | null; locale: Locale; signedIn: boolean;
      banned: boolean; siteOrigin: string; feedQuery: string; likeError?: string | null; likeIssue?: RuleIssue } = $props();
</script>

<div class="feed-results" data-feed-results>
  {#each feed.posts as post (post.id)}
    <article class="post-card" id={`post-${post.id}`}>
      <div class="post-meta">
        <span>{post.author_name}</span>
        <span>{locale === 'en' ? post.scope_name_en || post.scope_name : post.scope_name}</span>
        <time datetime={post.created_at}>{formatDate(post.created_at, locale)}</time>
        {#if post.pinned}<span>{t('adminPinned', locale)}</span>{/if}
        {#if post.edited_at}<span>{t('edited', locale)}</span>{/if}
      </div>
      <h2><a href={`/posts/${post.id}`}>{post.title || post.body}</a></h2>
      {#if post.title}<p class="post-excerpt">{post.body}</p>{/if}
      <PostImages images={post.images} {locale} compact />
      <div class="feed-actions">
        <form method="POST" action="/feed/like" data-feed-like data-signed-in={String(signedIn)}>
          <input type="hidden" name="post_id" value={post.id} />
          <input type="hidden" name="feed_query" value={feedQuery} />
          <input type="hidden" name="vote" value={post.liked_by_me ? 'no' : 'yes'} />
          <button class="secondary" type="submit" aria-label={t('like', locale)} aria-pressed={post.liked_by_me} disabled={banned}>
            {t('like', locale)}
            <span aria-live="polite" data-like-count={post.like_count}>{formatNumber(post.like_count, locale)}</span>
          </button>
        </form>
        <a class="secondary" href={commentHref(post.id, { comment: 1 })}>
          {t('commentAction', locale)} {formatNumber(post.comment_count, locale)}
        </a>
        <ShareButton url={siteOrigin + `/posts/${post.id}`} title={previewText(post.title, post.body).title} {locale} />
        <span class="post-meta">{t('views', locale)} {formatCompactCount(post.view_count, locale)}</span>
      </div>
      {#if signedIn && !banned}
        {#if post.owned_by_me}
          <AuthorMenu postId={post.id} {locale} />
        {:else}
          <a class="secondary" href={`/posts/${post.id}#report`}>{t('report', locale)}</a>
        {/if}
      {/if}
      <p role="alert" class="form-error" data-like-error={t('likeFailed', locale)} hidden={likeError !== post.id}>
        {t(likeError === post.id && likeIssue ? likeIssue : 'likeFailed', locale)}
      </p>
    </article>
  {:else}
    <p class="empty-state">{t('feedEmpty', locale)}</p>
  {/each}
</div>

<div data-feed-pager hidden={!feed.next}>
  {#if feed.next}
    <a class="secondary" data-feed-more data-progress={t('loadingPosts', locale)} href={feedHref(category, feed.next)}>
      {t('morePosts', locale)}
    </a>
  {/if}
</div>

<style>
  .feed-actions { position: relative; display: flex; align-items: center; flex-wrap: wrap; gap: 0.375rem; }
  .feed-actions button, .feed-actions a { min-width: 44px; padding-inline: 0.5rem; gap: 0.25rem; }
  button[aria-pressed='true'] { background: var(--green); color: white; }
  .feed-results { display: grid; gap: 0.75rem; }
  .post-excerpt, h2 a { display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; }
  h2 a { line-clamp: 2; -webkit-line-clamp: 2; }
  .post-excerpt { line-clamp: 3; -webkit-line-clamp: 3; }
</style>
