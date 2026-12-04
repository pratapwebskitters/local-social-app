<script lang="ts">
  import { enhance } from '$app/forms';
  import { reportReasons } from '$lib/data/reports';
  import { t, type Locale } from '$lib/i18n';

  let { commentId, locale }: { commentId?: string; locale: Locale } = $props();
  let open = $state(false);
  let pending = $state(false);
  let feedback = $state<'reportSaved' | 'reportDuplicate' | 'reportFailed' | 'accountBanned' | null>(null);
</script>

{#if !open && !feedback}
  <button class="secondary" type="button" onclick={() => { open = true; }}>{t('report', locale)}</button>
{/if}
{#if open}
  <form class="report-form" method="POST" action="?/report" novalidate use:enhance={({ cancel }) => {
    if (pending) {
      cancel();
      return;
    }
    pending = true;
    return async ({ result, update }) => {
      pending = false;
      if (result.type === 'redirect') {
        await update();
      } else if (result.type === 'success') {
        feedback = result.data?.duplicate ? 'reportDuplicate' : 'reportSaved';
        open = false;
      } else {
        feedback = result.type === 'failure' && result.data?.issue === 'accountBanned'
          ? 'accountBanned' : 'reportFailed';
      }
    };
  }}>
    {#if commentId}<input type="hidden" name="comment_id" value={commentId} />{/if}
    <label>
      <span>{t('reportReason', locale)}</span>
      <select name="reason" required>
        <option value="">{t('choose', locale)}</option>
        {#each reportReasons as reason}
          <option value={reason}>{t(reason, locale)}</option>
        {/each}
      </select>
    </label>
    <button class="primary" type="submit" disabled={pending}>{t('sendReport', locale)}</button>
    <button class="secondary" type="button" disabled={pending} onclick={() => {
      open = false;
      feedback = null;
    }}>{t('cancel', locale)}</button>
  </form>
{/if}
{#if feedback}<p role="status">{t(feedback, locale)}</p>{/if}

<style>
  .report-form { display: flex; flex-wrap: wrap; align-items: end; gap: 0.5rem; }
  label { display: grid; gap: 0.25rem; flex: 1 1 100%; }
  select { min-height: 2.75rem; font: inherit; max-width: 100%; }
</style>
