import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const feedScript = readFileSync(new URL('../static/feed.js', import.meta.url), 'utf8');

function visit({ android = true, installed = false } = {}) {
  const window = new EventTarget();
  const mode = Object.assign(new EventTarget(), { matches: installed });
  const button = Object.assign(new EventTarget(), { hidden: true });
  const feed = { querySelector: (selector) => selector === '[data-install-app]' ? button : null, addEventListener() {} };
  window.matchMedia = () => mode;
  runInNewContext(feedScript, {
    window, document: { querySelector: () => feed }, navigator: { userAgent: android ? 'Android' : 'Desktop' }
  });
  return { window, mode, button };
}

function eligible(window) {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  let prompts = 0;
  event.prompt = async () => { prompts++; return { outcome: 'dismissed' }; };
  window.dispatchEvent(event);
  return { event, prompts: () => prompts };
}

test('Android offers installation only when eligible, including on a later visit', () => {
  const { window, button } = visit();
  assert.equal(button.hidden, true);
  const first = eligible(window);
  assert.equal(first.event.defaultPrevented, true);
  assert.equal(button.hidden, false);
  assert.equal(first.prompts(), 0);
  button.dispatchEvent(new Event('click'));
  button.dispatchEvent(new Event('click'));
  assert.equal(first.prompts(), 1);
  assert.equal(button.hidden, true);

  window.dispatchEvent(new Event('appinstalled'));
  const reopened = visit();
  eligible(reopened.window);
  assert.equal(reopened.button.hidden, false);
  reopened.window.dispatchEvent(new Event('appinstalled'));
  assert.equal(reopened.button.hidden, true);
});

test('the install offer stays hidden in standalone mode and outside Android', () => {
  for (const options of [{ installed: true }, { android: false }]) {
    const { window, button } = visit(options);
    assert.equal(eligible(window).event.defaultPrevented, false);
    assert.equal(button.hidden, true);
  }
  const { window, mode, button } = visit();
  eligible(window);
  mode.matches = true;
  mode.dispatchEvent(new Event('change'));
  assert.equal(button.hidden, true);
});
