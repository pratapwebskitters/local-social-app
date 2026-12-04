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
    <article class="post-card business-card">
      <p class="directory-area">
        <span>{t(businessCategoryLabel(business.category), locale)}</span>
        <span>{locale === 'en' ? business.area_en || business.area_bn : business.area_bn}</span>
      </p>
      <h2>{locale === 'en' ? business.name_en || business.name_bn : business.name_bn}</h2>
      {#if business.address_bn}<p>{business.address_bn}</p>{/if}
      <div class="business-badges">
        {#if business.featured}<span class="business-featured">{t('directoryFeatured', locale)}</span>{/if}
        {#if business.verified_level !== undefined}
          <span class="business-verification" class:verified={business.verified_level > 0}>
            {#if business.verified_level > 0}
              <svg class="notice-icon" aria-hidden="true"><use href="#notice-check" /></svg>
            {/if}
            {t(verificationLabel(business.verified_level), locale)}
          </span>
        {/if}
      </div>
      <div class="contact-actions">
        {#if call}<a class="secondary contact-call" href={call}>{t('directoryCall', locale)}</a>{/if}
        {#if whatsapp}<a class="secondary contact-whatsapp" href={whatsapp} target="_blank" rel="noopener">{t('directoryWhatsapp', locale)}</a>{/if}
      </div>
    </article>
  {:else}
    <p class="empty-state">{t('directoryEmpty', locale)}</p>
  {/each}
</div>
