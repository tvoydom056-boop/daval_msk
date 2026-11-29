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
const layoutIds = ['portrait', 'gallery', 'pocket', 'editorial', 'window', 'quilt', 'botanical', 'postcard', 'panorama', 'recipe', 'constellation', 'celebration'];
const sizes = [[320, 740], [375, 812], [768, 1024], [1024, 768], [1440, 900]];
const results = {
  startedAt: new Date().toISOString(), url: url.href, viewports: sizes,
  checks: [], failures: [], consoleErrors: [], warnings: [], badResponses: [], failedRequests: [],
  abortedImages: [], verifiedImageAborts: [], externalRequests: [], networkWrites: [], webSockets: [], storageWrites: [],
  sourceHashes: {}, sourceHashesAfter: {}, screenshots: [], openings: { 1440: [], 375: [] },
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

async function decode(book) {
  const images = await book.locator('img').evaluateAll(images => Promise.all(images.map(async image => {
    await image.decode();
    return { src: image.currentSrc || image.src, width: image.naturalWidth, height: image.naturalHeight };
  })));
  assert(images.length && images.every(image => image.width > 0 && image.height > 0), 'Book has an undecoded image');
}

async function bookState(book) {
  return book.evaluate(book => {
    const rect = element => { const value = element.getBoundingClientRect(); return { left: value.left, right: value.right, top: value.top, bottom: value.bottom, width: value.width, height: value.height }; };
    const visible = element => element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    const errors = [];
    const alphaCache = window.__atlasQAAlphaCache ||= {};
    const linear = element => {
      let matrix = new DOMMatrix();
      for (let node = element; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        let own = new DOMMatrix();
        if (style.rotate !== 'none') {
          if (!/^-?[\d.]+deg$/.test(style.rotate)) throw new Error('Unsupported 3D rotation in clipping proof');
          own = own.rotate(parseFloat(style.rotate));
        }
        if (style.scale !== 'none') {
          const values = style.scale.split(/\s+/).map(Number);
          own = own.scale(values[0], values[1] ?? values[0]);
        }
        if (style.transform !== 'none') own = own.multiply(new DOMMatrix(style.transform));
        if (!own.is2D) throw new Error('Unsupported perspective in clipping proof');
        own.e = 0; own.f = 0;
        matrix = own.multiply(matrix);
      }
      return matrix;
    };
    const frame = element => {
      const style = getComputedStyle(element);
      const border = ['Left', 'Top', 'Right', 'Bottom'].map(side => parseFloat(style['border' + side + 'Width']) || 0);
      const padding = ['Left', 'Top', 'Right', 'Bottom'].map(side => parseFloat(style['padding' + side]) || 0);
      const contentWidth = parseFloat(style.width), contentHeight = parseFloat(style.height);
      const width = style.boxSizing === 'border-box' ? contentWidth : contentWidth + border[0] + border[2] + padding[0] + padding[2];
      const height = style.boxSizing === 'border-box' ? contentHeight : contentHeight + border[1] + border[3] + padding[1] + padding[3];
      const matrix = linear(element), box = element.getBoundingClientRect();
      const corners = [[0, 0], [width, 0], [width, height], [0, height]].map(([x, y]) => matrix.transformPoint({ x, y }));
      return { style, width, height, border, padding, matrix, origin: { x: box.left - Math.min(...corners.map(p => p.x)), y: box.top - Math.min(...corners.map(p => p.y)) } };
    };
    const toScreen = (data, points) => points.map(([x, y]) => { const point = data.matrix.transformPoint({ x, y }); return { x: point.x + data.origin.x, y: point.y + data.origin.y }; });
    const clipping = (image, points) => {
      for (let node = image.parentElement; node; node = node.parentElement) {
        const data = frame(node);
        const inverse = data.matrix.inverse();
        const local = points.map(point => inverse.transformPoint({ x: point.x - data.origin.x, y: point.y - data.origin.y }));
        const clipX = node === book || /(hidden|clip|auto|scroll)/.test(data.style.overflowX);
        const clipY = node === book || /(hidden|clip|auto|scroll)/.test(data.style.overflowY);
        if (clipX && local.some(point => point.x < data.border[0] - 2 || point.x > data.width - data.border[2] + 2)) errors.push('Image clipped horizontally by ' + node.className);
        if (clipY && local.some(point => point.y < data.border[1] - 2 || point.y > data.height - data.border[3] + 2)) errors.push('Image clipped vertically by ' + node.className);
        if (node === book) break;
      }
    };
    const photos = [...book.querySelectorAll('.album-photo img')].map(image => {
      const data = frame(image), style = data.style;
      const box = rect(image);
      if (!visible(image) || box.width <= 1 || box.height <= 1) errors.push('Photo is hidden or has no size');
      if (!['cover', 'contain'].includes(style.objectFit)) errors.push('Photo has an unsupported object-fit: ' + style.objectFit);
      if (!image.alt.trim()) errors.push('Photo has no meaningful alt');
      clipping(image, toScreen(data, [[0, 0], [data.width, 0], [data.width, data.height], [0, data.height]]));
      const caption = image.closest('.album-photo')?.querySelector('figcaption');
      if (!caption || !visible(caption) || !caption.textContent.trim()) errors.push('Photo caption is missing or hidden');
      if (caption && (caption.scrollWidth > caption.clientWidth + 1 || caption.scrollHeight > caption.clientHeight + 1)) errors.push('Photo caption is truncated');
      return { src: image.currentSrc || image.src, box, alt: image.alt, caption: caption?.textContent.trim(), fit: style.objectFit, position: style.objectPosition, transform: style.transform, rotate: style.rotate };
    });
    const decor = [...book.querySelectorAll('.book-decor')].map(image => {
      if (!(image instanceof HTMLImageElement)) throw new Error('.book-decor must be an img');
      const src = image.currentSrc || image.src, data = frame(image), style = data.style;
      if (!visible(image) || image.getBoundingClientRect().width <= 1) errors.push('Decoration is hidden or has no size');
      if (style.objectFit !== 'contain' || style.clipPath !== 'none' || style.maskImage !== 'none') errors.push('Decoration is cropped or masked');
      if (image.alt !== '' || image.getAttribute('aria-hidden') !== 'true') errors.push('Decoration is not hidden from assistive technology');
      if (!alphaCache[src]) {
        const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d', { willReadFrequently: true }); context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let left = canvas.width, top = canvas.height, right = 0, bottom = 0, transparent = 0, solid = 0;
        for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
          const alpha = pixels[(y * canvas.width + x) * 4 + 3];
          if (!alpha) transparent++;
          if (alpha >= 16) { left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1); solid++; }
        }
        alphaCache[src] = { left, top, right, bottom, transparent, solid, pixels: canvas.width * canvas.height };
      }
      const alpha = alphaCache[src];
      if (alpha.transparent < alpha.pixels * .01 || alpha.solid < 64) errors.push('Decoration has no meaningful transparent alpha');
      const contentWidth = data.width - data.border[0] - data.border[2] - data.padding[0] - data.padding[2];
      const contentHeight = data.height - data.border[1] - data.border[3] - data.padding[1] - data.padding[3];
      const scale = Math.min(contentWidth / image.naturalWidth, contentHeight / image.naturalHeight);
      const positions = style.objectPosition.split(/\s+/);
      if (positions.length !== 2 || positions.some(value => !value.endsWith('%'))) throw new Error('Decoration needs percentage object-position for alpha proof');
      const x = data.border[0] + data.padding[0] + (contentWidth - image.naturalWidth * scale) * parseFloat(positions[0]) / 100;
      const y = data.border[1] + data.padding[1] + (contentHeight - image.naturalHeight * scale) * parseFloat(positions[1]) / 100;
      clipping(image, toScreen(data, [[x + alpha.left * scale, y + alpha.top * scale], [x + alpha.right * scale, y + alpha.top * scale], [x + alpha.right * scale, y + alpha.bottom * scale], [x + alpha.left * scale, y + alpha.bottom * scale]]));
      return { src, box: rect(image), alpha, transform: style.transform, rotate: style.rotate };
    });
    return { layout: book.dataset.layout, material: book.dataset.material, box: rect(book), leaves: [...book.querySelectorAll('.page-leaf')].map(rect), photos, decor, errors, text: book.textContent.replace(/\s+/g, ' ').trim() };
  });
}

let concepts, families, manifest, baseline, photoAssets, spriteAssets;
function validateBook(state, concept, preview, width) {
  assert(state.layout === concept.layout && state.material === concept.material, 'Book layout/material does not match ' + concept.id);
  assert(state.leaves.length === 2 && state.box.width > 0 && state.box.height > 0, 'Book does not have two real leaves: ' + concept.id);
  assert(!state.errors.length, 'Book clipping/alpha/content errors in ' + concept.id + ': ' + JSON.stringify(state.errors));
  assert(state.photos.length === concept.photos.length && state.decor.length === concept.decor.length, 'Book has the wrong photo/decor count: ' + concept.id);
  const allowedPhotos = concept.photos.map(photo => {
    const asset = photoAssets.get(photo.id);
    return preview ? [sourceUrl(asset.src), sourceUrl(asset.thumbnail.src)] : [sourceUrl(asset.src)];
  });
  const remaining = state.photos.map(photo => photo.src);
  for (const allowed of allowedPhotos) {
    const index = remaining.findIndex(src => allowed.includes(src));
    assert(index >= 0, 'Book substitutes a photograph: ' + concept.id);
    remaining.splice(index, 1);
  }
  same(multiset(state.decor.map(item => item.src)), multiset(concept.decor.map(item => sourceUrl(spriteAssets.get(item.pack + '/' + item.id).src))), 'Book substitutes decorative PNGs: ' + concept.id);
  for (const photo of concept.photos) assert(state.text.includes(photo.caption.replace(/\s+/g, ' ').trim()), 'Book omits a data caption: ' + concept.id);
  if (!preview && width < 700) {
    assert(state.leaves[1].top >= state.leaves[0].bottom - 2, 'Mobile reader leaves are not vertically stacked: ' + concept.id);
    assert(Math.abs(state.leaves[0].left - state.leaves[1].left) <= 3, 'Mobile reader leaves have different alignment');
  }
}

async function readerState(page, concept, width) {
  const dialog = page.locator('#concept-reader');
  await dialog.waitFor({ state: 'visible' });
  const modal = await dialog.evaluate(element => ({ native: element instanceof HTMLDialogElement && element.open && element.matches(':modal'), label: (element.getAttribute('aria-labelledby') || '').split(/\s+/).map(id => document.getElementById(id)?.textContent.trim()).filter(Boolean).join(' '), box: { left: element.getBoundingClientRect().left, right: element.getBoundingClientRect().right, top: element.getBoundingClientRect().top, bottom: element.getBoundingClientRect().bottom }, horizontal: element.scrollWidth > element.clientWidth + 1 }));
  assert(modal.native && modal.label.includes(concept.title), 'Reader is not a labelled native dialog for ' + concept.id);
  assert(modal.box.left >= -1 && modal.box.right <= width + 1 && !modal.horizontal, 'Reader escapes horizontally: ' + concept.id);
  const books = page.locator('#reader-stage .album-book');
  assert(await books.count() === 1, 'Reader duplicates or omits its album book');
  await decode(books);
  const state = await bookState(books);
  validateBook(state, concept, false, width);
  const position = (await page.locator('#concept-position').innerText()).match(/\d+/g)?.map(Number);
  same(position, [concepts.findIndex(item => item.id === concept.id) + 1, 30], 'Reader position is wrong');
  assert(new URL(page.url()).searchParams.get('album') === concept.id, 'Opening did not set the album query');
  const index = concepts.findIndex(item => item.id === concept.id);
  assert(await page.locator('[data-prev-concept]').isDisabled() === (index === 0), 'Wrong previous disabled state');
  assert(await page.locator('[data-next-concept]').isDisabled() === (index === 29), 'Wrong next disabled state');
  const focusedInside = await dialog.evaluate(element => element.contains(document.activeElement));
  assert(focusedInside, 'Reader did not receive keyboard focus');
  await layout(page);
  return { ...state, modal, position };
}

async function closeReader(page, opener) {
  await page.keyboard.press('Escape');
  await page.locator('#concept-reader').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => !new URL(location.href).searchParams.has('album'));
  assert(await opener.evaluate(element => element === document.activeElement), 'Escape did not restore focus to the exact opener');
  assert(!new URL(page.url()).searchParams.has('album'), 'Closing leaves a stale album query');
}

async function captureReader(page, concept, width, height) {
  const needed = await page.locator('#concept-reader').evaluate(dialog => {
    const book = dialog.querySelector('.album-book').getBoundingClientRect();
    const stage = dialog.querySelector('#reader-stage');
    return Math.ceil(book.height + dialog.getBoundingClientRect().height - stage.clientHeight + 80);
  });
  const captureHeight = Math.max(height, needed);
  assert(captureHeight <= 6000, 'Reader needs an unreasonable capture height: ' + concept.id);
  try {
    if (captureHeight !== height) await page.setViewportSize({ width, height: captureHeight });
    await page.locator('#reader-stage').evaluate(stage => { stage.scrollTop = 0; });
    const fits = await page.locator('#reader-stage .album-book').evaluate(book => {
      const b = book.getBoundingClientRect(), s = book.closest('#reader-stage').getBoundingClientRect();
      return b.top >= s.top - 1 && b.bottom <= s.bottom + 1;
    });
    assert(fits, 'Capture would show only a clipped part of the book: ' + concept.id);
    const filename = `reader-${concept.id}-${width}.png`;
    await page.screenshot({ path: path.join(output, 'previews', filename), animations: 'disabled', caret: 'hide' });
    results.screenshots.push({ path: 'previews/' + filename, concept: concept.id, viewport: { width, height: captureHeight }, testedViewport: { width, height } });
    return filename;
  } finally {
    if (captureHeight !== height) await page.setViewportSize({ width, height });
  }
}

function signatures(state) {
  const book = state.box;
  const boxes = items => items.map(({ box }) => [box.left - book.left, box.top - book.top, box.width, box.height].map((value, index) => Math.round(value / (index % 2 ? book.height : book.width) * 100)));
  const geometry = JSON.stringify({ photos: boxes(state.photos), decor: boxes(state.decor) });
  const full = JSON.stringify({ geometry, material: state.material, photos: state.photos.map(photo => [photo.src, photo.position]), decor: state.decor.map(item => item.src) });
  return { geometry, full };
}

let browser, context;
try {
  const dataSource = await fs.readFile(path.join(atlasRoot, 'concepts.js'));
  ({ concepts, families } = await import('data:text/javascript;base64,' + dataSource.toString('base64')));
  manifest = JSON.parse(await fs.readFile(path.join(atlasRoot, 'assets-manifest.json'), 'utf8'));
  baseline = JSON.parse(await fs.readFile(baselinePath, 'utf8'));
  photoAssets = new Map(manifest.photos.map(photo => [photo.id, photo]));
  spriteAssets = new Map(manifest.sprites.map(sprite => [sprite.pack + '/' + sprite.id, sprite]));
  const dataOK = await check('data registers thirty original concepts, six families and twelve layouts', async () => {
    assert(Array.isArray(concepts) && concepts.length === 30 && new Set(concepts.map(item => item.id)).size === 30 && new Set(concepts.map(item => item.title)).size === 30, 'Expected thirty unique IDs and titles');
    same(multiset(families.map(item => item.id)), multiset(familyIds), 'Wrong family registry');
    for (const family of familyIds) assert(concepts.filter(item => item.family === family).length === 5, 'Family must contain five concepts: ' + family);
    same(multiset([...new Set(concepts.map(item => item.layout))]), multiset(layoutIds), 'Expected twelve supported layout families');
    for (const item of concepts) {
      assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id) && item.title && item.material && item.note, 'Incomplete concept: ' + item.id);
      assert(item.photos.length >= 3 && item.photos.length <= 5 && item.decor.length >= 2 && item.decor.length <= 4, 'Wrong asset count: ' + item.id);
      for (const photo of item.photos) assert(photoAssets.has(photo.id) && photo.caption?.trim(), 'Unknown or uncaptioned photograph: ' + item.id);
      for (const sprite of item.decor) assert(spriteAssets.has(sprite.pack + '/' + sprite.id), 'Unknown decorative PNG: ' + item.id);
      for (const key of ['cover', 'left', 'right', 'ink', 'accent', 'thread']) assert(/^#[\da-f]{6}$/i.test(item[key]), 'Invalid palette field ' + key + ': ' + item.id);
    }
    results.dataSummary = { concepts: concepts.length, families: families.map(family => ({ id: family.id, count: concepts.filter(item => item.family === family.id).length })), layouts: layoutIds, materials: [...new Set(concepts.map(item => item.material))] };
    return results.dataSummary;
  });
  assert(dataOK, 'Data contract failed; the UI cannot be evaluated reliably');

  const files = new Set([relative(fileURLToPath(import.meta.url))]);
  for (const entry of await fs.readdir(atlasRoot, { withFileTypes: true })) if (entry.isFile() && /\.(html|css|js|json|py)$/.test(entry.name)) files.add(relative(path.join(atlasRoot, entry.name)));
  assert(Array.isArray(manifest.sources) && manifest.sources.length, 'Asset manifest has no source whitelist');
  const registered = new Map([...manifest.sources, ...manifest.photos, ...manifest.photos.map(photo => photo.thumbnail), ...manifest.sprites].map(entry => [entry.projectPath, entry]));
  await check('selected asset and data bytes match the source manifest', async () => {
    for (const entry of registered.values()) {
      const raw = await fs.readFile(localFile(entry.projectPath));
      assert(raw.length === entry.bytes && sha(raw) === entry.sha256, 'Registered asset changed: ' + entry.projectPath);
    }
    return { files: registered.size };
  });
  for (const entry of registered.values()) files.add(entry.projectPath);
  for (const name of files) results.sourceHashes[name] = sha(await fs.readFile(localFile(name)));
  await check('imported concept data is the exact source version captured for the run', async () => assert(sha(dataSource) === results.sourceHashes[relative(path.join(atlasRoot, 'concepts.js'))], 'Concept data changed during setup'));
  await check('old fifty protected sources match the captured baseline', async () => {
    assert(baseline.schemaVersion === 1 && baseline.protectedFiles.length === 50, 'Incomplete old-source baseline');
    for (const entry of baseline.protectedFiles) assert(sha(await fs.readFile(localFile(entry.path))) === entry.sha256, 'Old protected source changed: ' + entry.path);
    results.baselineSnapshot = { path: relative(baselinePath), sha256: sha(await fs.readFile(baselinePath)), capturedAt: baseline.capturedAt, protectedFiles: baseline.protectedFiles, indexHtml: { ...baseline.indexHtml, currentSha256: sha(await fs.readFile(localFile(baseline.indexHtml.path))), changeAllowed: 'Navigation link only; reviewed separately against the source diff' } };
    return { files: baseline.protectedFiles.length, indexHtmlChangeAllowed: true };
  });

  browser = await chromium.launch({ headless: true, ...(args['browser-path'] ? { executablePath: args['browser-path'] } : { channel: 'msedge' }), args: ['--disable-gpu'] });
  results.browser = browser.version();
  context = await newContext(browser);
  const page = await context.newPage();
  const navigations = track(page, 'atlas');
  await check('cold page exposes thirty complete cards with real two-leaf books', async () => {
    await load(page);
    const cards = page.locator('.concept-card[data-concept]');
    assert(await cards.count() === 30, 'Cold page does not have thirty cards');
    same(multiset(await cards.evaluateAll(items => items.map(item => item.dataset.concept))), multiset(concepts.map(item => item.id)), 'Card IDs differ from concepts.js');
    const state = [];
    for (const concept of concepts) {
      const card = page.locator('.concept-card[data-concept="' + concept.id + '"]');
      assert((await card.locator('h2').innerText()).trim() === concept.title, 'Wrong card heading: ' + concept.id);
      const button = card.locator('button[data-open-concept="' + concept.id + '"]');
      assert(await button.count() === 1 && await button.locator('button,a,input,select,textarea').count() === 0, 'Preview has missing or nested interactive controls');
      await card.scrollIntoViewIfNeeded();
      const book = button.locator('.album-book');
      assert(await book.count() === 1, 'Preview substitutes an image for its HTML book');
      await decode(book);
      const bookData = await bookState(book);
      validateBook(bookData, concept, true, 1440);
      state.push({ id: concept.id, photos: bookData.photos.length, decor: bookData.decor.length });
    }
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: path.join(output, 'previews/grid-1440.png'), fullPage: true, animations: 'disabled' });
    results.screenshots.push({ path: 'previews/grid-1440.png', viewport: { width: 1440, height: 900 }, fullPage: true });
    return state;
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
        assert(navigations() === navigationCount, 'Opening a concept reloads/navigates the document');
        await closeReader(page, opener);
        const record = { id: concept.id, filename, layout: state.layout, material: state.material, signatures: signatures(state), photos: state.photos, decor: state.decor.map(item => ({ src: item.src, alpha: item.alpha })), leaves: state.leaves };
        results.openings[width].push(record);
        return { id: concept.id, photos: state.photos.length, decor: state.decor.length, position: state.position, filename };
      } finally {
        if (!page.isClosed() && await page.locator('#concept-reader').evaluate(dialog => dialog.open)) await page.locator('#concept-reader').evaluate(dialog => dialog.close());
      }
    });
  }
  await check('thirty full DOM signatures and at least twelve real geometric compositions', async () => {
    for (const width of [1440, 375]) assert(results.openings[width].length === 30, 'Not every concept was successfully opened at ' + width);
    const entries = results.openings[1440];
    const geometry = new Set(entries.map(item => item.signatures.geometry));
    const full = new Set(entries.map(item => item.signatures.full));
    assert(geometry.size >= 12, 'Fewer than twelve actual compositions; layout names alone do not count');
    assert(full.size === 30, 'Concepts repeat the same geometry, material and assets');
    results.compositions = { geometry: geometry.size, full: full.size, entries: entries.map(item => ({ id: item.id, ...item.signatures })) };
    return { geometry: geometry.size, full: full.size };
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

  await check('served UI and registered images match the exact current files', async () => {
    const records = new Map();
    for (const asset of [...manifest.photos, ...manifest.sprites]) {
      records.set(sourceUrl(asset.src), asset);
      if (asset.thumbnail) records.set(sourceUrl(asset.thumbnail.src), asset.thumbnail);
    }
    for (const [address, entry] of records) {
      const response = await context.request.get(address);
      assert(response.status() === 200, 'Asset does not return 200: ' + address);
      const raw = await response.body();
      assert(raw.length === entry.bytes && sha(raw) === entry.sha256, 'Served asset differs from the registry: ' + address);
    }
    for (const name of ['index.html', 'atlas.css', 'book.css', 'atlas.js', 'concepts.js']) {
      const response = await context.request.get(sourceUrl(name));
      assert(response.status() === 200 && sha(await response.body()) === results.sourceHashes[relative(path.join(atlasRoot, name))], 'Served atlas code is stale: ' + name);
    }
    return { assets: records.size, servedSources: 5 };
  });

  const reducedContext = await newContext(browser, { viewport: { width: 375, height: 812 }, reducedMotion: 'reduce', hasTouch: true, isMobile: true });
  try {
    const reduced = await reducedContext.newPage(); track(reduced, 'reduced-motion');
    await check('reduced motion retains all content and keyboard reader controls', async () => {
      await load(reduced);
      const opener = reduced.locator('button[data-open-concept="' + concepts[0].id + '"]');
      await opener.click(); await readerState(reduced, concepts[0], 375);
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
    const assets = new Map([...manifest.photos, ...manifest.sprites].flatMap(asset => [[sourceUrl(asset.src), asset], ...(asset.thumbnail ? [[sourceUrl(asset.thumbnail.src), asset.thumbnail]] : [])]));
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
    for (const [name, before] of Object.entries(results.sourceHashes)) {
      const current = sha(await fs.readFile(localFile(name))); results.sourceHashesAfter[name] = current;
      assert(current === before, 'Tested source changed during QA: ' + name);
    }
    for (const entry of baseline.protectedFiles) assert(sha(await fs.readFile(localFile(entry.path))) === entry.sha256, 'Old protected source changed during QA: ' + entry.path);
  });

  const chosen = [];
  for (const family of familyIds) chosen.push(concepts.find(item => item.family === family));
  while (chosen.length < 10) {
    const layouts = new Set(chosen.map(item => item.layout)), materials = new Set(chosen.map(item => item.material));
    const remaining = concepts.filter(item => !chosen.includes(item)).sort((a, b) => (Number(!layouts.has(b.layout)) * 2 + Number(!materials.has(b.material))) - (Number(!layouts.has(a.layout)) * 2 + Number(!materials.has(a.material))));
    chosen.push(remaining[0]);
  }
  results.visualReviewCandidates = chosen.map((item, index) => ({ id: item.id, title: item.title, family: item.family, layout: item.layout, material: item.material, path: `previews/reader-${item.id}-${index % 2 ? 375 : 1440}.png` }));
} catch (error) {
  results.failures.push({ name: 'setup or navigation', status: 'FAIL', error: error.message });
  console.error('FAIL setup or navigation: ' + error.message);
} finally {
  await context?.close();
  await browser?.close();
  results.finishedAt = new Date().toISOString();
  results.status = results.failures.length ? 'FAIL' : 'PASS';
  await fs.writeFile(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
}
console.log(JSON.stringify({ status: results.status, checks: results.checks.length, failures: results.failures.length, openings: Object.fromEntries(Object.entries(results.openings).map(([width, values]) => [width, values.length])), output }));
if (results.failures.length) process.exitCode = 1;
