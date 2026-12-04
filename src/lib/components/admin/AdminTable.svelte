<script lang="ts">
  import type { Snippet } from 'svelte';
  let { headings, label, children }: { headings: string[]; label: string; children: Snippet } = $props();
</script>

<!-- Keep table semantics when the narrow layout changes display to block. -->
<!-- svelte-ignore a11y_no_redundant_roles -->
<table class="admin-table" aria-label={label} role="table">
  <!-- svelte-ignore a11y_no_redundant_roles -->
  <thead role="rowgroup">
    <!-- svelte-ignore a11y_no_redundant_roles -->
    <tr role="row">{#each headings as heading}<th role="columnheader" scope="col">{heading}</th>{/each}</tr>
  </thead>
  <!-- svelte-ignore a11y_no_redundant_roles -->
  <tbody role="rowgroup">{@render children()}</tbody>
</table>
