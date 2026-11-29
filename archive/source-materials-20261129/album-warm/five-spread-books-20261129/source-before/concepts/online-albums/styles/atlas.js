import { families, concepts } from './concepts.js';

const grid = document.querySelector('#concept-grid');
const filters = document.querySelector('.family-filters');
const dialog = document.querySelector('#concept-reader');
const stage = document.querySelector('#reader-stage');
const resultCount = document.querySelector('#result-count');
const zoomButton = document.querySelector('[data-zoom-artwork]');
const mobileReader = matchMedia('(max-width: 700px)');
let currentIndex = 0;
let opener;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function palette(node, concept) {
  for (const [name,value] of Object.entries({cover:concept.cover,ink:concept.ink,accent:concept.accent})) node.style.setProperty(`--book-${name}`,value);
}
function artworkImage(concept, large = false, decorative = false) {
  const image = element('img',decorative ? 'art-leaf-image' : 'whole-spread-art');
  image.src = large ? concept.artwork.full : concept.artwork.small;
  image.width = concept.artwork.width;
  image.height = concept.artwork.height;
  image.alt = decorative ? '' : concept.artwork.alt;
  image.loading = large ? 'eager' : 'lazy';
  image.decoding = 'async';
  if (decorative) image.setAttribute('aria-hidden','true');
  if (!large) {
    image.srcset = `${concept.artwork.small} 600w, ${concept.artwork.full} 1440w`;
    image.sizes = '(max-width: 760px) 90vw, 46vw';
  }
  return image;
}
function makeArtwork(concept, large = false) {
  const figure = element('figure','album-artwork');
  figure.dataset.artwork = concept.id;
  figure.dataset.slot = concept.title;
  figure.append(artworkImage(concept,large));
  return figure;
}
function makeLeaves(concept) {
  const leaves = element('div','reader-leaves');
  leaves.id = 'reader-leaves';
  leaves.hidden = true;
  leaves.setAttribute('aria-hidden','true');
  for (const side of ['left','right']) {
    const leaf = element('div',`art-leaf ${side}`);
    leaf.append(artworkImage(concept,true,true));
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
  stage.scrollTop = expanded ? leaves.getBoundingClientRect().top - stage.getBoundingClientRect().top + stage.scrollTop - 16 : 0;
}
function fitArtwork() {
  if (!dialog.open) return;
  stage.style.removeProperty('--art-fit-width');
  if (mobileReader.matches) return;
  const dialogStyle = getComputedStyle(dialog);
  const stageStyle = getComputedStyle(stage);
  const furniture = [...dialog.children].filter(child => child !== stage).reduce((sum,child) => sum + child.getBoundingClientRect().height,0);
  const border = parseFloat(dialogStyle.borderTopWidth) + parseFloat(dialogStyle.borderBottomWidth);
  const padding = parseFloat(stageStyle.paddingTop) + parseFloat(stageStyle.paddingBottom);
  const available = Math.max(1,parseFloat(dialogStyle.maxHeight) - furniture - border - padding - 2);
  stage.style.setProperty('--art-fit-width',`${available * 1.5}px`);
}
function makeCard(concept, index) {
  const card = element('article','concept-card');
  card.dataset.concept = concept.id;
  card.dataset.family = concept.family;
  card.style.setProperty('--stage',concept.cover);
  const top = element('header','card-top');
  const title = element('div');
  const family = families.find(item => item.id === concept.family);
  title.append(element('p','eyebrow',`${String(index+1).padStart(2,'0')} / ${family.title}`),element('h2',null,concept.title));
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
document.querySelector('.filter-panel').hidden = false;
filters.addEventListener('click',event => {
  const selected = event.target.closest('[data-filter]');
  if (!selected) return;
  const family = selected.dataset.filter;
  filters.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed',String(button === selected)));
  grid.querySelectorAll('.concept-card').forEach(card => {card.hidden = family !== 'all' && card.dataset.family !== family;});
  resultCount.textContent = family === 'all' ? '30 альбомов' : '5 альбомов';
});
function updateAddress(id) {
  const url = new URL(location.href);
  if (id) url.searchParams.set('album',id);
  else url.searchParams.delete('album');
  history.replaceState(null,'',url);
}
function renderReader() {
  const concept = concepts[currentIndex];
  const activeControl = dialog.querySelector('.reader-controls button:focus');
  palette(dialog,concept);
  dialog.style.setProperty('--cover-ink',coverInk(concept.cover));
  dialog.style.setProperty('--reader-ground',concept.left);
  document.querySelector('#reader-title').textContent = concept.title;
  document.querySelector('#reader-family').textContent = families.find(family => family.id === concept.family).title;
  document.querySelector('#reader-note').textContent = concept.note;
  document.querySelector('#concept-position').textContent = `${currentIndex+1} из ${concepts.length}`;
  document.querySelector('[data-prev-concept]').disabled = currentIndex === 0;
  document.querySelector('[data-next-concept]').disabled = currentIndex === concepts.length-1;
  if (activeControl?.disabled) dialog.querySelector('.reader-controls button:not(:disabled)').focus({preventScroll:true});
  stage.replaceChildren(makeArtwork(concept,true),makeLeaves(concept));
  setZoom(false);
  fitArtwork();
  const link = new URL(location.href);
  link.searchParams.set('album',concept.id);
  document.querySelector('#album-permalink').href = link.href;
  updateAddress(concept.id);
}
function coverInk(hex) {
  const rgb = hex.replace('#','').match(/../g).map(value => parseInt(value,16)/255).map(value => value <= .04045 ? value/12.92 : ((value+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722 > .36 ? '#493c29' : '#fff3d9';
}
function openConcept(id,source) {
  const index = concepts.findIndex(concept => concept.id === id);
  if (index === -1) return;
  opener = source;
  currentIndex = index;
  renderReader();
  if (!dialog.open) dialog.showModal();
  document.body.classList.add('reader-open');
  fitArtwork();
  document.querySelector('[data-close-reader]').focus();
}
function step(direction) {
  const next = currentIndex + direction;
  if (next < 0 || next >= concepts.length) return;
  currentIndex = next;
  renderReader();
}
grid.addEventListener('click',event => {
  const button = event.target.closest('[data-open-concept]');
  if (button) openConcept(button.dataset.openConcept,button);
});
document.querySelector('[data-close-reader]').addEventListener('click',() => dialog.close());
document.querySelector('[data-prev-concept]').addEventListener('click',() => step(-1));
document.querySelector('[data-next-concept]').addEventListener('click',() => step(1));
dialog.addEventListener('keydown',event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  }
});
zoomButton.addEventListener('click',() => setZoom(zoomButton.getAttribute('aria-expanded') !== 'true'));
mobileReader.addEventListener('change',event => {
  if (!event.matches) setZoom(false);
  fitArtwork();
});
addEventListener('resize',fitArtwork);
document.fonts.ready.then(fitArtwork);
dialog.addEventListener('close',() => {
  setZoom(false);
  document.body.classList.remove('reader-open');
  updateAddress(null);
  opener?.focus({preventScroll:true});
});
const selectedId = new URL(location.href).searchParams.get('album');
if (selectedId) openConcept(selectedId,document.querySelector(`[data-open-concept="${CSS.escape(selectedId)}"]`));
