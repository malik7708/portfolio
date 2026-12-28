// Small building blocks shared by the panel and the editor.
import { swatches } from '../../src/theme.js';
import Sortable from 'sortablejs';

export const $ = (selector, from = document) => from.querySelector(selector);
export const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const meta = (name) => $(`meta[name="${name}"]`)?.content || '';
const props = new Set(['value', 'checked', 'disabled', 'selected', 'hidden', 'innerHTML', 'textContent', 'multiple', 'indeterminate']);

/** Makes an element: h('button', { class: 'btn', onclick: save }, 'Save'). */
export function h(tag, attributes = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (props.has(key)) el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...kids.flat(3).filter((k) => k !== null && k !== undefined && k !== false && k !== ''));
  if ('value' in attributes && tag === 'select') el.value = attributes.value;
  return el;
}
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `${meta('icons')}#${name}`);
  svg.append(use);
  return svg;
}
export const iconButton = (name, label, onclick, more = {}) => h('button', { type: 'button', class: 'btn plain square', 'aria-label': label, title: label, onclick, ...more }, icon(name));

export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(`/admin/api${path}`, { method, headers: { 'x-csrf': meta('csrf'), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw Object.assign(new Error('The server did not answer. Check that the site is running.'), { errors: {}, offline: true }); }
  const reply = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(reply.error || Object.values(reply.errors || {})[0] || 'Something went wrong. Try again.'), { status: res.status, errors: reply.errors || {} });
  return reply;
}

/** Sends one file as it is, and reports how much has gone. */
export function sendFile(file, progress) {
  return new Promise((done, fail) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/admin/api/media?filename=${encodeURIComponent(file.name)}`);
    xhr.setRequestHeader('x-csrf', meta('csrf'));
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = (e) => progress?.(e.total ? e.loaded / e.total : 0);
    xhr.onerror = () => fail(new Error('The upload stopped. Try again.'));
    xhr.onload = () => {
      let reply = {};
      try { reply = JSON.parse(xhr.responseText); } catch { /* an error page instead of an answer */ }
      if (xhr.status === 201) done(reply); else fail(new Error(reply.error || 'This file could not be uploaded.'));
    };
    xhr.send(file);
  });
}

let toastTimer;
export function toast(text, wrong = false, action = null) {
  $('.toast')?.remove();
  clearTimeout(toastTimer);
  const el = h('div', { class: `toast${wrong ? ' wrong' : ''}`, role: wrong ? 'alert' : 'status' }, text, action && h('button', { type: 'button', onclick: () => { el.remove(); action[1](); } }, action[0]));
  // An open dialog covers everything outside it, so the message goes inside.
  ($$('dialog[open]').at(-1) || document.body).append(el);
  toastTimer = setTimeout(() => el.remove(), wrong || action ? 7000 : 3000);
}
export const complain = (err) => toast(err.message, true);

export function dialog(title, body, { actions = [], kind = '', onclose } = {}) {
  const el = h('dialog', { class: `dialog ${kind}`, 'aria-label': title },
    h('header', {}, h('h2', {}, title), iconButton('x', 'Close', () => el.close())), h('div', { class: 'dialog-body' }, body), actions.length > 0 && h('footer', {}, actions));
  el.addEventListener('close', () => { const note = $('.toast', el); if (note) document.body.append(note); el.remove(); onclose?.(); });
  el.addEventListener('mousedown', (e) => { if (e.target === el) el.close(); });
  document.body.append(el);
  el.showModal();
  return el;
}
export const ask = (text, yes = 'Delete') => new Promise((done) => {
  let answer = false;
  const el = dialog(yes, h('p', {}, text), { kind: 'small', onclose: () => done(answer), actions: [h('button', { type: 'button', class: 'btn', onclick: () => el.close() }, 'Cancel'), h('button', { type: 'button', class: 'btn main', onclick: () => { answer = true; el.close(); } }, yes)] });
});

/** Turns the panel dark or light, and remembers it. */
export function setLights(value) {
  document.documentElement.dataset.lights = value;
  document.cookie = `lights=${value}; path=/; max-age=31536000; samesite=lax`;
  for (const button of $$('[data-lights]:not(html)')) button.textContent = value === 'off' ? 'Lights on' : 'Lights off';
}

/** A text field that suggests pages while you type. */
export function linkInput(value, change, more = {}) {
  const list = h('div', { class: 'suggest', role: 'listbox', hidden: true });
  let turn = 0, timer;
  const input = h('input', { type: 'text', value: value || '', placeholder: 'Search pages or paste a link', autocomplete: 'off', role: 'combobox', 'aria-expanded': 'false', ...more });
  const hide = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); };
  const find = async () => {
    const mine = ++turn, q = input.value.trim();
    if (/^(https?:|mailto:|tel:|#)/.test(q)) return hide();
    const found = await api('GET', `/links?q=${encodeURIComponent(q.replace(/^\//, ''))}`).catch(() => []);
    if (mine !== turn || !input.matches(':focus')) return undefined;
    list.replaceChildren(...found.map((f) => h('button', { type: 'button', role: 'option', tabindex: '-1', onmousedown: (e) => { e.preventDefault(); input.value = f.url; change(f.url, f); hide(); } }, h('strong', {}, f.title), h('span', {}, f.kind))));
    list.hidden = !found.length;
    input.setAttribute('aria-expanded', String(found.length > 0));
    return undefined;
  };
  input.addEventListener('input', () => { change(input.value.trim()); clearTimeout(timer); timer = setTimeout(find, 180); });
  input.addEventListener('focus', find);
  input.addEventListener('blur', hide);
  input.addEventListener('keydown', (e) => {
    const options = $$('button', list), at = options.findIndex((o) => o.matches('.on'));
    if (e.key === 'Escape' && !list.hidden) { e.stopPropagation(); e.preventDefault(); hide(); }
    if (list.hidden || !options.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); options[at]?.classList.remove('on'); options[(at + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length].classList.add('on'); }
    if (e.key === 'Enter' && at >= 0) { e.preventDefault(); options[at].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); }
  });
  return h('div', { class: 'link-field' }, input, list);
}

let count = 0;
/**
 * Builds a form from a list of fields and writes straight into `data`.
 * options: sources (pages, categories, media), change(field), pick (opens the media library), typed (also show fields that are typed on the page)
 */
export function makeForm(fields, data, options) {
  const { sources = {}, change = () => {}, pick, typed = false } = options;
  const form = h('div', { class: 'form' });
  const rows = [];
  const showHide = () => { for (const { field, el } of rows) if (field.when) el.hidden = data[field.when[0]] !== field.when[1]; };
  const set = (field, value) => { data[field.name] = value; showHide(); change(field); };

  const picture = (name, remove) => {
    const m = sources.media?.[name];
    return h('span', { class: 'thumb' }, m?.small ? h('img', { src: m.small, alt: m.alt || name }) : h('span', {}, m?.title || name), remove && iconButton('x', 'Remove', remove));
  };
  const makers = {
    text: (f, id) => h('input', { id, type: 'text', value: data[f.name] ?? '', placeholder: f.placeholder, oninput: (e) => set(f, e.target.value) }),
    textarea: (f, id) => h('textarea', { id, rows: f.code ? 7 : 3, class: f.code ? 'code' : '', spellcheck: f.code ? 'false' : undefined, value: data[f.name] ?? '', oninput: (e) => set(f, e.target.value) }),
    number: (f, id) => h('input', { id, type: 'number', min: f.min, max: f.max, value: data[f.name] ?? f.min, oninput: (e) => set(f, Number(e.target.value)) }),
    select: (f, id) => {
      const choices = Array.isArray(f.options) ? f.options : sources[f.options] || [];
      return h('select', { id, value: String(data[f.name] ?? ''), onchange: (e) => set(f, e.target.value) }, choices.map(([key, label]) => h('option', { value: key }, key === '' && f.none ? f.none : label)));
    },
    color: (f, id) => {
      const text = h('input', { type: 'text', value: data[f.name] ?? '', maxlength: 7, 'aria-label': `${f.label}, code`, onchange: (e) => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) { box.value = e.target.value; set(f, box.value); } else e.target.value = data[f.name] ?? ''; } });
      const box = h('input', { id, type: 'color', value: data[f.name] || '#ffffff', oninput: () => { text.value = box.value; set(f, box.value); } });
      const use = (color) => { box.value = color || '#ffffff'; text.value = color; set(f, color); };
      return h('div', {}, h('div', { class: 'color' }, box, text, f.optional && h('button', { type: 'button', class: 'btn', onclick: () => use('') }, 'None')),
        h('div', { class: 'swatches' }, swatches.map((color) => h('button', { type: 'button', style: `background:${color}`, 'aria-label': `Use ${color}`, title: color, onclick: () => use(color) }))));
    },
    link: (f, id) => linkInput(data[f.name], (value) => set(f, value), { id }),
    image: (f, id) => {
      const box = h('div', { class: 'image-field' });
      const draw = () => box.replaceChildren(...(data[f.name] ? [picture(data[f.name], () => { set(f, ''); draw(); })] : []),
        h('button', { type: 'button', id, class: 'btn', onclick: async () => { const [m] = await pick({ kind: f.kind || 'image' }); if (m) { set(f, m.name); draw(); } } }, data[f.name] ? 'Change' : f.type === 'file' ? 'Choose a file' : 'Choose a picture'));
      draw();
      return box;
    },
    images: (f, id) => {
      const grid = h('div', { class: 'thumbs' });
      const draw = () => grid.replaceChildren(...data[f.name].map((name, i) => { const el = picture(name, () => { set(f, data[f.name].filter((_, n) => n !== i)); draw(); }); el.dataset.name = name; return el; }));
      Sortable.create(grid, { animation: 150, onEnd: () => set(f, $$('.thumb', grid).map((el) => el.dataset.name)) });
      draw();
      return h('div', {}, grid, h('button', { type: 'button', id, class: 'btn', onclick: async () => { const found = await pick({ kind: 'image', many: true }); if (found.length) { set(f, [...data[f.name], ...found.map((m) => m.name)]); draw(); } } }, 'Add pictures'));
    },
    lines: (f, id) => h('textarea', { id, rows: 4, value: (data[f.name] || []).join('\n'), oninput: (e) => set(f, e.target.value.split('\n').map((v) => v.trim()).filter(Boolean)) }),
    list: (f) => {
      const box = h('div', { class: 'list-field' }), items = h('div', {});
      const nameOf = (row, i) => { const v = f.fields.map((x) => (['text', 'rich'].includes(x.type) ? String(row[x.name] || '').replace(/<[^>]+>/g, ' ').trim() : '')).find(Boolean); return v ? v.slice(0, 42) : `${f.item[0].toUpperCase()}${f.item.slice(1)} ${i + 1}`; };
      const add = h('button', { type: 'button', class: 'btn', onclick: () => {
        const row = Object.fromEntries(f.fields.map((x) => [x.name, x.type === 'select' ? x.options[0][0] : x.type === 'toggle' ? false : x.type === 'rich' ? '<p></p>' : x.default ?? (x.type === 'color' ? '#ffffff' : x.type === 'number' ? x.min || 0 : '')]));
        set(f, [...data[f.name], row]); draw(data[f.name].length - 1);
      } }, `Add ${f.item}`);
      const draw = (open = -1) => {
        items.replaceChildren(...data[f.name].map((row, i) => {
          const label = h('span', {}, nameOf(row, i));
          const inner = makeForm(f.fields, row, { ...options, change: () => { label.textContent = nameOf(row, i); change(f); } });
          const head = [h('span', { class: 'grip' }, icon('grip-vertical')), label, iconButton('trash-2', `Remove ${nameOf(row, i)}`, (e) => { e.preventDefault(); set(f, data[f.name].filter((_, n) => n !== i)); draw(); })];
          const el = inner.childElementCount ? h('details', { class: 'item', open: i === open }, h('summary', {}, head), inner) : h('div', { class: 'item flat' }, head);
          el.dataset.at = i;
          return el;
        }));
        add.hidden = Boolean(f.max) && data[f.name].length >= f.max;
      };
      Sortable.create(items, { handle: '.grip', animation: 150, onEnd: () => { const old = data[f.name]; set(f, $$(':scope > .item', items).map((el) => old[Number(el.dataset.at)])); draw(); } });
      draw();
      box.append(items, add);
      return box;
    },
  };
  makers.file = makers.image;

  for (const field of fields) {
    if (field.type === 'rich' || (field.inline && !typed)) continue;
    const id = `f${++count}`;
    let el;
    if (field.type === 'toggle') el = h('div', { class: 'f' }, h('label', { class: 'switch' }, h('input', { id, type: 'checkbox', checked: data[field.name] === true, onchange: (e) => set(field, e.target.checked) }), h('span', {}), h('b', {}, field.label)));
    else el = h('div', { class: 'f' }, field.type === 'list' ? h('span', { class: 'label' }, field.label) : h('label', { class: 'label', for: id }, field.label), makers[field.type](field, id));
    if (field.help) el.append(h('small', {}, field.help));
    el.append(h('small', { class: 'wrong', 'data-error': field.name, hidden: true }));
    rows.push({ field, el });
    form.append(el);
  }
  showHide();
  form.showErrors = (errors = {}) => {
    let first;
    for (const slot of $$('[data-error]', form)) {
      const text = errors[slot.dataset.error];
      slot.textContent = text || '';
      slot.hidden = !text;
      const input = $('input, textarea, select', slot.parentElement);
      if (text) { input?.setAttribute('aria-invalid', 'true'); first ||= input; } else input?.removeAttribute('aria-invalid');
    }
    first?.focus();
  };
  return form;
}

/** A small window with a form in it. `save` gets the values and may throw to show errors. */
export function formDialog(title, fields, value, save, { label = 'Save', sources } = {}) {
  const data = structuredClone(value);
  const form = makeForm(fields, data, { typed: true, sources });
  const button = h('button', { class: 'btn main' }, label);
  const wrap = h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    button.disabled = true;
    form.showErrors();
    try { await save(data); el.close(); } catch (err) { form.showErrors(err.errors); if (!Object.keys(err.errors || {}).some((k) => $(`[data-error="${k}"]`, form))) complain(err); }
    button.disabled = false;
  } }, form, h('footer', {}, h('button', { type: 'button', class: 'btn', onclick: () => el.close() }, 'Cancel'), button));
  const el = dialog(title, wrap, { kind: 'small' });
  $('input:not([type="checkbox"]), textarea, select', form)?.focus();
  return el;
}

/** datetime-local fields have no time zone, so both ways go through the browser's own. */
export const toLocal = (value) => { if (!value) return ''; const d = new Date(value); return new Date(d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
export const fromLocal = (value) => (value ? new Date(value).toISOString() : null);
export const fileSize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
