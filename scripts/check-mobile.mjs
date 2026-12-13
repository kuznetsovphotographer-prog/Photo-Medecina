/** Touch-first local QA. All external requests are blocked; forms use mocked responses. */
import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const base='http://localhost:5173';
const output='output/playwright';await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,locale:'ru-RU',reducedMotion:'no-preference'});
const report={checks:[],pageErrors:[],failedLocalRequests:[],mockedPosts:0,screenshots:[]};
let postMode='error';
await context.route('**/*',async route=>{
 const request=route.request(),url=new URL(request.url());
 if(url.href==='https://api.photoprobiz.ru/lead-medical'){
  const headers={'Access-Control-Allow-Origin':base,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type'};
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(request.method()==='POST'){report.mockedPosts++;return route.fulfill({status:postMode==='success'?200:500,headers,contentType:'application/json',body:JSON.stringify({ok:postMode==='success'})});}
 }
 return url.origin===base?route.continue():route.abort();
});
const page=await context.newPage();page.setDefaultTimeout(7000);
page.on('pageerror',error=>report.pageErrors.push(error.message));
page.on('response',response=>{if(response.url().startsWith(base)&&response.status()>=400&&!response.url().includes('404.html'))report.failedLocalRequests.push({url:response.url(),status:response.status()});});
const wait=ms=>page.waitForTimeout(ms);
async function visit(path='/'){const r=await page.goto(base+path,{waitUntil:'networkidle'});assert.equal(r.status(),200);await page.evaluate(()=>document.fonts.ready);}
async function check(name,fn){try{const detail=await fn();report.checks.push({name,status:'passed',detail});console.log('PASS '+name);}catch(e){report.checks.push({name,status:'failed',error:e.message});console.log('FAIL '+name+': '+e.message);}}
async function shot(name,locator=page){const file=`qa-mobile-${name}.png`;await locator.screenshot({path:`${output}/${file}`});report.screenshots.push(file);}
async function viewportFit(){return page.evaluate(()=>({width:innerWidth,html:document.documentElement.scrollWidth,body:document.body.scrollWidth}));}
try{
 await visit();
 const routes=await page.locator('main a[href^="/uslugi/"],main a[href^="/proekty/"]').evaluateAll(links=>[...new Set(links.map(a=>a.getAttribute('href')))]);
 for(const width of[320,360,390,430]){
  await page.setViewportSize({width,height:844});
  const paths=width===390?['/',...routes,'/privacy/','/consent/','/thankyou/']:['/','/uslugi/komandnaya-semka/','/proekty/stomalina/','/privacy/','/consent/'];
  await check(`mobile ${width}: ${paths.length} routes fit and render`,async()=>{
   for(const path of paths){await visit(path);const fit=await viewportFit();assert.ok(fit.html<=width+1&&fit.body<=width+1,`${path}: ${JSON.stringify(fit)}`);assert.equal(await page.locator('h1').count(),1);if(width===390&&['/','/privacy/','/consent/'].includes(path))await shot(path==='/'?'home-390':path.replaceAll('/','')+'-390');}
   return paths;
  });
 }
 await page.setViewportSize({width:390,height:844});await visit();
 await check('hero pulse: upper peak clears intro and title at 320–430px',async()=>{
  const results=[];
  for(const width of[320,360,390,430]){await page.setViewportSize({width,height:844});await wait(150);const metric=await page.evaluate(()=>{
   const intro=document.querySelector('.hero-intro').getBoundingClientRect(),title=document.querySelector('.hero h1').getBoundingClientRect();
   const path=document.querySelector('.hero-signal .signal-base'),matrix=path.getScreenCTM(),length=path.getTotalLength();let nearest=Infinity;
   for(let d=0;d<length;d+=1){const pt=path.getPointAtLength(d).matrixTransform(matrix);if(pt.x>=intro.left&&pt.x<=intro.right&&pt.y<title.top)nearest=Math.min(nearest,pt.y-intro.bottom);}
   return{titleGap:title.top-intro.bottom,pulseGap:nearest};
  });assert.ok(metric.titleGap>=39);assert.ok(metric.pulseGap>=12,JSON.stringify(metric));results.push({width,...metric});}
  await shot('hero-pulse-spacing-430');return results;
 });
 await page.setViewportSize({width:390,height:844});await visit();
 await check('laptop: no pause control; automatic animation and reduced motion work',async()=>{
  assert.equal(await page.locator('.live-story-toggle').count(),0);const canvas=page.locator('.live-story-canvas');await canvas.scrollIntoViewIfNeeded();await wait(250);assert.equal(await canvas.getAttribute('data-playing'),'true');await shot('laptop',page.locator('.approach-heading'));
  try{await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.querySelector('.live-story-canvas')?.getAttribute('data-playing')==='false');}finally{await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForFunction(()=>matchMedia('(prefers-reduced-motion: reduce)').matches===false);}
 });
 await check('touch contacts: smooth opening, tap ring, rapid reversal and outside close',async()=>{
  const metrics=[];
  for(const width of[320,390,430]){
   await page.setViewportSize({width,height:844});await page.evaluate(()=>scrollTo(0,700));await wait(350);
   const button=page.locator('.floating-contact'),panel=page.locator('#quick-contacts');await button.tap();
   const start=await panel.evaluate(el=>({opacity:Number(getComputedStyle(el).opacity),animations:el.getAnimations().length}));assert.ok(start.opacity<1&&start.animations===1,JSON.stringify(start));
   assert.ok(await button.locator('.quick-contact__phone-mark').evaluate(el=>el.getAnimations().some(a=>a.animationName==='quick-contact-phone-ring')));
   await wait(400);const box=await panel.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1);assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
   assert.equal(await panel.locator('a').count(),5);for(const a of await panel.locator('a').all()){const r=await a.boundingBox();assert.ok(r.height>=44);assert.ok(await a.getAttribute('href'));}
   if(width===390)await shot('contacts-open-390');
   await button.tap();await wait(50);await button.tap();await wait(400);assert.equal(await button.getAttribute('aria-expanded'),'true');assert.equal(await panel.evaluate(el=>el.hidden),false);
   await page.touchscreen.tap(8,600);await wait(260);assert.equal(await panel.evaluate(el=>el.hidden),true);assert.equal(await button.getAttribute('aria-expanded'),'false');metrics.push({width,start,box});
  }return metrics;
 });
 await page.setViewportSize({width:390,height:844});
 await check('touch menu: fixed close position, contacts, anchor navigation and scroll release',async()=>{
  const trigger=page.locator('.floating-menu');const before=await trigger.boundingBox();await trigger.tap();await wait(430);
  const menu=page.locator('#site-navigation'),close=menu.locator('.navigation-close'),after=await close.boundingBox();assert.ok(Math.abs(before.x-after.x)<1&&Math.abs(before.y-after.y)<1);
  assert.equal(await menu.locator('.navigation-contact').count(),0);
  const alignment=await menu.locator('.navigation-contacts').evaluate(el=>{const center=el.getBoundingClientRect().x+el.getBoundingClientRect().width/2;return [...el.children].slice(0,2).map(child=>{const r=child.getBoundingClientRect();return Math.abs(r.x+r.width/2-center);});});assert.ok(alignment.every(delta=>delta<1));
  await close.tap();await wait(430);assert.equal(await menu.isVisible(),false);assert.notEqual(await page.evaluate(()=>document.body.style.overflow),'hidden');
  await trigger.tap();await wait(430);await menu.locator('nav a[href="/#kontakty"]').tap();await menu.waitFor({state:'hidden'});await page.waitForFunction(()=>document.querySelector('#kontakty').getBoundingClientRect().top<innerHeight);assert.ok(await page.locator('#kontakty').evaluate(el=>el.getBoundingClientRect().bottom>0));
 });
 await check('mobile forms: legal links retain draft; errors, selection and mocked success',async()=>{
  await page.locator('.footer-top [data-lead]').tap();const dialog=page.locator('.lead-dialog[open]');await dialog.waitFor({state:'visible'});
  await dialog.locator('input[name="name"]').fill('Мобильная проверка');await dialog.locator('input[name="contact"]').fill('+1 202 555 0123');
  for(const path of['/privacy/','/consent/']){const url=page.url();await dialog.locator(`a[href="${path}"]`).tap();const legal=page.locator('.legal-dialog[open]');await legal.waitFor();await legal.locator('.legal-dialog-section').first().waitFor();assert.equal(page.url(),url);assert.equal(context.pages().length,1);await legal.locator('.legal-dialog-close').tap();await legal.waitFor({state:'hidden'});assert.equal(await dialog.locator('input[name="name"]').inputValue(),'Мобильная проверка');}
  for(const method of await dialog.locator('.lead-method').all()){await method.tap();assert.equal(await dialog.locator('.lead-method--selected').count(),1);}
  await dialog.locator('input[name="consent"]').check();await dialog.locator('[type="submit"]').tap();await dialog.locator('[role="alert"]').waitFor();assert.equal(await dialog.locator('input[name="name"]').inputValue(),'Мобильная проверка');
  postMode='success';await dialog.locator('[type="submit"]').tap();await page.waitForURL('**/thankyou/');assert.equal(await page.locator('a[download]').count(),0);assert.ok(await page.locator('.thankyou-section a[href="tel:+79658502552"]').isVisible());postMode='error';
 });
 await check('short mobile viewport: form and contacts remain scrollable',async()=>{
  await page.setViewportSize({width:390,height:430});await visit();await page.locator('.hero-button').tap();const dialog=page.locator('.lead-dialog[open]');await dialog.locator('input[name="contact"]').tap();await dialog.locator('input[name="consent"]').scrollIntoViewIfNeeded();assert.ok((await dialog.boundingBox()).height<=410);await dialog.locator('.lead-dialog-close').scrollIntoViewIfNeeded();await page.locator('.lead-dialog-close').tap();assert.equal(await dialog.isVisible(),false);
  await page.evaluate(()=>scrollTo(0,600));await wait(350);await page.locator('.floating-contact').tap();await wait(400);const p=page.locator('#quick-contacts');assert.ok((await p.boundingBox()).y+(await p.boundingBox()).height<=431);await p.locator('.quick-contact-order').scrollIntoViewIfNeeded();assert.ok(await p.locator('.quick-contact-order').isVisible());await page.locator('.floating-contact').tap();await wait(260);
 });
 await page.setViewportSize({width:390,height:844});
 await check('all six formats: tap preview, FAQ/preparation, full-series gallery and exact home return',async()=>{
  const results=[];
  for(const path of routes.filter(route=>route.startsWith('/uslugi/'))){
   await visit();const link=page.locator(`.service-story-photo[href="${path}"]`);await link.scrollIntoViewIfNeeded();const entry=(await link.boundingBox()).y;await link.tap();await page.waitForURL('**'+path);await page.waitForLoadState('networkidle');
   for(const selector of['.faq-list details','.preparation-section details']){const detail=page.locator(selector).first();if(await detail.count()){await detail.locator('summary').tap();await detail.evaluate(el=>Promise.allSettled(el.querySelector('.faq-answer').getAnimations().map(a=>a.finished)));assert.equal(await detail.getAttribute('open'),'');await wait(60);await detail.locator('summary').tap();await detail.evaluate(el=>Promise.allSettled(el.querySelector('.faq-answer').getAnimations().map(a=>a.finished)));assert.equal(await detail.getAttribute('open'),null,path+' '+selector);}}
   const gallery=page.locator('[data-gallery-collection]').filter({visible:true}).first();
   if(await gallery.count()){await gallery.tap();const viewer=page.locator('.gallery-viewer');await viewer.waitFor({state:'visible'});await viewer.locator('[data-viewer-next]').tap();await viewer.locator('[data-viewer-toggle-thumbnails]').tap();await viewer.locator('[data-viewer-toggle-info]').tap();await viewer.locator('[data-viewer-close]').tap();await viewer.waitFor({state:'hidden'});assert.equal(new URL(page.url()).pathname,path);}
   const home=page.locator('.floating-home-return');await home.tap();await page.waitForURL(base+'/');await page.waitForLoadState('networkidle');await wait(200);const returned=(await page.locator(`.service-story-photo[href="${path}"]`).boundingBox()).y;assert.ok(Math.abs(entry-returned)<=2,`${path} delta ${returned-entry}`);results.push({path,returnDelta:returned-entry});
  }return results;
 });
 await check('legal documents: contents links and no-JS text remain accessible',async()=>{
  for(const path of['/privacy/','/consent/']){await visit(path);await page.locator('.legal-toc summary').tap();const link=page.locator('.legal-toc nav a').last();const hash=await link.getAttribute('href');await link.tap();await wait(600);const heading=page.locator(hash+' h2');assert.ok(await heading.isVisible());assert.ok((await heading.boundingBox()).y>=0);await page.locator('.legal-bottom-nav a').first().tap();const legal=page.locator('.legal-dialog[open]');await legal.waitFor();assert.equal(await legal.getAttribute('data-document'),path==='/privacy/'?'consent':'privacy');await legal.locator('.legal-dialog-close').tap();assert.equal(new URL(page.url()).pathname,path);}
  const noJs=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});const p=await noJs.newPage();for(const path of['/privacy/','/consent/']){await p.goto(base+path);assert.ok(await p.locator('.legal-section').count()>=6);assert.equal(await p.locator('h1').count(),1);}await noJs.close();
 });
 await check('runtime and local resources',async()=>{assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.failedLocalRequests,[]);});
}finally{await context.close();await browser.close();report.summary={passed:report.checks.filter(c=>c.status==='passed').length,failed:report.checks.filter(c=>c.status==='failed').length};await writeFile(`${output}/qa-mobile-complete-results.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report.summary));process.exitCode=report.summary.failed?1:0;}
