import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { backend, fixtureFetch, origin, routes } from './lib/bundle-fixtures.mjs';

const output = new URL('../.svelte-kit/output/', import.meta.url);
const client = new URL('client/', output);
const { Server } = await import(new URL('server/index.js', output));
const { manifest: serverManifest } = await import(new URL('server/manifest.js', output));
const server = new Server(serverManifest);
await server.init({ env: { PUBLIC_SITE_URL: origin, PUBLIC_SUPABASE_URL: backend, PUBLIC_SUPABASE_ANON_KEY: 'bundle-audit' } });
const manifest = JSON.parse(readFileSync(new URL('.vite/manifest.json', client), 'utf8'));
const byFile = new Map(Object.entries(manifest).map(([key, chunk]) => [chunk.file, key]));

function measure(html, path, prerendered) {
  const initial = new Map();

  function include(key) {
    const chunk = manifest[key];
    if (!chunk) throw new Error(`Missing client manifest entry: ${key}`);
    if (initial.has(chunk.file)) return;
    initial.set(chunk.file, { name: chunk.name ?? key, root: client });
    for (const dependency of chunk.imports ?? []) include(dependency);
  }

  function includeUrl(href) {
    const url = new URL(href, new URL(path, origin));
    if (url.origin !== origin) throw new Error(`Cannot measure external script: ${href}`);
    const file = url.pathname.slice(1);
    const key = byFile.get(file);
    if (key) include(key);
    else if (file === 'feed.js' || file === 'post-actions.js') initial.set(file, { name: file === 'feed.js' ? 'Feed interactions' : 'Post actions', root: new URL('../static/', import.meta.url) });
    else throw new Error(`Missing manifest entry for ${href}`);
  }

  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    if (/\brel=["']modulepreload["']/i.test(tag)) {
      includeUrl(tag.match(/\bhref=["']([^"']+)["']/i)[1]);
    }
  }

  let inlineBytes = 0;
  let foundHydration = false;
  for (const [, attributes, source] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src = attributes.match(/\bsrc=["']([^"']+)["']/i)?.[1];
    if (src) includeUrl(src);
    if (/\btype=["']application\/[^"']+["']/i.test(attributes)) continue;
    if (source.trim()) inlineBytes += gzipSync(source).length;

    for (const [, href] of source.matchAll(/\bimport\(\s*["']([^"']+\.js)["']\s*\)/g)) {
      includeUrl(href);
    }
    const ids = source.match(/\bnode_ids:\s*\[([\d,\s]+)\]/)?.[1];
    if (!ids) continue;
    foundHydration = true;
    for (const id of ids.split(',').map((part) => part.trim()).filter(Boolean)) {
      const key = Object.keys(manifest).find((entry) => manifest[entry].name === `nodes/${id}`);
      include(key);
    }
  }

  if (!prerendered && !foundHydration && !initial.has('feed.js')) {
    throw new Error(`Could not identify the initial JavaScript for ${path}`);
  }

  const breakdown = [...initial].map(([file, { name, root }]) => ({
    name, file, bytes: gzipSync(readFileSync(new URL(file, root))).length
  }));
  if (inlineBytes) breakdown.push({ name: 'Inline scripts', file: '—', bytes: inlineBytes });
  breakdown.sort((a, b) => b.bytes - a.bytes);
  const total = breakdown.reduce((bytes, item) => bytes + item.bytes, 0);

  return { total, breakdown };
}

const results = [];
const fetch = globalThis.fetch;
const random = Math.random;
const randomUUID = crypto.randomUUID;
try {
  globalThis.fetch = fixtureFetch;
  Math.random = () => 0;
  crypto.randomUUID = () => '10000000-0000-4000-8000-000000000000';
  for (const { label, path, cookie, budget, staticHtml, status = 200 } of routes) {
    const measurements = [];
    for (const locale of ['en', 'bn']) {
      const cookies = [cookie && `egra-access=${cookie}`, locale === 'bn' && 'egra-language=bn'].filter(Boolean);
      const response = await server.respond(new Request(new URL(path, origin), {
        headers: { cookie: cookies.join('; ') }
      }), { getClientAddress: () => '127.0.0.1' });
      if (response.status !== status) throw new Error(`Could not render ${label} (${locale}): HTTP ${response.status}`);
      const html = await response.text();
      const documentLocale = path.startsWith('/admin') ? 'en' : locale;
      if (!html.includes(`<html lang="${documentLocale}">`)) throw new Error(`Wrong document language for ${path} (${locale})`);
      measurements.push(measure(html, path, staticHtml));
    }
    const largest = measurements.reduce((max, current) => current.total > max.total ? current : max);
    results.push({ label, path, budget, ...largest });
  }
} finally {
  globalThis.fetch = fetch;
  Math.random = random;
  crypto.randomUUID = randomUUID;
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ routes: results }, null, 2));
} else {
  for (const { label, path, total, budget, breakdown } of results) {
    console.log(`
${label} (${path}): ${(total / 1000).toFixed(2)} kB gzipped / ${budget / 1000} kB ${total > budget ? 'FAIL' : 'PASS'}`);
    for (const { name, file, bytes } of breakdown) console.log(`  ${bytes}	${name}	${file}`);
  }
}
if (results.some(({ total, budget }) => total > budget)) process.exitCode = 1;
