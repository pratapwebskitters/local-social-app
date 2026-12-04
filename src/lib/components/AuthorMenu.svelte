<script lang="ts">
  import { t, type Locale } from '$lib/i18n';

  let { postId, commentId, locale }: { postId: string; commentId?: string; locale: Locale } = $props();
  let query = $derived(commentId ? `?comment=${commentId}` : '');
  let remove = $derived(`/posts/${postId}/manage/delete${query}`);
  let titleId = $derived('delete-title-' + (commentId ?? postId));
</script>

<details class="author-menu">
  <summary class="secondary" aria-label={t('contentActions', locale)}>…</summary>
  <div class="author-links">
    <a class="secondary" href={`/posts/${postId}/manage/edit${query}`}>{t('editContent', locale)}</a>
    <a class="secondary" href={remove} data-delete-dialog>{t('deleteContent', locale)}</a>
  </div>
  <dialog aria-labelledby={titleId}>
    <h2 id={titleId}>{t(commentId ? 'deleteComment' : 'deletePost', locale)}</h2>
    <p>{t('deleteConfirmText', locale)}</p>
    <div class="author-links">
      <form method="dialog"><button class="secondary">{t('cancel', locale)}</button></form>
      <form method="POST" action={remove}><button class="primary" type="submit">{t('deleteContent', locale)}</button></form>
    </div>
  </dialog>
</details>

<style>
  summary { min-width: 44px; }
  summary::-webkit-details-marker { display: none; }
  .author-links { display: flex; flex-wrap: wrap; gap: 0.375rem; margin-top: 0.375rem; }
  .author-links :is(a, button) { min-width: 44px; }
  dialog { max-width: min(24rem, calc(100% - 2rem)); border: 1px solid var(--border); border-radius: 0.75rem; }
  dialog::backdrop { background: rgb(0 0 0 / 35%); }
</style>
