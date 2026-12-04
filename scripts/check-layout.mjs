import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
const { chromium } = await import(process.env.EGRA_PLAYWRIGHT_MODULE || 'playwright-core');
const root = new URL('../', import.meta.url);
const out = process.env.EGRA_LAYOUT_OUTPUT;
const screenshot = async (page, name) => {
  if (out) await page.screenshot({ path: out + '/' + name + '.png', fullPage: true });
};
if (out) await mkdir(out,{recursive:true});
const { Server }=await import(new URL('.svelte-kit/output/server/index.js',root));
const { manifest }=await import(new URL('.svelte-kit/output/server/manifest.js',root));
const { backend, fixtureFetch, routes }=await import(new URL('scripts/lib/bundle-fixtures.mjs',root));
let origin;
const app=new Server(manifest);
await app.init({env:{PUBLIC_SITE_URL:'https://fixture.invalid',PUBLIC_SUPABASE_URL:backend,PUBLIC_SUPABASE_ANON_KEY:'fixture'}});
globalThis.fetch=async input=>{
  const pathname = new URL(input.url).pathname;
  if (pathname === '/rest/v1/rpc/app_public_settings' && process.env.EGRA_LAYOUT_SIGNUPS_PAUSED === '1') {
    return Response.json({ signups_open: false });
  }
  if (pathname === '/rest/v1/rpc/list_feed') {
    const result = await (await fixtureFetch(input)).json();
    const { item } = result[0];
    return Response.json(['alerts', 'news', 'ask', 'events'].map((category, index) => ({
      scope_rank: 0, item: { ...item, category, id: item.id.slice(0, -1) + index,
        ...(index === 0 ? { title: 'Market road update', images: ['audit/notice.jpg'] } : {}) }
    })));
  }
  if (pathname === '/rest/v1/posts') {
    const result = await (await fixtureFetch(input)).json();
    result[0].post_media = [{ kind: 'image', object_path: 'audit/notice.jpg', image_slot: 1 }];
    result[0].category = 'alerts';
    return Response.json(result);
  }
  return fixtureFetch(input);
};
const extensions={css:'text/css',js:'application/javascript',woff2:'font/woff2',json:'application/json',png:'image/png',jpg:'image/jpeg'};
const http=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,origin);
  if (url.pathname==='/favicon.ico') {res.writeHead(404).end();return;}
  const ext=url.pathname.split('.').at(-1);
  if (url.pathname === '/media/audit/notice.jpg') {
    res.writeHead(200, {'content-type':'image/jpeg'}).end(await readFile(new URL('static/share-card.jpg', root)));
    return;
  }
  if(extensions[ext]){
   for(const relative of ['.svelte-kit/output/client','.svelte-kit/cloudflare','static']){
    try{const file=await readFile(new URL(relative+url.pathname,root));res.writeHead(200,{'content-type':extensions[ext]}).end(file);return;}catch(e){if(e.code!=='ENOENT')throw e;}
   }
  }
  if (/^\/offline\/(en|bn)(?:\/(privacy|terms|grievance))?$/.test(url.pathname)) {
    const file = await readFile(new URL('.svelte-kit/output/prerendered/pages' + url.pathname + '.html', root));
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(file);
    return;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const rr = await app.respond(new Request(url, {
    headers: req.headers, method: req.method, body: chunks.length ? Buffer.concat(chunks) : undefined
  }), { getClientAddress: () => '127.0.0.1' });
  res.writeHead(rr.status,Object.fromEntries(rr.headers));res.end(Buffer.from(await rr.arrayBuffer()));
 }catch(e){res.writeHead(500).end(String(e));}
});
await new Promise(resolve => http.listen(0, '127.0.0.1', resolve));
origin = 'http://127.0.0.1:' + http.address().port;
const browser = await chromium.launch({ executablePath: process.env.EGRA_CHROMIUM, headless: true });
const stylesheetSizes=new Map(), notes=[];
try {
 for(const width of [360,1280])for(const lang of ['en','bn']){
  const context=await browser.newContext({viewport:{width,height:width===360?780:900},serviceWorkers:'block'});
  const page=await context.newPage();
  page.setDefaultTimeout(12_000);
  for(const route of routes){
   const fileNames=new Set(),fonts=new Set();
   const onRequest=request=>{const path=new URL(request.url()).pathname;if(path.endsWith('.css'))fileNames.add(path);if(path.endsWith('.woff2'))fonts.add(path);};
   page.on('request',onRequest);
   await context.clearCookies();
   await context.addCookies([{name:'egra-language',value:lang,url:origin},...(route.cookie?[{name:'egra-access',value:route.cookie,url:origin}]:[])]);
   const response=await page.goto(origin+route.path,{waitUntil:'load'});
   page.off('request',onRequest);
   const css=await Promise.all([...fileNames].map(async pathname=>{
     const bytes=gzipSync(await readFile(new URL('.svelte-kit/output/client'+pathname,root))).length;
     stylesheetSizes.set(pathname,bytes);return bytes;
   }));
   const name=route.label.toLowerCase().replaceAll(' ','-');
   if (!name.startsWith('admin-') || lang === 'en') await screenshot(page, `${width}-${lang}-${name}`);
   const dom=await page.evaluate(()=>({lang:document.documentElement.lang,scrollWidth:document.documentElement.scrollWidth,title:document.querySelector('h1')?.textContent}));
   assert.equal(response.status(), route.status ?? 200, route.path);
   const adminRoute = route.path.startsWith('/admin');
   assert.equal(dom.lang, adminRoute ? 'en' : lang, route.path);
   if (adminRoute) {
     assert.equal(fonts.size, 0, 'The English console must use system fonts');
     assert.equal(await page.locator('.language-switch').count(), 0);
     if (width === 360) {
       assert.equal(await page.locator('.admin-mobile-menu').isVisible(), true);
       await page.locator('.admin-mobile-menu summary').click();
       await assertWidth(page, width, 'open mobile menu ' + route.path);
     } else {
       assert.equal(await page.locator('.admin-sidebar').isVisible(), true);
     }
     if (/\/admin\/(posts|reports|comments|users|businesses|locations|logs)$/.test(route.path)) {
       const table = page.locator('.admin-table');
       assert.ok(await table.getByRole('row').count() >= 2, route.path);
       assert.equal(await table.locator('.admin-cell-label').first().isVisible(), width === 360);
       assert.match(await table.innerText(), /[\u0980-\u09ff]/, 'Bengali content is preserved');
       for (const disclosure of await table.locator('summary').all()) {
         const bounds = await disclosure.boundingBox();
         if (bounds) assert.ok(bounds.width >= 44 && bounds.height >= 44, route.path + ' summary target');
       }
       if (width === 360 && await table.locator('details').count()) {
         const disclosure = table.locator('details summary').first();
         await disclosure.focus();
         await disclosure.press('Enter');
         await assertWidth(page, width, 'expanded admin row ' + route.path);
         assert.equal(await table.locator('details').first().getAttribute('open'), '');
       }
     }
   }
   assert.ok(dom.scrollWidth <= width, `${route.path} ${lang} scrollWidth ${dom.scrollWidth} > ${width}`);
   if (lang === 'en') assert.equal(fonts.size, 0, `English downloaded Bengali font on ${route.path}`);
   if (route.cookie) {
     const signOut = page.locator('form[action="/auth/sign-out"] button');
     await signOut.waitFor();
     assert.equal(await signOut.count(), 1, route.path + ' has duplicate sign-out controls');
   }
   if (route.path === '/') {
     assert.equal(await page.locator('.notice-card .notice-category').count(), 4);
     assert.equal(await page.locator('.category-tabs a svg').count(), 4);
     assert.equal(await page.locator('.pulse-composer').getAttribute('href'), '/sign-in');
     const urgent = page.locator('.notice-card[data-category="alerts"]');
     assert.equal(await urgent.locator('use[href="#notice-alert"]').count(), 1);
     assert.equal(await urgent.evaluate(el => getComputedStyle(el).borderInlineStartWidth), '7px');
     const photo = await urgent.locator('img').boundingBox();
     assert.ok(Math.abs(photo.width / photo.height - 16 / 9) < 0.02);
   }
   notes.push({width,lang,name,code:response.status(),css:css.reduce((a,b)=>a+b,0),fonts:[...fonts],...dom});
  }
  await checkPublicStates(context, page, width, lang);
  if (width === 360) await checkNarrowStates(context, page, lang);
  await context.close();
  const noJS=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:width===360?780:900}});
  await noJS.addCookies([{name:'egra-language',value:lang,url:origin}]);
  const noPage=await noJS.newPage();
  await noPage.goto(origin+'/?category=news',{waitUntil:'load'});
  await screenshot(noPage, `${width}-${lang}-feed-js-off`);
  await noPage.locator('.category-tabs a[aria-current]').click();
  assert.equal(new URL(noPage.url()).search, '');
  await assertWidth(noPage, width, 'feed without JavaScript');
  await noPage.locator('[data-install-link]').click();
  assert.equal(new URL(noPage.url()).pathname, '/install');
  assert.equal(await noPage.locator('html').getAttribute('lang'), lang);
  assert.equal(await noPage.locator('.entry-sheet ol li').count(), 3);
  await assertWidth(noPage, width, 'install instructions without JavaScript');
  await noPage.goto(origin + '/privacy');
  await noPage.locator('.language-switch').click();
  assert.equal(new URL(noPage.url()).pathname, '/privacy');
  assert.equal(await noPage.locator('html').getAttribute('lang'), lang === 'en' ? 'bn' : 'en');
  await noJS.close();
 }
 const totalCSS = [...stylesheetSizes.values()].reduce((total, bytes) => total + bytes, 0);
 assert.ok(totalCSS <= 20_000, `Initial CSS exceeds 20 kB gzipped: ${totalCSS}`);
 const fontChecks = await checkBengaliFont();
 await checkPhaseThreeFontFallback();
 await checkOfflineRetry();
 if (out) await writeFile(out + '/measurements.json', JSON.stringify({notes,stylesheets:[...stylesheetSizes],fontChecks},null,2));
 console.log('Layout and initial CSS checks passed:',notes.length);
}finally{await browser.close();http.close();}

async function assertWidth(page, width, state) {
  const measured = await page.locator('html').evaluate(root => root.scrollWidth);
  assert.ok(measured <= width, `${state}: document scrolls to ${measured}px at ${width}px`);
}

async function atDefaultTextSize(page, check) {
  const style = await page.addStyleTag({ content: 'html { font-size: 16px }' });
  try {
    await check();
  } finally {
    await style.evaluate(element => element.remove());
  }
}

async function checkNarrowStates(context, page, lang) {
  await context.addCookies([{ name: 'egra-access', value: 'member', url: origin }]);
  await page.goto(origin + '/posts/new');
  await page.addStyleTag({ content: 'html { font-size: 32px }' });
  await assertWidth(page, 360, lang + ' composer at 200% text size');
  await page.setViewportSize({width:360,height:420});
  await page.locator('#post-body').fill('Layout fixture');
  assert.equal(await page.locator('.app-dock').evaluate(el=>getComputedStyle(el).position), 'static');
  await assertWidth(page, 360, lang + ' composer with short keyboard viewport');
  await page.setViewportSize({width:360,height:780});
  let failUpload;
  const waitForUploadFailure = new Promise(resolve => { failUpload = resolve; });
  await page.route('**/api/post-images/*', async route => {
    await waitForUploadFailure;
    await route.fulfill({ status: 502, contentType: 'application/json', body: '{}' });
  });
  try {
    await page.locator('#post-images').setInputFiles(new URL('static/share-card.jpg', root).pathname);
    await page.locator('.upload-row').waitFor();
    const publish = page.locator('form.post-composer button[type=submit]');
    await publish.scrollIntoViewIfNeeded();
    await publish.focus();
    await publish.press('Enter');
    await page.locator('.upload-row progress').waitFor();
    await assertWidth(page, 360, lang + ' upload progress at 200% text size');
    await atDefaultTextSize(page, () => assertWidth(page, 360, lang + ' upload progress at 16px'));
    await screenshot(page, `360-${lang}-upload-progress-200`);
  } finally {
    failUpload();
  }
  await page.locator('.post-composer .form-error').waitFor();
  await assertWidth(page, 360, lang + ' upload failure at 200% text size');
  await atDefaultTextSize(page, () => assertWidth(page, 360, lang + ' upload failure at 16px'));
  await screenshot(page, `360-${lang}-upload-error-200`);
  await page.goto(origin + '/');
  assert.equal(await page.locator('.pulse-composer').getAttribute('href'), '/posts/new');
  await screenshot(page, `360-${lang}-member-feed`);
  await page.addStyleTag({ content: 'html { font-size: 32px }' });
  await assertWidth(page, 360, lang + ' member feed at 200% text size');
  const create = page.locator('.create-dock');
  assert.equal(await create.count(), 1);
  await screenshot(page, `360-${lang}-member-feed-200`);
  await page.locator('.feed-results article').last().scrollIntoViewIfNeeded();
  for (const action of await page.locator('.feed-results article:last-child .feed-actions :is(button, a, summary)').all()) {
    await action.evaluate(element => element.scrollIntoView({ block: 'center' }));
    const area = await action.boundingBox();
    const dockTop = (await page.locator('.app-dock').boundingBox()).y;
    const clickable = await action.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      const target = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      return element.contains(target);
    });
    assert.ok(clickable && area.y >= 0 && area.y + area.height <= dockTop,
      `Dock covers a final feed action in ${lang}: ${JSON.stringify(area)}, dock ${dockTop}`);
  }
  assert.equal(await page.locator('.app-header form[action="/auth/sign-out"] button').count(), 1);
  await page.setViewportSize({ width: 360, height: 420 });
  assert.equal(await page.locator('.app-dock').evaluate(el => getComputedStyle(el).position), 'static');
  await assertWidth(page, 360, lang + ' feed with short keyboard viewport');
  await page.setViewportSize({ width: 360, height: 780 });
}

async function checkBengaliFont() {
  const results = [];
  const coreRoutes = [routes.find(route => route.label === 'Feed'), routes.find(route => route.label === 'Post detail'),
    routes.find(route => route.label === 'Create post')];
  for (const route of coreRoutes) for (const size of [16, 32]) for (const mode of ['blocked', 'delayed']) {
    const context = await browser.newContext({ viewport: { width: 360, height: 780 }, serviceWorkers: 'block' });
    await context.addCookies([{ name:'egra-language', value:'bn', url:origin },
      ...(route.cookie ? [{ name:'egra-access', value:route.cookie, url:origin }] : [])]);
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.fontShifts = [];
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.fontShifts.push({ value: entry.value, sources: entry.sources.map(source => ({ tag: source.node?.nodeName, className: String(source.node?.className ?? source.node?.parentElement?.className ?? ''), text: source.node?.textContent?.trim().slice(0, 48) })) });
        }
      }).observe({ type:'layout-shift', buffered:true });
    });
    if (size === 32) await page.route(origin + route.path, async route => {
      const response = await route.fetch();
      const html = (await response.text()).replace('</head>', '<style>html{font-size:32px}</style></head>');
      await route.fulfill({ response, body: html });
    });
    await page.route('**/fonts/noto-sans-bengali.woff2', async route => {
      if (mode === 'blocked') return route.abort();
      await new Promise(resolve => setTimeout(resolve, 1200));
      await route.continue();
    });
    await page.goto(origin + route.path, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => document.fonts.ready);
    await assertWidth(page, 360, `Bengali ${mode} font at ${size}px`);
    await screenshot(page, `360-bn-${route.label.toLowerCase().replaceAll(' ', '-')}-font-${mode}-${size}`);
    const shifts = await page.evaluate(() => window.fontShifts);
    const cumulative = shifts.reduce((total, entry) => total + entry.value, 0);
    results.push({ route: route.label, mode, size, cumulative, shifts });
    await context.close();
  }
  for (const result of results) {
    assert.equal(result.cumulative, 0, `Font swap shifted the ${result.route} layout: ${JSON.stringify(result)}`);
  }
  console.log('No Bengali font layout shifts across the 12 blocked/delayed cases.');
  return results;
}

async function checkPublicStates(context, page, width, lang) {
  await context.clearCookies();
  await context.addCookies([{ name: 'egra-language', value: lang, url: origin }]);
  await page.goto(origin + '/sign-in?failed=1');
  await page.locator('.notice-status-error').waitFor();
  assert.equal(await page.locator('.entry-sheet form button').count(), 1);
  if (process.env.EGRA_LAYOUT_SIGNUPS_PAUSED === '1') await page.locator('.notice-status-paused').waitFor();
  await assertWidth(page, width, lang + ' sign-in error');
  await screenshot(page, `${width}-${lang}-sign-in-error`);

  await page.goto(origin + '/directory');
  const contacts = await page.locator('.contact-actions').evaluateAll(rows => rows.map(row => row.childElementCount));
  assert.deepEqual(contacts, [2, 1, 1, 0]);
  assert.equal(await page.locator('.business-featured').count(), 1);
  assert.equal(await page.locator('.business-verification.verified').count(), 2);

  await context.addCookies([{ name: 'egra-access', value: 'new-member', url: origin }]);
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  const failLocations = async route => {
    await pending;
    await route.fulfill({ status: 503, body: '' });
  };
  await page.route('**/locations.v2.json', failLocations);
  try {
    await page.goto(origin + '/onboarding', { waitUntil: 'domcontentloaded' });
    await page.locator('.onboarding-step [role="status"]').waitFor();
    await assertWidth(page, width, lang + ' onboarding loading');
    await screenshot(page, `${width}-${lang}-onboarding-loading`);
  } finally {
    finish();
  }
  await page.locator('.onboarding-step [role="alert"]').waitFor();
  await assertWidth(page, width, lang + ' onboarding error');
  await screenshot(page, `${width}-${lang}-onboarding-error`);
  await page.unroute('**/locations.v2.json', failLocations);
  await page.locator('.onboarding-step button').last().click();
  await page.locator('.location-field select').first().waitFor();
  const target = await page.locator('input[name="consent"]').boundingBox();
  assert.ok(target.width >= 44 && target.height >= 44, 'Consent target must be at least 44 by 44');
  await page.locator('.consent-target').click({ position: { x: 3, y: 3 } });
  assert.ok(await page.locator('input[name="consent"]').isChecked());
}

async function checkPhaseThreeFontFallback() {
  const labels = new Set(['Onboarding', 'Sign in', 'Directory', 'Profile', 'Privacy', 'Terms', 'Grievance',
    'Offline', 'Not found', 'Server error']);
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.route('**/fonts/noto-sans-bengali.woff2', route => route.abort());
  for (const route of routes.filter(item => labels.has(item.label))) {
    await context.clearCookies();
    await context.addCookies([{ name: 'egra-language', value: 'bn', url: origin },
      ...(route.cookie ? [{ name: 'egra-access', value: route.cookie, url: origin }] : [])]);
    await page.goto(origin + route.path);
    await assertWidth(page, 360, route.label + ' Bengali blocked font at 16px');
    await page.addStyleTag({ content: 'html { font-size: 32px }' });
    await assertWidth(page, 360, route.label + ' Bengali blocked font at 200%');
    await screenshot(page, `360-bn-${route.label.toLowerCase().replaceAll(' ', '-')}-blocked-200`);
  }
  await context.close();
}

async function checkOfflineRetry() {
  const context = await browser.newContext({ viewport: { width: 360, height: 780 } });
  const page = await context.newPage();
  await context.addCookies([{ name: 'egra-language', value: 'bn', url: origin }]);
  await page.goto(origin + '/');
  await page.waitForFunction(async () => Boolean(await navigator.serviceWorker.getRegistration()));
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.goto(origin + '/?category=news');
  await page.locator('.service-state-offline').waitFor();
  await page.locator('.dock-status').waitFor();
  await assertWidth(page, 360, 'cached Bengali offline screen');
  await screenshot(page, '360-bn-cached-offline');
  await context.setOffline(false);
  await page.locator('.service-state-offline a').click();
  assert.equal(new URL(page.url()).search, '?category=news');
  await page.locator('.feed-view').waitFor();
  await context.close();
}
