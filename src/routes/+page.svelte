<script lang="ts">
  import PostImages from '$lib/components/PostImages.svelte';
  import { fetchFeedPage, postCategories, type Cursor, type FeedPage, type Post } from '$lib/data/posts';
  import { t } from '$lib/i18n';
  import { formatDate, formatNumber } from '$lib/i18n/format';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
  let fresh = $state<FeedPage | null>(null);
  let extra = $state<Post[]>([]);
  let next = $state<Cursor | null | undefined>(undefined);
  let loadingMore = $state(false);
  let refreshing = $state(false);
  let feedFailed = $state(false);
  let swipeStart: { x: number; y: number } | undefined;
  let firstPage = $derived(fresh ?? data.feed);
  let cursor = $derived(next === undefined ? firstPage.next : next);
  let posts = $derived([...firstPage.posts, ...extra]);

  $effect(() => {
    data.feed;
    fresh = null;
    extra = [];
    next = undefined;
    loadingMore = false;
    feedFailed = false;
  });

  async function more() {
    if (!cursor || loadingMore || refreshing) return;
    const original = data.feed;
    loadingMore = true;
    feedFailed = false;
    try {
      const page = await fetchFeedPage(fetch, data.category, cursor);
      if (data.feed === original) {
        extra = [...extra, ...page.posts];
        next = page.next;
      }
    } catch {
      if (data.feed === original) feedFailed = true;
    } finally {
      if (data.feed === original) loadingMore = false;
    }
  }

  async function refresh() {
    if (refreshing || loadingMore) return;
    const original = data.feed;
    refreshing = true;
    feedFailed = false;
    try {
      const page = await fetchFeedPage(fetch, data.category);
      if (data.feed === original) {
        fresh = page;
        extra = [];
        next = undefined;
      }
    } catch {
      if (data.feed === original) feedFailed = true;
    } finally {
      refreshing = false;
    }
  }

  function startSwipe(event: TouchEvent) {
    const touch = event.touches[0];
    swipeStart = window.scrollY <= 0 && event.touches.length === 1
      ? { x: touch.clientX, y: touch.clientY }
      : undefined;
  }

  function endSwipe(event: TouchEvent) {
    const touch = event.changedTouches[0];
    if (swipeStart && touch && touch.clientY - swipeStart.y >= 65
      && Math.abs(touch.clientX - swipeStart.x) < 50) {
      void refresh();
    }
    swipeStart = undefined;
  }
</script>

<svelte:window ontouchstart={startSwipe} ontouchend={endSwipe} ontouchcancel={() => { swipeStart = undefined; }} />
<svelte:head><title>{t('feed')} · {t('appName')}</title></svelte:head>

<div class="feed-view">
  <div class="feed-header">
    <h1>{t('feed')}</h1>
    {#if data.signedIn}
      <a class="primary" href={`/posts/new?category=${data.category}`}>{t('newPost')}</a>
    {:else}
      <a class="secondary" href="/sign-in">{t('signIn')}</a>
    {/if}
  </div>

  <nav class="category-tabs" aria-label={t('postCategories')}>
    {#each postCategories as category (category)}
      <a href={`/?category=${category}`} aria-current={category === data.category ? 'page' : undefined}>
        {t(category)}
      </a>
    {/each}
  </nav>

  <button type="button" class="secondary" disabled={refreshing || loadingMore} onclick={refresh}>
    {t(refreshing ? 'refreshingFeed' : 'refreshFeed')}
  </button>

  {#if posts.length === 0}
    <p class="empty-state">{t('feedEmpty')}</p>
  {:else}
    {#each posts as post (post.id)}
      <article class="post-card">
        <div class="post-meta">
          <span>{post.author_name}</span>
          <span>{post.scope_name}</span>
          <time datetime={post.created_at}>{formatDate(post.created_at)}</time>
        </div>
        <h2><a href={`/posts/${post.id}`}>{post.title || post.body}</a></h2>
        {#if post.title}<p class="post-excerpt">{post.body}</p>{/if}
        <PostImages images={post.images} compact />
        <span class="post-meta">{t('upvotes')} {formatNumber(post.upvote_count)}</span>
      </article>
    {/each}
  {/if}

  {#if feedFailed}<p role="alert" class="form-error">{t('feedLoadFailed')}</p>{/if}
  {#if cursor}
    <button class="secondary" type="button" disabled={loadingMore || refreshing} onclick={more}>
      {t(loadingMore ? 'loadingPosts' : 'morePosts')}
    </button>
  {/if}
</div>

<style>
  .feed-view { display: grid; gap: 0.75rem; }
  :global(html:has(.feed-view)) { overscroll-behavior-y: contain; }
  .feed-view > button { justify-self: start; }
  .feed-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
  .feed-header h1 { margin: 0; }
  .category-tabs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.25rem; }
  .category-tabs a {
    display: grid;
    place-items: center;
    min-height: 2.75rem;
    padding: 0.25rem;
    border-radius: 0.5rem;
    color: var(--green);
    background: var(--surface);
    text-align: center;
    text-decoration: none;
    overflow-wrap: anywhere;
  }
  .category-tabs a[aria-current='page'] { background: var(--green); color: white; }
  .post-excerpt, h2 a { display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; }
  h2 a { line-clamp: 2; -webkit-line-clamp: 2; }
  .post-excerpt { line-clamp: 3; -webkit-line-clamp: 3; }
</style>
