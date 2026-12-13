import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const docs=JSON.parse(await readFile('src/data/legal-documents.json','utf8'));
const base=process.env.QA_BASE_URL||'http://localhost:5173';
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const report={cases:[],errors:[]};
try{
for(const [width,height] of [[320,740],[393,852],[412,915],[820,1180],[1135,1519],[1440,1000],[393,430],[844,390]]){
 const context=await browser.newContext({viewport:{width,height},hasTouch:width<1024,isMobile:width<1024,locale:'ru-RU'});
 await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>report.errors.push(e.message));
 let legalLoads=0;page.on('request',r=>{if(/legal-documents/.test(r.url()))legalLoads++;});
 await page.goto(base+'/',{waitUntil:'networkidle'});await page.evaluate(()=>document.fonts.ready);
 assert.equal(legalLoads,0,'Document payload must stay lazy');
 const url=page.url();const modal=page.locator('.legal-dialog');
 for(const kind of ['privacy','consent']){
  const link=page.locator(`.footer-bottom a[href="/${kind}/"]`);await link.scrollIntoViewIfNeeded();const y=await page.evaluate(()=>scrollY);await link.click();
  await modal.locator('.legal-dialog-section').first().waitFor();await page.waitForTimeout(240);
  assert.equal(await modal.getAttribute('data-document'),kind);assert.equal(await modal.locator('.legal-dialog-section').count(),docs[kind].sections.length);
  const text=await modal.locator('.legal-dialog-body').innerText();assert.ok(text.includes(docs[kind].title));assert.ok(text.includes(docs[kind].sections.at(-1).title));
  const rect=await modal.boundingBox();assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width+1&&rect.y+rect.height<=height+1,JSON.stringify(rect));
  assert.equal(await modal.locator('.legal-dialog-body').evaluate(e=>e.scrollWidth>e.clientWidth),false);
  await modal.locator('.legal-dialog-body').evaluate(e=>e.scrollTop=e.scrollHeight);assert.ok(await modal.locator('.legal-dialog-body').evaluate(e=>e.scrollTop>0));assert.ok(await modal.locator('.legal-dialog-close').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}));
  assert.equal(page.url(),url);assert.equal(context.pages().length,1);
  await modal.locator('.legal-dialog-close').focus();await page.keyboard.press('Shift+Tab');assert.equal(await modal.locator('.legal-dialog-footer button').evaluate(e=>e===document.activeElement),true);await page.keyboard.press('Tab');assert.equal(await modal.locator('.legal-dialog-close').evaluate(e=>e===document.activeElement),true);
  if(width===393&&height===852){await modal.locator('.legal-dialog-body').evaluate(e=>e.scrollTop=0);await modal.screenshot({path:`output/playwright/qa-legal-${kind}-mobile.png`});}
  if(width===1135){await modal.locator('.legal-dialog-body').evaluate(e=>e.scrollTop=0);await modal.screenshot({path:`output/playwright/qa-legal-${kind}-desktop.png`});}
  if(kind==='privacy')await page.keyboard.press('Escape');else await modal.locator('.legal-dialog-footer button').click();
  await modal.waitFor({state:'hidden'});assert.ok(Math.abs(await page.evaluate(()=>scrollY)-y)<2);assert.equal(await link.evaluate(e=>e===document.activeElement),true);assert.notEqual(await page.evaluate(()=>document.body.style.overflow),'hidden');
 }
 // Form draft and native nested-modal focus must survive reading both documents.
 await page.locator('.footer-top [data-lead]').click();const lead=page.locator('.lead-dialog[open]');await lead.waitFor();await page.waitForFunction(()=>document.activeElement?.getAttribute('name')==='name');await lead.locator('input[name="name"]').fill('Проверка документов');await lead.locator('input[name="contact"]').fill('9991234567');await lead.locator('input[name="consent"]').check();
 const draft=await lead.locator('input[name="contact"]').inputValue();
 for(const kind of ['privacy','consent']){
  await lead.locator(`a[href="/${kind}/"]`).click();await modal.locator('.legal-dialog-section').first().waitFor();
  await modal.locator('.legal-dialog-close').focus();await page.keyboard.press('Tab');assert.equal(await modal.locator('[data-legal-kind="privacy"]').evaluate(e=>e===document.activeElement),true);
  await modal.locator('[data-legal-kind="consent"]').click();await page.waitForFunction(()=>document.querySelector('.legal-dialog').dataset.document==='consent'&&!document.querySelector('.legal-dialog-body').hasAttribute('aria-busy'));
  await modal.locator('[data-legal-kind="privacy"]').click();await modal.locator('.legal-dialog-section').first().waitFor();
  // The policy contains ordinary cross-links that must also switch in this same window.
  await modal.locator('.legal-dialog-body a[href="/consent/"]').click();await page.waitForFunction(()=>document.querySelector('.legal-dialog').dataset.document==='consent');
  await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});assert.equal(await lead.isVisible(),true);assert.equal(await lead.locator('input[name="name"]').inputValue(),'Проверка документов');assert.equal(await lead.locator('input[name="contact"]').inputValue(),draft);assert.equal(await lead.locator('input[name="consent"]').isChecked(),true);assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');
 }
 await page.keyboard.press('Escape');await lead.waitFor({state:'hidden'});await page.waitForFunction(()=>document.body.style.overflow!=='hidden');
 assert.equal(context.pages().length,1);assert.equal(page.url(),url);
 report.cases.push({width,height,documents:'complete',draft:'preserved',focus:'contained and restored',legalLoads});await context.close();
}
// All routes use the shared dialog, and no-JS visitors retain the original documents.
for(const path of ['/uslugi/studiynaya-semka/','/proekty/dental-smile/','/privacy/','/consent/']){
 const context=await browser.newContext({viewport:{width:820,height:1000},reducedMotion:'reduce'});const page=await context.newPage();await page.goto(base+path,{waitUntil:'networkidle'});const url=page.url();await page.locator('.footer-bottom a[href="/privacy/"]').click();await page.locator('.legal-dialog[open] .legal-dialog-section').first().waitFor();assert.equal(page.url(),url);assert.equal(await page.locator('.legal-dialog').evaluate(e=>e.getAnimations().length),0);await page.keyboard.press('Escape');await context.close();report.cases.push({path,reducedMotion:'passed'});
}
const noJs=await browser.newContext({javaScriptEnabled:false,viewport:{width:393,height:852}});const page=await noJs.newPage();await page.goto(base+'/');await page.locator('.footer-bottom a[href="/privacy/"]').click();await page.waitForURL('**/privacy/');assert.equal(await page.locator('.legal-section').count(),docs.privacy.sections.length);await noJs.close();
assert.deepEqual(report.errors,[]);console.log('PASS legal dialogs:',report.cases.length,'viewport/route scenarios, both documents, nested form, keyboard, full text, lazy loading, no-JS fallback');
}finally{await writeFile('output/playwright/qa-legal-dialogs.json',JSON.stringify(report,null,2));await browser.close();}


