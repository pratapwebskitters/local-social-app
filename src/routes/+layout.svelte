<script lang="ts">
  import { page } from '$app/state';
  import type { Snippet } from 'svelte';
  import BottomNav from '$lib/components/BottomNav.svelte';
  import { t } from '$lib/i18n';
  import './app.css';

  let { children }: { children: Snippet } = $props();
</script>

<header class="app-header">
  <div class="container">{t('appName')}</div>
</header>
<main class="container">
  {@render children()}
</main>
{#if page.route.id !== '/onboarding' && page.route.id !== '/sign-in'}
  <BottomNav />
{/if}
