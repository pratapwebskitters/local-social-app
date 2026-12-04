<script lang="ts">
  import { page } from '$app/state';
  import { callLink, whatsappLink } from '$lib/data/businesses';
  import { businessCategoryLabel, verificationLabel } from '$lib/i18n/labels';
  import { t } from '$lib/i18n';
  import type { PageProps } from './$types';

  let locale = $derived(page.data.locale ?? 'en');
  let { data }: PageProps = $props();

</script>

<svelte:head><title>{t('directory', locale)} · {t('appName', locale)}</title></svelte:head>

<h1>{t('directory', locale)}</h1>

{#if data.directory.categories.length}
  <nav class="category-list" aria-label={t('directoryCategories', locale)}>
    <a href="/directory" aria-current={!data.selected ? 'page' : undefined}>{t('directoryAll', locale)}</a>
    {#each data.directory.categories as category (category)}
      <a href={`/directory?category=${encodeURIComponent(category)}`}
        aria-current={data.selected === category ? 'page' : undefined}>{t(businessCategoryLabel(category), locale)}</a>
    {/each}
  </nav>
{/if}

<div class="business-list">
  {#each data.directory.businesses as business (business.id)}
    {@const call = callLink(business.phone)}
    {@const whatsapp = whatsappLink(business.whatsapp, t('directoryWhatsappMessage', locale))}
    <article class="post-card">
      <div class="business-heading">
        <h2>{locale === 'en' ? business.name_en || business.name_bn : business.name_bn}</h2>
        {#if business.featured}<span class="featured">{t('directoryFeatured', locale)}</span>{/if}
      </div>
      <p class="post-meta">{t(businessCategoryLabel(business.category), locale)}</p>
      {#if business.address_bn}<p>{business.address_bn}</p>{/if}
      <p>{locale === 'en' ? business.area_en || business.area_bn : business.area_bn}</p>
      {#if business.verified_level !== undefined}
        <p class="post-meta">{t(verificationLabel(business.verified_level), locale)}</p>
      {/if}
      {#if call || whatsapp}
        <div class="contact-actions">
          {#if call}<a class="secondary" href={call}>{t('directoryCall', locale)}</a>{/if}
          {#if whatsapp}<a class="secondary" href={whatsapp} target="_blank" rel="noopener">{t('directoryWhatsapp', locale)}</a>{/if}
        </div>
      {/if}
    </article>
  {:else}
    <p class="empty-state">{t('directoryEmpty', locale)}</p>
  {/each}
</div>

<style>
  .category-list, .contact-actions, .business-heading {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.5rem;
  }

  .category-list { margin-block-end: 1rem; }
  .category-list a {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    padding-inline: 0.65rem;
    border: 1px solid var(--border);
    border-radius: 0.5rem;
    color: var(--green);
    background: var(--surface);
    text-decoration: none;
  }

  .category-list a[aria-current='page'] { background: var(--green); color: white; }
  .business-list { display: grid; gap: 0.75rem; }
  .featured {
    padding: 0.1rem 0.45rem;
    border-radius: 0.375rem;
    color: var(--green);
    background: #def0e8;
    font-size: 0.875rem;
  }
</style>
