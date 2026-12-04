<script lang="ts">
  import { page } from '$app/state';
  import { enhance } from '$app/forms';
  import { asset } from '$app/paths';
  import { onMount } from 'svelte';
  import LocationPicker from '$lib/components/LocationPicker.svelte';
  import { loadLocationTree, type Location } from '$lib/data/locations';
  import { t } from '$lib/i18n';
  import { validatePublicName } from '$lib/text/names';
  import { suggestName } from '$lib/text/suggestions';
  import type { PageProps } from './$types';

  let locale = $derived(page.data.locale ?? 'en');
  let { data, form }: PageProps = $props();
  let publicName = $state('');
  let suggestion = $state('');
  let locations = $state<Location[]>([]);
  let loadStatus = $state<'loading' | 'ready' | 'error'>('loading');
  let pending = $state(false);
  let editedName = $state(false);
  let activeSuggestion = $derived(suggestion || data.suggestion);
  let name = $derived(validatePublicName(publicName));
  let consentParagraphs = $derived(t('consentNotice', locale).split(/(?<=[।.]) (?=\S)/));

  async function loadLocations() {
    loadStatus = 'loading';
    try {
      const tree = await loadLocationTree(fetch, asset('/locations.v2.json'));
      const changed = new Map(data.changed.map(row => [row.id, row]));
      locations = tree.locations.map(location => ({ ...location, ...changed.get(location.id) }));
      loadStatus = 'ready';
    } catch {
      loadStatus = 'error';
    }
  }

  onMount(() => { void loadLocations(); });
</script>

<svelte:head><title>{t('onboarding', locale)} · {t('appName', locale)}</title></svelte:head>

<h1>{t('onboarding', locale)}</h1>
<form
  method="POST" novalidate
  class="form-card onboarding-form"
  use:enhance={({ cancel }) => {
    editedName = true;
    if (!name.valid || pending) {
      cancel();
      return;
    }

    pending = true;
    return async ({ update }) => {
      try {
        await update({ reset: false });
      } finally {
        pending = false;
      }
    };
  }}
>
  <fieldset class="onboarding-step">
    <legend id="public-name-heading">{t('publicName', locale)}</legend>
    <div class="onboarding-fields">
      <input name="display_name" bind:value={publicName} onblur={() => { editedName = true; }}
        aria-labelledby="public-name-heading" aria-describedby="name-help" aria-invalid={editedName && !name.valid}
        autocomplete="off" required />
      <p id="name-help" class="form-note">{t('nameHelp', locale)}</p>
      {#if editedName && !name.valid}
        <p class="form-error" role="alert">{t(name.error, locale)}</p>
      {/if}
      <div class="suggestions">
        <span>{t('suggestedName', locale)}</span>
        <button
          type="button"
          class="secondary"
          onclick={() => { publicName = activeSuggestion; editedName = true; }}
        >{activeSuggestion}</button>
        <button type="button" class="secondary" onclick={() => { suggestion = suggestName(locale, activeSuggestion); }}>
          {t('anotherName', locale)}
        </button>
      </div>
    </div>
  </fieldset>

  {#if loadStatus === 'ready'}
    <LocationPicker {locale} {locations} />
  {:else}
    <fieldset class="onboarding-step">
      <legend>{t('location', locale)}</legend>
      <div class="onboarding-fields">
        {#if loadStatus === 'loading'}
          <p role="status" class="notice-status">{t('locationsLoading', locale)}</p>
        {:else}
          <p role="alert" class="notice-status notice-status-error">{t('locationsFailed', locale)}</p>
          <button class="secondary" type="button" onclick={loadLocations}>{t('retry', locale)}</button>
        {/if}
      </div>
    </fieldset>
  {/if}

  <fieldset class="onboarding-step">
    <legend>{t('consentHeading', locale)}</legend>
    <div class="onboarding-fields">
      <div id="consent-notice" class="consent-notice">
        {#each consentParagraphs as sentence, index}
          <p>{sentence}{#if index === consentParagraphs.length - 1}
            {' '}<a href="/grievance">{t('consentGrievance', locale)}</a>{/if}</p>
        {/each}
      </div>
      <div class="consent">
        <label class="consent-target">
          <input name="consent" type="checkbox" value="yes" aria-labelledby="consent-copy" aria-describedby="consent-notice" required />
        </label>
        <span id="consent-copy">
          {t('consentIntro', locale)}
          <a href="/privacy" target="_blank" rel="noopener">{t('privacy', locale)}</a>
          {t('consentAnd', locale)}
          <a href="/terms" target="_blank" rel="noopener">{t('terms', locale)}</a>
          {t('consentEnd', locale)}
        </span>
      </div>
    </div>
  </fieldset>

  {#if form?.issue}
    <p role="alert" class="form-error">{t(form.issue, locale)}</p>
  {/if}

  <button class="primary" type="submit" disabled={loadStatus !== 'ready' || pending}>
    {t(pending ? 'savingProfile' : 'saveProfile', locale)}
  </button>
</form>
