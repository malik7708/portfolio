// The page editor. The real page sits in the middle and this file keeps its state,
// the tools around it, saving, history and the SEO panel.
import Sortable from 'sortablejs';
import { blocks, eachField, layouts, makeBlock, newId, spacing } from '../../src/blocks.js';
import { grade, review, seoDescription, seoTitle } from '../../src/seo-check.js';
import { pickMedia } from './library.js';
import { $, $$, api, ask, complain, dialog, fromLocal, h, icon, iconButton, linkInput, makeForm, sendFile, setLights, toast, toLocal } from './ui.js';

const { entry: doc, homepage, settings, origin, canContent, categories, tags, parents, sources } = JSON.parse($('#data').textContent);
const nouns = { page: 'page', post: 'post', project: 'project' };
const noun = nouns[doc.type], isHome = doc.id && doc.id === homepage;
const kept = ['title', 'slug', 'excerpt', 'image', 'parent_id', 'published_at', 'blocks', 'seo', 'meta', 'categories', 'tags'];
const copyOf = () => JSON.stringify(Object.fromEntries(kept.map((k) => [k, doc[k]])));
const storeKey = `unsaved:${doc.id}`;

let canvas = null, selected = '', tab = 'page', left = '', format = null;
let saved = copyOf(), saving = null, autosaveTimer, usedBy = [], bannerWas = '';
const drawn = new Map();
let shellDrawn = '';

const find = (id) => doc.blocks.find((b) => b.id === id);
const pick = (options) => pickMedia(sources, options);
const imageOf = (name) => sources.media[name];
const words = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const nameOf = (b) => { let text = ''; eachField(b, (f, data) => { if (!text && ['text', 'rich'].includes(f.type)) text = words(data[f.name]); }); return text.slice(0, 40); };

/* ------------------------------------------------------------------ Frame */
const undoButton = iconButton('undo-2', 'Undo', () => step(-1)), redoButton = iconButton('redo-2', 'Redo', () => step(1));
const titleBox = h('div', { class: 'ed-title' });
const draftButton = h('button', { type: 'button', class: 'btn', onclick: () => (doc.live || doc.state === 'scheduled' ? unpublish() : save()) });
const mainButton = h('button', { type: 'button', class: 'btn main', onclick: () => (doc.live || doc.state === 'scheduled' ? save() : publish()) });
const formatBar = h('div', { class: 'ed-format', role: 'toolbar', 'aria-label': 'Text' });
const leftBox = h('div', { class: 'ed-left', hidden: true }), sideTabs = h('div', { class: 'ed-tabs', role: 'tablist' }), sideBody = h('div', { class: 'ed-body' }), side = h('div', { class: 'ed-side', hidden: innerWidth <= 1000 }, sideTabs, sideBody);
const frame = h('iframe', { src: `/admin/canvas/${doc.type}`, title: `The ${noun} you are editing` }), stage = h('div', { class: 'ed-stage' }, frame);
const addButton = iconButton('plus', 'Add section', () => openLeft('add')), listButton = iconButton('list-tree', 'Sections', () => openLeft('outline'));
const sideButton = iconButton('panel-right', 'Settings', () => showSide(side.hidden), { 'aria-pressed': String(!side.hidden) });
const devices = h('div', { class: 'ed-devices actions' }, [['wide', 'monitor', 'Computer'], ['tablet', 'tablet', 'Tablet'], ['phone', 'smartphone', 'Phone']].map(([w, glyph, label]) => iconButton(glyph, label, (e) => { stage.dataset.width = w; for (const b of $$('button', devices)) b.setAttribute('aria-pressed', String(b === e.currentTarget)); }, { 'aria-pressed': String(w === 'wide') })));
// On small screens only one panel fits over the page.
function showSide(open) { side.hidden = !open; sideButton.setAttribute('aria-pressed', String(open)); if (open && innerWidth <= 1000) { left = ''; leftBox.hidden = true; drawLeft(); } }
const back = { page: '/admin/pages', post: '/admin/posts', project: '/admin/projects' }[doc.type];
$('#editor').replaceChildren(
  h('header', { class: 'ed-bar' }, h('a', { class: 'btn plain square', href: back, 'aria-label': 'Leave the editor', title: 'Leave the editor' }, icon('chevron-left')), addButton, listButton, undoButton, redoButton, titleBox, devices, h('button', { type: 'button', class: 'btn plain', onclick: preview }, 'Preview'), draftButton, mainButton, sideButton),
  formatBar, leftBox, stage, side,
);
drawFormat();

function drawBar() {
  const state = { draft: 'Draft', published: 'Published', scheduled: 'Scheduled' }[doc.state] || 'Draft';
  const dirty = copyOf() !== saved;
  titleBox.replaceChildren(h('strong', {}, doc.title || `Untitled ${noun}`), h('span', {}, saving ? 'Saving' : dirty ? `${state}, not saved` : doc.id ? `${state}, saved` : 'Not saved yet'));
  const out = doc.live || doc.state === 'scheduled';
  draftButton.textContent = out ? 'Switch to draft' : 'Save draft';
  draftButton.hidden = Boolean(out && isHome);
  draftButton.disabled = Boolean(saving) || (!out && !dirty && doc.id > 0);
  mainButton.textContent = out ? 'Update' : 'Publish';
  mainButton.disabled = Boolean(saving) || (out && !dirty);
  undoButton.disabled = at <= 0;
  redoButton.disabled = at >= past.length - 1;
}

/* ---------------------------------------------------------------- History */
const past = [copyOf()];
let at = 0, lastKind = '', lastTime = 0;
/** Remembers a step. Typing in the same place counts as one step until you pause. */
function changed(kind = '') {
  const now = copyOf();
  if (now === past[at]) return drawBar();
  const same = kind && kind === lastKind && Date.now() - lastTime < 1200;
  if (same && at === past.length - 1 && at > 0) past[at] = now;
  else { past.splice(at + 1); past.push(now); if (past.length > 200) past.shift(); at = past.length - 1; }
  lastKind = kind; lastTime = Date.now();
  drawBar();
  seoSoon();
  keepSafe();
  return undefined;
}
function put(text) {
  const next = JSON.parse(text);
  const before = new Map(doc.blocks.map((b) => [b.id, b]));
  Object.assign(doc, next);
  // Where only one text differs, change just that, so the cursor stays in place.
  for (const b of doc.blocks) {
    const old = before.get(b.id);
    if (!old || JSON.stringify({ ...old, data: 0 }) !== JSON.stringify({ ...b, data: 0 })) continue;
    const inline = blocks[b.type].fields.filter((f) => f.inline && JSON.stringify(old.data[f.name]) !== JSON.stringify(b.data[f.name])).map((f) => f.name);
    const others = Object.keys(b.data).filter((k) => !inline.includes(k) && JSON.stringify(old.data[k]) !== JSON.stringify(b.data[k]));
    if (!others.length && inline.length && inline.every((k) => canvas.patch(b.id, k, b.data[k]))) drawn.set(b.id, JSON.stringify(b));
  }
  bannerWas = '';
  for (const name of ['title', 'excerpt']) canvas.patchEntry(name, doc[name], true);
  sync();
  drawSide(); drawLeft(); drawBar(); seoSoon(); keepSafe();
}
function step(by) {
  if (!past[at + by]) return;
  at += by; lastKind = '';
  put(past[at]);
}

/* ---------------------------------------------------- Drawing the real page */
let turn = 0, syncTimer;
const shellKey = () => JSON.stringify([doc.type === 'page' ? [doc.title, doc.meta, doc.blocks.find((b) => !b.hidden)?.type] : [doc.image, doc.meta, doc.published_at, doc.categories, doc.tags], doc.type === 'post' ? doc.categories : 0]);
const syncSoon = () => { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 180); };
async function sync() {
  if (!canvas) return;
  clearTimeout(syncTimer);
  canvas.color(doc.meta.color);
  for (const name of ['title', 'excerpt']) canvas.patchEntry(name, doc[name]);
  const mine = ++turn;
  const order = doc.blocks.map((b) => b.id);
  const stale = doc.blocks.filter((b) => drawn.get(b.id) !== JSON.stringify(b)).map((b) => structuredClone(b));
  const shell = shellKey() !== shellDrawn;
  if (!stale.length && !shell) { canvas.draw({ order }); return; }
  const key = shellKey();
  try {
    const reply = await api('POST', '/render', { ...(stale.length && { blocks: stale }), ...(shell && { entry: doc }) });
    if (mine !== turn && !stale.every((b) => find(b.id))) return void sync();
    const fresh = {};
    for (const b of stale) if (reply.blocks[b.id] && JSON.stringify(find(b.id)) === JSON.stringify(b)) { fresh[b.id] = reply.blocks[b.id]; drawn.set(b.id, JSON.stringify(b)); }
    if (shell) shellDrawn = key;
    canvas.draw({ before: reply.before, after: reply.after, blocks: fresh, order: doc.blocks.map((b) => b.id) });
    if (wantFocus && fresh[wantFocus]) { canvas.select(wantFocus, { scroll: true }); canvas.focus(wantFocus); wantFocus = ''; }
    if (doc.blocks.some((b) => drawn.get(b.id) !== JSON.stringify(b))) syncSoon();
  } catch (err) { complain(err); }
}
let wantFocus = '';

/* ------------------------------------------------- What the page tells us */
const setPath = (target, path, value) => { const keys = path.split('.'); const last = keys.pop(); keys.reduce((o, k) => o[k], target)[last] = value; };
let panelTimer;
window.pakkaEditor = {
  icon: (name) => icon(name),
  ready() { canvas = frame.contentWindow.canvas; drawn.clear(); shellDrawn = ''; sync(); drawBar(); },
  typed(id, path, value) {
    const b = find(id);
    if (!b) return;
    // The page's own name follows its big heading until you give it another one.
    if (b.type === 'banner' && path === 'title' && doc.type === 'page') { const flat = (s) => s.replace(/\s+/g, ' ').trim(); if (!doc.title || flat(bannerWas || b.data.title) === doc.title) doc.title = flat(value).slice(0, 200); bannerWas = value; }
    setPath(b.data, path, value);
    drawn.set(id, JSON.stringify(b));
    changed(`${id} ${path}`);
    clearTimeout(panelTimer);
    panelTimer = setTimeout(() => { if (!side.contains(document.activeElement) && tab === 'block') drawSide(); drawLeft(); }, 500);
  },
  typedEntry(name, value) { doc[name] = value; shellDrawn = shellKey(); changed(`entry ${name}`); if (tab === 'page') { const input = $(`[data-entry-field="${name}"]`, sideBody); if (input) input.value = value; } },
  selected(id) { selected = id; if (id) tab = 'block'; drawSide(); drawLeft(); },
  pageSelected() { selected = ''; if (tab === 'block') { tab = 'page'; drawSide(); } },
  formatting(editor) { format = editor; drawFormatSoon(); },
  insertAfter(id) { insertAt = id; openLeft('add', true); },
  removeBlock,
  blockTools,
  editLink,
  shortcut,
  async pickInto(id, field) {
    const b = find(id), def = blocks[b.type].fields.find((f) => f.name === field);
    const found = await pick({ kind: 'image', many: def.type === 'images' });
    if (!found.length) return;
    b.data[field] = def.type === 'images' ? [...b.data[field], ...found.map((m) => m.name)] : found[0].name;
    changed(); sync(); drawSide();
  },
  async dropFiles(id, files) {
    const b = find(id), def = blocks[b.type].fields.find((f) => ['image', 'images'].includes(f.type));
    if (!def) return toast('This section has no place for a picture. Drop it into a text, or add a Picture section.', true);
    const names = await uploadAll(files);
    if (!names.length) return undefined;
    b.data[def.name] = def.type === 'images' ? [...b.data[def.name], ...names] : names[0];
    changed(); sync(); drawSide();
    return undefined;
  },
  async addPictures(files, insert) { for (const name of await uploadAll(files)) insert(pictureAttrs(name)); },
};
const pictureAttrs = (name) => { const m = imageOf(name); return { src: `/img/${encodeURIComponent(name)}-${m.sizes.find((w) => w >= 1000) || m.sizes.at(-1)}.webp`, alt: m.alt || '', name }; };
async function uploadAll(files) {
  const names = [];
  for (const file of files) {
    toast(`Uploading ${file.name}`);
    try { const m = await sendFile(file); if (m.kind === 'image') { sources.media[m.name] = { small: m.small, alt: m.alt, title: m.title, kind: m.kind, sizes: m.sizes, id: m.id }; names.push(m.name); } } catch (err) { complain(err); }
  }
  $('.toast:not(.wrong)')?.remove();
  return names;
}
function shortcut(e) {
  if (!(e.ctrlKey || e.metaKey)) return false;
  const key = e.key.toLowerCase();
  if (key === 's') { e.preventDefault(); save(); return true; }
  if (key === 'z') { e.preventDefault(); step(e.shiftKey ? 1 : -1); return true; }
  if (key === 'y') { e.preventDefault(); step(1); return true; }
  return false;
}
document.addEventListener('keydown', (e) => { if (!$('dialog[open]')) shortcut(e); });

/* --------------------------------------------------------------- Sections */
let insertAt = '';
function insert(block, after = insertAt || selected) {
  const i = doc.blocks.findIndex((b) => b.id === after);
  doc.blocks.splice(i < 0 ? doc.blocks.length : i + 1, 0, block);
  insertAt = '';
  wantFocus = block.id;
  selected = block.id; tab = 'block';
  if (innerWidth <= 1000) { left = ''; leftBox.hidden = true; }
  changed(); sync(); drawSide(); drawLeft();
}
function removeBlock(id) {
  const i = doc.blocks.findIndex((b) => b.id === id);
  if (i < 0) return;
  const label = blocks[doc.blocks[i].type].label;
  doc.blocks.splice(i, 1);
  selected = ''; if (tab === 'block') tab = 'page';
  changed(); sync(); drawSide(); drawLeft();
  toast(`${label} removed`, false, ['Undo', () => step(-1)]);
}
function move(id, by) {
  const i = doc.blocks.findIndex((b) => b.id === id), to = i + by;
  if (to < 0 || to >= doc.blocks.length) return;
  doc.blocks.splice(to, 0, ...doc.blocks.splice(i, 1));
  changed(); sync(); drawLeft();
  canvas.select('', { quiet: true }); canvas.select(id, { scroll: true, quiet: true });
}
const copyBlock = (b) => ({ ...structuredClone(b), id: newId(), anchor: '' });
function blockTools(id) {
  const i = doc.blocks.findIndex((b) => b.id === id), b = doc.blocks[i];
  if (!b) return [];
  const button = (glyph, label, run, disabled) => h('button', { type: 'button', 'aria-label': label, title: label, disabled, onclick: run }, icon(glyph));
  return [h('span', {}, blocks[b.type].label), button('arrow-up', 'Move up', () => move(id, -1), i === 0), button('arrow-down', 'Move down', () => move(id, 1), i === doc.blocks.length - 1), button('copy', 'Duplicate', () => insert(copyBlock(b), id)), button('trash-2', 'Remove', () => removeBlock(id))];
}

function openLeft(which, keep = false) {
  if (which === 'add' && !keep) insertAt = selected;
  left = left === which && !keep && !leftBox.hidden ? '' : which;
  leftBox.hidden = !left;
  if (left && innerWidth <= 1000) showSide(false);
  drawLeft();
  if (left === 'add') $('input', leftBox)?.focus();
}
function drawLeft() {
  addButton.setAttribute('aria-pressed', String(left === 'add'));
  listButton.setAttribute('aria-pressed', String(left === 'outline'));
  if (!left) return;
  if (left === 'add') { if (!$('.kinds', leftBox)) drawInserter(); return; }
  const list = h('ol', { class: 'outline' }, doc.blocks.map((b) => h('li', { 'data-id': b.id, class: b.hidden ? 'off' : '', 'aria-current': b.id === selected ? 'true' : null }, h('span', { class: 'grip' }, icon('grip-vertical')), h('button', { type: 'button', onclick: () => canvas.select(b.id, { scroll: true }) }, icon(blocks[b.type].icon), h('span', {}, nameOf(b) || blocks[b.type].label)), b.hidden && icon('eye-off'))));
  Sortable.create(list, { handle: '.grip', animation: 150, onEnd: () => { const order = $$('li', list).map((li) => li.dataset.id); doc.blocks.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); changed(); sync(); } });
  leftBox.replaceChildren(h('h2', {}, 'Sections'), doc.blocks.length ? list : h('p', { class: 'soft' }, 'Nothing here yet.'));
}
function drawInserter() {
  const box = h('div', {});
  const input = h('input', { type: 'search', placeholder: 'Search sections', 'aria-label': 'Search sections', oninput: () => fill(), onkeydown: (e) => { if (e.key === 'Enter') $('.kinds button', box)?.click(); if (e.key === 'Escape') openLeft('add'); } });
  const fill = () => {
    const q = input.value.trim().toLowerCase();
    let copied = null;
    try { copied = JSON.parse(localStorage.getItem('copied-section')); } catch { /* nothing copied */ }
    const groups = [...new Set(Object.values(blocks).map((b) => b.group))].map((group) => {
      const list = Object.entries(blocks).filter(([type, b]) => b.group === group && (type !== 'html' || canContent) && (!q || `${b.label} ${b.about}`.toLowerCase().includes(q)));
      return list.length ? [h('h2', {}, group), h('div', { class: 'kinds' }, list.map(([type, b]) => h('button', { type: 'button', onclick: () => insert(makeBlock(type, type === 'text' && doc.type === 'post' ? { place: 'center' } : {})) }, icon(b.icon), h('strong', {}, b.label), h('span', {}, b.about))))] : [];
    }).flat();
    box.replaceChildren(...(copied && Object.hasOwn(blocks, copied.type) && !q ? [h('div', { class: 'kinds' }, h('button', { type: 'button', onclick: () => insert(copyBlock(copied)) }, icon('copy'), h('strong', {}, 'Paste copied section'), h('span', {}, nameOf(copied) || blocks[copied.type].label)))] : []), ...groups, ...(groups.length ? [] : [h('p', { class: 'soft' }, 'No section matches.')]));
  };
  fill();
  leftBox.replaceChildren(h('h2', {}, 'Add section'), input, box);
}

/* ------------------------------------------------------------ Text toolbar */
let formatFrame;
const drawFormatSoon = () => { cancelAnimationFrame(formatFrame); formatFrame = requestAnimationFrame(drawFormat); };
let formatWas = null;
function drawFormat() {
  if (!format || format.isDestroyed) { formatWas = null; formatBar.replaceChildren(h('p', {}, 'Click any text to type over it. Click a section to change its settings.')); return; }
  const e = format, run = (work) => () => work(e.chain().focus()).run();
  const inTable = e.isActive('table');
  const key = `${inTable}`;
  if (formatWas?.editor !== e || formatWas.key !== key) {
    const button = (glyph, label, work, on) => { const b = iconButton(glyph, label, run(work)); if (on) b.isOn = on; b.addEventListener('mousedown', (ev) => ev.preventDefault()); return b; };
    const style = h('select', { 'aria-label': 'Text style', onchange: (ev) => { const v = ev.target.value; const c = e.chain().focus(); (v ? c.setHeading({ level: Number(v) }) : c.setParagraph()).run(); } }, [['', 'Paragraph'], ['2', 'Heading 2'], ['3', 'Heading 3'], ['4', 'Heading 4']].map(([v, l]) => h('option', { value: v }, l)));
    const line = () => h('hr', {});
    const link = iconButton('link', 'Link', editLink);
    link.isOn = () => e.isActive('link');
    link.addEventListener('mousedown', (ev) => ev.preventDefault());
    const image = iconButton('image', 'Picture', async () => { const at = e.state.selection.to; const found = await pick({ kind: 'image', many: true }); for (const m of found) e.chain().focus().insertContentAt(at, { type: 'image', attrs: pictureAttrs(m.name) }).run(); });
    const mark = (glyph, label, name) => button(glyph, label, (c) => c[`toggle${name[0].toUpperCase()}${name.slice(1)}`](), () => e.isActive(name));
    formatBar.replaceChildren(style, line(), mark('bold', 'Bold', 'bold'), mark('italic', 'Italic', 'italic'), mark('underline', 'Underline', 'underline'), mark('strikethrough', 'Strikethrough', 'strike'), link, line(),
      mark('list', 'Bullets', 'bulletList'), mark('list-ordered', 'Numbers', 'orderedList'), mark('text-quote', 'Quote', 'blockquote'), mark('code', 'Code', 'codeBlock'), line(),
      ...[['text-align-start', 'Align left', 'left'], ['text-align-center', 'Centre', 'center'], ['text-align-end', 'Align right', 'right']].map(([g, l, v]) => button(g, l, (c) => (e.isActive({ textAlign: v }) ? c.unsetTextAlign() : c.setTextAlign(v)), () => e.isActive({ textAlign: v }))), line(),
      image, button('minus', 'Line', (c) => c.setHorizontalRule()), button('table', 'Table', (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true })), button('remove-formatting', 'Clear formatting', (c) => c.unsetAllMarks().clearNodes()),
      ...(inTable ? [line(), ...[['Add row', (c) => c.addRowAfter()], ['Add column', (c) => c.addColumnAfter()], ['Delete row', (c) => c.deleteRow()], ['Delete column', (c) => c.deleteColumn()], ['Delete table', (c) => c.deleteTable()]].map(([label, work]) => h('button', { type: 'button', class: 'btn plain', onmousedown: (ev) => ev.preventDefault(), onclick: run(work) }, label))] : []));
    formatWas = { editor: e, key, style };
  }
  formatWas.style.value = [2, 3, 4].find((level) => e.isActive('heading', { level })) || '';
  for (const b of $$('button', formatBar)) if (b.isOn) b.setAttribute('aria-pressed', String(b.isOn()));
}
function editLink() {
  const e = format;
  if (!e) return;
  if (e.state.selection.empty && !e.isActive('link')) { toast('Select the words that should become a link first.', true); return; }
  const now = e.getAttributes('link');
  const link = { href: now.href || '', blank: now.target === '_blank', nofollow: /nofollow/.test(now.rel || '') };
  const set = () => { el.close(); const c = e.chain().focus().extendMarkRange('link'); (link.href ? c.setLink({ href: link.href, target: link.blank ? '_blank' : null, rel: [link.blank && 'noopener', link.nofollow && 'nofollow'].filter(Boolean).join(' ') || null }) : c.unsetLink()).run(); };
  const input = linkInput(link.href, (v) => { link.href = v; });
  const el = dialog('Link', h('form', { class: 'form', onsubmit: (ev) => { ev.preventDefault(); set(); } }, h('div', { class: 'f' }, input), h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: link.blank, onchange: (ev) => { link.blank = ev.target.checked; } }), 'Open in a new tab'), h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: link.nofollow, onchange: (ev) => { link.nofollow = ev.target.checked; } }), 'Tell Google not to follow it'), h('button', { hidden: true })),
    { kind: 'small', actions: [now.href && h('button', { type: 'button', class: 'btn', onclick: () => { link.href = ''; set(); } }, 'Remove link'), h('button', { type: 'button', class: 'btn main', onclick: set }, 'Save link')].filter(Boolean) });
  $('input', input).focus();
}

/* -------------------------------------------------------------- Side panel */
let lastReview = null;
function drawSide() {
  const names = [['block', 'Section'], ['page', noun[0].toUpperCase() + noun.slice(1)], ['seo', 'SEO']];
  sideTabs.replaceChildren(...names.map(([key, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === key), onclick: () => { tab = key; drawSide(); } }, key === 'seo' && lastReview && h('i', { class: `dot ${grade(lastReview.score)}` }), label)));
  const top = sideBody.dataset.tab === tab + selected ? sideBody.scrollTop : 0;
  const open = $$('details[data-fold][open]', sideBody).map((d) => d.dataset.fold);
  sideBody.dataset.tab = tab + selected;
  sideBody.replaceChildren(...{ block: blockPanel, page: pagePanel, seo: seoPanel }[tab]().flat().filter(Boolean));
  for (const d of $$('details[data-fold]', sideBody)) if (open.includes(d.dataset.fold)) d.open = true;
  sideBody.scrollTop = top;
}
const fold = (title, ...kids) => h('details', { class: 'fold', 'data-fold': title }, h('summary', {}, title), h('div', {}, kids));

function blockPanel() {
  const b = find(selected);
  if (!b) return [h('p', { class: 'soft' }, 'Click a section on the page to change it.')];
  const change = () => { changed(`${b.id} panel`); syncSoon(); };
  const form = makeForm(blocks[b.type].fields, b.data, { sources, pick, change });
  const more = makeForm([
    { name: 'space', label: 'Space above', type: 'select', options: spacing },
    { name: 'anchor', label: 'Link name', type: 'text', placeholder: 'contact', help: 'Lets links jump here, for example #contact.' },
    { name: 'hidden', label: 'Hide from visitors', type: 'toggle' },
  ], b, { change: () => { change(); drawLeft(); } });
  return [h('h2', {}, blocks[b.type].label), h('p', { class: 'soft' }, blocks[b.type].about), form.childElementCount ? form : null, more,
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => { localStorage.setItem('copied-section', JSON.stringify(b)); toast('Copied. Paste it from Add section on any page.'); if (left === 'add') drawInserter(); } }, 'Copy'), h('button', { type: 'button', class: 'btn danger', onclick: () => removeBlock(b.id) }, 'Remove'))];
}

const slugOf = (text) => text.normalize('NFKC').toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 140);
function addressOf() {
  if (isHome) return `${origin}/`;
  const parent = doc.parent_id ? `/${parents.find(([id]) => id === String(doc.parent_id))?.[2] || '…'}` : '';
  return `${origin}${{ page: parent, post: '/blog', project: '/work' }[doc.type]}/${doc.slug || slugOf(doc.title) || '…'}`;
}
function pagePanel() {
  const change = (key, redraw = true) => () => { changed(key); if (redraw) syncSoon(); };
  const form = (fields, data, key = 'page') => makeForm(fields, data, { sources, pick, change: change(key) });
  const address = h('small', { class: 'address' }, addressOf());
  const title = h('div', { class: 'f' }, h('label', { class: 'label', for: 'doc-title' }, doc.type === 'page' ? 'Name' : 'Title'), h('input', { id: 'doc-title', type: 'text', maxlength: 200, value: doc.title, 'data-entry-field': 'title', oninput: (e) => { doc.title = e.target.value; canvas.patchEntry('title', doc.title); address.textContent = addressOf(); changed('entry title'); if (doc.type === 'page') syncSoon(); } }), doc.type === 'page' && h('small', {}, 'Used in the panel, search results and browser tabs.'));
  const slug = !isHome && h('div', { class: 'f' }, h('label', { class: 'label', for: 'doc-slug' }, 'Address'), h('input', { id: 'doc-slug', type: 'text', value: doc.slug, placeholder: slugOf(doc.title), oninput: (e) => { doc.slug = e.target.value; address.textContent = addressOf(); changed('slug'); }, onblur: (e) => { doc.slug = slugOf(doc.slug); e.target.value = doc.slug; address.textContent = addressOf(); } }), address);
  const date = h('div', { class: 'f' }, h('label', { class: 'label', for: 'doc-date' }, 'Publish date'), h('input', { id: 'doc-date', type: 'datetime-local', value: toLocal(doc.published_at), onchange: (e) => { doc.published_at = fromLocal(e.target.value); changed('date'); syncSoon(); } }), h('small', {}, 'Pick a future time to schedule it.'));
  const out = [];
  if (doc.type === 'page') {
    const hasTitle = ['banner', 'hero'].includes(doc.blocks.find((b) => !b.hidden)?.type);
    const parent = { parent_id: doc.parent_id ? String(doc.parent_id) : '' };
    out.push(h('div', { class: 'form' }, title, form([{ name: 'color', label: 'Page color', type: 'color', optional: true, help: 'Fills the whole page. The text turns black or white by itself.' }], doc.meta), slug, date, !isHome && parents.length > 0 && makeForm([{ name: 'parent_id', label: 'Parent page', type: 'select', options: [['', 'None'], ...parents] }], parent, { change: () => { doc.parent_id = Number(parent.parent_id) || null; address.textContent = addressOf(); changed(); } }), !hasTitle && form([{ name: 'bare', label: 'Hide the title on the page', type: 'toggle' }], doc.meta)));
  } else if (doc.type === 'post') {
    out.push(h('div', { class: 'form' }, title, slug, date, h('div', { class: 'f' }, h('span', { class: 'label' }, 'Categories'), categoryBoxes()), tagField(), form([{ name: 'image', label: 'Main picture', type: 'image' }], doc), form([{ name: 'showImage', label: 'Show it at the top of the post', type: 'toggle' }], doc.meta), form([{ name: 'excerpt', label: 'Summary', type: 'textarea', help: 'Shown in post lists. Leave empty to use the opening lines.' }], doc), form([{ name: 'comments', label: 'Allow comments', type: 'toggle' }], doc.meta)));
  } else {
    out.push(h('div', { class: 'form' }, title, form([{ name: 'excerpt', label: 'Summary', type: 'textarea' }], doc), form([{ name: 'images', label: 'Computer screens', type: 'images', help: 'The first one stands next to the tablet and the phone.' }, { name: 'tablet', label: 'Tablet screen', type: 'image' }, { name: 'phone', label: 'Phone screen', type: 'image' }, { name: 'color', label: 'Page color', type: 'color', optional: true, help: 'Also the color of its band on the Work page.' }, { name: 'category', label: 'Category', type: 'text', placeholder: 'Online store' }, { name: 'live_url', label: 'Live site', type: 'text', placeholder: 'https://' }, { name: 'repo_url', label: 'Code', type: 'text', placeholder: 'https://', help: 'Only shown when Settings allow it.' }, { name: 'features', label: 'What it does', type: 'lines', help: 'One per line.' }, { name: 'tech', label: 'Built with', type: 'lines', help: 'One per line.' }, { name: 'featured', label: 'Featured', help: 'For sections that show only featured projects.', type: 'toggle' }], doc.meta), slug, date));
  }
  if (doc.id) out.push(h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: history }, icon('history'), 'History'), doc.live && h('a', { class: 'btn', href: doc.path, target: '_blank' }, 'View'), !isHome && h('button', { type: 'button', class: 'btn danger', onclick: async () => { if (!(await ask(`Move this ${noun} to the trash? You can restore it from there.`, 'Move to trash'))) return; try { await api('POST', '/entries/bulk', { ids: [doc.id], action: 'trash' }); leaveQuietly(back); } catch (err) { complain(err); } } }, 'Trash')));
  return out;
}
function categoryBoxes() {
  const box = h('div', { class: 'boxes' });
  const fill = () => box.replaceChildren(...categories.map((c) => h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: doc.categories.includes(c.id), onchange: (e) => { doc.categories = e.target.checked ? [...doc.categories, c.id] : doc.categories.filter((id) => id !== c.id); changed(); syncSoon(); } }), c.name)));
  fill();
  const input = h('input', { type: 'text', placeholder: 'New category', 'aria-label': 'New category' });
  const add = async () => { if (!input.value.trim()) return; try { const c = await api('POST', '/terms', { kind: 'category', name: input.value }); categories.push(c); doc.categories = [...doc.categories, c.id]; input.value = ''; changed(); fill(); syncSoon(); } catch (err) { complain(err); } };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  return [box, h('div', { class: 'add-term' }, input, h('button', { type: 'button', class: 'btn', onclick: add }, 'Add'))];
}
const tagField = () => h('label', { class: 'f' }, h('span', { class: 'label' }, 'Tags'), h('input', { type: 'text', value: doc.tags.join(', '), list: 'all-tags', placeholder: 'speed, security', onchange: (e) => { doc.tags = [...new Set(e.target.value.split(',').map((t) => t.trim()).filter(Boolean))]; changed(); syncSoon(); } }), h('datalist', { id: 'all-tags' }, tags.map((t) => h('option', { value: t }))), h('small', {}, 'Separate them with commas.'));

/* -------------------------------------------------------------------- SEO */
const ruler = document.createElement('canvas').getContext('2d');
ruler.font = '20px arial, sans-serif';
const measure = (text) => ruler.measureText(text).width;
let host = '';
try { host = new URL(settings.general.url).host; } catch { /* no site address yet */ }
let seoTimer, wordTimer, seoViews = null;
const seoSoon = () => { clearTimeout(seoTimer); seoTimer = setTimeout(runSeo, 350); };
const forReview = () => ({ ...doc, slug: doc.slug || slugOf(doc.title), terms: doc.categories.map((id) => ({ kind: 'category', name: categories.find((c) => c.id === id)?.name || '' })) });
function runSeo() {
  lastReview = review(forReview(), { settings, homepage, altOf: (name) => imageOf(name)?.alt || '', host, usedBy, measure });
  const dot = $('.dot', sideTabs);
  if (dot) dot.className = `dot ${grade(lastReview.score)}`; else drawTabsDot();
  if (tab === 'seo') seoViews?.();
}
const drawTabsDot = () => sideTabs.lastElementChild?.prepend(h('i', { class: `dot ${grade(lastReview.score)}` }));
async function checkKeyword() { usedBy = doc.seo.keyword ? await api('GET', `/keyword?id=${doc.id}&q=${encodeURIComponent(doc.seo.keyword)}`).catch(() => []) : []; runSeo(); }

function seoPanel() {
  if (!lastReview) lastReview = review(forReview(), { settings, homepage, altOf: (name) => imageOf(name)?.alt || '', host, usedBy, measure });
  const set = (key) => (e) => { doc.seo[key] = e.target.value; changed(`seo ${key}`); runSeo(); };
  const google = h('div', { class: 'google', dir: 'auto' }), share = h('div', { class: 'share' }), seoList = h('div', {}), readList = h('div', {});
  const meter = () => h('div', { class: 'meter' }, h('i', {}));
  const titleMeter = meter(), textMeter = meter();
  const titleInput = h('textarea', { id: 'seo-title', rows: 2, value: doc.seo.title || '', oninput: set('title') }), textInput = h('textarea', { id: 'seo-text', rows: 4, value: doc.seo.description || '', oninput: set('description') });
  const verdict = (title, score, checks) => {
    const parts = [['bad', 'Problems'], ['ok', 'Could be better'], ['good', 'Good']];
    return [h('h3', {}, `${title}: ${score} out of 100`), ...parts.map(([level, label]) => { const list = checks.filter((c) => c.level === level); return list.length ? h('ul', { class: 'verdict', 'aria-label': label }, list.map((c) => h('li', {}, h('i', { class: `dot ${level}`, title: label }), h('span', {}, c.text)))) : null; }).filter(Boolean).flatMap((el, i) => (i ? [h('div', { style: 'height:.55rem' }), el] : [el]))];
  };
  const fill = (el, part, level) => { el.firstChild.style.width = `${Math.min(100, part * 100)}%`; el.className = `meter ${level}`; };
  seoViews = () => {
    const e = forReview(), title = seoTitle(e, settings, homepage), text = seoDescription(e);
    const width = measure(title);
    google.replaceChildren(h('cite', {}, addressOf().replace(/^https?:\/\//, '').replace(/\/$/, '').split('/').join(' › ')), h('strong', {}, width > 580 ? `${title.slice(0, Math.floor((title.length * 560) / width))}…` : title), h('span', {}, text.length > 160 ? `${text.slice(0, 157)}…` : text || 'Google will pick a line from the page.'));
    const picture = imageOf(doc.seo.shareImage || doc.image || doc.meta.images?.[0]) || imageOf(settings.titles.shareImage);
    share.replaceChildren(h('div', {}, picture?.small ? h('img', { src: picture.small.replace(/-\d+\.webp$/, `-${picture.sizes.find((w) => w >= 640) || picture.sizes.at(-1)}.webp`), alt: '' }) : 'No picture'), h('p', {}, h('strong', {}, doc.seo.shareTitle || title), h('span', { class: 'soft' }, doc.seo.shareText || text)));
    titleInput.placeholder = seoTitle({ ...e, seo: {} }, settings, homepage);
    textInput.placeholder = seoDescription({ ...e, seo: {} });
    fill(titleMeter, width / 580, width > 580 ? 'bad' : width >= 200 ? 'good' : '');
    const n = (doc.seo.description || '').length;
    fill(textMeter, n / 160, n > 160 ? 'bad' : n >= 110 ? 'good' : '');
    seoList.replaceChildren(...verdict('SEO', lastReview.score, lastReview.seo));
    readList.replaceChildren(...verdict('Reading', lastReview.readScore, lastReview.read));
  };
  const f = (label, el, ...more) => h('div', { class: 'f' }, h('label', { class: 'label', for: el.id }, label), el, more);
  const quiet = (fields) => makeForm(fields, doc.seo, { sources, pick, change: () => { changed('seo more'); runSeo(); } });
  for (const [key, empty] of [['shareImage', ''], ['schema', ''], ['canonical', ''], ['shareTitle', ''], ['shareText', '']]) doc.seo[key] ??= empty;
  const auto = { page: 'Web page', post: 'Blog post', project: 'Project' }[doc.type];
  const view = [h('div', { class: 'form' },
    f('Focus keyword', h('input', { id: 'seo-keyword', type: 'text', value: doc.seo.keyword || '', placeholder: 'web agency rawalpindi', oninput: (e) => { set('keyword')(e); clearTimeout(wordTimer); wordTimer = setTimeout(checkKeyword, 500); } }), h('small', {}, 'What would someone type into Google to find this?')),
    google, f('Title in Google', titleInput, titleMeter), f('Description in Google', textInput, textMeter)),
  seoList, readList, h('div', { style: 'height:1.5rem' }),
  fold('Sharing on WhatsApp and Facebook', share, h('div', { style: 'height:1rem' }), quiet([{ name: 'shareImage', label: 'Picture', type: 'image', help: '1200 by 630 is ideal.' }, { name: 'shareTitle', label: 'Title', type: 'text', help: 'Leave empty to use the Google title.' }, { name: 'shareText', label: 'Text', type: 'textarea' }])),
  fold('Advanced', quiet([{ name: 'noindex', label: 'Hide from search engines', type: 'toggle' }, { name: 'nofollow', label: 'Tell them not to follow links here', type: 'toggle' }, { name: 'canonical', label: 'Canonical address', type: 'link', help: 'Only if the original of this page is somewhere else.' }, { name: 'schema', label: 'Schema type', type: 'select', options: [['', `Automatic (${auto})`], ['WebPage', 'Web page'], ['AboutPage', 'About page'], ['ContactPage', 'Contact page'], ['Service', 'Service'], ['Article', 'Article'], ['BlogPosting', 'Blog post'], ['NewsArticle', 'News article']] }, { name: 'cornerstone', label: 'This is one of the most important pages', type: 'toggle', help: 'Listed first in the summary for AI assistants.' }]))];
  seoViews();
  return view;
}

/* ----------------------------------------------------------------- Saving */
const body = (more) => ({ ...doc, ...more });
async function send(more = {}, autosave = false) {
  while (saving) await saving.catch(() => {});
  const before = copyOf(), slugBefore = doc.slug;
  const work = doc.id ? api('PUT', `/entries/${doc.id}${autosave ? '?autosave=1' : ''}`, body(more)) : api('POST', '/entries', body(more));
  saving = work;
  drawBar();
  try {
    const reply = await work;
    const isNew = !doc.id;
    const dateBefore = JSON.parse(before).published_at;
    Object.assign(doc, { id: reply.id, version: reply.version, status: reply.status, state: reply.state, live: reply.live, path: reply.path });
    if (doc.slug === slugBefore) doc.slug = reply.slug;
    if (doc.published_at === dateBefore) doc.published_at = reply.published_at;
    // What was typed while this was on its way is still unsaved.
    saved = JSON.stringify({ ...JSON.parse(before), slug: doc.slug === reply.slug ? reply.slug : slugBefore, published_at: reply.published_at });
    past[at] = copyOf();
    if (isNew) { window.history.replaceState(null, '', `/admin/edit/${doc.id}`); document.title = document.title.replace(/^.*?\|/, `Edit ${doc.title || noun} |`); }
    localStorage.removeItem(storeKey);
    shellDrawn = shellKey();
    return reply;
  } finally { saving = null; drawBar(); }
}
async function save(more = {}, text = '') {
  clearTimeout(autosaveTimer);
  try { await send(more); toast(text || (doc.live ? 'Updated' : doc.state === 'scheduled' ? 'Scheduled' : 'Draft saved'), false, doc.live ? ['View', () => window.open(doc.path, '_blank')] : null); drawSide(); return true; } catch (err) { complain(err); return false; }
}
async function unpublish() { if (await ask(`Visitors will no longer see this ${noun}.`, 'Switch to draft')) save({ status: 'draft' }, 'Switched to draft'); }
function publish() {
  runSeo();
  const problems = lastReview.seo.filter((c) => c.level === 'bad');
  const when = h('input', { id: 'when', type: 'datetime-local', value: new Date(doc.published_at) > new Date() ? toLocal(doc.published_at) : '', oninput: () => { go.textContent = new Date(when.value) > new Date() ? 'Schedule' : 'Publish'; } });
  const go = h('button', { type: 'button', class: 'btn main', onclick: async () => {
    if (!doc.title.trim()) { el.close(); tab = 'page'; showSide(true); drawSide(); $('#doc-title').focus(); toast('Add a title before publishing.', true); return; }
    go.disabled = true;
    doc.published_at = when.value ? fromLocal(when.value) : doc.published_at && new Date(doc.published_at) < new Date() ? doc.published_at : null;
    if (await save({ status: 'published', published_at: doc.published_at }, new Date(when.value) > new Date() ? 'Scheduled' : 'Published')) el.close();
    go.disabled = false;
  } }, new Date(when.value) > new Date() ? 'Schedule' : 'Publish');
  const el = dialog(`Publish this ${noun}`, h('div', { class: 'form' }, h('p', { class: 'address' }, addressOf()), h('div', { class: 'f' }, h('label', { class: 'label', for: 'when' }, 'When'), when, h('small', {}, 'Leave empty to publish now.')),
    h('div', {}, h('p', {}, h('i', { class: `dot ${grade(lastReview.score)}` }), `SEO is ${lastReview.score} out of 100.`), problems.length > 0 && h('p', { class: 'soft' }, problems[0].text))),
  { kind: 'small', actions: [problems.length > 0 && h('button', { type: 'button', class: 'btn', onclick: () => { el.close(); tab = 'seo'; showSide(true); drawSide(); } }, 'Improve SEO'), go].filter(Boolean) });
  go.focus();
}
async function preview() {
  const view = window.open('about:blank', `preview-${doc.id}`);
  try { const { url } = await api('POST', '/preview', body()); if (view) view.location.href = url; else location.href = url; } catch (err) { view?.close(); complain(err); }
}
async function history() {
  try {
    const list = await api('GET', `/entries/${doc.id}/revisions`);
    const el = dialog('History', list.length ? h('ul', { class: 'history' }, list.map((r, i) => h('li', {}, h('span', {}, new Date(r.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }), r.author && h('span', { class: 'soft' }, `, ${r.author}`)), i === 0 && copyOf() === saved ? h('span', { class: 'soft' }, 'Current') : h('button', { type: 'button', class: 'btn', onclick: async () => {
      try { const old = await api('GET', `/entries/${doc.id}/revisions/${r.id}`); el.close(); put(JSON.stringify({ ...JSON.parse(copyOf()), ...old })); past.splice(at + 1); past.push(copyOf()); at = past.length - 1; drawBar(); toast('That version is back. Save to keep it.', false, ['Undo', () => step(-1)]); } catch (err) { complain(err); }
    } }, 'Bring back')))) : h('p', { class: 'soft' }, 'Each time you save, a version is kept here.'), { kind: 'small' });
  } catch (err) { complain(err); }
}

/** Drafts save themselves. Changes to a live page stay in this browser until you press Update. */
function keepSafe() {
  clearTimeout(autosaveTimer);
  if (copyOf() === saved) { localStorage.removeItem(storeKey); return; }
  autosaveTimer = setTimeout(async () => {
    if (doc.live || doc.state === 'scheduled') { try { localStorage.setItem(storeKey, JSON.stringify({ version: doc.version, when: Date.now(), doc: copyOf() })); } catch { /* the browser's storage is full */ } return; }
    if (!doc.id && !doc.title) return;
    try { await send({}, true); } catch (err) { complain(err); }
  }, doc.live ? 1000 : 4000);
}
let leaving = false;
const leaveQuietly = (url) => { leaving = true; localStorage.removeItem(storeKey); location.href = url; };
addEventListener('beforeunload', (e) => { if (!leaving && copyOf() !== saved) e.preventDefault(); });

/* --------------------------------------------------------------- Beginning */
document.documentElement.dataset.lights === 'off' && setLights('off');
tab = new URLSearchParams(location.search).get('tab') === 'seo' ? 'seo' : 'page';
checkKeyword();
drawSide();
drawBar();
if (!doc.id) begin();
else {
  let kept = null;
  try { kept = JSON.parse(localStorage.getItem(storeKey)); } catch { /* nothing kept */ }
  if (kept && kept.doc !== saved) {
    if (kept.version === doc.version) setTimeout(() => toast(`You left changes unsaved on ${new Date(kept.when).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.`, false, ['Bring them back', () => { put(kept.doc); past.push(copyOf()); at = past.length - 1; drawBar(); }]), 600);
    else localStorage.removeItem(storeKey);
  }
}
function start(list) { doc.blocks = list; past.length = 0; past.push(copyOf()); at = 0; saved = copyOf(); sync(); drawSide(); drawBar(); seoSoon(); }
function begin() {
  if (doc.type !== 'page') { start([makeBlock('text', doc.type === 'post' ? { place: 'center' } : { label: 'About the project' })]); return; }
  const name = h('input', { id: 'new-title', type: 'text', maxlength: 200, value: doc.title, placeholder: 'About us' });
  let chosen = false;
  const el = dialog('New page', h('div', {}, h('div', { class: 'f' }, h('label', { class: 'label', for: 'new-title' }, 'Name'), name), h('div', { class: 'layouts' }, Object.values(layouts).map((l) => h('button', { type: 'button', onclick: () => { chosen = true; doc.title = name.value.trim(); el.close(); start(l.make(doc.title || 'Page title')); if (doc.title) saved = ''; drawBar(); keepSafe(); } }, h('strong', {}, l.label), h('span', {}, l.about))))), { onclose: () => { if (!chosen) start(layouts.blank.make('Page title')); } });
  name.focus();
}
