export function setupAlbumMoments() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const reader = document.querySelector('#album-reader');
  const buttons = [...document.querySelectorAll('[data-replay-moment]')];
  const supported = !!window.IntersectionObserver && !!Element.prototype.animate && CSS.supports('rotate', '1deg') && CSS.supports('translate', '0 -2px');
  if (!supported) {
    buttons.forEach(button => { button.disabled = true; });
    return { replayHero: async () => false, refreshTheme: async () => false, stopAll() {} };
  }

  const scenes = new Set(document.querySelectorAll('[data-moment-scene]'));
  const hero = document.querySelector('[data-moment-scene="hero"]');
  const groups = new Set(document.querySelectorAll('.detail-collage, .process-grid article, .faq-keepsakes, .start-copy'));
  const visible = new Set();
  const sceneSeen = new WeakSet();
  const swaySeen = new WeakSet();
  const lastSway = new WeakMap();
  const nextSprite = new WeakMap();
  const active = new Map();
  const durations = { sway: 1100, draw: 1600, appear: 850, star: 1800 };
  let pending = [];
  let timer = 0;
  let frame = 0;
  let heroRequest = 0;
  let lastHero = -Infinity;

  const allowed = () => !reduced.matches && !document.hidden && !reader?.open;
  const hasBox = element => element.isConnected && element.getClientRects().length > 0;
  const onScreen = element => {
    if (!hasBox(element)) return false;
    const box = element.getBoundingClientRect();
    return (box.width > 0 || box.height > 0) && box.right > 0 && box.left < innerWidth && box.bottom >= 0 && box.top <= innerHeight;
  };
  const canPlay = owner => allowed() && (owner === hero || visible.has(owner)) && onScreen(owner);
  const updateButtons = () => buttons.forEach(button => { button.disabled = !allowed(); });

  function cancelRecord(target, record) {
    if (active.get(target) !== record) return;
    active.delete(target);
    record.animation.cancel();
  }
  function cancelOwner(owner, sceneOnly = false) {
    pending = pending.filter(item => {
      if (item.owner !== owner) return true;
      item.target.classList.remove('moment-pending');
      return false;
    });
    for (const [target, record] of active) {
      if (record.owner === owner && (!sceneOnly || record.kind !== 'sway')) cancelRecord(target, record);
    }
  }
  function stopAll() {
    heroRequest++;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    timer = 0;
    frame = 0;
    pending.forEach(item => item.target.classList.remove('moment-pending'));
    pending = [];
    for (const [target, record] of active) cancelRecord(target, record);
  }

  function animate(item) {
    if (!canPlay(item.owner) || !onScreen(item.target) || active.size >= 3 || active.has(item.target)) return false;
    const duration = durations[item.kind];
    if (item.deadline !== undefined && performance.now() + duration > item.deadline) return false;
    let keyframes;
    let id;
    if (item.kind === 'sway') {
      keyframes = [
        { rotate: '0deg', translate: '0 0', offset: 0 },
        { rotate: '-.9deg', translate: '0 -2px', offset: .4 },
        { rotate: '.5deg', translate: '0 -.8px', offset: .75 },
        { rotate: '0deg', translate: '0 0', offset: 1 },
      ];
      id = 'decor-sway';
    } else if (item.kind === 'draw') {
      keyframes = [{ strokeDasharray: '1', strokeDashoffset: '1' }, { strokeDasharray: '1', strokeDashoffset: '0' }];
      id = 'paper-draw';
    } else if (item.kind === 'appear') {
      keyframes = [{ clipPath: 'inset(0 100% 0 0)', opacity: 0 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }];
      id = 'paper-appear';
    } else {
      keyframes = [
        { rotate: '0deg', translate: '0 0', offset: 0 },
        { rotate: '-3deg', translate: '0 -3px', offset: .4 },
        { rotate: '1.5deg', translate: '0 -1px', offset: .75 },
        { rotate: '0deg', translate: '0 0', offset: 1 },
      ];
      id = 'paper-star';
    }
    item.target.classList.remove('moment-pending');
    const animation = item.target.animate(keyframes, { duration, easing: 'ease-in-out', iterations: 1, fill: 'none' });
    animation.id = id;
    const record = { animation, owner: item.owner, kind: item.kind };
    active.set(item.target, record);
    const finish = () => {
      if (active.get(item.target) !== record) return;
      active.delete(item.target);
      drain();
    };
    animation.finished.then(finish, finish);
    return true;
  }

  function drain() {
    clearTimeout(timer);
    timer = 0;
    if (!allowed()) { stopAll(); return; }
    for (const [target, record] of active) {
      if (!canPlay(record.owner) || !onScreen(target)) cancelRecord(target, record);
    }
    const now = performance.now();
    pending = pending.filter(item => {
      if (canPlay(item.owner) && onScreen(item.target) && now + durations[item.kind] <= item.deadline) return true;
      item.target.classList.remove('moment-pending');
      return false;
    });
    pending.sort((first, second) => Number(second.hero) - Number(first.hero) || first.due - second.due);
    for (let index = 0; index < pending.length && active.size < 3;) {
      const item = pending[index];
      if (item.due <= now && animate(item)) pending.splice(index, 1);
      else index++;
    }
    const wakeAt = Math.min(...pending.map(item => Math.min(item.due > now ? item.due : Infinity, item.deadline - durations[item.kind] + 1)));
    if (Number.isFinite(wakeAt)) timer = setTimeout(drain, Math.max(1, wakeAt - now));
  }
  function scheduleDrain() {
    if (!frame && (pending.length || active.size)) frame = requestAnimationFrame(() => { frame = 0; drain(); });
  }

  function sway(group) {
    const now = performance.now();
    const sways = [...active.values()].filter(record => record.kind === 'sway');
    if (!canPlay(group) || sways.length >= 2 || sways.some(record => record.owner === group) || now - (lastSway.get(group) ?? -Infinity) < 4000) return false;
    const sprites = [...group.querySelectorAll('.scrap-sprite'), ...group.querySelectorAll('.start-envelope')]
      .filter(sprite => !sprite.classList.contains('moment-pending'));
    if (!sprites.length) return false;
    const index = nextSprite.get(group) || 0;
    if (!animate({ owner: group, target: sprites[index % sprites.length], kind: 'sway' })) return false;
    lastSway.set(group, now);
    nextSprite.set(group, index + 1);
    return true;
  }
  function playScene(scene) {
    if (!canPlay(scene)) return false;
    const isHero = scene === hero;
    let star = 0;
    const now = performance.now();
    const targets = [...scene.querySelectorAll('[data-draw], [data-appear], [data-star]')]
      .filter(target => target.closest('[data-moment-scene]') === scene && onScreen(target));
    if (!targets.length) return false;
    cancelOwner(scene, true);
    targets.forEach((target, index) => {
      const kind = target.hasAttribute('data-draw') ? 'draw' : target.hasAttribute('data-appear') ? 'appear' : 'star';
      let delay = 1100 + index * 150;
      if (isHero) {
        if (kind === 'star') delay = [900, 1400, 1800][Math.min(star++, 2)];
        else delay = target.dataset.draw?.startsWith('underline') ? 400 : 0;
      }
      if (kind === 'draw' || kind === 'appear') target.classList.add('moment-pending');
      pending.push({ owner: scene, target, kind, due: now + delay, deadline: now + 4000, hero: isHero });
    });
    sceneSeen.add(scene);
    drain();
    return true;
  }
  async function playHero(force = false) {
    if (!hero || !canPlay(hero) || (!force && performance.now() - lastHero < 5000)) return false;
    const request = ++heroRequest;
    const image = document.querySelector('#hero-book-art');
    try {
      if (image) await image.decode();
    } catch (error) {
      if (request === heroRequest) console.warn('Album moment kept static: hero image could not be decoded.', error);
      return false;
    }
    if (request !== heroRequest || !canPlay(hero)) return false;
    if (!playScene(hero)) return false;
    lastHero = performance.now();
    return true;
  }
  function refreshTheme() {
    stopAll();
    if (hero) sceneSeen.delete(hero);
    return playHero(true);
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const owner = entry.target;
      if (entry.isIntersecting && entry.intersectionRatio >= (owner === hero ? .9 : .25)) {
        visible.add(owner);
        if (scenes.has(owner) && !sceneSeen.has(owner)) {
          if (owner === hero) void playHero(true);
          else playScene(owner);
        }
        if (groups.has(owner) && !swaySeen.has(owner) && sway(owner)) swaySeen.add(owner);
      } else {
        visible.delete(owner);
        if (owner === hero && onScreen(owner)) continue;
        if (owner === hero) heroRequest++;
        cancelOwner(owner);
      }
    }
    drain();
  }, { threshold: [0, .25, .9] });
  for (const owner of new Set([...groups, ...scenes])) observer.observe(owner);
  for (const group of groups) group.addEventListener('pointerenter', () => { if (hover.matches) sway(group); });
  hero?.addEventListener('pointerenter', () => { if (hover.matches) void playHero(); });
  for (const button of buttons) button.addEventListener('click', () => { void playHero(); });
  reduced.addEventListener('change', () => { if (reduced.matches) stopAll(); updateButtons(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopAll(); updateButtons(); });
  if (reader) new MutationObserver(() => { if (reader.open) stopAll(); updateButtons(); }).observe(reader, { attributes: true, attributeFilter: ['open'] });
  addEventListener('scroll', scheduleDrain, { passive: true });
  addEventListener('resize', scheduleDrain);
  updateButtons();
  return { replayHero: () => playHero(), refreshTheme, stopAll };
}
