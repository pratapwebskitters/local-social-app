<script lang="ts">
  import { dev } from '$app/environment';
  import { asset } from '$app/paths';
  import { page } from '$app/state';
  import { t } from '$lib/i18n';

  let locale = $derived(page.data.locale ?? 'en');
</script>

<svelte:head>
  <title>{t('installApp', locale)} · {t('appName', locale)}</title>
  <script type="module" src={asset('/feed.js')}></script>
</svelte:head>

<section class="entry-sheet">
  <h1>{t('installApp', locale)}</h1>
  <button type="button" class="primary install-app" data-install-app data-worker-type={dev ? 'module' : 'classic'} hidden>
    {t('installApp', locale)}
  </button>
  <p>{t('installChromeIntro', locale)}</p>
  <ol>
    <li>{t('installChromeMenu', locale)}</li>
    <li>{t('installChromeSelect', locale)}</li>
    <li>{t('installChromeConfirm', locale)}</li>
  </ol>
</section>
