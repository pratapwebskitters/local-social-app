const feed = document.querySelector('[data-feed]');

if (feed) {
  const refresh = feed.querySelector('[data-feed-refresh]');
  const results = feed.querySelector('[data-feed-results]');
  const pager = feed.querySelector('[data-feed-pager]');
  const error = feed.querySelector('[data-feed-error]');
  let pending = false;
  let swipe;

  async function update(link, append) {
    if (pending) return;
    pending = true;
    error.hidden = true;
    feed.setAttribute('aria-busy', 'true');
    link.setAttribute('aria-disabled', 'true');
    const label = link.textContent;
    link.textContent = link.dataset.progress;

    try {
      const url = new URL(link.href);
      url.pathname = '/api/feed';
      const response = await fetch(url, { headers: { Accept: 'text/html' }, redirect: 'error' });
      if (!response.ok) throw new Error('Feed request failed');
      const fragment = new DOMParser().parseFromString(await response.text(), 'text/html');
      const page = fragment.querySelector('[data-feed-results]');
      const next = fragment.querySelector('[data-feed-pager]');
      if (!page || !next) throw new Error('Invalid feed response');

      if (append) {
        results.append(...page.querySelectorAll('article'));
      } else {
        results.replaceChildren(...page.children);
      }

      const restoreFocus = document.activeElement === link && append;
      pager.replaceChildren(...next.children);
      pager.hidden = next.hidden;
      if (restoreFocus) (pager.querySelector('a') ?? results.lastElementChild?.querySelector('a'))?.focus();
    } catch {
      error.hidden = false;
    } finally {
      link.textContent = label;
      link.removeAttribute('aria-disabled');
      feed.removeAttribute('aria-busy');
      pending = false;
    }
  }

  feed.addEventListener('click', (event) => {
    const link = event.target.closest('[data-feed-refresh], [data-feed-more]');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void update(link, link.hasAttribute('data-feed-more'));
  });

  window.addEventListener('touchstart', (event) => {
    swipe = window.scrollY <= 0 && event.touches.length === 1 ? event.touches[0] : undefined;
  }, { passive: true });

  window.addEventListener('touchend', (event) => {
    const touch = event.changedTouches[0];
    if (swipe && touch && touch.clientY - swipe.clientY >= 65 && Math.abs(touch.clientX - swipe.clientX) < 50) {
      void update(refresh, false);
    }
    swipe = undefined;
  }, { passive: true });

  window.addEventListener('touchcancel', () => { swipe = undefined; }, { passive: true });
}

const installButton = document.querySelector('[data-install-app]');
const installLink = document.querySelector('[data-install-link]');
if ((installButton || installLink) && /Android/i.test(navigator.userAgent)) {
  let installPrompt;
  const standalone = window.matchMedia('(display-mode: standalone)');

  function clearInstallPrompt() {
    installPrompt = undefined;
    if (installButton) installButton.hidden = true;
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    if (standalone.matches || typeof event.prompt !== 'function') return;
    event.preventDefault();
    installPrompt = event;
    if (installButton) installButton.hidden = false;
  });

  async function promptInstall(click) {
    if (!installPrompt || standalone.matches || click.button !== 0 ||
      click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return;
    click.preventDefault();
    const event = installPrompt;
    clearInstallPrompt();
    try {
      await event.prompt();
    } catch {
      if (installLink) window.location.assign(installLink.href);
    }
  }

  installButton?.addEventListener('click', promptInstall);
  installLink?.addEventListener('click', promptInstall);

  // Eligibility comes from the browser on every visit, including after an uninstall.
  window.addEventListener('appinstalled', clearInstallPrompt);
  standalone.addEventListener('change', () => {
    if (standalone.matches) clearInstallPrompt();
  });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js', { type: feed?.dataset.workerType ?? installButton?.dataset.workerType ?? 'classic' }).catch(() => {});
  }, { once: true });
}
