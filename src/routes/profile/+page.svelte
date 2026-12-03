<script lang="ts">
  import { t } from '$lib/i18n';
</script>

<svelte:head>
  <title>{t('profile')} · {t('appName')}</title>
</svelte:head>

<h1>{t('profile')}</h1>
<p class="empty-state">{t('profileEmpty')}</p>
