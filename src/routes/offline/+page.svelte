<script lang="ts">
  import { t } from '$lib/i18n';
</script>

<svelte:head><title>{t('offline')} · {t('appName')}</title></svelte:head>

<h1>{t('offline')}</h1>
<p class="empty-state">{t('offlineMessage')}</p>
