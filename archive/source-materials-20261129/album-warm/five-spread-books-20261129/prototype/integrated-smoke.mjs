import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';

const {chromium}=createRequire(import.meta.url)('<local-path-9ddc83af9fa3> Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');
const {concepts}=await import(pathToFileURL(path.resolve('concepts/online-albums/styles/concepts.js')));
const book=concepts.find(c=>c.id==='first-stitches');
const base='http://127.0.0.1:8773/concepts/online-albums/styles/';
const out='output/album-warm/five-spread-books-20261129/prototype';
const names=['atlas.js','book-turn.js','book.css','atlas.css','index.html'];
const sha=data=>createHash('sha256').update(data).digest('hex');
const hashes=async()=>Object.fromEntries(await Promise.all(names.map(async name=>[name,sha(await fs.readFile('concepts/online-albums/styles/'+name))])));
const r={checks:[],errors:[],sizes:[],sourceHashes:await hashes()};
function check(name,pass,details){r.checks.push({name,pass,details});if(!pass)throw Error(name+': '+JSON.stringify(details));}
const browser=await chromium.launch({headless:true,channel:'msedge',args:['--disable-gpu']});
async function pageFor(width=1440,height=900){const p=await browser.newPage({viewport:{width,height}});p.setDefaultTimeout(12000);p.on('pageerror',e=>r.errors.push(e.message));return p;}
async function idle(p,n){await p.waitForFunction(n=>{const s=document.querySelector('#reader-stage');return s.dataset.phase==='idle'&&+s.dataset.spreadIndex===n;},n);}
async function start(p){await p.goto(base+'?album=first-stitches');await p.evaluate(()=>document.fonts.ready);await idle(p,1);}
async function finish(p,n){await p.waitForFunction(()=>document.querySelector('#reader-stage').dataset.phase==='turning');await p.evaluate(()=>document.getAnimations().find(a=>a.id==='book-leaf-turn').finish());await idle(p,n);}
try {
  for(const [width,height] of [[1440,900],[375,812],[320,568]]) {
    const p=await pageFor(width,height);
    await p.goto(base+'?album=first-stitches&spread=3');await p.evaluate(()=>document.fonts.ready);await idle(p,3);
    check('direct link '+width,new URL(p.url()).searchParams.get('spread')==='3');
    const g=await p.locator('#concept-reader').evaluate(d=>{const b=d.getBoundingClientRect(),s=d.querySelector('#reader-stage'),f=s.querySelector('figure').getBoundingClientRect(),ss=getComputedStyle(s);return{top:b.top,bottom:b.bottom,stageHeight:s.clientHeight,figureHeight:f.height,padding:parseFloat(ss.paddingTop)+parseFloat(ss.paddingBottom),controls:[...d.querySelectorAll('button,a')].filter(n=>n.getClientRects().length).map(n=>{const r=n.getBoundingClientRect();return{top:r.top,bottom:r.bottom,height:r.height};})};});
    r.sizes.push({width,height,...g});
    check('whole book and controls '+width,g.top>=-1&&g.bottom<=height+1&&g.figureHeight+g.padding<=g.stageHeight+2&&g.controls.every(c=>c.top>=g.top-1&&c.bottom<=g.bottom+1&&c.height>=43),g);
    await p.screenshot({path:out+'/integrated-'+width+'-spread3.png'});
    if(width<=700){await p.locator('[data-zoom-artwork]').click();check('zoom '+width,await p.locator('#reader-stage').evaluate(s=>{s.scrollTop=s.scrollHeight;return s.classList.contains('zoomed')&&s.scrollTop>0&&s.querySelectorAll('.art-leaf').length===2;}));}
    await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('dialog').open&&!document.body.classList.contains('reader-open'));
    check('escape restore '+width,await p.locator('[data-open-concept=first-stitches]').evaluate(e=>document.activeElement===e));
    await p.locator('[data-open-concept=first-stitches]').click();await idle(p,1);
    await p.evaluate(()=>{window.commits=0;new MutationObserver(rs=>window.commits+=rs.length).observe(document.querySelector('#reader-stage'),{attributes:true,attributeFilter:['data-spread']});const n=document.querySelector('[data-next-spread]');n.click();n.click();n.click();});
    await finish(p,2);check('rapid single commit '+width,await p.evaluate(()=>window.commits===1));
    for(let n=3;n<=5;n++){await p.locator('[data-next-spread]').click();await finish(p,n);}
    check('last edge focus '+width,await p.locator('[data-next-spread]').isDisabled()&&await p.locator('[data-prev-spread]').evaluate(e=>document.activeElement===e));
    await p.keyboard.press('ArrowLeft');await finish(p,4);check('arrow within book '+width,await p.locator('#reader-stage').getAttribute('data-album')==='first-stitches');
    await p.locator('[data-next-concept]').click();await idle(p,1);check('separate albums '+width,await p.locator('#reader-stage').getAttribute('data-album')!=='first-stitches');
    await p.close();
  }
  const p=await pageFor(),target=new URL(book.spreads[1].artwork.full,base).href;
  await p.route(target,route=>route.fulfill({status:503,contentType:'image/webp',body:'unavailable'}));await start(p);
  await p.locator('[data-next-spread]').click();await p.locator('#reader-status').waitFor({state:'visible'});await idle(p,1);
  check('decode fault retains state',new URL(p.url()).searchParams.get('spread')==='1'&&!(await p.locator('[data-next-spread]').isDisabled()));
  await p.unroute(target);await p.locator('[data-next-spread]').click();await finish(p,2);check('retry',true);await p.close();
  const c=await pageFor();await start(c);
  for(const action of ['close','resize','reduced']) {
    await c.locator('[data-next-spread]').click();await c.waitForFunction(()=>document.querySelector('#reader-stage').dataset.phase==='turning');await c.evaluate(()=>document.getAnimations().find(a=>a.id==='book-leaf-turn').pause());
    if(action==='close'){await c.keyboard.press('Escape');await c.waitForFunction(()=>!document.body.classList.contains('reader-open'));await c.locator('[data-open-concept=first-stitches]').click();await idle(c,1);}
    if(action==='resize'){await c.setViewportSize({width:1024,height:768});await idle(c,1);}
    if(action==='reduced'){await c.emulateMedia({reducedMotion:'reduce'});await idle(c,1);}
    check('cancel '+action,await c.locator('.book-turn-scene').count()===0&&await c.locator('#reader-stage').getAttribute('data-spread-index')==='1');
  }
  await c.locator('[data-next-spread]').click();await idle(c,2);check('reduced immediate',await c.locator('.book-turn-scene').count()===0);await c.close();
  const slow=await pageFor();let release;
  await slow.route(target,async route=>{await new Promise(resolve=>release=resolve);await route.continue();});
  await start(slow);await slow.locator('[data-next-spread]').click();await slow.waitForFunction(()=>document.querySelector('#reader-stage').dataset.phase==='loading');
  await slow.keyboard.press('Escape');await slow.waitForFunction(()=>!document.body.classList.contains('reader-open'));
  const response=slow.waitForResponse(target);release();await (await response).finished();await slow.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  check('cancel pending decode',await slow.locator('.book-turn-scene').count()===0&&await slow.locator('#reader-stage').getAttribute('data-spread-index')==='1'&&!new URL(slow.url()).searchParams.has('album'));await slow.close();
  const baseline=JSON.parse(await fs.readFile('output/album-warm/five-spread-books-20261129/baseline.json','utf8'));
  check('140 protected sources',baseline.protectedFiles.length===140&&(await Promise.all(baseline.protectedFiles.map(async f=>sha(await fs.readFile(f.path))===f.sha256))).every(Boolean));
  check('no runtime errors',r.errors.length===0,r.errors);
} catch(error){r.failure=error.stack;console.log(error.stack);}
finally{await browser.close();r.sourceHashesAfter=await hashes();await fs.writeFile(out+'/integrated-ui-results.json',JSON.stringify(r,null,2));}
console.log(JSON.stringify({status:r.failure?'FAIL':'PASS',checks:r.checks.length,errors:r.errors,sourceStable:JSON.stringify(r.sourceHashes)===JSON.stringify(r.sourceHashesAfter),sizes:r.sizes.map(s=>({width:s.width,stageHeight:s.stageHeight,figureHeight:s.figureHeight,padding:s.padding}))}));
process.exitCode=r.failure?1:0;
