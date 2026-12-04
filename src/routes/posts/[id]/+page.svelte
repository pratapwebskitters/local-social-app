<script lang="ts">
  import { enhance } from '$app/forms';
  import ReportButton from '$lib/components/ReportButton.svelte';
  import PostImages from '$lib/components/PostImages.svelte';
  import { t } from '$lib/i18n';
  import { formatDate, formatNumber } from '$lib/i18n/format';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  let optimistic = $state<{ voted: boolean; count: number } | null>(null);
  let voteFailed = $state(false);
  let commentFailed = $state(false);
  let commenting = $state(false);
  let voted = $derived(optimistic?.voted ?? data.upvoted);
  let count = $derived(optimistic?.count ?? data.post.upvote_count);
  let heading = $derived(data.post.title || t(data.post.category));
</script>

<svelte:head>
  <title>{heading} · {t('appName')}</title>
  <meta property="og:title" content={heading} />
  <meta property="og:description" content={data.post.body.slice(0, 160)} />
</svelte:head>

<article class="post-card">
  <div class="post-meta">
    <span>{data.post.author_name}</span>
    <span>{data.post.scope_name}</span>
    <time datetime={data.post.created_at}>{formatDate(data.post.created_at)}</time>
  </div>
  <h1>{heading}</h1>
  <p class="post-body">{data.post.body}</p>
  <PostImages images={data.post.images} />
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
          disabled={!!optimistic} aria-pressed={voted}>{t(voted ? 'removeUpvote' : 'addUpvote')}</button>
      </form>
    {/if}
    <span class="post-meta" aria-live="polite">{t('upvotes')} {formatNumber(count)}</span>
  </div>
  {#if data.signedIn && !data.banned}<div><ReportButton /></div>{/if}
  {#if voteFailed}<p role="alert" class="form-error">{t('voteSaveFailed')}</p>{/if}
</article>

<section class="comments">
  <h2>{t('comments')}</h2>
  {#if data.signedIn && !data.banned}
    <form class="form-card" method="POST" action="?/comment" use:enhance={({ cancel }) => {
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
      <label for="comment-body">{t('writeComment')}</label>
      <textarea id="comment-body" name="body" maxlength="10000" rows="3" required></textarea>
      <button type="submit" class="primary" disabled={commenting}>{t(commenting ? 'savingComment' : 'sendComment')}</button>
    </form>
  {:else if data.banned}
    <p class="empty-state" role="status">{t('accountBanned')}</p>
  {:else}
    <a class="secondary" href="/sign-in">{t('signIn')}</a>
  {/if}

  {#if commentFailed}<p role="alert" class="form-error">{t('commentSaveFailed')}</p>{/if}
  {#if form?.issue}<p role="alert" class="form-error">{t(form.issue)}</p>{/if}
  {#if data.comments.length === 0}<p class="empty-state">{t('commentsEmpty')}</p>{/if}
  {#each data.comments as comment (comment.id)}
    <article class="post-card">
      <div class="post-meta">
        <span>{comment.author_name}</span>
        <time datetime={comment.created_at}>{formatDate(comment.created_at)}</time>
      </div>
      <p class="post-body">{comment.body}</p>
      {#if data.signedIn && !data.banned}<div><ReportButton commentId={comment.id} /></div>{/if}
    </article>
  {/each}
</section>

<style>
  .vote-row { display: flex; align-items: center; flex-wrap: wrap; gap: 0.75rem; }
  .comments { display: grid; gap: 0.75rem; margin-top: 1.5rem; }
  .comments h2 { margin: 0; }
  .comments > a { justify-self: start; }
</style>
