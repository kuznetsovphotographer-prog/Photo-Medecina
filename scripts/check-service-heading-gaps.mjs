import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const report = { widths: [], errors: [] };
page.on('pageerror', error => report.errors.push(error.message));
await page.route('**/*', route => new URL(route.request().url()).hostname === 'localhost' ? route.continue() : route.abort());
try {
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  for (const width of [390, 600, 768, 1024, 1440, 1920, 2560, 390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.waitForTimeout(150);
    const figures = page.locator('.service-story-heading .medical-figure');
    for (let i = 0; i < 6; i++) {
      await figures.nth(i).scrollIntoViewIfNeeded();
      await figures.nth(i).locator('.medical-figure-live svg').waitFor({ state: 'attached' });
    }
    const result = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.service-story-heading')].map(heading => {
        const title = heading.querySelector('h3'), figure = heading.querySelector('.medical-figure');
        const range = document.createRange(); range.selectNodeContents(title);
        const textRight = Math.max(...[...range.getClientRects()].map(rect => rect.right));
        const inkLeft = Math.min(...[...figure.querySelectorAll('svg [data-part]')].map(part => part.getBoundingClientRect()).filter(rect => rect.width > 0 && rect.height > 0).map(rect => rect.left));
        return { service: figure.dataset.service, gap: inkLeft - textRight, tag: figure.tagName, role: figure.getAttribute('role'), tabIndex: figure.tabIndex, clickable: !!figure.closest('a,button,[role="button"]'), cursor: getComputedStyle(figure).cursor };
      });
      return { width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth, dividers: document.querySelectorAll('[data-service-divider]').length, dots: document.querySelectorAll('.service-divider-dot').length, dividerAnimations: [...document.querySelectorAll('[data-service-divider]')].flatMap(node => node.getAnimations({ subtree: true })).length, rows };
    });
    assert.equal(result.overflow, false);
    assert.equal(result.dividers, 5); assert.equal(result.dots, 0); assert.equal(result.dividerAnimations, 0);
    for (const row of result.rows) {
      assert.ok(Math.abs(row.gap - (width <= 600 ? 12 : 16)) < .05, `${width}: ${row.service}: ${row.gap}`);
      assert.equal(row.tag, 'DIV'); assert.equal(row.role, 'img'); assert.equal(row.tabIndex, -1); assert.equal(row.clickable, false); assert.equal(row.cursor, 'default');
    }
    report.widths.push(result);
    console.log(`PASS ${width}: all six visible artwork gaps, passive figures and five static dividers`);
  }
  assert.deepEqual(report.errors, []);
} finally {
  await writeFile('output/playwright/qa-service-heading-ink-gaps.json', JSON.stringify(report, null, 2));
  await browser.close();
}
