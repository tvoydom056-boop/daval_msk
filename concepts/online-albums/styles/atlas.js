import { families, concepts } from './concepts.js';
import { beginBookTurn, setBookGeometry } from './book-turn.js';

const grid = document.querySelector('#concept-grid');
const filters = document.querySelector('.family-filters');
const dialog = document.querySelector('#concept-reader');
const stage = document.querySelector('#reader-stage');
const resultCount = document.querySelector('#result-count');
const zoomButton = document.querySelector('[data-zoom-artwork]');
const closeButton = document.querySelector('[data-close-reader]');
const previousSpread = document.querySelector('[data-prev-spread]');
const nextSpread = document.querySelector('[data-next-spread]');
const previousAlbum = document.querySelector('[data-prev-concept]');
const nextAlbum = document.querySelector('[data-next-concept]');
const status = document.querySelector('#reader-status');
const mobileReader = matchMedia('(max-width: 700px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let albumIndex = 0;
let spreadIndex = 0;
let opener;
let session = 0;
let request;
let turn;

function spreadsFor(concept) {
  return concept.spreads?.length ? concept.spreads : [{id:`${concept.id}--01`,title:concept.title,note:concept.note,artwork:concept.artwork}];
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function familyTitle(concept) {
  return families.find(item => item.id === concept.family)?.title || concept.family;
}
function palette(node, concept) {
  for (const [name,value] of Object.entries({cover:concept.cover,ink:concept.ink,accent:concept.accent})) node.style.setProperty(`--book-${name}`,value);
}
function artworkImage(item, large = false, decorative = false) {
  const image = element('img',decorative ? 'art-leaf-image' : 'whole-spread-art');
  image.src = large ? item.artwork.full : item.artwork.small;
  image.width = item.artwork.width;
  image.height = item.artwork.height;
  image.alt = decorative ? '' : item.artwork.alt;
  image.loading = large ? 'eager' : 'lazy';
  image.decoding = 'async';
  if (decorative) image.setAttribute('aria-hidden','true');
  if (!large) {
    image.srcset = `${item.artwork.small} 600w, ${item.artwork.full} 1440w`;
    image.sizes = '(max-width: 760px) 90vw, 46vw';
  }
  return image;
}
function makeArtwork(item, large = false, album) {
  const figure = element('figure','album-artwork');
  figure.dataset.artwork = item.id;
  figure.dataset.slot = item.title;
  if (album) {
    figure.dataset.bookView = '';
    setBookGeometry(figure,album.pageBounds);
    const shell = artworkImage(album,true,true);
    shell.className = 'book-shell';
    figure.append(shell);
  }
  figure.append(artworkImage(item,large));
  return figure;
}
function makeLeaves(spread) {
  const leaves = element('div','reader-leaves');
  leaves.id = 'reader-leaves';
  leaves.hidden = true;
  leaves.setAttribute('aria-hidden','true');
  for (const side of ['left','right']) {
    const leaf = element('div',`art-leaf ${side}`);
    leaf.append(artworkImage(spread,true,true));
    leaves.append(leaf);
  }
  return leaves;
}
function setZoom(expanded) {
  const leaves = stage.querySelector('#reader-leaves');
  expanded = Boolean(expanded && mobileReader.matches);
  stage.classList.toggle('zoomed',expanded);
  zoomButton.setAttribute('aria-expanded',String(expanded));
  zoomButton.textContent = expanded ? 'Показать целиком' : 'Читать крупнее';
  if (!leaves) return;
  leaves.hidden = !expanded;
  fitArtwork();
  stage.scrollTop = expanded ? leaves.getBoundingClientRect().top - stage.getBoundingClientRect().top + stage.scrollTop - 16 : 0;
}
function fitArtwork() {
  if (!dialog.open) return;
  stage.style.removeProperty('--art-fit-width');
  if (mobileReader.matches && stage.classList.contains('zoomed')) return;
  const dialogStyle = getComputedStyle(dialog);
  const stageStyle = getComputedStyle(stage);
  const furniture = [...dialog.children].filter(child => child !== stage).reduce((sum,child) => sum + child.getBoundingClientRect().height,0);
  const border = parseFloat(dialogStyle.borderTopWidth) + parseFloat(dialogStyle.borderBottomWidth);
  const padding = parseFloat(stageStyle.paddingTop) + parseFloat(stageStyle.paddingBottom);
  const available = Math.max(1,parseFloat(dialogStyle.maxHeight) - furniture - border - padding - 2);
  stage.style.setProperty('--art-fit-width',`${available * 1.5}px`);
}
function setPhase(phase, target, direction) {
  stage.dataset.phase = phase;
  stage.setAttribute('aria-busy',String(phase !== 'idle'));
  if (target) stage.dataset.targetSpread = target;
  else delete stage.dataset.targetSpread;
  if (direction) stage.dataset.turnDirection = direction;
  else delete stage.dataset.turnDirection;
  for (const button of [previousSpread,nextSpread,zoomButton]) {
    if (phase !== 'idle') button.setAttribute('aria-disabled','true');
    else button.removeAttribute('aria-disabled');
  }
}
function setStatus(message = '') {
  status.textContent = message;
  status.hidden = !message;
  fitArtwork();
}
function cancelTransition() {
  session++;
  request?.abort();
  request = undefined;
  turn?.cancel();
  turn = undefined;
  setPhase('idle');
}
function decodeArtwork(artwork, signal) {
  return new Promise((resolve,reject) => {
    const image = new Image();
    const abort = () => reject(new DOMException('Cancelled artwork request','AbortError'));
    signal.addEventListener('abort',abort,{once:true});
    image.src = artwork.full;
    image.decode().then(() => {
      signal.removeEventListener('abort',abort);
      resolve();
    },error => {
      signal.removeEventListener('abort',abort);
      reject(error);
    });
  });
}
function readyFigure(figure) {
  const token = session;
  const valid = () => token === session && dialog.open && figure.isConnected;
  figure.style.visibility = 'hidden';
  setPhase('loading',figure.dataset.artwork);
  Promise.all([...figure.querySelectorAll('img')].map(image => image.decode())).then(async () => {
    if (!valid()) return;
    setStatus();
    figure.style.removeProperty('visibility');
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (valid()) setPhase('idle');
  }).catch(() => {
    if (valid()) {setStatus('Не удалось открыть разворот. Попробуйте ещё раз.');setPhase('idle');}
  });
}
function makeCard(concept, index) {
  const card = element('article','concept-card');
  card.dataset.concept = concept.id;
  card.dataset.family = concept.family;
  card.style.setProperty('--stage',concept.cover);
  const top = element('header','card-top');
  const title = element('div');
  title.append(element('p','eyebrow',`${String(index+1).padStart(2,'0')} / ${familyTitle(concept)}`),element('h2',null,concept.title));
  const colors = element('span','palette');
  colors.setAttribute('aria-hidden','true');
  [concept.cover,concept.left,concept.accent].forEach(color => {const swatch = element('i');swatch.style.backgroundColor = color;colors.append(swatch);});
  top.append(title,colors);
  const preview = element('button','book-preview');
  preview.type = 'button';
  preview.dataset.openConcept = concept.id;
  preview.setAttribute('aria-label',`Открыть альбом ${concept.title}`);
  preview.setAttribute('aria-haspopup','dialog');
  const mat = element('div','book-mat');
  mat.append(makeArtwork(concept));
  const bottom = element('div','card-bottom');
  bottom.append(element('p',null,concept.note),element('span','open-label','Рассмотреть альбом'));
  preview.append(mat,bottom);
  card.append(top,preview);
  return card;
}
for (const family of families) {
  const button = element('button','fabric-button',family.title);
  button.type = 'button';
  button.dataset.filter = family.id;
  button.setAttribute('aria-pressed','false');
  filters.append(button);
}
concepts.forEach((concept,index) => grid.append(makeCard(concept,index)));
document.querySelector('[data-catalog-summary]').textContent = `Альбомов в коллекции: ${concepts.length}.`;
document.querySelector('[data-filter="all"]').textContent = `Все ${concepts.length}`;
resultCount.textContent = `Альбомы: ${concepts.length}`;
document.querySelector('.filter-panel').hidden = false;
setPhase('idle');
filters.addEventListener('click',event => {
  const selected = event.target.closest('[data-filter]');
  if (!selected) return;
  const family = selected.dataset.filter;
  filters.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed',String(button === selected)));
  grid.querySelectorAll('.concept-card').forEach(card => {card.hidden = family !== 'all' && card.dataset.family !== family;});
  resultCount.textContent = `Альбомы: ${concepts.filter(item => family === 'all' || item.family === family).length}`;
});
function updateAddress(id, index = 0) {
  const url = new URL(location.href);
  if (id) {url.searchParams.set('album',id);url.searchParams.set('spread',String(index+1));}
  else {url.searchParams.delete('album');url.searchParams.delete('spread');}
  history.replaceState(null,'',url);
}
function renderReader(preparedFigure) {
  const concept = concepts[albumIndex];
  const spreads = spreadsFor(concept);
  const spread = spreads[spreadIndex];
  const focused = document.activeElement;
  palette(dialog,concept);
  dialog.style.setProperty('--cover-ink',coverInk(concept.cover));
  dialog.style.setProperty('--reader-ground',concept.left);
  document.querySelector('#reader-title').textContent = concept.title;
  document.querySelector('#reader-family').textContent = familyTitle(concept);
  document.querySelector('#reader-note').textContent = spread.note || concept.note;
  document.querySelector('#concept-position').textContent = `Альбом ${albumIndex+1} из ${concepts.length}`;
  document.querySelector('#spread-position').textContent = `Разворот ${spreadIndex+1} из ${spreads.length}`;
  previousAlbum.disabled = albumIndex === 0;
  nextAlbum.disabled = albumIndex === concepts.length-1;
  previousSpread.disabled = spreadIndex === 0;
  nextSpread.disabled = spreadIndex === spreads.length-1;
  if (focused instanceof HTMLButtonElement && focused.disabled && dialog.contains(focused)) {
    (focused.closest('nav')?.querySelector('button:not(:disabled)') || closeButton).focus({preventScroll:true});
  }
  const figure = preparedFigure || makeArtwork(spread,true,concept);
  stage.replaceChildren(figure,makeLeaves(spread));
  stage.dataset.album = concept.id;
  stage.dataset.spread = spread.id;
  stage.dataset.spreadIndex = String(spreadIndex+1);
  setZoom(false);
  setPhase('idle');
  setStatus();
  const link = new URL(location.href);
  link.searchParams.set('album',concept.id);
  link.searchParams.set('spread',String(spreadIndex+1));
  document.querySelector('#album-permalink').href = link.href;
  updateAddress(concept.id,spreadIndex);
  if (!preparedFigure) readyFigure(figure);
}
function coverInk(hex) {
  const rgb = hex.replace('#','').match(/../g).map(value => parseInt(value,16)/255).map(value => value <= .04045 ? value/12.92 : ((value+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722 > .36 ? '#493c29' : '#fff3d9';
}
function openConcept(id,source,requested = 0) {
  const index = concepts.findIndex(concept => concept.id === id);
  if (index === -1) return;
  cancelTransition();
  opener = source;
  albumIndex = index;
  spreadIndex = Number.isInteger(requested) && requested >= 0 && requested < spreadsFor(concepts[index]).length ? requested : 0;
  renderReader();
  if (!dialog.open) dialog.showModal();
  document.body.classList.add('reader-open');
  fitArtwork();
  closeButton.focus();
}
function stepAlbum(direction) {
  const next = albumIndex + direction;
  if (next < 0 || next >= concepts.length) return;
  cancelTransition();
  albumIndex = next;
  spreadIndex = 0;
  renderReader();
}
async function stepSpread(direction) {
  if (stage.dataset.phase !== 'idle') return;
  const concept = concepts[albumIndex];
  const spreads = spreadsFor(concept);
  const next = spreadIndex + direction;
  if (next < 0 || next >= spreads.length) return;
  cancelTransition();
  const token = session;
  const controller = request = new AbortController();
  const valid = () => token === session && dialog.open && !controller.signal.aborted;
  const target = spreads[next];
  let localTurn;
  setStatus();
  setZoom(false);
  setPhase('loading',target.id,direction > 0 ? 'next' : 'prev');
  try {
    await decodeArtwork(target.artwork,controller.signal);
    if (!valid()) return;
    const preparedFigure = makeArtwork(target,true,concept);
    await Promise.all([...preparedFigure.querySelectorAll('img')].map(image => image.decode()));
    if (!valid()) return;
    if (!reducedMotion.matches) {
      localTurn = await beginBookTurn(stage.querySelector('.album-artwork'),spreads[spreadIndex],target,direction > 0 ? 'next' : 'prev',controller.signal);
      if (!localTurn || !valid()) return;
      turn = localTurn;
      setPhase('turning',target.id,direction > 0 ? 'next' : 'prev');
      if (!await localTurn.finished || !valid()) return;
    }
    if (valid()) {spreadIndex = next;renderReader(preparedFigure);}
  } catch (error) {
    if (valid() && error.name !== 'AbortError') setStatus('Не удалось открыть разворот. Попробуйте ещё раз.');
  } finally {
    localTurn?.dispose();
    if (token === session) {request = undefined;turn = undefined;setPhase('idle');}
  }
}
grid.addEventListener('click',event => {
  const button = event.target.closest('[data-open-concept]');
  if (button) openConcept(button.dataset.openConcept,button);
});
closeButton.addEventListener('click',() => dialog.close());
previousAlbum.addEventListener('click',() => stepAlbum(-1));
nextAlbum.addEventListener('click',() => stepAlbum(1));
previousSpread.addEventListener('click',() => stepSpread(-1));
nextSpread.addEventListener('click',() => stepSpread(1));
dialog.addEventListener('keydown',event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    stepSpread(event.key === 'ArrowRight' ? 1 : -1);
  }
});
zoomButton.addEventListener('click',() => {if (stage.dataset.phase === 'idle') setZoom(zoomButton.getAttribute('aria-expanded') !== 'true');});
function resizeReader() {
  cancelTransition();
  setZoom(false);
  fitArtwork();
  const figure = stage.querySelector('.album-artwork');
  if (dialog.open && figure?.style.visibility === 'hidden') readyFigure(figure);
  const focused = document.activeElement;
  if (dialog.open && document.hasFocus() && (!dialog.contains(focused) || !focused.getClientRects().length)) closeButton.focus({preventScroll:true});
}
mobileReader.addEventListener('change',resizeReader);
reducedMotion.addEventListener('change',resizeReader);
addEventListener('resize',resizeReader);
document.fonts.ready.then(fitArtwork);
dialog.addEventListener('cancel',cancelTransition);
dialog.addEventListener('close',() => {
  cancelTransition();
  setZoom(false);
  setStatus();
  document.body.classList.remove('reader-open');
  updateAddress(null);
  opener?.focus({preventScroll:true});
});
const address = new URL(location.href);
const selectedId = address.searchParams.get('album');
const requested = address.searchParams.has('spread') ? Number(address.searchParams.get('spread')) - 1 : 0;
if (selectedId) openConcept(selectedId,document.querySelector(`[data-open-concept="${CSS.escape(selectedId)}"]`),requested);
