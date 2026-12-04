<script lang="ts">
  import { postImageUrl } from '$lib/data/posts';
  import { t, type Locale } from '$lib/i18n';

  let { images, locale = 'en' }: { images: string[]; locale?: Locale } = $props();
</script>

{#if images.length}
  <div class="post-images">
    {#each images as image (image)}
      <img src={postImageUrl(image)} alt={t('postImage', locale)} width="1200" height="675" loading="lazy" decoding="async" />
    {/each}
  </div>
{/if}
