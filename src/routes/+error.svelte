<script lang="ts">
  import { page } from '$app/state';
  import { statusMessage, t } from '$lib/i18n';

  let locale = $derived(page.data.locale ?? 'en');
  let message = $derived(t(statusMessage(page.status), locale));
</script>

<svelte:head><title>{message} · {t('appName', locale)}</title></svelte:head>
<h1>{message}</h1>
