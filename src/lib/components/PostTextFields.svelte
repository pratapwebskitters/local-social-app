<script lang="ts">
  import { t, type Locale } from '$lib/i18n';

  let { locale, title = '', body = '', disabled = false, titleMax = 160, bodyMax = 10_000 }: {
    locale: Locale; title?: string | null; body?: string; disabled?: boolean; titleMax?: number; bodyMax?: number;
  } = $props();
</script>

<label for="post-title">{t('postTitleOptional', locale)}</label>
<input id="post-title" name="title" {disabled} maxlength={titleMax} value={title ?? ''} />
<label for="post-body">{t('postBody', locale)}</label>
<textarea id="post-body" name="body" {disabled} rows="5" maxlength={bodyMax} required value={body}></textarea>
