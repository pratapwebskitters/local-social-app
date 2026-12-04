<script lang="ts">
  import { page } from '$app/state';
  import { enhance } from '$app/forms';
  import { isReportReason } from '$lib/data/reports';
  import { t } from '$lib/i18n';
  import { formatNumber } from '$lib/i18n/format';
  import type { PageProps } from './$types';

  let locale = $derived(page.data.locale ?? 'en');
  let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{t('adminReports', locale)} · {t('appName', locale)}</title></svelte:head>

<h1>{t('adminReports', locale)}</h1>
{#if form?.failed}<p role="alert" class="form-error">{t('moderationFailed', locale)}</p>{/if}
{#if form?.saved}<p role="status">{t('moderationSaved', locale)}</p>{/if}

<div class="report-list">
  {#each data.items as item (item.target_id + item.kind)}
    <article class="post-card">
      <div class="post-meta">
        <span>{t(item.kind === 'post' ? 'reportedPost' : 'reportedComment', locale)}</span>
        <span>{item.author_name}</span>
        <span>{t(item.hidden ? 'itemHidden' : 'itemVisible', locale)}</span>
      </div>
      <p class="post-body">{item.body}</p>
      <p>{t('reportTotal', locale)} {formatNumber(item.report_count, locale)}</p>
      {#if item.reasons.length}
        <ul>
          {#each item.reasons as reason}
            <li>{t(isReportReason(reason) ? reason : 'reportUnknown', locale)}</li>
          {/each}
        </ul>
      {/if}
      <div class="moderation-actions">
        <form method="POST" action="?/visibility" use:enhance>
          <input type="hidden" name="id" value={item.target_id} />
          <input type="hidden" name="kind" value={item.kind} />
          <input type="hidden" name="hidden" value={item.hidden ? 'no' : 'yes'} />
          <button type="submit" class="secondary">{t(item.hidden ? 'unhideItem' : 'hideItem', locale)}</button>
        </form>
        {#if item.banned}
          <span>{t('authorBanned', locale)}</span>
        {:else if item.author_id !== data.viewerId}
          <form method="POST" action="?/ban" use:enhance={({ cancel }) => {
            if (!confirm(t('confirmBan', locale))) cancel();
          }}>
            <input type="hidden" name="author" value={item.author_id} />
            <button type="submit" class="secondary">{t('banAuthor', locale)}</button>
          </form>
        {/if}
      </div>
    </article>
  {:else}
    <p class="empty-state">{t('noReports', locale)}</p>
  {/each}
</div>

<style>
  .report-list { display: grid; gap: 0.75rem; }
  .moderation-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  ul { margin-block: 0; padding-inline-start: 1.5rem; }
</style>
