<script lang="ts">
  import { dev } from '$app/environment';
  import { asset } from '$app/paths';
  import FeedResults from '$lib/components/FeedResults.svelte';
  import { feedFilterHref, feedHref, postCategories } from '$lib/data/posts';
  import { postCategoryLabels } from '$lib/i18n/labels';
  import { t } from '$lib/i18n';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
  let createHref = $derived(data.category ? '/posts/new?category=' + data.category : '/posts/new');
</script>

<svelte:head>
  <title>{t('feed', data.locale)} · {t('appName', data.locale)}</title>
  <script type="module" src={asset('/feed.js')}></script>
  <script type="module" src={asset('/post-actions.js')}></script>
</svelte:head>

<div class="feed-view" data-feed lang={data.locale} data-worker-type={dev ? 'module' : 'classic'}>
  <a class="pulse-composer" href={data.signedIn ? createHref : '/sign-in'}>
    <span class="pulse-composer-icon" aria-hidden="true"><svg class="notice-icon"><use href="#notice-create" /></svg></span>
    <span>{t(data.signedIn ? 'pulseShareUpdate' : 'signIn', data.locale)}</span>
  </a>

  <button class="secondary install-app" type="button" data-install-app hidden>
    {t('installApp', data.locale)}
  </button>

  <nav class="category-tabs" aria-label={t('postCategories', data.locale)}>
    {#each postCategories as category (category)}
      <a href={feedFilterHref(category, data.category)} aria-current={category === data.category ? 'page' : undefined}
        aria-label={category === data.category
          ? t('clearCategoryFilter', data.locale).replace('{category}', t(postCategoryLabels[category], data.locale))
          : undefined} data-category={category}>
        <svg class="notice-icon" aria-hidden="true"><use href={'#pulse-' + category} /></svg>
        <span>{t(postCategoryLabels[category], data.locale)}</span>
        {#if category === data.category}<span class="pulse-clear" aria-hidden="true">×</span>{/if}
      </a>
    {/each}
  </nav>

  <div class="feed-header">
    <h1>{t('feed', data.locale)}</h1>
    <a class="secondary" data-feed-refresh data-progress={t('refreshingFeed', data.locale)} href={feedHref(data.category)}>
      {t('refreshFeed', data.locale)}
    </a>
  </div>

  {#if data.deleted === 'post' || data.deleted === 'comment'}
    <p class="empty-state" role="status">{t(data.deleted === 'post' ? 'postDeleted' : 'commentDeleted', data.locale)}</p>
  {/if}
  {#if data.signedOut}<p class="empty-state" role="status">{t('signedOut', data.locale)}</p>{/if}
  {#if data.reported}<p class="empty-state" role="status">{t('reportSaved', data.locale)}</p>{/if}

  <FeedResults feed={data.feed} category={data.category} locale={data.locale} signedIn={data.signedIn}
    banned={data.banned} siteOrigin={data.siteOrigin} feedQuery={data.feedQuery} likeError={data.likeError} likeIssue={data.likeIssue} />
  <p data-feed-error role="alert" class="form-error" hidden>{t('feedLoadFailed', data.locale)}</p>
</div>
