<script lang="ts">
  import { page } from '$app/state';
  import PublicAvatar from '$lib/components/PublicAvatar.svelte';
  import { t } from '$lib/i18n';
  import type { PageProps } from './$types';

  let locale = $derived(page.data.locale ?? 'en');
  let { data }: PageProps = $props();
</script>

<svelte:head><title>{t('profile', locale)} · {t('appName', locale)}</title></svelte:head>

<h1>{t('profile', locale)}</h1>
<div class="profile-sheet">
  <div class="public-identity">
    <PublicAvatar name={data.displayName} />
    <dl class="profile-details">
      <dt>{t('publicName', locale)}</dt>
      <dd>{data.displayName}</dd>
      {#if data.location}
        <dt>{t('location', locale)}</dt>
        <dd>{data.location}</dd>
      {/if}
    </dl>
  </div>
  <section class="account-controls">
    <h2>{t('accountHeading', locale)}</h2>
    <form method="POST" action="/auth/sign-out">
      <button class="secondary" type="submit" name="intent" value="sign-out">{t('signOut', locale)}</button>
    </form>
  </section>
</div>
