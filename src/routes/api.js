// What the panel's buttons and forms call. Everything answers in JSON.
import { randomUUID } from 'node:crypto';
import express, { Router } from 'express';
import { Invalid, one, query, transaction } from '../db.js';
import { can, canEdit, checkToken, checkUser, createUser, passwordMatches, setPassword } from '../auth.js';
import { blocks } from '../blocks.js';
import { address, cleanBlocks, cleanSeo, plain, slugify, whole } from '../clean.js';
import { groups } from '../settings.js';
import { syncGithub } from '../github.js';
import { receive, removeMedia, usedIn } from '../media.js';
import { pageLocals } from '../render.js';
import { sameKeyword } from '../seo.js';
import { cleanEntry, duplicateEntry, isLive, kinds, liveProjects, livePosts, load, movePaths, now, saveEntry, saveSettings, setStatus, statusOf, toProject } from '../store.js';

export const api = Router();

const big = express.json({ limit: '60mb' }), normal = express.json({ limit: '6mb' });
api.use((req, res, next) => (req.path === '/import' ? big : normal)(req, res, next));
api.use(checkToken);
const need = (area) => (req, res, next) => next(can(req.user, area) ? undefined : new Invalid('Your role does not allow this.', 403));
const ids = (value) => (Array.isArray(value) ? value : [value]).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 500);
const idOf = (req) => ids(req.params.id)[0] || 0;

/* Pages, posts and projects */
export const forEditor = (e) => ({
  id: e.id, type: e.type, title: e.title, slug: e.slug, status: e.status, state: statusOf(e), excerpt: e.excerpt || '', image: e.image || '', parent_id: e.parent_id, published_at: e.published_at, updated_at: e.updated_at,
  blocks: e.blocks, seo: e.seo, meta: e.meta, version: e.version, path: e.path, live: isLive(e), categories: e.terms.filter((t) => t.kind === 'category').map((t) => t.id), tags: e.terms.filter((t) => t.kind === 'tag').map((t) => t.name),
});
const mine = (req, id) => {
  const e = now().byId.get(id);
  if (!e) throw new Invalid('This no longer exists.', 404);
  if (!canEdit(req.user, e)) throw new Invalid('Your role does not allow this.', 403);
  return e;
};
const mayCreate = (req, type) => { if (!canEdit(req.user, { type, id: 0 })) throw new Invalid('Your role does not allow this.', 403); };
/** Raw HTML can change a page's look completely, so authors cannot add it. */
const trusted = (req, input) => (can(req.user, 'content') ? input : { ...input, blocks: (Array.isArray(input.blocks) ? input.blocks : []).filter((b) => b?.type !== 'html') });

api.post('/entries', async (req, res) => {
  mayCreate(req, req.body.type);
  if (!Object.hasOwn(kinds, req.body.type)) throw new Invalid('Unknown type.');
  res.status(201).json(forEditor(await saveEntry(0, trusted(req, req.body), req.user)));
});
api.post('/entries/bulk', async (req, res) => {
  const list = ids(req.body.ids);
  for (const id of list) mine(req, id);
  await setStatus(list, req.body.action);
  res.json({ ok: true });
});
api.post('/entries/order', need('content'), async (req, res) => {
  const list = ids(req.body.ids);
  if (list.length) await query(`UPDATE entries SET sort_order = CASE id ${list.map(() => 'WHEN ? THEN ?').join(' ')} END WHERE id IN (?)`, [...list.flatMap((id, i) => [id, i]), list]);
  await load();
  res.json({ ok: true });
});
api.get('/entries/:id', (req, res) => res.json(forEditor(mine(req, idOf(req)))));
api.put('/entries/:id', async (req, res) => {
  mine(req, idOf(req));
  res.json(forEditor(await saveEntry(idOf(req), trusted(req, req.body), req.user, { autosave: req.query.autosave === '1' })));
});
api.patch('/entries/:id', async (req, res) => {
  const e = mine(req, idOf(req));
  const { title, slug, status, published_at, seo, featured } = req.body;
  const input = { ...e, ...(title !== undefined && { title }), ...(slug !== undefined && { slug }), ...(status !== undefined && { status }), ...(published_at !== undefined && { published_at }), ...(seo && { seo: { ...e.seo, ...seo } }), ...(featured !== undefined && { meta: { ...e.meta, featured } }) };
  res.json(forEditor(await saveEntry(e.id, input, req.user)));
});
api.post('/entries/:id/duplicate', async (req, res) => { mine(req, idOf(req)); res.status(201).json(forEditor(await duplicateEntry(idOf(req), req.user))); });
api.get('/entries/:id/revisions', async (req, res) => {
  mine(req, idOf(req));
  res.json(await query('SELECT r.id, r.created_at, u.name AS author FROM revisions r LEFT JOIN users u ON u.id = r.user_id WHERE r.entry_id = ? ORDER BY r.id DESC', [idOf(req)]));
});
api.get('/entries/:id/revisions/:revision', async (req, res) => {
  mine(req, idOf(req));
  const row = await one('SELECT data FROM revisions WHERE id = ? AND entry_id = ?', [Number(req.params.revision) || 0, idOf(req)]);
  if (!row) throw new Invalid('This version no longer exists.', 404);
  res.json(JSON.parse(row.data));
});

/** Draws blocks exactly as the site does, for the editor. */
api.post('/render', (req, res, next) => {
  const locals = { ...pageLocals(), edit: true, lights: res.locals.lights };
  const draw = (view, data) => new Promise((done, fail) => { req.app.render(view, { ...locals, ...data }, (err, html) => (err ? fail(err) : done(html.trim()))); });
  const work = async () => {
    const out = {};
    if (req.body.entry) {
      const old = now().byId.get(Number(req.body.entry.id));
      const entry = { ...cleanEntry(req.body.entry, old), id: old?.id || 0, terms: now().terms.filter((t) => (req.body.entry.categories || []).includes(t.id)).concat((req.body.entry.tags || []).map((name) => ({ kind: 'tag', name, path: '#' }))) };
      const live = entry.type === 'project' ? liveProjects() : livePosts();
      const data = { entry, project: toProject(entry), following: entry.type === 'page' ? null : live.find((e) => e.id !== entry.id) || null };
      if (!req.body.entry.title) { entry.title = ''; data.project.title = ''; }
      out.before = await draw(`shell/${entry.type}-before`, data);
      out.after = await draw(`shell/${entry.type}-after`, data);
    }
    if (req.body.blocks) {
      const list = cleanBlocks(req.body.blocks);
      out.blocks = Object.fromEntries(await Promise.all(list.map(async (b) => [b.id, await draw('partials/blocks', { list: [b] })])));
    }
    res.json(out);
  };
  work().catch(next);
});
api.post('/preview', async (req, res) => {
  const old = now().byId.get(Number(req.body.id));
  if (old) mine(req, old.id); else mayCreate(req, req.body.type);
  const entry = { ...cleanEntry(trusted(req, req.body), old), id: old?.id || 0, updated_at: new Date(), author: req.user.name, terms: now().terms.filter((t) => ids(req.body.categories || []).includes(t.id)) };
  entry.published_at ||= new Date();
  entry.path = old?.path || '#';
  const key = randomUUID();
  await query('INSERT INTO previews SET ?', [{ id: key, user_id: req.user.id, data: JSON.stringify(entry), created_at: new Date() }]);
  await query('DELETE FROM previews WHERE created_at < ?', [new Date(Date.now() - 24 * 3600_000)]);
  res.json({ url: `/admin/preview/${key}` });
});
/** Pages to link to, for the link field and the menu editor. */
api.get('/links', (req, res) => {
  const q = plain(req.query.q, 80).toLowerCase();
  const list = now().entries.filter((e) => e.status !== 'trash' && e.title.toLowerCase().includes(q)).slice(0, 8).map((e) => ({ title: e.title, url: e.rawPath, kind: isLive(e) ? kinds[e.type] : `${kinds[e.type]}, not published` }));
  const files = q ? [...now().media.values()].filter((m) => m.kind === 'file' && m.title.toLowerCase().includes(q)).slice(0, 4).map((m) => ({ title: m.title, url: `/files/${m.file}`, kind: 'File' })) : [];
  res.json([...list, ...files]);
});
api.get('/keyword', (req, res) => res.json(sameKeyword(plain(req.query.q, 100), Number(req.query.id) || 0)));

/* Categories and tags */
api.post('/terms', need('posts'), async (req, res) => {
  const kind = req.body.kind === 'tag' ? 'tag' : 'category';
  const name = plain(req.body.name, 120), slug = slugify(req.body.slug || name);
  if (!name || !slug) throw new Invalid({ name: 'Enter a name.' });
  if (now().terms.some((t) => t.kind === kind && t.slug === slug)) throw new Invalid({ name: 'You already have this one.' });
  const { insertId } = await query('INSERT INTO terms SET ?', [{ kind, name, slug, description: plain(req.body.description, 1000) }]);
  await load();
  res.status(201).json({ id: insertId, name, slug });
});
api.put('/terms/:id', need('content'), async (req, res) => {
  const name = plain(req.body.name, 120), slug = slugify(req.body.slug || name), old = now().terms.find((t) => t.id === idOf(req));
  if (!old) throw new Invalid('This no longer exists.', 404);
  if (!name || !slug) throw new Invalid({ name: 'Enter a name.' });
  if (now().terms.some((t) => t.id !== old.id && t.kind === old.kind && t.slug === slug)) throw new Invalid({ slug: 'Another one already uses this address.' });
  await query('UPDATE terms SET ? WHERE id = ?', [{ name, slug, description: plain(req.body.description, 1000) }, old.id]);
  await load();
  res.json({ ok: true });
});
api.delete('/terms/:id', need('content'), async (req, res) => {
  await query('DELETE FROM entry_terms WHERE term_id = ?', [idOf(req)]);
  await query('DELETE FROM terms WHERE id = ?', [idOf(req)]);
  await load();
  res.json({ ok: true });
});

/* Media */
export const forMedia = (m) => ({ id: m.id, name: m.name, kind: m.kind, title: m.title, alt: m.alt, caption: m.caption, mime: m.mime, width: m.width, height: m.height, bytes: m.bytes, sizes: m.sizes, created_at: m.created_at, url: m.kind === 'image' ? `/img/${encodeURIComponent(m.name)}-${m.sizes.at(-1)}.webp` : encodeURI(`/files/${m.file}`), small: m.kind === 'image' ? `/img/${encodeURIComponent(m.name)}-${m.sizes[0]}.webp` : '' });
api.get('/media', need('media'), (req, res) => {
  const q = plain(req.query.q, 80).toLowerCase(), kind = req.query.kind;
  const list = [...now().media.values()].filter((m) => (!kind || m.kind === kind) && (!q || `${m.name} ${m.title} ${m.alt} ${m.caption}`.toLowerCase().includes(q))).sort((a, b) => b.id - a.id);
  const from = whole(req.query.from, 0, 1e6, 0);
  res.json({ total: list.length, items: list.slice(from, from + 60).map(forMedia) });
});
api.post('/media', need('media'), async (req, res) => {
  if (!/^application\/octet-stream/.test(req.headers['content-type'] || '')) throw new Invalid('Send one file at a time.');
  res.status(201).json(forMedia(await receive(req, plain(req.query.filename, 300) || 'file', req.user)));
});
api.get('/media/:id/uses', need('media'), (req, res) => { const m = [...now().media.values()].find((x) => x.id === idOf(req)); res.json(m ? usedIn(m.name) : []); });
const ownMedia = (req, list) => { if (!can(req.user, 'content') && [...now().media.values()].some((m) => list.includes(m.id) && m.user_id !== req.user.id)) throw new Invalid('You can only change files you uploaded.', 403); };
api.put('/media/:id', need('media'), async (req, res) => {
  ownMedia(req, [idOf(req)]);
  await query('UPDATE media SET ? WHERE id = ?', [{ title: plain(req.body.title, 200), alt: plain(req.body.alt, 300), caption: plain(req.body.caption, 500) }, idOf(req)]);
  await load();
  res.json({ ok: true });
});
api.post('/media/delete', need('media'), async (req, res) => { ownMedia(req, ids(req.body.ids)); await removeMedia(ids(req.body.ids)); res.json({ ok: true }); });

/* Messages and comments */
api.post('/messages/bulk', need('messages'), async (req, res) => {
  const list = ids(req.body.ids), { action } = req.body;
  if (!list.length) return res.json({ ok: true });
  if (action === 'delete') await query("DELETE FROM messages WHERE id IN (?) AND status IN ('trash', 'spam')", [list]);
  else if (['new', 'read', 'spam', 'trash'].includes(action)) await query('UPDATE messages SET status = ? WHERE id IN (?)', [action, list]);
  return res.json({ ok: true });
});
api.post('/comments/bulk', need('comments'), async (req, res) => {
  const list = ids(req.body.ids), { action } = req.body;
  if (!list.length) return res.json({ ok: true });
  if (action === 'delete') await query("DELETE FROM comments WHERE id IN (?) AND status IN ('trash', 'spam')", [list]);
  else if (['pending', 'approved', 'spam', 'trash'].includes(action)) await query('UPDATE comments SET status = ? WHERE id IN (?)', [action, list]);
  return res.json({ ok: true });
});
api.post('/comments/:id/reply', need('comments'), async (req, res) => {
  const parent = await one('SELECT id, entry_id FROM comments WHERE id = ?', [idOf(req)]);
  const body = plain(req.body.body, 5000);
  if (!parent) throw new Invalid('This comment no longer exists.', 404);
  if (!body) throw new Invalid({ body: 'Write a reply.' });
  await query('INSERT INTO comments SET ?', [{ entry_id: parent.entry_id, parent_id: parent.id, user_id: req.user.id, name: req.user.name, email: req.user.email, body, status: 'approved', created_at: new Date() }]);
  await query("UPDATE comments SET status = 'approved' WHERE id = ? AND status = 'pending'", [parent.id]);
  res.status(201).json({ ok: true });
});

/* Settings, SEO and menus */
const areaOf = { menus: 'menus', titles: 'seo', search: 'seo' };
api.put('/settings/:group', async (req, res) => {
  const { group } = req.params;
  if (group !== 'menus' && !Object.hasOwn(groups, group)) throw new Invalid('Unknown settings.', 404);
  if (!can(req.user, areaOf[group] || 'settings')) throw new Invalid('Your role does not allow this.', 403);
  res.json(await saveSettings(group, req.body));
});
api.patch('/seo/:id', need('seo'), async (req, res) => {
  const e = mine(req, idOf(req));
  const allowed = Object.fromEntries(['title', 'description', 'keyword'].filter((k) => k in req.body).map((k) => [k, req.body[k]]));
  const saved = await saveEntry(e.id, { ...e, seo: cleanSeo({ ...e.seo, ...allowed }) }, req.user);
  res.json(forEditor(saved));
});
const pathOf = (value) => { let p = address(value).replace(/^https?:\/\/[^/]+/, ''); try { p = decodeURIComponent(p); } catch { /* keep it as typed */ } return p.split(/[?#]/)[0].replace(/(.)\/+$/, '$1').slice(0, 190); };
function redirectFrom(body) {
  const row = { from_path: pathOf(body.from), to_url: address(body.to), code: [301, 302, 410].includes(Number(body.code)) ? Number(body.code) : 301 };
  const errors = {};
  if (!row.from_path || row.from_path === '/' || row.from_path.startsWith('/admin')) errors.from = 'Enter an old address, such as /old-page.';
  else if (isLive(now().paths.get(row.from_path) || {})) errors.from = 'A live page uses this address, so it cannot redirect.';
  if (row.code !== 410 && !row.to_url) errors.to = 'Enter where visitors should go.';
  if (row.to_url && pathOf(row.to_url) === row.from_path && row.to_url.startsWith('/')) errors.to = 'This leads back to itself.';
  if (Object.keys(errors).length) throw new Invalid(errors);
  return row;
}
api.post('/redirects', need('seo'), async (req, res) => {
  const row = redirectFrom(req.body);
  if (now().redirects.has(row.from_path)) throw new Invalid({ from: 'This address already redirects.' });
  await query('INSERT INTO redirects SET ?', [{ ...row, created_at: new Date() }]);
  await query('DELETE FROM missing WHERE path = ?', [row.from_path]);
  await load();
  res.status(201).json({ ok: true });
});
api.put('/redirects/:id', need('seo'), async (req, res) => {
  const row = redirectFrom(req.body);
  if (now().redirects.get(row.from_path)?.id !== idOf(req) && now().redirects.has(row.from_path)) throw new Invalid({ from: 'This address already redirects.' });
  await query('UPDATE redirects SET ?, automatic = 0 WHERE id = ?', [row, idOf(req)]);
  await load();
  res.json({ ok: true });
});
api.delete('/redirects/:id', need('seo'), async (req, res) => { await query('DELETE FROM redirects WHERE id = ?', [idOf(req)]); await load(); res.json({ ok: true }); });
api.post('/missing/clear', need('seo'), async (req, res) => {
  if (typeof req.body.path === 'string') await query('DELETE FROM missing WHERE path = ?', [req.body.path]); else await query('DELETE FROM missing');
  res.json({ ok: true });
});

/* Users */
api.post('/users', need('users'), async (req, res) => { await createUser(req.body); await load(); res.status(201).json({ ok: true }); });
api.put('/users/:id', need('users'), async (req, res) => {
  const id = idOf(req), value = checkUser(req.body, { needPassword: false });
  const old = await one('SELECT * FROM users WHERE id = ?', [id]);
  if (!old) throw new Invalid('This user no longer exists.', 404);
  if (await one('SELECT id FROM users WHERE email = ? AND id <> ?', [value.email, id])) throw new Invalid({ email: 'Someone already uses this email.' });
  if (old.role === 'admin' && value.role !== 'admin' && !(await one("SELECT id FROM users WHERE role = 'admin' AND id <> ?", [id]))) throw new Invalid({ role: 'The site needs at least one administrator.' });
  await query('UPDATE users SET ? WHERE id = ?', [value, id]);
  if (req.body.password) await setPassword(id, req.body.password, id === req.user.id ? req.session.id : '');
  await load();
  res.json({ ok: true });
});
api.delete('/users/:id', need('users'), async (req, res) => {
  const id = idOf(req);
  if (id === req.user.id) throw new Invalid('You cannot delete yourself.');
  await transaction(async (run) => {
    await run('UPDATE entries SET author_id = ? WHERE author_id = ?', [req.user.id, id]);
    await run('DELETE FROM sessions WHERE user_id = ?', [id]);
    await run('DELETE FROM users WHERE id = ?', [id]);
  });
  await load();
  res.json({ ok: true });
});
api.put('/profile', async (req, res) => {
  const value = checkUser({ ...req.body, role: req.user.role }, { needPassword: false });
  const row = await one('SELECT password FROM users WHERE id = ?', [req.user.id]);
  if ((req.body.password || value.email !== req.user.email) && !(await passwordMatches(req.body.current || '', row.password))) throw new Invalid({ current: 'Enter your current password to change this.' });
  if (await one('SELECT id FROM users WHERE email = ? AND id <> ?', [value.email, req.user.id])) throw new Invalid({ email: 'Someone already uses this email.' });
  await query('UPDATE users SET name = ?, email = ? WHERE id = ?', [value.name, value.email, req.user.id]);
  if (req.body.password) await setPassword(req.user.id, req.body.password, req.session.id);
  await load();
  res.json({ ok: true });
});

/* Tools */
api.post('/github', need('tools'), async (req, res) => res.json(await syncGithub(plain(req.body.username, 60), req.user)));
api.post('/import', need('tools'), async (req, res) => {
  const data = req.body;
  if (data?.format !== 'pakka' || !Array.isArray(data.entries)) throw new Invalid('This is not a backup made by this panel.');
  const count = { added: 0, replaced: 0 };
  for (const m of Array.isArray(data.media) ? data.media : []) {
    if (!m?.name || now().media.has(m.name)) continue;
    await query('INSERT IGNORE INTO media SET ?', [{ name: plain(m.name, 160), kind: ['image', 'file', 'video'].includes(m.kind) ? m.kind : 'image', file: plain(m.file, 200).replace(/[/\\]/g, ''), title: plain(m.title, 200), alt: plain(m.alt, 300), caption: plain(m.caption, 500), mime: plain(m.mime, 80), width: whole(m.width, 0, 1e5), height: whole(m.height, 0, 1e5), bytes: whole(m.bytes, 0, 4e9), sizes: JSON.stringify(ids(m.sizes)), created_at: new Date() }]);
  }
  for (const t of Array.isArray(data.terms) ? data.terms : []) if (slugify(t?.slug)) await query('INSERT IGNORE INTO terms SET ?', [{ kind: t.kind === 'tag' ? 'tag' : 'category', name: plain(t.name, 120), slug: slugify(t.slug), description: plain(t.description, 1000) }]);
  await load();
  const placed = new Map();
  // Parents come first, so that children can find them.
  const depth = (e, n = 0) => { const p = data.entries.find((x) => x.id === e.parent_id); return p && n < 6 ? 1 + depth(p, n + 1) : 0; };
  for (const e of [...data.entries].sort((a, b) => depth(a) - depth(b))) {
    if (!Object.hasOwn(kinds, e?.type)) continue;
    const parent = placed.get(e.parent_id) || null;
    const old = now().entries.find((x) => x.type === e.type && x.slug === e.slug && x.status !== 'trash' && (x.parent_id || null) === parent);
    const categories = now().terms.filter((t) => t.kind === 'category' && (e.categories || []).includes(t.slug)).map((t) => t.id);
    const saved = await saveEntry(old?.id || 0, { ...e, parent_id: parent, categories, tags: e.tags, version: old?.version }, req.user);
    placed.set(e.id, saved.id);
    count[old ? 'replaced' : 'added'] += 1;
  }
  if (req.body.withSettings && data.settings) for (const [group, value] of Object.entries(data.settings)) {
    if (group !== 'menus' && !Object.hasOwn(groups, group)) continue;
    await saveSettings(group, group === 'general' ? { ...value, homepage: String(placed.get(Number(value.homepage)) || now().homepage || '') } : value);
  }
  for (const r of Array.isArray(data.redirects) ? data.redirects : []) if (r?.from_path && address(r.to_url)) await query('INSERT IGNORE INTO redirects SET ?', [{ from_path: pathOf(r.from_path), to_url: address(r.to_url), code: [301, 302, 410].includes(r.code) ? r.code : 301, created_at: new Date() }]);
  await movePaths(async () => {});
  res.json(count);
});
api.use((req, res) => res.status(404).json({ error: 'Not found.' }));
export const blockList = blocks;
