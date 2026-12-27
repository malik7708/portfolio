// Runs inside the editor's page. The page is drawn by the site's own templates; this file
// makes its text editable and tells the editor (the window around it) what changed.
import { Editor, Node } from '@tiptap/core';
import { TableKit } from '@tiptap/extension-table';
import { TextAlign } from '@tiptap/extension-text-align';
import { Placeholder } from '@tiptap/extensions';
import StarterKit from '@tiptap/starter-kit';

const host = window.parent.pakkaEditor;
const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const area = $('[data-blocks]');
const editors = new Map(); // "block id, field" -> TipTap editor
const walls = new Map();
let selected = '', active = null;

const Picture = Node.create({
  name: 'image', group: 'block', draggable: true,
  addAttributes: () => ({ src: { default: '' }, alt: { default: '' }, name: { default: '', parseHTML: (el) => el.dataset.name, renderHTML: (a) => ({ 'data-name': a.name }) } }),
  parseHTML: () => [{ tag: 'img[data-name]' }],
  renderHTML: ({ HTMLAttributes }) => ['img', HTMLAttributes],
});

const html = (editor) => (editor.isEmpty && !$('img, table, hr', editor.view.dom) ? '' : editor.getHTML().replace(/(<p[^>]*><\/p>)+$/, ''));

function makeRich(el, id) {
  const path = el.dataset.rich, key = `${id} ${path}`;
  const content = el.innerHTML;
  el.replaceChildren();
  const files = (list, at) => {
    const pictures = [...(list || [])].filter((f) => f.type.startsWith('image/'));
    if (pictures.length) host.addPictures(pictures, (attrs) => editor.chain().insertContentAt(at ?? editor.state.selection.to, { type: 'image', attrs }).run());
    return pictures.length > 0;
  };
  const editor = new Editor({
    element: { mount: el }, content, injectCSS: false, textDirection: 'auto',
    extensions: [
      // Undo covers the whole page, so the editor around this keeps the history.
      StarterKit.configure({ undoRedo: false, heading: { levels: [2, 3, 4] }, link: { openOnClick: false, HTMLAttributes: { target: null, rel: null, class: null } }, dropcursor: { color: 'var(--brick)', width: 3 } }),
      TableKit.configure({ table: { resizable: false } }), TextAlign.configure({ types: ['heading', 'paragraph'] }), Picture,
      Placeholder.configure({ placeholder: 'Write here, or type / to add a section', showOnlyCurrent: false }),
    ],
    editorProps: {
      handlePaste: (view, e) => files(e.clipboardData?.files),
      handleDrop: (view, e, slice, moved) => !moved && files(e.dataTransfer?.files, view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos),
      handleKeyDown: (view, e) => {
        const { $from, empty } = view.state.selection;
        if (e.key === '/' && empty && $from.parent.type.name === 'paragraph' && !$from.parent.content.size && $from.depth === 1) { e.preventDefault(); host.insertAfter(id); return true; }
        if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); host.editLink(); return true; }
        return false;
      },
    },
    onUpdate: () => host.typed(id, path, html(editor)),
    onFocus: () => { active = editor; select(id); host.formatting(editor); },
    onSelectionUpdate: () => { if (active === editor) host.formatting(editor); },
    onTransaction: () => { if (active === editor) host.formatting(editor); },
  });
  editors.set(key, editor);
}

/** Lets someone type straight into an element that holds plain text. */
function makeText(el, change) {
  el.contentEditable = 'plaintext-only';
  if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
  el.spellcheck = true;
  const long = el.classList.contains('lines') || el.closest('.intro');
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (!long || el.closest('.intro'))) { e.preventDefault(); el.blur(); } });
  // Space would press the button or open the question this text sits in.
  el.addEventListener('keyup', (e) => { if (e.key === ' ') e.preventDefault(); });
  el.addEventListener('focus', () => { if (active) { active = null; host.formatting(null); } });
  el.addEventListener('input', () => {
    const value = el.innerText.replace(/\u00a0/g, ' ').replace(/\n$/, '');
    if (!value.trim() && el.childNodes.length) el.replaceChildren();
    change(long ? value : value.replace(/\s*\n\s*/g, ' '));
  });
}

const free = (el) => {
  const id = el.dataset.block;
  for (const [key, editor] of editors) if (key.startsWith(`${id} `)) { if (active === editor) { active = null; host.formatting(null); } editor.destroy(); editors.delete(key); }
  walls.get(id)?.destroy();
  walls.delete(id);
};

async function startWall(el, id) {
  const canvas = $('canvas', el), { word } = canvas.dataset;
  const urdu = /^[پکا\s]*$/.test(word) ? 'Nastaliq' : '"Nastaliq Full"';
  const [{ createWall }] = await Promise.all([import('../js/wall.js'), document.fonts.load(`500 100px ${urdu}`, word), document.fonts.load('500 100px Schibsted', word)]);
  if (!el.isConnected) return;
  let wall = null;
  try { wall = createWall(canvas, { word, family: `${urdu}, Schibsted, serif`, dark: document.documentElement.dataset.lights === 'off', calm: true }); } catch { /* shown flat below */ }
  if (!wall) { el.classList.add('plain'); return; }
  walls.set(id, wall);
  canvas.classList.add('ready');
}

function prepare(el) {
  const id = el.dataset.block;
  // Text inside a real button cannot be selected in every browser.
  for (const button of $$('button.send, button.knock', el)) { const span = document.createElement('span'); span.className = button.className; span.append(...button.childNodes); button.replaceWith(span); }
  for (const text of $$('[data-edit]', el)) makeText(text, (value) => host.typed(id, text.dataset.edit, value));
  for (const rich of $$('[data-rich]', el)) makeRich(rich, id);
  if (el.classList.contains('hero')) startWall(el, id);
}

function fromHtml(markup) {
  const holder = document.createElement('template');
  holder.innerHTML = markup;
  return holder.content.firstElementChild;
}

/* Tools drawn over the page */
const tools = document.createElement('div');
tools.className = 'ed-tools';
tools.hidden = true;
const plus = document.createElement('button');
plus.className = 'ed-plus';
plus.type = 'button';
plus.hidden = true;
plus.append(host.icon('plus', document), 'Add section');
plus.addEventListener('click', () => host.insertAfter(selected));
document.body.append(tools, plus);
function drawTools() {
  const el = selected && $(`[data-block="${selected}"]`);
  tools.hidden = plus.hidden = !el;
  if (!el) return;
  const box = el.getBoundingClientRect(), top = box.top + scrollY;
  tools.style.top = `${Math.max(scrollY, Math.min(top, top + box.height - 40))}px`;
  plus.style.top = `${top + box.height}px`;
}
addEventListener('scroll', drawTools, { passive: true });
const size = new ResizeObserver(drawTools);
size.observe(area);

function select(id, { scroll = false, quiet = false } = {}) {
  if (selected !== id) {
    selected = id;
    for (const el of $$('[data-block]')) el.classList.toggle('ed-on', el.dataset.block === id);
    tools.replaceChildren(...(id ? host.blockTools(id, document) : []));
    if (!quiet) host.selected(id);
  }
  if (scroll) $(`[data-block="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  drawTools();
}

document.addEventListener('click', (e) => {
  if (tools.contains(e.target) || plus.contains(e.target)) return;
  const pick = e.target.closest('[data-pick]');
  const el = e.target.closest('[data-block]');
  // Links and forms on the page must not take you away from the editor.
  if (e.target.closest('a, button, summary, label, input, textarea')) e.preventDefault();
  select(el?.dataset.block || '');
  if (el && pick) host.pickInto(el.dataset.block, pick.dataset.pick);
  if (!el && !e.target.closest('[data-entry]')) host.pageSelected();
}, true);
document.addEventListener('submit', (e) => e.preventDefault(), true);
document.addEventListener('focusin', (e) => { const el = e.target.closest?.('[data-block]'); if (el) select(el.dataset.block); });
document.addEventListener('keydown', (e) => {
  if (host.shortcut(e)) return;
  const typing = e.target.isContentEditable;
  if (e.key === 'Escape') { if (typing) e.target.blur(); else select(''); }
  if (!typing && selected && ['Delete', 'Backspace'].includes(e.key)) { e.preventDefault(); host.removeBlock(selected); }
});
// Pictures can be dropped on any section that shows one.
document.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); const el = e.target.closest('[data-block]'); for (const b of $$('.ed-drop')) if (b !== el) b.classList.remove('ed-drop'); el?.classList.add('ed-drop'); } });
document.addEventListener('drop', (e) => { for (const b of $$('.ed-drop')) b.classList.remove('ed-drop'); if (!e.dataTransfer?.files.length || e.defaultPrevented) return; e.preventDefault(); const el = e.target.closest('[data-block]'); if (el) host.dropFiles(el.dataset.block, [...e.dataTransfer.files]); });

window.canvas = {
  /** Puts new markup on the page. Sections that did not change stay as they are, with their cursor. */
  draw({ before, after, blocks = {}, order }) {
    for (const [name, markup] of [['before', before], ['after', after]]) {
      if (markup === undefined) continue;
      const shell = $(`[data-shell="${name}"]`);
      shell.innerHTML = markup;
      for (const el of $$('[data-entry]', shell)) makeText(el, (value) => host.typedEntry(el.dataset.entry, value));
    }
    const have = new Map($$(':scope > [data-block]', area).map((el) => [el.dataset.block, el]));
    for (const [id, el] of have) if (!order.includes(id)) { free(el); el.remove(); have.delete(id); }
    for (const [id, markup] of Object.entries(blocks)) {
      const el = fromHtml(markup);
      if (!el || !order.includes(id)) continue;
      const old = have.get(id);
      if (old) { free(old); old.replaceWith(el); } else area.append(el);
      have.set(id, el);
      el.classList.toggle('ed-on', id === selected);
      prepare(el);
    }
    order.forEach((id, i) => { const el = have.get(id); if (el && area.children[i] !== el) area.insertBefore(el, area.children[i] || null); });
    area.classList.toggle('ed-empty', !order.length);
    if (selected && !order.includes(selected)) select('');
    drawTools();
  },
  /** Changes one text without redrawing its section. Gives back false when that is not possible. */
  patch(id, path, value) {
    const editor = editors.get(`${id} ${path}`);
    if (editor) {
      const { from, to } = editor.state.selection;
      editor.commands.setContent(value, { emitUpdate: false });
      const end = editor.state.doc.content.size;
      editor.commands.setTextSelection({ from: Math.min(from, end), to: Math.min(to, end) });
      return true;
    }
    const el = $(`[data-block="${id}"] [data-edit="${path}"]`);
    if (el) el.textContent = value;
    return Boolean(el);
  },
  patchEntry(name, value, force = false) { const el = $(`[data-entry="${name}"]`); if (el && (force || document.activeElement !== el) && el.innerText !== value) el.textContent = value; },
  select,
  focus(id) { const editor = [...editors].find(([key]) => key.startsWith(`${id} `))?.[1]; if (editor) editor.commands.focus('start'); else $(`[data-block="${id}"] [data-edit]`)?.focus(); },
  editor: () => active,
  lights(value) { document.documentElement.dataset.lights = value; for (const wall of walls.values()) wall.lights(value === 'on'); },
};
host.ready();
