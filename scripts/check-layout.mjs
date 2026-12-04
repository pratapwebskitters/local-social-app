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
  if(pathname==='/rest/v1/rpc/admin_query'){
    const {section}=await input.json();
    return Response.json(section==='dashboard'?{open_reports:7,hidden_posts:2,users_today:4,users_week:21,posts_today:6,posts_week:45,comments_today:13,comments_week:62,active_posters:12,reports_today:3,reports_week:8,bans:1,categories:{news:19,ask:9,events:12,alerts:5}}:[]);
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
   for(const relative of ['.svelte-kit/output/client','static']){
    try{const file=await readFile(new URL(relative+url.pathname,root));res.writeHead(200,{'content-type':extensions[ext]}).end(file);return;}catch(e){if(e.code!=='ENOENT')throw e;}
   }
  }
  const rr=await app.respond(new Request(url,{headers:req.headers}),{getClientAddress:()=> '127.0.0.1'});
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
   if (!name.startsWith('admin-') || name === 'admin-dashboard') await screenshot(page, `${width}-${lang}-${name}`);
   const dom=await page.evaluate(()=>({lang:document.documentElement.lang,scrollWidth:document.documentElement.scrollWidth,title:document.querySelector('h1')?.textContent}));
   assert.equal(response.status(), 200, route.path);
   assert.equal(dom.lang, lang, route.path);
   assert.ok(dom.scrollWidth <= width, `${route.path} ${lang} scrollWidth ${dom.scrollWidth} > ${width}`);
   if (lang === 'en') assert.equal(fonts.size, 0, `English downloaded Bengali font on ${route.path}`);
   if (route.cookie) await page.locator('.app-header form[action="/auth/sign-out"] button').waitFor();
   if (route.path === '/') {
     assert.equal(await page.locator('.notice-card .notice-category').count(), 4);
     const urgent = page.locator('.notice-card[data-category="alerts"]');
     assert.equal(await urgent.locator('use[href="#notice-alert"]').count(), 1);
     assert.equal(await urgent.evaluate(el => getComputedStyle(el).borderInlineStartWidth), '7px');
     const photo = await urgent.locator('img').boundingBox();
     assert.ok(Math.abs(photo.width / photo.height - 16 / 9) < 0.02);
   }
   notes.push({width,lang,name,code:response.status(),css:css.reduce((a,b)=>a+b,0),fonts:[...fonts],...dom});
  }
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
  await noJS.close();
 }
 const totalCSS = [...stylesheetSizes.values()].reduce((total, bytes) => total + bytes, 0);
 assert.ok(totalCSS <= 20_000, `Initial CSS exceeds 20 kB gzipped: ${totalCSS}`);
 const fontChecks = await checkBengaliFont();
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
