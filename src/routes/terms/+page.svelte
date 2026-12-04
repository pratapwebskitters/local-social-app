<script lang="ts">
  import { page } from '$app/state';
  import { t } from '$lib/i18n';

  let locale = $derived(page.data.locale ?? 'en');
</script>

<svelte:head><title>{t('terms', locale)} · {t('appName', locale)}</title></svelte:head>

<h1>{t('terms', locale)}</h1>
<div class="form-card">
  <p>{t('termsCommunity', locale)}</p>
  <p>{t('termsModeration', locale)}</p>
  <p>{t('termsDeletion', locale)}</p>
</div>
