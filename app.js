import { WORLDS, MASCOTS, STYLE_POSTERS, OTHER_OCCASIONS_TEASER, PLANS } from './data.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const stage = $('#stage');
const pillsBox = $('#world-pills');
const modal = $('#poster-modal');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const isPreviewShot = new URLSearchParams(location.search).get('preview') === '1';
const lazyAttr = isPreviewShot ? '' : ' loading="lazy"';

let activeWorldId = WORLDS[0].id;
let spreadIndex = 0;
let isTurning = false;
let activeCatalogTab = 'winter';
let selectedMascotId = MASCOTS[0].id;
let lastPosterTrigger = null;
let revealObserver = null;
let touchStartX = 0;
let touchStartY = 0;

const formDraft = { name: '', contact: '', occasion: 'Новый год', plan: 'story', date: '', about: '' };

const mediaUrl = p => `./media/${p}`;
const spriteUrl = name => name.endsWith('.svg') ? `./media/sprites/${name}` : `./media/sprites/${name}.webp`;
const getMascot = () => MASCOTS.find(m => m.id === selectedMascotId) || MASCOTS[0];

if (!isPreviewShot && !reducedMotion.matches) {
  document.documentElement.classList.add('js-ready');
}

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

function renderSpreadSlide(sp, idx) {
  const activeCls = idx === 0 ? ' is-active' : '';
  const ariaHidden = idx === 0 ? 'false' : 'true';
  if (sp.type === 'editorial') {
    return `<div class="book-slide${activeCls}" data-slide="${idx}" data-paper="${esc(sp.paper || 'cream')}" aria-hidden="${ariaHidden}">
      <div class="spread-inner spread-editorial">
        <div class="ed-photo-wrap" data-slot="Разворот ${idx + 1}: главное фото">
          <img class="deco ed-corner ed-corner-tl" src="${spriteUrl('corner')}" alt="" aria-hidden="true">
          <img class="deco ed-corner ed-corner-br" src="${spriteUrl('corner')}" alt="" aria-hidden="true">
          <img src="${mediaUrl(sp.photo)}" alt="${esc(sp.title)}" decoding="async">
        </div>
        <div class="book-stitches" aria-hidden="true"><span>x</span><span>x</span><span>x</span><span>x</span><span>x</span></div>
        <div class="ed-right">
          <p class="spread-kicker">${esc(sp.kicker)}</p>
          <h3>${esc(sp.title)}</h3>
          <p>${esc(sp.text)}</p>
          <div class="ed-bottom">
            <div class="ed-sticky"><p>${esc(sp.note)}</p></div>
            <figure class="ed-mini" data-slot="Разворот ${idx + 1}: мини-снимок">
              <img src="${mediaUrl(sp.mini)}" alt="${esc(sp.miniCaption)}" decoding="async">
              <figcaption>${esc(sp.miniCaption)}</figcaption>
            </figure>
          </div>
        </div>
      </div>
    </div>`;
  }

  return `<div class="book-slide${activeCls}" data-slide="${idx}" data-paper="${esc(sp.paper || 'cream')}" aria-hidden="${ariaHidden}">
    <div class="spread-inner">
      <div class="spread-trio-head">
        <p class="spread-kicker">${esc(sp.kicker)}</p>
        <h3>${esc(sp.title)}</h3>
      </div>
      <div class="spread-trio-grid">
        ${sp.cards.map((c, ci) => `<figure class="scrap-card t${ci}" data-slot="Разворот ${idx + 1}: карточка ${ci + 1}">
          <img class="scrap-tape" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
          <div class="scrap-card-img"><img src="${mediaUrl(c.img)}" alt="${esc(c.title)}" decoding="async"></div>
          <figcaption><strong>${esc(c.title)}</strong><span>${esc(c.sub)}</span></figcaption>
        </figure>`).join('')}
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

function updateMascotEverywhere(mascotId) {
  selectedMascotId = mascotId;
  const m = getMascot();
  $$('[data-mascot-pick]', stage).forEach(btn => {
    const active = btn.dataset.mascotPick === m.id;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  const heroWrap = $('#hero-mascot-wrap');
  const heroImg = $('#hero-mascot-img');
  const postImg = $('#postcard-mascot-img');

  if (heroWrap && heroImg) {
    heroWrap.classList.add('is-swapping');
    setTimeout(() => {
      heroImg.src = spriteUrl(m.sprite);
      heroImg.alt = m.alt;
      heroWrap.classList.remove('is-swapping');
    }, reducedMotion.matches ? 0 : 120);
  }
  if (postImg) {
    postImg.src = spriteUrl(m.sprite);
    postImg.alt = m.alt;
  }
  const activeLabel = $('#mascot-active-label');
  if (activeLabel) activeLabel.textContent = m.label;
}

function setupRevealObserver() {
  if (revealObserver) revealObserver.disconnect();
  if (isPreviewShot || reducedMotion.matches || !('IntersectionObserver' in window)) {
    $$('[data-reveal]', stage).forEach(el => el.classList.add('is-visible'));
    return;
  }
  revealObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px 80px 0px', threshold: 0.01 });

  $$('[data-reveal]', stage).forEach(el => revealObserver.observe(el));
}

function saveFormDraft() {
  const form = $('#order-form');
  if (!form) return;
  ['name', 'contact', 'occasion', 'plan', 'date', 'about'].forEach(k => {
    if (form.elements[k]) formDraft[k] = form.elements[k].value;
  });
}

function renderWorld(worldId) {
  saveFormDraft();
  const w = WORLDS.find(x => x.id === worldId) || WORLDS[0];
  activeWorldId = w.id;
  spreadIndex = 0;
  isTurning = false;

  document.body.dataset.world = w.id;
  const metaTheme = $('meta[name="theme-color"]');
  if (metaTheme) metaTheme.content = w.themeColor;
  renderWorldPills();

  const hc = w.heroCollage || { scrap: 'ny-kraft-scrap', sprig: 'ny-spruce-sprig', cone: 'ny-pine-cone', bauble: 'ny-bauble.svg' };
  const mascot = getMascot();
  const firstPaper = w.spreads[0]?.paper || 'cream';

  stage.innerHTML = `
    <section class="craft-hero" id="top">
      ${w.plaid ? '<div class="plaid-ribbon plaid-ribbon-top" aria-hidden="true"></div>' : ''}
      <div class="wrap hero-collage">
        <div class="torn-card-wrap">
          <img class="deco hero-card-sprig" data-parallax="-0.3" src="${spriteUrl(hc.sprig)}" alt="" aria-hidden="true">
          <div class="torn-hero-card">
            <p class="hero-stamp-line">${esc(w.stamp)}</p>
            <h1>${esc(w.titleLine1)}<br><span>${esc(w.titleLine2)}</span></h1>
            <p class="hero-hand-sub">${esc(w.handSub)}</p>
            <p class="hero-lead">${esc(w.lead)}</p>
            <div class="hero-cta-row">
              <a href="#album-spread" class="craft-btn">Листать альбом</a>
              <a href="#order" class="craft-btn craft-btn-paper">Заказать к Новому году</a>
            </div>
            <p class="hero-price-meta">Форматы от <strong>1 990 ₽</strong> · как в этом примере («История») - <strong>4 490 ₽</strong> · готово за 2-4 дня</p>
          </div>
        </div>

        <div class="hero-photo-stage" id="hero-photo-stage">
          <img class="deco hero-kraft-scrap" data-parallax="-0.25" src="${spriteUrl(hc.scrap)}" alt="" aria-hidden="true">
          <img class="deco hero-spruce-back" data-parallax="0.35" src="${spriteUrl(hc.sprig)}" alt="" aria-hidden="true">

          <div class="hero-main-frame" data-slot="Главное фото обложки: ${esc(w.tab)}">
            <img class="deco hero-tape-a" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
            <img class="deco hero-tape-b" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
            <img src="${mediaUrl(w.heroPhoto)}" alt="${esc(w.heroPhotoAlt)}" fetchpriority="high" decoding="async">
            ${hc.bauble ? `<img class="deco hero-bauble" src="${spriteUrl(hc.bauble)}" alt="" aria-hidden="true">` : `<img class="deco hero-bauble" src="${spriteUrl(w.sprites.hero)}" alt="" aria-hidden="true">`}

            <figure class="hero-mini-pin" data-parallax="0.22" data-slot="Дополнительное фото на обложке">
              <img class="hero-mini-tape" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
              <img src="${mediaUrl(w.heroMini)}" alt="${esc(w.heroMiniCaption)}" decoding="async">
              <figcaption>${esc(w.heroMiniCaption)}</figcaption>
            </figure>

            <img class="deco hero-cone" data-parallax="0.4" src="${spriteUrl(hc.cone)}" alt="" aria-hidden="true">
            <div class="hero-mascot-wrap" id="hero-mascot-wrap" data-parallax="0.5">
              <img class="hero-mascot-img" id="hero-mascot-img" src="${spriteUrl(mascot.sprite)}" alt="${esc(mascot.alt)}" decoding="async">
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="spread-section" id="album-spread" aria-label="Раскрытый разворот альбома">
      <div class="wrap">
        <div class="spread-top-note">
          <h2>Раскрытый альбом-разворот</h2>
          <span>Листайте 3 живых разворота кнопками, стрелками клавиатуры или свайпом</span>
        </div>
        <div class="cloth-book" id="cloth-book" tabindex="0">
          ${w.isWinter ? `<img class="book-corner-sprig" src="${spriteUrl('ny-spruce-sprig')}" alt="" aria-hidden="true">` : ''}
          <div class="book-pages" id="book-pages" data-paper="${esc(firstPaper)}">
            ${w.spreads.map((sp, i) => renderSpreadSlide(sp, i)).join('')}
            <div class="book-turn-leaf" id="book-turn-leaf" aria-hidden="true"></div>
          </div>
        </div>
        <div class="book-pager">
          <button type="button" class="craft-btn craft-btn-paper" id="book-prev">Назад</button>
          <div class="pager-tabs" role="tablist" aria-label="Номера разворотов">
            ${w.spreads.map((_, i) => `<button type="button" role="tab" class="pager-dot${i === 0 ? ' is-active' : ''}" data-go-spread="${i}" aria-selected="${i === 0 ? 'true' : 'false'}">${i + 1}</button>`).join('')}
          </div>
          <span class="pager-status" id="pager-status" aria-live="polite">1 / ${w.spreads.length}</span>
          <button type="button" class="craft-btn craft-btn-paper" id="book-next">Дальше</button>
        </div>
      </div>
    </section>

    <section class="strip-band" aria-label="Как собирается ваш альбом">
      <div class="wrap">
        <div class="strip-head">
          <div>
            <p class="strip-kicker">${esc(w.stripHead?.kicker || 'Как собирается ваш альбом')}</p>
            <h2>${esc(w.stripHead?.title || 'Живые детали вместо шаблонов')}</h2>
          </div>
        </div>
        <div class="strip-grid">
          ${w.strip.map((item, i) => `<figure class="strip-frame s${i}" data-reveal data-slot="Кадр ленты ${i + 1}">
            <img class="strip-tape" src="${spriteUrl('tape')}" alt="" aria-hidden="true">
            ${item.deco ? `<img class="strip-deco" src="${spriteUrl(item.deco)}" alt="" aria-hidden="true">` : ''}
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
        <div class="pockets-header-row">
          <div class="pockets-head">
            <h2>${esc(w.pocketsTitle)}</h2>
            <p>${esc(w.pocketsSub)}</p>
          </div>
          <div class="pockets-vignette" aria-hidden="true">
            <img class="vig-spruce" src="${spriteUrl('ny-spruce-sprig')}" alt="">
            <img class="vig-film" src="${spriteUrl('ny-filmstrip')}" alt="">
            <img class="vig-cassette" src="${spriteUrl('ny-cassette')}" alt="">
            <img class="vig-cone" src="${spriteUrl('ny-pine-cone')}" alt="">
          </div>
        </div>

        <div class="pockets-layout">
          <div class="pockets-grid">
            ${w.pockets.map((p, i) => `<button type="button" class="pocket-card" data-pocket="${i}" data-reveal aria-expanded="false">
              <div class="pocket-photo" data-slot="Кармашек ${i + 1}: ${esc(p.tag)}">
                ${p.sticker ? `<img class="pocket-sticker" src="${spriteUrl(p.sticker)}" alt="" aria-hidden="true">` : ''}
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

          <aside class="craft-receipt" data-reveal aria-label="Чек тёплых мелочей">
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
                <p class="env-letter-text">${esc(w.envelope.letter)}</p>
                <p class="env-letter-sign">${esc(w.envelope.sign)}</p>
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
            ${w.isWinter ? `<img class="env-corner-sprig" src="${spriteUrl('ny-spruce-sprig')}" alt="" aria-hidden="true">` : ''}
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

        <div class="mascot-tray" id="mascot-picker">
          <div class="mascot-tray-head">
            <div>
              <p class="section-eyebrow">Детали и персонажи · меняется прямо на странице</p>
              <h3>Выберите зимний акцент для обложки и открытки</h3>
            </div>
            <p>Сейчас на обложке и открытке заказа: <strong id="mascot-active-label">${esc(mascot.label)}</strong>. Можно добавить уютного мишку или котика, ретро-кассету или оставить только хвою без зверушек.</p>
          </div>
          <div class="mascot-grid" role="group" aria-label="Выбор зимнего персонажа или декора">
            ${MASCOTS.map(m => `<button type="button" class="mascot-card${m.id === selectedMascotId ? ' is-active' : ''}" data-mascot-pick="${esc(m.id)}" aria-pressed="${m.id === selectedMascotId}">
              <span class="mascot-thumb"><img src="${spriteUrl(m.sprite)}" alt="${esc(m.alt)}"${lazyAttr} decoding="async"></span>
              <strong>${esc(m.label)}</strong>
              <span>${esc(m.note)}</span>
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
            ${pl.main ? `<img class="folder-sprig" src="${spriteUrl('ny-spruce-sprig')}" alt="" aria-hidden="true">` : ''}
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
          <img class="postcard-bauble" src="${spriteUrl('ny-bauble.svg')}" alt="" aria-hidden="true">
          <img class="postcard-mascot" id="postcard-mascot-img" src="${spriteUrl(mascot.sprite)}" alt="${esc(mascot.alt)}"${lazyAttr} decoding="async">

          <div class="postcard-inner">
            <img class="postcard-postmark" src="${spriteUrl('ny-postmark-2027.svg')}" alt="" aria-hidden="true">

            <div class="postcard-left">
              <p class="section-eyebrow">Новогодняя почтовая карточка</p>
              <h2>Соберём ваш альбом за 2-4 дня</h2>
              <p>Выберите формат, оставьте контакт и пару слов о близких. В готовый бриф для Telegram автоматически подставятся ваш стиль и выбранный декор.</p>
              <p class="deadline-note">Чтобы спокойно успеть к 31 декабря без спешки, лучше написать до 26-27 декабря. Если нужно срочно - соберём за сутки (+1 000 ₽).</p>
              <ol class="mini-steps">
                <li><strong>01</strong> Присылаете фото и 5-10 тёплых фактов в Telegram (можно голосом).</li>
                <li><strong>02</strong> Оформляем развороты, конверт и чек и присылаем закрытую ссылку на проверку.</li>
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
              <label class="form-wide" for="f-about">Кому подарок и какой стиль понравился<textarea id="f-about" name="about" maxlength="600" placeholder="Например: новогодний семейный альбом в стиле «Самое тёплое - рядом», около 25 фото, мишка на обложке и письмо"></textarea></label>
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

  // Restore draft values + sync occasion with active world if untouched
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
  setupRevealObserver();
  bindBookTouchSwipe();
}

function goSpread(nextIdx, dir = 1) {
  const slides = $$('[data-slide]', stage);
  const pages = $('#book-pages');
  const leaf = $('#book-turn-leaf');
  if (!slides.length || isTurning) return;

  const target = (nextIdx + slides.length) % slides.length;
  if (target === spreadIndex) return;

  const prevSlide = slides[spreadIndex];
  const nextSlide = slides[target];
  const nextPaper = nextSlide.dataset.paper || 'cream';

  const commitSwap = () => {
    prevSlide.classList.remove('is-active', 'just-turned');
    prevSlide.setAttribute('aria-hidden', 'true');

    spreadIndex = target;
    if (pages) pages.dataset.paper = nextPaper;

    nextSlide.classList.remove('just-turned');
    void nextSlide.offsetWidth;
    nextSlide.classList.add('is-active', 'just-turned');
    nextSlide.setAttribute('aria-hidden', 'false');

    $$('[data-go-spread]', stage).forEach((d, i) => {
      const active = i === spreadIndex;
      d.classList.toggle('is-active', active);
      d.setAttribute('aria-selected', String(active));
    });
    const st = $('#pager-status');
    if (st) st.textContent = `${spreadIndex + 1} / ${slides.length}`;
  };

  if (reducedMotion.matches || !leaf || window.innerWidth <= 920) {
    commitSwap();
    return;
  }

  isTurning = true;
  leaf.classList.remove('flip-next', 'flip-prev');
  void leaf.offsetWidth;
  leaf.classList.add(dir >= 0 ? 'flip-next' : 'flip-prev');

  setTimeout(() => {
    commitSwap();
  }, 270);

  setTimeout(() => {
    leaf.classList.remove('flip-next', 'flip-prev');
    isTurning = false;
  }, 630);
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

function closeNav() {
  $('#nav-toggle').setAttribute('aria-expanded', 'false');
  $('#top-nav').classList.remove('is-open');
}

/* Lightweight rAF Hero Parallax + Delegated 3D Scrap-Card Tilt (desktop fine pointer only) */
let parallaxRaf = 0;
let lastPointerEvent = null;

function applyHeroParallax() {
  parallaxRaf = 0;
  if (!lastPointerEvent || reducedMotion.matches || !finePointer.matches) return;
  const hero = $('.craft-hero', stage);
  if (!hero) return;
  const rect = hero.getBoundingClientRect();
  if (rect.bottom < 0 || rect.top > window.innerHeight) return;
  const nx = ((lastPointerEvent.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
  const ny = ((lastPointerEvent.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
  $$('[data-parallax]', hero).forEach(el => {
    const f = Number(el.dataset.parallax) || 0;
    el.style.setProperty('--px', `${(nx * f * 14).toFixed(1)}px`);
    el.style.setProperty('--py', `${(ny * f * 10).toFixed(1)}px`);
  });
}

document.addEventListener('pointermove', e => {
  if (reducedMotion.matches || !finePointer.matches) return;

  if (e.target.closest('.craft-hero')) {
    lastPointerEvent = e;
    if (!parallaxRaf) parallaxRaf = requestAnimationFrame(applyHeroParallax);
  }

  const card = e.target.closest('.scrap-card');
  if (card) {
    const r = card.getBoundingClientRect();
    const px = (e.clientX - r.left) / Math.max(1, r.width) - 0.5;
    const py = (e.clientY - r.top) / Math.max(1, r.height) - 0.5;
    card.style.setProperty('--rx', `${(-py * 7).toFixed(2)}deg`);
    card.style.setProperty('--ry', `${(px * 8).toFixed(2)}deg`);
  }
}, { passive: true });

document.addEventListener('pointerout', e => {
  const card = e.target.closest('.scrap-card');
  if (card && !card.contains(e.relatedTarget)) {
    card.style.setProperty('--rx', '0deg');
    card.style.setProperty('--ry', '0deg');
  }
});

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
  const dot = e.target.closest('[data-go-spread]');
  if (dot) {
    const idx = Number(dot.dataset.goSpread);
    goSpread(idx, idx >= spreadIndex ? 1 : -1);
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

  const mascotBtn = e.target.closest('[data-mascot-pick]');
  if (mascotBtn) {
    updateMascotEverywhere(mascotBtn.dataset.mascotPick);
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
    const mascot = getMascot();
    const brief = [
      'Заявка «Повод · Альбомы»:',
      `Имя: ${form.elements.name.value.trim() || 'Не указано'}`,
      `Контакт: ${form.elements.contact.value.trim() || 'Не указан'}`,
      `Повод: ${form.elements.occasion.value}`,
      `Формат: ${planObj ? `${planObj.name} (${planObj.price})` : form.elements.plan.value}`,
      `Зимний декор: ${mascot.label}`,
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

modal?.addEventListener('cancel', e => {
  e.preventDefault();
  closePosterModal();
});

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
