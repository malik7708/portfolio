// The things people can try on the Services and Crash test pages. All of it runs in the
// browser; nothing typed here is sent anywhere.
import gsap from 'gsap';

const $ = (selector, el = document) => el.querySelector(selector);
const $$ = (selector, el = document) => [...el.querySelectorAll(selector)];
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/* A restaurant's orders: each click moves one along, and paid ones are added up */
function orders(box, calm) {
  const steps = ['New', 'Cooking', 'Served', 'Paid'], out = $('output', box), sum = { now: 0 };
  box.addEventListener('click', (e) => {
    const order = e.target.closest('button');
    if (!order) return;
    const step = (Number(order.dataset.step) + 1) % steps.length;
    order.dataset.step = step;
    order.style.setProperty('--step', step);
    $('em', order).textContent = steps[step];
    const total = $$('button', box).filter((b) => b.dataset.step === '3').reduce((n, b) => n + Number(b.dataset.price), 0);
    if (calm) out.textContent = `$${total}`;
    else gsap.to(sum, { now: total, duration: 0.5, ease: 'power2.out', overwrite: true, onUpdate: () => { out.textContent = `$${Math.round(sum.now)}`; } });
  });
}

/* A password and how long it lasts against a machine that guesses 10 billion times a second */
const common = /pass|word|admin|login|welcome|letmein|qwert|asdf|zxcv|abc|123|love|dragon|monkey|football|baseball|sunshine|princess|fluffy|iloveyou|summer|winter|spring|(19|20)\d\d/i;
function password(box) {
  const input = $('input', box), out = $('strong', box);
  const units = [[31_557_600, 'year'], [86_400, 'day'], [3600, 'hour'], [60, 'minute'], [1, 'second']];
  const say = (seconds) => {
    if (seconds < 1) return 'under a second';
    if (seconds > 31_557_600 * 1e6) return 'longer than you’ll live';
    const [size, name] = units.find(([n]) => seconds >= n), n = Math.floor(seconds / size);
    return `${n.toLocaleString('en-US')} ${name}${n === 1 ? '' : 's'}`;
  };
  const rate = () => {
    const v = input.value;
    const rules = { length: v.length >= 12, mixed: /[a-z]/.test(v) && /[A-Z]/.test(v), digit: /\d/.test(v), symbol: /[^A-Za-z0-9]/.test(v), common: v.length > 0 && !common.test(v) };
    for (const li of $$('[data-rule]', box)) { li.classList.toggle('ok', rules[li.dataset.rule]); }
    const pool = (/[a-z]/.test(v) ? 26 : 0) + (/[A-Z]/.test(v) ? 26 : 0) + (/\d/.test(v) ? 10 : 0) + (rules.symbol ? 33 : 0);
    // A word from the attackers' lists is tried first, so it hardly counts. Neither do repeated letters.
    const plain = v.replace(new RegExp(common.source, 'gi'), '#').replace(/(.)\1+/g, '$1');
    const seconds = v ? (pool || 1) ** plain.length / 2 / 1e10 : 0;
    out.textContent = say(seconds);
    out.style.setProperty('--tough', `${Math.min(125, Math.max(55, 55 + Math.log10(Math.max(seconds, 1)) * 4.6)).toFixed(0)}%`);
  };
  input.addEventListener('input', rate);
}

/* A messy customer list, and the script that cleans it */
function cleanup(box, calm) {
  const button = $('button', box), hint = $('[role="status"]', box), rows = $$('tbody tr', box);
  const cells = $$('td', box), messy = cells.map((c) => c.textContent);
  let clean = false;
  button.addEventListener('click', async () => {
    button.disabled = true;
    if (clean) {
      cells.forEach((c, i) => { c.textContent = messy[i]; });
      for (const r of rows) { r.hidden = false; r.classList.remove('gone'); }
    } else {
      for (const row of rows) {
        row.classList.add('hit');
        if (!calm) await wait(170);
        if ('double' in row.dataset) row.classList.add('gone');
        else for (const c of row.children) c.textContent = c.dataset.clean;
        if (!calm) await wait(120);
        row.classList.remove('hit');
      }
      if (!calm) await wait(250);
      for (const r of rows) r.hidden = r.classList.contains('gone');
    }
    clean = !clean;
    button.textContent = clean ? 'Make a mess again' : 'Run the script';
    hint.textContent = clean ? '3 customers, 2 duplicates removed' : '5 messy rows';
    button.disabled = false;
  });
}

/* Two forms take the same hits. What happens to the weak one happens on real sites every day. */
const usual = { name: 'Dana Reyes', message: 'Can you fix our checkout?', note: 'Ready for a test.', send: 'Send' };
const longName = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(4);
const attack = '<script>steal(cards)</script>';
const tests = {
  empty: {
    weak: { name: '', message: '', note: 'Thanks! Your message was sent.', verdict: 'It mailed you a blank message. So will every bot that finds it.' },
    strong: { name: '', message: '', errors: { name: 'Enter your name.', message: 'Tell us what you need.' }, note: '', verdict: 'Nothing goes out until it’s filled in.' },
  },
  long: {
    weak: { name: longName, spill: true, note: '', verdict: 'The name ran off the page and took the layout with it.' },
    strong: { name: `${longName.slice(0, 60)}`, wrap: true, note: '60 of 60 characters', verdict: 'It wraps, and stops at a sensible length.' },
  },
  double: {
    weak: { note: 'Sent. Sent. Sent. Sent. Sent. Sent. Sent.', verdict: 'Seven clicks, seven orders. Good luck with the refunds.' },
    strong: { send: 'Sending', off: true, note: 'Sending once.', verdict: 'The first click counts. The button sits out the rest.' },
  },
  script: {
    weak: { message: '', pop: 'Hi from the attacker. I’m running on your page now.', note: '', verdict: 'Your visitor’s browser just ran a stranger’s code.' },
    strong: { message: attack, note: 'Saved as plain text.', verdict: 'It’s only text here. It never gets to run.' },
  },
  offline: {
    weak: { name: '', message: '', note: 'Something went wrong.', verdict: 'Everything your customer typed is gone.' },
    strong: { send: 'Send again', note: 'You’re offline. We kept what you wrote.', verdict: 'They tap once when the signal is back.' },
  },
  zoom: {
    weak: { zoom: 'fixed', note: 'Ready for a test.', verdict: 'Lines land on top of each other. Nobody can read it.' },
    strong: { zoom: 'fluid', note: 'Ready for a test.', verdict: 'Everything grows, nothing overlaps.' },
  },
};
function breaker(box) {
  const rigs = Object.fromEntries($$('.rig', box).map((r) => [r.dataset.rig, r])), buttons = $$('[data-test]', box), reset = $('.breaker-reset', box);
  const hits = new Set();
  const part = (rig, name) => $(`[data-part="${name}"]`, rig);
  const show = (rig, state = {}) => {
    const now = { ...usual, ...state };
    for (const name of ['name', 'message', 'note', 'send']) part(rig, name).textContent = now[name] || (['name', 'message'].includes(name) ? '\u00a0' : '');
    for (const [name, text] of Object.entries(state.errors || {})) part(rig, name).append(Object.assign(document.createElement('span'), { className: 'rig-error', textContent: text }));
    part(rig, 'name').style.cssText = state.spill ? 'white-space:nowrap;position:relative;z-index:2;color:#d3240c' : state.wrap ? 'overflow-wrap:anywhere' : '';
    rig.classList.toggle('is-spilling', Boolean(state.spill));
    part(rig, 'send').classList.toggle('is-off', Boolean(state.off));
    $('.rig-pop', rig)?.remove();
    if (state.pop) $('.rig-card', rig).append(Object.assign(document.createElement('div'), { className: 'rig-pop', textContent: state.pop }));
    for (const el of $$('.rig-row b, .rig-row > span, .rig-note', rig)) [el.style.fontSize, el.style.lineHeight] = state.zoom === 'fixed' ? ['2.3rem', '1.15rem'] : state.zoom === 'fluid' ? ['2rem', '1.2'] : ['', ''];
    part(rig, 'verdict').textContent = state.verdict || '';
  };
  box.addEventListener('click', (e) => {
    const button = e.target.closest('[data-test]');
    if (!button) return;
    const { test } = button.dataset;
    hits.add(test);
    for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
    rigs.weak.dataset.hits = hits.size;
    rigs.weak.style.setProperty('--hits', hits.size);
    show(rigs.weak, tests[test].weak);
    show(rigs.strong, tests[test].strong);
    reset.hidden = false;
  });
  reset.addEventListener('click', () => {
    hits.clear();
    delete rigs.weak.dataset.hits;
    for (const b of buttons) b.removeAttribute('aria-pressed');
    for (const rig of Object.values(rigs)) show(rig);
    reset.hidden = true;
    buttons[0].focus({ preventScroll: true });
  });
}

export function startDemos(calm) {
  const kinds = { orders, password, cleanup };
  for (const el of $$('[data-demo]')) kinds[el.dataset.demo]?.(el, calm);
  for (const el of $$('.breaker')) breaker(el);
}
