// The media library: a screen of its own, and a window for choosing pictures.
import { $, $$, api, ask, complain, dialog, fileSize, h, icon, sendFile, toast } from './ui.js';

export function library({ choosing = false, many = false, kind = '', only = false, onchoose = () => {} } = {}) {
  const chosen = new Map();
  let items = [], total = 0, q = '', current = null, turn = 0;
  const grid = h('div', { class: 'media-grid' }), side = h('div', { class: 'media-side', hidden: true }), more = h('button', { type: 'button', class: 'btn', hidden: true, onclick: () => load(false) }, 'Show more');
  const nothing = h('div', { class: 'nothing', hidden: true });
  const input = h('input', { type: 'file', multiple: true, hidden: true, accept: kind === 'image' ? 'image/*' : kind === 'video' ? 'video/mp4,video/webm' : 'image/*,.pdf,video/mp4,video/webm', onchange: () => { upload([...input.files]); input.value = ''; } });
  const queue = h('ul', { class: 'queue' });

  const tile = (m) => h('button', { type: 'button', class: 'media-item', 'aria-pressed': 'false', 'data-id': m.id, onclick: (e) => press(m, e), ondblclick: () => { if (choosing) onchoose([m]); } },
    m.kind === 'image' ? h('img', { src: m.small, alt: m.alt || m.title, loading: 'lazy' }) : h('span', {}, icon(m.kind === 'video' ? 'play' : 'file-text'), m.title), h('i', {}, icon('check')));
  const mark = () => {
    for (const el of $$('.media-item', grid)) { const on = chosen.has(Number(el.dataset.id)); el.setAttribute('aria-pressed', String(on)); }
    showSide();
  };
  const press = (m, e) => {
    const several = choosing ? many : e.shiftKey || e.ctrlKey || e.metaKey;
    if (several && chosen.has(m.id)) chosen.delete(m.id);
    else { if (!several) chosen.clear(); chosen.set(m.id, m); }
    current = chosen.get(m.id) || [...chosen.values()].at(-1) || null;
    mark();
    box.dispatchEvent(new CustomEvent('chosen', { detail: [...chosen.values()] }));
  };

  async function load(fresh = true) {
    const mine = ++turn;
    try {
      const reply = await api('GET', `/media?from=${fresh ? 0 : items.length}&q=${encodeURIComponent(q)}&kind=${kind}`);
      if (mine !== turn) return;
      if (fresh) { items = []; grid.replaceChildren(); }
      items.push(...reply.items);
      total = reply.total;
      grid.append(...reply.items.map(tile));
      more.hidden = items.length >= total;
      nothing.hidden = total > 0;
      nothing.replaceChildren(h('p', {}, q ? `Nothing matches “${q}”.` : 'No files yet. Drop some here, or use Upload files.'));
      mark();
    } catch (err) { complain(err); }
  }

  async function upload(files) {
    for (const file of files) {
      const bar = h('i', {}), state = h('span', {}, 'Uploading'), row = h('li', {}, h('strong', {}, file.name), state, bar);
      queue.append(row);
      try {
        // Photos are resized after they arrive, which takes a moment.
        const m = await sendFile(file, (part) => { bar.style.width = `${part * 100}%`; if (part === 1) state.textContent = 'Preparing sizes'; });
        row.remove();
        if (!kind || m.kind === kind) { items.unshift(m); grid.prepend(tile(m)); nothing.hidden = true; if (!many) chosen.clear(); chosen.set(m.id, m); current = m; mark(); box.dispatchEvent(new CustomEvent('chosen', { detail: [...chosen.values()] })); }
      } catch (err) { state.textContent = err.message; row.classList.add('wrong'); bar.remove(); row.append(h('button', { type: 'button', class: 'btn plain', onclick: () => row.remove() }, 'Dismiss')); }
    }
  }

  function showSide() {
    side.hidden = !current;
    if (!current) return side.replaceChildren();
    const m = current;
    if (chosen.size > 1 && !choosing) return side.replaceChildren(h('p', {}, `${chosen.size} files selected`), h('button', { type: 'button', class: 'btn danger', onclick: remove }, 'Delete all'));
    const save = (key) => async (e) => {
      if (e.target.value.trim() === (m[key] || '')) return;
      m[key] = e.target.value.trim();
      try { await api('PUT', `/media/${m.id}`, m); toast('Saved'); } catch (err) { complain(err); }
    };
    const field = (key, label, help, tag = 'input') => h('label', { class: 'f' }, h('span', {}, label), h(tag, { value: m[key] || '', onchange: save(key), rows: tag === 'textarea' ? 2 : undefined }), help && h('small', {}, help));
    const uses = h('p', { class: 'soft' });
    side.replaceChildren(
      m.kind === 'image' ? h('img', { src: m.url, alt: '' }) : m.kind === 'video' ? h('video', { src: m.url, controls: true }) : icon('file-text'),
      m.kind === 'image' && field('alt', 'Alt text', 'Describe the picture for Google and for people who can’t see it.', 'textarea') || '',
      field('title', 'Name'), field('caption', 'Notes'),
      h('p', { class: 'soft' }, [m.width && `${m.width} by ${m.height} pixels`, m.bytes && fileSize(m.bytes)].filter(Boolean).join(', ')), uses,
      ...(choosing ? [] : [h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => navigator.clipboard.writeText(new URL(m.url, location.href).href).then(() => toast('Address copied'), () => toast('Your browser blocked copying.', true)) }, 'Copy address'), h('button', { type: 'button', class: 'btn danger', onclick: remove }, 'Delete'))]),
    );
    if (!choosing) api('GET', `/media/${m.id}/uses`).then((list) => { if (current === m) uses.replaceChildren(...(list.length ? ['Used in ', ...list.flatMap((u, i) => [i ? ', ' : '', u.url || u.id ? h('a', { href: u.url || `/admin/edit/${u.id}` }, u.title) : u.title || String(u)])] : ['Not used anywhere yet.'])); }).catch(() => {});
    return undefined;
  }
  async function remove() {
    const list = [...chosen.values()];
    const used = list.length === 1 ? await api('GET', `/media/${list[0].id}/uses`).catch(() => []) : [];
    if (!(await ask(`${list.length === 1 ? 'Delete this file' : `Delete ${list.length} files`} for good?${used.length ? ` It is still used in ${used.length} ${used.length === 1 ? 'place' : 'places'} and will disappear there.` : ''}`))) return;
    try {
      await api('POST', '/media/delete', { ids: list.map((m) => m.id) });
      items = items.filter((m) => !chosen.has(m.id));
      for (const m of list) $(`[data-id="${m.id}"]`, grid)?.remove();
      chosen.clear(); current = null; mark(); toast('Deleted');
    } catch (err) { complain(err); }
  }

  let timer;
  const kinds = only ? null : h('select', { 'aria-label': 'Type of file', onchange: (e) => { kind = e.target.value; load(); } }, [['', 'All files'], ['image', 'Pictures'], ['video', 'Videos'], ['file', 'Documents']].map(([v, l]) => h('option', { value: v }, l)));
  const search = h('input', { type: 'search', placeholder: 'Search media', 'aria-label': 'Search media', oninput: (e) => { q = e.target.value; clearTimeout(timer); timer = setTimeout(load, 200); } });
  const box = h('div', { class: 'library' }, h('div', { class: 'tools' }, choosing ? h('button', { type: 'button', class: 'btn', onclick: () => input.click() }, 'Upload files') : h('span', {}), h('div', { class: 'search' }, kinds, search)), queue, h('div', { class: 'media' }, h('div', {}, grid, nothing, more), side), input);
  let inside = 0;
  box.addEventListener('dragenter', (e) => { if (e.dataTransfer.types.includes('Files')) { inside += 1; box.classList.add('drop'); } });
  box.addEventListener('dragleave', () => { inside = Math.max(0, inside - 1); if (!inside) box.classList.remove('drop'); });
  box.addEventListener('dragover', (e) => e.preventDefault());
  box.addEventListener('drop', (e) => { e.preventDefault(); inside = 0; box.classList.remove('drop'); upload([...e.dataTransfer.files]); });
  box.openFiles = () => input.click();
  box.upload = upload;
  load();
  return box;
}

/** Opens the library in a window. Gives back the chosen files, or an empty list. */
export function pickMedia(sources, { kind = 'image', many = false, files = null } = {}) {
  return new Promise((done) => {
    let answer = [];
    const finish = (list) => { answer = list; for (const m of list) if (sources?.media) sources.media[m.name] = { small: m.small, alt: m.alt, title: m.title, kind: m.kind, sizes: m.sizes, id: m.id }; el.close(); };
    const use = h('button', { type: 'button', class: 'btn main', disabled: true, onclick: () => finish(picked) }, many ? 'Add pictures' : 'Use this');
    let picked = [];
    const view = library({ choosing: true, many, kind, only: true, onchoose: finish });
    view.addEventListener('chosen', (e) => { picked = e.detail; use.disabled = !picked.length; if (many) use.textContent = picked.length > 1 ? `Add ${picked.length} pictures` : 'Add pictures'; });
    const el = dialog(kind === 'video' ? 'Choose a video' : many ? 'Choose pictures' : 'Choose a picture', view, { kind: 'large', onclose: () => done(answer), actions: [use] });
    if (files) view.upload(files);
  });
}
