<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { t, type Locale } from '$lib/i18n';

  let { locale }: { locale: Locale } = $props();

  const links = [
    { route: '/', label: 'feed' },
    { route: '/directory', label: 'directory' },
    { route: '/profile', label: 'profile' }
  ] as const;
</script>

<nav aria-label={t('mainNav', locale)}>
  <div class="container nav-links">
    {#each links as { route, label }}
      <a href={resolve(route)} aria-current={page.route.id === route ? 'page' : undefined}>
        {t(label, locale)}
      </a>
    {/each}
  </div>
</nav>

<style>
  nav {
    position: fixed;
    inset-inline: 0;
    bottom: 0;
    padding-block: 0.375rem calc(0.375rem + env(safe-area-inset-bottom));
    background: var(--surface);
    border-top: 1px solid var(--border);
  }

  .nav-links {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.25rem;
  }

  a {
    display: grid;
    place-items: center;
    min-height: 3rem;
    padding: 0.25rem;
    border-radius: 0.625rem;
    color: var(--muted);
    font-size: 0.875rem;
    font-weight: 600;
    text-align: center;
    text-decoration: none;
    overflow-wrap: anywhere;
  }

  a[aria-current='page'] {
    color: var(--green);
    background: #def0e8;
  }
</style>
