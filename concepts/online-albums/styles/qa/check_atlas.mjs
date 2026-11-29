import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const atlasRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = path.resolve(atlasRoot, '../../..');
const args = {};
const usage = 'node check_atlas.mjs --url <HTTP atlas URL> --playwright-module <installed module> [--browser-path <Edge executable>] [--output <directory>] [--baseline <baseline.json>]';
if (process.argv.includes('--help')) { console.log(usage); process.exit(0); }
for (let index = 2; index < process.argv.length; index += 2) {
  const name = process.argv[index];
  const value = process.argv[index + 1];
  if (!['--url', '--playwright-module', '--browser-path', '--output', '--baseline'].includes(name) || !value || value.startsWith('--')) throw new Error(usage);
  args[name.slice(2)] = value;
}
const modulePath = args['playwright-module'] || process.env.PLAYWRIGHT_MODULE_PATH;
if (!modulePath) throw new Error('Supply --playwright-module or PLAYWRIGHT_MODULE_PATH.');
const { chromium } = require(modulePath);
const url = new URL(args.url || 'http://127.0.0.1:8773/concepts/online-albums/styles/');
if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Serve the atlas over HTTP.');
if (!url.pathname.endsWith('/')) url.pathname += '/';
url.search = '';
url.hash = '';
const output = path.resolve(args.output || path.join(repositoryRoot, 'output/album-warm/style-atlas-30-2026-11-29/qa'));
const baselinePath = path.resolve(args.baseline || path.join(repositoryRoot, 'output/album-warm/style-atlas-30-2026-11-29/baseline.json'));
const familyIds = ['fabric', 'archive', 'garden', 'travel', 'childhood', 'celebrations'];
const sizes = [[320, 740], [375, 812], [768, 1024], [1024, 768], [1440, 900]];
const results = {
  startedAt: new Date().toISOString(), url: url.href, viewports: sizes,
  checks: [], failures: [], consoleErrors: [], warnings: [], badResponses: [], failedRequests: [],
  abortedImages: [], verifiedImageAborts: [], externalRequests: [], networkWrites: [], webSockets: [], storageWrites: [],
  sourceHashes: {}, sourceHashesAfter: {}, screenshots: [], openings: { 1440: [], 375: [] },
  visualReview: { status: 'NOT_PERFORMED', scope: 'All thirty artworks require individual and side-by-side human review; technical PASS and hashes do not establish visual diversity.' },
};
await fs.mkdir(path.join(output, 'previews'), { recursive: true });
try {
  results.head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repositoryRoot, encoding: 'utf8' }).trim();
  results.branch = execFileSync('git', ['branch', '--show-current'], { cwd: repositoryRoot, encoding: 'utf8' }).trim();
} catch { results.head = null; }

const sha = raw => createHash('sha256').update(raw).digest('hex');
const relative = file => path.relative(repositoryRoot, file).split(path.sep).join('/');
const sourceUrl = value => new URL(value, url).href;
const multiset = values => [...values].sort();
function assert(condition, message) { if (!condition) throw new Error(message); }
function same(actual, expected, message) { assert(JSON.stringify(actual) === JSON.stringify(expected), message + ': ' + JSON.stringify({ actual, expected })); }
function localFile(projectPath) {
  assert(typeof projectPath === 'string' && projectPath && !projectPath.includes('\\') && !projectPath.includes(':') && !projectPath.split('/').includes('..'), 'Unsafe project path: ' + projectPath);
  const file = path.resolve(repositoryRoot, projectPath);
  assert(file.startsWith(repositoryRoot + path.sep), 'Project path escapes repository: ' + projectPath);
  return file;
}
async function check(name, action) {
  const started = Date.now();
  try {
    const evidence = await action();
    results.checks.push({ name, status: 'PASS', milliseconds: Date.now() - started, evidence });
    console.log('PASS ' + name);
    return true;
  } catch (error) {
    const failure = { name, status: 'FAIL', milliseconds: Date.now() - started, error: error.message };
    results.checks.push(failure);
    results.failures.push(failure);
    console.error('FAIL ' + name + ': ' + error.message);
    return false;
  }
}

function track(page, label) {
  let navigations = 0;
  page.on('console', message => {
    const item = { label, text: message.text(), location: message.location() };
    if (message.type() === 'error') results.consoleErrors.push(item);
    if (message.type() === 'warning') results.warnings.push(item);
  });
  page.on('pageerror', error => results.consoleErrors.push({ label, text: error.message }));
  page.on('request', request => {
    const target = new URL(request.url());
    if (['http:', 'https:'].includes(target.protocol) && target.origin !== url.origin) results.externalRequests.push({ label, method: request.method(), url: request.url() });
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) results.networkWrites.push({ label, method: request.method(), url: request.url() });
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) navigations++;
  });
  page.on('response', response => { if (response.status() >= 400) results.badResponses.push({ label, status: response.status(), url: response.url() }); });
  page.on('requestfailed', request => {
    const item = { label, url: request.url(), error: request.failure()?.errorText, kind: request.resourceType() };
    if (item.kind === 'image' && item.error === 'net::ERR_ABORTED' && new URL(item.url).origin === url.origin) results.abortedImages.push(item);
    else results.failedRequests.push(item);
  });
  page.on('websocket', socket => results.webSockets.push({ label, url: socket.url() }));
  return () => navigations;
}

async function newContext(browser, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference', ...options });
  await context.exposeBinding('__atlasQAStorageWrite', (_, item) => results.storageWrites.push(item));
  await context.addInitScript(() => {
    for (const method of ['setItem', 'removeItem', 'clear']) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function (...values) {
        window.__atlasQAStorageWrite({ storage: this === localStorage ? 'localStorage' : 'sessionStorage', method });
        return original.apply(this, values);
      };
    }
  });
  return context;
}

async function load(page, address = url.href, scriptless = false) {
  await page.goto(address, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  if (!scriptless) await page.locator('.concept-card[data-concept]').nth(29).waitFor({ state: 'attached' });
}

async function layout(page) {
  const state = await page.evaluate(() => {
    const shown = element => element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true });
    const scope = document.querySelector('dialog:modal') || document;
    const targets = [...scope.querySelectorAll('button,a[href],input,select,textarea,summary')].filter(element => shown(element) && !element.matches('.skip-link'));
    return {
      viewport: [innerWidth, innerHeight], scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth,
      h1: document.querySelectorAll('h1').length,
      controls: targets.map(element => { const rect = element.getBoundingClientRect(); return { name: element.getAttribute('aria-label') || element.textContent.trim(), tag: element.tagName, width: rect.width, height: rect.height }; }),
      broken: [...document.images].filter(image => image.currentSrc && image.complete && !image.naturalWidth).map(image => image.currentSrc),
      missingAlt: [...document.images].filter(image => !image.hasAttribute('alt')).map(image => image.src),
    };
  });
  assert(state.scrollWidth <= state.clientWidth + 1, 'Horizontal document overflow: ' + JSON.stringify(state));
  assert(state.h1 === 1, 'Expected one h1');
  assert(!state.broken.length && !state.missingAlt.length, 'Broken images or missing alt: ' + JSON.stringify(state));
  const invalidControls = state.controls.filter(control => !control.name || control.width < 43 || control.height < 43);
  assert(!invalidControls.length, 'Unnamed or smaller than 44px controls: ' + JSON.stringify(invalidControls));
  return state;
}


let concepts, families, manifest, baseline, artworks;

async function decode(figure) {
  const images = await figure.locator('img').evaluateAll(images => Promise.all(images.map(async image => {
    await image.decode();
    return { src: image.currentSrc || image.src, width: image.naturalWidth, height: image.naturalHeight };
  })));
  assert(images.length === 1 && images.every(image => image.width > 0 && image.height > 0), 'Artwork must contain one decoded whole-spread image');
}

async function artworkState(figure) {
  return figure.evaluate(async figure => {
    const rect = element => {
      const box = element.getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height };
    };
    const image = figure.querySelector('img.whole-spread-art');
    if (!image) throw new Error('Whole-spread artwork image is absent');
    const source = image.currentSrc || image.src;
    const bitmapSizes = window.__atlasQABitmapSizes ||= {};
    if (!bitmapSizes[source]) {
      const response = await fetch(source);
      if (!response.ok) throw new Error('Cannot decode registered artwork bitmap: ' + source);
      const bitmap = await createImageBitmap(await response.blob());
      bitmapSizes[source] = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
    }
    // Width-descriptor srcset can density-correct naturalWidth; verify the actual decoded bitmap.
    const pixels = bitmapSizes[source];
    const style = getComputedStyle(image), box = rect(image);
    const padding = ['Left', 'Top', 'Right', 'Bottom'].map(side => (parseFloat(style['border' + side + 'Width']) || 0) + (parseFloat(style['padding' + side]) || 0));
    const content = { left: box.left + padding[0], top: box.top + padding[1], width: box.width - padding[0] - padding[2], height: box.height - padding[1] - padding[3] };
    const scale = Math.min(content.width / pixels.width, content.height / pixels.height);
    const paintedWidth = pixels.width * scale, paintedHeight = pixels.height * scale;
    const position = style.objectPosition.split(/\s+/);
    if (position.length !== 2 || position.some(part => !/^[\d.]+%$/.test(part))) throw new Error('Contain proof requires percentage object-position');
    const painted = { left: content.left + (content.width - paintedWidth) * parseFloat(position[0]) / 100, top: content.top + (content.height - paintedHeight) * parseFloat(position[1]) / 100, width: paintedWidth, height: paintedHeight };
    painted.right = painted.left + painted.width; painted.bottom = painted.top + painted.height;
    const clips = [];
    for (let node = image.parentElement; node && !node.matches('dialog'); node = node.parentElement) {
      const own = getComputedStyle(node), area = node.getBoundingClientRect();
      const clip = { selector: node.id || node.className || node.tagName, x: /hidden|clip|auto|scroll/.test(own.overflowX), y: /hidden|clip|auto|scroll/.test(own.overflowY), left: area.left + node.clientLeft, top: area.top + node.clientTop };
      clip.right = clip.left + node.clientWidth; clip.bottom = clip.top + node.clientHeight;
      if (clip.x || clip.y) clips.push(clip);
    }
    return {
      id: figure.dataset.artwork, imageCount: figure.querySelectorAll('img').length,
      src: source, width: pixels.width, height: pixels.height, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight,
      fallbackSrc: image.src, sizes: image.sizes,
      candidates: image.srcset.split(',').filter(value => value.trim()).map(value => { const [src, descriptor] = value.trim().split(/\s+/); return [new URL(src, document.baseURI).href, descriptor]; }),
      alt: image.alt, loading: image.loading, fit: style.objectFit, position: style.objectPosition,
      imageBox: box, figure: rect(figure), painted, clips,
      forbidden: figure.querySelectorAll('.album-book,.page-leaf,.page-heading,.page-note,.photo-slot,.book-decor').length,
      visible: image.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }),
    };
  });
}

function validateArtwork(state, concept, preview) {
  const record = artworks.get(concept.id);
  const asset = preview ? [record.small, record.full].find(item => sourceUrl(item.src) === state.src) : record.full;
  assert(state.id === concept.id && state.imageCount === 1, 'Artwork is duplicated or has the wrong identity: ' + concept.id);
  assert(asset && state.src === sourceUrl(asset.src), 'Artwork uses an unregistered ' + (preview ? 'responsive preview' : 'full image') + ': ' + concept.id + ' / ' + state.src);
  if (preview) {
    assert(state.fallbackSrc === sourceUrl(record.small.src) && state.sizes.trim(), 'Responsive preview omits its thumbnail fallback or sizes');
    same(multiset(state.candidates.map(item => item.join(' '))), multiset([[sourceUrl(record.small.src), '600w'], [sourceUrl(record.full.src), '1440w']].map(item => item.join(' '))), 'Preview srcset differs from its two registered derivatives');
  }
  assert(state.width === asset.width && state.height === asset.height, 'Decoded artwork dimensions differ from the manifest: ' + concept.id);
  assert(state.fit === 'contain' && state.visible && state.painted.width > 0 && state.painted.height > 0, 'Whole artwork is hidden, cropped or empty: ' + concept.id);
  assert(state.alt === concept.artwork.alt && state.alt.trim().length >= 20, 'Artwork omits its meaningful concept description: ' + concept.id);
  assert(state.loading === (preview ? 'lazy' : 'eager'), 'Artwork has the wrong loading priority: ' + concept.id);
  assert(state.forbidden === 0, 'Fake page/photo/decor overlays remain inside the complete raster');
  const p = state.painted, f = state.figure;
  assert(p.left >= f.left - 1 && p.right <= f.right + 1 && p.top >= f.top - 1 && p.bottom <= f.bottom + 1, 'Whole artwork escapes its figure: ' + concept.id);
  for (const clip of state.clips) {
    assert(!clip.x || (p.left >= clip.left - 2 && p.right <= clip.right + 2), 'Raster is horizontally clipped by ' + clip.selector + ': ' + concept.id);
    // Card thumbnails can be below the viewport, but local overflow must never crop the bitmap.
    if (clip.selector !== 'reader-stage') assert(!clip.y || (p.top >= clip.top - 2 && p.bottom <= clip.bottom + 2), 'Raster is vertically clipped by ' + clip.selector + ': ' + concept.id);
  }
}

async function readerState(page, concept, width) {
  const dialog = page.locator('#concept-reader');
  await dialog.waitFor({ state: 'visible' });
  const figure = page.locator('#reader-stage figure.album-artwork');
  await page.waitForFunction(id => document.querySelector('#reader-stage figure.album-artwork')?.dataset.artwork === id, concept.id);
  assert(await figure.count() === 1, 'Reader omits or duplicates the whole artwork');
  await decode(figure);
  const state = await artworkState(figure);
  validateArtwork(state, concept, false);
  const modal = await dialog.evaluate(element => {
    const rect = node => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
    const stage = element.querySelector('#reader-stage'), s = rect(stage);
    return {
      native: element instanceof HTMLDialogElement && element.open && element.matches(':modal'),
      label: (element.getAttribute('aria-labelledby') || '').split(/\s+/).map(id => document.getElementById(id)?.textContent.trim()).filter(Boolean).join(' '),
      box: rect(element), viewport: { width: innerWidth, height: innerHeight },
      stage: { ...s, left: s.left + stage.clientLeft, top: s.top + stage.clientTop, right: s.left + stage.clientLeft + stage.clientWidth, bottom: s.top + stage.clientTop + stage.clientHeight },
      horizontal: element.scrollWidth > element.clientWidth + 1 || stage.scrollWidth > stage.clientWidth + 1,
      scrollTop: stage.scrollTop, zoomed: stage.classList.contains('zoomed'),
      oldOverlays: stage.querySelectorAll('.album-book,.page-leaf,.page-heading,.page-note,.photo-slot,.book-decor').length,
      focusedInside: element.contains(document.activeElement),
    };
  });
  assert(modal.native && modal.label.includes(concept.title), 'Reader is not a labelled native dialog for ' + concept.id);
  assert(modal.box.left >= -1 && modal.box.right <= width + 1 && modal.box.top >= -1 && modal.box.bottom <= modal.viewport.height + 1 && !modal.horizontal, 'Reader escapes the viewport: ' + concept.id);
  assert(!modal.zoomed && modal.scrollTop <= 1, 'Opening/changing a concept did not reset zoom and scroll');
  assert(!modal.oldOverlays && modal.focusedInside, 'Reader retains fake overlays or did not receive focus');
  const p = state.painted, s = modal.stage;
  assert(p.left >= s.left - 2 && p.right <= s.right + 2 && p.top >= s.top - 2 && p.bottom <= s.bottom + 2, 'Initial reader does not display the complete spread inside its stage: ' + concept.id);
  const position = (await page.locator('#concept-position').innerText()).match(/\d+/g)?.map(Number);
  const index = concepts.findIndex(item => item.id === concept.id);
  same(position, [index + 1, 30], 'Reader position is wrong');
  assert(new URL(page.url()).searchParams.get('album') === concept.id, 'Opening did not set the album query');
  assert(await page.locator('[data-prev-concept]').isDisabled() === (index === 0), 'Wrong previous disabled state');
  assert(await page.locator('[data-next-concept]').isDisabled() === (index === 29), 'Wrong next disabled state');
  const zoom = page.locator('[data-zoom-artwork]');
  assert(await zoom.count() === 1, 'Reader needs exactly one zoom control');
  assert(await zoom.isVisible() === (width < 700), 'Zoom control has the wrong responsive visibility');
  if (width < 700) assert(await zoom.getAttribute('aria-expanded') === 'false', 'Initial zoom control is not collapsed');
  await layout(page);
  return { ...state, modal, position };
}

async function zoomState(page, concept) {
  const toggle = page.locator('[data-zoom-artwork]');
  const before = (await page.locator('#concept-position').innerText()).trim();
  assert(await toggle.isVisible(), 'Mobile page enlargement control is hidden');
  const controlled = await toggle.getAttribute('aria-controls');
  assert(controlled && await page.locator('#' + controlled).count() === 1, 'Enlargement has no valid aria-controls target');
  await toggle.click();
  await page.waitForFunction(() => document.querySelector('#reader-stage').classList.contains('zoomed'));
  assert(await toggle.getAttribute('aria-expanded') === 'true', 'Zoom control does not expose its expanded state');
  await page.locator('#reader-stage .art-leaf img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
  const state = await page.locator('#reader-stage').evaluate(stage => {
    const rect = node => { const b = node.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height }; };
    return {
      box: rect(stage), clientWidth: stage.clientWidth, scrollWidth: stage.scrollWidth, scrollHeight: stage.scrollHeight,
      leaves: [...stage.querySelectorAll('.art-leaf')].map(leaf => {
        const image = leaf.querySelector('img'), style = getComputedStyle(leaf);
        return { side: leaf.classList.contains('left') ? 'left' : leaf.classList.contains('right') ? 'right' : '', ...rect(leaf), visible: leaf.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }), clip: style.overflowX, imageCount: leaf.querySelectorAll('img').length, image: image && { ...rect(image), src: image.currentSrc || image.src, alt: image.alt, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight } };
      }),
    };
  });
  const full = artworks.get(concept.id).full;
  same(state.leaves.map(leaf => leaf.side), ['left', 'right'], 'Zoom must expose the left and right half in reading order');
  assert(state.scrollWidth <= state.clientWidth + 1, 'Page enlargement makes the stage overflow horizontally');
  for (const leaf of state.leaves) {
    assert(leaf.visible && leaf.width >= state.clientWidth * .85 && /hidden|clip/.test(leaf.clip), 'Enlarged half is hidden, too small or does not clip its other half');
    assert(leaf.left >= state.box.left - 1 && leaf.right <= state.box.right + 1, 'Enlarged page escapes its stage');
    assert(Math.abs(leaf.width / leaf.height - full.width / (2 * full.height)) < .012, 'Enlarged page has a stretched aspect ratio');
    const image = leaf.image;
    assert(leaf.imageCount === 1 && image.src === sourceUrl(full.src) && image.naturalWidth === full.width && image.naturalHeight === full.height && image.alt === '', 'Enlarged page substitutes its source or repeats accessible content');
    assert(Math.abs(image.right - image.left - leaf.width * 2) <= 2 && Math.abs(image.bottom - image.top - leaf.height) <= 2, 'Half-page image is stretched or not exactly double-width');
    assert(Math.abs(image.top - leaf.top) <= 2, 'Half-page image is vertically displaced');
    assert(Math.abs((leaf.side === 'left' ? image.left - leaf.left : image.right - leaf.right)) <= 2, 'Zoom shows the wrong half of the spread');
  }
  assert(state.leaves[1].top >= state.leaves[0].bottom - 1 && Math.abs(state.leaves[0].left - state.leaves[1].left) <= 2, 'Mobile enlarged pages are not vertically stacked');
  assert((await page.locator('#concept-position').innerText()).trim() === before && new URL(page.url()).searchParams.get('album') === concept.id, 'Zoom incorrectly counts pages as new concepts');
  await layout(page);
  return state;
}

async function closeReader(page, opener) {
  await page.keyboard.press('Escape');
  await page.locator('#concept-reader').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => !new URL(location.href).searchParams.has('album'));
  assert(await opener.evaluate(element => element === document.activeElement), 'Escape did not restore focus to the exact opener');
}

async function captureReader(page, concept, width, height, zoomed = false) {
  const needed = zoomed ? await page.locator('#concept-reader').evaluate(dialog => {
    const stage = dialog.querySelector('#reader-stage');
    return Math.ceil(stage.scrollHeight + dialog.getBoundingClientRect().height - stage.clientHeight + 60);
  }) : height;
  const captureHeight = Math.max(height, needed);
  assert(captureHeight <= 6000, 'Reader needs an unreasonable capture height: ' + concept.id);
  try {
    if (captureHeight !== height) await page.setViewportSize({ width, height: captureHeight });
    await page.locator('#reader-stage').evaluate(stage => { stage.scrollTop = 0; });
    const complete = await page.locator('#reader-stage').evaluate((stage, zoomed) => {
      const box = stage.getBoundingClientRect();
      const top = box.top + stage.clientTop, left = box.left + stage.clientLeft;
      const targets = [...stage.querySelectorAll(zoomed ? '.art-leaf' : 'figure.album-artwork')];
      return targets.length === (zoomed ? 2 : 1) && targets.every(target => {
        const rect = target.getBoundingClientRect();
        return rect.top >= top - 2 && rect.bottom <= top + stage.clientHeight + 2 && rect.left >= left - 2 && rect.right <= left + stage.clientWidth + 2;
      });
    }, zoomed);
    assert(complete, 'Screenshot would omit part of the complete spread or its enlarged leaves: ' + concept.id);
    const filename = 'reader-' + concept.id + '-' + width + (zoomed ? '-zoom' : '') + '.png';
    await page.screenshot({ path: path.join(output, 'previews', filename), animations: 'disabled', caret: 'hide' });
    results.screenshots.push({ path: 'previews/' + filename, concept: concept.id, zoomed, viewport: { width, height: captureHeight }, testedViewport: { width, height } });
    return filename;
  } finally {
    if (captureHeight !== height) await page.setViewportSize({ width, height });
  }
}

let browser, context;
try {
  const dataSource = await fs.readFile(path.join(atlasRoot, 'concepts.js'));
  ({ concepts, families } = await import('data:text/javascript;base64,' + dataSource.toString('base64')));
  manifest = JSON.parse(await fs.readFile(path.join(atlasRoot, 'assets-manifest.json'), 'utf8'));
  const baselineSource = await fs.readFile(baselinePath);
  baseline = JSON.parse(baselineSource.toString('utf8'));
  const dataOK = await check('complete registry has thirty individually registered artworks and six families of five', async () => {
    assert(Array.isArray(concepts) && concepts.length === 30 && new Set(concepts.map(item => item.id)).size === 30 && new Set(concepts.map(item => item.title)).size === 30, 'Expected thirty unique IDs and titles');
    same(multiset(families.map(item => item.id)), multiset(familyIds), 'Wrong family registry');
    for (const family of familyIds) assert(concepts.filter(item => item.family === family).length === 5, 'Family must contain five concepts: ' + family);
    assert(manifest.schemaVersion === 2 && manifest.mode === 'complete' && manifest.complete === true && manifest.expectedCount === 30 && manifest.readyCount === 30 && Array.isArray(manifest.missing) && manifest.missing.length === 0, 'Full acceptance requires a complete schema2 manifest; partial output is not a PASS');
    assert(Array.isArray(manifest.artworks) && manifest.artworks.length === 30, 'Manifest must register thirty raster artworks');
    same(multiset(manifest.families.map(item => item.id)), multiset(familyIds), 'Manifest has the wrong family registry');
    for (const family of manifest.families) assert(family.count === 5 && family.readyCount === 5, 'Manifest family is incomplete: ' + family.id);
    same(multiset(manifest.artworks.map(item => item.id)), multiset(concepts.map(item => item.id)), 'Artwork registry IDs differ from concepts.js');
    artworks = new Map(manifest.artworks.map(item => [item.id, item]));
    const paths = [];
    for (const concept of concepts) {
      const art = artworks.get(concept.id);
      assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(concept.id) && concept.title && concept.note && concept.artwork?.alt?.trim().length >= 20, 'Incomplete raster concept: ' + concept.id);
      assert(art.title === concept.title && art.family === concept.family, 'Manifest identity differs from concept data: ' + concept.id);
      for (const kind of ['source', 'full', 'small']) {
        const asset = art[kind];
        localFile(asset.projectPath);
        assert(asset.width > 0 && asset.height > 0 && asset.bytes > 0 && /^[a-f0-9]{64}$/.test(asset.sha256), 'Invalid artwork metadata: ' + concept.id + '/' + kind);
        assert(Math.abs(asset.width / asset.height - 1.5) < .001, 'Whole spread source or derivative is not 3:2');
        assert(sourceUrl(asset.src) === new URL(asset.projectPath, new URL('../../../', url)).href, 'Page-relative and project paths disagree');
        assert(asset.src.startsWith('assets/art-20261129/' + (kind === 'source' ? 'originals/' : kind + '/')) && asset.src.endsWith('/' + concept.id + (kind === 'source' ? '.png' : '.webp')), 'Unexpected artwork path');
        paths.push(asset.projectPath);
      }
      same([art.full.width, art.full.height, art.small.width, art.small.height], [1440, 960, 600, 400], 'Wrong derivative dimensions');
      same([concept.artwork.full, concept.artwork.small, concept.artwork.width, concept.artwork.height], [art.full.src, art.small.src, art.full.width, art.full.height], 'Concept artwork references differ from its manifest');
      assert(art.provenance?.fictional_people === true && art.provenance.tool && art.provenance.promptRef?.projectPath && art.provenance.promptRef.entryId && art.provenance.promptRef.entrySha256, 'Artwork provenance is incomplete');
      localFile(art.provenance.promptRef.projectPath);
      for (const reference of art.provenance.references || []) localFile(reference);
    }
    assert(new Set(paths).size === 90, 'Artwork file paths are reused across concepts');
    assert(new Set(manifest.artworks.map(art => art.full.sha256)).size === 30, 'An identical bitmap file is registered under multiple concept IDs; this is an asset integrity check, not a visual diversity assessment');
    results.dataSummary = { concepts: 30, families: families.map(family => ({ id: family.id, count: concepts.filter(item => item.family === family.id).length })), artworks: 30, assets: paths.length };
    return results.dataSummary;
  });
  assert(dataOK, 'Raster data contract failed; do not evaluate a partial or stale UI as complete');

  const files = new Set([relative(fileURLToPath(import.meta.url))]);
  for (const entry of await fs.readdir(atlasRoot, { withFileTypes: true })) if (entry.isFile() && /\.(html|css|js|json|py)$/.test(entry.name)) files.add(relative(path.join(atlasRoot, entry.name)));
  assert(Array.isArray(manifest.sources) && manifest.sources.length, 'Asset manifest has no source whitelist');
  const registered = new Map([...manifest.sources, ...manifest.artworks.flatMap(art => [art.source, art.full, art.small])].map(entry => [entry.projectPath, entry]));
  await check('registered artwork bytes and metadata match the current source files', async () => {
    for (const entry of registered.values()) {
      const raw = await fs.readFile(localFile(entry.projectPath));
      assert(raw.length === entry.bytes && sha(raw) === entry.sha256, 'Registered asset changed: ' + entry.projectPath);
      if (entry.projectPath.endsWith('.png') && entry.width && entry.height) assert(raw.length >= 24 && raw.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && raw.readUInt32BE(16) === entry.width && raw.readUInt32BE(20) === entry.height, 'Original PNG dimensions differ from the manifest: ' + entry.projectPath);
    }
    return { files: registered.size, note: 'Hashes establish integrity, not visual diversity.' };
  });
  for (const entry of registered.values()) files.add(entry.projectPath);
  for (const name of files) results.sourceHashes[name] = sha(await fs.readFile(localFile(name)));
  await check('imported concept data is the exact source version captured for the run', async () => assert(sha(dataSource) === results.sourceHashes[relative(path.join(atlasRoot, 'concepts.js'))], 'Concept data changed during setup'));
  await check('old fifty protected sources match the captured baseline', async () => {
    assert(baseline.schemaVersion === 1 && baseline.protectedFiles.length === 50 && new Set(baseline.protectedFiles.map(item => item.path)).size === 50, 'Incomplete old-source baseline');
    for (const entry of baseline.protectedFiles) {
      const raw = await fs.readFile(localFile(entry.path));
      assert(raw.length === entry.bytes && sha(raw) === entry.sha256, 'Old protected source changed: ' + entry.path);
    }
    results.baselineSnapshot = { path: relative(baselinePath), sha256: sha(baselineSource), capturedAt: baseline.capturedAt, protectedFiles: baseline.protectedFiles, indexHtml: { ...baseline.indexHtml, currentSha256: sha(await fs.readFile(localFile(baseline.indexHtml.path))), changeAllowed: 'Navigation only; review its source diff separately' } };
    return { files: baseline.protectedFiles.length, indexHtmlChangeAllowed: true };
  });

  browser = await chromium.launch({ headless: true, ...(args['browser-path'] ? { executablePath: args['browser-path'] } : { channel: 'msedge' }), args: ['--disable-gpu'] });
  results.browser = browser.version();
  context = await newContext(browser);
  const page = await context.newPage();
  const navigations = track(page, 'atlas');
  await check('cold page exposes thirty complete cards with whole-raster thumbnails', async () => {
    await load(page);
    const cards = page.locator('.concept-card[data-concept]');
    assert(await cards.count() === 30, 'Cold page does not have thirty cards');
    same(multiset(await cards.evaluateAll(items => items.map(item => item.dataset.concept))), multiset(concepts.map(item => item.id)), 'Card IDs differ from concepts.js');
    for (const concept of concepts) {
      const card = page.locator('.concept-card[data-concept="' + concept.id + '"]');
      assert((await card.locator('h2').innerText()).trim() === concept.title, 'Wrong card heading: ' + concept.id);
      const button = card.locator('button[data-open-concept="' + concept.id + '"]');
      assert(await button.count() === 1 && await button.locator('button,a,input,select,textarea').count() === 0, 'Preview has missing or nested interactive controls');
      assert(await button.locator('.album-book,.page-leaf,.page-heading,.page-note,.photo-slot,.book-decor').count() === 0, 'Preview retains fake page/photo/decor overlays');
      await card.scrollIntoViewIfNeeded();
      const figure = button.locator('figure.album-artwork');
      assert(await figure.count() === 1, 'Preview needs one complete raster figure');
      await decode(figure);
      validateArtwork(await artworkState(figure), concept, true);
    }
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: path.join(output, 'previews/grid-1440.png'), fullPage: true, animations: 'disabled' });
    results.screenshots.push({ path: 'previews/grid-1440.png', viewport: { width: 1440, height: 900 }, fullPage: true });
    return { thumbnails: 30 };
  });
  for (const family of ['all', ...familyIds]) await check('filter ' + family + ' shows the exact registered concepts', async () => {
    const controls = page.locator('[data-filter="' + family + '"]');
    assert(await controls.count() === 1, 'Missing or duplicate filter');
    await controls.click();
    assert(await controls.getAttribute('aria-pressed') === 'true' && await page.locator('[data-filter][aria-pressed="true"]').count() === 1, 'Filter does not expose one selected state');
    const expected = concepts.filter(item => family === 'all' || item.family === family).map(item => item.id);
    const shown = await page.locator('.concept-card[data-concept]').evaluateAll(items => items.filter(item => item.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })).map(item => item.dataset.concept));
    same(multiset(shown), multiset(expected), 'Filter leaves wrong visible cards');
    const count = page.locator('#result-count');
    assert(['polite', 'assertive'].includes(await count.getAttribute('aria-live')) || await count.getAttribute('role') === 'status', 'Result count is not a live status');
    assert((await count.innerText()).match(/\d+/g)?.map(Number).includes(expected.length), 'Result count does not report its visible quantity');
    return { ids: shown };
  });
  await page.locator('[data-filter="all"]').click();

  for (const [width, height] of sizes) await check('responsive layout ' + width + 'x' + height, async () => {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => scrollTo(0, 0));
    return layout(page);
  });


  for (const [width, height] of [[1440, 900], [375, 812]]) {
    await page.setViewportSize({ width, height });
    for (const concept of concepts) await check('reader ' + concept.id + ' at ' + width, async () => {
      try {
        const opener = page.locator('button[data-open-concept="' + concept.id + '"]');
        const navigationCount = navigations();
        await opener.click();
        const state = await readerState(page, concept, width);
        const filename = await captureReader(page, concept, width, height);
        let enlargement = null, zoomFilename = null;
        if (width < 700) {
          enlargement = await zoomState(page, concept);
          zoomFilename = await captureReader(page, concept, width, height, true);
          await page.locator('[data-zoom-artwork]').click();
          await readerState(page, concept, width);
        }
        assert(navigations() === navigationCount, 'Opening/enlarging a concept navigates the document');
        await closeReader(page, opener);
        results.openings[width].push({ id: concept.id, filename, src: state.src, dimensions: [state.width, state.height], painted: state.painted, position: state.position, enlargement, zoomFilename });
        return { id: concept.id, position: state.position, filename, zoomFilename };
      } finally {
        if (!page.isClosed() && await page.locator('#concept-reader').evaluate(dialog => dialog.open)) {
          await page.locator('#concept-reader').evaluate(dialog => dialog.close());
          await page.waitForFunction(() => !new URL(location.href).searchParams.has('album'));
        }
      }
    });
  }
  await check('all thirty registered artworks were really opened at both requested sizes', async () => {
    for (const width of [1440, 375]) same(multiset(results.openings[width].map(item => item.id)), multiset(concepts.map(item => item.id)), 'Not all artworks opened successfully at ' + width);
    return { desktop: results.openings[1440].length, mobile: results.openings[375].length, mobileEnlargements: results.openings[375].filter(item => item.enlargement).length, visualDiversity: 'Requires separate human review; not assessed by this check.' };
  });
  await check('changing a concept resets mobile enlargement and scroll without adding page numbers', async () => {
    await page.setViewportSize({ width: 375, height: 812 });
    const opener = page.locator('button[data-open-concept="' + concepts[0].id + '"]');
    await opener.click(); await readerState(page, concepts[0], 375);
    await zoomState(page, concepts[0]);
    const scrolled = await page.locator('#reader-stage').evaluate(stage => {
      stage.scrollTop = stage.scrollHeight;
      return { top: stage.scrollTop, available: stage.scrollHeight - stage.clientHeight };
    });
    assert(scrolled.available > 20 && scrolled.top > 20, 'Zoom reset scenario did not actually scroll enlarged pages');
    await page.locator('[data-next-concept]').click();
    await readerState(page, concepts[1], 375);
    await closeReader(page, opener);
    return scrolled;
  });
  await check('reader keyboard, end states and focus work without page navigation', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const first = page.locator('button[data-open-concept="' + concepts[0].id + '"]');
    await first.focus(); await page.keyboard.press('Enter');
    await readerState(page, concepts[0], 1440);
    await page.keyboard.press('ArrowLeft'); await readerState(page, concepts[0], 1440);
    await page.locator('[data-next-concept]').click(); await readerState(page, concepts[1], 1440);
    await page.keyboard.press('ArrowRight'); await readerState(page, concepts[2], 1440);
    await page.keyboard.press('ArrowLeft'); await readerState(page, concepts[1], 1440);
    const focusStates = [];
    for (let step = 0; step < 8; step++) {
      await page.keyboard.press(step % 2 ? 'Shift+Tab' : 'Tab');
      const focus = await page.locator('#concept-reader').evaluate(element => ({ inside: element.contains(document.activeElement), browserChrome: !document.hasFocus() && document.activeElement === document.body, modal: element.matches(':modal') }));
      assert(focus.modal && (focus.inside || focus.browserChrome), 'Tab focuses the background page instead of the native modal');
      focusStates.push(focus);
    }
    await page.locator('[data-close-reader]').focus();
    await page.evaluate(() => document.querySelector('.atlas-header a').focus());
    assert(await page.locator('#concept-reader').evaluate(element => element.contains(document.activeElement)), 'Native modal allows a background control to take focus');
    await closeReader(page, first);
    const last = page.locator('button[data-open-concept="' + concepts[29].id + '"]');
    await last.click(); await readerState(page, concepts[29], 1440);
    await page.keyboard.press('ArrowRight'); await readerState(page, concepts[29], 1440);
    await page.locator('[data-prev-concept]').click(); await readerState(page, concepts[28], 1440);
    await page.locator('[data-next-concept]').focus();
    await page.locator('[data-next-concept]').click(); await readerState(page, concepts[29], 1440);
    await page.keyboard.press('ArrowLeft'); await readerState(page, concepts[28], 1440);
    await closeReader(page, last);
    await first.click(); await readerState(page, concepts[0], 1440);
    await page.locator('[data-next-concept]').click(); await readerState(page, concepts[1], 1440);
    await page.locator('[data-prev-concept]').focus();
    await page.locator('[data-prev-concept]').click(); await readerState(page, concepts[0], 1440);
    await page.keyboard.press('ArrowRight'); await readerState(page, concepts[1], 1440);
    await page.locator('[data-close-reader]').click(); await page.locator('#concept-reader').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => !new URL(location.href).searchParams.has('album'));
    assert(await first.evaluate(element => element === document.activeElement), 'Close button did not restore focus');
    return { focusStates, focusedBoundaries: ['29 -> 30 -> ArrowLeft -> 29', '2 -> 1 -> ArrowRight -> 2'] };
  });

  await check('direct album query survives reload and unknown IDs remain a usable gallery', async () => {
    const address = new URL(url); address.searchParams.set('album', concepts[14].id);
    await load(page, address.href); await readerState(page, concepts[14], 1440);
    await page.reload({ waitUntil: 'networkidle' }); await readerState(page, concepts[14], 1440);
    const unknown = new URL(url); unknown.searchParams.set('album', 'unknown-atlas-concept');
    await load(page, unknown.href);
    assert(!await page.locator('#concept-reader').evaluate(element => element.open), 'Unknown ID opens a different concept');
    assert(await page.locator('.concept-card[data-concept]:visible').count() === 30, 'Unknown ID leaves an empty gallery');
    await layout(page);
  });


  await check('served UI and all registered artwork files match the current manifest', async () => {
    const records = new Map(manifest.artworks.flatMap(art => [art.source, art.full, art.small]).map(asset => [sourceUrl(asset.src), asset]));
    for (const [address, entry] of records) {
      const response = await context.request.get(address);
      assert(response.status() === 200, 'Artwork does not return 200: ' + address);
      const raw = await response.body();
      assert(raw.length === entry.bytes && sha(raw) === entry.sha256, 'Served artwork differs from its registry: ' + address);
    }
    for (const name of ['index.html', 'atlas.css', 'book.css', 'atlas.js', 'concepts.js', 'assets-manifest.json']) {
      const response = await context.request.get(sourceUrl(name));
      assert(response.status() === 200 && sha(await response.body()) === results.sourceHashes[relative(path.join(atlasRoot, name))], 'Served atlas code is stale: ' + name);
    }
    return { artworkFiles: records.size, servedSources: 6 };
  });
  const reducedContext = await newContext(browser, { viewport: { width: 375, height: 812 }, reducedMotion: 'reduce', hasTouch: true, isMobile: true });
  try {
    const reduced = await reducedContext.newPage(); track(reduced, 'reduced-motion');
    await check('reduced motion retains all content and keyboard reader controls', async () => {
      await load(reduced);
      const opener = reduced.locator('button[data-open-concept="' + concepts[0].id + '"]');
      await opener.click(); await readerState(reduced, concepts[0], 375);
      await zoomState(reduced, concepts[0]);
      await reduced.locator('[data-next-concept]').click(); await readerState(reduced, concepts[1], 375);
      const moving = await reduced.evaluate(() => document.getAnimations().filter(animation => { const timing = animation.effect?.getComputedTiming(); return (animation.playState === 'running' || animation.pending) && (timing?.iterations === Infinity || Number(timing?.duration) > 50); }).length);
      assert(moving === 0, 'Motion remains active under reduced motion');
      await closeReader(reduced, opener);
      await layout(reduced);
    });
  } finally { await reducedContext.close(); }

  const noJsContext = await newContext(browser, { viewport: { width: 375, height: 812 }, javaScriptEnabled: false });
  try {
    const noJs = await noJsContext.newPage(); track(noJs, 'no-js');
    await check('no-JS offers a visible explanation and ordinary link to the original albums', async () => {
      await load(noJs, url.href, true);
      const note = noJs.locator('noscript');
      assert((await note.innerText()).trim().length >= 20, 'No-JS explanation is missing');
      const parent = new URL('../', url);
      const links = await note.locator('a[href]').evaluateAll(elements => elements.map(element => ({ href: element.href, text: element.textContent.trim(), visible: element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) })));
      assert(links.some(link => link.visible && link.text && new URL(link.href).origin === parent.origin && new URL(link.href).pathname === parent.pathname), 'No-JS has no usable original-albums link');
      for (const button of await noJs.locator('[data-filter],[data-open-concept]').all()) assert(!await button.isVisible() || await button.isDisabled(), 'Dead JS-only control remains usable without JavaScript');
      await layout(noJs);
      await noJs.screenshot({ path: path.join(output, 'previews/no-js-375.png'), fullPage: true });
      results.screenshots.push({ path: 'previews/no-js-375.png', viewport: { width: 375, height: 812 }, fullPage: true });
      return { links };
    });
  } finally { await noJsContext.close(); }

  const mainContext = await newContext(browser, { reducedMotion: 'reduce' });
  try {
    const main = await mainContext.newPage(); track(main, 'old-main-smoke');
    const mainUrl = new URL('../', url).href;
    for (const [width, height] of [[1440, 900], [375, 812]]) await check('old landing navigation and reader smoke at ' + width, async () => {
      await main.setViewportSize({ width, height });
      await main.goto(mainUrl, { waitUntil: 'networkidle' });
      await main.evaluate(() => document.fonts.ready);
      assert(await main.locator('#site-navigation a').count() === 4, 'Old menu lost one of its four links');
      if (width < 700) {
        await main.locator('#menu-toggle').click();
        assert(await main.locator('#menu-toggle').getAttribute('aria-expanded') === 'true', 'Old mobile menu did not open');
        for (const link of await main.locator('#site-navigation a').all()) assert(await link.isVisible(), 'Old mobile menu hides a link');
      }
      const atlasLink = main.locator('#site-navigation a').filter({ hasText: '30 стилистик' });
      assert(await atlasLink.count() === 1, 'Old main has no atlas link');
      await atlasLink.click();
      await main.waitForURL(address => address.pathname === url.pathname);
      await main.locator('.concept-card[data-concept]').nth(29).waitFor({ state: 'attached' });
      await main.goto(mainUrl, { waitUntil: 'networkidle' });
      const opener = main.locator('[data-open-current]').first();
      await opener.click();
      assert(await main.locator('#album-reader').evaluate(dialog => dialog.open && dialog.matches(':modal')), 'Old album reader no longer opens');
      await main.locator('#album-reader img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
      await main.locator('[data-reader-next]').click();
      await main.waitForFunction(() => /2/.test(document.querySelector('#reader-counter').textContent));
      assert((await main.locator('#reader-counter').innerText()).match(/\d+/g)?.map(Number).includes(5), 'Old reader lost its five-page count');
      await main.locator('#album-reader img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
      await main.keyboard.press('Escape');
      await main.locator('#album-reader').waitFor({ state: 'hidden' });
      assert(await opener.evaluate(element => element === document.activeElement), 'Old reader did not restore focus');
      const geometry = await main.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
      assert(geometry.scrollWidth <= width + 1, 'Old main overflows after navigation change');
      return { links: 4, nextPage: 2, geometry };
    });
  } finally { await mainContext.close(); }


  await check('no external requests, writes, broken resources or console warnings', async () => {
    const assets = new Map(manifest.artworks.flatMap(art => [art.source, art.full, art.small]).map(asset => [sourceUrl(asset.src), asset]));
    const serverRoot = new URL('../../../', url);
    for (const entry of baseline.protectedFiles) assets.set(new URL(entry.path, serverRoot).href, entry);
    for (const address of new Set(results.abortedImages.map(item => item.url))) {
      const asset = assets.get(address);
      assert(asset, 'Unregistered image was aborted: ' + address);
      const response = await context.request.get(address); const raw = await response.body();
      assert(response.status() === 200 && sha(raw) === asset.sha256, 'Aborted image is unavailable or changed: ' + address);
      results.verifiedImageAborts.push({ url: address, status: response.status(), bytes: raw.length, sha256: sha(raw) });
    }
    for (const key of ['consoleErrors', 'warnings', 'badResponses', 'failedRequests', 'externalRequests', 'networkWrites', 'webSockets', 'storageWrites']) assert(!results[key].length, key + ': ' + JSON.stringify(results[key]));
  });
  await check('tested new sources and all fifty old protected files stayed unchanged', async () => {
    results.baselineSnapshot.sha256After = sha(await fs.readFile(baselinePath));
    assert(results.baselineSnapshot.sha256After === results.baselineSnapshot.sha256, 'Captured baseline file changed during QA');
    for (const [name, before] of Object.entries(results.sourceHashes)) {
      const current = sha(await fs.readFile(localFile(name))); results.sourceHashesAfter[name] = current;
      assert(current === before, 'Tested source changed during QA: ' + name);
    }
    for (const entry of baseline.protectedFiles) {
      const raw = await fs.readFile(localFile(entry.path));
      assert(raw.length === entry.bytes && sha(raw) === entry.sha256, 'Old protected source changed during QA: ' + entry.path);
    }
  });
  results.visualReviewCandidates = concepts.map(item => ({
    id: item.id, title: item.title, family: item.family, status: 'PENDING_HUMAN_REVIEW',
    desktop: 'previews/reader-' + item.id + '-1440.png', mobile: 'previews/reader-' + item.id + '-375.png', mobileZoom: 'previews/reader-' + item.id + '-375-zoom.png',
    criteria: ['material', 'macro-composition', 'photo-count-and-scale', 'mounting-and-cutouts', 'nearest-similar-concept', 'text-faces-anatomy-book-edges'],
  }));
} catch (error) {
  results.failures.push({ name: 'setup or navigation', status: 'FAIL', error: error.message });
  console.error('FAIL setup or navigation: ' + error.message);
} finally {
  await context?.close();
  await browser?.close();
  results.finishedAt = new Date().toISOString();
  results.status = results.failures.length ? 'FAIL' : 'PASS';
  results.scope = 'Technical and functional acceptance only; visual originality requires review of all thirty artworks.';
  await fs.writeFile(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
}
console.log(JSON.stringify({ status: results.status, checks: results.checks.length, failures: results.failures.length, openings: Object.fromEntries(Object.entries(results.openings).map(([width, values]) => [width, values.length])), visualReview: results.visualReview.status, output }));
if (results.failures.length) process.exitCode = 1;
