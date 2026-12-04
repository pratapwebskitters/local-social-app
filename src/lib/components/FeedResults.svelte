<script lang="ts">
  import NoticeCategory from './NoticeCategory.svelte';
  import PublicAvatar from './PublicAvatar.svelte';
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
    <article class="post-card notice-card" data-category={post.category} id={`post-${post.id}`}>
      <header class="pulse-card-header">
        <PublicAvatar name={post.author_name} />
        <div class="pulse-byline">
          <strong>{post.author_name}</strong>
          <div class="post-meta">
            <span>{locale === 'en' ? post.scope_name_en || post.scope_name : post.scope_name}</span>
            <time datetime={post.created_at}>{formatDate(post.created_at, locale)}</time>
          </div>
        </div>
        <NoticeCategory category={post.category} {locale} />
        {#if post.pinned}<span class="post-meta pulse-card-status">{t('adminPinned', locale)}</span>{/if}
        {#if post.edited_at}<span class="post-meta pulse-card-status">{t('edited', locale)}</span>{/if}
      </header>
      <PostImages images={post.images} {locale} />
      <h2><a href={`/posts/${post.id}`}>{post.title || post.body}</a></h2>
      {#if post.title}<p class="post-excerpt">{post.body}</p>{/if}
      <div class="feed-actions">
        <form method="POST" action="/feed/like" data-feed-like data-signed-in={String(signedIn)}>
          <input type="hidden" name="post_id" value={post.id} />
          <input type="hidden" name="feed_query" value={feedQuery} />
          <input type="hidden" name="vote" value={post.liked_by_me ? 'no' : 'yes'} />
          <button class="secondary" type="submit" aria-label={t('like', locale)} aria-pressed={post.liked_by_me} disabled={banned}>
            <svg class="notice-icon" aria-hidden="true"><use href="#pulse-like" /></svg>
            <span class="pulse-action-label">{t('like', locale)}</span>
            <span aria-live="polite" data-like-count={post.like_count}>{formatNumber(post.like_count, locale)}</span>
          </button>
        </form>
        <a class="secondary" href={commentHref(post.id, { comment: 1 })}>
          <svg class="notice-icon" aria-hidden="true"><use href="#pulse-comment" /></svg>
          <span class="pulse-action-label">{t('commentAction', locale)} {formatNumber(post.comment_count, locale)}</span>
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
