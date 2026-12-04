<script lang="ts">
  import { page } from '$app/state';
  import { t } from '$lib/i18n';

  let locale = $derived(page.data.locale ?? 'en');
</script>

<svelte:head><title>{t('offline', locale)} · {t('appName', locale)}</title></svelte:head>

<h1>{t('offline', locale)}</h1>
<p class="empty-state">{t('offlineMessage', locale)}</p>
