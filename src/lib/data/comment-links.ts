export function commentHref(id: string, query: Record<string, string | number | null | undefined> = {}, anchor = 'comment-box') {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) params.set(key, String(value));
  }
  return `/posts/${id}${params.size ? '?' + params : ''}#${anchor}`;
}

export function commentPage(value: string | null): number {
  return value && /^\d{1,9}$/.test(value) ? Math.max(1, Number(value)) : 1;
}
