import { families, concepts } from './concepts.js';

const photoNames = {
  'first-steps':'Малыш делает шаги между сидящими на полу взрослыми',
  'family-album':'Две женщины разного возраста рассматривают раскрытый фотоальбом дома',
  generations:'Четыре человека разного возраста позируют у входа в деревянный дом',
  'summer-table':'Деревянный садовый стол со стульями среди зелени возле дома',
  train:'Женщина и ребёнок сидят у столика возле окна в вагоне поезда',
  seaside:'Мужчина и женщина стоят рядом на морском берегу',
  courtyard:'Двор с деревьями, дорожкой, лавочкой и входом в жилой дом',
  wedding:'Чёрно-белый свадебный снимок четырёх взрослых',
  grandfather:'Пожилой мужчина читает раскрытую книгу двум детям на диване',
  'recipe-cooking':'Две женщины разного возраста на кухне у стола с тестом и посудой',
  'recipe-grandmother':'Пожилая женщина сидит у кухонного стола возле окна',
  'recipe-hands':'Крупный план рук над тестом на посыпанном мукой столе',
  'recipe-tea':'Две женщины смотрят в планшет за столом с чашками и выпечкой'
};
const slot = (page,x,y,w,h,rotation=0,frame='tape',shape='rect') => ({page,x,y,w,h,rotation,frame,shape});
const layouts = {
  portrait:{title:[9,6,82,18],note:[0,10,87,49,10],slots:[slot(0,8,27,82,58),slot(1,11,10,76,39,-2),slot(1,15,59,68,29,3),slot(0,65,71,27,24,5),slot(1,65,39,27,22,-4)]},
  gallery:{title:[8,6,84,16],note:[0,12,74,63,19],slots:[slot(0,8,26,82,42,0,'corners'),slot(1,10,8,80,37,2,'corners'),slot(1,12,56,38,31,-3,'corners'),slot(1,57,59,32,28,4,'corners'),slot(0,65,72,27,22,-4,'corners')]},
  pocket:{title:[9,6,82,18],note:[0,9,82,75,12],slots:[slot(0,9,28,79,51,-2),slot(1,12,10,76,35,-3),slot(1,52,53,38,29,3),slot(1,9,53,37,29,-3),slot(0,63,69,29,24,5)]},
  editorial:{title:[8,6,84,16],note:[0,10,77,48,16],slots:[slot(0,8,25,84,45,0,'bare'),slot(1,8,8,84,44,0,'bare'),slot(1,8,63,39,26,0,'corners'),slot(1,55,63,37,26,0,'corners'),slot(0,64,76,27,19,0,'corners')]},
  window:{title:[10,5,80,17],note:[0,8,87,53,10],slots:[slot(0,12,26,76,60,0,'stitched','arch'),slot(1,14,12,72,39,0,'stitched','arch'),slot(1,13,63,35,27,0,'corners','arch'),slot(1,56,63,32,27,0,'corners','arch'),slot(0,68,73,24,20,3)]},
  quilt:{title:[9,6,80,18],note:[0,9,86,50,11],slots:[slot(0,12,28,76,55,-2,'stitched','soft'),slot(1,14,12,68,35,2,'stitched','soft'),slot(1,15,59,69,29,-3,'stitched','soft'),slot(0,65,71,27,23,5),slot(1,65,38,26,24,-4)]},
  botanical:{title:[10,6,80,18],note:[0,10,86,50,11],slots:[slot(0,15,28,70,55,-2,'deckle'),slot(1,13,12,71,38,3,'deckle'),slot(1,19,62,64,25,-2,'deckle'),slot(0,66,74,25,20,4,'deckle'),slot(1,66,42,25,23,-5,'deckle')]},
  postcard:{title:[10,6,80,17],note:[0,9,82,52,13],slots:[slot(0,11,28,77,48,-3),slot(1,13,13,74,39,4),slot(1,15,65,69,22,-2),slot(0,63,73,28,21,6),slot(1,65,43,26,22,-5)]},
  panorama:{title:[8,5,84,15],note:[0,10,76,46,18],slots:[slot(0,6,24,88,43,0,'bare'),slot(1,6,13,88,42,0,'bare'),slot(1,10,67,35,23,-3,'corners'),slot(1,55,67,35,23,3,'corners'),slot(0,64,77,27,18,0,'corners')]},
  recipe:{title:[9,5,82,18],note:[0,9,83,58,12],slots:[slot(0,11,28,74,51,-3,'deckle'),slot(1,12,9,76,43,2,'deckle'),slot(1,12,65,34,25,-4),slot(1,54,65,34,25,3),slot(0,67,74,25,20,5)]},
  constellation:{title:[9,6,81,18],note:[0,10,85,49,12],slots:[slot(0,9,28,80,53,-2,'bare','arch'),slot(1,12,11,69,36,-5),slot(1,13,61,66,27,4),slot(0,63,72,28,23,4),slot(1,67,42,24,23,-4)]},
  celebration:{title:[10,6,80,18],note:[0,9,84,48,12],slots:[slot(0,11,28,78,53,-2,'deckle'),slot(1,21,9,58,40,0,'corners','round'),slot(1,10,66,36,24,-4),slot(1,54,66,36,24,4),slot(0,64,75,27,20,4)]}
};
const grid = document.querySelector('#concept-grid');
const filters = document.querySelector('.family-filters');
const dialog = document.querySelector('#concept-reader');
const stage = document.querySelector('#reader-stage');
const resultCount = document.querySelector('#result-count');
let currentIndex = 0;
let opener;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function place(node, [x,y,w,h]) {
  Object.assign(node.style,{left:`${x}%`,top:`${y}%`,width:`${w}%`,height:`${h}%`});
}
function palette(node, concept) {
  for (const [name,value] of Object.entries({cover:concept.cover,ink:concept.ink,accent:concept.accent,thread:concept.thread})) node.style.setProperty(`--book-${name}`,value);
  node.style.setProperty('--page-left',concept.left);
  node.style.setProperty('--page-right',concept.right);
  node.style.setProperty('--patch-color',concept.right);
}
function makeBook(concept, large = false) {
  const book = element('div','album-book');
  book.dataset.layout = concept.layout;
  book.dataset.material = concept.material;
  book.dataset.tone = concept.photoTone || 'color';
  book.dataset.slot = `Разворот: ${concept.title}`;
  palette(book,concept);
  const leaves = [0,1].map((side) => {
    const leaf = element('div','page-leaf');
    leaf.dataset.side = side === 0 ? 'left' : 'right';
    leaf.append(element('span','page-number',side === 0 ? '1' : '2'));
    book.append(leaf);
    return leaf;
  });
  const layout = layouts[concept.layout];
  if (layout.slots.slice(1,concept.photos.length).some(spec => spec.page === 0)) book.classList.add('has-left-inset');
  const heading = element('h3','page-heading',concept.title);
  place(heading,layout.title);
  leaves[0].append(heading);
  const [noteSide,...noteBounds] = layout.note;
  const note = element('div','page-note');
  note.append(element('span','note-label',concept.kicker));
  place(note,noteBounds);
  leaves[noteSide].append(note);
  if (concept.layout === 'quilt') leaves[1].append(element('div','material-patch'));
  if (concept.layout === 'pocket') leaves[1].append(element('div','pocket-piece'));
  if (concept.layout === 'celebration') leaves[1].append(element('div','paper-rosette'));
  if (concept.layout === 'constellation') leaves[1].append(element('div','thread-line'));
  if (concept.layout === 'postcard') leaves[0].append(element('div','postage-mark'));
  concept.photos.forEach((photo,index) => {
    const spec = layout.slots[index];
    const holder = element('div','photo-slot');
    holder.dataset.frame = spec.frame;
    holder.dataset.shape = spec.shape;
    holder.dataset.photo = photo.id;
    holder.dataset.index = index;
    holder.style.setProperty('--rotation',`${spec.rotation}deg`);
    holder.style.setProperty('--photo-position',photo.position || '50% 40%');
    place(holder,[spec.x,spec.y,spec.w,spec.h]);
    const figure = element('figure','album-photo');
    const img = element('img');
    img.src = `../assets/images/${photo.id}${large ? '' : '-small'}.webp`;
    img.alt = photoNames[photo.id];
    img.loading = large ? 'eager' : 'lazy';
    img.decoding = 'async';
    figure.append(img,element('figcaption','photo-caption',photo.caption));
    holder.append(figure);
    leaves[spec.page].append(holder);
  });
  concept.decor.forEach(decor => {
    const img = element('img','book-decor');
    img.src = `../../../assets/album-sprites/png/${decor.pack}/${decor.id}.png`;
    img.alt = '';
    img.setAttribute('aria-hidden','true');
    img.dataset.placement = decor.placement;
    img.loading = large ? 'eager' : 'lazy';
    img.decoding = 'async';
    book.append(img);
  });
  return book;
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
  mat.append(makeBook(concept));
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
  if (activeControl?.disabled) {
    const enabledControl = dialog.querySelector('.reader-controls button:not(:disabled)');
    enabledControl.focus({preventScroll:true});
  }
  stage.replaceChildren(makeBook(concept,true));
  stage.scrollTop = 0;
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
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  }
});
dialog.addEventListener('close',() => {
  document.body.classList.remove('reader-open');
  updateAddress(null);
  opener?.focus({preventScroll:true});
});
const selectedId = new URL(location.href).searchParams.get('album');
if (selectedId) openConcept(selectedId,document.querySelector(`[data-open-concept="${CSS.escape(selectedId)}"]`));
