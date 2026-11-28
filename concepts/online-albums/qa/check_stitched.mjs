import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  if (!process.argv[i].startsWith('--') || !process.argv[i + 1] || process.argv[i + 1].startsWith('--')) {
    throw new Error('Use --url <address> --playwright-module <module path> [--browser-path <Edge path>] [--output <directory>]');
  }
  args[process.argv[i].slice(2)] = process.argv[i + 1];
}
const modulePath = args['playwright-module'] || process.env.PLAYWRIGHT_MODULE_PATH;
if (!modulePath) throw new Error('Pass --playwright-module or set PLAYWRIGHT_MODULE_PATH.');
const { chromium } = createRequire(import.meta.url)(modulePath);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = new URL(args.url || 'http://127.0.0.1:8773/concepts/online-albums/');
if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Serve the page over HTTP.');
if (!url.pathname.endsWith('/')) url.pathname += '/';
const output = path.resolve(args.output || path.join(projectRoot, '../../output/album-warm/stitched'));
const viewports = [[1440, 1300], [1440, 900], [1024, 768], [375, 812], [320, 568]];
const sourceFiles = ['index.html', 'styles.css', 'album.css', 'stitched-ui.css', 'app.js'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hashes = async () => Object.fromEntries(await Promise.all(sourceFiles.map(async name => [name, sha(await fs.readFile(path.join(projectRoot, name)))])));
const results = { startedAt: new Date().toISOString(), url: url.href, viewports, sourceHashesBefore: await hashes(), servedCss: [], checks: [], scenarios: [], consoleErrors: [], badResponses: [], requestErrors: [] };
await fs.mkdir(output, { recursive: true });

function check(name, pass, details) {
  results.checks.push({ name, pass: Boolean(pass), ...(details === undefined ? {} : { details }) });
}

async function metrics(page) {
  return page.evaluate(() => {
    const reader = document.querySelector('#album-reader');
    const stage = document.querySelector('#reader-stage');
    const article = stage.querySelector('.album-page');
    const image = article.querySelector('.page-art');
    const bounds = element => {
      const { top, bottom, left, right, width, height } = element.getBoundingClientRect();
      return { top, bottom, left, right, width, height };
    };
    const stageStyle = getComputedStyle(stage);
    const readerStyle = getComputedStyle(reader);
    const padding = parseFloat(stageStyle.paddingTop) + parseFloat(stageStyle.paddingBottom);
    const controls = [...reader.querySelectorAll('.reader-header, .reader-controls, .reader-pages, button')].filter(element => element.getClientRects().length).map(bounds);
    const shortText = ['.wordmark', '.hero h1', '#reader-title', '.page-accessible-title', '[data-reader-prev]', '[data-reader-next]'].map(selector => ({ selector, family: getComputedStyle(document.querySelector(selector)).fontFamily }));
    const texture = ['body', '#album-reader', '#reader-stage', '#album-reader .reader-header'].map(selector => ({ selector, background: getComputedStyle(document.querySelector(selector)).backgroundImage }));
    const oldScroll = stage.scrollTop;
    stage.scrollTop = stage.scrollHeight;
    const canScroll = stage.scrollTop > 0;
    stage.scrollTop = oldScroll;
    return {
      reader: bounds(reader), stage: bounds(stage), article: bounds(article), image: bounds(image),
      naturalAspect: image.naturalWidth / image.naturalHeight, controls, shortText, texture,
      clientHeight: stage.clientHeight, scrollHeight: stage.scrollHeight, overflow: stageStyle.overflowY,
      contentFits: stage.scrollHeight <= stage.clientHeight + 2, canScroll,
      emptyStage: stage.clientHeight - padding - article.getBoundingClientRect().height,
      unassignedHeight: reader.clientHeight - [...reader.children].reduce((sum, child) => sum + child.getBoundingClientRect().height, 0) - parseFloat(readerStyle.paddingTop) - parseFloat(readerStyle.paddingBottom),
      documentWidth: document.documentElement.scrollWidth,
      caveatLoaded: document.fonts.check('25px Caveat', 'Альбом'),
    };
  });
}

let browser;
const responseTasks = [];
try {
  browser = await chromium.launch({ headless: true, ...(args['browser-path'] ? { executablePath: args['browser-path'] } : { channel: 'msedge' }), args: ['--disable-gpu'] });
  results.browser = browser.version();
  for (const [width, height] of viewports) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'no-preference' });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => results.consoleErrors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') results.consoleErrors.push(message.text()); });
    page.on('requestfailed', request => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') results.requestErrors.push({ url: request.url(), error: request.failure()?.errorText }); });
    page.on('response', response => {
      if (response.status() >= 400) results.badResponses.push({ url: response.url(), status: response.status() });
      if (new URL(response.url()).pathname.endsWith('.css')) {
        responseTasks.push(response.body().then(bytes => results.servedCss.push({ viewport: `${width}x${height}`, url: response.url(), sha256: sha(bytes) })).catch(error => results.requestErrors.push({ url: response.url(), error: error.message })));
      }
    });
    await page.goto(url.href, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    if (width === 1440 && height === 1300) {
      const core = ['index.html', 'styles.css', 'album.css', 'stitched-ui.css', 'app.js', 'albums.js', 'assets/materials/linen.webp', 'assets/fonts/caveat-cyrillic-400-normal.woff2', 'assets/fonts/onest-cyrillic-400-normal.woff2'];
      const responses = await Promise.all(core.map(async name => {
        const response = await context.request.get(new URL(name, url).href);
        return { name, status: response.status() };
      }));
      check('Core assets return HTTP 200', responses.every(response => response.status === 200), responses);
    }
    for (const theme of ['sunny', 'home', 'night']) {
      const label = `${width}x${height}/${theme}`;
      const scenario = { label };
      results.scenarios.push(scenario);
      try {
        const opener = page.locator(`[data-open-album="${theme}"]`).first();
        await opener.click();
        await page.locator('#album-reader').waitFor({ state: 'visible' });
        await page.locator('.reader-pages [data-page-index="1"]').click();
        await page.locator('#reader-stage .page-art').evaluate(image => image.decode());
        await page.waitForFunction(() => !document.querySelector('#album-reader').hasAttribute('data-turn'));
        const state = scenario.metrics = await metrics(page);
        check(`${label}: viewport bounds`, state.reader.height <= height + 1 && state.reader.top >= -1 && state.reader.bottom <= height + 1 && state.documentWidth <= width + 1, state.reader);
        check(`${label}: controls stay inside`, state.controls.every(box => box.top >= state.reader.top - 1 && box.bottom <= state.reader.bottom + 1 && box.left >= state.reader.left - 1 && box.right <= state.reader.right + 1));
        check(`${label}: stage remains a usable scrollport`, state.clientHeight > 0 && ['auto', 'scroll'].includes(state.overflow) && (state.contentFits || state.canScroll), { clientHeight: state.clientHeight, scrollHeight: state.scrollHeight, canScroll: state.canScroll });
        check(`${label}: whole book keeps its 3:2 aspect`, state.image.width > 0 && state.image.height > 0 && Math.abs(state.naturalAspect - 1.5) < .02 && Math.abs(state.image.width / state.image.height - 1.5) < .02, state.image);
        check(`${label}: no unused minimum-height shell`, state.unassignedHeight < 8, state.unassignedHeight);
        check(`${label}: Caveat titles and short controls`, state.caveatLoaded && state.shortText.every(item => /Caveat/i.test(item.family)), state.shortText);
        check(`${label}: real linen backgrounds`, state.texture.every(item => item.background.includes(new URL('assets/materials/linen.webp', url).href)), state.texture);
        if (width === 1440 && height === 1300) {
          check(`${label}: no large blank below the book`, state.emptyStage < 48, state.emptyStage);
          check(`${label}: content-fitting reader stays compact`, !state.contentFits || state.reader.height < height - 80, { contentFits: state.contentFits, height: state.reader.height });
        }
        const screenshot = `${width}x${height}-${theme}-page02.png`;
        await page.screenshot({ path: path.join(output, screenshot), animations: 'disabled' });
        scenario.screenshot = screenshot;
        if (width <= 900) {
          await page.locator('#reader-zoom-toggle').click();
          const zoom = scenario.zoom = await page.evaluate(() => {
            const stage = document.querySelector('#reader-stage');
            const leaves = document.querySelector('#reader-leaves');
            stage.scrollTop = stage.scrollHeight;
            return { expanded: document.querySelector('#reader-zoom-toggle').getAttribute('aria-expanded'), visible: !leaves.hidden && leaves.getBoundingClientRect().height > 0, leaves: leaves.children.length, scrollTop: stage.scrollTop, scrollHeight: stage.scrollHeight, clientHeight: stage.clientHeight };
          });
          check(`${label}: enlarged leaves remain reachable by scrolling`, zoom.expanded === 'true' && zoom.visible && zoom.leaves === 2 && zoom.scrollHeight > zoom.clientHeight && zoom.scrollTop > 0, zoom);
          const zoomState = await metrics(page);
          check(`${label}: enlarged book keeps controls inside`, zoomState.reader.bottom <= height + 1 && zoomState.controls.every(box => box.top >= zoomState.reader.top - 1 && box.bottom <= zoomState.reader.bottom + 1));
        }
        await page.emulateMedia({ forcedColors: 'active' });
        const headings = await page.locator('.hero h1, .hero h1 em, #reader-title, .page-accessible-title').evaluateAll(elements => elements.map(element => {
          const style = getComputedStyle(element);
          return { text: element.textContent.trim(), color: style.color, fill: style.webkitTextFillColor };
        }));
        const transparent = color => color === 'transparent' || /^rgba\([^)]*,\s*0(?:\.0+)?\s*\)$/.test(color);
        check(`${label}: forced-colors headings stay opaque`, headings.length >= 3 && headings.every(item => !transparent(item.color) && !transparent(item.fill)), headings);
        await page.emulateMedia({ forcedColors: 'none' });
        await page.keyboard.press('Escape');
        check(`${label}: Escape restores opener focus`, await opener.evaluate(element => document.activeElement === element) && !(await page.locator('#album-reader').evaluate(element => element.open)));
      } catch (error) {
        check(`${label}: scenario completed`, false, error.stack || error.message);
        await page.emulateMedia({ forcedColors: 'none' });
        if (await page.locator('#album-reader').evaluate(element => element.open)) await page.keyboard.press('Escape');
      }
    }
    await page.waitForLoadState('networkidle');
    await context.close();
  }
} catch (error) {
  check('Browser run completed', false, error.stack || error.message);
} finally {
  await Promise.all(responseTasks);
  await browser?.close();
  check('No browser or HTTP errors', !results.consoleErrors.length && !results.badResponses.length && !results.requestErrors.length, { console: results.consoleErrors, responses: results.badResponses, requests: results.requestErrors });
  results.sourceHashesAfter = await hashes();
  results.changedSources = sourceFiles.filter(name => results.sourceHashesBefore[name] !== results.sourceHashesAfter[name]);
  results.failed = results.checks.filter(item => !item.pass).length;
  results.status = results.failed ? 'FAIL' : results.changedSources.length ? 'STALE' : 'PASS';
  results.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'stitched-results.json'), JSON.stringify(results, null, 2) + '\n');
}
console.log(JSON.stringify({ status: results.status, checks: results.checks.length, failed: results.failed, screenshots: results.scenarios.filter(item => item.screenshot).length, changedSources: results.changedSources, output }));
process.exitCode = results.status === 'PASS' ? 0 : results.status === 'STALE' ? 2 : 1;
