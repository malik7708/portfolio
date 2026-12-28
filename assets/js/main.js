import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { joinLines, soften } from './crumple.js';

const $ = (selector, el = document) => el.querySelector(selector);
const $$ = (selector, el = document) => [...el.querySelectorAll(selector)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

/* Smooth scrolling and in-page links */
const lenis = calm ? null : new Lenis({ lerp: 0.11 });
if (lenis) {
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}
document.addEventListener('click', (e) => {
  const link = e.target.closest('a[href*="#"]');
  if (!link || e.ctrlKey || e.metaKey || e.shiftKey || link.pathname !== location.pathname) return;
  const target = document.getElementById(link.hash.slice(1));
  if (!target) return;
  e.preventDefault();
  setMenu(false);
  history.pushState(null, '', link.hash);
  const y = target.getBoundingClientRect().top + scrollY;
  if (lenis) lenis.scrollTo(y, { duration: 1.4 }); else scrollTo(0, y);
  target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
});

/* Header: slides away going down, returns going up, and matches the color under it */
const top = $('.top');
const menu = $('.menu-button');
function setMenu(open) {
  if (top.classList.contains('open') === open) return;
  top.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', open);
  menu.textContent = open ? 'Close' : 'Menu';
  if (lenis) open ? lenis.stop() : lenis.start();
}
menu.addEventListener('click', () => setMenu(!top.classList.contains('open')));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && top.classList.contains('open')) { setMenu(false); menu.focus(); }
});
const tones = $$('main .tone');
let tone = null;
function matchColor() {
  const under = tones.findLast((el) => { const r = el.getBoundingClientRect(); return r.top <= 32 && r.bottom > 32; }) || null;
  if (under === tone) return;
  tone = under;
  for (const [mine, theirs] of [['--bar', '--bg'], ['--bar-ink', '--ink']]) if (under) top.style.setProperty(mine, under.style.getPropertyValue(theirs)); else top.style.removeProperty(mine);
}
let lastY = scrollY;
addEventListener('scroll', () => {
  const y = scrollY;
  matchColor();
  if (Math.abs(y - lastY) < 6) return;
  top.classList.toggle('away', y > lastY && y > innerHeight * 0.4);
  top.classList.toggle('solid', y > innerHeight * 0.5 && !$('.stack'));
  lastY = y;
}, { passive: true });
matchColor();
top.addEventListener('focusin', () => top.classList.remove('away'));

/* The crash test dummy: loaded after the headline is on screen */
for (const hero of $$('.hero')) {
  if (!$('canvas', hero)) continue;
  const start = async () => {
    const [{ startHero }] = await Promise.all([import('./hero.js'), document.fonts.ready]);
    let dummy = null;
    try { dummy = startHero(hero, calm); } catch (err) { console.error(err); }
    if (!dummy || calm) return;
    if (hero.dataset.pose === 'throw') {
      const again = Object.assign(document.createElement('button'), { type: 'button', className: 'under', textContent: 'Throw it again' });
      again.addEventListener('click', () => dummy.throwAgain());
      ($('.acts', hero) || $('.hero-foot', hero)).append(again);
    }
    if (hero.dataset.pose === 'hang' && lenis) lenis.on('scroll', ({ velocity }) => dummy.push(velocity * 0.25));
  };
  requestAnimationFrame(() => setTimeout(start, 350));
}
if (!calm && matchMedia('(hover: hover)').matches) for (const name of $$('.soft')) soften(name);

/* Color panels: the next one crushes the one before it against the top of the window */
if (!calm) for (const stack of $$('.stack')) {
  const panels = [...stack.children].filter((el) => el.matches('.panel') || (el.matches('.hero') && el.nextElementSibling?.matches('.panel')));
  const inner = panels.map((p) => p.firstElementChild);
  const crush = () => {
    const boxes = panels.map((p) => p.getBoundingClientRect());
    panels.forEach((p, i) => {
      if (i === panels.length - 1) return;
      const left = Math.min(1, Math.max(0, (boxes[i + 1].top - boxes[i].top) / boxes[i].height));
      inner[i].style.transform = left < 1 ? `scaleY(${left.toFixed(4)})` : '';
      inner[i].style.visibility = left < 0.002 ? 'hidden' : '';
    });
  };
  addEventListener('scroll', crush, { passive: true });
  addEventListener('resize', crush);
  crush();
  // A crushed panel is still "in view" for the browser, so bring it back when a link in it gets the focus.
  stack.addEventListener('focusin', (e) => {
    const at = panels.findIndex((p) => p.contains(e.target));
    if (at < 0 || !e.target.matches(':focus-visible')) return;
    const y = stack.offsetTop + panels.slice(0, at).reduce((sum, p) => sum + p.offsetHeight, 0);
    if (Math.abs(scrollY - y) > 4) { if (lenis) lenis.scrollTo(y, { immediate: true }); else scrollTo(0, y); }
  });
}

/* Work: the band you point at springs open */
if (matchMedia('(hover: hover) and (min-width: 900px)').matches) for (const list of $$('.bands ul')) {
  const bands = [...list.children];
  const open = (band) => { if (band && !band.classList.contains('open')) for (const b of bands) b.classList.toggle('open', b === band); };
  list.addEventListener('pointermove', (e) => open(e.target.closest('.band')));
  list.addEventListener('focusin', (e) => open(e.target.closest('.band')));
  setTimeout(() => { for (const img of $$('img', list)) img.loading = 'eager'; }, 1200);
}

/* Stages: titles stretch to full width as they reach the middle of the window */
const stages = $$('.stages .fit');
if (stages.length && !calm) {
  for (const el of stages) { joinLines(el); el.classList.add('squashable'); }
  const stretch = () => {
    const boxes = stages.map((el) => el.getBoundingClientRect());
    stages.forEach((el, i) => {
      const { top: y, height } = boxes[i];
      if (y > innerHeight + 50 || y + height < -50) return;
      const off = Math.min(1, Math.abs(y + height / 2 - innerHeight * 0.5) / (innerHeight * 0.5));
      el.style.setProperty('--squash', (1 - 0.5 * gsap.parseEase('power1.inOut')(off)).toFixed(3));
    });
  };
  addEventListener('scroll', stretch, { passive: true });
  addEventListener('resize', stretch);
  stretch();
}

/* Contact: what someone types is crushed until it fits the field */
for (const input of $$('.squash')) {
  const ruler = document.createElement('span');
  ruler.className = 'squash';
  Object.assign(ruler.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre', transition: 'none', left: '0', top: '0' });
  ruler.setAttribute('aria-hidden', 'true');
  const squeeze = () => {
    ruler.textContent = input.value;
    document.body.append(ruler);
    const [narrow, wide] = [50, 118].map((n) => { ruler.style.setProperty('--squeeze', `${n}%`); return ruler.getBoundingClientRect().width; });
    ruler.remove();
    const room = input.clientWidth - 8;
    input.style.setProperty('--squeeze', `${wide <= room ? 118 : Math.max(50, 50 + (68 * (room - narrow)) / (wide - narrow)).toFixed(1)}%`);
  };
  input.addEventListener('input', squeeze);
  addEventListener('resize', squeeze);
}

/* Things to try on the Services and Crash test pages */
if ($('[data-demo], .breaker')) import('./demos.js').then(({ startDemos }) => startDemos(calm));

/* Guest view / attacker view */
for (const inspect of $$('.inspect')) {
  const range = $('input', inspect);
  const split = (v) => inspect.style.setProperty('--split', `${v}%`);
  if (innerWidth < 700) range.value = 22;
  const rest = Number(range.value);
  let touched = false;
  range.addEventListener('input', () => { touched = true; split(range.value); });
  split(rest);
  if (!calm) {
    ScrollTrigger.create({
      trigger: inspect, start: 'top 80%', end: 'top 12%', scrub: true,
      onUpdate: (s) => { if (!touched) split(100 - (100 - rest) * gsap.parseEase('power2.inOut')(s.progress)); },
    });
    split(100);
  }
}

/* Resize a site: drag the handle and let go, and it settles on the nearest screen */
for (const box of $$('.squeeze')) {
  const range = $('input', box), buttons = $$('.squeeze-sizes button', box);
  if (!range) continue;
  const stops = buttons.map((b) => [Number(b.dataset.width), b.dataset.size]);
  const now = { w: 100 };
  let touched = false;
  const draw = () => {
    box.style.setProperty('--w', `${now.w}%`);
    // Changes halfway between two screens, like a real page does.
    const size = (stops.findLast(([w], i) => i === 0 || now.w < Math.sqrt(w * stops[i - 1][0])) || stops[0])[1];
    if (size === box.dataset.size) return;
    box.dataset.size = size;
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.size === size));
  };
  const go = (w) => {
    gsap.killTweensOf(now);
    range.value = w;
    if (calm) { now.w = w; draw(); } else gsap.to(now, { w, duration: 0.9, ease: 'elastic.out(1, .6)', onUpdate: draw });
  };
  range.addEventListener('input', () => { touched = true; gsap.killTweensOf(now); now.w = Number(range.value); draw(); });
  range.addEventListener('change', () => go(stops.find(([, size]) => size === box.dataset.size)[0]));
  // One arrow key moves one screen.
  range.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    touched = true;
    const at = stops.findIndex(([, size]) => size === box.dataset.size);
    go(stops[Math.min(Math.max(at + step, 0), stops.length - 1)][0]);
  });
  for (const b of buttons) b.addEventListener('click', () => { touched = true; go(Number(b.dataset.width)); });
  // A small pull shows that it moves.
  if (!calm) ScrollTrigger.create({ trigger: box, start: 'center 70%', once: true, onEnter: () => { if (!touched) gsap.timeline({ onUpdate: () => touched || draw() }).to(now, { w: 86, duration: 0.5, ease: 'power2.out' }).to(now, { w: 100, duration: 0.9, ease: 'elastic.out(1, .5)' }); } });
}

if (!calm) {
  /* The introduction darkens word by word as you read */
  for (const intro of $$('.intro')) {
    const words = $$('span', intro);
    gsap.fromTo(words, { '--read': '0%' }, {
      '--read': '100%', stagger: 0.1, ease: 'none',
      scrollTrigger: { trigger: intro, start: 'top 80%', end: 'bottom 55%', scrub: 0.4 },
    });
  }

  /* A project's page: the tablet and the phone jump out from behind the computer */
  for (const tile of $$('.project-lead .tile')) {
    const pc = $('.pc', tile);
    if (!pc) continue;
    const { left, width } = pc.getBoundingClientRect();
    for (const el of $$('.tab, .cell', tile)) {
      const box = el.getBoundingClientRect();
      gsap.from(el, { x: (left + width / 2 - box.left - box.width / 2) * 0.62, y: -box.height * 0.18, scale: 0.8, duration: 1, delay: 0.35, ease: 'back.out(1.7)' });
    }
  }
}

/* Pages load as soon as someone points at a link, so changing pages feels instant */
const fetched = new Set([location.href]);
document.addEventListener('pointerover', (e) => {
  const link = e.target.closest('a[href^="/"]');
  if (!link || link.target || fetched.has(link.href) || /^\/(admin|files|img)\b/.test(link.pathname)) return;
  fetched.add(link.href);
  document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', href: link.href }));
});

/* Contact and comment forms */
for (const form of $$('.send-form')) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = $('button', form);
    const status = $('.form-status', form);
    const showErrors = (errors = {}) => {
      for (const field of $$('.field', form)) {
        const input = $('input, textarea', field);
        $('.field-error', field).textContent = errors[input.name] || '';
        if (errors[input.name]) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      }
      $('[aria-invalid="true"]', form)?.focus();
    };
    showErrors();
    status.textContent = '';
    button.disabled = true;
    try {
      const res = await fetch(form.action, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const reply = await res.json();
      if (res.ok) { form.reset(); form.classList.add('sent'); status.textContent = form.dataset.thanks; }
      else if (reply.errors && Object.keys(reply.errors).length) showErrors(reply.errors);
      else status.textContent = reply.error;
    } catch {
      status.textContent = 'The message didn’t go through. Check your connection and send it again.';
    } finally {
      button.disabled = false;
    }
  });
}

/* Google Analytics, only when an ID is set in the panel */
const analytics = $('script[data-analytics]')?.dataset.analytics;
if (analytics) {
  window.dataLayer = [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); }; // Google reads the arguments object itself
  window.gtag('js', new Date());
  window.gtag('config', analytics);
  document.head.append(Object.assign(document.createElement('script'), { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${analytics}` }));
}

document.fonts.ready.then(() => ScrollTrigger.refresh());
