const counters = new Map();

function number(value, locale) {
  if (!counters.has(locale)) {
    counters.set(locale, new Intl.NumberFormat(locale === 'bn' ? 'bn-IN' : 'en-IN'));
  }
  return counters.get(locale).format(value);
}

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!form.matches('[data-feed-like]') || form.dataset.signedIn !== 'true') return;
  event.preventDefault();
  const button = form.querySelector('button');
  if (button.disabled) return;

  const payload = new FormData(form);
  const vote = form.elements.namedItem('vote');
  const count = button.querySelector('[data-like-count]');
  const alert = form.closest('article').querySelector('[data-like-error]');
  const previous = Number(count.dataset.likeCount);
  const liked = vote.value === 'yes';

  function update(value, pressed) {
    count.dataset.likeCount = String(value);
    count.textContent = number(value, document.documentElement.lang);
    button.setAttribute('aria-pressed', String(pressed));
    vote.value = pressed ? 'no' : 'yes';
  }

  alert.hidden = true;
  button.disabled = true;
  update(Math.max(0, previous + (liked ? 1 : -1)), liked);
  try {
    const response = await fetch(form.action, { method: 'POST', body: payload, headers: { Accept: 'application/json' } });
    if (response.status === 401) {
      const { signIn } = await response.json();
      location.assign(signIn);
      return;
    }
    if (response.status !== 204) throw new Error('Like failed');
  } catch {
    update(previous, !liked);
    alert.hidden = false;
  } finally {
    button.disabled = false;
  }
});

document.addEventListener('click', async (event) => {
  const summary = event.target.closest('[data-share] summary');
  if (!summary || (!navigator.share && !navigator.clipboard?.writeText)) return;
  event.preventDefault();
  const details = summary.parentElement;
  const input = details.querySelector('[data-share-url]');
  const status = details.nextElementSibling;
  if (details.dataset.pending) return;
  details.dataset.pending = 'true';
  status.textContent = '';
  try {
    if (navigator.share) {
      try {
        await navigator.share({ text: details.dataset.shareText, url: input.value });
        status.textContent = details.dataset.shared;
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    await navigator.clipboard.writeText(input.value);
    status.textContent = details.dataset.copied;
  } catch {
    details.open = true;
    input.focus();
    input.select();
  } finally {
    delete details.dataset.pending;
  }
});

document.addEventListener('click', (event) => {
  const link = event.target.closest('[data-delete-dialog]');
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const dialog = link.closest('details').querySelector('dialog');
  if (typeof dialog.showModal !== 'function') return;
  event.preventDefault();
  dialog.showModal();
}, { capture: true });
