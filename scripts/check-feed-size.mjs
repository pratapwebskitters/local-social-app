import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const limit = 50_000;
const output = new URL('../.svelte-kit/output/', import.meta.url);
const client = new URL('client/', output);
// Render the production SSR feed with a fresh, signed-out request.
const { Server } = await import(new URL('server/index.js', output));
const { manifest: serverManifest } = await import(new URL('server/manifest.js', output));
const server = new Server(serverManifest);
await server.init({ env: {} });
const response = await server.respond(new Request('https://egra.invalid/'), {
  getClientAddress: () => '127.0.0.1'
});
if (!response.ok) throw new Error(`Could not render the feed: HTTP ${response.status}`);
const html = await response.text();
const manifest = JSON.parse(readFileSync(new URL('.vite/manifest.json', client), 'utf8'));
const byFile = new Map(Object.entries(manifest).map(([key, chunk]) => [chunk.file, key]));
const origin = 'https://egra.invalid';
const initial = new Set();

function include(key) {
  const chunk = manifest[key];
  if (!chunk) throw new Error(`Missing client manifest entry: ${key}`);
  if (initial.has(chunk.file)) return;
  initial.add(chunk.file);
  for (const dependency of chunk.imports ?? []) include(dependency);
}

function includeUrl(href) {
  const url = new URL(href, origin);
  if (url.origin !== origin) throw new Error(`Cannot measure external script: ${href}`);
  include(byFile.get(url.pathname.slice(1)));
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

if (!foundHydration || initial.size === 0) {
  throw new Error('Could not identify the feed hydration files in the production build.');
}

const total = [...initial].reduce(
  (bytes, file) => bytes + gzipSync(readFileSync(new URL(file, client))).length,
  inlineBytes
);

console.log(`Feed initial JS: ${(total / 1000).toFixed(2)} kB gzipped across ${initial.size} files plus inline JS (50 kB limit).`);
if (total > limit) process.exitCode = 1;
