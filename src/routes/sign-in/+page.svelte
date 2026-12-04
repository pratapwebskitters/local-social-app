<script lang="ts">
  import { page } from '$app/state';
  import { t } from '$lib/i18n';
  import type { PageProps } from './$types';

  let locale = $derived(page.data.locale ?? 'en');
  let { data }: PageProps = $props();
</script>

<svelte:head><title>{t('signIn', locale)} · {t('appName', locale)}</title></svelte:head>

<h1>{t('signIn', locale)}</h1>
<form method="POST" class="form-card">
  {#if !data.signupsOpen}<p role="status">{t('signupsClosed', locale)}</p>{/if}
  {#if data.failed}
    <p role="alert" class="form-error">{t('signInFailed', locale)}</p>
  {/if}
  <button class="primary" type="submit">{t('signInWithGoogle', locale)}</button>
</form>
