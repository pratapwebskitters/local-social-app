<script lang="ts">
  import { enhance } from '$app/forms';
  import { onDestroy, untrack } from 'svelte';
  import { defaultPostScope } from '$lib/data/locations';
  import { imageByteLimit, isPostCategory, postCategories } from '$lib/data/posts';
  import { t } from '$lib/i18n';
  import { loadImageModule } from '$lib/media/load-image-module';
  import { formatProgress } from '$lib/i18n/format';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  const draftId = untrack(() => data.draftId);
  let category = $state(untrack(() => data.category));
  let scope = $state(untrack(() => defaultPostScope(data.path, category)));
  let preparing = $state(false);
  let destroyed = false;
  let submitting = $state(false);
  let issue = $state<'photoLimit' | 'photoCompressionFailed' | 'photoUploadFailed' | 'photoToolsUnavailable' | 'postSaveFailed' | null>(null);

  type QueuedImage = {
    filename: string;
    blob: Blob;
    preview: string;
    progress: number;
    status: 'ready' | 'uploading' | 'uploaded' | 'failed';
  };
  let queue = $state<QueuedImage[]>([]);
  let retryFiles = $state<File[]>([]);
  let hasFailed = $derived(queue.some(({ status }) => status === 'failed'));

  async function addImages(selected: File[]) {
    if (!selected.length || preparing || submitting) return;
    retryFiles = [];
    const remaining = 2 - queue.length;
    issue = selected.length > remaining ? 'photoLimit' : null;
    if (remaining === 0) return;

    preparing = true;
    try {
      const { compressImage } = await loadImageModule('compress-image.js');
      for (const image of selected.slice(0, remaining)) {
        try {
          const blob = await compressImage(image, imageByteLimit);
          if (destroyed) break;
          const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
          queue.push({
            filename: `${crypto.randomUUID()}.${extension}`,
            blob, preview: URL.createObjectURL(blob), progress: 0, status: 'ready'
          });
        } catch {
          issue = 'photoCompressionFailed';
        }
      }
    } catch {
      retryFiles = selected.slice(0, remaining);
      issue = 'photoToolsUnavailable';
    } finally {
      preparing = false;
    }
  }

  function removeImage(filename: string) {
    const image = queue.find((image) => image.filename === filename);
    if (image) URL.revokeObjectURL(image.preview);
    queue = queue.filter((image) => image.filename !== filename);
    issue = null;
  }

  async function uploadImages(): Promise<boolean> {
    if (queue.every(({ status }) => status === 'uploaded')) return true;
    let uploadPostImage;
    try {
      ({ uploadPostImage } = await loadImageModule('upload-image.js'));
    } catch {
      issue = 'photoToolsUnavailable';
      return false;
    }
    for (const image of queue) {
      if (image.status === 'uploaded') continue;
      image.status = 'uploading';
      image.progress = 0;
      try {
        await uploadPostImage(image.filename, image.blob, (percent) => { image.progress = percent; });
        image.progress = 100;
        image.status = 'uploaded';
      } catch {
        image.status = 'failed';
      }
    }
    return queue.every(({ status }) => status === 'uploaded');
  }

  onDestroy(() => {
    destroyed = true;
    queue.forEach(({ preview }) => URL.revokeObjectURL(preview));
  });
</script>

<svelte:head><title>{t('newPost')} · {t('appName')}</title></svelte:head>

<h1>{t('newPost')}</h1>
{#if data.banned}
  <p class="empty-state" role="status">{t('accountBanned')}</p>
{:else}
<form class="form-card" method="POST" use:enhance={async ({ formData, cancel }) => {
  if (preparing || submitting) {
    cancel();
    return;
  }
  submitting = true;
  issue = null;
  if (!await uploadImages()) {
    issue ??= 'photoUploadFailed';
    submitting = false;
    cancel();
    return;
  }
  for (const image of queue) formData.append('image', image.filename);
  return async ({ result, update }) => {
    try {
      if (result.type === 'error') issue = 'postSaveFailed';
      else await update({ reset: false });
    } finally {
      submitting = false;
    }
  };
}}>
  <input type="hidden" name="draft_id" value={draftId} />
  <label for="post-category">{t('category')}</label>
  <select id="post-category" name="category" disabled={submitting} value={category} onchange={(event) => {
    const value = event.currentTarget.value;
    if (isPostCategory(value)) {
      category = value;
      scope = defaultPostScope(data.path, category);
    }
  }}>
    {#each postCategories as option (option)}<option value={option}>{t(option)}</option>{/each}
  </select>
  <label for="post-scope">{t('postScope')}</label>
  <select id="post-scope" name="scope" disabled={submitting} value={scope} onchange={(event) => { scope = event.currentTarget.value; }} required>
    {#each [...data.path].reverse() as area (area.id)}
      <option value={area.id}>{area.display_bn}</option>
    {/each}
  </select>
  <label for="post-title">{t('postTitleOptional')}</label>
  <input id="post-title" name="title" disabled={submitting} maxlength="160" />
  <label for="post-body">{t('postBody')}</label>
  <textarea id="post-body" name="body" disabled={submitting} rows="5" maxlength="10000" required></textarea>
  <label for="post-images">{t('postImages')}</label>
  <input id="post-images" type="file" accept="image/*" multiple
    disabled={preparing || submitting || queue.length === 2}
    onchange={(event) => {
      const files = [...(event.currentTarget.files ?? [])];
      event.currentTarget.value = '';
      void addImages(files);
    }} />
  {#if preparing}<p role="status">{t('photoPreparing')}</p>{/if}
  {#if retryFiles.length}
    <button type="button" class="secondary" disabled={preparing || submitting} onclick={() => { void addImages(retryFiles); }}>
      {t('retry')}
    </button>
    <button type="button" class="secondary" onclick={() => { retryFiles = []; issue = null; }}>
      {t('cancel')}
    </button>
  {/if}

  {#each queue as image (image.filename)}
    <div class="upload-row">
      <img src={image.preview} alt={t('postImage')} width="56" height="56" />
      <div aria-live="polite">
        {#if image.status === 'uploading'}
          <span>{t('photoUploading')} {formatProgress(image.progress)}</span>
          <progress aria-label={t('photoUploading')} max="100" value={image.progress}></progress>
        {:else if image.status === 'uploaded'}{t('photoUploaded')}
        {:else if image.status === 'failed'}{t('photoUploadFailed')}
        {:else}{t('photoReady')}{/if}
      </div>
      <button type="button" class="secondary" disabled={submitting} onclick={() => removeImage(image.filename)}>
        {t('removePhoto')}
      </button>
    </div>
  {/each}

  {#if issue || form?.issue}
    {@const message = issue ?? form?.issue}
    {#if message}<p class="form-error" role="alert">{t(message)}</p>{/if}
  {/if}
  <button class="primary" type="submit" disabled={preparing || submitting || retryFiles.length > 0}>
    {t(submitting ? 'publishingPost' : hasFailed ? 'retryPost' : 'publishPost')}
  </button>
</form>
{/if}

<style>
  .upload-row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 0.5rem; align-items: center; }
  .upload-row img { border-radius: 0.375rem; object-fit: cover; }
  progress { display: block; max-width: 100%; accent-color: var(--green); }
</style>
