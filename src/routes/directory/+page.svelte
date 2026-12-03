<script lang="ts">
  import { t } from '$lib/i18n';
</script>

<svelte:head>
  <title>{t('directory')} · {t('appName')}</title>
</svelte:head>

<h1>{t('directory')}</h1>
<p class="empty-state">{t('directoryEmpty')}</p>
