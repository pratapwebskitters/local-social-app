<script lang="ts">
  import { t } from '$lib/i18n';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<svelte:head><title>{t('profile')} · {t('appName')}</title></svelte:head>

<h1>{t('profile')}</h1>
<div class="form-card">
  <dl class="profile-details">
    <dt>{t('publicName')}</dt>
    <dd>{data.displayName}</dd>
    {#if data.location}
      <dt>{t('location')}</dt>
      <dd>{data.location}</dd>
    {/if}
  </dl>
  <form method="POST" action="/auth/sign-out">
    <button class="secondary" type="submit" name="intent" value="sign-out">{t('signOut')}</button>
  </form>
</div>
