import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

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

/* Header: slides away going down, returns going up */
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
let lastY = scrollY;
addEventListener('scroll', () => {
  const y = scrollY;
  if (Math.abs(y - lastY) < 6) return;
  top.classList.toggle('away', y > lastY && y > innerHeight * 0.5);
  top.classList.toggle('solid', y > innerHeight * 0.85);
  lastY = y;
}, { passive: true });
top.addEventListener('focusin', () => top.classList.remove('away'));

/* Lights: one switch for the whole site, remembered in a cookie the server reads */
const root = document.documentElement;
const saved = document.cookie.match(/(?:^|; )lights=(on|off)/)?.[1] || root.dataset.lights;
root.dataset.lights = saved;
let wall = null;
function setLights(value, remember = true) {
  root.dataset.lights = value;
  for (const b of $$('.lights')) b.textContent = value === 'on' ? 'Lights off' : 'Lights on';
  const tint = $('meta[name="theme-color"]');
  tint.content = value === 'on' ? tint.dataset.on : tint.dataset.off;
  if (remember) document.cookie = `lights=${value}; path=/; max-age=31536000; samesite=lax`;
  wall?.lights(value === 'on');
}
if ($('.lights')) setLights(saved, false);
for (const b of $$('.lights')) b.addEventListener('click', () => setLights(root.dataset.lights === 'on' ? 'off' : 'on'));

/* Hero wall: loaded after the text is on screen */
const canvas = $('.hero canvas');
if (canvas) {
  const start = async () => {
    const { word } = canvas.dataset;
    // The small Urdu file only holds پکا; other Urdu words use the full one.
    const urdu = /^[پکا\s]*$/.test(word) ? 'Nastaliq' : '"Nastaliq Full"';
    const family = `${urdu}, Schibsted, serif`;
    const [{ createWall }] = await Promise.all([import('./wall.js'), document.fonts.load(`500 100px ${urdu}`, word), document.fonts.load('500 100px Schibsted', word)]);
    try { wall = createWall(canvas, { word, family, dark: root.dataset.lights === 'off', calm }); } catch (err) { console.error(err); }
    if (!wall) { canvas.closest('.hero').classList.add('plain'); return; }
    canvas.classList.add('ready');
    const knock = $('.knock');
    if (!calm && knock) {
      knock.hidden = false;
      knock.addEventListener('click', async () => {
        if (knock.getAttribute('aria-disabled')) return;
        knock.setAttribute('aria-disabled', 'true');
        knock.textContent = 'Rebuilding it';
        await wall.knockDown();
        knock.removeAttribute('aria-disabled');
        knock.textContent = 'Break it again';
      });
    }
    if (!calm) ScrollTrigger.create({ trigger: '.hero', start: 'top top', end: 'bottom top', onUpdate: (t) => wall.scroll(t.progress) });
  };
  requestAnimationFrame(() => setTimeout(start, 0));
}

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

/* Resize a site: drag the brick and let go, and it settles on the nearest screen */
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
      scrollTrigger: { trigger: intro, start: 'top 75%', end: 'bottom 50%', scrub: 0.4 },
    });
  }

  /* Work: the tablet and the phone step out from behind the computer */
  for (const tile of $$('.tile')) {
    const pc = $('.pc', tile);
    if (!pc) continue;
    const { left, width } = pc.getBoundingClientRect();
    const lead = Boolean(tile.closest('.case-lead'));
    for (const el of $$('.tab, .cell', tile)) {
      const box = el.getBoundingClientRect();
      const behind = { x: (left + width / 2 - box.left - box.width / 2) * 0.62, y: -box.height * 0.18, scale: 0.86 };
      const place = { x: 0, y: 0, scale: 1 };
      // At the top of a project page nothing has been scrolled yet, so it plays by itself.
      if (lead) gsap.fromTo(el, behind, { ...place, duration: 1.1, delay: 0.25, ease: 'back.out(1.4)' });
      else gsap.fromTo(el, behind, { ...place, ease: 'power2.out', scrollTrigger: { trigger: tile, start: 'top 85%', end: 'center 55%', scrub: 0.5 } });
    }
  }

  /* Tools: a preview follows the cursor */
  if (matchMedia('(hover: hover) and (min-width: 900px)').matches) for (const preview of $$('.preview')) {
    const x = gsap.quickTo(preview, 'x', { duration: 0.5, ease: 'power3' });
    const y = gsap.quickTo(preview, 'y', { duration: 0.5, ease: 'power3' });
    const lean = gsap.quickTo(preview, 'rotation', { duration: 0.6, ease: 'power3' });
    const list = $('ul', preview.parentElement);
    let shown = null;
    gsap.set(preview, { scale: 0.6, autoAlpha: 0 });
    list.addEventListener('pointermove', (e) => {
      const row = e.target.closest('li');
      const picture = row && $(`[data-for="${row.dataset.slug}"]`, preview);
      if (picture !== shown) {
        for (const p of preview.children) p.classList.toggle('on', p === picture);
        gsap.to(preview, { scale: picture ? 1 : 0.6, autoAlpha: picture ? 1 : 0, duration: 0.35, ease: 'power3.out', overwrite: 'auto' });
        shown = picture;
      }
      // Stays in the empty column on the left, so it never covers the text.
      const edge = list.getBoundingClientRect().left - preview.offsetWidth - 48;
      x(edge + (e.clientX / innerWidth - 1) * 40); y(e.clientY - preview.offsetHeight / 2); lean(gsap.utils.clamp(-4, 4, e.movementX * 0.4));
    });
    list.addEventListener('pointerleave', () => { shown = null; gsap.to(preview, { scale: 0.6, autoAlpha: 0, duration: 0.25, overwrite: 'auto' }); });
  }
}

/* Page changes: the clicked picture grows into the project page; pages load on hover */
const fetched = new Set([location.href]);
document.addEventListener('pointerover', (e) => {
  const link = e.target.closest('a[href^="/work/"]');
  if (!link || fetched.has(link.href)) return;
  fetched.add(link.href);
  document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', href: link.href }));
});
document.addEventListener('click', (e) => {
  const link = e.target.closest('a[href^="/work/"]');
  if (!link || e.ctrlKey || e.metaKey || e.shiftKey) return;
  $('.case-lead')?.style.setProperty('view-transition-name', 'none');
  const tile = $('.tile', link);
  if (tile) tile.style.viewTransitionName = 'tile';
});
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  for (const el of $$('[style*="view-transition-name"]')) el.style.viewTransitionName = '';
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
      if (res.ok) { form.reset(); status.textContent = form.dataset.thanks; }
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
