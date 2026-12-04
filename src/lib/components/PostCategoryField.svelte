<script lang="ts">
  import { postCategories, type PostCategory } from '$lib/data/posts';
  import { postCategoryLabels } from '$lib/i18n/labels';
  import { t, type Locale } from '$lib/i18n';

  let { locale, category, disabled = false, onchange }: {
    locale: Locale; category: PostCategory; disabled?: boolean; onchange?: (event: Event & { currentTarget: HTMLSelectElement }) => void;
  } = $props();
</script>

<label for="post-category">{t('category', locale)}</label>
<select id="post-category" name="category" {disabled} value={category} {onchange}>
  {#each postCategories as option (option)}<option value={option}>{t(postCategoryLabels[option], locale)}</option>{/each}
</select>
