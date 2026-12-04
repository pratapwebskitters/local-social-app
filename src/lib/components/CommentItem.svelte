<script lang="ts">
  import PublicAvatar from './PublicAvatar.svelte';
  import AuthorMenu from './AuthorMenu.svelte';
  import ReportButton from './ReportButton.svelte';
  import { commentHref } from '$lib/data/comment-links';
  import type { Comment, CommentThread } from '$lib/data/posts';
  import { t, type Locale } from '$lib/i18n';
  import { formatDate } from '$lib/i18n/format';
  import type { Snippet } from 'svelte';

  let { comment, postId, locale, signedIn, banned, repliesAllowed, controls }: {
    comment: Comment | CommentThread; postId: string; locale: Locale;
    signedIn: boolean; banned: boolean; repliesAllowed: boolean; controls?: Snippet;
  } = $props();
  let placeholder = $derived('placeholder' in comment ? comment.placeholder : null);
</script>

<article class="thread-comment" id={`comment-${comment.id}`}>
  {#if placeholder}
    <p class="post-meta">{t(placeholder === 'removed' ? 'commentRemoved' : 'commentDeletedMarker', locale)}</p>
  {:else}
    <div class="post-meta notice-byline">
      {#if comment.author_name}<PublicAvatar name={comment.author_name} />{/if}
      <strong>{comment.author_name}</strong>
      <time datetime={comment.created_at}>{formatDate(comment.created_at, locale)}</time>
      {#if comment.edited_at}<span>{t('edited', locale)}</span>{/if}
    </div>
    <p class="post-body">{#if comment.reply_to_name}<strong>{comment.reply_to_name}</strong>{': '}{/if}{comment.body}</p>
    {#if !banned}
      <div class="comment-actions">
        {#if repliesAllowed}<a class="secondary" href={commentHref(postId, { reply: comment.id })}>{t('reply', locale)}</a>{/if}
        {#if signedIn}
          {#if comment.ownedByMe}<AuthorMenu {postId} commentId={comment.id} {locale} />
          {:else}<ReportButton {locale} commentId={comment.id} />{/if}
        {/if}
      </div>
    {/if}
  {/if}
  {@render controls?.()}
</article>
