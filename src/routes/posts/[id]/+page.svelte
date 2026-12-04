<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  import { onMount, tick } from 'svelte';
  import { asset } from '$app/paths';
  import AuthorMenu from '$lib/components/AuthorMenu.svelte';
  import ShareButton from '$lib/components/ShareButton.svelte';
  import { page } from '$app/state';
  import { enhance } from '$app/forms';
  import CommentItem from '$lib/components/CommentItem.svelte';
  import { commentHref } from '$lib/data/comment-links';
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
  let composer = $state<HTMLTextAreaElement>();
  let commentAction = $derived(`?/comment${data.replyTarget ? '&reply=' + data.replyTarget : '&comment=1'}`);
  afterNavigate(async () => {
    await tick();
    if (data.focusComposer && composer) {
      composer.focus({ preventScroll: true });
      composer.scrollIntoView({ block: 'center' });
    }
  });

  let heading = $derived(data.post.title || t(postCategoryLabels[data.post.category], locale));
</script>

<svelte:head>
  <script type="module" src={asset('/post-actions.js')}></script>
  <title>{data.preview.title} | {t('appName', locale)}</title>
  <link rel="canonical" href={data.shareUrl} />
  <meta property="og:url" content={data.shareUrl} />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content={t('appName', data.preview.locale === 'bn_IN' ? 'bn' : 'en')} />
  <meta property="og:locale" content={data.preview.locale} />
  <meta property="og:title" content={data.preview.title} />
  <meta property="og:description" content={data.preview.description} />
  <meta property="og:image" content={data.preview.image.url} />
  <meta property="og:image:type" content={data.preview.image.type} />
  <meta property="og:image:width" content={String(data.preview.image.width)} />
  <meta property="og:image:height" content={String(data.preview.image.height)} />
  {#if data.preview.image.type === 'image/webp'}
    <meta property="og:image" content={data.preview.fallback.url} />
    <meta property="og:image:type" content={data.preview.fallback.type} />
    <meta property="og:image:width" content={String(data.preview.fallback.width)} />
    <meta property="og:image:height" content={String(data.preview.fallback.height)} />
  {/if}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content={data.preview.title} />
  <meta name="twitter:description" content={data.preview.description} />
  <meta name="twitter:image" content={data.preview.image.url} />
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
    {#if data.signedIn && !data.banned && data.replyMissing}
      <p class="form-error" role="status">{t('replyUnavailable', locale)}</p>
      <a class="secondary" href={commentHref(data.post.id, { comment: 1 })}>{t('writeComment', locale)}</a>
    {:else if data.signedIn && !data.banned}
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
    <ShareButton url={data.shareUrl} title={data.preview.title} {locale} />
    <span class="post-meta">{t('views', locale)} {formatCompactCount(data.post.view_count, locale)}</span>
  </div>
  {#if data.signedIn && !data.banned}
    {#if data.ownedByMe}<AuthorMenu postId={data.post.id} {locale} />
    {:else}<div id="report"><ReportButton {locale} /></div>{/if}
  {/if}
  {#if voteFailed}<p role="alert" class="form-error">{t('voteSaveFailed', locale)}</p>{/if}
</article>

<section class="comments" id="comments">
  <h2>{t('comments', locale)} {formatNumber(data.discussion.total, locale)}</h2>
  <div id="comment-box">
    {#if data.signedIn && !data.banned && data.replyMissing}
      <p class="form-error" role="status">{t('replyUnavailable', locale)}</p>
      <a class="secondary" href={commentHref(data.post.id, { comment: 1 })}>{t('writeComment', locale)}</a>
    {:else if data.signedIn && !data.banned}
      <form class="form-card" method="POST" action={commentAction} novalidate use:enhance={({ cancel }) => {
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
        {#if data.replyTarget}
          <input type="hidden" name="parent" value={data.replyTarget} />
          <p>{t('replyingTo', locale).replace('{name}', data.discussion.focusName ?? '')}</p>
          <a href={commentHref(data.post.id, { comment: 1, comments: data.discussion.topPage, replies: data.discussion.expandedRoot, replyPage: data.discussion.replyPage })} class="secondary">{t('cancel', locale)}</a>
        {/if}
        <label for="comment-body">{t('writeComment', locale)}</label>
        <textarea id="comment-body" name="body" maxlength="10000" rows="3" required
          bind:this={composer} value={form && 'body' in form ? form.body ?? '' : ''}></textarea>
        <button type="submit" class="primary" disabled={commenting}>
          {t(commenting ? 'savingComment' : data.replyTarget ? 'sendReply' : 'sendComment', locale)}
        </button>
      </form>
    {:else if data.banned}
      <p class="empty-state" role="status">{t('accountBanned', locale)}</p>
    {:else}
      <a class="secondary" href={`/sign-in?post=${data.post.id}&comment=1`}>{t('signInToComment', locale)}</a>
    {/if}
    {#if commentFailed}<p role="alert" class="form-error">{t('commentSaveFailed', locale)}</p>{/if}
    {#if form?.issue}<p role="alert" class="form-error">{t(form.issue, locale)}</p>{/if}
  </div>

  {#if data.discussion.threads.length === 0}<p class="empty-state">{t('commentsEmpty', locale)}</p>{/if}
  {#each data.discussion.threads as thread (thread.id)}
    {@const expanded = data.discussion.expandedRoot === thread.id}
    <CommentItem comment={thread} postId={data.post.id} {locale} signedIn={data.signedIn} banned={data.banned}>
      {#snippet controls()}
        {#if thread.replyCount > 0}
          <div class="comment-pagination">
            <a class="secondary" aria-expanded={expanded} href={commentHref(data.post.id,
              { comments: data.discussion.topPage, replies: expanded ? null : thread.id }, 'comment-' + thread.id)}>
              {expanded ? t('hideReplies', locale) : t('viewReplies', locale).replace('{count}', formatNumber(thread.replyCount, locale))}
            </a>
          </div>
        {/if}
      {/snippet}
    </CommentItem>
    {#if expanded && thread.replyCount > 0}
      <div class="replies" id={`replies-${thread.id}`}>
        {#each thread.replies as reply (reply.id)}
          <CommentItem comment={reply} postId={data.post.id} {locale} signedIn={data.signedIn} banned={data.banned} />
        {/each}
        <div class="comment-pagination">
          {#if data.discussion.replyPage > 1}
            <a class="secondary" href={commentHref(data.post.id, { comments: data.discussion.topPage,
              replies: thread.id, replyPage: data.discussion.replyPage - 1 }, 'replies-' + thread.id)}>{t('previousReplies', locale)}</a>
          {/if}
          {#if data.discussion.replyPage * 5 < thread.replyCount}
            <a class="secondary" href={commentHref(data.post.id, { comments: data.discussion.topPage,
              replies: thread.id, replyPage: data.discussion.replyPage + 1 }, 'replies-' + thread.id)}>{t('moreReplies', locale)}</a>
          {/if}
        </div>
      </div>
    {/if}
  {/each}
  <div class="comment-pagination">
    {#if data.discussion.topPage > 1}
      <a class="secondary" href={commentHref(data.post.id, { comments: data.discussion.topPage - 1 }, 'comments')}>{t('previousComments', locale)}</a>
    {/if}
    {#if data.discussion.moreTop}
      <a class="secondary" href={commentHref(data.post.id, { comments: data.discussion.topPage + 1 }, 'comments')}>{t('moreComments', locale)}</a>
    {/if}
  </div>
</section>

<style>
  .vote-row { position: relative; display: flex; align-items: center; flex-wrap: wrap; gap: 0.75rem; }
  .comments { display: grid; gap: 0.75rem; margin-top: 1.5rem; }
  .comments h2 { margin: 0; }
  #comment-box { scroll-margin-block-start: 1rem; }
  .replies { display: grid; gap: 0.5rem; margin-inline-start: 0.75rem; padding-inline-start: 0.5rem; border-inline-start: 2px solid var(--border); }
  .comment-pagination { display: flex; gap: 0.375rem; flex-wrap: wrap; }
</style>
