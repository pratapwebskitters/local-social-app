<script lang="ts">
  import { page } from '$app/state';
  import LegalPage from '$lib/components/LegalPage.svelte';
  let document: 'privacy' | 'terms' | 'grievance' = $derived(page.params.document === 'privacy' ? 'privacy' : page.params.document === 'grievance' ? 'grievance' : 'terms');
</script>

<LegalPage {document} />
