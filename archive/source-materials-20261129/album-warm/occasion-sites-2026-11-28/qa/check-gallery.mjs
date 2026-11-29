import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const modulePath = process.argv[2] || process.env.PLAYWRIGHT_MODULE_PATH;
if (!modulePath) throw new Error('Pass the installed Playwright module path.');
const { chromium } = require(modulePath);
const output = path.dirname(fileURLToPath(import.meta.url));
const series = path.dirname(output);
const manifest = JSON.parse(await fs.readFile(path.join(series, 'manifest.json'), 'utf8'));
const result = { date: new Date().toISOString(), checks: [], console: [], failedResponses: [] };
const check = (name, data) => result.checks.push({ name, ...data });
const digest = buffer => createHash('sha256').update(buffer).digest('hex');

for (const entry of manifest.entries) {
  const response = await fetch(`http://127.0.0.1:8793/output/album-warm/occasion-sites-2026-11-28/${entry.file}`);
  assert.equal(response.status, 200);
  const remote = Buffer.from(await response.arrayBuffer());
  const local = await fs.readFile(path.join(series, entry.file));
  assert.equal(digest(remote), digest(local));
  check('image HTTP 200 and SHA-256', { file: entry.file, sha256: digest(local) });
}

const browser = await chromium.launch({ headless: true, executablePath: '<local-path-9ddc83af9fa3> Files (x86)/Microsoft/Edge/Application/msedge.exe' });
try {
  const page = await browser.newPage();
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type())) result.console.push({ type: message.type(), text: message.text() });
  });
  page.on('pageerror', error => result.console.push({ type: 'pageerror', text: error.message }));
  page.on('response', response => {
    if (response.status() >= 400) result.failedResponses.push({ url: response.url(), status: response.status() });
  });
  for (const [width, height, columns] of [[1440, 900, 2], [375, 812, 1]]) {
    await page.setViewportSize({ width, height });
    await page.goto('http://127.0.0.1:8794/?view=occasion-sites#grid');
    const cards = page.locator('#grid .card');
    await cards.first().waitFor();
    assert.equal(await cards.count(), 10);
    const layout = await page.evaluate(async () => {
      const images = [...document.querySelectorAll('#grid img')];
      for (const img of images) img.loading = 'eager';
      await Promise.all(images.map(img => img.decode()));
      return {
        columns: getComputedStyle(document.querySelector('#grid')).gridTemplateColumns.split(' ').length,
        overflow: document.documentElement.scrollWidth > innerWidth,
        images: images.map(img => ({ width: img.naturalWidth, height: img.naturalHeight, ratio: img.clientWidth / img.clientHeight }))
      };
    });
    assert.equal(layout.columns, columns);
    assert.equal(layout.overflow, false);
    for (const img of layout.images) {
      assert.equal(img.width, 1024);
      assert.equal(img.height, 1536);
      assert.ok(Math.abs(img.ratio - 2 / 3) < 0.01);
    }
    check('layout and uncropped images', { width, columns, images: layout.images.length, overflow: layout.overflow });

    for (const theme of new Set(manifest.entries.map(entry => entry.theme))) {
      await page.locator('#search').fill(theme);
      assert.equal(await cards.count(), 2);
      check('theme search', { width, theme, count: 2 });
    }
    await page.locator('#search').fill('вариант А');
    assert.equal(await cards.count(), 5);
    await page.locator('#search').fill('');
    assert.equal(await cards.count(), 10);
    check('variant search and clear', { width, variantCount: 5, clearCount: 10 });

    const titles = await cards.locator('.caption strong').allTextContents();
    await cards.first().focus();
    await cards.first().press('Enter');
    for (let index = 0; index < 10; index++) {
      assert.equal(await page.locator('#large').getAttribute('alt'), titles[index]);
      await page.locator('#large').evaluate(img => img.decode());
      await page.locator('#next').click();
    }
    assert.equal(await page.locator('#large').getAttribute('alt'), titles[0]);
    await page.locator('#prev').click();
    assert.equal(await page.locator('#large').getAttribute('alt'), titles[9]);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#modal').evaluate(dialog => dialog.open), false);
    assert.equal(await cards.first().evaluate(card => document.activeElement === card), true);
    check('modal full cycle, wrap, Enter, Escape and focus', { width, count: 10 });

    await page.locator('#grid').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, `gallery-${width}.png`), fullPage: true });
  }
  await page.goto('http://127.0.0.1:8794/?view=album-variations#grid');
  assert.equal(await page.locator('#grid .card').count(), 36);
  await page.goto('http://127.0.0.1:8794/?view=album-references#grid');
  assert.equal(await page.locator('#grid .card').count(), 56);
  check('existing album routes', { variations: 36, references: 56 });
  assert.deepEqual(result.console, []);
  assert.deepEqual(result.failedResponses, []);
  result.status = 'PASS';
} catch (error) {
  result.status = 'FAIL';
  result.error = error.stack;
  process.exitCode = 1;
} finally {
  await browser.close();
  await fs.writeFile(path.join(output, 'gallery-results.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
}
