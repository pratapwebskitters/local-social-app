<script lang="ts">
  import { page } from '$app/state';
  import { enhance } from '$app/forms';
  import { onDestroy, untrack } from 'svelte';
  import { defaultPostScope } from '$lib/data/locations';
  import { previewByteLimit, sharePreviewFilename, isPostCategory } from '$lib/data/posts';
  import PostCategoryField from '$lib/components/PostCategoryField.svelte';
  import PostTextFields from '$lib/components/PostTextFields.svelte';
  import { t } from '$lib/i18n';
  import { loadImageModule } from '$lib/media/load-image-module';
  import { formatNumber, formatProgress } from '$lib/i18n/format';
  import type { PageProps } from './$types';

  let locale = $derived(page.data.locale ?? 'en');
  let { data, form }: PageProps = $props();
  const draftId = untrack(() => data.draftId);
  let category = $state(untrack(() => data.category));
  let scope = $state(untrack(() => defaultPostScope(data.path, category)));
  let preparing = $state(false);
  let destroyed = false;
  let submitting = $state(false);
  let issue = $state<'photoLimit' | 'photoCompressionFailed' | 'photoUploadFailed' | 'photoToolsUnavailable' | 'postSaveFailed' | 'postTextInvalid' | null>(null);

  type QueuedImage = {
    filename: string;
    blob: Blob;
    source: File;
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
    const remaining = data.settings.max_images_per_post - queue.length;
    issue = selected.length > remaining ? 'photoLimit' : null;
    if (remaining === 0) return;

    preparing = true;
    try {
      const { compressImage } = await loadImageModule('compress-image.js');
      for (const image of selected.slice(0, remaining)) {
        try {
          const blob = await compressImage(image, data.settings.max_image_kb * 1024);
          if (destroyed) break;
          const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
          queue.push({
            filename: `${crypto.randomUUID()}.${extension}`,
            blob, source: image, preview: URL.createObjectURL(blob), progress: 0, status: 'ready'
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

  async function uploadSharePreview(first: QueuedImage): Promise<string | null> {
    const filename = sharePreviewFilename(first.filename);
    try {
      const { compressPreview } = await loadImageModule('compress-image.js');
      const preview = await compressPreview(first.source, previewByteLimit);
      const { uploadPostImage } = await loadImageModule('upload-image.js');
      await uploadPostImage(filename, preview, () => {}, 30_000);
      return filename;
    } catch {
      // The social preview is optional. The original photos can still be published.
      return null;
    }
  }

  onDestroy(() => {
    destroyed = true;
    queue.forEach(({ preview }) => URL.revokeObjectURL(preview));
  });
</script>

<svelte:head><title>{t('newPost', locale)} · {t('appName', locale)}</title></svelte:head>

<h1>{t('newPost', locale)}</h1>
{#if data.banned}
  <p class="empty-state" role="status">{t('accountBanned', locale)}</p>
{:else}
<form class="form-card" method="POST" novalidate use:enhance={async ({ formData, cancel }) => {
  if (preparing || submitting) {
    cancel();
    return;
  }
  const body = String(formData.get('body') ?? '').trim();
  if (!body) {
    issue = 'postTextInvalid';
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
  const preview = queue[0] ? await uploadSharePreview(queue[0]) : null;
  if (preview) formData.set('preview_image', preview);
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
  <PostCategoryField {locale} {category} disabled={submitting} onchange={(event) => {
    const value = event.currentTarget.value;
    if (isPostCategory(value)) {
      category = value;
      scope = defaultPostScope(data.path, category);
    }
  }} />
  <label for="post-scope">{t('postScope', locale)}</label>
  <select id="post-scope" name="scope" disabled={submitting} value={scope} onchange={(event) => { scope = event.currentTarget.value; }} required>
    {#each [...data.path].reverse() as area (area.id)}
      <option value={area.id}>{locale === 'bn' ? area.display_bn : area.display_en}</option>
    {/each}
  </select>
  <PostTextFields {locale} disabled={submitting} titleMax={data.settings.post_title_max} bodyMax={data.settings.post_body_max} />
  <p id="post-images-help" class="form-note">{t('configuredImageHelp', locale).replace('{count}', formatNumber(data.settings.max_images_per_post, locale)).replace('{size}', formatNumber(data.settings.max_image_kb, locale))}</p>
  <input id="post-images" class="file-input" aria-describedby="post-images-help" type="file" accept="image/*" multiple
    disabled={preparing || submitting || queue.length >= data.settings.max_images_per_post}
    onchange={(event) => {
      const files = [...(event.currentTarget.files ?? [])];
      event.currentTarget.value = '';
      void addImages(files);
    }} />
  <label for="post-images" class="secondary file-label">{t('chooseImages', locale)}</label>
  {#if preparing}<p role="status">{t('photoPreparing', locale)}</p>{/if}
  {#if retryFiles.length}
    <button type="button" class="secondary" disabled={preparing || submitting} onclick={() => { void addImages(retryFiles); }}>
      {t('retry', locale)}
    </button>
    <button type="button" class="secondary" onclick={() => { retryFiles = []; issue = null; }}>
      {t('cancel', locale)}
    </button>
  {/if}

  {#each queue as image (image.filename)}
    <div class="upload-row">
      <img src={image.preview} alt={t('postImage', locale)} width="56" height="56" />
      <div aria-live="polite">
        {#if image.status === 'uploading'}
          <span>{t('photoUploading', locale)} {formatProgress(image.progress, locale)}</span>
          <progress aria-label={t('photoUploading', locale)} max="100" value={image.progress}></progress>
        {:else if image.status === 'uploaded'}{t('photoUploaded', locale)}
        {:else if image.status === 'failed'}{t('photoUploadFailed', locale)}
        {:else}{t('photoReady', locale)}{/if}
      </div>
      <button type="button" class="secondary" disabled={submitting} onclick={() => removeImage(image.filename)}>
        {t('removePhoto', locale)}
      </button>
    </div>
  {/each}

  {#if issue || form?.issue}
    {@const message = issue ?? form?.issue}
    {#if message}<p class="form-error" role="alert">{t(message, locale)}</p>{/if}
  {/if}
  <button class="primary" type="submit" disabled={preparing || submitting || retryFiles.length > 0}>
    {t(submitting ? 'publishingPost' : hasFailed ? 'retryPost' : 'publishPost', locale)}
  </button>
</form>
{/if}

<style>
  .file-input { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; padding: 0; }
  .form-card .file-label { display: inline-flex; justify-self: start; }
  .file-input:focus-visible + .file-label { outline: 2px solid var(--green); outline-offset: 2px; }
  .file-input:disabled + .file-label { opacity: 0.65; cursor: default; }
  .upload-row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 0.5rem; align-items: center; }
  .upload-row img { border-radius: 0.375rem; object-fit: cover; }
  progress { display: block; max-width: 100%; accent-color: var(--green); }
</style>
