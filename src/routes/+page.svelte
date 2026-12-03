<script lang="ts">
  import { t } from '$lib/i18n';
</script>

<svelte:head>
  <title>{t('feed')} · {t('appName')}</title>
</svelte:head>

<h1>{t('feed')}</h1>
<p class="empty-state">{t('feedEmpty')}</p>
