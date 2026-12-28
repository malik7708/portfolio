// Headlines that crumple where something hits them, and spring back.
import gsap from 'gsap';

/** Puts every letter in its own element, once. Screen readers keep reading the whole text. */
export function letters(heading) {
  const have = heading.querySelectorAll('b');
  if (have.length) return [...have];
  heading.setAttribute('aria-label', heading.textContent.replace(/\s+/g, ' ').trim());
  for (const word of heading.querySelectorAll(':scope > span')) {
    word.setAttribute('aria-hidden', 'true');
    word.replaceChildren(...[...word.textContent].map((c) => Object.assign(document.createElement('b'), { textContent: c })));
  }
  const all = [...heading.querySelectorAll('b')];
  const measure = () => {
    for (const el of all) el.style.removeProperty('--room-for');
    const sizes = all.map((el) => el.getBoundingClientRect().width / parseFloat(getComputedStyle(el).fontSize));
    all.forEach((el, i) => el.style.setProperty('--room-for', `${sizes[i].toFixed(4)}em`));
  };
  measure();
  // The words are stretched differently on a phone.
  matchMedia('(max-width: 899px)').addEventListener('change', measure);
  return all;
}

/** Joins the words of each line, so a whole line can be stretched without its words moving apart. */
export function joinLines(heading) {
  const words = [...heading.children], phone = matchMedia('(max-width: 899px)');
  const join = () => {
    const lines = [[]];
    for (const el of words) { lines.at(-1).push(el); if (phone.matches ? 'n' in el.dataset : 'w' in el.dataset) lines.push([]); }
    heading.replaceChildren(...lines.map((line) => { const el = line[0].cloneNode(); el.className = 'line'; el.textContent = line.map((w) => w.textContent).join('').trim(); return el; }));
  };
  join();
  phone.addEventListener('change', join);
}

/** A blow at x, y (in the window). Letters close to it are crushed and thrown off their line. */
export function crumple(heading, x, y, force = 1, dx = 0) {
  const size = parseFloat(getComputedStyle(heading).fontSize), reach = size * (0.75 + force * 0.5);
  const near = letters(heading).map((el) => { const r = el.getBoundingClientRect(); return { el, x: r.left + r.width / 2 - x, y: r.top + r.height / 2 - y }; });
  for (const { el, x: ox, y: oy } of near) {
    const d = Math.hypot(ox, oy * 0.9), f = Math.max(0, 1 - d / reach) * Math.min(1, force);
    if (!f) continue;
    gsap.timeline({ defaults: { overwrite: 'auto' } })
      .to(el, { '--k': 1 - 0.62 * f, x: Math.sign(ox || dx || 1) * f * size * 0.1, y: (oy > 0 ? 1 : -1) * f * size * 0.13, rotation: (ox > 0 ? 1 : -1) * f * (10 + Math.random() * 16), duration: 0.07, ease: 'power3.out' })
      .to(el, { '--k': 1, x: 0, y: 0, rotation: 0, duration: 1.5 + Math.random() * 0.5, ease: 'elastic.out(1, .38)', delay: 0.16 + (1 - f) * 0.08 });
  }
}

/** Letters give way under the pointer. */
export function soften(heading) {
  const all = letters(heading);
  let places = [];
  const measure = () => { places = all.map((el) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; }); };
  heading.addEventListener('pointerenter', measure);
  heading.addEventListener('pointermove', (e) => {
    const reach = heading.offsetWidth * 0.16;
    all.forEach((el, i) => gsap.to(el, { '--k': 1 - 0.55 * Math.max(0, 1 - Math.abs(places[i] - e.clientX) / reach), duration: 0.25, overwrite: true }));
  });
  heading.addEventListener('pointerleave', () => gsap.to(all, { '--k': 1, duration: 1.4, ease: 'elastic.out(1, .4)', overwrite: true }));
}
