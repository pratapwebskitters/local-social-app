<script lang="ts">
  import type { PostCategory } from '$lib/data/posts';
  import { postCategoryLabels } from '$lib/i18n/labels';
  import { t, type Locale } from '$lib/i18n';

  let { category, locale }: { category: PostCategory; locale: Locale } = $props();
</script>

<span class="notice-category" data-category={category}>
  {#if category === 'alerts'}<svg class="notice-icon" aria-hidden="true"><use href="#notice-alert" /></svg>{/if}
  {t(postCategoryLabels[category], locale)}
</span>
