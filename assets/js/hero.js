// Puts the crash test dummy into a headline section.
import { createDummy } from './dummy.js';
import { crumple } from './crumple.js';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const away = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const all = ['#1b46f5', '#ff4a22', '#ffc21a', '#fffdf5', '#00a85f', '#ff86bb'].map(rgb);

// Without a graphics card there is a picture of it instead. These are the edges of the pictures,
// measured in dummies from the point it sits on or hangs by.
const frames = { throw: [-0.8, -1.2, 0.75, 0.32], sit: [-0.65, -1.2, 0.85, 1.1], hang: [-0.7, -0.8, 1.05, 1.75] };
function still(hero, canvas, pose, tall, spot, lines) {
  const img = Object.assign(new Image(), { src: `/pose-${pose}.webp`, alt: '', className: 'hero-still' });
  const [left, top, right, bottom] = frames[pose];
  const place = () => {
    const W = canvas.clientWidth, H = canvas.clientHeight, S = (H * tall(W, H)) / 1.72, at = spot(W, H, S);
    const x = pose === 'throw' ? Math.min(W - S * 0.62, W * 0.78) : at.x;
    const l = lines(), y = pose === 'throw' ? H - S * 0.13 - (W < 900 ? hero.querySelector('.hero-foot').offsetHeight + 62 : 0) : pose === 'sit' ? l.top + l.size * 0.035 : at.y + S * 0.2;
    Object.assign(img.style, { left: `${x + left * S}px`, top: `${y + top * S}px`, width: `${(right - left) * S}px`, height: `${(bottom - top) * S}px` });
  };
  place();
  addEventListener('resize', place);
  canvas.replaceWith(img);
  Object.defineProperties(canvas, { clientWidth: { get: () => hero.clientWidth }, clientHeight: { get: () => hero.clientHeight } });
  canvas.getBoundingClientRect = () => hero.getBoundingClientRect();
}

export function startHero(hero, calm) {
  const canvas = hero.querySelector('canvas'), heading = hero.querySelector('.fit'), pose = hero.dataset.pose;
  const paper = rgb(getComputedStyle(hero).getPropertyValue('--bg').trim());
  const phone = () => canvas.clientWidth < 900;
  const lines = () => { const a = canvas.getBoundingClientRect(), b = heading.getBoundingClientRect(); return { top: b.top - a.top, bottom: b.bottom - a.top, size: parseFloat(getComputedStyle(heading).fontSize) }; };
  const sizes = { throw: () => (phone() ? 0.36 : 0.6), hang: () => (phone() ? 0.42 : 0.5), sit: (W, H) => Math.min(phone() ? 0.36 : 0.64, (lines().top / H) * 1.15) };
  // It sits where its legs can hang between two words.
  const gap = (W) => {
    const words = [...heading.querySelectorAll(':scope > span')].map((el) => el.getBoundingClientRect()), row = words.filter((r) => Math.abs(r.bottom - words[0].bottom) < r.height * 0.5), left = canvas.getBoundingClientRect().left;
    return row.length > 1 ? (row.at(-2).right + row.at(-1).left) / 2 - left : W * 0.66;
  };
  const foot = hero.querySelector('.hero-foot');
  const spots = { throw: (W) => ({ x: W * 0.66 }), hang: (W, H, S) => ({ x: W * (W < 600 ? 0.7 : 0.49), y: 70 + S * 0.14 }), sit: (W) => ({ x: gap(W) }) };
  const dummy = createDummy(canvas, {
    stage: hero, paper, calm, start: pose, tall: sizes[pose], spot: spots[pose],
    // On a phone the words are below the dummy, so the ground is above them.
    floor: () => (pose === 'throw' && phone() ? foot.offsetHeight + 62 : 0),
    ledge: () => { const l = lines(); return l.top + l.size * 0.035; },
    paints: all.filter((c) => away(c, paper) > 0.45).slice(0, 4),
    onHit: ({ x, y, speed, dx }) => { const box = canvas.getBoundingClientRect(); crumple(heading, x + box.left, y + box.top, Math.min(speed / 5.5, 1.15), dx); },
  });
  if (dummy) canvas.classList.add('ready');
  else still(hero, canvas, pose, sizes[pose], spots[pose], () => lines());
  return dummy;
}
