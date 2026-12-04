<script lang="ts">
  import { page } from '$app/state';
  import LegalLinks from '$lib/components/LegalLinks.svelte';
  import BottomNav from '$lib/components/BottomNav.svelte';
  import { formatDate } from '$lib/i18n/format';
  import { t } from '$lib/i18n';
  import type { LayoutProps } from './$types';
  import './app.css';

  let { data, children }: LayoutProps = $props();
  let locale = $derived(data?.locale ?? 'en');
  let other = $derived(locale === 'en' ? 'bn' : 'en');
  let returnTo = $derived(page.url.pathname.startsWith('/offline/') ? '/' + (page.params.document ?? 'offline') : page.url.pathname + page.url.search);
</script>

<header class="app-header">
  <div class="container header-controls">
    <span>{t('appName', locale)}</span>
    <form method="POST" action="/language">
      <input type="hidden" name="returnTo" value={returnTo} />
      <button class="secondary" type="submit" name="locale" value={other} lang={other}>
        {t(other === 'bn' ? 'languageBengali' : 'languageEnglish', locale)}
      </button>
    </form>
    {#if data?.signedIn}
      {#if data.consoleAccess}<a class="secondary" href="/admin">{t('adminConsole', locale)}</a>{/if}
      <form method="POST" action="/auth/sign-out">
        <button class="secondary" type="submit">{t('signOut', locale)}</button>
      </form>
    {/if}
  </div>
</header>

<main class="container">
  <div id="offline-site-notice" hidden></div>
  {#if data?.settings.maintenance_banner_enabled}
    <p class="empty-state" role="status">{locale === 'bn' ? data.settings.maintenance_banner_text_bn
      : data.settings.maintenance_banner_text_en}</p>
  {/if}
  {#if data?.settings.read_only_mode}<p class="empty-state" role="status">{t('readOnlyNotice', locale)}</p>{/if}
  {#if data?.postingLimitedUntil}<p class="empty-state" role="status">
    {t('postingRestrictedUntil', locale)} {formatDate(data.postingLimitedUntil, locale)}
  </p>{/if}
  {@render children()}
  {#if !['/privacy', '/terms', '/grievance'].includes(page.url.pathname) && !page.params.document}
    <footer><LegalLinks {locale} /></footer>
  {/if}
</main>

<BottomNav {locale} />

<style>
  footer { margin-top: 1.5rem; }
  .header-controls { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
  .header-controls span { flex: 1 1 auto; }
  .header-controls button { font-size: 1rem; }
</style>
