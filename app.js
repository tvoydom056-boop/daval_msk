import { WORLDS, CRAFT_ACCENTS, STYLE_POSTERS, OTHER_OCCASIONS_TEASER, PLANS } from './data.js';
import { applyBookGeometry, runArtBookTurn } from './book-turn.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const stage = $('#stage');
const pillsBox = $('#world-pills');
const modal = $('#poster-modal');
const lightbox = $('#photo-lightbox');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const isPreviewShot = new URLSearchParams(location.search).get('preview') === '1';
const lazyAttr = isPreviewShot ? '' : ' loading="lazy"';

let activeWorldId = WORLDS[0].id;
let spreadIndex = 0;
let activeTurn = null;
let activeCatalogTab = 'winter';
let selectedAccentId = CRAFT_ACCENTS[0].id;
let lastPosterTrigger = null;
let lastLightboxTrigger = null;
let touchStartX = 0;
let touchStartY = 0;

const formDraft = { name: '', contact: '', occasion: 'Новый год', plan: 'story', date: '', about: '' };

const mediaUrl = p => `./media/${p}`;
const spriteUrl = name => name.endsWith('.svg') ? `./media/sprites/${name}` : `./media/sprites/${name}.webp`;
const getAccent = () => CRAFT_ACCENTS.find(a => a.id === selectedAccentId) || CRAFT_ACCENTS[0];

function tornSvg(cls) {
  return `<svg class="torn-divider ${cls}" viewBox="0 0 1440 28" preserveAspectRatio="none" aria-hidden="true"><path d="M0,14 L36,6 L74,17 L116,8 L164,19 L212,7 L260,16 L312,9 L364,19 L418,7 L474,17 L530,8 L586,18 L642,6 L700,17 L758,8 L814,19 L872,7 L930,17 L988,8 L1046,18 L1102,7 L1160,17 L1218,8 L1276,18 L1334,7 L1390,16 L1440,10 L1440,28 L0,28 Z"/></svg>`;
}

function waveformBars() {
  const heights = [24, 54, 36, 82, 48, 96, 62, 40, 88, 52, 92, 44, 74, 34, 68, 30, 60, 84, 46, 28, 64, 38];
  return `<div class="waveform" aria-hidden="true">${heights.map(h => `<span style="height:${h}%"></span>`).join('')}</div>`;
}

function renderWorldPills() {
  const winterWorlds = WORLDS.filter(w => w.isWinter);
  const current = WORLDS.find(w => w.id === activeWorldId);
  const visible = current && !current.isWinter ? [...winterWorlds, current] : winterWorlds;
  pillsBox.innerHTML = visible.map(w => `
    <button type="button" role="tab" class="world-pill${w.id === activeWorldId ? ' is-active' : ''}" data-world-pick="${esc(w.id)}" aria-selected="${w.id === activeWorldId ? 'true' : 'false'}">${esc(w.tab)}</button>
  `).join('');
}

function photoAttrs(img, title, sub, kicker) {
  return `data-zoom-img="${esc(img)}" data-zoom-title="${esc(title)}" data-zoom-sub="${esc(sub || '')}" data-zoom-kicker="${esc(kicker || 'Кадр из альбома')}"`;
}

function renderSpreadSlide(sp, idx) {
  const activeCls = idx === 0 ? ' is-active' : '';
  const ariaHidden = idx === 0 ? 'false' : 'true';
  const paper = esc(sp.paper || 'cream');

  if (sp.type === 'asymmetric') {
    const f = sp.feature;
    const [p0, p1] = sp.pair;
    return `<div class="book-slide${activeCls}" data-slide="${idx}" data-paper="${paper}" aria-hidden="${ariaHidden}">
      <div class="spread-pages">
        <div class="page-half page-left" data-paper="${paper}">
          <div class="s1-left-stack">
            <div>
              <p class="spread-kicker">${esc(sp.kicker)}</p>
              <h3 class="spread-title">${esc(sp.title)}</h3>
              <p class="spread-lead">${esc(sp.leadNote)}</p>
            </div>
            <button type="button" class="album-photo-btn s1-feature-card" ${photoAttrs(f.img, f.title, f.sub, sp.kicker)} data-slot="Разворот ${idx + 1}: главный кадр">
              <img class="s1-tape" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
              <div class="photo-img-box"><img src="${mediaUrl(f.img)}" alt="${esc(f.title)}" decoding="async"></div>
              <div class="kraft-cap"><strong>${esc(f.title)}</strong><span>${esc(f.sub)}</span></div>
            </button>
          </div>
        </div>
        <div class="page-half page-right" data-paper="${paper}">
          <div class="s1-right-stack">
            <button type="button" class="album-photo-btn s1-pair-top" ${photoAttrs(p0.img, p0.title, p0.sub, sp.kicker)} data-slot="Разворот ${idx + 1}: верхний кадр">
              <img class="s1-tape" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
              <div class="photo-img-box"><img src="${mediaUrl(p0.img)}" alt="${esc(p0.title)}" decoding="async"></div>
              <div class="kraft-cap"><strong>${esc(p0.title)}</strong><span>${esc(p0.sub)}</span></div>
            </button>
            <button type="button" class="album-photo-btn s1-pair-bottom" ${photoAttrs(p1.img, p1.title, p1.sub, sp.kicker)} data-slot="Разворот ${idx + 1}: нижний кадр">
              <img class="ed-corner ed-corner-tl" src="${spriteUrl('corner')}" alt="" aria-hidden="true">
              <img class="ed-corner ed-corner-br" src="${spriteUrl('corner')}" alt="" aria-hidden="true">
              <div class="photo-img-box"><img src="${mediaUrl(p1.img)}" alt="${esc(p1.title)}" decoding="async"></div>
              <div class="kraft-cap"><strong>${esc(p1.title)}</strong><span>${esc(p1.sub)}</span></div>
            </button>
          </div>
        </div>
      </div>
    </div>`;
  }

  if (sp.type === 'editorial') {
    return `<div class="book-slide${activeCls}" data-slide="${idx}" data-paper="${paper}" aria-hidden="${ariaHidden}">
      <div class="spread-pages">
        <div class="page-half page-left" data-paper="${paper}">
          <button type="button" class="album-photo-btn s2-photo-card" ${photoAttrs(sp.photo, sp.title, sp.photoDate, sp.kicker)} data-slot="Разворот ${idx + 1}: портрет">
            <img class="ed-corner ed-corner-tl" src="${spriteUrl('corner')}" alt="" aria-hidden="true">
            <img class="ed-corner ed-corner-tr" src="${spriteUrl('corner')}" alt="" aria-hidden="true">
            <img class="ed-corner ed-corner-bl" src="${spriteUrl('corner')}" alt="" aria-hidden="true">
            <img class="ed-corner ed-corner-br" src="${spriteUrl('corner')}" alt="" aria-hidden="true">
            <div class="photo-img-box"><img src="${mediaUrl(sp.photo)}" alt="${esc(sp.title)}" decoding="async"></div>
            <p class="s2-date-cap">${esc(sp.photoDate)}</p>
          </button>
        </div>
        <div class="page-half page-right" data-paper="${paper}">
          <div class="s2-right-stack">
            <div>
              <p class="spread-kicker">${esc(sp.kicker)}</p>
              <h3 class="spread-title">${esc(sp.title)}</h3>
              <p class="spread-lead">${esc(sp.text)}</p>
            </div>
            <div class="s2-bottom-row">
              <button type="button" class="vellum-card" data-vellum-toggle aria-expanded="false">
                <img class="vellum-clip" src="${spriteUrl('paperclip')}" alt="" aria-hidden="true">
                <span class="vellum-label">${esc(sp.vellumTitle)}</span>
                <span class="vellum-secret">${esc(sp.note)}</span>
                <span class="vellum-hint">${esc(sp.vellumHint)}</span>
              </button>
              <button type="button" class="album-photo-btn ed-mini-btn" ${photoAttrs(sp.mini, sp.miniCaption, sp.kicker, sp.kicker)} data-slot="Разворот ${idx + 1}: мини-снимок">
                <div class="photo-img-box"><img src="${mediaUrl(sp.mini)}" alt="${esc(sp.miniCaption)}" decoding="async"></div>
                <span>${esc(sp.miniCaption)}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>`;
  }

  if (sp.type === 'cinema') {
    const m = sp.mainPhoto;
    return `<div class="book-slide${activeCls}" data-slide="${idx}" data-paper="${paper}" aria-hidden="${ariaHidden}">
      <div class="spread-pages">
        <div class="page-half page-left" data-paper="${paper}">
          <div class="s3-left-stack">
            <p class="spread-kicker">${esc(sp.kicker)}</p>
            <div class="velvet-kraft-banner"><h3>${esc(sp.title)}</h3></div>
            <p class="spread-lead">${esc(sp.text)}</p>
            <button type="button" class="album-photo-btn velvet-main-card" ${photoAttrs(m.img, m.title, m.sub, sp.kicker)} data-slot="Разворот ${idx + 1}: кадр на бархате">
              <div class="photo-img-box"><img src="${mediaUrl(m.img)}" alt="${esc(m.title)}" decoding="async"></div>
              <div class="kraft-cap"><strong>${esc(m.title)}</strong><span>${esc(m.sub)}</span></div>
            </button>
          </div>
        </div>
        <div class="page-half page-right" data-paper="${paper}">
          <div class="cinema-stage">
            <div class="cinema-amber-glow" aria-hidden="true"></div>
            <div class="filmstrip-track" data-slot="Разворот ${idx + 1}: 35-мм фотоплёнка">
              <img class="s1-tape" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
              <span class="film-top-label">${esc(sp.filmLabel)}</span>
              ${sp.filmFrames.map(fr => `<button type="button" class="album-photo-btn film-frame-btn" ${photoAttrs(fr.img, fr.title, fr.sub, sp.filmLabel)}>
                <div class="photo-img-box"><img src="${mediaUrl(fr.img)}" alt="${esc(fr.title)}" decoding="async"></div>
                <span class="film-frame-cap">${esc(fr.title)}</span>
              </button>`).join('')}
            </div>
          </div>
        </div>
      </div>
    </div>`;
  }

  // Spread 4: letter-spread (archival parchment with interactive pull-out wish envelope)
  const mp = sp.morningPhoto;
  return `<div class="book-slide${activeCls}" data-slide="${idx}" data-paper="${paper}" aria-hidden="${ariaHidden}">
    <div class="spread-pages">
      <div class="page-half page-left" data-paper="${paper}">
        <div class="s4-left-stack">
          <div>
            <p class="spread-kicker">${esc(sp.kicker)}</p>
            <h3 class="spread-title">${esc(sp.title)}</h3>
          </div>
          <div class="spread-mini-env" data-mini-env>
            <div class="mini-wish-card">
              <p class="mini-wish-text">${esc(sp.wishCard)}</p>
              <p class="mini-wish-sign">${esc(sp.wishSign)}</p>
              <a href="#order" class="mini-wish-cta">Сделать такой же из ваших фото</a>
            </div>
            <button type="button" class="mini-env-pocket" data-mini-env-toggle aria-expanded="false">
              <img class="mini-env-seal" src="${spriteUrl('wax-seal')}" alt="" aria-hidden="true">
              <strong>${esc(sp.envelopeTitle)}</strong>
              <span>${esc(sp.envelopeHint)}</span>
            </button>
          </div>
        </div>
      </div>
      <div class="page-half page-right" data-paper="${paper}">
        <div class="s4-right-stack">
          <img class="s4-stamp" src="${spriteUrl('ny-postmark-2027.svg')}" alt="" aria-hidden="true">
          <button type="button" class="album-photo-btn s4-morning-card" ${photoAttrs(mp.img, mp.title, mp.sub, sp.kicker)} data-slot="Разворот ${idx + 1}: утренний кадр">
            <img class="s1-tape" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
            <div class="photo-img-box"><img src="${mediaUrl(mp.img)}" alt="${esc(mp.title)}" decoding="async"></div>
            <div class="kraft-cap"><strong>${esc(mp.title)}</strong><span>${esc(mp.sub)}</span></div>
          </button>
          <div class="s4-wishes-box">
            <h4>${esc(sp.wishesHeading)}</h4>
            <ul>${sp.wishes.map(item => `<li>${esc(item)}</li>`).join('')}</ul>
          </div>
        </div>
      </div>
    </div>
  </div>`;
}

function renderPosterCards(tab) {
  const list = tab === 'winter'
    ? STYLE_POSTERS.filter(p => p.group === 'winter')
    : tab === 'other'
      ? STYLE_POSTERS.filter(p => p.group === 'other')
      : STYLE_POSTERS;

  return list.map(p => `<button type="button" class="poster-btn" data-poster-open="${esc(p.id)}">
    <img class="poster-tape" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
    <div class="poster-thumb${p.aspect === 'landscape' ? ' is-landscape' : ''}" data-slot="Стиль: ${esc(p.title)}">
      <img src="${mediaUrl(p.img)}" alt="Стиль альбома: ${esc(p.title)}"${lazyAttr} decoding="async">
    </div>
    <div class="poster-info">
      <span class="poster-occ">${esc(p.occasion)}</span>
      <h3>${esc(p.title)}</h3>
      <p>${esc(p.mood)}</p>
      <span class="poster-open">Рассмотреть целиком</span>
    </div>
  </button>`).join('');
}

function updateCatalogGrid(tab) {
  activeCatalogTab = tab;
  const grid = $('#posters-grid');
  if (!grid) return;
  grid.classList.toggle('is-winter-featured', tab === 'winter');
  grid.innerHTML = renderPosterCards(tab);
  $$('[data-catalog-tab]', stage).forEach(btn => {
    const active = btn.dataset.catalogTab === tab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
}

function updateAccentEverywhere(accentId) {
  selectedAccentId = accentId;
  const acc = getAccent();
  $$('[data-accent-pick]', stage).forEach(btn => {
    const active = btn.dataset.accentPick === acc.id;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  const heroEmblem = $('#hero-accent-img');
  const postEmblem = $('#postcard-accent-img');
  if (heroEmblem) {
    heroEmblem.classList.add('is-swapping');
    setTimeout(() => {
      heroEmblem.src = spriteUrl(acc.sprite);
      heroEmblem.alt = acc.alt;
      heroEmblem.classList.remove('is-swapping');
    }, reducedMotion.matches ? 0 : 110);
  }
  if (postEmblem) {
    postEmblem.src = spriteUrl(acc.sprite);
    postEmblem.alt = acc.alt;
  }
  const activeLabel = $('#accent-active-label');
  if (activeLabel) activeLabel.textContent = acc.label;
}

function saveFormDraft() {
  const form = $('#order-form');
  if (!form) return;
  ['name', 'contact', 'occasion', 'plan', 'date', 'about'].forEach(k => {
    if (form.elements[k]) formDraft[k] = form.elements[k].value;
  });
}

function renderWorld(worldId) {
  if (activeTurn) { activeTurn.cancel(); activeTurn = null; }
  saveFormDraft();
  const w = WORLDS.find(x => x.id === worldId) || WORLDS[0];
  activeWorldId = w.id;
  spreadIndex = 0;

  document.body.dataset.world = w.id;
  const metaTheme = $('meta[name="theme-color"]');
  if (metaTheme) metaTheme.content = w.themeColor;
  renderWorldPills();

  const accent = getAccent();
  const hasArtBook = Boolean(w.artBook?.spreads?.length);
  const spreadList = hasArtBook ? w.artBook.spreads : w.spreads;
  const firstArt = hasArtBook ? w.artBook.spreads[0] : null;

  stage.innerHTML = `
    <section class="craft-hero" id="top">
      ${w.plaid ? '<div class="plaid-ribbon plaid-ribbon-top" aria-hidden="true"></div>' : ''}
      <div class="wrap hero-collage">
        <div class="torn-card-wrap">
          <div class="torn-hero-card">
            <p class="hero-stamp-line">${esc(w.stamp)}</p>
            <h1>${esc(w.titleLine1)}<br><span>${esc(w.titleLine2)}</span></h1>
            <p class="hero-hand-sub">${esc(w.handSub)}</p>
            <p class="hero-lead">${esc(w.lead)}</p>
            <div class="hero-cta-row">
              <a href="#album-spread" class="craft-btn">Листать ${spreadList.length} разворота</a>
              <a href="#order" class="craft-btn craft-btn-paper">Заказать к 31 декабря</a>
            </div>
            <p class="hero-price-meta">${w.heroMeta}</p>
          </div>
          <img class="hero-card-emblem" id="hero-accent-img" src="${spriteUrl(accent.sprite)}" alt="${esc(accent.alt)}" decoding="async">
        </div>

        <div class="hero-photo-stage">
          <img class="hero-kraft-scrap" src="${spriteUrl('ny-kraft-scrap')}" alt="" aria-hidden="true">
          <div class="hero-deckled-wrap">
            <img class="hero-tape-a" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
            <img class="hero-tape-b" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
            <div class="hero-deckled-frame" data-slot="Главное фото обложки: ${esc(w.tab)}">
              <img src="${mediaUrl(w.heroPhoto)}" alt="${esc(w.heroPhotoAlt)}" fetchpriority="high" decoding="async">
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="spread-section" id="album-spread" aria-label="Раскрытый разворот альбома">
      <div class="wrap">
        <div class="spread-top-note">
          <h2>Раскрытый альбом-разворот</h2>
          <span>${hasArtBook ? 'Листайте 4 живых разворота кнопками, стрелками клавиатуры или свайпом - обложка остаётся неподвижной' : `Листайте ${spreadList.length} разных разворота, нажмите на любой кадр для приближения и вытяните записку в финале`}</span>
        </div>
        ${hasArtBook ? `
          <div class="cloth-book is-art-book" id="cloth-book" tabindex="0">
            <figure class="art-book-figure" id="art-book-figure" data-slot="Раскрытый альбом: 4 разворота в единой обложке">
              <img class="art-book-shell" src="${mediaUrl(firstArt.img)}" width="1440" height="960" alt="" aria-hidden="true" decoding="async">
              <img class="art-book-page" id="art-book-page" src="${mediaUrl(firstArt.img)}" width="1440" height="960" alt="${esc(firstArt.title)}" decoding="async">
            </figure>
            <div class="art-reader-leaves" id="art-reader-leaves" hidden>
              <div class="art-leaf-crop is-left"><img id="art-leaf-left" src="${mediaUrl(firstArt.img)}" alt="Левая страница разворота"></div>
              <div class="art-leaf-crop is-right"><img id="art-leaf-right" src="${mediaUrl(firstArt.img)}" alt="Правая страница разворота"></div>
            </div>
          </div>
          <div class="art-book-meta" id="art-book-meta">
            <div class="art-book-meta-text">
              <p class="art-book-meta-kicker" id="art-meta-kicker">${esc(firstArt.kicker)}</p>
              <h3 id="art-meta-title">${esc(firstArt.title)}</h3>
              <p id="art-meta-note">${esc(firstArt.note)}</p>
            </div>
            <div class="art-book-actions">
              <button type="button" class="art-book-action-btn art-leaves-btn" id="art-leaves-toggle" aria-expanded="false">Читать по страницам</button>
              <button type="button" class="art-book-action-btn" id="art-book-zoom" data-zoom-img="${esc(firstArt.img)}" data-zoom-title="${esc(firstArt.title)}" data-zoom-sub="${esc(firstArt.note)}" data-zoom-kicker="${esc(firstArt.kicker)}">Увеличить разворот</button>
            </div>
          </div>
        ` : `
          <div class="cloth-book" id="cloth-book" tabindex="0">
            <div class="book-pages" id="book-pages">
              ${w.spreads.map((sp, i) => renderSpreadSlide(sp, i)).join('')}
            </div>
          </div>
        `}
        <div class="book-pager">
          <button type="button" class="craft-btn craft-btn-paper" id="book-prev">Назад</button>
          <div class="pager-tabs" role="tablist" aria-label="Развороты альбома">
            ${spreadList.map((sp, i) => `<button type="button" role="tab" class="pager-dot${i === 0 ? ' is-active' : ''}" data-go-spread="${i}" aria-selected="${i === 0 ? 'true' : 'false'}">${i + 1}<span> · ${esc(sp.label)}</span></button>`).join('')}
          </div>
          <span class="pager-status" id="pager-status" aria-live="polite">1 / ${spreadList.length}</span>
          <button type="button" class="craft-btn craft-btn-paper" id="book-next">Дальше</button>
        </div>
      </div>
    </section>

    <section class="strip-band" aria-label="Как собирается ваш альбом">
      <div class="wrap">
        <div class="strip-head">
          <p class="strip-kicker">${esc(w.stripHead?.kicker || 'Как собирается ваш альбом')}</p>
          <h2>${esc(w.stripHead?.title || 'Живые детали вместо шаблонов')}</h2>
        </div>
        <div class="strip-grid">
          ${w.strip.map((item, i) => `<figure class="strip-frame s${i}" data-slot="Кадр ленты ${i + 1}">
            <img class="strip-tape" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
            <div class="strip-photo-box">
              <img src="${mediaUrl(item.img)}" alt="${esc(item.label)}"${lazyAttr} decoding="async">
            </div>
            <figcaption>
              ${item.tag ? `<span class="strip-tag">${esc(item.tag)}</span>` : ''}
              <strong>${esc(item.label)}</strong>
              ${item.sub ? `<span>${esc(item.sub)}</span>` : ''}
            </figcaption>
          </figure>`).join('')}
        </div>
      </div>
    </section>

    <section class="pockets-section" id="pockets">
      ${tornSvg('torn-top')}
      <div class="wrap">
        <div class="pockets-head">
          <h2>${esc(w.pocketsTitle)}</h2>
          <p>${esc(w.pocketsSub)}</p>
        </div>

        <div class="pockets-layout">
          <div class="pockets-grid">
            ${w.pockets.map((p, i) => `<button type="button" class="pocket-card" data-pocket="${i}" aria-expanded="false">
              <div class="pocket-photo" data-slot="Кармашек ${i + 1}: ${esc(p.tag)}">
                <img class="pocket-clip" src="${spriteUrl('paperclip')}" alt="" aria-hidden="true">
                ${p.dateBadge ? `<span class="pocket-date">${esc(p.dateBadge)}</span>` : ''}
                <img src="${mediaUrl(p.img)}" alt="${esc(p.tag)}"${lazyAttr} decoding="async">
              </div>
              <div class="pocket-pouch">
                <span class="pocket-tag">${esc(p.tag)}</span>
                <span class="pocket-hint">Нажмите, чтобы вытянуть заметку</span>
                <div class="pocket-note-wrap">
                  <p class="pocket-note">${esc(p.note)}</p>
                </div>
              </div>
            </button>`).join('')}
          </div>

          <aside class="craft-receipt" aria-label="Чек тёплых мелочей">
            <img class="receipt-tape" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
            <img class="receipt-stamp" src="${spriteUrl('ny-postmark-2027.svg')}" alt="" aria-hidden="true">
            <div class="receipt-head"><strong>${esc(w.receipt.shop)}</strong><span>${esc(w.receipt.date)}</span></div>
            <ul class="receipt-list">
              ${w.receipt.rows.map(r => `<li><span>${esc(r.k)}</span><b>${esc(r.v)}</b></li>`).join('')}
            </ul>
            <div class="receipt-foot"><span>${esc(w.receipt.totalLabel)}</span><strong>${esc(w.receipt.totalValue)}</strong></div>
          </aside>
        </div>
      </div>
      ${tornSvg('torn-bottom')}
    </section>

    <section class="envelope-section" id="envelope-letter">
      <div class="wrap">
        <div class="big-envelope" id="big-envelope">
          <div class="big-env-flap" aria-hidden="true"></div>
          <div class="big-env-sheet">
            <div class="env-left">
              <h2>${esc(w.envelope.heading)}</h2>
              <p class="env-closed-msg">${esc(w.envelope.to)} · нажмите на кнопку, чтобы снять сургучную печать и развернуть рукописное письмо.</p>
              <div class="env-letter-reveal">
                <div class="env-letter-inner">
                  <p class="env-letter-text">${esc(w.envelope.letter)}</p>
                  <p class="env-letter-sign">${esc(w.envelope.sign)}</p>
                </div>
              </div>
              <div class="env-seal-row">
                <img class="env-wax-sprite" src="${spriteUrl('wax-seal')}" alt="" aria-hidden="true">
                <button type="button" class="craft-btn" id="env-toggle" aria-expanded="false">Распечатать конверт</button>
              </div>
            </div>
            <div class="env-divider" aria-hidden="true"></div>
            <div class="env-right">
              <p class="env-voice-label">Голосовое поздравление</p>
              <p class="env-voice-title">${esc(w.envelope.voiceTitle)}</p>
              ${waveformBars()}
              <span class="env-voice-badge">Запись ${esc(w.envelope.voiceDur)}</span>
              <p class="env-voice-honest">Демо-макет: в готовом альбоме здесь звучит живой голос близких. В демонстрации звук отключён.</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="catalog-section" id="catalog">
      ${tornSvg('torn-top')}
      <div class="wrap">
        <div class="catalog-head">
          <p class="section-eyebrow">Коллекция новогодних альбомов</p>
          <h2>Четыре зимних стиля для вашего Нового года</h2>
          <p>Хвойный семейный переплёт, зимний джинсовый синий для пары, разворот с бумажной звездой и тихое утро 1 января. Нажмите на любой макет, чтобы рассмотреть его целиком.</p>
        </div>

        <div class="catalog-tabs" role="tablist" aria-label="Фильтр стилей альбомов">
          <button type="button" role="tab" class="catalog-tab${activeCatalogTab === 'winter' ? ' is-active' : ''}" data-catalog-tab="winter" aria-selected="${activeCatalogTab === 'winter'}">Новогодние и зимние (4)</button>
          <button type="button" role="tab" class="catalog-tab${activeCatalogTab === 'other' ? ' is-active' : ''}" data-catalog-tab="other" aria-selected="${activeCatalogTab === 'other'}">Другие праздники (6)</button>
          <button type="button" role="tab" class="catalog-tab${activeCatalogTab === 'all' ? ' is-active' : ''}" data-catalog-tab="all" aria-selected="${activeCatalogTab === 'all'}">Все стили (10)</button>
        </div>

        <div class="posters-grid${activeCatalogTab === 'winter' ? ' is-winter-featured' : ''}" id="posters-grid">
          ${renderPosterCards(activeCatalogTab)}
        </div>

        <div class="accent-tray" id="accent-picker">
          <div class="accent-tray-head">
            <div>
              <p class="section-eyebrow">Бумага и акцент · меняется прямо на странице</p>
              <h3>Выберите сдержанный акцент для переплёта и открытки</h3>
            </div>
            <p>Сейчас выбран: <strong id="accent-active-label">${esc(accent.label)}</strong>. Декор ложится только на уголок карточки и открытки, никогда не закрывая лица на ваших фотографиях.</p>
          </div>
          <div class="accent-grid" role="group" aria-label="Выбор бумажного акцента">
            ${CRAFT_ACCENTS.map(a => `<button type="button" class="accent-card${a.id === selectedAccentId ? ' is-active' : ''}" data-accent-pick="${esc(a.id)}" aria-pressed="${a.id === selectedAccentId}">
              <span class="accent-thumb"><img src="${spriteUrl(a.sprite)}" alt="${esc(a.alt)}"${lazyAttr} decoding="async"></span>
              <strong>${esc(a.label)}</strong>
              <span>${esc(a.note)}</span>
            </button>`).join('')}
          </div>
        </div>
      </div>
    </section>

    <section class="order-section" id="order">
      <div class="wrap">
        <div class="catalog-head">
          <p class="section-eyebrow">Форматы под ключ · без конструкторов</p>
          <h2>Сколько стоит новогодний сайт-альбом</h2>
          <p>Тестовые цены из плана проекта фиксируются до начала работы. Размещение на 1 год включено, продление 290 ₽ в год.</p>
        </div>

        <div class="plans-row">
          ${PLANS.map(pl => `<article class="folder-plan${pl.main ? ' is-main' : ''}">
            <span class="folder-tab">${esc(pl.tabLabel)}</span>
            ${pl.badge ? `<span class="folder-badge">${esc(pl.badge)}</span>` : ''}
            <h3>${esc(pl.name)}</h3>
            <p class="folder-price">${esc(pl.price)}</p>
            <p class="folder-note">${esc(pl.note)}</p>
            <p class="folder-for">${esc(pl.forText)}</p>
            <ul>${pl.items.map(it => `<li>${esc(it)}</li>`).join('')}</ul>
            <a href="#order-form" class="craft-btn${pl.main ? '' : ' craft-btn-ghost'}" data-pick-plan="${esc(pl.id)}">Выбрать «${esc(pl.name)}»</a>
          </article>`).join('')}
        </div>

        <p class="plans-footnote">Для свадьбы альбом начинается с формата «История» (от 4 490 ₽), гостевой альбом по QR: +1 990 ₽. Печатная открытка с QR под ёлку: от 300 ₽. Срочная сборка за сутки: +1 000 ₽. Новая глава к следующему году: 990 ₽.</p>

        <div class="postcard-form-box">
          <img class="postcard-garland" src="${spriteUrl('ny-pine-garland')}" alt="" aria-hidden="true">
          <img class="postcard-emblem" id="postcard-accent-img" src="${spriteUrl(accent.sprite)}" alt="${esc(accent.alt)}"${lazyAttr} decoding="async">

          <div class="postcard-inner">
            <img class="postcard-postmark" src="${spriteUrl('ny-postmark-2027.svg')}" alt="" aria-hidden="true">

            <div class="postcard-left">
              <p class="section-eyebrow">Новогодняя почтовая карточка</p>
              <h2>Соберём ваш альбом за 2-4 дня</h2>
              <p>Выберите формат, оставьте контакт и пару слов о близких. В готовый бриф для Telegram автоматически подставятся выбранный стиль и акцент оформления.</p>
              <p class="deadline-note">Чтобы спокойно успеть к 31 декабря без спешки, лучше написать до 26-27 декабря. Если нужно срочно - соберём за сутки (+1 000 ₽).</p>
              <ol class="mini-steps">
                <li><strong>01</strong> Присылаете фото и 5-10 тёплых фактов в Telegram (можно голосом).</li>
                <li><strong>02</strong> Оформляем 4 разворота, конверт и чек и присылаем закрытую ссылку на проверку.</li>
                <li><strong>03</strong> Дарите ссылкой под бой курантов или с печатной открыткой с QR-кодом под ёлку.</li>
              </ol>
              <ul class="trust-bullets">
                <li>Сначала смотрите закрытое превью альбома, затем финальная оплата</li>
                <li>2 круга правок уже включены в формат «История»</li>
                <li>Поможем отобрать 20-40 лучших кадров, если фото разбросаны по галерее</li>
              </ul>
            </div>

            <form id="order-form" class="form-grid">
              <label for="f-name">Как к вам обращаться<input id="f-name" name="name" required maxlength="80" placeholder="Например, Анна"></label>
              <label for="f-contact">Телефон или Telegram<input id="f-contact" name="contact" required maxlength="100" placeholder="Телефон или @ник"></label>
              <label for="f-occasion">Праздник или повод
                <select id="f-occasion" name="occasion">
                  <option value="Новый год">Новый год</option>
                  <option value="14 февраля">14 февраля</option>
                  <option value="День рождения">День рождения</option>
                  <option value="Отношения и годовщина">Отношения и годовщина</option>
                  <option value="Свадьба">Свадьба (от «Истории»)</option>
                  <option value="Семейная память и юбилей">Семейная память и юбилей</option>
                  <option value="Свой повод">Свой повод</option>
                </select>
              </label>
              <label for="f-plan">Формат
                <select id="f-plan" name="plan">
                  <option value="mini">Мини (1 990 ₽)</option>
                  <option value="story" selected>История (4 490 ₽)</option>
                  <option value="prem">Премиум (от 8 900 ₽)</option>
                </select>
              </label>
              <label class="form-wide" for="f-date">Дата праздника (необязательно)<input id="f-date" name="date" maxlength="60" placeholder="Например, 31 декабря или 1 января"></label>
              <label class="form-wide" for="f-about">Кому подарок и какой стиль понравился<textarea id="f-about" name="about" maxlength="600" placeholder="Например: новогодний семейный альбом в стиле «Самое тёплое - рядом», около 25 фото и голосовое письмо"></textarea></label>
              <p class="form-demo-note form-wide">Это демонстрационный сайт: форма проверяет поля локально и ничего не отправляет на сервер. Нажмите «Скопировать бриф для Telegram», чтобы передать заявку вручную.</p>
              <button type="button" class="craft-btn" id="copy-brief">Скопировать бриф для Telegram</button>
              <button type="submit" class="craft-btn craft-btn-ghost">Проверить поля</button>
              <p class="form-status form-wide" id="order-status" role="status" aria-live="polite"></p>
            </form>
          </div>
        </div>
      </div>
    </section>

    <section class="other-occasions-section" id="other-occasions" aria-label="Другие праздники студии">
      <div class="wrap">
        <div class="other-head">
          <div>
            <p class="section-eyebrow">Другие поводы студии</p>
            <h2>Также собираем альбомы к 14 февраля, дню рождения и свадьбе</h2>
          </div>
          <p>Нажмите на любой повод, чтобы примерить его оформление.</p>
        </div>
        <div class="other-grid">
          ${OTHER_OCCASIONS_TEASER.map(item => `<button type="button" class="other-card" ${item.world ? `data-world-pick="${esc(item.world)}"` : `data-poster-open="${esc(item.posterId)}"`}>
            <img src="${mediaUrl(item.img)}" alt="${esc(item.label)}"${lazyAttr} decoding="async">
            <div>
              <span>${esc(item.label)}</span>
              <strong>${esc(item.title)}</strong>
            </div>
          </button>`).join('')}
        </div>
      </div>
    </section>

    <footer class="site-footer">
      <div class="wrap footer-inner">
        <span class="brand-name">повод<span>.</span> альбомы</span>
        <small>Демонстрационный сайт-альбом. Все люди, истории и фотографии вымышлены; цены тестовые.</small>
      </div>
    </footer>
  `;

  // Restore draft values + sync occasion
  const form = $('#order-form');
  form.elements.name.value = formDraft.name;
  form.elements.contact.value = formDraft.contact;
  form.elements.date.value = formDraft.date;
  form.elements.about.value = formDraft.about;
  form.elements.plan.value = formDraft.plan;
  const defaultOcc = w.occasionCode === 'valentine' ? '14 февраля'
    : w.occasionCode === 'birthday' ? 'День рождения'
    : w.occasionCode === 'anniversary' ? 'Отношения и годовщина'
    : 'Новый год';
  form.elements.occasion.value = formDraft.occasion || defaultOcc;
  syncWeddingPlans();
  if (hasArtBook) {
    const fig = $('#art-book-figure');
    if (fig) applyBookGeometry(fig, w.artBook.bounds);
    w.artBook.spreads.forEach(sp => {
      const pre = new Image();
      pre.src = mediaUrl(sp.img);
    });
  }
  bindBookTouchSwipe();
}

/* Clone a page half cleanly without duplicate IDs or interactive tab stops */
function clonePageHalf(pageEl) {
  const copy = pageEl.cloneNode(true);
  copy.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
  copy.querySelectorAll('a, button').forEach(n => n.setAttribute('tabindex', '-1'));
  return copy;
}

/* True Double-Sided WAAPI 3D Page-Turn Engine (supports both Art Book & HTML 2-page spreads) */
async function goSpread(nextIdx, dir = 1) {
  const w = WORLDS.find(x => x.id === activeWorldId) || WORLDS[0];

  if (w.artBook?.spreads?.length) {
    const list = w.artBook.spreads;
    const target = (nextIdx + list.length) % list.length;
    if (target === spreadIndex) return;

    if (activeTurn) {
      activeTurn.cancel();
      activeTurn = null;
    }

    const fromSp = list[spreadIndex];
    const toSp = list[target];
    spreadIndex = target;

    const fig = $('#art-book-figure');
    const pageImg = $('#art-book-page');
    const fromSrc = mediaUrl(fromSp.img);
    const toSrc = mediaUrl(toSp.img);

    const updateArtMeta = () => {
      if (pageImg) {
        pageImg.src = toSrc;
        pageImg.alt = toSp.title;
      }
      const mk = $('#art-meta-kicker');
      const mt = $('#art-meta-title');
      const mn = $('#art-meta-note');
      if (mk) mk.textContent = toSp.kicker;
      if (mt) mt.textContent = toSp.title;
      if (mn) mn.textContent = toSp.note;

      const zoomBtn = $('#art-book-zoom');
      if (zoomBtn) {
        zoomBtn.dataset.zoomImg = toSp.img;
        zoomBtn.dataset.zoomTitle = toSp.title;
        zoomBtn.dataset.zoomSub = toSp.note;
        zoomBtn.dataset.zoomKicker = toSp.kicker;
      }
      const ll = $('#art-leaf-left');
      const lr = $('#art-leaf-right');
      if (ll) ll.src = toSrc;
      if (lr) lr.src = toSrc;

      $$('[data-go-spread]', stage).forEach((d, i) => {
        const active = i === spreadIndex;
        d.classList.toggle('is-active', active);
        d.setAttribute('aria-selected', String(active));
      });
      const st = $('#pager-status');
      if (st) st.textContent = `${spreadIndex + 1} / ${list.length}`;
    };

    if (!fig || reducedMotion.matches || typeof Element.prototype.animate !== 'function') {
      updateArtMeta();
      return;
    }

    const { handle, finished } = await runArtBookTurn(fig, fromSrc, toSrc, dir, w.artBook.bounds, updateArtMeta);
    activeTurn = handle;
    await finished;
    if (activeTurn === handle) activeTurn = null;
    return;
  }

  const slides = $$('[data-slide]', stage);
  const pages = $('#book-pages');
  if (!slides.length || !pages) return;

  const target = (nextIdx + slides.length) % slides.length;
  if (target === spreadIndex) return;

  if (activeTurn) {
    activeTurn.cancel();
    activeTurn = null;
  }

  const prevSlide = slides[spreadIndex];
  const nextSlide = slides[target];
  const nextDir = dir >= 0;

  // Update active state immediately beneath opaque turning scene -> zero flash on cleanup
  prevSlide.classList.remove('is-active');
  prevSlide.setAttribute('aria-hidden', 'true');
  spreadIndex = target;
  nextSlide.classList.add('is-active');
  nextSlide.setAttribute('aria-hidden', 'false');

  $$('[data-go-spread]', stage).forEach((d, i) => {
    const active = i === spreadIndex;
    d.classList.toggle('is-active', active);
    d.setAttribute('aria-selected', String(active));
  });
  const st = $('#pager-status');
  if (st) st.textContent = `${spreadIndex + 1} / ${slides.length}`;

  if (reducedMotion.matches || window.innerWidth <= 920 || typeof Element.prototype.animate !== 'function') {
    return;
  }

  const fromLeft = $('.page-left', prevSlide);
  const fromRight = $('.page-right', prevSlide);
  const toLeft = $('.page-left', nextSlide);
  const toRight = $('.page-right', nextSlide);
  if (!fromLeft || !fromRight || !toLeft || !toRight) return;

  const scene = document.createElement('div');
  scene.className = 'book-turn-scene';
  scene.setAttribute('aria-hidden', 'true');

  const staticLeft = document.createElement('div');
  staticLeft.className = 'turn-static-half';
  staticLeft.dataset.side = 'left';
  staticLeft.append(clonePageHalf(nextDir ? fromLeft : toLeft));

  const staticRight = document.createElement('div');
  staticRight.className = 'turn-static-half';
  staticRight.dataset.side = 'right';
  staticRight.append(clonePageHalf(nextDir ? toRight : fromRight));

  const castShadow = document.createElement('div');
  castShadow.className = 'turn-cast-shadow';
  (nextDir ? staticRight : staticLeft).append(castShadow);

  const leaf = document.createElement('div');
  leaf.className = 'turn-leaf';
  leaf.dataset.direction = nextDir ? 'next' : 'prev';

  const front = document.createElement('div');
  front.className = 'turn-face turn-face-front';
  front.append(clonePageHalf(nextDir ? fromRight : fromLeft));
  const frontSheen = document.createElement('div');
  frontSheen.className = 'turn-sheen';
  front.append(frontSheen);

  const back = document.createElement('div');
  back.className = 'turn-face turn-face-back';
  back.append(clonePageHalf(nextDir ? toLeft : toRight));
  const backSheen = document.createElement('div');
  backSheen.className = 'turn-sheen';
  back.append(backSheen);

  leaf.append(front, back);
  scene.append(staticLeft, staticRight, leaf);
  pages.append(scene);

  const duration = 750;
  const easing = 'cubic-bezier(0.42, 0.04, 0.24, 1)';
  const endAngle = nextDir ? -180 : 180;

  const animLeaf = leaf.animate([
    { transform: 'translateZ(1px) rotateY(0deg)' },
    { transform: `translateZ(1px) rotateY(${endAngle}deg)` }
  ], { duration, easing, fill: 'both' });

  const animShadow = castShadow.animate([
    { opacity: 0.26 },
    { opacity: 0.32, offset: 0.42 },
    { opacity: 0 }
  ], { duration, easing, fill: 'both' });

  const animFrontSheen = frontSheen.animate([
    { opacity: 0 },
    { opacity: 0.55, offset: 0.48 },
    { opacity: 0 }
  ], { duration, easing, fill: 'both' });

  const animBackSheen = backSheen.animate([
    { opacity: 0 },
    { opacity: 0.55, offset: 0.52 },
    { opacity: 0 }
  ], { duration, easing, fill: 'both' });

  const cleanup = () => {
    scene.remove();
    if (activeTurn?.scene === scene) activeTurn = null;
  };

  activeTurn = {
    scene,
    cancel() {
      [animLeaf, animShadow, animFrontSheen, animBackSheen].forEach(a => a.cancel());
      cleanup();
    }
  };

  animLeaf.finished.then(cleanup, () => {});
}

function bindBookTouchSwipe() {
  const book = $('#cloth-book');
  if (!book) return;
  book.addEventListener('touchstart', e => {
    const t = e.changedTouches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
  }, { passive: true });
  book.addEventListener('touchend', e => {
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      goSpread(spreadIndex + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    }
  }, { passive: true });
}

function syncWeddingPlans() {
  const form = $('#order-form');
  if (!form) return;
  const isWedding = form.elements.occasion.value === 'Свадьба';
  const miniOpt = form.elements.plan.querySelector('option[value="mini"]');
  if (miniOpt) miniOpt.disabled = isWedding;
  if (isWedding && form.elements.plan.value === 'mini') {
    form.elements.plan.value = 'story';
  }
}

function openPosterModal(id, trigger) {
  const p = STYLE_POSTERS.find(x => x.id === id);
  if (!p || !modal) return;
  lastPosterTrigger = trigger || null;
  $('#poster-modal-kicker').textContent = `Авторский стиль · ${p.occasion}`;
  $('#poster-modal-title').textContent = p.title;
  $('#poster-modal-mood').textContent = p.mood;
  $('#poster-modal-view').innerHTML = `<img src="${mediaUrl(p.img)}" alt="Стиль альбома «${esc(p.title)}» целиком">`;
  const pick = $('#poster-modal-pick');
  pick.dataset.styleTitle = p.title;
  pick.dataset.styleOcc = p.occasion;
  modal.showModal();
  $('#poster-modal-close').focus();
}

function closePosterModal() {
  if (modal?.open) modal.close();
  if (lastPosterTrigger && document.contains(lastPosterTrigger)) lastPosterTrigger.focus();
  lastPosterTrigger = null;
}

function openLightbox(btn) {
  if (!lightbox) return;
  lastLightboxTrigger = btn;
  $('#lightbox-kicker').textContent = btn.dataset.zoomKicker || 'Кадр из альбома';
  $('#lightbox-title').textContent = btn.dataset.zoomTitle || '';
  $('#lightbox-sub').textContent = btn.dataset.zoomSub || '';
  $('#lightbox-frame').innerHTML = `<img src="${mediaUrl(btn.dataset.zoomImg)}" alt="${esc(btn.dataset.zoomTitle || '')}">`;
  lightbox.showModal();
  $('#lightbox-close').focus();
}

function closeLightbox() {
  if (lightbox?.open) lightbox.close();
  if (lastLightboxTrigger && document.contains(lastLightboxTrigger)) lastLightboxTrigger.focus();
  lastLightboxTrigger = null;
}

function closeNav() {
  $('#nav-toggle').setAttribute('aria-expanded', 'false');
  $('#top-nav').classList.remove('is-open');
}

document.addEventListener('click', e => {
  if (e.target.closest('#nav-toggle')) {
    const btn = $('#nav-toggle');
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    $('#top-nav').classList.toggle('is-open', open);
    return;
  }

  const worldBtn = e.target.closest('[data-world-pick]');
  if (worldBtn) {
    const next = worldBtn.dataset.worldPick;
    if (next !== activeWorldId) {
      formDraft.occasion = '';
      renderWorld(next);
      window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    }
    return;
  }

  if (e.target.closest('#book-prev')) { goSpread(spreadIndex - 1, -1); return; }
  if (e.target.closest('#book-next')) { goSpread(spreadIndex + 1, 1); return; }
  if (e.target.closest('#art-leaves-toggle')) {
    const btn = $('#art-leaves-toggle');
    const box = $('#art-reader-leaves');
    if (btn && box) {
      const opening = box.hidden;
      box.hidden = !opening;
      btn.setAttribute('aria-expanded', String(opening));
      btn.textContent = opening ? 'Скрыть по страницам' : 'Читать по страницам';
    }
    return;
  }
  const dot = e.target.closest('[data-go-spread]');
  if (dot) {
    const idx = Number(dot.dataset.goSpread);
    goSpread(idx, idx >= spreadIndex ? 1 : -1);
    return;
  }

  const vellum = e.target.closest('[data-vellum-toggle]');
  if (vellum) {
    const lifted = vellum.classList.toggle('is-lifted');
    vellum.setAttribute('aria-expanded', String(lifted));
    return;
  }

  const miniEnvBtn = e.target.closest('[data-mini-env-toggle]');
  if (miniEnvBtn) {
    const wrap = miniEnvBtn.closest('[data-mini-env]');
    if (wrap) {
      const opening = wrap.classList.toggle('is-open');
      miniEnvBtn.setAttribute('aria-expanded', String(opening));
    }
    return;
  }

  const zoomBtn = e.target.closest('[data-zoom-img]');
  if (zoomBtn) {
    openLightbox(zoomBtn);
    return;
  }

  if (e.target.closest('#lightbox-close') || e.target === lightbox) {
    closeLightbox();
    return;
  }

  const pocket = e.target.closest('[data-pocket]');
  if (pocket) {
    const opening = !pocket.classList.contains('is-open');
    pocket.classList.toggle('is-open', opening);
    pocket.setAttribute('aria-expanded', String(opening));
    return;
  }

  if (e.target.closest('#env-toggle')) {
    const box = $('#big-envelope');
    const btn = $('#env-toggle');
    const opening = !box.classList.contains('is-open');
    box.classList.toggle('is-open', opening);
    btn.setAttribute('aria-expanded', String(opening));
    btn.textContent = opening ? 'Сложить конверт обратно' : 'Распечатать конверт';
    return;
  }

  const tabBtn = e.target.closest('[data-catalog-tab]');
  if (tabBtn) {
    updateCatalogGrid(tabBtn.dataset.catalogTab);
    return;
  }

  const accBtn = e.target.closest('[data-accent-pick]');
  if (accBtn) {
    updateAccentEverywhere(accBtn.dataset.accentPick);
    return;
  }

  const posterBtn = e.target.closest('[data-poster-open]');
  if (posterBtn) {
    openPosterModal(posterBtn.dataset.posterOpen, posterBtn);
    return;
  }

  if (e.target.closest('#poster-modal-close') || e.target === modal) {
    closePosterModal();
    return;
  }

  if (e.target.closest('#poster-modal-pick')) {
    const btn = $('#poster-modal-pick');
    const title = btn.dataset.styleTitle;
    closePosterModal();
    const about = $('#f-about');
    if (about && title && !about.value.includes(title)) {
      about.value = `Понравился стиль «${title}». ${about.value}`.trim();
    }
    return;
  }

  const pickPlan = e.target.closest('[data-pick-plan]');
  if (pickPlan) {
    const form = $('#order-form');
    if (form) {
      const pid = pickPlan.dataset.pickPlan;
      if (form.elements.occasion.value === 'Свадьба' && pid === 'mini') {
        $('#order-status').textContent = 'Для свадьбы доступны форматы «История» и «Премиум».';
        form.elements.plan.value = 'story';
      } else {
        form.elements.plan.value = pid;
      }
    }
    return;
  }

  if (e.target.closest('#copy-brief')) {
    const form = $('#order-form');
    const planObj = PLANS.find(p => p.id === form.elements.plan.value);
    const accent = getAccent();
    const brief = [
      'Заявка «Повод · Альбомы»:',
      `Имя: ${form.elements.name.value.trim() || 'Не указано'}`,
      `Контакт: ${form.elements.contact.value.trim() || 'Не указан'}`,
      `Повод: ${form.elements.occasion.value}`,
      `Формат: ${planObj ? `${planObj.name} (${planObj.price})` : form.elements.plan.value}`,
      `Акцент оформления: ${accent.label}`,
      `Дата: ${form.elements.date.value.trim() || 'Уточним в переписке'}`,
      `Идея и стиль: ${form.elements.about.value.trim() || 'Расскажу в переписке'}`
    ].join('\n');
    const st = $('#order-status');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(brief).then(() => {
        st.textContent = 'Бриф скопирован в буфер! Вставьте его в Telegram.\n\n' + brief;
      }).catch(() => { st.textContent = brief; });
    } else {
      st.textContent = brief;
    }
    return;
  }

  if (e.target.closest('#slot-toggle')) {
    const btn = $('#slot-toggle');
    const on = document.body.classList.toggle('show-slots');
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? 'Скрыть слоты' : 'Слоты медиа';
    return;
  }

  if (e.target.closest('.top-nav a')) closeNav();
});

document.addEventListener('change', e => {
  if (e.target.id === 'f-occasion') syncWeddingPlans();
});

document.addEventListener('submit', e => {
  if (e.target.id !== 'order-form') return;
  e.preventDefault();
  $('#order-status').textContent = 'Поля заполнены корректно (демо-режим: данные на сервер не отправляются). Нажмите «Скопировать бриф для Telegram», чтобы передать заявку.';
});

document.addEventListener('keydown', e => {
  if (document.activeElement?.id === 'cloth-book') {
    if (e.key === 'ArrowRight') { e.preventDefault(); goSpread(spreadIndex + 1, 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); goSpread(spreadIndex - 1, -1); }
  }
  if (e.key === 'Escape' && $('#nav-toggle').getAttribute('aria-expanded') === 'true') {
    closeNav();
    $('#nav-toggle').focus();
  }
});

modal?.addEventListener('cancel', e => { e.preventDefault(); closePosterModal(); });
lightbox?.addEventListener('cancel', e => { e.preventDefault(); closeLightbox(); });

const initialWorld = new URLSearchParams(location.search).get('world');
renderWorld(WORLDS.some(w => w.id === initialWorld) ? initialWorld : WORLDS[0].id);

if (isPreviewShot) {
  $$('img[loading="lazy"]').forEach(img => img.removeAttribute('loading'));
  const firstPocket = $('[data-pocket="0"]');
  if (firstPocket) { firstPocket.classList.add('is-open'); firstPocket.setAttribute('aria-expanded', 'true'); }
  const env = $('#big-envelope');
  const envBtn = $('#env-toggle');
  if (env) env.classList.add('is-open');
  if (envBtn) { envBtn.setAttribute('aria-expanded', 'true'); envBtn.textContent = 'Сложить конверт обратно'; }
  const slotBtn = $('#slot-toggle');
  if (slotBtn) slotBtn.style.display = 'none';
}
