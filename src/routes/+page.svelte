<script lang="ts">
  import { dev } from '$app/environment';
  import { asset } from '$app/paths';
  import FeedResults from '$lib/components/FeedResults.svelte';
  import { feedHref, feedCategories } from '$lib/data/posts';
  import { t } from '$lib/i18n';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>{t('feed', data.locale)} · {t('appName', data.locale)}</title>
  <script type="module" src={asset('/feed.js')}></script>
</svelte:head>

<div class="feed-view" data-feed lang={data.locale} data-worker-type={dev ? 'module' : 'classic'}>
  <div class="feed-header">
    <h1>{t('feed', data.locale)}</h1>
    <a href={feedHref(data.category, undefined, data.locale === 'bn' ? 'en' : 'bn')}
      lang={data.locale === 'bn' ? 'en' : 'bn'}>
      {t(data.locale === 'bn' ? 'languageEnglish' : 'languageBengali', data.locale)}
    </a>
    {#if data.signedIn}
      <a class="primary" href={data.category === 'all' ? '/posts/new' : `/posts/new?category=${data.category}`}>{t('newPost', data.locale)}</a>
    {:else}
      <a class="secondary" href="/sign-in">{t('signIn', data.locale)}</a>
    {/if}
  </div>

  <nav class="category-tabs" aria-label={t('postCategories', data.locale)}>
    {#each feedCategories as category (category)}
      <a href={feedHref(category, undefined, data.locale)} aria-current={category === data.category ? 'page' : undefined}>
        {t(category, data.locale)}
      </a>
    {/each}
  </nav>

  <a class="secondary" data-feed-refresh data-progress={t('refreshingFeed', data.locale)} href={feedHref(data.category, undefined, data.locale)}>
    {t('refreshFeed', data.locale)}
  </a>

  {#if data.reported}<p class="empty-state" role="status">{t('reportSaved', data.locale)}</p>{/if}

  <FeedResults feed={data.feed} category={data.category} locale={data.locale} />
  <p data-feed-error role="alert" class="form-error" hidden>{t('feedLoadFailed', data.locale)}</p>
</div>

<style>
  .feed-view { display: grid; gap: 0.75rem; }
  :global(html:has(.feed-view)) { overscroll-behavior-y: contain; }
  [data-feed-refresh] { justify-self: start; }
  .feed-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
  .feed-header h1 { margin: 0; }
  .category-tabs { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.25rem; }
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
  .feed-view :global(a[aria-disabled='true']) { opacity: 0.65; cursor: wait; }
</style>
