/** Targeted, local-only medical figure QA. External requests are always blocked. */
import assert from 'node:assert/strict';
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const base = new URL(process.argv[2] || 'http://localhost:5173/');
assert.ok(['localhost', '127.0.0.1'].includes(base.hostname));
const output = resolve('output/playwright');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const report = { checks: [], pageErrors: [], externalPostContinued: 0, screenshots: [] };
async function check(name, action) {
  try { report.checks.push({ name, status: 'passed', detail: await action() }); console.log('PASS ' + name); }
  catch (error) { report.checks.push({ name, status: 'failed', error: error.message }); console.log('FAIL ' + name + ': ' + error.message); }
}
async function session(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, ...options });
  await context.route('**/*', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort('blockedbyclient'));
  const page = await context.newPage();
  page.on('pageerror', error => report.pageErrors.push(error.message));
  await page.goto(base.href, { waitUntil: 'networkidle' });
  return { context, page };
}
const sleep = duration => new Promise(done => setTimeout(done, duration));

try {
  const reduced = await session({ reducedMotion: 'reduce' });
  await check('reduced motion: six detailed static illustrations load and do not mount animated SVG', async () => {
    const figures = reduced.page.locator('.medical-figure');
    assert.equal(await figures.count(), 6);
    const summary = [];
    for (let index = 0; index < 6; index++) {
      const figure = figures.nth(index);
      await figure.scrollIntoViewIfNeeded();
      await figure.locator('img').evaluate(image => image.decode());
      assert.equal(await figure.locator('.medical-figure-live svg').count(), 0);
      assert.equal(await figure.locator('img').isVisible(), true);
      assert.ok(Number(await figure.getAttribute('data-solid-parts')) >= 40);
      summary.push(await figure.getAttribute('data-service'));
    }
    const file = 'qa-figures-reduced-desktop.png';
    await reduced.page.locator('.service-stories').screenshot({ path: resolve(output, file) });
    report.screenshots.push(file);
    return summary;
  });
  await reduced.context.close();

  const noJs = await session({ javaScriptEnabled: false });
  await check('no JavaScript: all six medical illustrations render through local SVG image fallbacks', async () => {
    const figures = noJs.page.locator('.medical-figure');
    assert.equal(await figures.count(), 6);
    for (let index = 0; index < 6; index++) {
      const figure = figures.nth(index);
      await figure.scrollIntoViewIfNeeded();
      const result = await figure.locator('img').evaluate(async image => {
        await image.decode();
        return { width: image.naturalWidth, height: image.naturalHeight, visible: getComputedStyle(image).visibility };
      });
      assert.ok(result.width > 0 && result.height > 0);
      assert.equal(result.visible, 'visible');
    }
  });
  await noJs.context.close();

  const normal = await session({ reducedMotion: 'no-preference' });
  await check('normal motion: all six figures mount their own moving parts while visible', async () => {
    const figures = normal.page.locator('.medical-figure');
    const detail = [];
    for (let index = 0; index < 6; index++) {
      const figure = figures.nth(index);
      await figure.scrollIntoViewIfNeeded();
      await normal.page.waitForFunction(service => document.querySelector('.medical-figure[data-service="' + service + '"]')?.getAttribute('data-state') === 'live', await figure.getAttribute('data-service'));
      const parts = figure.locator('.medical-figure-live [data-motion]');
      assert.ok(await parts.count() > 0);
      const before = await parts.first().getAttribute('transform');
      await sleep(350);
      const after = await parts.first().getAttribute('transform');
      assert.notEqual(before, after);
      detail.push({ service: await figure.getAttribute('data-service'), movingGroups: await parts.count(), before, after });
    }
    return detail;
  });
  await check('camera flash: automatic exposure is visible without interaction', async () => {
    const camera = normal.page.locator('.medical-figure').first();
    await camera.scrollIntoViewIfNeeded();
    await normal.page.waitForFunction(() => document.querySelector('.medical-figure')?.getAttribute('data-phase') === 'exposure', null, { timeout: 6000 });
    assert.ok(await camera.locator('[data-light="flash"]').evaluateAll(lights => lights.some(light => Number(light.getAttribute('opacity')) > .2)));
  });
  await check('offscreen figures pause; a visibility change with hidden document pauses moving parts', async () => {
    const first = normal.page.locator('.medical-figure').first();
    await first.scrollIntoViewIfNeeded();
    await sleep(100);
    await normal.page.evaluate(() => window.scrollTo(0, 0));
    await sleep(150);
    const transforms = () => first.locator('.medical-figure-live [data-motion]').evaluateAll(nodes => nodes.map(node => node.getAttribute('transform')));
    const before = await transforms();
    await sleep(350);
    assert.deepEqual(await transforms(), before);
    await first.scrollIntoViewIfNeeded();
    await sleep(100);
    await normal.page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(100);
    const hidden = await transforms();
    await sleep(350);
    assert.deepEqual(await transforms(), hidden);
    await normal.page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  });
  await check('mobile 390px: automatic illustrations fit service headings and are not controls', async () => {
    await normal.page.setViewportSize({ width: 390, height: 900 });
    for (const figure of await normal.page.locator('.medical-figure').all()) {
      await figure.scrollIntoViewIfNeeded();
      const box = await figure.boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= 391);
      assert.equal(await figure.evaluate(element => element.tagName), 'DIV');
      assert.equal(await figure.getAttribute('role'), 'img');
      assert.equal(await figure.evaluate(element => element.tabIndex), -1);
      assert.ok(await figure.getAttribute('aria-label'));
      assert.equal(await figure.evaluate(element => element.closest('button,a,[role="button"]')), null);
      assert.ok(box.height >= 44);
      const centers = await figure.evaluate(element => {
        const art = element.getBoundingClientRect();
        const text = element.closest('.service-story-heading').querySelector('h3').getBoundingClientRect();
        return { art: art.top + art.height / 2, text: text.top + text.height / 2 };
      });
      assert.ok(Math.abs(centers.art - centers.text) <= 1, JSON.stringify(centers));
    }
    assert.equal(await normal.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
    const file = 'qa-figures-mobile.png';
    await normal.page.locator('.service-story').nth(3).screenshot({ path: resolve(output, file) });
    report.screenshots.push(file);
  });
  await normal.context.close();
  await check('runtime: no uncaught errors', async () => assert.deepEqual(report.pageErrors, []));
} finally {
  await browser.close();
  report.summary = { passed: report.checks.filter(check => check.status === 'passed').length, failed: report.checks.filter(check => check.status === 'failed').length };
  await writeFile(resolve(output, 'qa-figures-results.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.summary));
  process.exitCode = report.summary.failed ? 1 : 0;
}
