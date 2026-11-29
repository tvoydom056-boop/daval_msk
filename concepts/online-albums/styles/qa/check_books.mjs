import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const atlasRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = path.resolve(atlasRoot, '../../..');
const args = {};
const usage = 'node check_books.mjs --url <HTTP atlas URL> --playwright-module <installed module> [--browser-path <Edge executable>] [--output <directory>] [--baseline <baseline.json>]';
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
const output = path.resolve(args.output || path.join(repositoryRoot, 'output/album-warm/five-spread-books-20261129/qa-final'));
const baselinePath = path.resolve(args.baseline || path.join(repositoryRoot, 'output/album-warm/five-spread-books-20261129/baseline.json'));
const familyIds = ['fabric', 'archive', 'garden', 'travel', 'childhood', 'celebrations', 'retro'];
const sizes = [[320, 740], [375, 812], [768, 1024], [1024, 768], [1440, 900]];
const results = {
  startedAt: new Date().toISOString(), url: url.href, viewports: sizes,
  checks: [], failures: [], consoleErrors: [], warnings: [], badResponses: [], failedRequests: [],
  abortedImages: [], verifiedImageAborts: [], externalRequests: [], networkWrites: [], webSockets: [], storageWrites: [],
  sourceHashes: {}, sourceHashesAfter: {}, screenshots: [], openings: { 1440: [], 375: [] }, pages: { 1440: [], 375: [] }, expectedResourceFaults: [],
  visualReview: { status: 'NOT_PERFORMED', scope: 'Each album needs a human review of its five distinct spreads; technical PASS and hashes do not establish visual diversity.' },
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

function track(page, label, faultUrl = '') {
  let navigations = 0;
  page.on('console', message => {
    const item = { label, text: message.text(), location: message.location() };
    if (message.type() === 'error') {
      if (faultUrl && item.location.url === faultUrl && /Failed to load resource/.test(item.text)) results.expectedResourceFaults.push({ ...item, kind: 'console' });
      else results.consoleErrors.push(item);
    }
    if (message.type() === 'warning') results.warnings.push(item);
  });
  page.on('pageerror', error => results.consoleErrors.push({ label, text: error.message }));
  page.on('request', request => {
    const target = new URL(request.url());
    if (['http:', 'https:'].includes(target.protocol) && target.origin !== url.origin) results.externalRequests.push({ label, method: request.method(), url: request.url() });
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) results.networkWrites.push({ label, method: request.method(), url: request.url() });
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) navigations++;
  });
  page.on('response', response => {
    if (response.status() >= 400) {
      const item = { label, status: response.status(), url: response.url() };
      if (faultUrl === response.url() && response.status() === 503) results.expectedResourceFaults.push({ ...item, kind: 'response' });
      else results.badResponses.push(item);
    }
  });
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
  if (!scriptless) await page.locator('.concept-card[data-concept]').nth(concepts.length - 1).waitFor({ state: 'attached' });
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



let concepts, families, manifest, baseline, records, baselineRaw;
const spreadKey = (album, number) => album.id + '/' + number;
const assetFor = (album, number) => records.get(spreadKey(album, number));
const first = album => album.spreads[0];
const pageBounds = album => ({left:.04,top:.055,right:.96,bottom:.94,gutter:.5,...album.pageBounds});
const representativeAlbums = () => families.map(family => concepts.find(album => album.family === family.id)).filter(Boolean);
async function decode(figure) {
  await figure.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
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
      alt: image.alt, loading: image.loading, fit: style.objectFit, position: style.objectPosition, clipPath: style.clipPath,
      imageBox: box, figure: rect(figure), painted, clips,
      forbidden: figure.querySelectorAll('.album-book,.page-leaf,.page-heading,.page-note,.photo-slot,.book-decor').length,
      visible: image.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }),
    };
  });
}

function validateArt(value, album, number, preview = false) {
  const spread=album.spreads[number-1], record=assetFor(album,number);
  const expected=preview?[record.small,record.full].find(asset=>sourceUrl(asset.src)===value.src):record.full;
  assert(expected&&value.src===sourceUrl(expected.src),'Wrong actual artwork source: '+spreadKey(album,number));
  same([value.width,value.height],[expected.width,expected.height],'Decoded bitmap dimensions differ');
  assert(value.id===(preview?album.id:spread.id),'Artwork identity differs from current album/spread');
  assert(value.imageCount===(preview?1:2),'Need one preview image or one shell plus one current raster');
  assert(value.fit==='contain'&&value.visible&&value.alt===(preview?album.artwork.alt:spread.artwork.alt),'Artwork loses contain, visibility or description');
  assert(value.loading===(preview?'lazy':'eager'),'Wrong image loading priority');
  assert(!value.forbidden,'HTML photo/decor overlays substitute the registered raster');
  if(preview){
    assert(value.fallbackSrc===sourceUrl(record.small.src)&&value.sizes.trim(),'Preview misses registered fallback/sizes');
    same(multiset(value.candidates.map(item=>item.join(' '))),multiset([[sourceUrl(record.small.src),'600w'],[sourceUrl(record.full.src),'1440w']].map(item=>item.join(' '))),'Preview srcset differs');
  }
  const p=value.painted,f=value.figure;
  assert(p.width>0&&p.height>0&&p.left>=f.left-2&&p.right<=f.right+2&&p.top>=f.top-2&&p.bottom<=f.bottom+2,'Artwork is stretched or escapes the figure');
}
async function idle(page){
  await page.waitForFunction(()=>{
    const stage=document.querySelector('#reader-stage');
    return stage?.dataset.phase==='idle'&&stage.getAttribute('aria-busy')!=='true'&&!stage.querySelector('.book-turn-scene')&&!document.getAnimations().some(a=>a.id==='book-leaf-turn'&&(a.playState==='running'||a.pending));
  });
}
async function state(page,album,number,width){
  await idle(page);
  const spread=album.spreads[number-1],figure=page.locator('#reader-stage .album-artwork');
  assert(await figure.count()===1,'Reader must have exactly one committed artwork');
  await decode(figure);
  const artwork=await artworkState(figure);validateArt(artwork,album,number);
  const own=await page.locator('#concept-reader').evaluate(dialog=>{
    const rect=node=>{const r=node.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    const stage=dialog.querySelector('#reader-stage'),shell=stage.querySelector('img.book-shell'),s=rect(stage),css=shell&&getComputedStyle(shell);
    return {
      native:dialog instanceof HTMLDialogElement&&dialog.open&&dialog.matches(':modal'),
      labelled:(dialog.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>document.getElementById(id)?.textContent.trim()).join(' '),
      focusInside:dialog.contains(document.activeElement),box:rect(dialog),viewport:[innerWidth,innerHeight],
      album:stage.dataset.album,spread:stage.dataset.spread,index:Number(stage.dataset.spreadIndex),target:stage.dataset.targetSpread||'',
      scroll:stage.scrollTop,zoomed:stage.classList.contains('zoomed'),stage:{...s,right:s.left+stage.clientLeft+stage.clientWidth,bottom:s.top+stage.clientTop+stage.clientHeight},
      overflow:stage.scrollWidth>stage.clientWidth+1||dialog.scrollWidth>dialog.clientWidth+1,
      shell:shell&&{src:shell.currentSrc||shell.src,alt:shell.alt,hidden:shell.getAttribute('aria-hidden'),...rect(shell),transform:css.transform,clip:css.clipPath,filter:css.filter},
      bounds:Object.fromEntries(['pageLeft','pageTop','pageRight','pageBottom','gutter'].map(key=>[key,Number(stage.querySelector('.album-artwork').dataset[key])])),
    };
  });
  assert(own.native&&own.labelled.includes(album.title)&&own.focusInside,'Reader is not a labelled, focused native modal');
  assert(own.album===album.id&&own.spread===spread.id&&own.index===number&&!own.target,'Committed state mismatches data');
  assert(!own.zoomed&&own.scroll<=1&&!own.overflow,'New spread failed to reset zoom/scroll or overflows');
  assert(own.box.left>=-1&&own.box.right<=width+1&&own.box.top>=-1&&own.box.bottom<=own.viewport[1]+1,'Reader escapes viewport');
  assert(own.shell?.src===sourceUrl(assetFor(album,1).full.src)&&own.shell.alt===''&&own.shell.hidden==='true'&&own.shell.transform==='none'&&own.shell.clip==='none'&&own.shell.filter==='none','Stationary shell changes, clips, turns or repeats alt');
  for(const key of ['left','top','width','height'])assert(Math.abs(own.shell[key]-artwork.imageBox[key])<=1.5,'Shell and current spread misregistered: '+key);
  same(Object.values(own.bounds),Object.values(pageBounds(album)),'Page bounds differ from turn contract');
  assert(/^inset\(/.test(artwork.clipPath),'Current raster is not restricted to the stationary shell page area');
  const p=artwork.painted,s=own.stage;
  assert(p.left>=s.left-2&&p.right<=s.right+2&&p.top>=s.top-2&&p.bottom<=s.bottom+2,'Full-book overview is initially clipped');
  same((await page.locator('#spread-position').innerText()).match(/\d+/g)?.map(Number),[number,5],'Wrong within-album counter');
  same((await page.locator('#concept-position').innerText()).match(/\d+/g)?.map(Number),[concepts.indexOf(album)+1,concepts.length],'Wrong between-album counter');
  assert((await page.locator('#reader-note').innerText()).trim()===spread.note,'Current note is substituted or repeated');
  const address=new URL(page.url());
  assert(address.searchParams.get('album')===album.id&&Number(address.searchParams.get('spread'))===number,'URL does not identify the committed spread');
  for(const[selector,disabled]of [['[data-prev-spread]',number===1],['[data-next-spread]',number===5],['[data-prev-concept]',concepts.indexOf(album)===0],['[data-next-concept]',concepts.indexOf(album)===concepts.length-1]])assert(await page.locator(selector).isDisabled()===disabled,'Wrong native boundary: '+selector);
  const zoomControl=page.locator('[data-zoom-artwork]');
  assert(await zoomControl.count()===1&&await zoomControl.isVisible()===(width<=700),'Wrong responsive zoom control');
  if(width<=700)assert(await zoomControl.getAttribute('aria-expanded')==='false','New page zoom is not collapsed');
  await layout(page);
  return {album:album.id,spread:spread.id,number,source:artwork.src,dimensions:[artwork.width,artwork.height],shell:own.shell,bounds:own.bounds};
}
async function zoom(page,album,number){
  const source=sourceUrl(assetFor(album,number).full.src),before=await page.locator('#spread-position').innerText(),button=page.locator('[data-zoom-artwork]');
  assert(await button.isVisible()&&await button.getAttribute('aria-controls')==='reader-leaves','Zoom is inaccessible');
  await button.click();assert(await button.getAttribute('aria-expanded')==='true','Zoom expansion unreported');
  await page.locator('#reader-leaves img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
  const value=await page.locator('#reader-stage').evaluate(stage=>{
    const rect=node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
    return {width:stage.clientWidth,overflow:stage.scrollWidth>stage.clientWidth+1,zoomed:stage.classList.contains('zoomed'),leaves:[...stage.querySelectorAll('.art-leaf')].map(leaf=>{
      const image=leaf.querySelector('img');
      return {...rect(leaf),side:leaf.classList.contains('left')?'left':'right',clip:getComputedStyle(leaf).overflowX,visible:leaf.checkVisibility({checkVisibilityCSS:true}),image:{...rect(image),src:image.currentSrc||image.src,alt:image.alt}};
    })};
  });
  same(value.leaves.map(leaf=>leaf.side),['left','right'],'Zoom half/order differs');
  assert(value.zoomed&&!value.overflow,'Zoom is absent or overflows');
  for(const leaf of value.leaves){
    assert(leaf.visible&&/hidden|clip/.test(leaf.clip)&&leaf.width>=value.width*.85,'Zoom half is hidden, small or unclipped');
    assert(leaf.image.src===source&&leaf.image.alt===''&&Math.abs(leaf.width/leaf.height-.75)<.012,'Zoom uses a stale source or stretches it');
    assert(Math.abs(leaf.image.width-leaf.width*2)<=2&&Math.abs(leaf.image.height-leaf.height)<=2,'Zoom image is not double-width and undistorted');
    assert(Math.abs(leaf.image.top-leaf.top)<=2&&Math.abs(leaf.side==='left'?leaf.image.left-leaf.left:leaf.image.right-leaf.right)<=2,'Zoom shows the wrong half');
  }
  assert(value.leaves[1].top>=value.leaves[0].bottom-1,'Mobile leaves are not vertically stacked');
  assert(await page.locator('#spread-position').innerText()===before,'Zoom increments page counter');
  return value;
}
async function close(page,opener){
  await page.keyboard.press('Escape');await page.locator('#concept-reader').waitFor({state:'hidden'});
  await page.waitForFunction(()=>!new URL(location.href).searchParams.has('album')&&!new URL(location.href).searchParams.has('spread'));
  assert(await opener.evaluate(node=>node===document.activeElement),'Closing loses exact opener focus');
}
async function capture(page,name){
  const filename='previews/'+name+'.png';
  await page.screenshot({path:path.join(output,filename),animations:'disabled',caret:'hide'});
  results.screenshots.push({path:filename,viewport:page.viewportSize()});return filename;
}
async function beginTurn(page,direction){
  await page.evaluate(()=>{
    window.__bookCounterObserver?.disconnect();
    window.__bookCounterChanges=[];
    const node=document.querySelector('#spread-position');let previous=node.textContent;
    window.__bookCounterObserver=new MutationObserver(()=>{const next=node.textContent;if(next!==previous){window.__bookCounterChanges.push(next);previous=next;}});
    window.__bookCounterObserver.observe(node,{subtree:true,childList:true,characterData:true});
  });
  await page.locator(direction==='next'?'[data-next-spread]':'[data-prev-spread]').click();
  const animation=await page.waitForFunction(()=>document.getAnimations().find(a=>a.id==='book-leaf-turn'&&(a.playState==='running'||a.pending)));
  await animation.evaluate(async animation=>{animation.pause();await animation.ready;});return animation;
}
async function finishTurn(animation){await animation.evaluate(animation=>animation.finish());await animation.dispose();}
async function turnSample(page,album,from,to,direction,fraction,animation){
  const bounds=pageBounds(album);
  const sample=await animation.evaluate(async(animation,fraction)=>{
    animation.currentTime=Number(animation.effect.getComputedTiming().duration)*fraction;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const stage=document.querySelector('#reader-stage'),scene=stage.querySelector('.book-turn-scene'),leaf=scene.querySelector('[data-turn-leaf]'),matrix=new DOMMatrix(getComputedStyle(leaf).transform),figure=stage.querySelector('.album-artwork'),shell=figure.querySelector('.book-shell');
    const rect=node=>{const r=node.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height};};
    const layer=node=>{
      const image=node.querySelector('img'),style=getComputedStyle(node);
      return {spread:node.dataset.spreadId,side:node.dataset.side||node.dataset.staticSide,backface:style.backfaceVisibility,matrix:Array.from(new DOMMatrix(style.transform).toFloat64Array()),width:node.offsetWidth,height:node.offsetHeight,clip:style.overflowX,image:image&&{src:image.currentSrc||image.src,alt:image.alt,width:image.offsetWidth,height:image.offsetHeight,left:image.offsetLeft,top:image.offsetTop}};
    };
    const wrappers=[scene,leaf].map(node=>{const s=getComputedStyle(node);return {style:s.transformStyle,perspective:s.perspective,opacity:s.opacity,filter:s.filter,clip:s.clipPath,isolation:s.isolation,overflow:s.overflow};});
    return {fraction,phase:stage.dataset.phase,album:stage.dataset.album,spread:stage.dataset.spread,target:stage.dataset.targetSpread,busy:stage.getAttribute('aria-busy'),from:scene.dataset.fromSpread,to:scene.dataset.toSpread,direction:scene.dataset.turnDirection,origin:getComputedStyle(leaf).transformOrigin,m11:matrix.m11,m13:matrix.m13,figure:rect(figure),shell:{...rect(shell),src:shell.currentSrc||shell.src,transform:getComputedStyle(shell).transform},front:layer(scene.querySelector('[data-turn-face="front"]')),back:layer(scene.querySelector('[data-turn-face="back"]')),static:[...scene.querySelectorAll('[data-static-side]')].map(layer),wrappers,position:document.querySelector('#spread-position').textContent,url:location.href};
  },fraction);
  const current=album.spreads[from-1],target=album.spreads[to-1];
  assert(sample.phase==='turning'&&sample.busy==='true'&&sample.spread===current.id&&sample.target===target.id&&sample.from===current.id&&sample.to===target.id&&sample.direction===direction,'Turn transaction identities differ');
  same(sample.position.match(/\d+/g)?.map(Number),[from,5],'Counter commits before animation completes');
  assert(Number(new URL(sample.url).searchParams.get('spread'))===from,'URL commits before animation completes');
  const sides=direction==='next'?['right','left']:['left','right'];
  same([sample.front.spread,sample.front.side,sample.back.spread,sample.back.side],[current.id,sides[0],target.id,sides[1]],'Turning front/back sides or sources are wrong');
  for(const[layer,number]of [[sample.front,from],[sample.back,to]]){
    assert(layer.image.src===sourceUrl(assetFor(album,number).full.src)&&layer.image.alt===''&&layer.backface==='hidden'&&/hidden|clip/.test(layer.clip),'Turn face substitutes source, duplicates alt or shows reverse');
    const turningWidth=direction==='next'?bounds.right-bounds.gutter:bounds.gutter-bounds.left;
    const sideWidth=layer.side==='left'?bounds.gutter-bounds.left:bounds.right-bounds.gutter;
    const textureWidth=sample.figure.width*turningWidth/sideWidth;
    assert(Math.abs(layer.width-sample.figure.width*turningWidth)<=3&&Math.abs(layer.height-sample.figure.height*(bounds.bottom-bounds.top))<=3,'Turn face proportions differ from inner bounds');
    assert(Math.abs(layer.image.width-textureWidth)<=3&&Math.abs(layer.image.height-sample.figure.height)<=3,'Turn face scale differs from its source region');
    const start=layer.side==='left'?bounds.left:bounds.gutter;
    assert(Math.abs(layer.image.left+textureWidth*start)<=3&&Math.abs(layer.image.top+sample.figure.height*bounds.top)<=3,'Turn face maps wrong source region');
  }
  assert(sample.front.matrix[0]>.99&&sample.front.matrix[10]>.99&&sample.back.matrix[0]<-.99&&sample.back.matrix[10]<-.99,'Reverse face is not mounted upright on the back of the sheet');
  const expectedStatic=direction==='next'?[[current.id,'left',from],[target.id,'right',to]]:[[target.id,'left',to],[current.id,'right',from]];
  same(multiset(sample.static.map(layer=>layer.spread+'/'+layer.side)),multiset(expectedStatic.map(([id,side])=>id+'/'+side)),'Static underlying halves are wrong');
  for(const[id,side,number]of expectedStatic){
    const layer=sample.static.find(layer=>layer.spread===id&&layer.side===side),sideWidth=side==='left'?bounds.gutter-bounds.left:bounds.right-bounds.gutter;
    assert(layer?.image.src===sourceUrl(assetFor(album,number).full.src),'Static half source is substituted');
    assert(Math.abs(layer.width-sample.figure.width*sideWidth)<=3&&Math.abs(layer.height-sample.figure.height*(bounds.bottom-bounds.top))<=3&&Math.abs(layer.image.width-sample.figure.width)<=3&&Math.abs(layer.image.height-sample.figure.height)<=3,'Static half proportions are stretched');
  }
  assert(sample.shell.src===sourceUrl(assetFor(album,1).full.src)&&sample.shell.transform==='none','Book shell turns with the leaf');
  for(const key of ['left','top','width','height'])assert(Math.abs(sample.shell[key]-sample.figure[key])<=1.5,'Shell moved during turn');
  assert(sample.wrappers.every(w=>w.style==='preserve-3d'&&w.opacity==='1'&&w.filter==='none'&&w.clip==='none'&&w.isolation==='auto'&&!/hidden|clip/.test(w.overflow)),'Grouping property flattens/clips 3D');
  assert(sample.wrappers.some(w=>parseFloat(w.perspective)>0),'Turn has no perspective');
  assert(fraction<.5?sample.m11>0:sample.m11<0,'Front/back orientation does not cross at midpoint');
  if(fraction===0)assert(sample.m11>.99,'Turn does not start on the original face');
  const endScale=direction==='next'?(bounds.gutter-bounds.left)/(bounds.right-bounds.gutter):(bounds.right-bounds.gutter)/(bounds.gutter-bounds.left);
  if(fraction===1)assert(Math.abs(sample.m11+endScale)<.015,'Turn does not finish aligned with the opposite page');
  if(fraction>0&&fraction<1)assert(direction==='next'?sample.m13>0:sample.m13<0,'Forward/back rotation is inverted');
  const pivot=parseFloat(sample.origin);
  assert(Math.abs(pivot-(direction==='next'?0:sample.figure.width*(bounds.gutter-bounds.left)))<=3,'Turning leaf hinges on an outer edge instead of the gutter');
  return sample;
}
let browser;
try{
  const rawData=await fs.readFile(path.join(atlasRoot,'concepts.js'));
  const rawPages=await fs.readFile(path.join(atlasRoot,'book-pages.js'));
  ({concepts,families}=await import(pathToFileURL(path.join(atlasRoot,'concepts.js')).href+'?qa='+sha(rawData)));
  manifest=JSON.parse(await fs.readFile(path.join(atlasRoot,'assets-manifest.json'),'utf8'));
  baselineRaw=await fs.readFile(baselinePath);baseline=JSON.parse(baselineRaw.toString('utf8'));
  const valid=await check('complete multi-spread registry and original first spreads',async()=>{
    assert(manifest.schemaVersion===3&&manifest.complete===true&&Array.isArray(manifest.missing)&&!manifest.missing.length,'Requires complete schema3 manifest');
    assert(Array.isArray(concepts)&&concepts.length===40&&manifest.expectedAlbumCount===40,'Requires the agreed forty albums');
    assert(manifest.expectedSpreadCount===200&&manifest.readyAlbumCount===40&&manifest.readySpreadCount===200,'Requires two hundred accepted spreads');
    same(multiset(families.map(f=>f.id)),multiset(familyIds),'Expected six original families plus retro');
    assert(new Set(concepts.map(c=>c.id)).size===concepts.length,'Duplicate album IDs');
    for(const family of familyIds.filter(id=>id!=='retro'))assert(concepts.filter(c=>c.family===family).length===5,'Original family count changed');
    assert(concepts.filter(c=>c.family==='retro').length===10,'Requires ten new retro albums');
    assert(Array.isArray(baseline.protectedFiles)&&baseline.protectedFiles.length===140,'Requires complete140-file baseline');
    const originalIds=baseline.protectedFiles.filter(e=>/styles\/assets\/art-20261129\/originals\/[^/]+\.png$/.test(e.path)).map(e=>path.basename(e.path,'.png'));
    assert(originalIds.length===30&&originalIds.every(id=>concepts.some(c=>c.id===id)),'An original album is absent from baseline or data');
    records=new Map();
    for(const album of manifest.albums){
      assert(album.expectedSpreadCount===5&&album.readySpreadCount===5&&album.spreads?.length===5,'Manifest album must have five accepted spreads');
      album.spreads.forEach((spread,index)=>records.set(album.id+'/'+(index+1),spread));
    }
    assert(records.size===concepts.length*5,'Manifest aliases or omits albums/spreads');
    const ids=[],hashes=[];
    for(const album of concepts){
      assert(album.title&&album.note&&album.spreads?.length===5,'Incomplete album');
      for(const field of ['id','title','note'])assert(new Set(album.spreads.map(s=>s[field])).size===5,'Repeated spread '+field+' in '+album.id);
      for(let index=0;index<5;index++){
        const spread=album.spreads[index],record=assetFor(album,index+1);
        assert(record?.id===spread.id&&record.id===album.id+'--'+String(index+1).padStart(2,'0')&&record.albumId===album.id&&record.page===index+1&&record.title===spread.title&&record.note===spread.note&&record.alt===spread.artwork.alt,'Manifest/data spread identity differs');
        assert(spread.note&&spread.artwork?.alt?.trim().length>=20,'Missing spread description');
        same([spread.artwork.full,spread.artwork.small,spread.artwork.width,spread.artwork.height],[record.full.src,record.small.src,1440,960],'Data artwork differs from manifest');
        for(const kind of ['source','full','small']){
          const asset=record[kind];localFile(asset.projectPath);
          assert(asset.bytes>0&&/^[a-f0-9]{64}$/.test(asset.sha256)&&Math.abs(asset.width/asset.height-1.5)<.001,'Invalid asset metadata');
          assert(sourceUrl(asset.src)===new URL(asset.projectPath,new URL('../../../',url)).href,'Asset URLs/project paths disagree');
        }
        same([record.full.width,record.full.height,record.small.width,record.small.height],[1440,960,600,400],'Wrong derivative dimensions');
        assert(record.provenance?.fictional_people===true&&record.provenance.tool&&record.provenance.promptRef?.projectPath&&record.provenance.promptRef.entryId&&record.provenance.promptRef.entrySha256,'Spread provenance is incomplete');
        localFile(record.provenance.promptRef.projectPath);
        ids.push(spread.id);hashes.push(record.full.sha256);
      }
      same([album.artwork.full,album.artwork.small],[first(album).artwork.full,first(album).artwork.small],'Gallery does not use first spread');
      if(originalIds.includes(album.id))for(const kind of ['source','full','small']){
        const file=assetFor(album,1)[kind],entry=baseline.protectedFiles.find(e=>e.path===file.projectPath);
        assert(entry&&entry.sha256===file.sha256,'Original first spread was replaced or is unused: '+album.id+'/'+kind);
      }
    }
    assert(new Set(ids).size===ids.length&&new Set(hashes).size===hashes.length,'Reused page IDs/identical bitmaps: integrity guard, not visual diversity');
    results.dataSummary={albums:concepts.length,spreads:ids.length,families:families.map(f=>({id:f.id,count:concepts.filter(c=>c.family===f.id).length}))};return results.dataSummary;
  });
  assert(valid,'Multi-spread data contract failed');
  const files=new Set([relative(fileURLToPath(import.meta.url))]);
  for(const entry of await fs.readdir(atlasRoot,{withFileTypes:true}))if(entry.isFile()&&/\.(html|css|js|json|py)$/.test(entry.name))files.add(relative(path.join(atlasRoot,entry.name)));
  const assets=new Map([...records.values()].flatMap(record=>[record.source,record.full,record.small]).map(asset=>[asset.projectPath,asset]));
  const registered=new Map([...(manifest.sources||[]),...assets.values()].map(asset=>[asset.projectPath,asset]));
  await check('all source asset bytes match registered metadata',async()=>{
    for(const record of registered.values()){const raw=await fs.readFile(localFile(record.projectPath));assert(raw.length===record.bytes&&sha(raw)===record.sha256,'Registered bytes differ: '+record.projectPath);}
    return {files:registered.size};
  });
  for(const name of registered.keys())files.add(name);
  for(const name of files)results.sourceHashes[name]=sha(await fs.readFile(localFile(name)));
  assert(results.sourceHashes[relative(path.join(atlasRoot,'concepts.js'))]===sha(rawData),'Data changed during setup');
  assert(results.sourceHashes[relative(path.join(atlasRoot,'book-pages.js'))]===sha(rawPages),'Imported page data changed during setup');
  await check('all140 protected files match captured baseline',async()=>{
    assert(new Set(baseline.protectedFiles.map(e=>e.path)).size===140,'Duplicate baseline entries');
    for(const entry of baseline.protectedFiles){const raw=await fs.readFile(localFile(entry.path));assert(raw.length===entry.bytes&&sha(raw)===entry.sha256,'Protected source changed: '+entry.path);}
    results.baselineSnapshot={path:relative(baselinePath),sha256:sha(baselineRaw),protectedFiles:baseline.protectedFiles};return {files:140};
  });
  browser=await chromium.launch({headless:true,...(args['browser-path']?{executablePath:args['browser-path']}:{channel:'msedge'}),args:['--disable-gpu']});results.browser=browser.version();
  const contexts=[];
  try{
    for(const[width,height]of [[1440,900],[375,812]]){
      const context=await newContext(browser,{viewport:{width,height},reducedMotion:'reduce'});contexts.push(context);
      const page=await context.newPage(),navigations=track(page,'reduced-'+width);await load(page);
      if(width===1440){
        await check('cold gallery and dynamic family filters',async()=>{
          assert(await page.locator('.concept-card[data-concept]').count()===concepts.length,'Wrong card count');
          for(const album of concepts){
            const card=page.locator('.concept-card[data-concept="'+album.id+'"]');
            assert((await card.locator('h2').innerText()).trim()===album.title,'Wrong card heading');
            const opener=card.locator('[data-open-concept="'+album.id+'"]');
            assert(await opener.count()===1&&await opener.locator('button,a,input,select,textarea').count()===0,'Missing/nested preview control');
            await card.scrollIntoViewIfNeeded();const figure=opener.locator('.album-artwork');await decode(figure);validateArt(await artworkState(figure),album,1,true);
          }
          for(const family of ['all',...familyIds]){
            const control=page.locator('[data-filter="'+family+'"]');await control.click();
            const expected=concepts.filter(c=>family==='all'||c.family===family).map(c=>c.id);
            same(multiset(await page.locator('.concept-card:visible').evaluateAll(nodes=>nodes.map(n=>n.dataset.concept))),multiset(expected),'Wrong family results');
            assert(await control.getAttribute('aria-pressed')==='true'&&await page.locator('[data-filter][aria-pressed="true"]').count()===1,'Ambiguous filter selection');
            const count=page.locator('#result-count');
            assert(await count.getAttribute('role')==='status'||['polite','assertive'].includes(await count.getAttribute('aria-live')),'Filter count is not live');
            assert((await count.innerText()).match(/\d+/g)?.map(Number).includes(expected.length),'Wrong live count');
          }
          await page.locator('[data-filter="all"]').click();await page.evaluate(()=>scrollTo(0,0));await capture(page,'grid-1440');return {cards:concepts.length,filters:familyIds.length+1};
        });
        for(const[w,h]of sizes)await check('responsive '+w,async()=>{await page.setViewportSize({width:w,height:h});return layout(page);});
        await page.setViewportSize({width,height});
        await check('all registered images return exact bytes and decode',async()=>{
          const queue=[...assets.values()];let cursor=0;
          await Promise.all(Array.from({length:4},async()=>{
            while(cursor<queue.length){
              const asset=queue[cursor++],address=sourceUrl(asset.src);
              const actual=await page.evaluate(async address=>{
                const response=await fetch(address);if(!response.ok)return {status:response.status};
                const raw=await response.arrayBuffer(),digest=await crypto.subtle.digest('SHA-256',raw),bitmap=await createImageBitmap(new Blob([raw]));
                const result={status:response.status,bytes:raw.byteLength,sha256:[...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join(''),width:bitmap.width,height:bitmap.height};
                (window.__atlasQABitmapSizes||={})[address]={width:bitmap.width,height:bitmap.height};bitmap.close();return result;
              },address);
              assert(actual.status===200&&actual.bytes===asset.bytes&&actual.sha256===asset.sha256&&actual.width===asset.width&&actual.height===asset.height,'HTTP/decode mismatch: '+asset.projectPath);
            }
          }));
          return {images:queue.length,concurrency:4};
        });
      }
      for(const album of concepts)await check('five real spread states '+album.id+' at '+width,async()=>{
        const opener=page.locator('[data-open-concept="'+album.id+'"]'),before=navigations();await opener.click();
        try{
          const states=[];
          for(let number=1;number<=5;number++){
            const value=await state(page,album,number,width);
            if(width===375)await zoom(page,album,number);
            if(representativeAlbums().includes(album)&&(number===1||number===5)){
              if(width===375)await page.locator('[data-zoom-artwork]').click();
              await capture(page,album.id+'-'+number+'-'+width);
              if(width===375)await zoom(page,album,number);
            }
            states.push(value);results.pages[width].push(value);
            if(number<5)await page.locator('[data-next-spread]').click();
          }
          if(width===375)await page.locator('[data-zoom-artwork]').click();
          await page.keyboard.press('ArrowRight');await state(page,album,5,width);
          await page.locator('[data-prev-spread]').click();await state(page,album,4,width);
          assert(navigations()===before,'Turning pages navigates/reloads document');
          await close(page,opener);results.openings[width].push(album.id);
          return {states:states.map(s=>s.spread),oneDialogOpening:true};
        }finally{
          if(await page.locator('#concept-reader').evaluate(d=>d.open)){
            await page.locator('#concept-reader').evaluate(d=>d.close());
            await page.waitForFunction(()=>!new URL(location.href).searchParams.has('album'));
          }
        }
      });
      await check('deep links, album navigation, keyboard boundaries and focus at '+width,async()=>{
        const album=concepts[1],opener=page.locator('[data-open-concept="'+album.id+'"]');await opener.focus();await page.keyboard.press('Enter');await state(page,album,1,width);
        await page.keyboard.press('ArrowLeft');await state(page,album,1,width);
        await page.keyboard.press('ArrowRight');await state(page,album,2,width);
        await page.locator('[data-prev-spread]').focus();await page.locator('[data-prev-spread]').click();await state(page,album,1,width);
        await page.keyboard.press('ArrowRight');await state(page,album,2,width);
        for(let n=3;n<=5;n++){await page.locator('[data-next-spread]').focus();await page.locator('[data-next-spread]').click();await state(page,album,n,width);}
        await page.keyboard.press('ArrowLeft');await state(page,album,4,width);
        await page.locator('[data-next-concept]').click();await state(page,concepts[2],1,width);
        await page.locator('[data-prev-concept]').click();await state(page,album,1,width);
        for(let i=0;i<8;i++){await page.keyboard.press(i%2?'Shift+Tab':'Tab');assert(await page.locator('#concept-reader').evaluate(d=>d.matches(':modal')&&(d.contains(document.activeElement)||(!document.hasFocus()&&document.activeElement===document.body))),'Focus escapes modal');}
        await page.locator('[data-close-reader]').focus();await page.evaluate(()=>document.querySelector('.atlas-header a').focus());assert(await page.locator('#concept-reader').evaluate(d=>d.contains(document.activeElement)),'Background takes modal focus');
        await close(page,opener);
        const address=new URL(url);address.searchParams.set('album',album.id);address.searchParams.set('spread','3');await load(page,address.href);await state(page,album,3,width);await page.reload({waitUntil:'networkidle'});await state(page,album,3,width);
        await page.locator('[data-close-reader]').click();await page.locator('#concept-reader').waitFor({state:'hidden'});
        address.searchParams.delete('spread');await load(page,address.href);await state(page,album,1,width);
        address.searchParams.set('spread','999');await load(page,address.href);await state(page,album,1,width);
        address.searchParams.set('album','unknown-book');await load(page,address.href);assert(!await page.locator('#concept-reader').evaluate(d=>d.open)&&await page.locator('.concept-card:visible').count()===concepts.length,'Unknown album breaks gallery');
      });
    }
    await check('all albums and five spreads covered at both widths',async()=>{
      for(const width of [1440,375]){
        same(multiset(results.openings[width]),multiset(concepts.map(c=>c.id)),'An album was not opened');
        same(multiset(results.pages[width].map(p=>p.album+'/'+p.number)),multiset(concepts.flatMap(c=>[1,2,3,4,5].map(n=>c.id+'/'+n))),'Missing actual page states');
      }
      return {albums:concepts.length,statesPerWidth:concepts.length*5,openingsPerWidth:concepts.length};
    });
    const motionBooks=[concepts[0],concepts.find(c=>c.family==='retro')];results.turnSamples=[];
    for(const[width,height]of [[1440,900],[375,812]]){
      const context=await newContext(browser,{viewport:{width,height}});contexts.push(context);
      const page=await context.newPage();track(page,'motion-'+width);await load(page);
      for(const album of motionBooks)await check('physical forward/back turn '+album.id+' at '+width,async()=>{
        const opener=page.locator('[data-open-concept="'+album.id+'"]');await opener.click();await state(page,album,1,width);
        for(const[from,to,direction]of [[1,2,'next'],[2,1,'prev']]){
          const animation=await beginTurn(page,direction);
          for(const fraction of [0,.25,.49,.51,.75,1]){
            results.turnSamples.push(await turnSample(page,album,from,to,direction,fraction,animation));
            const filename='turn-'+album.id+'-'+direction+'-'+Math.round(fraction*100)+'-'+width+'.png';
            await page.screenshot({path:path.join(output,'previews',filename),caret:'hide'});
            results.screenshots.push({path:'previews/'+filename,album:album.id,direction,fraction,viewport:{width,height}});
          }
          await finishTurn(animation);await state(page,album,to,width);
          const changes=await page.evaluate(()=>{window.__bookCounterObserver.disconnect();return window.__bookCounterChanges;});
          same(changes.map(text=>text.match(/\d+/g)?.map(Number)),[[to,5]],'Counter must commit once after the turn');
        }
        await close(page,opener);
      });
      await check('rapid input and cancellation are safe at '+width,async()=>{
        const album=concepts[0],opener=page.locator('[data-open-concept="'+album.id+'"]');await opener.click();await state(page,album,1,width);
        let animation=await beginTurn(page,'next');await animation.evaluate(a=>{a.currentTime=Number(a.effect.getComputedTiming().duration)*.25;});
        await page.evaluate(()=>{for(let i=0;i<8;i++){document.querySelector('[data-next-spread]').click();document.querySelector('#concept-reader').dispatchEvent(new KeyboardEvent('keydown',{key:i%2?'ArrowLeft':'ArrowRight',bubbles:true}));}});
        assert(await page.locator('#reader-stage').getAttribute('data-spread')===first(album).id,'Rapid input changes committed page');
        await finishTurn(animation);await state(page,album,2,width);
        animation=await beginTurn(page,'next');await close(page,opener);await animation.dispose();
        const other=page.locator('[data-open-concept="'+concepts[1].id+'"]');await other.click();await state(page,concepts[1],1,width);
        animation=await beginTurn(page,'next');await page.locator('[data-next-concept]').click();await animation.dispose();await state(page,concepts[2],1,width);await close(page,other);
        await opener.click();await state(page,album,1,width);
        animation=await beginTurn(page,'next');await page.setViewportSize({width:width-8,height});await animation.dispose();await state(page,album,1,width-8);await page.setViewportSize({width,height});
        animation=await beginTurn(page,'next');await page.emulateMedia({reducedMotion:'reduce'});await animation.dispose();await state(page,album,1,width);
        await page.locator('[data-next-spread]').click();await state(page,album,2,width);assert(!await page.locator('.book-turn-scene').count(),'Reduced motion creates turn overlay');
        await close(page,opener);await page.emulateMedia({reducedMotion:'no-preference'});
      });
    }
    const faultContext=await newContext(browser,{reducedMotion:'reduce'});contexts.push(faultContext);
    const faultPage=await faultContext.newPage(),faultAlbum=concepts[0],faultUrl=sourceUrl(assetFor(faultAlbum,2).full.src);
    track(faultPage,'expected-load-fault',faultUrl);
    await faultPage.route(faultUrl,route=>route.fulfill({status:503,contentType:'text/plain',body:'QA deliberate image failure'}));
    await check('failed target image preserves the committed page and can retry',async()=>{
      await load(faultPage);const opener=faultPage.locator('[data-open-concept="'+faultAlbum.id+'"]');await opener.click();await state(faultPage,faultAlbum,1,1440);
      await faultPage.locator('[data-next-spread]').click();await idle(faultPage);
      assert(results.expectedResourceFaults.some(f=>f.kind==='response'),'Fault did not actually fail target request');
      await state(faultPage,faultAlbum,1,1440);
      const status=faultPage.locator('#reader-status');assert(await status.getAttribute('role')==='status'&&await status.isVisible()&&(await status.innerText()).trim(),'Image failure is not announced');
      await faultPage.unroute(faultUrl);await faultPage.locator('[data-next-spread]').click();await state(faultPage,faultAlbum,2,1440);await close(faultPage,opener);
    });
    const noContext=await newContext(browser,{viewport:{width:375,height:812},javaScriptEnabled:false});contexts.push(noContext);
    const noPage=await noContext.newPage();track(noPage,'no-js');
    await check('no-JS fallback works and has no dead visible controls',async()=>{
      await load(noPage,url.href,true);const note=noPage.locator('noscript');assert((await note.innerText()).trim().length>=20&&await note.locator('a[href]').count()>0,'No-JS explanation/link missing');
      for(const control of await noPage.locator('[data-filter],[data-open-concept]').all())assert(!await control.isVisible()||await control.isDisabled(),'Dead JS-only control remains usable');
      await layout(noPage);await capture(noPage,'no-js-375');
    });
    const requestContext=contexts[0];
    await check('served UI is current and no unexpected errors or writes occurred',async()=>{
      for(const name of ['index.html','atlas.css','book.css','atlas.js','book-turn.js','book-pages.js','concepts.js','assets-manifest.json']){
        const response=await requestContext.request.get(sourceUrl(name));assert(response.status()===200&&sha(await response.body())===results.sourceHashes[relative(path.join(atlasRoot,name))],'Served source is stale: '+name);
      }
      const allowed=new Map([...assets.values()].map(a=>[sourceUrl(a.src),a]));
      for(const address of new Set(results.abortedImages.map(item=>item.url))){
        const record=allowed.get(address);assert(record,'Unregistered aborted image: '+address);
        const response=await requestContext.request.get(address);assert(response.status()===200&&sha(await response.body())===record.sha256,'Aborted image is unavailable');
        results.verifiedImageAborts.push({url:address,sha256:record.sha256});
      }
      for(const key of ['consoleErrors','warnings','badResponses','failedRequests','externalRequests','networkWrites','webSockets','storageWrites'])assert(!results[key].length,key+': '+JSON.stringify(results[key]));
    });
  }finally{await Promise.all(contexts.map(context=>context.close()));}
  await check('tested sources,140 protected files and baseline stayed unchanged',async()=>{
    const after=sha(await fs.readFile(baselinePath));assert(after===sha(baselineRaw),'Baseline file changed during QA');results.baselineSnapshot.sha256After=after;
    for(const[name,before]of Object.entries(results.sourceHashes)){const current=sha(await fs.readFile(localFile(name)));results.sourceHashesAfter[name]=current;assert(current===before,'Tested source changed: '+name);}
    for(const entry of baseline.protectedFiles){const raw=await fs.readFile(localFile(entry.path));assert(raw.length===entry.bytes&&sha(raw)===entry.sha256,'Protected file changed during QA: '+entry.path);}
  });
  results.visualReviewCandidates=concepts.map(album=>({id:album.id,title:album.title,family:album.family,status:'PENDING_HUMAN_REVIEW',spreads:album.spreads.map((spread,index)=>({number:index+1,id:spread.id,title:spread.title,source:assetFor(album,index+1).source.projectPath})),criteria:['same album material/camera/gutter','five genuinely different compositions','nearest repeated page','faces/hands/text/book edges','no face across split']}));
}catch(error){results.failures.push({name:'setup or navigation',status:'FAIL',error:error.message});console.error('FAIL setup or navigation: '+error.message);}
finally{
  await browser?.close();results.finishedAt=new Date().toISOString();results.status=results.failures.length?'FAIL':'PASS';
  results.scope='Technical acceptance only; each five-spread album needs separate human visual review.';
  await fs.writeFile(path.join(output,'results.json'),JSON.stringify(results,null,2));
}
console.log(JSON.stringify({status:results.status,checks:results.checks.length,failures:results.failures.length,openings:Object.fromEntries(Object.entries(results.openings).map(([width,items])=>[width,items.length])),states:Object.fromEntries(Object.entries(results.pages).map(([width,items])=>[width,items.length])),screenshots:results.screenshots.length,output}));
if(results.failures.length)process.exitCode=1;
