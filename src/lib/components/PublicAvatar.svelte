<script lang="ts">
  let { name }: { name: string } = $props();
  let tone = $derived(Array.from(name).reduce((value, character) => (value * 31 + (character.codePointAt(0) ?? 0)) % 4, 0));
</script>

<span class="public-avatar" data-tone={tone} aria-hidden="true"></span>
