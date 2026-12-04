<script lang="ts">
  import { t, type Locale } from '$lib/i18n';

  let { locale, title = '', body = '', disabled = false }: {
    locale: Locale; title?: string | null; body?: string; disabled?: boolean;
  } = $props();
</script>

<label for="post-title">{t('postTitleOptional', locale)}</label>
<input id="post-title" name="title" {disabled} maxlength="160" value={title ?? ''} />
<label for="post-body">{t('postBody', locale)}</label>
<textarea id="post-body" name="body" {disabled} rows="5" maxlength="10000" required value={body}></textarea>
