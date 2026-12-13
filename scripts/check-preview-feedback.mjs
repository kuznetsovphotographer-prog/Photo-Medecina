import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.route('**/*', route => new URL(route.request().url()).hostname === 'localhost' ? route.continue() : route.abort());
const page = await context.newPage();
const report = { buttons: [], previews: [], labelledMenu: [], errors: [] };
page.on('pageerror', error => report.errors.push(error.message));
async function noDuplicateTip(locator) {
  await locator.hover(); await page.waitForTimeout(350);
  assert.equal(await page.locator('#site-icon-tooltip[data-visible]').count(), 0);
}
try {
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  for (const key of ['minimal', 'base', 'full']) {
    const card = page.locator(`[data-package-card="${key}"]`), button = card.locator('[data-package]');
    await page.evaluate(() => document.activeElement?.blur()); await page.mouse.move(0, 0);
    await button.scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
    assert.equal(await button.evaluate(el => getComputedStyle(el).backgroundColor), key === 'base' ? 'rgb(36, 94, 240)' : 'rgba(0, 0, 0, 0)');
    await noDuplicateTip(button); await noDuplicateTip(button.locator('svg'));
    assert.equal(await button.evaluate(el => getComputedStyle(el).backgroundColor), key === 'base' ? 'rgb(232, 239, 255)' : 'rgb(36, 94, 240)');
    assert.equal(await button.evaluate(el => getComputedStyle(el).color), key === 'base' ? 'rgb(82, 109, 166)' : 'rgb(255, 255, 255)');
    await button.click(); const modal = page.locator('.lead-dialog[open]'); await modal.waitFor({ state: 'visible' });
    assert.equal(await modal.locator('select').inputValue(), key);
    assert.equal(await card.locator('details').getAttribute('open'), null);
    await page.keyboard.press('Escape'); await modal.waitFor({ state: 'hidden' }); report.buttons.push(key);
  }
  await page.evaluate(() => document.activeElement?.blur());
  for (const key of ['portrety-vrachey', 'komandnaya-semka', 'reklamnaya-semka', 'oborudovanie', 'interery', 'studiynaya-semka']) {
    const preview = page.locator(`.service-story-photo[href="/uslugi/${key}/"]`);
    await noDuplicateTip(preview); await page.waitForTimeout(350);
    const feedback = await preview.evaluate(el => ({ scale: getComputedStyle(el.querySelector('img')).transform, origin: getComputedStyle(el.querySelector('img')).transformOrigin, background: getComputedStyle(el.querySelector('.image-corner')).backgroundColor, arrow: getComputedStyle(el.querySelector('.image-corner svg')).transform }));
    assert.ok(feedback.scale.startsWith('matrix(1.025')); assert.equal(feedback.background, 'rgb(36, 94, 240)'); assert.equal(feedback.arrow, 'matrix(1, 0, 0, 1, 2, -2)');
    report.previews.push({ key, ...feedback });
    if (key === 'studiynaya-semka') await preview.screenshot({ path: 'output/playwright/qa-preview-studio-blue-hover.png' });
  }
  await noDuplicateTip(page.locator('.project-photo').first());
  assert.equal(await page.locator('.project-photo .project-open').first().evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(36, 94, 240)');
  await page.locator('.floating-menu').click(); await page.waitForTimeout(430);
  for (const link of await page.locator('#site-navigation nav a,#site-navigation .navigation-inquiry,#site-navigation .navigation-contacts a').all()) {
    await noDuplicateTip(link); report.labelledMenu.push((await link.innerText()).trim());
  }
  const close = page.locator('.navigation-close'); await close.hover(); await page.waitForTimeout(250);
  assert.equal(await close.locator('.control-tooltip').evaluate(el => getComputedStyle(el).visibility), 'visible');
  await close.click(); await page.waitForTimeout(430);
  await page.goto('http://localhost:5173/uslugi/oborudovanie/', { waitUntil: 'networkidle' });
  const related = page.locator('.related-card').first(); await noDuplicateTip(related); await page.waitForTimeout(350);
  assert.equal(await related.locator('.image-corner').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(36, 94, 240)');
  assert.ok((await related.locator('img').evaluate(el => getComputedStyle(el).transform)).startsWith('matrix(1.025'));
  await related.screenshot({ path: 'output/playwright/qa-related-series-blue-hover.png' });
  await related.click(); const viewer = page.locator('.gallery-viewer'); await viewer.waitFor({ state: 'visible' });
  await viewer.locator('[data-viewer-close]').click(); await viewer.waitFor({ state: 'hidden' });
  assert.equal(new URL(page.url()).pathname, '/uslugi/oborudovanie/');
  await page.emulateMedia({ reducedMotion: 'reduce' }); await related.hover();
  assert.equal(await related.locator('img').evaluate(el => getComputedStyle(el).transform), 'none');
  await page.goto('http://localhost:5173/proekty/zubfeya/', { waitUntil: 'networkidle' });
  const safe = page.locator('img[data-photo-id="174"]'); await safe.locator('..').hover();
  assert.equal(await safe.evaluate(el => getComputedStyle(el).objectFit), 'contain'); assert.equal(await safe.evaluate(el => getComputedStyle(el).transform), 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await noDuplicateTip(page.locator('.header-cta'));
  assert.equal(await page.locator('.header-cta .control-tooltip').evaluate(el => getComputedStyle(el).display), 'none');
  await page.setViewportSize({ width: 390, height: 844 }); await page.locator('.header-cta').hover(); await page.waitForTimeout(250);
  assert.equal(await page.locator('.header-cta .control-tooltip').evaluate(el => getComputedStyle(el).visibility), 'visible');
  assert.deepEqual(report.errors, []);
  console.log('PASS three package selections, six format previews, series gallery, nonduplicated labels, icon-only hints, reduced motion and safe framing');
} finally {
  await writeFile('output/playwright/qa-clear-controls-previews.json', JSON.stringify(report, null, 2));
  await browser.close();
}
