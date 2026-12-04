<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { t, type Locale } from '$lib/i18n';

  let { locale, createHref }: { locale: Locale; createHref?: string } = $props();

  const links = [
    { route: '/', label: 'feed' },
    { route: '/directory', label: 'directory' },
    { route: '/profile', label: 'profile' }
  ] as const;
</script>

<nav class="app-dock" aria-label={t('mainNav', locale)}>
  <div class="container nav-links">
    {#each links as { route, label }}
      <a class="nav-item" href={resolve(route)}
        aria-current={(page.route.id === route || (route === '/' && page.route.id?.startsWith('/posts/'))) ? 'page' : undefined}>
        <svg class="notice-icon" aria-hidden="true"><use href={'#notice-' + label} /></svg>
        {t(label, locale)}
      </a>
    {/each}
    {#if createHref}
      <a class="primary create-dock" href={createHref}>
        <svg class="notice-icon" aria-hidden="true"><use href="#notice-create" /></svg>
        {t('newPost', locale)}
      </a>
    {/if}
  </div>
</nav>
