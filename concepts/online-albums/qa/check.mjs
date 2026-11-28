import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  const name = process.argv[index];
  const value = process.argv[index + 1];
  if (!name.startsWith('--') || !value || value.startsWith('--')) {
    throw new Error('Use --url <address> --playwright-module <module path> [--browser-path <Edge path>] [--output <directory>]');
  }
  args[name.slice(2)] = value;
}

const modulePath = args['playwright-module'] || process.env.PLAYWRIGHT_MODULE_PATH;
if (!modulePath) throw new Error('Pass --playwright-module with an installed Playwright module, or set PLAYWRIGHT_MODULE_PATH.');
const { chromium } = require(modulePath);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = path.resolve(projectRoot, '../..');
const url = new URL(args.url || 'http://127.0.0.1:8866/');
if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Serve the prototype over HTTP and pass its address with --url.');
if (!url.pathname.endsWith('/')) url.pathname += '/';
const output = args.output ? path.resolve(args.output) : path.join(repositoryRoot, 'output/album-warm');
const previews = path.join(output, 'previews');
const sizes = [[1440, 900], [1024, 768], [820, 1180], [768, 1024], [521, 695], [390, 844], [375, 812], [320, 740]];
const themes = ['sunny', 'home', 'night'];
const results = {
  startedAt: new Date().toISOString(),
  url: url.href,
  viewports: sizes,
  sourceHashes: {},
  checks: [],
  failures: [],
  consoleErrors: [],
  warnings: [],
  badResponses: [],
  abortedImageRequests: [],
  verifiedImageAborts: [],
  networkWrites: [],
  websocketMessages: [],
  storageWrites: [],
  screenshots: [],
};
await fs.mkdir(previews, { recursive: true });
try {
  results.head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repositoryRoot, encoding: 'utf8' }).trim();
} catch {
  results.head = null;
}
const sourceFiles = ['index.html', 'styles.css', 'app.js', 'albums.js', 'album.css', 'album-manifest.json', 'prepare_albums.py', 'media-manifest.json', 'prepare_media.py', 'README.md', 'qa/check.mjs', '../../assets/stories/mothers-recipe/story.json', '../../assets/stories/mothers-recipe/prompts.json', 'assets/motion/motion.css', 'assets/motion/motion.js', 'assets/moments/moments.js', 'assets/moments/lib.js', 'assets/moments/picture-develops/moment.js', 'assets/moments/picture-develops/moment.css', 'assets/moments/picture-develops/meta.json'];
sourceFiles.push('prepare_decor.py', 'decor-manifest.json', 'assets/decor/childhood.webp', 'assets/decor/cutout-home.webp', 'assets/decor/starry-childhood.webp', 'assets/decor/little-treasures.webp');
sourceFiles.push('hero-moments.js', 'hero-manifest.json', 'assets/hero/night-clean.webp', 'assets/hero/night-clean-small.webp', '../../assets/album-sprites/png/starry-childhood/red-star.png');
for (const theme of themes) {
  for (let number = 1; number <= 5; number++) {
    const prefix = `assets/albums/${theme}/${String(number).padStart(2, '0')}`;
    sourceFiles.push(prefix + '.webp', prefix + '-small.webp');
  }
}
for (const name of sourceFiles) {
  try {
    results.sourceHashes[name] = createHash('sha256').update(await fs.readFile(path.join(projectRoot, name))).digest('hex');
  } catch {
    results.sourceHashes[name] = null;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertHeroSource(source, theme) {
  const actual = new URL(source);
  const prefix = theme === 'night' ? 'assets/hero/night-clean' : `assets/albums/${theme}/01`;
  assert(actual.origin === url.origin && [prefix + '.webp', prefix + '-small.webp'].some(file => actual.pathname === new URL(file, url).pathname), 'Theme showed the wrong hero artwork: ' + source);
}

async function watchPaperMotion(context) {
  await context.addInitScript(() => {
    const ids = new Set(['paper-draw', 'paper-appear', 'paper-star', 'decor-sway']);
    const observed = new WeakSet();
    const evidence = window.__paperMotionQA = { peak: 0, kinds: [], timings: [], starMovement: 0 };
    const sample = () => {
      const active = document.getAnimations().filter(animation => ids.has(animation.id) && (animation.playState === 'running' || animation.pending));
      evidence.peak = Math.max(evidence.peak, active.length);
      for (const animation of active) {
        if (!observed.has(animation)) {
          observed.add(animation);
          if (!evidence.kinds.includes(animation.id)) evidence.kinds.push(animation.id);
          evidence.timings.push({ id: animation.id, timing: animation.effect.getTiming(), frames: animation.effect.getKeyframes().map(frame => ({ rotate: frame.rotate, translate: frame.translate })) });
        }
        if (animation.id === 'paper-star') evidence.starMovement = Math.max(evidence.starMovement, Math.abs(parseFloat(getComputedStyle(animation.effect.target).rotate) || 0));
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
}

async function paperState(page, selector = 'body') {
  return page.locator(selector).evaluateAll(elements => {
    const shown = target => target.getClientRects().length > 0;
    return {
      pending: elements.reduce((count, element) => count + element.querySelectorAll('.moment-pending').length, 0),
      paths: elements.flatMap(element => [...element.querySelectorAll('[data-draw]')]).filter(shown).map(target => ({ kind: target.dataset.draw, length: target.pathLength.baseVal, offset: parseFloat(getComputedStyle(target).strokeDashoffset) })),
      appearances: elements.flatMap(element => [...element.querySelectorAll('[data-appear]')]).filter(shown).map(target => ({ opacity: Number(getComputedStyle(target).opacity), clip: getComputedStyle(target).clipPath })),
    };
  });
}

function assertPaperFinal(state, phase) {
  assert(!state.pending, 'Moment still has queued hidden content at ' + phase + ': ' + JSON.stringify(state));
  assert(state.paths.length > 0 && state.paths.every(item => item.length === 1 && Math.abs(item.offset) < .001), 'Drawn line is not fully visible at ' + phase + ': ' + JSON.stringify(state));
  assert(state.appearances.every(item => item.opacity >= .999 && (item.clip === 'none' || (item.clip.match(/-?[\d.]+/g) || []).every(number => Math.abs(Number(number)) < .001))), 'Drawing remains faded or clipped at ' + phase + ': ' + JSON.stringify(state));
}

async function paperIdle(page) {
  await page.waitForFunction(() => !document.querySelector('.moment-pending') && !document.getAnimations().some(animation => ['paper-draw', 'paper-appear', 'paper-star', 'decor-sway'].includes(animation.id) && (animation.playState === 'running' || animation.pending)), null, { timeout: 4300 });
}

function assertPaperBudget(evidence) {
  assert(evidence.peak > 0 && evidence.peak <= 3, 'Shared draw/sway motion exceeds three simultaneous animations: ' + JSON.stringify(evidence));
  for (const item of evidence.timings) {
    const duration = { 'paper-draw': 1600, 'paper-appear': 850, 'paper-star': 1800, 'decor-sway': 1100 }[item.id];
    assert(item.timing.duration === duration && item.timing.iterations === 1 && item.timing.fill === 'none', 'Paper motion is not finite or has the wrong duration: ' + JSON.stringify(item));
    if (item.id === 'paper-star') assert(item.frames.every(frame => Math.abs(parseFloat(frame.rotate)) <= 3 && (frame.translate.match(/-?[\d.]+/g) || []).every(number => Math.abs(Number(number)) <= 3)), 'Star movement exceeds three degrees/pixels: ' + JSON.stringify(item));
  }
}

async function manualReplayProof(page, { touch = false, filename }) {
  await page.goto(url.href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const theme = page.locator('[data-choose-theme="night"]');
  if (touch) await theme.tap();
  else await theme.click();
  await page.locator('#hero-book-art').evaluate(image => image.decode());
  assertHeroSource(await page.locator('#hero-book-art').evaluate(image => image.currentSrc || image.src), 'night');
  const replay = page.locator('[data-replay-moment]');
  const wave = page.locator('.hero-scribble [data-draw]');
  const read = () => wave.evaluate(element => {
    const box = element.getBoundingClientRect();
    const owner = element.closest('[data-moment-scene="hero"]').getBoundingClientRect();
    const area = Math.max(0, Math.min(innerWidth, owner.right) - Math.max(0, owner.left)) * Math.max(0, Math.min(innerHeight, owner.bottom) - Math.max(0, owner.top));
    return { offset: parseFloat(getComputedStyle(element).strokeDashoffset), top: box.top, bottom: box.bottom, left: box.left, right: box.right, viewport: [innerWidth, innerHeight], heroVisibleRatio: area / (owner.width * owner.height), now: performance.now() };
  });
  if (!touch) await wave.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await replay.scrollIntoViewIfNeeded();
  await page.waitForTimeout(5300);
  const before = await read();
  if (!touch) assert(before.heroVisibleRatio > 0 && before.heroVisibleRatio < .9 && before.left >= 0 && before.right <= before.viewport[0] && before.top >= 0 && before.bottom <= before.viewport[1], 'Short-desktop regression does not reproduce a partially visible hero with a fully visible wave: ' + JSON.stringify(before));
  await replay.evaluate(button => {
    window.__manualReplayQA = {};
    button.addEventListener('pointerdown', event => { window.__manualReplayQA.pointer = { trusted: event.isTrusted, type: event.pointerType }; }, { once: true, capture: true });
    button.addEventListener('click', event => { window.__manualReplayQA.click = { trusted: event.isTrusted, time: performance.now() }; }, { once: true, capture: true });
  });
  if (touch) await replay.tap();
  else await replay.click();
  await page.waitForFunction(() => document.getAnimations().some(animation => animation.id === 'paper-draw' && animation.playState === 'running' && animation.effect.target.matches('.hero-scribble [data-draw]')));
  const start = await read();
  if (!touch) assert(start.heroVisibleRatio > 0 && start.heroVisibleRatio < .9, 'Click moved the short-desktop hero out of the regression geometry: ' + JSON.stringify(start));
  assert(start.offset > .5 && start.offset <= 1, 'Trusted replay click/tap did not start the visible wave: ' + JSON.stringify(start));
  assert(start.left >= 0 && start.right <= start.viewport[0] && start.top >= 0 && start.bottom <= start.viewport[1], 'Manual replay draws its wave outside the viewport: ' + JSON.stringify(start));
  await screenshot(page, filename + '-start.png');
  await page.waitForTimeout(300);
  const middle = await read();
  assert(middle.offset > 0 && middle.offset < start.offset - .01, 'Manual replay has no real intermediate wave stroke: ' + JSON.stringify({ start, middle }));
  await screenshot(page, filename + '-mid.png');
  await paperIdle(page);
  const end = await read();
  const gesture = await page.evaluate(() => window.__manualReplayQA);
  assert(gesture.pointer?.trusted && gesture.pointer.type === (touch ? 'touch' : 'mouse') && gesture.click?.trusted, 'Regression did not use actual trusted ' + (touch ? 'touch input' : 'mouse input') + ': ' + JSON.stringify(gesture));
  assert(end.offset === 0 && end.now - gesture.click.time <= 4300, 'Manual replay did not finish within its finite scene budget: ' + JSON.stringify({ end, gesture }));
  assertPaperFinal(await paperState(page, '[data-moment-scene="hero"]'), 'manual ' + (touch ? 'tap' : 'click') + ' completion');
  const budget = await page.evaluate(() => window.__paperMotionQA);
  assertPaperBudget(budget);
  await screenshot(page, filename + '-end.png');
  return { touch, before, start, middle, end, gesture, durationMs: end.now - gesture.click.time, budget };
}

async function check(name, action) {
  results.activeCheck = name;
  const started = Date.now();
  try {
    const details = await action();
    results.checks.push({ name, status: 'PASS', durationMs: Date.now() - started, ...details });
    console.log('PASS ' + name);
  } catch (error) {
    results.checks.push({ name, status: 'FAIL', durationMs: Date.now() - started, error: error.message });
    results.failures.push({ name, error: error.message });
    console.error('FAIL ' + name + ': ' + error.message);
  }
}

function track(page, label) {
  const requests = [];
  page.on('pageerror', error => results.consoleErrors.push({ page: label, message: error.message }));
  page.on('console', message => {
    if (message.type() === 'error') results.consoleErrors.push({ page: label, message: message.text() });
    if (message.type() === 'warning') results.warnings.push({ page: label, message: message.text() });
  });
  page.on('response', response => {
    if (response.status() >= 400) results.badResponses.push({ page: label, status: response.status(), url: response.url() });
  });
  page.on('requestfailed', request => {
    const item = { page: label, check: results.activeCheck, url: request.url(), error: request.failure()?.errorText };
    const target = new URL(item.url);
    if (item.error === 'net::ERR_ABORTED' && request.resourceType() === 'image' && target.origin === url.origin && target.pathname.startsWith(url.pathname)) {
      results.abortedImageRequests.push(item);
    } else results.badResponses.push(item);
  });
  page.on('request', request => {
    const item = { page: label, method: request.method(), url: request.url() };
    requests.push(item);
    if (!['GET', 'HEAD'].includes(item.method)) results.networkWrites.push(item);
  });
  page.on('websocket', socket => socket.on('framesent', () => results.websocketMessages.push({ page: label, url: socket.url() })));
  page.setDefaultTimeout(5000);
  page.setDefaultNavigationTimeout(15000);
  return requests;
}

async function loadPage(page, { scriptless = false } = {}) {
  await page.goto(url.href, { waitUntil: 'networkidle' });
  if (scriptless) {
    // Browser rAF callbacks do not run with JavaScript disabled, including Playwright's stability wait.
    for (const image of await page.locator('main img, footer img').all()) {
      if (await image.isVisible()) {
        await image.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.waitForTimeout(50);
      }
    }
    await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }));
    await page.waitForLoadState('networkidle');
    return;
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (let position = 0; position < document.documentElement.scrollHeight; position += 650) {
      window.scrollTo(0, position);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  });
  await page.waitForLoadState('networkidle');
}

async function geometry(page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    h1Count: document.querySelectorAll('h1').length,
    brokenImages: [...document.images]
      .filter(image => image.getAttribute('src') && image.complete && !image.naturalWidth)
      .map(image => image.getAttribute('src')),
    missingAlts: [...document.images].filter(image => !image.hasAttribute('alt')).map(image => image.getAttribute('src')),
    undecodedVisibleImages: [...document.images]
      .filter(image => image.getAttribute('src') && image.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && (!image.complete || !image.naturalWidth))
      .map(image => image.getAttribute('src')),
  }));
}

async function assertLayout(page) {
  const state = await geometry(page);
  assert(state.scrollWidth <= state.clientWidth + 1, 'Horizontal overflow: ' + JSON.stringify(state));
  assert(state.h1Count === 1, 'Expected one h1, found ' + state.h1Count);
  assert(!state.brokenImages.length, 'Broken images: ' + state.brokenImages.join(', '));
  assert(!state.missingAlts.length, 'Images without alt: ' + state.missingAlts.join(', '));
  assert(!state.undecodedVisibleImages.length, 'Visible images are not decoded: ' + state.undecodedVisibleImages.join(', '));
  return state;
}

async function assertDesignLayout(page) {
  const state = await page.evaluate(() => {
    const box = element => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
    };
    const header = document.querySelector('.site-header');
    const hero = document.querySelector('#home');
    const artwork = document.querySelector('#hero-book-art');
    const visible = element => element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    return {
      viewport: { width: innerWidth, height: innerHeight },
      header: { ...box(header), position: getComputedStyle(header).position },
      hero: box(hero),
      heroHeading: hero.querySelector('h1').textContent.replace(/\s+/g, ' ').trim(),
      artwork: { ...box(artwork), decoded: artwork.complete && artwork.naturalWidth > 0, visible: visible(artwork), objectFit: getComputedStyle(artwork).objectFit, source: artwork.currentSrc || artwork.src },
      closing: box(document.querySelector('footer#start.closing')),
      initialForm: box(document.querySelector('#album-brief')),
      closingLinks: box(document.querySelector('.closing-links')),
      controls: [...document.querySelectorAll('body button, body select, body textarea, body input:not([type="hidden"]), body summary, body a[href]')]
        .filter(element => visible(element) && !element.matches('.skip-link'))
        .map(element => ({ ...box(element), text: element.textContent.trim().slice(0, 80), id: element.id, tag: element.tagName })),
    };
  });
  const fits = (inner, outer) => inner.left >= outer.left - 1 && inner.right <= outer.right + 1 && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
  assert(state.header.height > 0 && state.header.top >= -1, 'Header is unavailable at the top: ' + JSON.stringify(state.header));
  assert(state.heroHeading.length > 8, 'Hero has no readable heading');
  assert(state.artwork.decoded && state.artwork.visible && state.artwork.width > 0 && state.artwork.height > 0, 'Hero artwork is not rendered');
  assert(state.artwork.objectFit !== 'cover', 'Hero crops its whole book artwork');
  if (state.header.position === 'fixed') assert(state.artwork.top >= state.header.bottom - 1, 'Fixed header covers the hero artwork');
  assert(fits(state.initialForm, state.closing) && fits(state.closingLinks, state.closing), 'Initial brief or legal links escape the closing footer');
  assert(state.initialForm.bottom <= state.closingLinks.top + 1, 'Initial brief overlaps legal links');
  for (const control of state.controls) {
    assert(control.width >= 43 && control.height >= 43, 'Control has less than a 44px target: ' + JSON.stringify(control));
  }
  return state;
}

async function inspectExclusiveFaq(page, { stress = false, keyboard = false } = {}) {
  const details = page.locator('.faq details');
  assert(await details.count() === 4, 'Expected four native FAQ answers');
  for (const item of await details.all()) {
    assert(await item.getAttribute('name') === 'album-faq', 'FAQ is not in its native exclusive group');
    if (await item.evaluate(element => element.open)) await item.locator('summary').click();
  }
  const read = index => page.evaluate(index => {
    const box = element => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top + scrollY, bottom: rect.bottom + scrollY, height: rect.height };
    };
    const item = document.querySelectorAll('.faq details')[index];
    return {
      process: box(document.querySelector('#process')),
      closingTop: box(document.querySelector('#start')).top,
      answer: box(item),
      text: box(item.querySelector('p')),
      openCount: document.querySelectorAll('.faq details[open]').length,
    };
  }, index);
  const fits = (inner, outer) => inner.left >= outer.left - 1 && inner.right <= outer.right + 1 && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
  const baseline = await read(0);
  const answers = [];
  for (let index = 0; index < 4; index++) {
    const item = details.nth(index);
    const summary = item.locator('summary');
    const input = keyboard ? (index % 2 ? 'Space' : 'Enter') : 'mouse';
    if (keyboard) {
      await summary.focus();
      await page.keyboard.press(input);
    } else await summary.click();
    assert(await item.evaluate(element => element.open), 'FAQ answer did not open');
    assert(await item.locator('p').isVisible() && (await item.locator('p').innerText()).trim(), 'FAQ answer text is unavailable');
    const state = await read(index);
    assert(state.openCount === 1, 'Opening one FAQ answer did not close the previous answer');
    assert(fits(state.text, state.answer) && fits(state.answer, state.process), 'An individual FAQ answer is clipped or leaves its section');
    assert(state.process.bottom <= state.closingTop + 1, 'A normal FAQ answer overlaps the closing section');
    answers.push({ ...state, input });
  }
  let expanded;
  if (stress) {
    const item = details.first();
    const paragraph = item.locator('p');
    const original = await paragraph.textContent();
    try {
      await paragraph.evaluate((element, text) => { element.textContent = (text + ' ').repeat(12); }, original);
      await item.locator('summary').click();
      expanded = await read(0);
      assert(expanded.openCount === 1 && expanded.process.height > baseline.process.height + 2, 'Long FAQ text does not grow its section');
      assert(fits(expanded.text, expanded.answer) && fits(expanded.answer, expanded.process), 'Long FAQ text is clipped');
      assert(expanded.process.bottom <= expanded.closingTop + 1, 'Long FAQ answer overlaps the closing section');
      await assertLayout(page);
      const filename = 'faq-long-answer-375.png';
      await page.locator('#process').screenshot({ path: path.join(previews, filename) });
      results.screenshots.push('previews/' + filename);
    } finally {
      await paragraph.evaluate((element, text) => { element.textContent = text; }, original);
      if (await item.evaluate(element => element.open)) await item.locator('summary').click();
    }
    const restored = await read(0);
    assert(Math.abs(restored.process.height - baseline.process.height) <= 2 && Math.abs(restored.closingTop - baseline.closingTop) <= 2, 'FAQ geometry did not recover after restoring its normal text');
  }
  return { baseline, answers, stress: expanded };
}

async function assertExpandedFlow(page) {
  const faq = await inspectExclusiveFaq(page);
  const note = 'Семейная история. '.padEnd(600, 'я');
  assert(note.length === 600, 'Maximum-note fixture is not 600 characters');
  const form = page.locator('#album-brief');
  assert(await form.evaluate(element => !!element.closest('footer#start.closing')), 'Brief is not in the closing footer');
  await page.locator('#album-note').fill(note);
  await form.getByRole('button', { name: 'Составить заметку', exact: true }).click();
  await page.locator('#brief-result').waitFor({ state: 'visible' });
  assert((await page.locator('#brief-result-text').textContent()).includes(note), 'Maximum note is missing from the result');
  await assertLayout(page);
  const state = await page.evaluate(() => {
    const box = element => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    };
    return {
      process: box(document.querySelector('#process')),
      answers: [...document.querySelectorAll('.faq details')].map(element => ({ open: element.open, ...box(element), text: box(element.querySelector('p')) })),
      closing: box(document.querySelector('#start')),
      form: box(document.querySelector('#album-brief')),
      result: box(document.querySelector('#brief-result')),
      text: box(document.querySelector('#brief-result-text')),
      links: box(document.querySelector('.closing-links')),
    };
  });
  const fits = (inner, outer) => inner.left >= outer.left - 1 && inner.right <= outer.right + 1 && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
  for (let index = 0; index < state.answers.length; index++) {
    const answer = state.answers[index];
    if (answer.open) assert(fits(answer.text, answer), 'An expanded FAQ answer is clipped');
    assert(fits(answer, state.process), 'Expanded FAQ escapes its section');
    if (index) assert(answer.top >= state.answers[index - 1].bottom - 1, 'Expanded FAQ answers overlap');
  }
  assert(state.process.bottom <= state.closing.top + 1, 'Expanded FAQ overlaps the closing footer');
  assert(fits(state.form, state.closing) && fits(state.links, state.closing), 'Expanded brief or footer links escape the closing section');
  assert(fits(state.result, state.form) && fits(state.text, state.result), 'Maximum brief text escapes its result or form');
  assert(state.form.bottom <= state.links.top + 1, 'Maximum brief overlaps footer links');
  assert(state.answers.filter(answer => answer.open).length === 1, 'Exclusive FAQ state changed while composing the maximum note');
  return { ...state, faq };
}

async function screenshot(page, filename, fullPage = false) {
  if (filename.startsWith('hero-')) {
    await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }));
    await page.waitForTimeout(200);
    assert(await page.evaluate(() => window.scrollY <= 1), 'Hero screenshot is not at the top of the page');
    const header = await page.locator('header').first().boundingBox();
    assert(header && header.y >= -1 && header.height > 0, 'Header is outside the hero screenshot');
  }
  await page.screenshot({ path: path.join(previews, filename), fullPage });
  results.screenshots.push('previews/' + filename);
}

async function assertCounter(page, number) {
  assert((await page.locator('#reader-counter').innerText()).replace(/\s+/g, ' ').trim() === `Страница ${number} из 5`, 'Wrong five-page counter at page ' + number);
}

async function waitForReaderStill(page) {
  await page.waitForFunction(() => document.querySelector('#album-reader')?.getAnimations({ subtree: true }).every(animation => animation.playState !== 'running'));
}

async function artPageState(page, theme, number) {
  await page.locator('#album-reader img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
  await waitForReaderStill(page);
  await assertCounter(page, number);
  const state = await page.locator('#album-reader').evaluate(dialog => {
    const box = element => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
    };
    const stage = dialog.querySelector('#reader-stage');
    const article = stage.querySelector('.album-page');
    const artwork = article.querySelector('img.page-art');
    const title = article.querySelector('.page-story h3.page-accessible-title');
    const summary = article.querySelector('.page-story p.page-summary');
    return {
      theme: dialog.dataset.albumTheme,
      nativeModal: dialog instanceof HTMLDialogElement && dialog.open && dialog.matches(':modal'),
      surface: getComputedStyle(dialog).backgroundColor,
      ink: getComputedStyle(dialog).color,
      viewport: { width: innerWidth, height: innerHeight },
      dialog: { ...box(dialog), scrollWidth: dialog.scrollWidth, clientWidth: dialog.clientWidth, scrollTop: dialog.scrollTop },
      stage: { ...box(stage), scrollWidth: stage.scrollWidth, clientWidth: stage.clientWidth, scrollTop: stage.scrollTop, scrollHeight: stage.scrollHeight, clientHeight: stage.clientHeight, overflowY: getComputedStyle(stage).overflowY },
      articleCount: stage.querySelectorAll('article.album-page').length,
      artCount: stage.querySelectorAll('img.page-art').length,
      id: article.dataset.pageId,
      title: title.textContent.trim(),
      titleCount: article.querySelectorAll('h3.page-accessible-title').length,
      titleVisible: title.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }),
      kicker: article.querySelector('.page-story .page-kicker').textContent.trim(),
      summary: summary.textContent.trim(),
      story: box(article.querySelector('.page-story')),
      source: artwork.currentSrc || artwork.src,
      alt: artwork.alt,
      artwork: { ...box(artwork), naturalWidth: artwork.naturalWidth, naturalHeight: artwork.naturalHeight, fit: getComputedStyle(artwork).objectFit, visible: artwork.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) },
      figure: box(article.querySelector('.book-art')),
      leavesHidden: article.querySelector('#reader-leaves').hidden,
      leafSources: [...article.querySelectorAll('#reader-leaves .book-leaf img')].map(image => ({ source: image.currentSrc || image.src, alt: image.alt })),
      pageButtons: [...dialog.querySelectorAll('.reader-pages [data-page-index]')].map(button => ({ index: Number(button.dataset.pageIndex), current: button.getAttribute('aria-current'), tag: button.tagName, ...box(button) })),
      header: box(dialog.querySelector('.reader-header')),
      controls: box(dialog.querySelector('.reader-controls')),
      pages: box(dialog.querySelector('.reader-pages')),
      buttons: [...dialog.querySelectorAll('button')].filter(button => button.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })).map(button => ({ ...box(button), text: button.textContent.trim() })),
    };
  });
  const fits = (inner, outer) => inner.left >= outer.left - 1 && inner.right <= outer.right + 1 && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
  assert(state.nativeModal && state.theme === theme, 'Reader is not the expected native themed modal');
  assert(state.articleCount === 1 && state.artCount === 1, 'Reader duplicates its page or full artwork');
  assert(state.id === `${theme}-${number}`, 'Wrong page identity: ' + state.id);
  assert(state.titleCount === 1 && state.titleVisible && state.title && state.kicker && state.summary.length > 30, 'Page is missing its visible HTML story');
  assert(state.alt.length > 20, 'Book artwork has no meaningful description');
  assert(new URL(state.source).pathname === new URL(`assets/albums/${theme}/${String(number).padStart(2, '0')}.webp`, url).pathname, 'Wrong full artwork for ' + state.id + ': ' + state.source);
  assert(state.artwork.visible && state.artwork.naturalWidth >= 1400 && state.artwork.naturalHeight >= 900, 'Full artwork is not decoded at reading resolution');
  assert(Math.abs(state.artwork.naturalWidth / state.artwork.naturalHeight - 1.5) < 0.01 && state.artwork.fit === 'contain', 'Reader crops or stretches the book artwork');
  assert(fits(state.artwork, state.figure), 'Artwork escapes its figure');
  assert(state.artwork.left >= state.stage.left - 1 && state.artwork.right <= state.stage.right + 1, 'Artwork is horizontally clipped by the stage');
  assert(state.dialog.scrollWidth <= state.dialog.clientWidth + 1 && state.stage.scrollWidth <= state.stage.clientWidth + 1, 'Reader has horizontal scrolling');
  assert(state.stage.scrollTop <= 1 && state.dialog.scrollTop <= 1, 'Changing a page did not reset the reading position');
  assert(['auto', 'scroll'].includes(state.stage.overflowY), 'Reader stage cannot scroll its story and enlarged leaves');
  assert(state.dialog.left >= -1 && state.dialog.right <= state.viewport.width + 1 && state.dialog.top >= -1 && state.dialog.bottom <= state.viewport.height + 1, 'Reader leaves the viewport');
  assert(fits(state.header, state.dialog) && fits(state.stage, state.dialog) && fits(state.controls, state.dialog) && fits(state.pages, state.dialog), 'Reader regions leave the dialog');
  assert(state.header.bottom <= state.stage.top + 1 && state.stage.bottom <= state.controls.top + 1 && state.controls.bottom <= state.pages.top + 1, 'Reader regions overlap');
  if (state.viewport.width > 900) assert(fits(state.story, state.stage), 'Desktop story is clipped by the scrolling stage or lower controls');
  assert(state.leavesHidden && state.leafSources.length === 2 && state.leafSources.every(image => image.source === state.source && image.alt === ''), 'Mobile leaves are missing, duplicate pages, or use different artwork');
  assert(state.pageButtons.length === 5 && state.pageButtons.every((button, index) => button.tag === 'BUTTON' && button.index === index), 'Page navigator does not have five native indexed buttons');
  assert(state.pageButtons.filter(button => button.current !== null).length === 1 && state.pageButtons[number - 1].current === 'page', 'Page navigator has the wrong current page');
  for (const button of state.buttons) assert(button.width >= 43 && button.height >= 43 && fits(button, state.dialog), 'Reader control is clipped or has less than a 44px target: ' + JSON.stringify(button));
  assert(await page.locator('#reader-zoom-toggle').getAttribute('aria-expanded') === 'false', 'Changing a page did not reset the zoom toggle');
  await assertLayout(page);
  return state;
}

async function inspectZoom(page, theme, number, { capture = false } = {}) {
  const toggle = page.locator('#reader-zoom-toggle');
  assert(await toggle.isVisible(), 'Mobile enlargement control is hidden');
  assert(await toggle.getAttribute('aria-controls') === 'reader-leaves', 'Enlargement controls the wrong content');
  await toggle.click();
  assert(await toggle.getAttribute('aria-expanded') === 'true' && await page.locator('#reader-leaves').isVisible(), 'Enlargement did not reveal the two leaves');
  const state = await page.locator('#reader-leaves').evaluate(leaves => {
    const stage = leaves.closest('#reader-stage');
    const overview = stage.querySelector('.page-art');
    const box = element => {
      const rect = element.getBoundingClientRect();
      return { width: rect.width, height: rect.height, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    };
    return {
      stage: { ...box(stage), clientWidth: stage.clientWidth },
      overviewVisible: overview.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }),
      overviewSource: overview.currentSrc || overview.src,
      leaves: [...leaves.querySelectorAll('.book-leaf')].map(leaf => ({ ...box(leaf), overflow: getComputedStyle(leaf).overflow, image: { ...box(leaf.querySelector('img')), source: leaf.querySelector('img').currentSrc || leaf.querySelector('img').src } })),
      articles: stage.querySelectorAll('article.album-page').length,
    };
  });
  assert(state.overviewVisible && state.articles === 1 && state.leaves.length === 2, 'Enlargement replaced the overview or created extra pages');
  for (let index = 0; index < 2; index++) {
    const leaf = state.leaves[index];
    assert(leaf.width >= state.stage.clientWidth - 40 && leaf.left >= state.stage.left - 1 && leaf.right <= state.stage.right + 1, 'Enlarged leaf does not use the available mobile width');
    assert(Math.abs(leaf.width / leaf.height - 0.75) < 0.02 && leaf.overflow === 'hidden', 'Enlarged leaf does not frame one half of the book');
    assert(leaf.image.source === state.overviewSource && Math.abs(leaf.image.width - 2 * leaf.width) <= 2 && Math.abs(leaf.image.height - leaf.height) <= 2, 'Enlarged leaf stretches or substitutes the artwork');
    assert(Math.abs((index ? leaf.image.right - leaf.right : leaf.image.left - leaf.left)) <= 2, 'Enlarged leaf shows the wrong half of the book');
  }
  assert(state.leaves[1].top >= state.leaves[0].bottom - 1, 'Enlarged leaves overlap');
  await assertCounter(page, number);
  assert(await page.locator('.reader-pages [data-page-index]').count() === 5, 'Enlargement changed the five-page navigator');
  assert(await page.locator('.reader-pages [aria-current]').count() === 1 && await page.locator(`.reader-pages [data-page-index="${number - 1}"]`).getAttribute('aria-current') === 'page', 'Enlargement changed the current page');
  await assertLayout(page);
  if (capture) {
    await page.locator('#reader-leaves img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
    await waitForReaderStill(page);
    await page.locator('#reader-leaves .book-leaf').first().evaluate(leaf => leaf.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await screenshot(page, `reader-zoom-${theme}-375.png`);
  }
  await toggle.click();
  assert(await toggle.getAttribute('aria-expanded') === 'false' && await page.locator('#reader-leaves').getAttribute('hidden') !== null, 'Enlargement toggle did not collapse the leaves');
  assert(await page.locator('#reader-stage .page-art').isVisible(), 'Collapsing enlargement hid the overview');
  await toggle.click();
  assert(await toggle.getAttribute('aria-expanded') === 'true' && await page.locator('#reader-leaves').isVisible(), 'Enlargement could not reopen');
  await page.locator('#reader-stage').evaluate(stage => { stage.scrollTop = stage.scrollHeight; });
  assert(await page.locator('#reader-stage').evaluate(stage => stage.scrollTop > 0), 'Enlarged leaves cannot be scrolled');
  return { theme, number, ...state };
}

async function inspectAlbum(page, theme, { capture = false, mobile = false } = {}) {
  const opener = page.locator(`[data-open-album="${theme}"]`).first();
  await opener.click();
  const dialog = page.locator('#album-reader');
  await dialog.waitFor({ state: 'visible' });
  assert(await dialog.evaluate(element => element instanceof HTMLDialogElement && element.open), 'Reader is not an open native dialog');
  assert((await dialog.getAttribute('aria-labelledby') || '').split(/\s+/).includes('reader-title'), 'Reader is not labelled by reader-title');
  const title = (await page.locator('#reader-title').innerText()).trim();
  assert(title, 'Reader title is empty');
  const counter = page.locator('#reader-counter');
  const live = await counter.getAttribute('aria-live');
  assert(['polite', 'assertive'].includes(live) || await counter.getAttribute('role') === 'status', 'Reader counter has no live status');
  const previous = page.locator('[data-reader-prev]');
  const next = page.locator('[data-reader-next]');
  const stages = [];
  let zoom;
  for (let number = 1; number <= 5; number++) {
    const state = await artPageState(page, theme, number);
    stages.push(state);
    assert(await previous.isDisabled() === (number === 1), 'Wrong previous-button state on page ' + number);
    assert(await next.isDisabled() === (number === 5), 'Wrong next-button state on page ' + number);
    if (capture) await screenshot(page, `reader-${theme}-${String(number).padStart(2, '0')}-${mobile ? 375 : 1440}.png`);
    if (mobile && number === 1) zoom = await inspectZoom(page, theme, number, { capture });
    if (number < 5) await next.click();
  }
  assert(new Set(stages.map(state => state.source)).size === 5 && new Set(stages.map(state => state.id)).size === 5 && new Set(stages.map(state => state.title)).size === 5, 'Album repeats an artwork, page identity or title');
  await page.keyboard.press('ArrowRight');
  await assertCounter(page, 5);
  for (let number = 4; number >= 1; number--) {
    await previous.click();
    const restored = await artPageState(page, theme, number);
    assert(restored.source === stages[number - 1].source && restored.title === stages[number - 1].title && restored.summary === stages[number - 1].summary, 'Previous button did not restore page ' + number);
  }
  await page.keyboard.press('ArrowLeft');
  await assertCounter(page, 1);
  for (const index of [4, 1, 3, 0, 2]) {
    await page.locator(`.reader-pages [data-page-index="${index}"]`).click();
    const jumped = await artPageState(page, theme, index + 1);
    assert(jumped.source === stages[index].source && jumped.title === stages[index].title, 'Direct page jump selected the wrong artwork or title');
  }
  for (const [key, number] of [['Home', 1], ['ArrowRight', 2], ['End', 5], ['ArrowLeft', 4]]) {
    await page.keyboard.press(key);
    await artPageState(page, theme, number);
  }
  await page.locator('[data-reader-close]').focus();
  await page.keyboard.press('Shift+Tab');
  assert(await page.evaluate(() => !!document.activeElement?.closest('#album-reader')), 'Native dialog did not contain keyboard focus');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert(await opener.evaluate(element => element === document.activeElement), 'Escape did not restore focus to the opener');
  return { title, pages: 5, stages, zoom };
}

async function slotLabels(page) {
  return page.locator('[data-slot]').evaluateAll(elements => elements.filter(element => {
    const label = element.getAttribute('data-slot');
    const visible = node => {
      const style = getComputedStyle(node);
      return node.getClientRects().length && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0;
    };
    const pseudo = ['::before', '::after'].some(selector => {
      const style = getComputedStyle(element, selector);
      return style.content.includes(label) && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0;
    });
    return pseudo || [...element.querySelectorAll('*')].some(node => node.textContent.trim() === label && visible(node));
  }).length);
}

async function visibleSlotFrames(page, selector = '[data-slot]') {
  return page.locator(selector).evaluateAll(elements => elements
    .filter(element => element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
    .map(element => {
      const label = element.getAttribute('data-slot');
      const style = getComputedStyle(element);
      const after = getComputedStyle(element, '::after');
      return {
        tag: element.tagName,
        label,
        outline: parseFloat(style.outlineWidth) > 0 && style.outlineStyle !== 'none',
        labelVisible: after.content.includes(label) && after.display !== 'none' && after.visibility === 'visible' && Number(after.opacity) > 0
          && parseFloat(after.width) > 0 && parseFloat(after.height) > 0,
      };
    }));
}

async function decorativeSpriteState(page) {
  return page.evaluate(async () => {
    const box = element => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
    };
    const sprites = [...document.querySelectorAll('.scrap-sprite')].map(element => {
      const style = getComputedStyle(element);
      const match = style.backgroundImage.match(/^url\((?:"([^"]*)"|'([^']*)'|([^)]*))\)$/);
      const section = element.closest('section, footer#start');
      return {
        classes: element.className,
        hidden: element.getAttribute('aria-hidden'),
        tabIndex: element.tabIndex,
        visible: element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }),
        pointerEvents: style.pointerEvents,
        background: match?.[1] || match?.[2] || match?.[3] || null,
        backgroundSize: style.backgroundSize,
        backgroundRepeat: style.backgroundRepeat,
        box: box(element),
        section: section ? { id: section.id, ...box(section) } : null,
      };
    });
    const decoded = [];
    for (const source of new Set(sprites.map(sprite => sprite.background).filter(Boolean))) {
      const image = new Image();
      image.src = source;
      await image.decode();
      decoded.push({ source, width: image.naturalWidth, height: image.naturalHeight });
    }
    return {
      sprites,
      decoded,
      steps: document.querySelectorAll('#process .process-grid .step-art.scrap-sprite').length,
      detailDrawings: document.querySelectorAll('#details .detail-drawing.scrap-sprite').length,
      startDrawings: document.querySelectorAll('#start .start-drawing.scrap-sprite').length,
      faqSprites: document.querySelectorAll('#process .faq-keepsakes .scrap-sprite').length,
      protectedContent: [...document.querySelectorAll('.process-grid article h3, .process-grid article p, #album-brief input, #album-brief textarea, #album-brief select, #album-brief button')]
        .filter(element => element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
        .map(element => ({ ...box(element), tag: element.tagName, id: element.id, text: element.textContent.trim().slice(0, 80) })),
    };
  });
}

async function decorativeSectionScreenshot(page, section, theme, width, height) {
  const target = page.locator('#' + section);
  const bounds = await target.boundingBox();
  const headerHeight = await page.locator('.site-header').evaluate(element => element.getBoundingClientRect().height);
  const captureHeight = Math.max(height, Math.ceil(bounds.height + headerHeight + 80));
  try {
    await page.setViewportSize({ width, height: captureHeight });
    await target.evaluate(element => {
      const header = document.querySelector('.site-header').getBoundingClientRect();
      window.scrollTo({ top: Math.max(0, element.getBoundingClientRect().top + scrollY - header.height - 24), left: 0, behavior: 'instant' });
    });
    const position = await target.evaluate(element => ({ top: element.getBoundingClientRect().top, bottom: element.getBoundingClientRect().bottom, headerBottom: document.querySelector('.site-header').getBoundingClientRect().bottom, viewportHeight: innerHeight }));
    assert(position.top >= position.headerBottom - 1 && position.bottom <= position.viewportHeight + 1, 'Section screenshot is covered by the sticky header or leaves the capture viewport: ' + JSON.stringify({ section, ...position }));
    const filename = `decor-${section}-${theme}-${width}.png`;
    await target.screenshot({ path: path.join(previews, filename) });
    results.screenshots.push('previews/' + filename);
    return { filename, width, height: captureHeight, originalHeight: height, ...position };
  } finally {
    await page.setViewportSize({ width, height });
  }
}


let browser;
try {
  browser = await chromium.launch({
    headless: true,
    ...(args['browser-path'] ? { executablePath: args['browser-path'] } : { channel: 'msedge' }),
    args: ['--disable-gpu'],
  });
  results.browser = browser.version();
  const context = await browser.newContext({ acceptDownloads: true, reducedMotion: 'no-preference' });
  await context.exposeBinding('__albumQAStorageWrite', (_, write) => results.storageWrites.push(write));
  await context.addInitScript(() => {
    window.__albumStorageWrites = [];
    for (const method of ['setItem', 'removeItem', 'clear']) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function (...values) {
        window.__albumStorageWrites.push({ storage: this === localStorage ? 'localStorage' : 'sessionStorage', method });
        window.__albumQAStorageWrite({ storage: this === localStorage ? 'localStorage' : 'sessionStorage', method });
        return original.apply(this, values);
      };
    }
  });
  const page = await context.newPage();
  const requests = track(page, 'main');
  for (const [width, height] of sizes) {
    await check(`layout ${width}x${height}`, async () => {
      await page.setViewportSize({ width, height });
      await loadPage(page);
      const state = await assertLayout(page);
      const design = await assertDesignLayout(page);
      if (width === 1440) await screenshot(page, 'hero-1440.png');
      if (width === 375) {
        await screenshot(page, 'hero-375.png');
        await screenshot(page, 'full-375.png', true);
      }
      const activeTheme = await page.locator('html').getAttribute('data-album-theme');
      assert(themes.includes(activeTheme), 'Landing has no supported active theme');
      const opener = page.locator('[data-open-current]').first();
      await opener.click();
      const reader = await artPageState(page, activeTheme, 1);
      await page.locator('[data-reader-close]').click();
      await page.locator('#album-reader').waitFor({ state: 'hidden' });
      return { geometry: state, design, reader };
    });
  }
  await check('three live themes change artwork, colours, selection and the current album', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loadPage(page);
    assert(await page.locator('[data-choose-theme]').count() === 3, 'Expected three hero theme buttons');
    assert(await page.locator('[data-open-album]').count() === 3, 'Expected three album openers');
    const states = [];
    for (const theme of themes) {
      await page.locator(`[data-choose-theme="${theme}"]`).click();
      await page.waitForFunction(theme => document.documentElement.dataset.albumTheme === theme, theme);
      await page.locator('#hero-book-art').evaluate(image => image.decode());
      await page.waitForFunction(() => document.body.getAnimations().every(animation => animation.playState !== 'running' && !animation.pending));
      const state = await page.evaluate(() => {
        const hero = document.querySelector('#home');
        const artwork = document.querySelector('#hero-book-art');
        return {
          theme: document.documentElement.dataset.albumTheme,
          source: artwork.currentSrc || artwork.src,
          chosen: [...document.querySelectorAll('[data-choose-theme]')].map(button => ({ theme: button.dataset.chooseTheme, pressed: button.getAttribute('aria-pressed') })),
          colours: [getComputedStyle(document.body).backgroundColor, getComputedStyle(hero).backgroundColor, getComputedStyle(hero.querySelector('h1')).color],
          select: document.querySelector('#album-kind').value,
        };
      });
      assert(state.chosen.every(button => button.pressed === String(button.theme === theme)), 'Theme buttons do not identify exactly one selected theme');
      assert(state.select === theme, 'Choosing a theme did not synchronize the local-note select');
      assertHeroSource(state.source, theme);
      const opener = page.locator('[data-open-current]').first();
      await opener.click();
      const reader = await artPageState(page, theme, 1);
      await page.locator('[data-reader-close]').click();
      await page.locator('#album-reader').waitFor({ state: 'hidden' });
      assert(await opener.evaluate(element => element === document.activeElement), 'Current-album close button did not return focus');
      await screenshot(page, `hero-theme-${theme}-1440.png`);
      states.push({ ...state, readerColours: [reader.surface, reader.ink] });
    }
    assert(new Set(states.map(state => state.source)).size === 3, 'Theme selection repeats the hero artwork');
    assert(new Set(states.map(state => JSON.stringify(state.colours))).size === 3, 'Three themes do not change the actual landing colours');
    assert(new Set(states.map(state => JSON.stringify(state.readerColours))).size === 3, 'Three themes do not change the actual reader colours');
    return { themes: states };
  });
  await check('decorative CSS sprites decode, stay in their sections and leave text and controls clear', async () => {
    const states = [];
    const assets = new Map();
    const fits = (inner, outer) => inner.left >= outer.left - 1 && inner.right <= outer.right + 1 && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
    const overlaps = (first, second) => Math.min(first.right, second.right) - Math.max(first.left, second.left) > 1 && Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top) > 1;
    try {
      for (const [width, height] of [[1440, 900], [375, 812]]) {
        await page.setViewportSize({ width, height });
        await loadPage(page);
        for (const theme of themes) {
          await page.locator(`[data-choose-theme="${theme}"]`).click();
          await page.waitForFunction(theme => document.documentElement.dataset.albumTheme === theme && document.body.getAnimations().every(animation => animation.playState !== 'running'), theme);
          const state = await decorativeSpriteState(page);
          assert(state.steps === 3 && state.detailDrawings === 1 && state.startDrawings === 1 && state.faqSprites > 0, 'Required step, drawing or FAQ decorations are missing');
          for (const sprite of state.sprites) {
            assert(sprite.hidden === 'true' && sprite.tabIndex < 0 && sprite.visible && sprite.box.width > 0 && sprite.box.height > 0, 'Decoration is hidden or exposed as interactive content: ' + JSON.stringify(sprite));
            assert(sprite.pointerEvents === 'none', 'Decoration can intercept pointer input: ' + sprite.classes);
            assert(sprite.section && ['details', 'process', 'start'].includes(sprite.section.id) && fits(sprite.box, sprite.section), 'Decoration leaves its own section: ' + JSON.stringify(sprite));
            assert(sprite.background && sprite.backgroundSize === '300% 200%' && sprite.backgroundRepeat === 'no-repeat', 'Sprite does not select a cell from its sheet: ' + JSON.stringify(sprite));
            const source = new URL(sprite.background);
            assert(source.origin === url.origin && source.pathname.startsWith(url.pathname + 'assets/decor/'), 'Decoration uses a non-local source: ' + sprite.background);
            const relative = decodeURIComponent(source.pathname.slice(url.pathname.length));
            assert(results.sourceHashes[relative], 'Decoration is not included in the source fixture: ' + relative);
            for (const protectedBox of state.protectedContent) assert(!overlaps(sprite.box, protectedBox), 'Decoration overlaps step text or a form control: ' + JSON.stringify({ sprite, protectedBox }));
          }
          for (const image of state.decoded) {
            assert(image.width === 1536 && image.height === 1024, 'Decorative sheet does not decode at its 3x2 source size: ' + JSON.stringify(image));
            if (assets.has(image.source)) continue;
            const relative = decodeURIComponent(new URL(image.source).pathname.slice(url.pathname.length));
            const file = path.resolve(projectRoot, relative);
            assert(file.startsWith(projectRoot + path.sep), 'Decorative sheet escaped the prototype directory');
            const response = await context.request.get(image.source);
            assert(response.status() === 200, 'Decorative sheet does not return 200: ' + relative);
            const body = await response.body();
            const sha256 = createHash('sha256').update(body).digest('hex');
            assert(sha256 === results.sourceHashes[relative], 'Served decorative sheet differs from its source: ' + relative);
            assets.set(image.source, { source: relative, status: response.status(), bytes: body.length, sha256, width: image.width, height: image.height });
          }
          const hitTests = [];
          for (const sprite of await page.locator('.scrap-sprite').all()) {
            await sprite.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
            const hit = await sprite.evaluate(element => {
              const rect = element.getBoundingClientRect();
              const x = Math.max(1, Math.min(innerWidth - 1, rect.left + rect.width / 2));
              const y = Math.max(1, Math.min(innerHeight - 1, rect.top + rect.height / 2));
              const target = document.elementFromPoint(x, y);
              return { classes: element.className, target: target?.tagName || null, intercepted: !!target && (target === element || element.contains(target)) };
            });
            assert(hit.target && !hit.intercepted, 'A decorative sprite intercepted a real hit test: ' + JSON.stringify(hit));
            hitTests.push(hit);
          }
          await assertLayout(page);
          const captures = [];
          for (const section of ['details', 'process', 'start']) captures.push(await decorativeSectionScreenshot(page, section, theme, width, height));
          states.push({ width, theme, ...state, hitTests, captures });
        }
      }
      assert(assets.size === 4, 'The three themes did not exercise all four decorative sheets');
      const captures = results.screenshots.filter(name => /\/decor-(details|process|start)-(sunny|home|night)-(1440|375)\.png$/.test(name));
      assert(captures.length === 18 && new Set(captures).size === 18, 'Expected eighteen actual decorative-section screenshots');
      return { states, assets: [...assets.values()], captures };
    } finally {
      await loadPage(page);
    }
  });
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await check(`keyboard skip link bypasses navigation at ${width}`, async () => {
      await page.setViewportSize({ width, height });
      await loadPage(page);
      await page.keyboard.press('Tab');
      assert(await page.locator('.skip-link').evaluate(element => element === document.activeElement), 'First Tab did not reach the skip link');
      const skip = await page.locator('.skip-link').boundingBox();
      assert(skip && skip.y >= 0 && skip.height > 0, 'Focused skip link is outside the screen');
      await page.keyboard.press('Enter');
      assert(await page.locator('#main').evaluate(element => element === document.activeElement), 'Skip link did not focus main content');
      await page.keyboard.press('Tab');
      assert(await page.evaluate(() => !!document.activeElement?.closest('#home') && !document.activeElement.closest('header')), 'Tab after the skip link returned to navigation instead of hero actions');
    });
    await check(`current navigation follows scrolling and links at ${width}`, async () => {
      await page.setViewportSize({ width, height });
      await loadPage(page);
      const targets = ['#albums', '#details', '#process'];
      const navigation = page.locator('#site-navigation');
      assert(await navigation.locator('a[href^="#"]').count() === targets.length, 'Expected the three content navigation links');
      await page.waitForFunction(() => !document.querySelectorAll('#site-navigation [aria-current]').length);
      for (const target of targets) {
        await page.locator(target).evaluate(element => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
        await page.waitForFunction(target => {
          const marked = document.querySelectorAll('#site-navigation [aria-current]');
          return marked.length === 1 && marked[0].getAttribute('href') === target && marked[0].getAttribute('aria-current') === 'location';
        }, target);
      }
      assert(new URL(page.url()).hash === '', 'Manual scrolling changed the URL hash');
      const mobileMenu = await page.locator('#menu-toggle').isVisible();
      if (mobileMenu) await page.locator('#menu-toggle').click();
      await navigation.locator('a[href="#details"]').click();
      await page.waitForFunction(() => location.hash === '#details' && document.querySelector('#site-navigation a[aria-current="location"]')?.getAttribute('href') === '#details');
      assert(await navigation.locator('[aria-current]').count() === 1, 'Clicking a navigation link marked more than one section');
      if (mobileMenu) assert(await page.locator('#menu-toggle').getAttribute('aria-expanded') === 'false', 'A navigation click left the phone menu open');
      await page.locator('#home').evaluate(element => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await page.waitForFunction(() => !document.querySelectorAll('#site-navigation [aria-current]').length);
      assert(new URL(page.url()).hash === '#details', 'Navigation tracking rewrote the hash after manual scrolling');
      return { manualTargets: targets, clickedTarget: '#details' };
    });
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await loadPage(page);
  await check('mobile menu: open, Escape and anchor close', async () => {
    const toggle = page.locator('#menu-toggle');
    const navigation = page.locator('#site-navigation');
    assert(await toggle.getAttribute('aria-controls') === 'site-navigation', 'Menu controls the wrong navigation');
    assert(await toggle.getAttribute('aria-expanded') === 'false', 'Menu starts expanded');
    assert(!await navigation.isVisible(), 'Mobile navigation starts visible');
    await toggle.click();
    assert(await toggle.getAttribute('aria-expanded') === 'true' && await navigation.isVisible(), 'Menu did not open');
    await page.keyboard.press('Escape');
    assert(await toggle.getAttribute('aria-expanded') === 'false' && !await navigation.isVisible(), 'Escape did not close the menu');
    await toggle.click();
    await navigation.locator('a[href^="#"]').first().click();
    assert(await toggle.getAttribute('aria-expanded') === 'false' && !await navigation.isVisible(), 'Navigation anchor left the mobile menu open');
  });
  const albumRuns = [];
  for (const [width, height] of [[1440, 900], [375, 812]]) {
    for (const theme of themes) {
      await check(`album ${theme}: all five pages, direct jumps, keyboard and focus at ${width}`, async () => {
        await page.setViewportSize({ width, height });
        await loadPage(page);
        const state = await inspectAlbum(page, theme, { capture: true, mobile: width === 375 });
        albumRuns.push({ width, theme, ...state });
        return state;
      });
    }
  }
  await check('all fifteen artworks, identities and stories are distinct and captured on desktop and mobile', async () => {
    assert(albumRuns.length === 6, 'Not all three albums completed both viewport runs');
    const desktop = albumRuns.filter(run => run.width === 1440);
    assert(new Set(desktop.map(run => run.title)).size === 3, 'Album titles are not distinct');
    const pages = desktop.flatMap(run => run.stages);
    assert(pages.length === 15 && new Set(pages.map(state => state.id)).size === 15 && new Set(pages.map(state => state.source)).size === 15, 'The three albums do not contain fifteen distinct artworks and identities');
    const sources = [];
    for (const state of pages) {
      const relative = decodeURIComponent(new URL(state.source).pathname.slice(url.pathname.length));
      const file = path.resolve(projectRoot, relative);
      assert(file.startsWith(projectRoot + path.sep), 'Album artwork escaped the prototype directory');
      const bytes = await fs.readFile(file);
      sources.push({ id: state.id, source: relative, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
    }
    assert(new Set(sources.map(source => source.sha256)).size === 15, 'Different page paths contain duplicated artwork bytes');
    const captures = results.screenshots.filter(name => /\/reader-(sunny|home|night)-0[1-5]-(1440|375)\.png$/.test(name));
    assert(captures.length === 30 && new Set(captures).size === 30, 'Expected thirty actual artwork screenshots');
    for (const mobile of albumRuns.filter(run => run.width === 375)) {
      const matching = desktop.find(run => run.theme === mobile.theme);
      assert(mobile.stages.every((state, index) => state.source === matching.stages[index].source && state.title === matching.stages[index].title && state.summary === matching.stages[index].summary), 'Mobile reading substituted page content');
    }
    return { sources, captures };
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await loadPage(page);
  await check('keyboard opens every exclusive FAQ answer and long text grows without clipping', async () => inspectExclusiveFaq(page, { stress: true, keyboard: true }));
  await check('media slots show and hide their labels', async () => {
    assert(await page.locator('[data-slot]').count() > 0, 'No data-slot media found');
    assert(await page.locator('img[data-slot]').count() === 0, 'A slot is attached to a replaced image');
    const frames = await visibleSlotFrames(page, 'figure[data-slot]');
    assert(frames.length >= 2 && frames.every(frame => frame.tag === 'FIGURE' && frame.label && !frame.labelVisible), 'Landing media slots do not start as labelled, hidden-debug figure frames');
    const before = await slotLabels(page);
    await page.locator('#slots-toggle').click();
    const shown = await slotLabels(page);
    const framesShown = await visibleSlotFrames(page, 'figure[data-slot]');
    const allFramesShown = await visibleSlotFrames(page);
    assert(shown > before, 'Slot toggle did not reveal media labels');
    assert(await page.locator('#slots-toggle').getAttribute('aria-pressed') === 'true', 'Slot toggle did not announce its pressed state');
    assert(framesShown.length === frames.length && framesShown.every(frame => frame.outline && frame.labelVisible), 'A media frame did not render its debug outline and label: ' + JSON.stringify(framesShown));
    assert(allFramesShown.length >= framesShown.length && allFramesShown.every(frame => frame.tag !== 'IMG' && frame.outline && frame.labelVisible), 'A new decorative slot did not render its debug outline and label: ' + JSON.stringify(allFramesShown));
    await assertLayout(page);
    await page.locator('[data-open-current]').first().click();
    await page.locator('#reader-stage .page-art').evaluate(image => image.decode());
    const readerSlots = await visibleSlotFrames(page, '#reader-stage [data-slot]');
    assert(readerSlots.length === 1 && readerSlots[0].tag === 'FIGURE' && readerSlots[0].outline && readerSlots[0].labelVisible, 'Reader book artwork has no working debug frame: ' + JSON.stringify(readerSlots));
    await page.locator('[data-reader-close]').click();
    await page.locator('#slots-toggle').click();
    assert(await slotLabels(page) === before, 'Slot toggle did not hide its labels');
    assert(await page.locator('#slots-toggle').getAttribute('aria-pressed') === 'false', 'Slot toggle kept its pressed state');
    assert((await visibleSlotFrames(page)).every(frame => !frame.labelVisible), 'Slot toggle left a media label visible');
    return { labelsShown: shown, frames: framesShown, allFrames: allFramesShown, readerSlots };
  });
  await check('brief rejects empty and whitespace notes with an accessible error', async () => {
    const note = page.locator('#album-note');
    const form = page.locator('#album-brief');
    const error = page.locator('#brief-error');
    assert(await note.getAttribute('required') !== null, 'Album note is not required');
    assert(await note.getAttribute('maxlength') === '600', 'Album note does not have maxlength 600');
    const choices = await page.locator('#album-kind option').evaluateAll(options => options.map(option => option.value));
    assert(choices.length === 3 && themes.every(theme => choices.includes(theme)), 'Brief is missing a current album theme');
    for (const value of ['', '   \n  ']) {
      await note.fill(value);
      await form.getByRole('button', { name: 'Составить заметку', exact: true }).click();
      await error.waitFor({ state: 'visible' });
      assert(await error.getAttribute('role') === 'alert' && (await error.innerText()).trim(), 'Brief error is not an announced message');
      assert(await note.evaluate(element => element === document.activeElement), 'Invalid note did not receive focus');
      assert(!await page.locator('#brief-result').isVisible(), 'Invalid note produced a result');
    }
    const originalHeight = await note.evaluate(element => element.style.height);
    try {
      await note.evaluate(element => { element.style.height = '420px'; });
      const resized = await page.evaluate(() => {
        const footer = document.querySelector('#start').getBoundingClientRect();
        const form = document.querySelector('#album-brief').getBoundingClientRect();
        const links = document.querySelector('.closing-links').getBoundingClientRect();
        return { footerBottom: footer.bottom, formBottom: form.bottom, linksTop: links.top, linksBottom: links.bottom };
      });
      assert(resized.formBottom <= resized.linksTop + 1 && resized.linksBottom <= resized.footerBottom + 1, 'Resizing an invalid note clips the footer or overlaps legal links: ' + JSON.stringify(resized));
    } finally {
      await note.evaluate((element, height) => { element.style.height = height; }, originalHeight);
    }
    await note.fill('а'.repeat(600));
    await note.press('End');
    await note.pressSequentially('б');
    assert((await note.inputValue()).length === 600, 'Typing can exceed maxlength 600');
  });
  await check('invalid notes and keyboard focus have sufficient contrast in light and night themes', async () => {
    await page.setViewportSize({ width: 375, height: 812 });
    await loadPage(page);
    const states = [];
    for (const theme of themes) {
      await page.locator(`[data-choose-theme="${theme}"]`).click();
      await page.waitForFunction(theme => document.documentElement.dataset.albumTheme === theme && document.body.getAnimations().every(animation => animation.playState !== 'running'), theme);
      const note = page.locator('#album-note');
      await note.fill('');
      await page.locator('#album-brief').getByRole('button', { name: 'Составить заметку', exact: true }).click();
      await page.locator('#brief-error').waitFor({ state: 'visible' });
      assert(await note.evaluate(element => element === document.activeElement), 'Invalid note did not receive focus in ' + theme);
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      const state = await note.evaluate(element => {
        const parse = value => {
          if (!/^rgba?\(/.test(value)) throw new Error('Unsupported computed colour: ' + value);
          const components = value.match(/[\d.]+/g).map(Number);
          return [...components.slice(0, 3), components[3] ?? 1];
        };
        const composite = (foreground, background) => {
          const alpha = foreground[3] + background[3] * (1 - foreground[3]);
          return [...foreground.slice(0, 3).map((channel, index) => (channel * foreground[3] + background[index] * background[3] * (1 - foreground[3])) / (alpha || 1)), alpha];
        };
        const background = node => node ? composite(parse(getComputedStyle(node).backgroundColor), background(node.parentElement)) : [255, 255, 255, 1];
        const luminance = colour => colour.slice(0, 3).map(channel => channel / 255).map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
        const contrast = (foreground, backdrop) => {
          const values = [luminance(composite(foreground, backdrop)), luminance(backdrop)].sort((a, b) => b - a);
          return (values[0] + 0.05) / (values[1] + 0.05);
        };
        const error = document.querySelector('#brief-error');
        const style = getComputedStyle(element);
        const errorStyle = getComputedStyle(error);
        const field = background(element);
        const surface = background(element.parentElement);
        return {
          theme: document.documentElement.dataset.albumTheme,
          focused: element === document.activeElement,
          focusVisible: element.matches(':focus-visible'),
          invalid: element.getAttribute('aria-invalid'),
          describedByError: (element.getAttribute('aria-describedby') || '').split(/\s+/).includes('brief-error'),
          errorRole: error.getAttribute('role'),
          errorText: error.textContent.trim(),
          colours: { border: style.borderTopColor, field: style.backgroundColor, surface: getComputedStyle(element.parentElement).backgroundColor, error: errorStyle.color, outline: style.outlineColor },
          borderWidth: parseFloat(style.borderTopWidth),
          borderStyle: style.borderTopStyle,
          outlineWidth: parseFloat(style.outlineWidth),
          outlineStyle: style.outlineStyle,
          outlineOffset: parseFloat(style.outlineOffset),
          contrast: {
            errorBorderOnField: contrast(parse(style.borderTopColor), field),
            errorBorderOnSurface: contrast(parse(style.borderTopColor), surface),
            errorText: contrast(parse(errorStyle.color), background(error)),
            focusRing: contrast(parse(style.outlineColor), surface),
          },
        };
      });
      assert(state.focused && state.focusVisible, 'Keyboard focus is missing from the invalid note in ' + theme);
      assert(state.invalid === 'true' && state.describedByError && state.errorRole === 'alert' && state.errorText, 'Invalid note has no associated announced error in ' + theme);
      assert(state.borderWidth >= 1 && state.borderStyle !== 'none' && state.contrast.errorBorderOnField >= 3 && state.contrast.errorBorderOnSurface >= 3, 'Invalid border lacks 3:1 contrast in ' + theme + ': ' + JSON.stringify(state));
      assert(state.contrast.errorText >= 4.5, 'Small error text lacks 4.5:1 contrast in ' + theme + ': ' + JSON.stringify(state));
      assert(state.outlineWidth >= 3 && state.outlineStyle !== 'none' && state.outlineOffset >= 0 && state.contrast.focusRing >= 3, 'Keyboard focus lacks a 3px, 3:1 visible ring in ' + theme + ': ' + JSON.stringify(state));
      await note.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await screenshot(page, `invalid-focus-${theme}-375.png`);
      states.push(state);
    }
    return { themes: states };
  });
  await check('brief renders HTML literally, stays local and downloads a text file', async () => {
    const note = '<img src=x onerror="window.__albumQAInjected=1"> Наше лето <em>вместе</em>';
    const form = page.locator('#album-brief');
    await page.locator('#album-kind').selectOption('home');
    await page.locator('#hero-book-art').evaluate(image => image.decode());
    await page.locator('#album-note').fill(note);
    await page.waitForLoadState('networkidle');
    const count = requests.length;
    await form.getByRole('button', { name: 'Составить заметку', exact: true }).click();
    await page.locator('#brief-result').waitFor({ state: 'visible' });
    const result = page.locator('#brief-result-text');
    assert((await result.textContent()).includes(note), 'Brief did not preserve the note as text');
    assert(await result.locator('img, em, script, iframe, svg').count() === 0, 'Brief parsed user input as HTML');
    assert(await page.evaluate(() => window.__albumQAInjected === undefined), 'Brief executed user input');
    await page.waitForLoadState('networkidle');
    assert(requests.length === count, 'Submitting the local brief made a network request');
    await assertLayout(page);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-download-brief]').click(),
    ]);
    const filename = download.suggestedFilename();
    assert(/\.txt$/i.test(filename) && !/[\\/<>:"|?*\x00-\x1f]/.test(filename), 'Unsafe or unexpected download filename: ' + filename);
    assert(await download.failure() === null, 'Text download failed');
    const downloadPath = path.join(output, 'brief-download.txt');
    await download.saveAs(downloadPath);
    const content = await fs.readFile(downloadPath, 'utf8');
    assert(content.includes(note), 'Downloaded text does not contain the brief note');
    return { downloadFilename: filename };
  });
  await check('theme and select changes preserve the draft and invalidate the prepared note', async () => {
    const note = 'Черновик о нашем общем лете.';
    await page.locator('#album-note').fill(note);
    const compose = page.locator('#album-brief').getByRole('button', { name: 'Составить заметку', exact: true });
    await compose.click();
    assert(await page.locator('#brief-result').isVisible(), 'A valid draft did not create a local result');
    await page.locator('[data-choose-theme="sunny"]').click();
    assert(await page.locator('#album-note').inputValue() === note, 'Hero theme selection discarded the draft');
    assert(await page.locator('#album-kind').inputValue() === 'sunny' && !await page.locator('#brief-result').isVisible(), 'Hero theme selection left a stale prepared note');
    await compose.click();
    await page.locator('#album-kind').selectOption('night');
    assert(await page.locator('html').getAttribute('data-album-theme') === 'night', 'Manual select did not update the site theme');
    await page.locator('#hero-book-art').evaluate(image => image.decode());
    assertHeroSource(await page.locator('#hero-book-art').evaluate(image => image.currentSrc || image.src), 'night');
    assert(await page.locator('#album-note').inputValue() === note && !await page.locator('#brief-result').isVisible(), 'Manual select discarded the draft or left a stale result');
    await compose.click();
    const label = await page.locator('#album-kind option:checked').textContent();
    const text = await page.locator('#brief-result-text').textContent();
    assert(text.includes(note) && text.includes(label.trim()), 'Recomposing did not use the latest theme and retained draft');
    await page.locator('#album-note').fill(note + ' Ещё одна строчка.');
    assert(!await page.locator('#brief-result').isVisible(), 'Editing the note left an outdated result visible');
  });
  for (const [width, height] of [[1440, 900], [390, 844], [320, 740]]) {
    await check(`exclusive FAQ and maximum brief stay contained at ${width}`, async () => {
      await page.setViewportSize({ width, height });
      await loadPage(page);
      const state = await assertExpandedFlow(page);
      const filename = `expanded-closing-${width}.png`;
      await page.locator('#start').screenshot({ path: path.join(previews, filename) });
      results.screenshots.push('previews/' + filename);
      if (width === 390) {
        const faqFilename = 'expanded-faq-390.png';
        await page.locator('#process').screenshot({ path: path.join(previews, faqFilename) });
        results.screenshots.push('previews/' + faqFilename);
      }
      return { geometry: state };
    });
  }
  await check('brief does not write browser storage', async () => {
    const state = await page.evaluate(() => ({ writes: window.__albumStorageWrites, local: localStorage.length, session: sessionStorage.length }));
    assert(!results.storageWrites.length && !state.writes.length && state.local === 0 && state.session === 0, 'Page wrote browser storage: ' + JSON.stringify({ ...state, allWrites: results.storageWrites }));
    assert((await context.cookies()).length === 0, 'Page saved cookies');
  });

  await check('sprite motion enters once, respects cooldown and cancels offscreen, hidden or reduced', async () => {
    const motionContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
    const motionPage = await motionContext.newPage();
    track(motionPage, 'sprite-motion');
    const handles = [];
    const evidence = [];
    const count = () => motionPage.evaluate(() => document.getAnimations().filter(animation => animation.id === 'decor-sway' && (animation.playState === 'running' || animation.pending)).length);
    const scrollTo = selector => motionPage.locator(selector).evaluate(async element => {
      element.scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const hover = async selector => { await motionPage.mouse.move(1, 1); await motionPage.locator(selector).hover(); };
    let baseline;
    const capture = async phase => {
      await motionPage.waitForFunction(() => document.getAnimations().some(animation => animation.id === 'decor-sway' && animation.playState === 'running'));
      const handle = await motionPage.evaluateHandle(() => {
        const animations = document.getAnimations().filter(animation => animation.id === 'decor-sway' && (animation.playState === 'running' || animation.pending));
        return {
          animations,
          settled: Promise.all(animations.map(animation => animation.finished.then(() => 'finished', error => error.name === 'AbortError' ? 'cancelled' : error.name))),
          details: animations.map(animation => {
            const element = animation.effect.target;
            const style = getComputedStyle(element);
            const bounds = element.closest('.detail-collage, .process-grid article, .faq-keepsakes, .start-copy').getBoundingClientRect();
            const area = Math.max(0, Math.min(innerWidth, bounds.right) - Math.max(0, bounds.left)) * Math.max(0, Math.min(innerHeight, bounds.bottom) - Math.max(0, bounds.top));
            return {
              classes: element.className.split(/\s+/).filter(name => name !== 'moment-pending').join(' '), transform: style.transform, pointerEvents: style.pointerEvents,
              startedAt: animation.startTime ?? performance.now() - Number(animation.currentTime),
              visibleRatio: area / (bounds.width * bounds.height), timing: animation.effect.getTiming(),
              frames: animation.effect.getKeyframes().map(frame => ({ rotate: frame.rotate, translate: frame.translate, transform: frame.transform })),
            };
          }),
        };
      });
      handles.push(handle);
      const details = await handle.evaluate(value => value.details);
      evidence.push({ phase, details });
      assert(details.length > 0 && details.length <= 2, 'Sprite motion exceeds its global concurrency limit: ' + phase);
      for (const detail of details) {
        const original = baseline.find(item => item.classes === detail.classes);
        assert(original && detail.transform === original.transform, 'Motion replaces the base CSS tilt: ' + detail.classes);
        if (detail.classes.includes('scrap-sprite')) assert(detail.pointerEvents === 'none', 'Animated sprite intercepts pointer input');
        assert(detail.visibleRatio >= 0.24 && detail.timing.duration === 1100 && detail.timing.iterations === 1 && detail.timing.fill === 'none', 'Sprite motion is offscreen, infinite or has the wrong finite timing: ' + JSON.stringify(detail));
        assert(detail.frames.length >= 2 && detail.frames.every(frame => !frame.transform && Math.abs(parseFloat(frame.rotate)) <= 1 && (frame.translate.match(/-?[\d.]+/g) || []).every(value => Math.abs(Number(value)) <= 2)), 'Sprite motion exceeds its gentle additive movement: ' + JSON.stringify(detail));
      }
      return { handle, details };
    };
    const settled = async (motion, expected, phase) => {
      const outcomes = await motion.handle.evaluate(value => Promise.race([value.settled, new Promise((_, reject) => setTimeout(() => reject(new Error('Finite sprite motion did not settle within 3 seconds')), 3000))]));
      assert(outcomes.every(outcome => outcome === expected), 'Unexpected sprite animation outcome at ' + phase + ': ' + outcomes.join(', '));
      evidence.push({ phase, outcomes });
    };
    try {
      await motionPage.goto(url.href, { waitUntil: 'networkidle' });
      await motionPage.evaluate(() => document.fonts.ready);
      assert(await motionPage.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches), 'Motion test has no fine hover pointer');
      baseline = await motionPage.locator('.scrap-sprite, .start-envelope').evaluateAll(elements => elements.map(element => ({ classes: element.className.split(/\s+/).filter(name => name !== 'moment-pending').join(' '), transform: getComputedStyle(element).transform, rotate: getComputedStyle(element).rotate, translate: getComputedStyle(element).translate, inline: element.style.transform, width: element.offsetWidth, height: element.offsetHeight, left: element.offsetLeft, top: element.offsetTop })));
      assert(await count() === 0, 'Offscreen sprites animate before their first visible entry');
      await scrollTo('.process-grid article:first-child');
      const entry = await capture('first visible entry');
      await motionPage.waitForTimeout(200);
      const pose = await entry.handle.evaluate(value => value.animations.map(animation => ({ rotate: getComputedStyle(animation.effect.target).rotate, translate: getComputedStyle(animation.effect.target).translate })));
      assert(pose.some(style => Math.abs(parseFloat(style.rotate)) > 0.01 && (style.translate.match(/-?[\d.]+/g) || []).some(value => Math.abs(Number(value)) > 0.01)), 'The running sprite animation has no actual computed movement');
      evidence.push({ phase: 'actual entry pose', pose });
      await settled(entry, 'finished', 'natural entry completion');
      await hover('.process-grid article:first-child');
      await motionPage.waitForTimeout(200);
      assert(await count() === 0, 'Hover replay starts during the four-second cooldown');
      await motionPage.waitForFunction(start => performance.now() - start >= 4100, entry.details[0].startedAt);
      await hover('.process-grid article:first-child');
      const replay = await capture('hover after cooldown');
      await motionPage.emulateMedia({ reducedMotion: 'reduce' });
      await settled(replay, 'cancelled', 'dynamic reduced-motion cancellation');
      await scrollTo('.process-grid');
      await hover('.process-grid article:first-child');
      await motionPage.waitForTimeout(200);
      assert(await count() === 0, 'A fresh host starts entry/hover motion under reduced motion');
      await motionPage.emulateMedia({ reducedMotion: 'no-preference' });
      await motionPage.goto(url.href, { waitUntil: 'networkidle' });
      await motionPage.evaluate(() => document.fonts.ready);
      await scrollTo('#home');
      await scrollTo('.process-grid');
      const simultaneous = await capture('three visible process hosts');
      assert(simultaneous.details.length === 2, 'Three visible hosts did not exercise the two-animation limit');
      await scrollTo('#home');
      await settled(simultaneous, 'cancelled', 'real offscreen cancellation');
      assert(await count() === 0, 'Offscreen sprite motion remains active');
      await scrollTo('.start-copy');
      const hidden = await capture('visible closing composition');
      const nativeVisibility = await motionPage.evaluate(() => ({ hidden: document.hidden, visibilityState: document.visibilityState }));
      await motionPage.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
      try {
        await settled(hidden, 'cancelled', 'controlled document.hidden handler');
        const freshProcess = await motionPage.locator('.process-grid article').evaluateAll((elements, played) => elements.findIndex(element => !played.includes(element.querySelector('.scrap-sprite').className.split(/\s+/).filter(name => name !== 'moment-pending').join(' '))), simultaneous.details.map(detail => detail.classes));
        assert(freshProcess >= 0, 'Concurrency test left no fresh host for the hidden-start guard');
        await scrollTo('.process-grid');
        await hover(`.process-grid article:nth-child(${freshProcess + 1})`);
        await motionPage.waitForTimeout(200);
        assert(await count() === 0, 'Hidden-document handler allows entry/hover on a fresh host');
      } finally {
        await motionPage.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
      }
      evidence.push({ phase: 'hidden handler boundary', method: 'Controlled document.hidden getter and visibilitychange event; not native background-tab evidence', nativeVisibility });
      await scrollTo('#home');
      await scrollTo('.process-grid');
      const deferred = await capture('first visible entry of the previously pending process host');
      await settled(deferred, 'finished', 'natural deferred-host entry completion');
      await motionPage.waitForFunction(start => performance.now() - start >= 4100, simultaneous.details[0].startedAt);
      await scrollTo('#home');
      await scrollTo('.process-grid article:first-child');
      await motionPage.waitForTimeout(200);
      assert(await count() === 0, 'A seen composition replays automatically after re-entry');
      await hover('.process-grid article:first-child');
      const finalReplay = await capture('hover remains available after re-entry');
      await settled(finalReplay, 'finished', 'natural hover completion');
      assert(await count() === 0, 'Sprite motion does not finish');
      const restored = await motionPage.locator('.scrap-sprite, .start-envelope').evaluateAll(elements => elements.map(element => ({ classes: element.className.split(/\s+/).filter(name => name !== 'moment-pending').join(' '), transform: getComputedStyle(element).transform, rotate: getComputedStyle(element).rotate, translate: getComputedStyle(element).translate, inline: element.style.transform, width: element.offsetWidth, height: element.offsetHeight, left: element.offsetLeft, top: element.offsetTop })));
      assert(JSON.stringify(restored) === JSON.stringify(baseline), 'Sprite motion changes base CSS, inline tilt or layout after finishing/cancelling');
      assert(await motionPage.locator('.moment-pending').count() === 0, 'Sprite motion left queued drawings hidden after cancellation/completion');
      await assertLayout(motionPage);
      return { viewport: [1440, 900], baseline, restored, evidence };
    } finally {
      results.spriteMotionEvidence = evidence;
      for (const handle of handles) await handle.dispose();
      await motionContext.close();
    }
  });

  await check('hero lines draw, stars move finitely and replay/theme changes preserve the whole book', async () => {
    const paperContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
    await watchPaperMotion(paperContext);
    const paperPage = await paperContext.newPage();
    track(paperPage, 'hero-paper-moments');
    const evidence = {};
    try {
      evidence.served = [];
      for (const relative of ['hero-moments.js', 'hero-manifest.json', 'assets/hero/night-clean.webp', 'assets/hero/night-clean-small.webp', '../../assets/album-sprites/png/starry-childhood/red-star.png']) {
        const response = await paperContext.request.get(new URL(relative, url).href);
        const body = await response.body();
        const sha256 = createHash('sha256').update(body).digest('hex');
        assert(response.status() === 200 && sha256 === results.sourceHashes[relative], 'Served hero moment fixture differs from its source: ' + relative);
        evidence.served.push({ relative, status: response.status(), bytes: body.length, sha256 });
      }
      await paperPage.goto(url.href, { waitUntil: 'networkidle' });
      await paperPage.evaluate(() => document.fonts.ready);
      await paperPage.locator('[data-choose-theme="night"]').click();
      await paperPage.locator('#hero-book-art').evaluate(image => image.decode());
      assertHeroSource(await paperPage.locator('#hero-book-art').evaluate(image => image.currentSrc || image.src), 'night');
      const replay = paperPage.locator('[data-replay-moment]');
      assert(await replay.count() === 1 && await replay.isEnabled(), 'Hero has no usable replay button');
      const target = await replay.boundingBox();
      assert(target.width >= 43 && target.height >= 43, 'Replay target is smaller than 44px');
      // Theme selection may scroll the copy; frame the complete scene for this proof.
      await paperPage.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      evidence.viewportBeforeReplay = await paperPage.locator('[data-moment-scene="hero"] [data-draw], [data-replay-moment]').evaluateAll(elements => elements.map(element => {
        const box = element.getBoundingClientRect();
        return { draw: element.dataset.draw, replay: element.hasAttribute('data-replay-moment'), top: box.top, bottom: box.bottom, left: box.left, right: box.right, visible: (box.width > 0 || box.height > 0) && box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight };
      }));
      assert(evidence.viewportBeforeReplay.length === 4 && evidence.viewportBeforeReplay.every(target => target.visible), 'Full-scene replay requires three paths and its button in the viewport: ' + JSON.stringify(evidence.viewportBeforeReplay));
      // Theme entry is automatic; the explicit replay respects its five-second cooldown.
      await paperPage.waitForTimeout(5300);
      const replayStarted = Date.now();
      await replay.click();
      await paperPage.waitForFunction(() => document.getAnimations().some(animation => animation.id === 'paper-draw' && animation.playState === 'running'));
      evidence.start = await paperState(paperPage, '[data-moment-scene="hero"]');
      assert(evidence.start.paths.length === 3 && evidence.start.paths.every(line => line.length === 1 && line.offset > .5), 'Night replay did not begin three real normalized line drawings: ' + JSON.stringify(evidence.start));
      await screenshot(paperPage, 'moment-night-0-1440.png');
      await paperPage.waitForTimeout(450);
      evidence.middle = await paperState(paperPage, '[data-moment-scene="hero"]');
      assert(evidence.middle.paths.some((line, index) => line.offset > 0 && line.offset < evidence.start.paths[index].offset - .01), 'Computed line offsets did not progress through an intermediate drawn state');
      assert(evidence.middle.paths.filter(line => line.kind?.startsWith('underline')).some(line => line.offset > 0 && line.offset < 1), 'Book underlines have no intermediate drawn state');
      await screenshot(paperPage, 'moment-night-mid-1440.png');
      await paperPage.waitForFunction(() => document.getAnimations().some(animation => animation.id === 'paper-star' && animation.playState === 'running'));
      await paperPage.waitForTimeout(250);
      evidence.starPose = await paperPage.locator('[data-moment-scene="hero"] [data-star]').evaluateAll(elements => elements.map(element => ({ rotate: getComputedStyle(element).rotate, translate: getComputedStyle(element).translate })));
      assert(evidence.starPose.some(pose => Math.abs(parseFloat(pose.rotate)) > .01 && (pose.translate.match(/-?[\d.]+/g) || []).some(number => Math.abs(Number(number)) > .01)), 'Running stars have no real computed rotation and translation');
      await paperIdle(paperPage);
      evidence.replayDurationMs = Date.now() - replayStarted;
      assert(evidence.replayDurationMs <= 4300, 'Hero scene outlasts its four-second budget including queued stars: ' + evidence.replayDurationMs);
      evidence.end = await paperState(paperPage, '[data-moment-scene="hero"]');
      assertPaperFinal(evidence.end, 'natural hero completion');
      await screenshot(paperPage, 'moment-night-end-1440.png');
      evidence.placement = await paperPage.locator('[data-moment-scene="hero"] [data-star]').evaluateAll(elements => elements.map(element => {
        const svg = element.ownerSVGElement;
        const matrix = svg.getScreenCTM().inverse().multiply(element.getScreenCTM());
        const box = element.getBBox();
        const points = [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(matrix));
        return { tag: element.tagName, hasPng: element.tagName.toLowerCase() === 'image' || !!element.querySelector('image'), left: Math.min(...points.map(point => point.x)), top: Math.min(...points.map(point => point.y)), right: Math.max(...points.map(point => point.x)), bottom: Math.max(...points.map(point => point.y)), viewBox: svg.getAttribute('viewBox'), pointerEvents: getComputedStyle(element).pointerEvents };
      }));
      assert(evidence.placement.length === 3 && evidence.placement.filter(star => star.hasPng).length === 2, 'Night book does not contain two PNG stars and one vector sparkle');
      const photographs = [[792, 365, 1428, 782], [876, 111, 1049, 291], [1171, 144, 1368, 324], [103, 665, 417, 904], [312, 277, 491, 447], [300, 418, 539, 592], [438, 590, 635, 673]];
      const centres = [[618.5, 293], [668.5, 398], [683, 550]];
      for (const [index, star] of evidence.placement.entries()) {
        assert(star.viewBox === '0 0 1536 1024' && star.left >= 75 && star.right <= 1465 && star.top >= 45 && star.bottom <= 925, 'Star leaves the native book-page bounds: ' + JSON.stringify(star));
        assert(Math.hypot((star.left + star.right) / 2 - centres[index][0], (star.top + star.bottom) / 2 - centres[index][1]) <= 2, 'Static SVG star lost its native pivot: ' + JSON.stringify(star));
        assert(star.pointerEvents === 'none', 'Book star intercepts pointer input');
        assert(photographs.every(([left, top, right, bottom]) => Math.min(star.right, right) <= Math.max(star.left, left) || Math.min(star.bottom, bottom) <= Math.max(star.top, top)), 'Star covers a photograph or the child face: ' + JSON.stringify(star));
      }
      await paperPage.waitForTimeout(1600);
      await replay.click();
      await paperPage.waitForFunction(() => document.getAnimations().some(animation => animation.id === 'paper-draw' && animation.playState === 'running'));
      await paperPage.locator('#start').evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await paperPage.waitForFunction(() => !document.querySelector('[data-moment-scene="hero"]').getAnimations({ subtree: true }).some(animation => animation.id.startsWith('paper-') && (animation.playState === 'running' || animation.pending)));
      assertPaperFinal(await paperState(paperPage, '[data-moment-scene="hero"]'), 'offscreen cancellation');
      await paperPage.locator('#home').evaluate(element => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await paperPage.locator('[data-choose-theme="home"]').click();
      await paperPage.locator('[data-choose-theme="night"]').click();
      await paperPage.waitForFunction(() => document.getAnimations().some(animation => animation.id === 'paper-draw' && animation.playState === 'running'));
      await paperPage.locator('[data-open-current]').first().click();
      assert(await paperPage.locator('#album-reader').evaluate(element => element.open), 'Reader did not open during the hero moment');
      await paperIdle(paperPage);
      assertPaperFinal(await paperState(paperPage, '[data-moment-scene="hero"]'), 'reader-open cancellation');
      await paperPage.locator('[data-reader-close]').click();
      evidence.themes = [];
      for (const [width, height] of [[1440, 900], [375, 812]]) {
        await paperPage.setViewportSize({ width, height });
        for (const theme of themes) {
          await paperPage.locator('[data-choose-theme="' + theme + '"]').click();
          await paperPage.locator('#hero-book-art').evaluate(image => image.decode());
          await paperPage.waitForTimeout(80);
          const transition = await paperPage.evaluate(() => {
            const state = element => {
              const box = element.getBoundingClientRect();
              return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, onscreen: (box.width > 0 || box.height > 0) && box.right > 0 && box.left < innerWidth && box.bottom >= 0 && box.top <= innerHeight, pending: element.classList.contains('moment-pending'), offset: element.hasAttribute('data-draw') ? parseFloat(getComputedStyle(element).strokeDashoffset) : null };
            };
            return { pending: [...document.querySelectorAll('.moment-pending')].map(state), wave: state(document.querySelector('.hero-scribble [data-draw]')) };
          });
          assert(transition.pending.every(target => target.onscreen), 'Theme queued a hidden offscreen target before waiting: ' + JSON.stringify({ theme, width, transition }));
          if (!transition.wave.onscreen) assert(transition.wave.offset === 0 && !transition.wave.pending, 'Offscreen wave is not immediately a complete still: ' + JSON.stringify({ theme, width, transition }));
          await paperIdle(paperPage);
          const source = await paperPage.locator('#hero-book-art').evaluate(image => image.currentSrc || image.src);
          assertHeroSource(source, theme);
          const visibleStars = await paperPage.locator('[data-moment-scene="hero"] [data-star]').evaluateAll(elements => elements.filter(element => element.getClientRects().length > 0).length);
          assert(visibleStars === (theme === 'night' ? 3 : 0), 'Night-only star layer is visible in the wrong theme');
          assertPaperFinal(await paperState(paperPage, '[data-moment-scene="hero"]'), `hero theme ${theme} at ${width}`);
          await assertLayout(paperPage);
          await screenshot(paperPage, `hero-moment-theme-${theme}-${width}.png`);
          evidence.themes.push({ theme, width, source, visibleStars, transitionBeforeIdle: transition });
        }
      }
      evidence.budget = await paperPage.evaluate(() => window.__paperMotionQA);
      assertPaperBudget(evidence.budget);
      assert(evidence.budget.starMovement > .01 && evidence.budget.timings.filter(item => item.id === 'paper-star').length >= 3, 'Not all three stars exercised finite motion');
      return evidence;
    } finally {
      results.heroMomentEvidence = evidence;
      await paperContext.close();
    }
  });

  await check('lower lines and drawings reveal on entry and become complete stills on cancellation or reduced motion', async () => {
    const paperContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
    await watchPaperMotion(paperContext);
    const paperPage = await paperContext.newPage();
    track(paperPage, 'lower-paper-moments');
    const evidence = [];
    const scrollTo = selector => paperPage.locator(selector).first().evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const capture = async (scene, id) => {
      await paperPage.waitForFunction(({ scene, id }) => document.getAnimations().some(animation => animation.id === id && animation.playState === 'running' && animation.effect.target.closest('[data-moment-scene]')?.dataset.momentScene === scene), { scene, id });
      await paperPage.waitForTimeout(250);
      const state = await paperState(paperPage, `[data-moment-scene="${scene}"]`);
      if (id === 'paper-appear') assert(state.appearances.some(item => item.opacity > 0 && item.opacity < 1 && item.clip !== 'none' && (item.clip.match(/[\d.]+/g) || []).some(number => Number(number) > 0 && Number(number) < 100)), 'Drawing has no real partially revealed state: ' + JSON.stringify(state));
      else assert(state.paths.some(item => item.offset > 0 && item.offset < 1), 'Lower line has no real intermediate stroke: ' + JSON.stringify(state));
      evidence.push({ scene, id, middle: state });
    };
    try {
      await paperPage.goto(url.href, { waitUntil: 'networkidle' });
      await paperPage.evaluate(() => document.fonts.ready);
      const inventory = await paperPage.locator('[data-moment-scene]').evaluateAll(elements => elements.map(element => element.dataset.momentScene));
      assert(inventory.filter(scene => scene === 'step').length === 3 && ['hero', 'details', 'faq', 'start'].every(scene => inventory.filter(item => item === scene).length === 1), 'Draw scenes do not cover the hero, details, three steps, FAQ and closing');
      assert(await paperPage.locator('.sprite-drawing[data-appear]').count() === 2, 'Expected two real drawing-card reveals');
      const detailsStarted = Date.now();
      await scrollTo('[data-moment-scene="details"]');
      await capture('details', 'paper-appear');
      await scrollTo('#home');
      await paperPage.waitForFunction(() => !document.querySelector('[data-moment-scene="details"]').getAnimations({ subtree: true }).some(animation => animation.playState === 'running' || animation.pending));
      assert(Date.now() - detailsStarted <= 4300, 'Details moment outlasts its scene budget');
      assertPaperFinal(await paperState(paperPage, '[data-moment-scene="details"]'), 'details offscreen cancellation');
      const stepsStarted = Date.now();
      await scrollTo('.process-grid');
      await capture('step', 'paper-draw');
      await paperIdle(paperPage);
      assert(Date.now() - stepsStarted <= 4300, 'Queued step moments outlast their scene budget');
      const stepsFinal = await paperState(paperPage, '[data-moment-scene="step"]');
      assert(stepsFinal.paths.length === 3, 'Not all three step lines remain present');
      assertPaperFinal(stepsFinal, 'natural step completion');
      const faqStarted = Date.now();
      await scrollTo('[data-moment-scene="faq"]');
      await capture('faq', 'paper-draw');
      await paperIdle(paperPage);
      assert(Date.now() - faqStarted <= 4300, 'FAQ moment outlasts its scene budget');
      assertPaperFinal(await paperState(paperPage, '[data-moment-scene="faq"]'), 'natural FAQ completion');
      const closingStarted = Date.now();
      await scrollTo('[data-moment-scene="start"]');
      await capture('start', 'paper-appear');
      await paperPage.emulateMedia({ reducedMotion: 'reduce' });
      await paperIdle(paperPage);
      assert(Date.now() - closingStarted <= 4300, 'Closing moment outlasts its scene budget');
      assertPaperFinal(await paperState(paperPage), 'dynamic reduced-motion cancellation');
      assert(await paperPage.locator('[data-replay-moment]').isDisabled(), 'Replay is enabled under reduced motion');
      await scrollTo('#home');
      await paperPage.waitForTimeout(1800);
      await paperIdle(paperPage);
      assertPaperFinal(await paperState(paperPage), 're-entry under reduced motion');
      const budget = await paperPage.evaluate(() => window.__paperMotionQA);
      assertPaperBudget(budget);
      assert(['paper-draw', 'paper-appear', 'decor-sway'].every(id => budget.kinds.includes(id)), 'Shared concurrency test missed draw, appearance or legacy sway');
      await assertLayout(paperPage);
      return { inventory, evidence, budget };
    } finally {
      results.lowerMomentEvidence = evidence;
      await paperContext.close();
    }
  });

  await check('manual replay works with a trusted click on short desktop and a trusted tap on a phone', async () => {
    const regressions = [];
    for (const { width, height, touch } of [{ width: 1280, height: 720, touch: false }, { width: 375, height: 812, touch: true }]) {
      const replayContext = await browser.newContext({ viewport: { width, height }, reducedMotion: 'no-preference', hasTouch: touch, isMobile: touch });
      await watchPaperMotion(replayContext);
      const replayPage = await replayContext.newPage();
      track(replayPage, `manual-replay-${width}-${touch ? 'tap' : 'click'}`);
      try {
        regressions.push(await manualReplayProof(replayPage, { touch, filename: `manual-replay-${width}-${touch ? 'tap' : 'click'}` }));
      } finally {
        await replayContext.close();
      }
    }
    return { regressions };
  });

  const reducedContext = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 375, height: 812 } });
  const reducedPage = await reducedContext.newPage();
  track(reducedPage, 'reduced-motion');
  await check('reduced motion keeps content and album controls usable', async () => {
    await loadPage(reducedPage);
    assert(await reducedPage.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), 'Reduced-motion preference is not active');
    const motion = await reducedPage.evaluate(() => {
      const active = document.getAnimations().filter(animation => {
        const timing = animation.effect?.getComputedTiming();
        return animation.playState === 'running' && (timing?.iterations === Infinity || Number(timing?.duration) > 50);
      }).length;
      const styled = [...document.querySelectorAll('main *, footer *, #album-reader *')].filter(element => {
        const style = getComputedStyle(element);
        return style.animationName !== 'none' && style.animationDuration.split(',').some(value => parseFloat(value) * (value.trim().endsWith('ms') ? 1 : 1000) > 50);
      }).length;
      return { active, styled };
    });
    assert(motion.active === 0 && motion.styled === 0, 'Motion remains enabled under reduced motion: ' + JSON.stringify(motion));
    const paper = await paperState(reducedPage);
    assertPaperFinal(paper, 'initial reduced-motion load');
    assert(await reducedPage.locator('[data-replay-moment]').isDisabled(), 'Reduced-motion user can trigger a drawing replay');
    for (const moment of await reducedPage.locator('[data-moment="picture-develops"]').all()) {
      assert(await moment.getAttribute('data-moment-still') === 'reduced', 'Photograph moment did not select its reduced-motion still');
    }
    await assertLayout(reducedPage);
    await reducedPage.locator('[data-open-current]').first().click();
    await reducedPage.locator('[data-reader-next]').click();
    const turn = await reducedPage.locator('.album-page').evaluate(article => ({ animation: getComputedStyle(article).animationName, transform: getComputedStyle(article).transform, running: article.getAnimations().filter(animation => animation.playState === 'running').length }));
    assert(turn.animation === 'none' && turn.transform === 'none' && turn.running === 0, 'Page turn animates under reduced motion: ' + JSON.stringify(turn));
    await artPageState(reducedPage, 'sunny', 2);
    await reducedPage.keyboard.press('Escape');
    return { motion, paper, turn, album: await inspectAlbum(reducedPage, 'home', { mobile: true }) };
  });
  await reducedContext.close();

  const noJsContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 375, height: 812 } });
  const noJsPage = await noJsContext.newPage();
  track(noJsPage, 'no-js');
  await check('without JavaScript, photographs, text and native FAQ remain available', async () => {
    await loadPage(noJsPage, { scriptless: true });
    await assertLayout(noJsPage);
    assert(await noJsPage.evaluate(() => !document.getAnimations().some(animation => animation.effect?.target?.matches('.scrap-sprite, .start-envelope'))), 'Decorative sprites animate without JavaScript');
    const paper = await paperState(noJsPage);
    assertPaperFinal(paper, 'JavaScript-disabled load');
    assert(await noJsPage.locator('main h1').isVisible(), 'No-JS title is hidden');
    assert((await noJsPage.locator('main').innerText()).trim().length > 700, 'No-JS content is missing');
    assert(await noJsPage.locator('main img:visible').count() >= 3, 'No-JS photographs are missing');
    assert(await noJsPage.locator('footer#start .noscript-note').isVisible(), 'Closing footer has no readable no-JS alternative for the form');
    const actions = noJsPage.locator('[data-needs-js]');
    assert(await actions.count() > 0, 'JS-only actions are not marked');
    for (let index = 0; index < await actions.count(); index++) assert(!await actions.nth(index).isVisible(), 'A JS-only action remains visible without JavaScript');
    for (const selector of ['[data-open-album]', '[data-open-current]', '[data-choose-theme]', '[data-download-brief]', '#slots-toggle']) {
      const buttons = noJsPage.locator(selector);
      for (let index = 0; index < await buttons.count(); index++) assert(!await buttons.nth(index).isVisible(), 'Dead no-JS action remains visible: ' + selector);
    }
    const staticLinks = await noJsPage.locator('a[href]').evaluateAll(anchors => anchors
      .filter(anchor => /\/assets\/albums\/(sunny|home|night)\/0[1-5]\.webp$/.test(new URL(anchor.href).pathname))
      .map(anchor => ({ href: anchor.href, text: anchor.textContent.trim(), visible: anchor.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) })));
    assert(staticLinks.length === 15 && new Set(staticLinks.map(link => link.href)).size === 15, 'No-JS page does not expose fifteen distinct full-art links');
    const linkProofs = [];
    for (const theme of themes) {
      for (let number = 1; number <= 5; number++) {
        const relative = `assets/albums/${theme}/${String(number).padStart(2, '0')}.webp`;
        const resource = new URL(relative, url).href;
        const link = staticLinks.find(link => link.href === resource);
        assert(link?.visible && link.text, 'No-JS artwork link is missing, hidden or unlabelled: ' + relative);
        const response = await noJsContext.request.get(resource);
        assert(response.status() === 200, 'No-JS artwork link does not return 200: ' + relative);
        const body = await response.body();
        const sha256 = createHash('sha256').update(body).digest('hex');
        assert(sha256 === results.sourceHashes[relative], 'No-JS link content differs from the source: ' + relative);
        linkProofs.push({ source: relative, status: response.status(), bytes: body.length, sha256 });
      }
    }
    const details = noJsPage.locator('.faq details');
    assert(await details.count() === 4, 'No-JS page is missing FAQ answers');
    for (let index = 0; index < 4; index++) {
      const item = details.nth(index);
      assert(await item.getAttribute('name') === 'album-faq', 'No-JS FAQ is missing its native group');
      await item.locator('summary').focus();
      await noJsPage.keyboard.press(index % 2 ? 'Space' : 'Enter');
      assert(await item.evaluate(element => element.open) && await noJsPage.locator('.faq details[open]').count() === 1, 'Native FAQ exclusivity does not work without JavaScript');
      assert(await item.locator('p').isVisible() && (await item.locator('p').textContent()).trim(), 'No-JS FAQ answer is unavailable');
      const unclipped = await item.evaluate(element => {
        const answer = element.getBoundingClientRect();
        const text = element.querySelector('p').getBoundingClientRect();
        const section = element.closest('#process').getBoundingClientRect();
        return text.left >= answer.left - 1 && text.right <= answer.right + 1 && text.top >= answer.top - 1 && text.bottom <= answer.bottom + 1
          && answer.left >= section.left - 1 && answer.right <= section.right + 1 && answer.top >= section.top - 1 && answer.bottom <= section.bottom + 1;
      });
      assert(unclipped, 'No-JS FAQ answer is clipped or leaves its section');
    }
    await screenshot(noJsPage, 'no-js-375.png');
    return { artworkLinks: linkProofs, paper };
  });
  await noJsContext.close();
  await check('no network writes, failed resources or console errors', async () => {
    for (const resource of new Set(results.abortedImageRequests.map(request => request.url))) {
      const relative = decodeURIComponent(new URL(resource).pathname.slice(url.pathname.length));
      const file = path.resolve(projectRoot, relative);
      assert(file.startsWith(projectRoot + path.sep), 'Canceled image escaped the prototype directory');
      const response = await context.request.get(resource);
      assert(response.status() === 200, 'Canceled image is unavailable on retry: ' + resource);
      const body = await response.body();
      const actual = createHash('sha256').update(body).digest('hex');
      const expected = createHash('sha256').update(await fs.readFile(file)).digest('hex');
      assert(actual === expected, 'Canceled image differs from its source: ' + resource);
      results.verifiedImageAborts.push({ url: resource, status: response.status(), bytes: body.length, sha256: actual });
    }
    assert(!results.networkWrites.length, 'Non-read network requests: ' + JSON.stringify(results.networkWrites));
    assert(!results.websocketMessages.length, 'Page sent WebSocket messages');
    assert(!results.badResponses.length, 'Failed resources: ' + JSON.stringify(results.badResponses));
    assert(!results.consoleErrors.length, 'Console errors: ' + JSON.stringify(results.consoleErrors));
  });
  await check('tested source files stayed unchanged during the run', async () => {
    results.sourceHashesAfter = {};
    for (const [name, hash] of Object.entries(results.sourceHashes)) {
      assert(hash !== null, 'Required source file was missing at the start: ' + name);
      const current = createHash('sha256').update(await fs.readFile(path.join(projectRoot, name))).digest('hex');
      results.sourceHashesAfter[name] = current;
      assert(current === hash, 'Source changed while QA was running: ' + name);
    }
  });
  await context.close();
} catch (error) {
  results.failures.push({ name: 'setup or navigation', error: error.message });
  console.error(error.message);
} finally {
  await browser?.close();
  results.finishedAt = new Date().toISOString();
  results.status = results.failures.length ? 'FAIL' : 'PASS';
  await fs.writeFile(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
}
console.log(JSON.stringify({ status: results.status, checks: results.checks.length, failures: results.failures.length, output }));
if (results.failures.length) process.exitCode = 1;
