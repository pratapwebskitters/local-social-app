<script lang="ts">
  import { t } from '$lib/i18n';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<svelte:head><title>{t('signIn')} · {t('appName')}</title></svelte:head>

<h1>{t('signIn')}</h1>
<form method="POST" class="form-card">
  {#if data.failed}
    <p role="alert" class="form-error">{t('signInFailed')}</p>
  {/if}
  <button class="primary" type="submit">{t('signInWithGoogle')}</button>
</form>
