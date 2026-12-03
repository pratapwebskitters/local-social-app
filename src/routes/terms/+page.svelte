<script lang="ts">
  import { t } from '$lib/i18n';
</script>

<svelte:head><title>{t('terms')} · {t('appName')}</title></svelte:head>

<h1>{t('terms')}</h1>
<div class="form-card">
  <p>{t('termsCommunity')}</p>
  <p>{t('termsModeration')}</p>
</div>
