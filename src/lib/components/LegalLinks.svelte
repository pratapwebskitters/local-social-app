<script lang="ts">
  import { t, type Locale } from '$lib/i18n';
  let { locale }: { locale: Locale } = $props();
</script>

<div class="footer-links">
  <nav aria-label={t('legalNavigation', locale)}>
    <a href="/privacy">{t('privacy', locale)}</a>
    <a href="/terms">{t('terms', locale)}</a>
    <a href="/grievance">{t('grievance', locale)}</a>
  </nav>
  <a href="/install" data-install-link data-sveltekit-reload>{t('installApp', locale)}</a>
</div>

<style>
  .footer-links, nav { display: flex; flex-wrap: wrap; gap: 0 1rem; }
  a { display: inline-flex; align-items: center; min-height: 44px; color: var(--green); }
</style>
