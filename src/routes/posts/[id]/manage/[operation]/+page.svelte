<script lang="ts">
  import { page } from '$app/state';
  import PostCategoryField from '$lib/components/PostCategoryField.svelte';
  import PostTextFields from '$lib/components/PostTextFields.svelte';
  import { commentHref } from '$lib/data/comment-links';
  import { postImageUrl } from '$lib/data/posts';
  import { t } from '$lib/i18n';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  let locale = $derived(page.data.locale ?? 'en');
  let back = $derived(data.comment ? commentHref(data.id, { at: data.comment.id }, 'comment-' + data.comment.id) : `/posts/${data.id}`);
  let title = $derived(t(data.operation === 'edit'
    ? (data.comment ? 'editComment' : 'editPost')
    : (data.comment ? 'deleteComment' : 'deletePost'), locale));
</script>

<svelte:head><title>{title} · {t('appName', locale)}</title></svelte:head>
<h1>{title}</h1>
{#if data.operation === 'edit' && (data.hidden || data.expired)}
  <p class="form-error" role="status">{t(data.hidden ? 'hiddenEditBlocked'
    : data.comment ? 'commentEditExpired' : 'postEditExpired', locale)}</p>
  <a class="secondary" href={back}>{t('cancel', locale)}</a>
{:else}
  <form method="POST" class="form-card">
    {#if data.operation === 'delete'}
      <p>{t('deleteConfirmText', locale)}</p>
    {:else if data.post}
      <PostCategoryField {locale} category={data.post.category} />
      <PostTextFields {locale} title={data.post.title} body={data.post.body}
        titleMax={page.data.settings.post_title_max} bodyMax={page.data.settings.post_body_max} />
      {#each data.post.post_media as image}
        {#if image.kind === 'image' && image.object_path}
          <label class="existing-image">
            <img src={postImageUrl(image.object_path)} alt={t('postImage', locale)} width="56" height="56" />
            <span><input type="checkbox" name="remove_image" value={image.object_path} /> {t('removePhoto', locale)}</span>
          </label>
        {/if}
      {/each}
    {:else if data.comment}
      <label for="edit-comment">{t('writeComment', locale)}</label>
      <textarea id="edit-comment" name="body" rows="5" maxlength="10000" required value={data.comment.body}></textarea>
    {/if}
    {#if form?.issue}<p class="form-error" role="alert">{t(form.issue, locale)}</p>{/if}
    <button class="primary" type="submit">{t(data.operation === 'edit' ? 'saveEdit' : 'deleteContent', locale)}</button>
    <a class="secondary" href={back}>{t('cancel', locale)}</a>
  </form>
{/if}

<style>
  .form-card .existing-image { display: flex; align-items: center; gap: 0.75rem; min-height: 44px; }
  img { object-fit: cover; border-radius: 0.375rem; }
</style>
