<script lang="ts">
  import { page } from '$app/state';
  import { statusMessage, t } from '$lib/i18n';

  let locale = $derived(page.data.locale ?? 'en');
  let message = $derived(t(statusMessage(page.status), locale));
</script>

<svelte:head><title>{message} · {t('appName', locale)}</title></svelte:head>
<section class="service-state service-state-error">
  <svg class="notice-icon" aria-hidden="true"><use href="#notice-alert" /></svg>
  <h1>{message}</h1>
  <a class="primary" href={page.url.href} data-sveltekit-reload>{t('retry', locale)}</a>
</section>
