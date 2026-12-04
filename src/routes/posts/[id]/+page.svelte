<script lang="ts">
  import { onMount } from 'svelte';
  import { asset } from '$app/paths';
  import AuthorMenu from '$lib/components/AuthorMenu.svelte';
  import ShareButton from '$lib/components/ShareButton.svelte';
  import { page } from '$app/state';
  import { enhance } from '$app/forms';
  import ReportButton from '$lib/components/ReportButton.svelte';
  import PostImages from '$lib/components/PostImages.svelte';
  import { postCategoryLabels } from '$lib/i18n/labels';
  import { t } from '$lib/i18n';
  import { formatCompactCount, formatDate, formatNumber } from '$lib/i18n/format';
  import type { PageProps } from './$types';

  let locale = $derived(page.data.locale ?? 'en');
  let { data, form }: PageProps = $props();
  let optimistic = $state<{ voted: boolean; count: number } | null>(null);
  let voteFailed = $state(false);
  let commentFailed = $state(false);
  let commenting = $state(false);
  let voted = $derived(optimistic?.voted ?? data.upvoted);
  let count = $derived(optimistic?.count ?? data.post.upvote_count);
  onMount(() => {
    const script = asset('/post-actions.js');
    void import(/* @vite-ignore */ script).catch(() => {});
  });
  let heading = $derived(data.post.title || t(postCategoryLabels[data.post.category], locale));
</script>

<svelte:head>
  <script type="module" src={asset('/post-actions.js')}></script>
  <title>{heading} · {t('appName', locale)}</title>
  <link rel="canonical" href={data.shareUrl} />
  <meta property="og:url" content={data.shareUrl} />
  <meta property="og:title" content={heading} />
  <meta property="og:description" content={data.post.body.slice(0, 160)} />
</svelte:head>

<article class="post-card">
  <div class="post-meta">
    <span>{data.post.author_name}</span>
    <span>{locale === 'en' ? data.post.scope_name_en || data.post.scope_name : data.post.scope_name}</span>
    <time datetime={data.post.created_at}>{formatDate(data.post.created_at, locale)}</time>
    {#if data.post.edited_at}<span>{t('edited', locale)}</span>{/if}
  </div>
  <h1>{heading}</h1>
  <p class="post-body">{data.post.body}</p>
  <PostImages {locale} images={data.post.images} />
  <div class="vote-row">
    {#if data.signedIn && !data.banned}
      <form method="POST" action="?/vote" use:enhance={({ cancel }) => {
        if (optimistic) {
          cancel();
          return;
        }
        voteFailed = false;
        optimistic = { voted: !data.upvoted, count: Math.max(0, data.post.upvote_count + (data.upvoted ? -1 : 1)) };
        return async ({ result, update }) => {
          try {
            if (result.type === 'error') voteFailed = true;
            else await update({ reset: false });
          } finally {
            optimistic = null;
          }
        };
      }}>
        <button class="secondary" type="submit" name="vote" value={voted ? 'no' : 'yes'}
          disabled={!!optimistic} aria-label={t('like', locale)} aria-pressed={voted}>{t('like', locale)}</button>
      </form>
    {/if}
    <span class="post-meta" aria-live="polite">{t('like', locale)} {formatNumber(count, locale)}</span>
    <ShareButton url={data.shareUrl} {locale} />
    <span class="post-meta">{t('views', locale)} {formatCompactCount(data.post.view_count, locale)}</span>
  </div>
  {#if data.signedIn && !data.banned}
    {#if data.ownedByMe}<AuthorMenu postId={data.post.id} {locale} />
    {:else}<div id="report"><ReportButton {locale} /></div>{/if}
  {/if}
  {#if voteFailed}<p role="alert" class="form-error">{t('voteSaveFailed', locale)}</p>{/if}
</article>

<section class="comments" id="comments">
  <h2>{t('comments', locale)}</h2>
  {#if data.signedIn && !data.banned}
    <form class="form-card" method="POST" action="?/comment" novalidate use:enhance={({ cancel }) => {
      if (commenting) {
        cancel();
        return;
      }
      commenting = true;
      commentFailed = false;
      return async ({ result, update }) => {
        try {
          if (result.type === 'error') commentFailed = true;
          else await update();
        } finally {
          commenting = false;
        }
      };
    }}>
      <label for="comment-body">{t('writeComment', locale)}</label>
      <textarea id="comment-body" name="body" maxlength="10000" rows="3" required></textarea>
      <button type="submit" class="primary" disabled={commenting}>{t(commenting ? 'savingComment' : 'sendComment', locale)}</button>
    </form>
  {:else if data.banned}
    <p class="empty-state" role="status">{t('accountBanned', locale)}</p>
  {:else}
    <a class="secondary" href="/sign-in">{t('signIn', locale)}</a>
  {/if}

  {#if commentFailed}<p role="alert" class="form-error">{t('commentSaveFailed', locale)}</p>{/if}
  {#if form?.issue}<p role="alert" class="form-error">{t(form.issue, locale)}</p>{/if}
  {#if data.comments.length === 0}<p class="empty-state">{t('commentsEmpty', locale)}</p>{/if}
  {#each data.comments as comment (comment.id)}
    <article class="post-card" id={`comment-${comment.id}`}>
      <div class="post-meta">
        <span>{comment.author_name}</span>
        <time datetime={comment.created_at}>{formatDate(comment.created_at, locale)}</time>
        {#if comment.edited_at}<span>{t('edited', locale)}</span>{/if}
      </div>
      <p class="post-body">{comment.body}</p>
      {#if data.signedIn && !data.banned}
        {#if comment.ownedByMe}<AuthorMenu postId={data.post.id} commentId={comment.id} {locale} />
        {:else}<div><ReportButton {locale} commentId={comment.id} /></div>{/if}
      {/if}
    </article>
  {/each}
</section>

<style>
  .vote-row { position: relative; display: flex; align-items: center; flex-wrap: wrap; gap: 0.75rem; }
  .comments { display: grid; gap: 0.75rem; margin-top: 1.5rem; }
  .comments h2 { margin: 0; }
  .comments > a { justify-self: start; }
</style>
