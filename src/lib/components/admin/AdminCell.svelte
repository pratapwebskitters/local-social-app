<script lang="ts">
  import type { Snippet } from 'svelte';
  let { label, children }: { label: string; children: Snippet } = $props();
</script>

<td role="cell"><span class="admin-cell-label" aria-hidden="true">{label}</span><div>{@render children()}</div></td>
