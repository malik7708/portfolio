import Lenis from 'lenis';
import { tween } from './tween.js';

const $ = (selector, el = document) => el.querySelector(selector);
const $$ = (selector, el = document) => [...el.querySelectorAll(selector)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Smooth scrolling and in-page links */
const lenis = calm ? null : new Lenis({ lerp: 0.12, autoRaf: true });
document.addEventListener('click', (e) => {
  const link = e.target.closest('a[href*="#"]');
  if (!link || e.ctrlKey || e.metaKey || e.shiftKey || link.pathname !== location.pathname) return;
  const target = document.getElementById(link.hash.slice(1));
  if (!target) return;
  e.preventDefault();
  setMenu(false);
  history.pushState(null, '', link.hash);
  const y = target.getBoundingClientRect().top + scrollY;
  if (lenis) lenis.scrollTo(y, { duration: 1.2 }); else scrollTo(0, y);
  target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
});

/* Header: slides away going down and returns going up */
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
const header = () => {
  const y = scrollY;
  if (Math.abs(y - lastY) < 6) return;
  top.classList.toggle('away', y > lastY && y > innerHeight * 0.4);
  lastY = y;
};
addEventListener('scroll', header, { passive: true });
header();
top.addEventListener('focusin', () => top.classList.remove('away'));

/* First screen: one project at a time, drawn from the bottom up. The bar under it is the clock. */
for (const show of $$('.show')) {
  const tabs = $$('.strip [data-href]', show), panes = $$('.pane', show).map((p) => $$('picture', p)), lineup = $('.lineup', show), strip = $('.strip', show), play = $('.strip-play', show);
  if (tabs.length < 2) continue;
  let at = 0, asked = 0;
  // A project's pictures are fetched one turn ahead.
  const fetchNext = (i) => { for (const pics of panes) { const pic = pics[i % tabs.length]; pic.classList.add('near'); $('img', pic).loading = 'eager'; } };
  const go = async (to) => {
    const i = (to + tabs.length) % tabs.length, turn = ++asked;
    if (i === at) return;
    fetchNext(i);
    await Promise.race([Promise.all(panes.map((pics) => $('img', pics[i]).decode().catch(() => {}))), new Promise((done) => setTimeout(done, 900))]);
    if (turn !== asked) return;
    for (const pics of panes) pics.forEach((pic, n) => { pic.classList.toggle('was-on', n === at); pic.classList.toggle('is-on', n === i); });
    at = i;
    tabs.forEach((t, n) => t.setAttribute('aria-pressed', String(n === i)));
    lineup.href = tabs[i].dataset.href;
    lineup.setAttribute('aria-label', `View project: ${$('strong', tabs[i]).textContent}`);
    if (strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: tabs[i].offsetLeft, behavior: calm ? 'auto' : 'smooth' });
    fetchNext(i + 1);
  };
  tabs.forEach((tab, i) => tab.addEventListener('click', () => go(i)));
  const stop = (stopped) => { show.classList.toggle('stopped', stopped); play.setAttribute('aria-label', stopped ? 'Play' : 'Pause'); };
  play.addEventListener('click', () => stop(!show.classList.contains('stopped')));
  // It rests while someone looks closer, or when it is off the screen.
  const rest = { pointer: false, focus: false, away: false };
  const check = () => show.classList.toggle('resting', Object.values(rest).some(Boolean));
  if (matchMedia('(hover: hover)').matches) for (const [name, is] of [['pointerenter', true], ['pointerleave', false]]) lineup.addEventListener(name, () => { rest.pointer = is; check(); });
  lineup.addEventListener('focusin', () => { rest.focus = lineup.matches(':focus-visible'); check(); });
  lineup.addEventListener('focusout', () => { rest.focus = false; check(); });
  new IntersectionObserver(([entry]) => { rest.away = !entry.isIntersecting; check(); }, { threshold: 0.35 }).observe(lineup);
  show.addEventListener('animationend', (e) => { if (e.animationName === 'fill') go(at + 1); });
  // Swiping on a phone
  let from = null;
  lineup.addEventListener('touchstart', (e) => { from = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
  lineup.addEventListener('touchend', (e) => {
    const x = e.changedTouches[0].clientX - from[0], y = e.changedTouches[0].clientY - from[1];
    if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.5) go(at + (x < 0 ? 1 : -1));
  }, { passive: true });
  // The other projects' pictures wait until the page has finished loading.
  const begin = () => setTimeout(() => {
    fetchNext(1);
    show.classList.add('ready');
    if (!calm) { show.classList.add('plays'); play.hidden = false; }
  }, 600);
  if (document.readyState === 'complete') begin(); else addEventListener('load', begin, { once: true });
}

/* Things are drawn once, when they come into view */
if (!calm) {
  const seen = new IntersectionObserver((list) => { for (const { target, isIntersecting } of list) if (isIntersecting) { target.classList.remove('wait'); seen.unobserve(target); } }, { threshold: 0.25 });
  for (const el of $$('.project .lineup, .shots, .phones, .stairs, .bars')) if (el.getBoundingClientRect().top > innerHeight * 0.9) { el.classList.add('wait'); seen.observe(el); }
  for (const fig of $$('.fig')) {
    fig.classList.add('wait');
    seen.observe(fig);
    // Pointing at one plays it again.
    fig.closest('a')?.addEventListener('pointerenter', () => { if (fig.classList.contains('wait')) return; fig.classList.add('wait'); setTimeout(() => fig.classList.remove('wait'), 420); });
  }

  // The phones move sideways with the page.
  const rows = $$('.phones ul');
  const drift = () => {
    for (const el of rows) {
      const box = el.getBoundingClientRect();
      if (box.bottom > 0 && box.top < innerHeight) el.style.setProperty('--d', ((box.top + box.height / 2 - innerHeight / 2) / innerHeight).toFixed(3));
    }
  };
  if (rows.length) { drift(); addEventListener('scroll', drift, { passive: true }); }

  // Opening a project: its main picture grows into the one at the top of the project's page.
  document.addEventListener('click', (e) => {
    const pane = e.target.closest('a.project, .show a.lineup')?.querySelector('.pane.pc');
    if (!pane || e.ctrlKey || e.metaKey || e.shiftKey) return;
    pane.style.viewTransitionName = 'lead';
  });
}

/* Things to try on the Services and testing pages */
if ($('[data-demo], .breaker')) import('./demos.js').then(({ startDemos }) => startDemos(calm));

/* What a guest sees and what gets checked */
for (const inspect of $$('.inspect')) {
  const range = $('input', inspect);
  const split = (v) => inspect.style.setProperty('--split', `${v}%`);
  if (innerWidth < 760) range.value = 22;
  const rest = Number(range.value);
  split(rest);
  let stop = () => {};
  range.addEventListener('input', () => { stop(); split(range.value); });
  if (calm) continue;
  split(100);
  const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { watch.disconnect(); stop = tween(100, rest, 1400, split); } }, { threshold: 0.45 });
  watch.observe(inspect);
}

/* Resize a site: drag the handle and let go, and it settles on the nearest screen */
for (const box of $$('.squeeze')) {
  const range = $('input', box), buttons = $$('.squeeze-sizes button', box);
  if (!range) continue;
  const stops = buttons.map((b) => [Number(b.dataset.width), b.dataset.size]);
  let width = 100, touched = false, stop = () => {};
  const draw = (w) => {
    width = w;
    box.style.setProperty('--w', `${w}%`);
    // Changes halfway between two screens, like a real page does.
    const size = (stops.findLast(([v], i) => i === 0 || w < Math.sqrt(v * stops[i - 1][0])) || stops[0])[1];
    if (size === box.dataset.size) return;
    box.dataset.size = size;
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.size === size));
  };
  const go = (w) => { stop(); touched = true; range.value = w; if (calm) draw(w); else stop = tween(width, w, 900, draw); };
  range.addEventListener('input', () => { stop(); touched = true; draw(Number(range.value)); });
  range.addEventListener('change', () => go(stops.find(([, size]) => size === box.dataset.size)[0]));
  // One arrow key moves one screen.
  range.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const at = stops.findIndex(([, size]) => size === box.dataset.size);
    go(stops[Math.min(Math.max(at + step, 0), stops.length - 1)][0]);
  });
  for (const b of buttons) b.addEventListener('click', () => go(Number(b.dataset.width)));
  // A small pull shows that it moves.
  if (calm) continue;
  const watch = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    watch.disconnect();
    if (touched) return;
    stop = tween(100, 84, 800, draw);
    setTimeout(() => { if (!touched) { stop(); stop = tween(width, 100, 900, draw); } }, 850);
  }, { threshold: 0.6 });
  watch.observe(box);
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
