<script lang="ts">
  import { page } from '$app/state';
  import { t } from '$lib/i18n';

  let locale = $derived(page.data.locale ?? 'en');
</script>

<svelte:head><title>{t('offline', locale)} · {t('appName', locale)}</title></svelte:head>

<section class="service-state service-state-offline">
  <svg class="notice-icon" aria-hidden="true"><use href="#notice-offline" /></svg>
  <h1>{t('offline', locale)}</h1>
  <p>{t('offlineMessage', locale)}</p>
  <a class="primary" data-sveltekit-reload href={page.route.id === '/offline' ? '/' : ''}>{t('retry', locale)}</a>
</section>
