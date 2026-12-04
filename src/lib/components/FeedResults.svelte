<script lang="ts">
  import PostImages from './PostImages.svelte';
  import { feedHref, type FeedPage, type PostCategory } from '$lib/data/posts';
  import { t, type Locale } from '$lib/i18n';
  import { formatDate, formatNumber } from '$lib/i18n/format';

  let { feed, category, locale }: { feed: FeedPage; category: PostCategory | null; locale: Locale } = $props();
</script>

<div class="feed-results" data-feed-results>
  {#each feed.posts as post (post.id)}
    <article class="post-card">
      <div class="post-meta">
        <span>{post.author_name}</span>
        <span>{locale === 'en' ? post.scope_name_en || post.scope_name : post.scope_name}</span>
        <time datetime={post.created_at}>{formatDate(post.created_at, locale)}</time>
      </div>
      <h2><a href={`/posts/${post.id}`}>{post.title || post.body}</a></h2>
      {#if post.title}<p class="post-excerpt">{post.body}</p>{/if}
      <PostImages images={post.images} {locale} compact />
      <span class="post-meta">{t('upvotes', locale)} {formatNumber(post.upvote_count, locale)}</span>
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
  .feed-results { display: grid; gap: 0.75rem; }
  .post-excerpt, h2 a { display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; }
  h2 a { line-clamp: 2; -webkit-line-clamp: 2; }
  .post-excerpt { line-clamp: 3; -webkit-line-clamp: 3; }
</style>
