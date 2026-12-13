/**
 * Standalone browser QA. Never submits a real lead.
 * node scripts/check-browser.mjs [http://localhost:5173/]
 * Optional: QA_BASE_URL, QA_CHROME, QA_REPORT_SUFFIX (dev by default).
 * All external requests are intercepted before a page is created. External
 * POSTs either receive explicit mock responses or are aborted; none continue.
 */
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const base = new URL(process.argv[2] || process.env.QA_BASE_URL || 'http://localhost:5173/');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'Browser QA only runs against a local server.');
const suffix = (process.env.QA_REPORT_SUFFIX || 'dev').replace(/[^a-z0-9-]/gi, '-');
const output = resolve('output/playwright');
await mkdir(output, { recursive: true });
const report = {
  baseUrl: base.href, startedAt: new Date().toISOString(), checks: [], screenshots: [],
  network: { externalPostContinued: 0, mockedLeadPosts: 0, blockedExternalPosts: 0, blockedExternalGets: 0 },
  consoleErrors: [], pageErrors: [],
};
const browser = await chromium.launch({
  executablePath: process.env.QA_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const contexts = [];
const url = (path = '/') => new URL(path, base).href;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function shot(page, label) {
  const filename = `qa-${suffix}-${label}.png`;
  await page.screenshot({ path: resolve(output, filename), animations: 'disabled', fullPage: false });
  report.screenshots.push(filename);
  return filename;
}

async function check(name, action, page) {
  const started = Date.now();
  try {
    const detail = await action();
    report.checks.push({ name, status: 'passed', durationMs: Date.now() - started, ...(detail ? { detail } : {}) });
    console.log(`PASS ${name}`);
    return true;
  } catch (error) {
    const failure = { name, status: 'failed', durationMs: Date.now() - started, error: error instanceof Error ? error.message : String(error) };
    if (page && !page.isClosed()) {
      try { failure.screenshot = await shot(page, `failure-${report.checks.length + 1}`); } catch { /* The original failure remains visible in JSON. */ }
      try {
        if (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape');
      } catch { /* Isolate subsequent checks after a failed modal assertion. */ }
    }
    report.checks.push(failure);
    console.log(`FAIL ${name}: ${failure.error}`);
    return false;
  }
}

async function createSession(viewport = { width: 1440, height: 1000 }, options = {}) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'ru-RU', ...options });
  contexts.push(context);
  const network = { mode: 'error', posts: [], pending: [] };
  await context.route('**/*', async (route) => {
    const request = route.request();
    const requestUrl = new URL(request.url());
    const isExternal = requestUrl.origin !== base.origin;
    if (requestUrl.href === 'https://api.photoprobiz.ru/lead-medical') {
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': base.origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } });
        return;
      }
      if (request.method() === 'POST') {
        report.network.mockedLeadPosts += 1;
        network.posts.push({ payload: request.postDataJSON(), mode: network.mode });
        if (network.mode === 'pending') { network.pending.push(route); return; }
        await route.fulfill({
          status: network.mode === 'error' ? 500 : 200,
          contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': base.origin },
          body: JSON.stringify({ ok: network.mode === 'success' }),
        });
        return;
      }
      await route.abort('blockedbyclient');
      return;
    }
    if (isExternal) {
      if (request.method() === 'POST') report.network.blockedExternalPosts += 1;
      else report.network.blockedExternalGets += 1;
      await route.abort('blockedbyclient');
      return;
    }
    await route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('console', (message) => {
    if (message.type() === 'error' && !/Failed to load resource.*500/.test(message.text())) report.consoleErrors.push({ page: page.url(), text: message.text() });
  });
  page.on('pageerror', (error) => report.pageErrors.push({ page: page.url(), message: error.message }));
  return { context, page, network };
}

async function navigate(page, path = '/') {
  const response = await page.goto(url(path), { waitUntil: 'networkidle' });
  assert.equal(response?.status(), 200, `Unexpected HTTP status at ${path}`);
  await page.locator('h1').waitFor({ state: 'visible' });
}

async function openGeneral(page) {
  await page.locator('.hero-button').click();
  const dialog = page.locator('dialog.lead-dialog');
  await dialog.waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.activeElement?.getAttribute('name') === 'name');
  return dialog;
}

async function closeDialog(page) {
  await page.keyboard.press('Escape');
  await page.locator('dialog.lead-dialog').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.body.style.overflow !== 'hidden');
}

async function fillValid(form, name = 'Анна Тестовая') {
  await form.locator('input[name="name"]').fill(name);
  await form.locator('input[name="contact"]').fill('+1 202 555 0123');
  await form.locator('input[value="telegram"]').check();
  await form.locator('input[name="consent"]').check();
}

async function storage(page) {
  return page.evaluate(() => ({
    local: Object.fromEntries(Object.entries(localStorage)),
    session: Object.fromEntries(Object.entries(sessionStorage)),
  }));
}

try {
  const responsive = await createSession();
  for (const width of [360, 390, 768, 1024, 1440, 1920, 3840]) {
    await responsive.page.setViewportSize({ width, height: width < 768 ? 900 : 1000 });
    for (const [label, path] of [['home', '/'], ['service', '/uslugi/portrety-vrachey/'], ['project', '/proekty/stomalina/']]) {
      await check(`layout ${label} ${width}px: overflow and initial CTA`, async () => {
        await navigate(responsive.page, path);
        const metrics = await responsive.page.evaluate(() => {
          const width = document.documentElement.clientWidth;
          const cta = document.querySelector('.hero-button') || document.querySelector('.header-cta');
          const rect = cta?.getBoundingClientRect();
          return {
            width, documentWidth: document.documentElement.scrollWidth,
            bodyWidth: document.body.scrollWidth,
            cta: rect ? { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height } : null,
            overflow: [...document.querySelectorAll('main *')].filter((element) => {
              const box = element.getBoundingClientRect();
              return box.width > 0 && (box.left < -2 || box.right > width + 2);
            }).slice(0, 8).map((element) => ({ tag: element.tagName, className: String(element.className).slice(0, 100) })),
          };
        });
        assert.ok(metrics.documentWidth <= metrics.width + 1, JSON.stringify(metrics));
        assert.ok(metrics.bodyWidth <= metrics.width + 1, JSON.stringify(metrics));
        assert.ok(metrics.cta && metrics.cta.width > 0 && metrics.cta.height > 0, 'Initial CTA is missing or hidden.');
        assert.ok(metrics.cta.left >= 0 && metrics.cta.right <= metrics.width + 1 && metrics.cta.top >= 0 && metrics.cta.bottom <= 1000, JSON.stringify(metrics.cta));
        if (label === 'home' || (label === 'service' && width === 360) || (label === 'project' && width === 768)) await shot(responsive.page, `${label}-${width}`);
        return metrics;
      }, responsive.page);
    }
  }
  await responsive.context.close();

  const masthead = await createSession();
  await navigate(masthead.page);
  await check('home masthead: full bleed, navigation inside hero, only three controls after 120px', async () => {
    const geometry = await masthead.page.evaluate(() => {
      const box = (selector) => {
        const rect = document.querySelector(selector).getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      };
      return { width: document.documentElement.clientWidth, hero: box('.hero'), header: box('.site-header'), photo: box('.hero-picture'), copy: box('.hero-copy') };
    });
    assert.equal(geometry.hero.left, 0);
    assert.equal(geometry.hero.right, geometry.width);
    assert.equal(geometry.hero.top, 0);
    assert.ok(geometry.header.top >= geometry.hero.top && geometry.header.bottom <= geometry.hero.bottom);
    assert.ok(await masthead.page.locator('.site-nav').isVisible());
    assert.equal(await masthead.page.locator('.floating-controls').isVisible(), false);
    await masthead.page.evaluate(() => window.scrollTo(0, 121));
    await masthead.page.waitForFunction(() => document.querySelector('.site-header')?.classList.contains('is-scrolled'));
    await masthead.page.locator('.floating-menu').waitFor({ state: 'visible' });
    assert.equal(await masthead.page.locator('#site-navigation').isVisible(), false);
    assert.ok(await masthead.page.locator('.floating-menu').isVisible());
    assert.equal(await masthead.page.locator('.header-cta').isVisible(), false);
    assert.equal(await masthead.page.locator('.site-header').evaluate((element) => element.inert), true);
    assert.equal(await masthead.page.locator('.floating-controls>button,.floating-controls>a').count(), 3);
    await shot(masthead.page, 'collapsed-masthead');
    return geometry;
  }, masthead.page);
  await check('desktop compact menu: keyboard open, close-button focus, Escape, focus trap and backdrop close', async () => {
    const toggle = masthead.page.locator('.floating-menu');
    const close = masthead.page.locator('#site-navigation .navigation-close');
    await toggle.focus();
    await masthead.page.keyboard.press('Enter');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.ok(await close.evaluate((element) => element === document.activeElement));
    await masthead.page.keyboard.press('Escape');
    await masthead.page.waitForFunction(() => document.querySelector('.floating-menu')?.getAttribute('aria-expanded') === 'false');
    assert.ok(await toggle.evaluate((element) => element === document.activeElement));
    await masthead.page.keyboard.press('ArrowDown');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.ok(await close.evaluate((element) => element === document.activeElement));
    await masthead.page.locator('#site-navigation a').last().focus();
    await masthead.page.keyboard.press('Tab');
    assert.ok(await masthead.page.locator('#site-navigation').evaluate(element => element.contains(document.activeElement)));
    await masthead.page.keyboard.press('Escape');
    await masthead.page.waitForFunction(() => !document.querySelector('#site-navigation')?.open);
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    await masthead.page.mouse.click(12, 450);
    await masthead.page.waitForFunction(() => document.querySelector('.floating-menu')?.getAttribute('aria-expanded') === 'false');
  }, masthead.page);
  await check('floating contacts: five confirmed links, Escape and outside close', async () => {
    const button = masthead.page.locator('.floating-contact');
    await button.click();
    assert.equal(await button.getAttribute('aria-expanded'), 'true');
    assert.equal(await masthead.page.locator('#quick-contacts a').count(), 5);
    await masthead.page.keyboard.press('Escape');
    assert.equal(await button.getAttribute('aria-expanded'), 'false');
    await button.click();
    await masthead.page.locator('h1').click();
    assert.equal(await button.getAttribute('aria-expanded'), 'false');
  }, masthead.page);
  await check('navigation inquiry: menu hands focus and scroll lock to the form', async () => {
    await masthead.page.evaluate(() => window.scrollTo(0, 300));
    await masthead.page.locator('.floating-menu').waitFor({ state: 'visible' });
    await masthead.page.locator('.floating-menu').click();
    await masthead.page.locator('.navigation-inquiry').click();
    await masthead.page.locator('dialog.lead-dialog').waitFor({ state: 'visible' });
    await masthead.page.waitForFunction(() => document.activeElement?.getAttribute('name') === 'name');
    assert.equal(await masthead.page.locator('#site-navigation').isVisible(), false);
    assert.equal(await masthead.page.evaluate(() => document.body.style.overflow), 'hidden');
    await closeDialog(masthead.page);
    assert.notEqual(await masthead.page.evaluate(() => document.body.style.overflow), 'hidden');
  }, masthead.page);
  await masthead.context.close();

  const noJs = await createSession({ width: 1440, height: 1000 }, { javaScriptEnabled: false });
  await navigate(noJs.page);
  await check('no JavaScript: main content, local photographs, navigation and package links remain usable', async () => {
    assert.ok(await noJs.page.locator('.site-nav').isVisible());
    assert.equal(await noJs.page.locator('h1').count(), 1);
    assert.equal(await noJs.page.locator('.service-story').count(), 6);
    assert.equal(await noJs.page.locator('.project-card').count(), 7);
    assert.equal(await noJs.page.locator('.price-card [href="#zayavka"]').count(), 3);
    const photograph = noJs.page.locator('.hero-picture img');
    assert.ok(await photograph.evaluate((element) => element.complete && element.naturalWidth > 0));
    assert.ok(await noJs.page.locator('.hero-button').isVisible());
    await shot(noJs.page, 'home-no-javascript');
  }, noJs.page);
  await noJs.context.close();

  const mobile = await createSession({ width: 390, height: 900 });
  await navigate(mobile.page);
  await check('mobile menu: open, Escape focus restore, anchor close', async () => {
    const toggle = mobile.page.locator('.site-header [data-menu-open]');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.ok(await mobile.page.locator('#site-navigation').isVisible());
    await shot(mobile.page, 'mobile-menu');
    await mobile.page.keyboard.press('Escape');
    await mobile.page.waitForFunction(() => document.querySelector('.site-header [data-menu-open]')?.getAttribute('aria-expanded') === 'false');
    assert.ok(await toggle.evaluate((element) => element === document.activeElement));
    await toggle.click();
    await mobile.page.locator('#site-navigation a[href="/#stoimost"]').click();
    await mobile.page.waitForURL((location) => location.hash === '#stoimost');
    await mobile.page.waitForFunction(() => document.querySelector('.site-header [data-menu-open]')?.getAttribute('aria-expanded') === 'false');
    const price = await mobile.page.locator('#stoimost').boundingBox();
    assert.ok(price && price.y >= -2 && price.y < 250, `Anchor position ${JSON.stringify(price)}`);
  }, mobile.page);
  await check('mobile lead form: visible fields and submit fit the viewport horizontally', async () => {
    const dialog = await openGeneral(mobile.page);
    for (const selector of ['input[name="name"]', 'input[name="contact"]', 'input[name="consent"]', 'button[type="submit"]']) {
      const element = dialog.locator(selector);
      await element.scrollIntoViewIfNeeded();
      const box = await element.boundingBox();
      assert.ok(box && box.x >= -1 && box.x + box.width <= 391, `${selector}: ${JSON.stringify(box)}`);
    }
    await shot(mobile.page, 'mobile-form');
    await closeDialog(mobile.page);
  }, mobile.page);
  await mobile.context.close();

  const forms = await createSession();
  await navigate(forms.page);
  await check('pricing dialogs: all preselected packages and change package', async () => {
    for (const id of ['minimal', 'base', 'full']) {
      const trigger = forms.page.locator(`.price-card [data-package="${id}"]`);
      await trigger.click();
      const dialog = forms.page.locator('dialog.lead-dialog');
      await dialog.waitFor({ state: 'visible' });
      assert.equal(await dialog.getByLabel('Выбранный пакет', { exact: true }).inputValue(), id);
      if (id === 'minimal') {
        await dialog.getByLabel('Выбранный пакет', { exact: true }).selectOption('full');
        assert.equal(await dialog.getByLabel('Выбранный пакет', { exact: true }).inputValue(), 'full');
      }
      await closeDialog(forms.page);
      assert.ok(await trigger.evaluate((element) => element === document.activeElement));
    }
  }, forms.page);
  await check('general dialog: no package, focus trap, Escape and focus restoration', async () => {
    const dialog = await openGeneral(forms.page);
    assert.equal(await dialog.getByLabel('Выбранный пакет', { exact: true }).count(), 0);
    const focusable = dialog.locator('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled])');
    const last = focusable.last();
    await last.focus();
    await forms.page.keyboard.press('Tab');
    assert.ok(await focusable.first().evaluate((element) => element === document.activeElement), await forms.page.evaluate(() => `After Tab: ${document.activeElement?.tagName}.${document.activeElement?.className}`));
    await forms.page.keyboard.press('Shift+Tab');
    assert.ok(await last.evaluate((element) => element === document.activeElement));
    await closeDialog(forms.page);
    assert.equal(await forms.page.locator('.header-cta:focus,.hero-button:focus').count(), 1);
  }, forms.page);
  await check('form validation: consent, invalid fields, focus and international phone', async () => {
    const dialog = await openGeneral(forms.page);
    const submit = dialog.locator('button[type="submit"]');
    assert.ok(await submit.isDisabled());
    await dialog.locator('input[name="consent"]').check();
    assert.ok(await submit.isEnabled());
    await submit.click();
    assert.ok(await dialog.locator('input[name="name"]').evaluate((element) => element === document.activeElement));
    assert.equal(await dialog.locator('input[name="name"]').getAttribute('aria-invalid'), 'true');
    await dialog.locator('input[name="name"]').fill('Анна2');
    await submit.click();
    assert.equal(await dialog.locator('input[name="name"]').getAttribute('aria-invalid'), 'true');
    await dialog.locator('input[name="name"]').fill('Анна');
    await dialog.locator('input[name="contact"]').fill('123');
    await submit.click();
    assert.ok(await dialog.locator('input[name="contact"]').evaluate((element) => element === document.activeElement));
    assert.equal(await dialog.locator('input[name="contact"]').getAttribute('aria-invalid'), 'true');
    await dialog.locator('input[name="contact"]').fill('8 (999) 123-45-67');
    assert.equal((await dialog.locator('input[name="contact"]').inputValue()).replace(/\D/g, ''), '9991234567');
    await dialog.locator('input[name="contact"]').fill('+1 202 555 0123');
    assert.equal(await dialog.locator('.lead-country').count(), 0);
    assert.equal(await dialog.locator('.lead-phone-prefix').innerText(), '+1');
    assert.equal((await dialog.locator('input[name="contact"]').inputValue()).replace(/\D/g, ''), '2025550123');
    await dialog.locator('input[name="consent"]').uncheck();
    assert.ok(await submit.isDisabled());
    assert.equal(forms.network.posts.length, 0, 'Invalid data must not reach the mock endpoint.');
    for (const path of ['privacy', 'consent']) {
      const legal = dialog.locator(`a[href="/${path}/"]`);
      const url=forms.page.url();await legal.click();const document=forms.page.locator('.legal-dialog[open]');await document.waitFor();await document.locator('.legal-dialog-section').first().waitFor();assert.equal(forms.page.url(),url);await document.locator('.legal-dialog-close').click();await document.waitFor({state:'hidden'});assert.equal(await dialog.isVisible(),true);
    }
    await closeDialog(forms.page);
  }, forms.page);
  await check('HTTP 500 retains fields; changed package retry succeeds; thank-you and non-PII storage', async () => {
    await forms.page.locator('.price-card [data-package="base"]').click();
    const dialog = forms.page.locator('dialog.lead-dialog');
    await dialog.waitFor({ state: 'visible' });
    await dialog.getByLabel('Выбранный пакет', { exact: true }).selectOption('full');
    await fillValid(dialog);
    forms.network.mode = 'error';
    await dialog.locator('button[type="submit"]').click();
    await dialog.getByRole('alert').waitFor({ state: 'visible' });
    assert.equal(await dialog.locator('input[name="name"]').inputValue(), 'Анна Тестовая');
    assert.equal((await dialog.locator('input[name="contact"]').inputValue()).replace(/\D/g, ''), '2025550123');
    assert.ok(!forms.page.url().includes('thankyou'));
    assert.equal((await storage(forms.page)).session['photoprobiz:lead-success'], undefined);
    await shot(forms.page, 'form-http500');
    const first = forms.network.posts.at(-1).payload;
    assert.equal(first.packageName, 'Полный');
    assert.equal(first.formId, 'modal-package-full');
    assert.equal(first.contact, '+12025550123');
    assert.equal(first.contactMethod, 'telegram');
    assert.equal(first.consent, true);
    assert.ok(Number.isFinite(Date.parse(first.consentAcceptedAt)));
    forms.network.mode = 'success';
    await dialog.locator('button[type="submit"]').click();
    await forms.page.waitForURL(url('/thankyou/'));
    assert.equal(forms.network.posts.at(-1).payload.submissionId, first.submissionId, 'A retry must retain the submission ID.');
    const saved = await storage(forms.page);
    assert.deepEqual(JSON.parse(saved.session['photoprobiz:lead-success']), { status: 'success', mode: 'remote' });
    assert.ok(!JSON.stringify(saved).includes('Анна') && !JSON.stringify(saved).includes('2025550123'), 'Storage must not retain name or phone.');
    assert.equal(new URL(forms.page.url()).search, '');
    await shot(forms.page, 'thankyou');
  }, forms.page);
  await forms.context.close();

  const inline = await createSession();
  await navigate(inline.page);
  await check('inline general form omits package; HTTP 500 stays retryable', async () => {
    const form = inline.page.locator('form.lead-form--inline');
    await form.scrollIntoViewIfNeeded();
    await inline.page.waitForFunction(() => document.querySelector('form.lead-form--inline')?.closest('astro-island')?.hasAttribute('ssr') === false);
    assert.equal(await form.getByLabel('Выбранный пакет', { exact: true }).count(), 0);
    await fillValid(form);
    await form.locator('button[type="submit"]').click();
    await form.getByRole('alert').waitFor({ state: 'visible' });
    const payload = inline.network.posts.at(-1).payload;
    assert.equal(payload.source, 'inline');
    assert.equal(payload.formId, 'homepage-inline');
    assert.equal(Object.hasOwn(payload, 'packageName'), false);
    assert.equal(await form.locator('input[name="name"]').inputValue(), 'Анна Тестовая');
  }, inline.page);
  await inline.context.close();

  const guard = await createSession();
  await navigate(guard.page);
  await check('rapid double click sends one mocked request and general modal omits package', async () => {
    const dialog = await openGeneral(guard.page);
    await fillValid(dialog);
    guard.network.mode = 'pending';
    await dialog.locator('button[type="submit"]').dblclick();
    await guard.page.waitForFunction(() => document.querySelector('form[aria-busy="true"]') !== null);
    await sleep(150);
    assert.equal(guard.network.posts.length, 1);
    const payload = guard.network.posts[0].payload;
    assert.equal(payload.formId, 'modal-general');
    assert.equal(Object.hasOwn(payload, 'packageName'), false);
    assert.ok(await dialog.locator('button[type="submit"]').isDisabled());
    assert.ok(await dialog.locator('input[name="name"]').isDisabled());
    for (const pending of guard.network.pending.splice(0)) await pending.fulfill({ status: 500, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': base.origin }, body: '{"ok":false}' });
    await dialog.getByRole('alert').waitFor({ state: 'visible' });
    await closeDialog(guard.page);
  }, guard.page);
  await guard.context.close();

  const timeout = await createSession();
  await navigate(timeout.page);
  await check('mocked hanging request times out after 12s and retains fields', async () => {
    const dialog = await openGeneral(timeout.page);
    await fillValid(dialog);
    timeout.network.mode = 'pending';
    if (timeout.page.clock?.install) await timeout.page.clock.install();
    await dialog.locator('button[type="submit"]').click();
    await timeout.page.waitForFunction(() => document.querySelector('form[aria-busy="true"]') !== null);
    assert.equal(timeout.network.posts.length, 1);
    if (timeout.page.clock?.fastForward) await timeout.page.clock.fastForward(12_100);
    await dialog.getByRole('alert').filter({ hasText: 'Сервер долго не отвечает' }).waitFor({ state: 'visible', timeout: 15_000 });
    assert.equal(await dialog.locator('input[name="name"]').inputValue(), 'Анна Тестовая');
    assert.equal((await dialog.locator('input[name="contact"]').inputValue()).replace(/\D/g, ''), '2025550123');
    assert.ok(await dialog.locator('button[type="submit"]').isEnabled());
    await shot(timeout.page, 'form-timeout');
  }, timeout.page);
  for (const pending of timeout.network.pending.splice(0)) { try { await pending.abort('blockedbyclient'); } catch { /* Fetch was already aborted by its timeout. */ } }
  await timeout.context.close();

  const other = await createSession();
  await navigate(other.page);
  await check('FAQ opens and closes via keyboard', async () => {
    const faq = other.page.locator('.faq-list details').first();
    const summary = faq.locator('summary');
    await summary.focus();
    await other.page.keyboard.press('Enter');
    assert.equal(await faq.getAttribute('open'), '');
    assert.ok(await faq.locator('.faq-answer').isVisible());
    await shot(other.page, 'faq-open');
    await other.page.keyboard.press('Enter');
    assert.equal(await faq.getAttribute('open'), null);
  }, other.page);
  await check('portfolio manifest excludes photos 20 and 207 and keeps 250 stable IDs', async () => {
    const photos = JSON.parse(await readFile(resolve('src/data/photos.json'), 'utf8'));
    const list = Array.isArray(photos) ? photos : photos.photos;
    assert.equal(list.length, 250);
    assert.ok(!list.some((photo) => photo.id === 20 || photo.id === 207));
    assert.equal(new Set(list.map((photo) => photo.id)).size, 250);
    await navigate(other.page, '/proekty/stomalina/');
    assert.equal(await other.page.locator('.project-gallery a[data-gallery="project-stomalina"]').count(), 50);
    assert.equal(await other.page.locator('.hero-photo-link[data-gallery="project-stomalina"]').count(), 1);
    assert.equal(await other.page.locator('a[href*="DSC03110"]').count(), 0);
  }, other.page);

  await check('gallery desktop: right thumbnails, image fit, arrows, thumb selection, hide and show', async () => {
    const trigger = other.page.locator('a[data-gallery="project-stomalina"]').first();
    await trigger.click();
    const viewer = other.page.locator('.gallery-viewer');
    await viewer.waitFor({ state: 'visible' });
    await other.page.waitForFunction(() => {
      const image = document.querySelector('[data-viewer-image]');
      return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
    });
    assert.equal((await viewer.locator('[data-viewer-counter]').textContent()).trim(), '1 / 50');
    assert.equal(await viewer.locator('.gallery-viewer-thumbnail').count(), 50);
    const side = await viewer.locator('[data-viewer-sidebar]').boundingBox();
    const stage = await viewer.locator('[data-viewer-stage]').boundingBox();
    assert.ok(side && stage && side.x >= stage.x + stage.width - 2, `Sidebar must be on the right: ${JSON.stringify({ side, stage })}`);
    const imageFit = await viewer.locator('[data-viewer-image]').evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, fit: getComputedStyle(element).objectFit };
    });
    assert.equal(imageFit.fit, 'contain');
    assert.ok(imageFit.left >= 0 && imageFit.right <= 1441 && imageFit.top >= 0 && imageFit.bottom <= 1001);
    await shot(other.page, 'gallery-desktop');
    await other.page.keyboard.press('ArrowRight');
    assert.equal((await viewer.locator('[data-viewer-counter]').textContent()).trim(), '2 / 50');
    await viewer.getByRole('button', { name: 'Предыдущая фотография', exact: true }).click();
    assert.equal((await viewer.locator('[data-viewer-counter]').textContent()).trim(), '1 / 50');
    await viewer.locator('.gallery-viewer-thumbnail').nth(5).click();
    assert.equal((await viewer.locator('[data-viewer-counter]').textContent()).trim(), '6 / 50');
    assert.equal(await viewer.locator('.gallery-viewer-thumbnail').nth(5).getAttribute('aria-current'), 'true');
    assert.equal(await viewer.locator('.gallery-viewer-thumbnail[aria-current="true"]').count(), 1);
    await other.page.keyboard.press('End');
    assert.equal((await viewer.locator('[data-viewer-counter]').textContent()).trim(), '50 / 50');
    await other.page.keyboard.press('Home');
    assert.equal((await viewer.locator('[data-viewer-counter]').textContent()).trim(), '1 / 50');
    const toggle = viewer.locator('[data-viewer-toggle-thumbnails]');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
    assert.equal(await viewer.locator('[data-viewer-sidebar]').isVisible(), false);
    const expanded = await viewer.locator('[data-viewer-stage]').boundingBox();
    assert.ok(expanded.width > stage.width);
    await shot(other.page, 'gallery-no-thumbnails');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
    await other.page.keyboard.press('Escape');
    await viewer.waitFor({ state: 'hidden' });
    assert.ok(await trigger.evaluate((element) => element === document.activeElement));
    assert.notEqual(await other.page.evaluate(() => document.body.style.overflow), 'hidden');
  }, other.page);
  await check('gallery fullscreen: native mode, first Escape returns to viewer, second closes', async () => {
    const trigger = other.page.locator('a[data-gallery="project-stomalina"]').first();
    await trigger.click();
    const viewer = other.page.locator('.gallery-viewer');
    await viewer.waitFor({ state: 'visible' });
    const supported = await other.page.evaluate(() => document.fullscreenEnabled);
    await viewer.locator('[data-viewer-fullscreen]').click();
    if (supported) {
      await other.page.waitForFunction(() => document.fullscreenElement?.hasAttribute('data-viewer-shell'));
      assert.equal(await viewer.locator('[data-viewer-fullscreen]').getAttribute('aria-pressed'), 'true');
      await shot(other.page, 'gallery-fullscreen');
      await other.page.keyboard.press('Escape');
      await other.page.waitForFunction(() => document.fullscreenElement === null);
      assert.ok(await viewer.isVisible());
    } else {
      assert.match(await viewer.locator('[data-viewer-status]').textContent(), /недоступен|не разрешил/);
    }
    await other.page.keyboard.press('Escape');
    await viewer.waitFor({ state: 'hidden' });
    assert.ok(await trigger.evaluate((element) => element === document.activeElement));
    return { nativeFullscreenSupported: supported };
  }, other.page);
  await other.context.close();

  const touch = await createSession({ width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  await navigate(touch.page, '/proekty/zubfeya/');
  await check('gallery mobile: fits viewport, touch swipe advances, Escape restores focus', async () => {
    const trigger = touch.page.locator('a[data-gallery="project-zubfeya"]').first();
    await trigger.click();
    const viewer = touch.page.locator('.gallery-viewer');
    await viewer.waitFor({ state: 'visible' });
    assert.equal((await viewer.locator('[data-viewer-counter]').textContent()).trim(), '1 / 30');
    await touch.page.waitForFunction(() => document.querySelector('[data-viewer-stage]')?.getAttribute('aria-busy') === 'false');
    const box = await viewer.locator('[data-viewer-stage]').boundingBox();
    assert.ok(box && box.x >= -1 && box.x + box.width <= 391 && box.y >= 0 && box.y + box.height <= 845, JSON.stringify(box));
    const cdp = await touch.context.newCDPSession(touch.page);
    const startX = box.x + box.width * 0.8;
    const endX = box.x + box.width * 0.2;
    const y = box.y + box.height * 0.5;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: startX, y }] });
    for (let step = 1; step <= 5; step++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: startX + (endX - startX) * step / 5, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await touch.page.waitForFunction(() => document.querySelector('[data-viewer-counter]')?.textContent?.trim() === '2 / 30');
    await shot(touch.page, 'gallery-mobile-swipe');
    await viewer.locator('[data-viewer-toggle-thumbnails]').click();
    await viewer.locator('[data-viewer-sidebar]').waitFor({ state: 'hidden' });
    await shot(touch.page, 'gallery-mobile-hidden-thumbs');
    await touch.page.keyboard.press('Escape');
    await viewer.waitFor({ state: 'hidden' });
    assert.ok(await trigger.evaluate((element) => element === document.activeElement));
  }, touch.page);
  await touch.context.close();
  await check('browser runtime: no uncaught exceptions or hydration errors', async () => {
    assert.equal(report.pageErrors.length, 0, JSON.stringify(report.pageErrors.map(({ message }) => message.slice(0, 180))));
  });
  await check('network safety: zero external POSTs continued to a real server', async () => {
    assert.equal(report.network.externalPostContinued, 0);
  });
} catch (error) {
  report.checks.push({ name: 'QA runner', status: 'failed', error: error instanceof Error ? error.stack : String(error) });
} finally {
  for (const context of contexts) { try { await context.close(); } catch { /* Already closed. */ } }
  await browser.close();
  report.finishedAt = new Date().toISOString();
  report.summary = {
    passed: report.checks.filter((item) => item.status === 'passed').length,
    failed: report.checks.filter((item) => item.status === 'failed').length,
    skipped: report.checks.filter((item) => item.status === 'skipped').length,
    externalPostContinued: report.network.externalPostContinued,
  };
  const reportPath = resolve(output, `qa-${suffix}-results.json`);
  await writeFile(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...report.summary, reportPath }, null, 2));
  process.exitCode = report.summary.failed || report.network.externalPostContinued ? 1 : 0;
}
