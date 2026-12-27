// Runs the panel's screens.
import Sortable from 'sortablejs';
import { groups } from '../../src/settings.js';
import { contrast } from '../../src/theme.js';
import { library, pickMedia } from './library.js';
import { $, $$, api, ask, complain, dialog, formDialog, h, icon, iconButton, linkInput, makeForm, setLights, toast } from './ui.js';

const data = JSON.parse($('#data')?.textContent || '{}');
const reload = () => location.reload();
const later = sessionStorage.getItem('toast');
if (later) { sessionStorage.removeItem('toast'); toast(later); }
/** Reloads the list and says what happened once it is back. */
const done = (text) => { sessionStorage.setItem('toast', text); reload(); };
const t = (name, label, more = {}) => ({ name, label, type: 'text', ...more });

/* Frame */
$('[data-lights]:not(html)')?.addEventListener('click', () => setLights(document.documentElement.dataset.lights === 'off' ? 'on' : 'off'));
$('[data-side]')?.addEventListener('click', (e) => { const open = document.body.classList.toggle('side-open'); e.currentTarget.setAttribute('aria-expanded', String(open)); });
$('.screen')?.addEventListener('click', () => document.body.classList.remove('side-open'));
for (const el of $$('[data-submit]')) el.addEventListener('change', () => el.form.submit());

/* Dashboard chart */
const chart = $('.chart');
if (chart) {
  const tip = h('div', { class: 'tip', hidden: true });
  chart.append(tip);
  const show = (col) => {
    tip.textContent = col.dataset.tip;
    tip.hidden = false;
    const x = col.offsetLeft + col.offsetWidth / 2, half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(chart.clientWidth - half, Math.max(half, x))}px`;
  };
  for (const col of $$('.col', chart)) { col.addEventListener('pointerenter', () => show(col)); col.addEventListener('click', () => show(col)); }
  chart.addEventListener('pointerleave', () => { tip.hidden = true; });
}

/* Lists: choose several, then do one thing to all of them */
const verbs = { trash: 'Moved to trash', restore: 'Restored as drafts', delete: 'Deleted', publish: 'Published', draft: 'Switched to draft', approved: 'Approved', spam: 'Marked as spam' };
const bulk = $('[data-bulk]');
if (bulk) {
  const boxes = $$('.list tbody .check input'), all = $('[data-all]');
  const chosen = () => boxes.filter((b) => b.checked).map((b) => Number(b.value));
  const update = () => {
    const n = chosen().length;
    bulk.hidden = !n;
    $('span', bulk).textContent = `${n} selected`;
    all.checked = n === boxes.length;
    all.indeterminate = n > 0 && n < boxes.length;
  };
  let last = null;
  boxes.forEach((box, i) => box.addEventListener('click', (e) => { if (e.shiftKey && last !== null) for (let n = Math.min(i, last); n <= Math.max(i, last); n += 1) boxes[n].checked = box.checked; last = i; update(); }));
  all.addEventListener('change', () => { for (const b of boxes) b.checked = all.checked; update(); });
  const run = async (ids, button, action) => {
    if (button.dataset.ask && !(await ask(button.dataset.ask, 'Delete for good'))) return;
    try { await api('POST', bulk.dataset.bulk, { ids, action }); done(verbs[action]); } catch (err) { complain(err); }
  };
  for (const button of $$('[data-do]', bulk)) button.addEventListener('click', () => run(chosen(), button, button.dataset.do));
  for (const button of $$('[data-one]')) button.addEventListener('click', () => run([Number(button.closest('tr').dataset.id)], button, button.dataset.one));
  update();
}
for (const button of $$('[data-copy]')) button.addEventListener('click', async () => { try { const e = await api('POST', `/entries/${button.closest('tr').dataset.id}/duplicate`, {}); location.href = `/admin/edit/${e.id}`; } catch (err) { complain(err); } });
for (const button of $$('[data-quick]')) button.addEventListener('click', () => {
  const e = JSON.parse(button.dataset.quick);
  formDialog('Quick edit', [t('title', 'Title'), ...(e.home ? [] : [t('slug', 'Address', { help: 'The last part of the link. If you change it, the old one redirects here.' }), { name: 'status', label: 'Status', type: 'select', options: [['published', 'Published'], ['draft', 'Draft']] }])], e, async (value) => {
    await api('PATCH', `/entries/${e.id}`, { title: value.title, ...(e.home ? {} : { slug: value.slug, status: value.status }) });
    done('Saved');
  });
});
for (const box of $$('[data-featured]')) box.addEventListener('change', async () => { try { await api('PATCH', `/entries/${box.closest('tr').dataset.id}`, { featured: box.checked }); toast(box.checked ? 'Shown large on the homepage' : 'Moved to the short list'); } catch (err) { box.checked = !box.checked; complain(err); } });
const ordered = $('[data-order]');
if (ordered) Sortable.create($('tbody', ordered), { handle: '.grip', animation: 150, onEnd: async () => { try { await api('POST', ordered.dataset.order, { ids: $$('tbody tr', ordered).map((r) => Number(r.dataset.id)) }); toast('Order saved'); } catch (err) { complain(err); } } });
for (const button of $$('[data-remove]')) button.addEventListener('click', async () => { if (!(await ask(button.dataset.ask))) return; try { await api('DELETE', button.dataset.remove); done('Deleted'); } catch (err) { complain(err); } });

/* Categories, redirects and users */
for (const button of $$('[data-term]')) button.addEventListener('click', () => {
  const term = { name: '', slug: '', description: '', ...JSON.parse(button.dataset.term) };
  formDialog(`${term.id ? 'Edit' : 'Add'} ${term.kind}`, [t('name', 'Name'), t('slug', 'Address', { help: 'Leave empty to make it from the name.' }), { name: 'description', label: 'Description', type: 'textarea', help: 'Shown at the top of its page and used by Google.' }], term, async (value) => { await api(term.id ? 'PUT' : 'POST', `/terms${term.id ? `/${term.id}` : ''}`, value); done('Saved'); });
});
for (const button of $$('[data-redirect]')) {
  const open = () => {
    const r = { from: '', to: '', code: 301, ...JSON.parse(button.dataset.redirect) };
    r.code = String(r.code);
    formDialog(r.id ? 'Edit redirect' : 'Add redirect', [t('from', 'Old address', { placeholder: '/old-page' }), { name: 'code', label: 'Type', type: 'select', options: [['301', 'Permanent (301)'], ['302', 'Temporary (302)'], ['410', 'Gone for good (410)']] }, { name: 'to', label: 'New address', type: 'link', help: 'Leave empty when the page is gone for good.' }], r, async (value) => { await api(r.id ? 'PUT' : 'POST', `/redirects${r.id ? `/${r.id}` : ''}`, value); if (location.search) { sessionStorage.setItem('toast', 'Saved'); location.href = location.pathname; } else done('Saved'); });
  };
  button.addEventListener('click', open);
  if ('now' in button.dataset) open();
}
for (const button of $$('[data-user]')) button.addEventListener('click', () => {
  const u = { name: '', email: '', password: '', ...JSON.parse(button.dataset.user) };
  const el = formDialog(u.id ? 'Edit user' : 'Add user', [t('name', 'Name'), t('email', 'Email'), { name: 'role', label: 'Role', type: 'select', options: [['admin', 'Administrator'], ['editor', 'Editor'], ['author', 'Author']] }, t('password', u.id ? 'New password' : 'Password', { help: u.id ? 'Leave empty to keep the one they have.' : 'At least 10 characters. Tell it to them in person.' })], u, async (value) => { await api(u.id ? 'PUT' : 'POST', `/users${u.id ? `/${u.id}` : ''}`, value); done('Saved'); });
  $$('.f input', el).at(-1).setAttribute('autocomplete', 'new-password');
});
$('[data-clear]')?.addEventListener('click', async () => { if (await ask('Clear the whole list?', 'Clear')) { await api('POST', '/missing/clear', {}).then(() => done('Cleared'), complain); } });
for (const button of $$('[data-forget]')) button.addEventListener('click', () => { const row = button.closest('tr'); api('POST', '/missing/clear', { path: row.dataset.path }).then(() => row.remove(), complain); });

/* Messages and comments */
const open = $('[data-message]');
if (open) {
  const change = (action) => api('POST', '/messages/bulk', { ids: [Number(open.dataset.message)], action });
  if ('new' in open.dataset) change('read').then(() => { $('.mail-list [aria-current]')?.closest('li').classList.remove('new'); const n = $('.side a[href="/admin/messages"] b'); if (n) { n.textContent = Number(n.textContent) - 1 || ''; n.hidden = !n.textContent; } }).catch(() => {});
  for (const button of $$('[data-mail]', open)) button.addEventListener('click', async () => {
    if (button.dataset.ask && !(await ask(button.dataset.ask, 'Delete for good'))) return;
    try { await change(button.dataset.mail); sessionStorage.setItem('toast', { new: 'Marked as unread', read: 'Moved to inbox', spam: 'Marked as spam', trash: 'Moved to trash', delete: 'Deleted' }[button.dataset.mail]); const url = new URL(location.href); url.searchParams.delete('id'); location.href = url; } catch (err) { complain(err); }
  });
}
for (const button of $$('[data-reply]')) button.addEventListener('click', () => formDialog('Reply', [{ name: 'body', label: 'Your reply', type: 'textarea', help: 'This also approves the comment.' }], { body: '' }, async (value) => { await api('POST', `/comments/${button.closest('tr').dataset.id}/reply`, value); done('Reply published'); }, { label: 'Publish reply' }));

/* Media */
const shelf = $('#library');
if (shelf) { const view = library(); shelf.append(view); $('[data-upload]').addEventListener('click', () => view.openFiles()); }

/* SEO table */
for (const field of $$('[data-seo]')) {
  let before = field.value;
  field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); field.blur(); } });
  field.addEventListener('blur', async () => {
    if (field.value.trim() === before) return;
    try { await api('PATCH', `/seo/${field.closest('tr').dataset.id}`, { [field.dataset.seo]: field.value }); before = field.value.trim(); toast('Saved'); } catch (err) { complain(err); }
  });
}

/* Settings screens */
let unsaved = false;
addEventListener('beforeunload', (e) => { if (unsaved) e.preventDefault(); });
const settings = $('[data-settings]');
if (settings) {
  const { group, value, sources } = data;
  const save = h('button', { type: 'button', class: 'btn main', disabled: true, onclick: store }, 'Save changes');
  const touch = () => { unsaved = true; save.disabled = false; };
  const pick = (options) => pickMedia(sources, options);
  settings.append(h('header', { class: 'title sticky' }, h('h1', {}, groups[group]?.title || 'Menus'), h('div', { class: 'actions' }, save)));
  let form;
  if (group === 'menus') settings.append(menus(value, touch));
  else {
    const extra = { appearance: looks, titles: snippet, search: robotsNote }[group]?.(value, sources);
    form = makeForm(groups[group].fields, value, { sources, pick, change: () => { touch(); extra?.draw?.(); } });
    settings.append(h('div', { class: extra ? 'beside' : '' }, form, extra));
    extra?.draw?.();
  }
  async function store() {
    save.disabled = true;
    form?.showErrors();
    try { Object.assign(value, await api('PUT', `/settings/${group}`, value)); unsaved = false; toast('Saved'); if (group === 'general') $('.side-brand').firstChild.textContent = `${value.name} `; } catch (err) { save.disabled = false; form?.showErrors(err.errors); if (!Object.keys(err.errors || {}).length || !form) complain(err); }
  }
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (!save.disabled) store(); } });
}

function looks(value) {
  const box = h('aside', { class: 'looks' });
  const sample = (title, paper, ink, accent) => {
    const low = [contrast(ink, paper) < 7 && 'Text is hard to read on this background.', contrast(accent, paper) < 3 && 'The accent is hard to see on this background.'].filter(Boolean);
    return h('div', {}, h('div', { class: 'sample', style: `background:${paper};color:${ink}` }, h('strong', {}, 'Websites that hold up'), h('span', { class: 'sample-go', style: `--brick:${accent}` }, 'Start a project')), h('p', { class: low.length ? 'wrong' : 'soft' }, low.join(' ') || `${title}: easy to read.`));
  };
  box.draw = () => box.replaceChildren(sample('Lights on', value.paper, value.ink, value.accent), sample('Lights off', value.paperDark, value.inkDark, value.accentDark),
    h('button', { type: 'button', class: 'btn', onclick: () => {
      const start = { accent: '#b9371f', paper: '#e9eaeb', ink: '#000000', accentDark: '#cf4a30', paperDark: '#0d0d0d', inkDark: '#f1f1f0' };
      for (const [key, color] of Object.entries(start)) { value[key] = color; const input = $$('.color input[type="color"]', settings)[Object.keys(start).indexOf(key)]; input.value = color; input.dispatchEvent(new Event('input')); }
    } }, 'Use the original colours'));
  return box;
}
function snippet(value) {
  const box = h('aside', {});
  const fill = (template, title) => template.replace(/%title%/g, title).replace(/%site%/g, $('.side-brand').textContent.trim()).replace(/%sep%/g, value.separator).replace(/%\w+%/g, '').replace(/\s+/g, ' ').trim();
  box.draw = () => box.replaceChildren(h('h2', {}, 'In search results'), ...[['page', 'About us'], ['post', 'How to choose a web agency'], ['project', 'LR Fragrances']].map(([key, title]) => h('p', { class: 'found' }, fill(value[key], title))));
  return box;
}
function robotsNote() {
  return h('aside', {}, h('h2', {}, 'What search engines read'), ...[['/sitemap.xml', 'Sitemap', 'Give this address to Google Search Console.'], ['/robots.txt', 'robots.txt', 'Says what crawlers may open.'], ['/llms.txt', 'llms.txt', 'A plain summary for AI assistants.'], ['/feed.xml', 'RSS feed', 'New posts for readers and apps.']].map(([url, name, about]) => h('p', {}, h('a', { href: url, target: '_blank' }, name), h('br'), h('span', { class: 'soft' }, about))));
}

function menus(value, touch) {
  const box = h('div', { class: 'menus' });
  const part = (key, title, about) => {
    const list = h('ol', { class: 'menu-list' });
    const read = () => { value[key] = $$(':scope > li', list).map((li) => ({ ...li.item, children: $$(':scope > ol > li', li).map((c) => ({ ...c.item, children: undefined })) })); touch(); };
    const row = (item, open = false) => {
      const li = h('li', {});
      li.item = { label: item.label || '', url: item.url || '', newTab: Boolean(item.newTab) };
      const name = h('strong', {}, li.item.label || 'New link'), where = h('span', { class: 'soft' }, li.item.url);
      const label = h('input', { type: 'text', value: li.item.label, oninput: (e) => { li.item.label = e.target.value; name.textContent = e.target.value || 'New link'; read(); } });
      const link = linkInput(li.item.url, (url, found) => { li.item.url = url; where.textContent = url; if (found && !li.item.label) { label.value = found.title; li.item.label = found.title; name.textContent = found.title; } read(); });
      const kids = h('ol', { class: 'menu-list' }, (item.children || []).map((c) => row(c)));
      sort(kids);
      li.append(h('details', { open }, h('summary', {}, h('span', { class: 'grip' }, icon('grip-vertical')), name, where, iconButton('trash-2', 'Remove', (e) => { e.preventDefault(); li.remove(); read(); })),
        h('div', { class: 'form' }, h('div', { class: 'f' }, h('label', { class: 'label' }, 'Link to'), link), h('label', { class: 'f' }, h('span', { class: 'label' }, 'Text'), label), h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: li.item.newTab, onchange: (e) => { li.item.newTab = e.target.checked; read(); } }), ' Open in a new tab'))), kids);
      return li;
    };
    const sort = (el) => Sortable.create(el, { group: { name: key, put: (to, from, dragged) => to.el === list || key === 'header' && !$(':scope > ol > li', dragged) }, handle: '.grip', animation: 150, fallbackOnBody: true, swapThreshold: 0.6, onEnd: read });
    list.append(...value[key].map((i) => row(i)));
    sort(list);
    return h('section', {}, h('h2', {}, title), h('p', { class: 'help' }, about), list, h('button', { type: 'button', class: 'btn', onclick: () => { const li = row({}, true); list.append(li); read(); $('.link-field input', li).focus(); } }, 'Add link'));
  };
  box.append(part('header', 'Main menu', 'Drag to reorder. Drop a link just below another, to the right, to place it inside.'), part('footer', 'Footer menu', 'Small links at the bottom of every page.'));
  return box;
}

/* Simple forms: profile and tools */
for (const form of $$('[data-api]')) form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const [method, path] = form.dataset.api.split(' ');
  const button = $('button.btn:not([type="button"])', form);
  for (const el of $$('.wrong', form)) el.remove();
  button.disabled = true;
  try {
    const reply = await api(method, path, Object.fromEntries(new FormData(form)));
    if (form.dataset.done === 'github') dialog('Import from GitHub', h('p', {}, reply.added ? `Added ${reply.added} ${reply.added === 1 ? 'project' : 'projects'} as drafts.` : 'Nothing new to add. Repositories need a description to be imported.'), { kind: 'small', actions: [h('a', { class: 'btn main', href: '/admin/projects?status=draft' }, 'See drafts')] });
    else { toast(form.dataset.done); for (const p of $$('[type="password"]', form)) p.value = ''; }
  } catch (err) {
    const known = Object.entries(err.errors || {}).filter(([k]) => form.elements[k]);
    for (const [key, text] of known) form.elements[key].after(h('small', { class: 'wrong', role: 'alert' }, text));
    if (known.length) form.elements[known[0][0]].focus(); else complain(err);
  }
  button.disabled = false;
});
$('[data-import]')?.addEventListener('click', () => $('#import').click());
$('#import')?.addEventListener('change', async (e) => {
  const [file] = e.target.files;
  e.target.value = '';
  if (!file) return;
  let backup;
  try { backup = JSON.parse(await file.text()); } catch { toast('This file is not a backup.', true); return; }
  if (!(await ask(`This backup has ${backup.entries?.length || 0} pages, posts and projects, made on ${new Date(backup.made || Date.now()).toLocaleDateString()}. Restore it now?`, 'Restore'))) return;
  try { const r = await api('POST', '/import', { ...backup, withSettings: $('#with-settings').checked }); done(`Restored: ${r.added} added, ${r.replaced} replaced`); } catch (err) { complain(err); }
});

