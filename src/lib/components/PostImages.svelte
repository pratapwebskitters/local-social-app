<script lang="ts">
  import { postImageUrl } from '$lib/data/posts';
  import { t } from '$lib/i18n';

  let { images, compact = false }: { images: string[]; compact?: boolean } = $props();
</script>

{#if images.length}
  <div class="post-images" class:compact class:pair={images.length === 2}>
    {#each images as image (image)}
      <img src={postImageUrl(image)} alt={t('postImage')} loading="lazy" decoding="async" />
    {/each}
  </div>
{/if}

<style>
  .post-images { display: grid; gap: 0.375rem; }
  .post-images.pair { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  img { display: block; width: 100%; border-radius: 0.375rem; background: #edf4ef; }
  .compact img { aspect-ratio: 4 / 3; object-fit: cover; }
</style>
