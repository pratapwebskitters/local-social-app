<script lang="ts">
  import { page } from '$app/state';
  import { t } from '$lib/i18n';

  let locale = $derived(page.data.locale ?? 'en');
</script>

<svelte:head><title>{t('privacy', locale)} · {t('appName', locale)}</title></svelte:head>

<h1>{t('privacy', locale)}</h1>
<div class="form-card">
  <p>{t('privacySignIn', locale)}</p>
  <p>{t('privacyProfile', locale)}</p>
  <p>{t('privacyEditHistory', locale)}</p>
</div>
