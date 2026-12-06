/* Двусторонний 3D-переворот внутреннего листа поверх неподвижной обложки книги (WAAPI) */

export const DEFAULT_BOOK_BOUNDS = Object.freeze({
  left: 0.034,
  top: 0.064,
  right: 0.965,
  bottom: 0.916,
  gutter: 0.5
});

export const ART_TURN_DURATION = 760;

export function applyBookGeometry(figure, override = {}) {
  const b = { ...DEFAULT_BOOK_BOUNDS, ...override };
  for (const [k, v] of Object.entries(b)) {
    figure.style.setProperty(`--leaf-${k}`, `${v * 100}%`);
    figure.dataset[k === 'gutter' ? 'gutter' : `page${k[0].toUpperCase()}${k.slice(1)}`] = String(v);
  }
  return b;
}

function makeTexture(src, side, b) {
  const start = side === 'left' ? b.left : b.gutter;
  const width = side === 'left' ? b.gutter - b.left : b.right - b.gutter;
  const img = document.createElement('img');
  img.className = 'art-turn-tex';
  img.src = src;
  img.alt = '';
  img.setAttribute('aria-hidden', 'true');
  img.decoding = 'async';
  img.style.width = `${100 / width}%`;
  img.style.height = `${100 / (b.bottom - b.top)}%`;
  img.style.left = `${(-start / width) * 100}%`;
  img.style.top = `${(-b.top / (b.bottom - b.top)) * 100}%`;
  return img;
}

function makeHalf(src, side, cls, b) {
  const box = document.createElement('div');
  box.className = cls;
  box.dataset.side = side;
  box.append(makeTexture(src, side, b));
  return box;
}

export async function runArtBookTurn(figure, fromSrc, toSrc, dir = 1, boundsOverride = {}, onMounted = null) {
  const next = dir >= 0;
  const b = { ...DEFAULT_BOOK_BOUNDS, ...boundsOverride };

  const scene = document.createElement('div');
  scene.className = 'art-turn-scene';
  scene.setAttribute('aria-hidden', 'true');
  scene.style.perspective = `${Math.max(1200, figure.getBoundingClientRect().width * 2.6)}px`;

  const staticLeft = makeHalf(next ? fromSrc : toSrc, 'left', 'art-turn-static', b);
  const staticRight = makeHalf(next ? toSrc : fromSrc, 'right', 'art-turn-static', b);

  const castShadow = document.createElement('div');
  castShadow.className = 'art-turn-cast';
  (next ? staticRight : staticLeft).append(castShadow);

  const leaf = document.createElement('div');
  leaf.className = 'art-turn-leaf';
  leaf.dataset.direction = next ? 'next' : 'prev';

  const front = makeHalf(fromSrc, next ? 'right' : 'left', 'art-turn-face art-turn-front', b);
  const frontSheen = document.createElement('div');
  frontSheen.className = 'art-turn-sheen';
  front.append(frontSheen);

  const back = makeHalf(toSrc, next ? 'left' : 'right', 'art-turn-face art-turn-back', b);
  const backSheen = document.createElement('div');
  backSheen.className = 'art-turn-sheen';
  back.append(backSheen);

  leaf.append(front, back);
  scene.append(staticLeft, staticRight, leaf);

  let cancelled = false;
  let cleaned = false;
  let safetyTimer = 0;
  const anims = [];
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearTimeout(safetyTimer);
    scene.remove();
  };
  const handle = {
    scene,
    cancel() {
      cancelled = true;
      anims.forEach(a => a.cancel());
      cleanup();
    }
  };

  try {
    await Promise.race([
      Promise.all([...scene.querySelectorAll('img')].map(img => img.decode().catch(() => {}))),
      new Promise(r => setTimeout(r, 150))
    ]);
  } catch {
    cleanup();
    return { handle, finished: Promise.resolve(false) };
  }
  if (cancelled) {
    cleanup();
    return { handle, finished: Promise.resolve(false) };
  }

  figure.append(scene);
  if (typeof onMounted === 'function') onMounted();

  const angle = next ? -180 : 180;
  const leftW = b.gutter - b.left;
  const rightW = b.right - b.gutter;
  const endScale = next ? leftW / rightW : rightW / leftW;
  const easing = 'cubic-bezier(0.42, 0.04, 0.24, 1)';

  const leafAnim = leaf.animate([
    { transform: 'translateZ(2px) rotateY(0deg) scaleX(1)', boxShadow: '0 0 0 rgba(22,12,6,0)' },
    { offset: 0.5, transform: `translateZ(2px) rotateY(${angle / 2}deg) scaleX(${(1 + endScale) / 2})`, boxShadow: '0 14px 28px rgba(22,12,6,0.34)' },
    { transform: `translateZ(2px) rotateY(${angle}deg) scaleX(${endScale})`, boxShadow: '0 0 0 rgba(22,12,6,0)' }
  ], { duration: ART_TURN_DURATION, easing, fill: 'both' });

  const shadowAnim = castShadow.animate([
    { opacity: 0.28 },
    { opacity: 0.34, offset: 0.42 },
    { opacity: 0 }
  ], { duration: ART_TURN_DURATION, easing, fill: 'both' });

  const frontAnim = frontSheen.animate([
    { opacity: 0 },
    { opacity: 0.5, offset: 0.48 },
    { opacity: 0 }
  ], { duration: ART_TURN_DURATION, easing, fill: 'both' });

  const backAnim = backSheen.animate([
    { opacity: 0 },
    { opacity: 0.5, offset: 0.52 },
    { opacity: 0 }
  ], { duration: ART_TURN_DURATION, easing, fill: 'both' });

  anims.push(leafAnim, shadowAnim, frontAnim, backAnim);

  const finished = new Promise(resolve => {
    const done = ok => {
      cleanup();
      resolve(ok);
    };
    safetyTimer = setTimeout(() => done(true), ART_TURN_DURATION + 90);
    leafAnim.finished.then(() => done(true), () => done(false));
  });

  return { handle, finished };
}
