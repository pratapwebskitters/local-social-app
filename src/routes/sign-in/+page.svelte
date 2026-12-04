<script lang="ts">
  import { page } from '$app/state';
  import { t } from '$lib/i18n';
  import type { PageProps } from './$types';

  let locale = $derived(page.data.locale ?? 'en');
  let { data }: PageProps = $props();
</script>

<svelte:head><title>{t('signIn', locale)} · {t('appName', locale)}</title></svelte:head>

<section class="entry-sheet">
  <h1>{t('signIn', locale)}</h1>
  <p class="entry-intro">{t('signInPublicIdentity', locale)}</p>
  {#if !data.signupsOpen}<p role="status" class="notice-status notice-status-paused">{t('signupsClosed', locale)}</p>{/if}
  {#if data.failed}
    <p role="alert" class="notice-status notice-status-error">{t('signInFailed', locale)}</p>
  {/if}
  <form method="POST">
    <button class="primary" type="submit">{t('signInWithGoogle', locale)}</button>
  </form>
</section>
