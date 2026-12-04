<script lang="ts">
  import { callLink, whatsappLink } from '$lib/data/businesses';
  import { t } from '$lib/i18n';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  function categoryName(category: string): string {
    switch (category) {
      case 'food': return t('directoryFood');
      case 'grocery': return t('directoryGrocery');
      case 'services': return t('directoryServices');
      case 'health': return t('directoryHealth');
      default: return category;
    }
  }
</script>

<svelte:head><title>{t('directory')} · {t('appName')}</title></svelte:head>

<h1>{t('directory')}</h1>

{#if data.directory.categories.length}
  <nav class="category-list" aria-label={t('directoryCategories')}>
    <a href="/directory" aria-current={!data.selected ? 'page' : undefined}>{t('directoryAll')}</a>
    {#each data.directory.categories as category (category)}
      <a href={`/directory?category=${encodeURIComponent(category)}`}
        aria-current={data.selected === category ? 'page' : undefined}>{categoryName(category)}</a>
    {/each}
  </nav>
{/if}

<div class="business-list">
  {#each data.directory.businesses as business (business.id)}
    {@const call = callLink(business.phone)}
    {@const whatsapp = whatsappLink(business.whatsapp, t('directoryWhatsappMessage'))}
    <article class="post-card">
      <div class="business-heading">
        <h2>{business.name_bn}</h2>
        {#if business.featured}<span class="featured">{t('directoryFeatured')}</span>{/if}
      </div>
      <p class="post-meta">{categoryName(business.category)}</p>
      {#if business.address_bn}<p>{business.address_bn}</p>{/if}
      <p>{business.area_bn}</p>
      {#if call || whatsapp}
        <div class="contact-actions">
          {#if call}<a class="secondary" href={call}>{t('directoryCall')}</a>{/if}
          {#if whatsapp}<a class="secondary" href={whatsapp} target="_blank" rel="noopener">{t('directoryWhatsapp')}</a>{/if}
        </div>
      {/if}
    </article>
  {:else}
    <p class="empty-state">{t('directoryEmpty')}</p>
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
