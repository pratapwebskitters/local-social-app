<script lang="ts">
  import { page } from '$app/state';
  import Privacy from '../../../privacy/+page.svelte';
  import Terms from '../../../terms/+page.svelte';
</script>

{#if page.params.document === 'privacy'}<Privacy />{:else}<Terms />{/if}
