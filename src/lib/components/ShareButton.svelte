<script lang="ts">
  import { t, type Locale } from '$lib/i18n';

  let { url, locale, title }: { url: string; locale: Locale; title: string } = $props();
  let shareText = $derived(t('shareText', locale).replace(/\{title\}|\{app\}/g,
    (key) => key === '{title}' ? title : t('appName', locale)));
</script>

<details data-share data-share-text={shareText} data-copied={t('linkCopied', locale)} data-shared={t('postShared', locale)}>
  <summary class="secondary" aria-label={t('sharePost', locale)}>{t('sharePost', locale)}</summary>
  <label>
    {t('copyLink', locale)}
    <input type="url" readonly value={url} data-share-url />
  </label>
</details>
<span class="share-status" data-share-status role="status"></span>

<style>
  summary { min-width: 44px; }
  summary::-webkit-details-marker { display: none; }
  label {
    position: absolute;
    z-index: 1;
    inset-inline: 0;
    display: grid;
    gap: 0.25rem;
    margin-top: 0.25rem;
    padding: 0.5rem;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 0.5rem;
  }
  details { position: static; }
  input { width: 100%; font: inherit; }
  .share-status:empty { display: none; }
</style>
