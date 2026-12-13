/** Rebuild illustration ink bounds after updating the local generated SVGs. */
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const figures = JSON.parse(await readFile('src/lib/medical-figures/figures.json', 'utf8'));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage();
await page.route('**/*', route => route.abort());
const bounds = {};
try {
  for (const [service, figure] of Object.entries(figures)) {
    const svg = await readFile(`public${figure.asset.split('?')[0]}`, 'utf8');
    await page.setContent(`<div style="width:${figure.width}px;height:${figure.height}px">${svg}</div>`);
    bounds[service] = await page.locator('svg').evaluate(svg => {
      const box = svg.getBBox();
      return { x: box.x, y: box.y, width: box.width, height: box.height };
    });
  }
  await writeFile('src/data/medical-figure-framing.json', JSON.stringify(bounds, null, 2) + '\n');
  console.log(JSON.stringify(bounds));
} finally {
  await browser.close();
}
