import { albums } from './albums.js';
import { setupAlbumMoments } from './hero-moments.js';

const menuButton = document.querySelector('#menu-toggle');
const navigation = document.querySelector('#site-navigation');
const heroImage = document.querySelector('#hero-book-art');
const heroLayers = document.querySelector('#hero-book-layers');
const themeButtons = [...document.querySelectorAll('[data-choose-theme]')];
let currentTheme = 'sunny';
let albumMoments;

function closeMenu() {
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.textContent = 'Меню';
  navigation.classList.remove('is-open');
}
menuButton.addEventListener('click', () => {
  const open = menuButton.getAttribute('aria-expanded') !== 'true';
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.textContent = open ? 'Закрыть' : 'Меню';
  navigation.classList.toggle('is-open', open);
});
navigation.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menuButton.focus();
  }
});

const sectionLinks = [...navigation.querySelectorAll('a[href^="#"]')].map(link => ({ link, section: document.getElementById(link.hash.slice(1)) }));
const header = document.querySelector('.site-header');
let navigationFrame = 0;
function updateCurrentSection() {
  navigationFrame = 0;
  const line = Math.max(header.getBoundingClientRect().bottom, parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + 1;
  const current = sectionLinks.find(item => {
    const bounds = item.section.getBoundingClientRect();
    return bounds.top <= line && bounds.bottom > line;
  });
  sectionLinks.forEach(item => {
    if (item === current) item.link.setAttribute('aria-current', 'location');
    else item.link.removeAttribute('aria-current');
  });
}
function scheduleCurrentSection() {
  if (!navigationFrame) navigationFrame = requestAnimationFrame(updateCurrentSection);
}
addEventListener('scroll', scheduleCurrentSection, { passive: true });
addEventListener('resize', scheduleCurrentSection);
addEventListener('hashchange', scheduleCurrentSection);

function setTheme(key, { syncField = true } = {}) {
  const album = albums[key];
  if (!album) return;
  currentTheme = key;
  document.documentElement.dataset.albumTheme = key;
  themeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.chooseTheme === key)));
  const heroArt = key === 'night' ? { image: 'assets/hero/night-clean.webp', thumbnail: 'assets/hero/night-clean-small.webp' } : album.pages[0];
  heroImage.srcset = `${heroArt.thumbnail} 600w, ${heroArt.image} 1440w`;
  heroImage.src = heroArt.image;
  heroLayers.toggleAttribute('hidden', key !== 'night');
  heroImage.alt = album.pages[0].alt;
  document.querySelector('[data-theme-family]').textContent = album.family;
  document.querySelector('[data-theme-note]').textContent = album.note;
  if (syncField && kindField.value !== key) {
    kindField.value = key;
    clearPreparedNote();
  }
  albumMoments?.refreshTheme();
}
themeButtons.forEach(button => button.addEventListener('click', () => setTheme(button.dataset.chooseTheme)));

const reader = document.querySelector('#album-reader');
const stage = document.querySelector('#reader-stage');
const pageNavigation = document.querySelector('.reader-pages');
const previous = document.querySelector('[data-reader-prev]');
const next = document.querySelector('[data-reader-next]');
const closeReader = document.querySelector('[data-reader-close]');
const zoomButton = document.querySelector('#reader-zoom-toggle');
let currentAlbum = 'sunny';
let currentPage = 0;
let readerOpener;
let previousBodyOverflow = '';
let turnTimer;

function makeImage(page, { small = false, decorative = false } = {}) {
  const image = document.createElement('img');
  image.src = small ? page.thumbnail : page.image;
  image.alt = decorative ? '' : page.alt;
  image.width = small ? 600 : page.width;
  image.height = small ? 400 : page.height;
  image.decoding = 'async';
  if (decorative) image.setAttribute('aria-hidden', 'true');
  return image;
}

function renderPage(index, { animate = true } = {}) {
  const album = albums[currentAlbum];
  if (index < 0 || index >= album.pages.length) return;
  const direction = index >= currentPage ? 'next' : 'prev';
  const activeControl = document.activeElement;
  currentPage = index;
  const page = album.pages[index];
  const article = document.createElement('article');
  article.className = 'album-page';
  article.dataset.pageId = page.id;
  article.setAttribute('aria-labelledby', 'reader-page-title');
  const art = document.createElement('figure');
  art.className = 'book-art';
  art.dataset.slot = `${album.title}: страница ${index + 1}`;
  const image = makeImage(page);
  image.className = 'page-art';
  image.fetchPriority = 'high';
  art.append(image);
  const story = document.createElement('div');
  story.className = 'page-story';
  const kicker = document.createElement('p');
  kicker.className = 'page-kicker';
  kicker.textContent = page.kicker;
  const title = document.createElement('h3');
  title.id = 'reader-page-title';
  title.className = 'page-accessible-title';
  title.textContent = page.title;
  const summary = document.createElement('p');
  summary.className = 'page-summary';
  summary.textContent = page.summary;
  story.append(kicker, title, summary);
  const leaves = document.createElement('div');
  leaves.id = 'reader-leaves';
  leaves.className = 'book-mobile-leaves';
  leaves.hidden = true;
  leaves.setAttribute('aria-hidden', 'true');
  for (const side of ['left', 'right']) {
    const leaf = document.createElement('div');
    leaf.className = `book-leaf book-leaf--${side}`;
    leaf.append(makeImage(page, { decorative: true }));
    leaves.append(leaf);
  }
  article.append(art, story, leaves);
  stage.replaceChildren(article);
  stage.scrollTop = 0;
  zoomButton.setAttribute('aria-expanded', 'false');
  zoomButton.textContent = 'Читать крупнее';
  document.querySelector('#reader-counter').textContent = `Страница ${index + 1} из ${album.pages.length}`;
  previous.disabled = index === 0;
  next.disabled = index === album.pages.length - 1;
  pageNavigation.querySelectorAll('button').forEach(button => {
    if (Number(button.dataset.pageIndex) === index) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  clearTimeout(turnTimer);
  if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    reader.dataset.turn = direction;
    turnTimer = setTimeout(() => reader.removeAttribute('data-turn'), 400);
  } else reader.removeAttribute('data-turn');
  if (activeControl === next && next.disabled) previous.focus({ preventScroll: true });
  else if (activeControl === previous && previous.disabled) next.focus({ preventScroll: true });
  const following = album.pages[index + 1];
  if (following) {
    const preload = new Image();
    preload.src = following.image;
  }
}

function openAlbum(key, opener) {
  if (!albums[key]) return;
  closeMenu();
  setTheme(key);
  currentAlbum = key;
  readerOpener = opener;
  reader.dataset.albumTheme = key;
  document.querySelector('#reader-title').textContent = albums[key].title;
  reader.querySelector('.reader-eyebrow').textContent = `${albums[key].family} · 5 страниц`;
  const buttons = albums[key].pages.map((page, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.pageIndex = index;
    button.setAttribute('aria-label', `Страница ${index + 1}. ${page.title}`);
    button.append(makeImage(page, { small: true, decorative: true }));
    const number = document.createElement('span');
    number.textContent = String(index + 1).padStart(2, '0');
    button.append(number);
    button.addEventListener('click', () => renderPage(index));
    return button;
  });
  pageNavigation.replaceChildren(...buttons);
  renderPage(0, { animate: false });
  if (!reader.open) {
    albumMoments?.stopAll();
    previousBodyOverflow = document.body.style.overflow;
    reader.showModal();
    document.body.style.overflow = 'hidden';
  }
  closeReader.focus();
}

document.querySelector('[data-open-current]').addEventListener('click', event => openAlbum(currentTheme, event.currentTarget));
document.querySelectorAll('[data-open-album]').forEach(button => button.addEventListener('click', () => openAlbum(button.dataset.openAlbum, button)));
previous.addEventListener('click', () => renderPage(currentPage - 1));
next.addEventListener('click', () => renderPage(currentPage + 1));
closeReader.addEventListener('click', () => reader.close());
reader.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'Tab') {
    const controls = [...reader.querySelectorAll('button:not(:disabled)')].filter(button => button.getClientRects().length);
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    return;
  }
  const target = { ArrowRight: currentPage + 1, ArrowLeft: currentPage - 1, Home: 0, End: albums[currentAlbum].pages.length - 1 }[event.key];
  if (target !== undefined) { event.preventDefault(); renderPage(target); }
});
zoomButton.addEventListener('click', () => {
  const leaves = document.querySelector('#reader-leaves');
  if (!leaves) return;
  const expanded = zoomButton.getAttribute('aria-expanded') !== 'true';
  zoomButton.setAttribute('aria-expanded', String(expanded));
  zoomButton.textContent = expanded ? 'Показать целиком' : 'Читать крупнее';
  leaves.hidden = !expanded;
  stage.scrollTop = expanded ? leaves.getBoundingClientRect().top - stage.getBoundingClientRect().top + stage.scrollTop - 12 : 0;
});
reader.addEventListener('click', event => {
  if (event.target !== reader) return;
  const bounds = reader.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) reader.close();
});
reader.addEventListener('close', () => {
  clearTimeout(turnTimer);
  reader.removeAttribute('data-turn');
  document.body.style.overflow = previousBodyOverflow;
  readerOpener?.focus({ preventScroll: true });
});

const brief = document.querySelector('#album-brief');
const kindField = document.querySelector('#album-kind');
const noteField = document.querySelector('#album-note');
const briefError = document.querySelector('#brief-error');
const briefResult = document.querySelector('#brief-result');
const briefText = document.querySelector('#brief-result-text');
let preparedNote = '';
function clearPreparedNote() {
  briefResult.hidden = true;
  preparedNote = '';
  briefError.textContent = '';
  noteField.removeAttribute('aria-invalid');
}
brief.addEventListener('submit', event => {
  event.preventDefault();
  const note = noteField.value.trim();
  if (!note || note.length > 600) {
    briefError.textContent = note ? 'Сократите заметку до 600 символов.' : 'Напишите, какой момент или историю хочется сохранить.';
    noteField.setAttribute('aria-invalid', 'true');
    briefResult.hidden = true;
    preparedNote = '';
    noteField.focus();
    return;
  }
  briefError.textContent = '';
  noteField.removeAttribute('aria-invalid');
  preparedNote = `Идея моего альбома\n${kindField.options[kindField.selectedIndex].text}\n\n${note}`;
  briefText.textContent = preparedNote;
  briefResult.hidden = false;
});
brief.addEventListener('input', clearPreparedNote);
kindField.addEventListener('change', () => { setTheme(kindField.value, { syncField: false }); clearPreparedNote(); });
document.querySelector('[data-download-brief]').addEventListener('click', () => {
  if (!preparedNote) return;
  const url = URL.createObjectURL(new Blob([preparedNote], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'idea-alboma.txt';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
document.querySelector('#slots-toggle').addEventListener('click', event => {
  const visible = document.body.classList.toggle('show-slots');
  event.currentTarget.setAttribute('aria-pressed', String(visible));
});

setTheme('sunny');
scheduleCurrentSection();

albumMoments = setupAlbumMoments();
