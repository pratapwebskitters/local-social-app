<script lang="ts">
  import { page } from '$app/state';
  import { t } from '$lib/i18n';
  import en from '$lib/legal/en.json';
  import bn from '$lib/legal/bn.json';
  import LegalLinks from './LegalLinks.svelte';

  let { document }: { document: keyof typeof en } = $props();
  let locale = $derived(page.data.locale ?? 'en');
  let sections = $derived(Object.entries((locale === 'bn' ? bn : en)[document]));
  const updated = '2026-12-04';
  let updatedLabel = $derived(new Intl.DateTimeFormat(locale === 'bn' ? 'bn-IN' : 'en-IN', {
    dateStyle: 'long', timeZone: 'UTC'
  }).format(new Date(updated)));
</script>

<svelte:head><title>{t(document, locale)} | {t('appName', locale)}</title></svelte:head>

<article class="legal-document">
  <header class="legal-header">
    <h1>{t(document, locale)}</h1>
    <p class="legal-date">{t('legalLastUpdated', locale)} <time datetime={updated}>{updatedLabel}</time></p>
    {#if document !== 'grievance'}<a class="secondary" href="/grievance">{t('grievance', locale)}</a>{/if}
  </header>
  {#each sections as [key, [heading, body]] (key)}
    <section aria-labelledby={'legal-' + key}>
      <h2 id={'legal-' + key}>{heading}</h2>
      <p>{body}</p>
      {#if document === 'grievance' && key === 'report'}
        <a class="secondary" href="/">{t('findPostToReport', locale)}</a>
      {/if}
    </section>
  {/each}
  <LegalLinks {locale} />
</article>
