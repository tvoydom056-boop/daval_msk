export const BOOK_BOUNDS = Object.freeze({left:.04,top:.055,right:.96,bottom:.94,gutter:.5});
export const TURN_DURATION = 760;

export function setBookGeometry(figure, override = {}) {
  const bounds = {...BOOK_BOUNDS,...override};
  if (!Object.values(bounds).every(Number.isFinite) || !(0 <= bounds.left && bounds.left < bounds.gutter && bounds.gutter < bounds.right && bounds.right <= 1 && 0 <= bounds.top && bounds.top < bounds.bottom && bounds.bottom <= 1)) throw new RangeError('Invalid book page bounds');
  for (const [name,value] of Object.entries(bounds)) {
    figure.style.setProperty(`--leaf-${name}`,`${value * 100}%`);
    figure.dataset[name === 'gutter' ? 'gutter' : `page${name[0].toUpperCase()}${name.slice(1)}`] = String(value);
  }
  return bounds;
}

function texture(artwork, side, bounds) {
  const {left,right,top,bottom,gutter} = bounds;
  const start = side === 'left' ? left : gutter;
  const width = side === 'left' ? gutter - left : right - gutter;
  const image = document.createElement('img');
  image.className = 'turn-texture';
  image.src = artwork.full;
  image.width = artwork.width;
  image.height = artwork.height;
  image.alt = '';
  image.setAttribute('aria-hidden','true');
  image.decoding = 'async';
  Object.assign(image.style,{
    width:`${100 / width}%`,height:`${100 / (bottom - top)}%`,
    left:`${-start / width * 100}%`,top:`${-top / (bottom - top) * 100}%`,
  });
  return image;
}

function half(spread, side, className, bounds) {
  const node = document.createElement('div');
  node.className = className;
  node.dataset.spreadId = spread.id;
  node.dataset.side = side;
  node.append(texture(spread.artwork,side,bounds));
  return node;
}

export async function beginBookTurn(figure, from, to, direction, signal) {
  const next = direction === 'next';
  const bounds = Object.fromEntries(Object.entries(BOOK_BOUNDS).map(([name,value]) => [name,Number(figure.dataset[name === 'gutter' ? 'gutter' : `page${name[0].toUpperCase()}${name.slice(1)}`] ?? value)]));
  const scene = document.createElement('div');
  scene.className = 'book-turn-scene';
  scene.setAttribute('aria-hidden','true');
  scene.dataset.fromSpread = from.id;
  scene.dataset.toSpread = to.id;
  scene.dataset.turnDirection = direction;
  scene.style.perspective = `${Math.max(800,figure.getBoundingClientRect().width * 3.2)}px`;

  for (const side of ['left','right']) {
    const spread = (side === 'left') === next ? from : to;
    const stationary = half(spread,side,'turn-static-half',bounds);
    stationary.dataset.staticSide = side;
    scene.append(stationary);
  }
  const leaf = document.createElement('div');
  leaf.className = 'turn-leaf';
  leaf.dataset.turnLeaf = '';
  leaf.dataset.direction = direction;
  const front = half(from,next ? 'right' : 'left','turn-face turn-face-front',bounds);
  const back = half(to,next ? 'left' : 'right','turn-face turn-face-back',bounds);
  front.dataset.turnFace = 'front';
  back.dataset.turnFace = 'back';
  leaf.append(front,back);
  scene.append(leaf);

  let animation;
  let cancelled = Boolean(signal?.aborted);
  const remove = () => {scene.remove();signal?.removeEventListener('abort',cancel);};
  const cancel = () => {cancelled = true;animation?.cancel();remove();};
  signal?.addEventListener('abort',cancel,{once:true});
  try {
    await Promise.all([...scene.querySelectorAll('img')].map(image => image.decode()));
  } catch (error) {
    remove();
    if (cancelled) return null;
    throw error;
  }
  if (cancelled) {remove();return null;}
  figure.append(scene);

  const angle = next ? -180 : 180;
  const leftWidth = bounds.gutter - bounds.left;
  const rightWidth = bounds.right - bounds.gutter;
  const endScale = next ? leftWidth / rightWidth : rightWidth / leftWidth;
  animation = leaf.animate([
    {transform:'translateZ(2px) rotateY(0deg) scaleX(1)',boxShadow:'0 0 0 #241a1300'},
    {offset:.5,transform:`translateZ(2px) rotateY(${angle / 2}deg) scaleX(${(1 + endScale) / 2})`,boxShadow:'0 10px 22px #241a1338'},
    {transform:`translateZ(2px) rotateY(${angle}deg) scaleX(${endScale})`,boxShadow:'0 0 0 #241a1300'},
  ],{duration:TURN_DURATION,easing:'cubic-bezier(.45,0,.55,1)',fill:'both'});
  animation.id = 'book-leaf-turn';
  const finished = animation.finished.then(() => true,error => {
    if (error.name === 'AbortError') return false;
    throw error;
  });
  return {
    animation,finished,
    dispose(){animation.cancel();remove();},
    cancel,
  };
}
