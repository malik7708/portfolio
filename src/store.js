// Keeps the site's content in memory so visitors rarely wait for the database.
// Hosts often run several copies of the site side by side. Every change in the panel
// leaves a new mark in the database, and a copy that sees an unknown mark reads again.
import { randomUUID } from 'node:crypto';
import { Invalid, one, query, transaction } from './db.js';
import { defaults, groups } from './settings.js';
import { cleanBlocks, cleanFields, cleanMeta, cleanSeo, mediaName, plain, slugify, whole, address } from './clean.js';

const json = (value, fallback) => { try { return JSON.parse(value) ?? fallback; } catch { return fallback; } };
const reserved = new Set(['admin', 'api', 'build', 'img', 'files', 'blog', 'search', 'feed.xml', 'sitemap.xml', 'robots.txt', 'theme.css', 'llms.txt']);
export const kinds = { page: 'Page', post: 'Post', project: 'Project' };

let state = null, loading = null, loadedAt = 0, checkedAt = 0;

export const fromRow = (row) => ({ ...row, blocks: json(row.blocks, []), seo: json(row.seo, {}), meta: json(row.meta, {}) });

const lastChange = async () => json((await one("SELECT value FROM settings WHERE name = 'changed'"))?.value, '');

/** Call after every change: tells the other copies, then reads the new content. */
export async function load() {
  await query("INSERT INTO settings (name, value) VALUES ('changed', ?) ON DUPLICATE KEY UPDATE value = VALUES(value)", [JSON.stringify(randomUUID().slice(0, 13))]);
  return read();
}
async function read() {
  loading = (async () => {
    const stamp = await lastChange(); // before the content, so a change made meanwhile is noticed next time
    const [rows, terms, links, media, settings, redirects, users] = await Promise.all([
      query('SELECT * FROM entries ORDER BY sort_order, published_at DESC, id'), query('SELECT * FROM terms ORDER BY name'), query('SELECT * FROM entry_terms'),
      query('SELECT * FROM media'), query('SELECT * FROM settings'), query('SELECT * FROM redirects'), query('SELECT id, name FROM users')]);
    const saved = Object.fromEntries(settings.map((s) => [s.name, json(s.value, {})]));
    const s = Object.fromEntries(Object.entries(defaults).map(([name, start]) => [name, { ...start, ...saved[name] }]));
    const entries = rows.map(fromRow);
    const byId = new Map(entries.map((e) => [e.id, e]));
    const termById = new Map(terms.map((t) => [t.id, { ...t, path: encodeURI(`/blog/${t.kind}/${t.slug}`) }]));
    const people = new Map(users.map((u) => [u.id, u.name]));
    const homepage = Number(s.general.homepage) || 0;
    const rawPath = (e, depth = 0) => {
      if (e.type === 'project') return `/work/${e.slug}`;
      if (e.type === 'post') return `/blog/${e.slug}`;
      if (e.id === homepage) return '/';
      const parent = depth < 6 && byId.get(e.parent_id);
      return `${parent && parent.id !== homepage && parent.status !== 'trash' ? rawPath(parent, depth + 1) : ''}/${e.slug}`;
    };
    const paths = new Map();
    for (const e of entries) {
      e.rawPath = rawPath(e);
      e.path = encodeURI(e.rawPath);
      e.author = people.get(e.author_id) || '';
      e.terms = [];
      if (e.status !== 'trash') paths.set(e.rawPath, e);
    }
    for (const l of links) { const term = termById.get(l.term_id); if (term) byId.get(l.entry_id)?.terms.push(term); }
    state = {
      settings: s, entries, byId, paths, homepage, terms: [...termById.values()], people,
      media: new Map(media.map((m) => [m.name, { ...m, sizes: json(m.sizes, []) }])),
      redirects: new Map(redirects.map((r) => [r.from_path, r])),
      stamp,
    };
    loadedAt = checkedAt = Date.now();
    return state;
  })();
  try { return await loading; } finally { loading = null; }
}
/**
 * Current content. Looks for changes once a second, or every time for someone who is logged in.
 * Reads everything again once a minute in case another program changed the database.
 */
export async function ready(loggedIn = false) {
  if (!state) return loading || read();
  if (!loggedIn && Date.now() - checkedAt < 1000) return state;
  checkedAt = Date.now();
  try {
    if (Date.now() - loadedAt > 60_000 || await lastChange() !== state.stamp) await (loggedIn ? read() : loading || read());
  } catch (err) { console.error(`Showing the last known content: ${err.message || err.code}`); }
  return state;
}
export const now = () => state;

export const isLive = (e) => e.status === 'published' && e.published_at && e.published_at.getTime() <= Date.now();
export const statusOf = (e) => (e.status === 'published' && !isLive(e) ? 'scheduled' : e.status);
const newest = (a, b) => (b.published_at || 0) - (a.published_at || 0) || b.id - a.id;
export const liveEntries = (type) => state.entries.filter((e) => e.type === type && isLive(e));
export const livePosts = () => liveEntries('post').sort(newest);
export const image = (name) => { const m = state.media.get(name); return m && m.kind === 'image' ? m : null; };

export const toProject = (e) => ({ ...e.meta, id: e.id, slug: e.slug, path: e.path, title: e.title, summary: e.excerpt || '' });
export const liveProjects = () => liveEntries('project').map(toProject).sort((a, b) => b.featured - a.featured);

/** The settings in the shape the site's templates use. */
export function siteInfo() {
  const { general, contact, appearance, menus } = state.settings;
  return { ...general, ...contact, ...appearance, menus, phoneHref: `tel:${contact.phone.replace(/[^\d+]/g, '')}` };
}

export async function saveSettings(group, input) {
  const value = group === 'menus' ? cleanMenus(input) : cleanFields(groups[group].fields, input, defaults[group]);
  if (group === 'general') {
    if (!value.name) throw new Invalid({ name: 'Give the site a name.' });
    try { new Intl.DateTimeFormat('en', { timeZone: value.timezone || 'x' }); } catch { throw new Invalid({ timezone: 'Use a name like America/New_York.' }); }
    value.url = address(value.url).replace(/\/+$/, '');
    if (value.homepage && state.byId.get(Number(value.homepage))?.type !== 'page') throw new Invalid({ homepage: 'Choose one of your pages.' });
  }
  if (group === 'search') for (const key of ['google', 'bing', 'yandex', 'pinterest']) value[key] = value[key].match(/content=["']([^"']+)/)?.[1] || value[key].replace(/[^\w.=-]/g, '');
  if (group === 'search' && value.analytics && !/^G-[A-Z0-9]{4,20}$/i.test(value.analytics)) throw new Invalid({ analytics: 'The ID looks like G-XXXXXXXXXX.' });
  await movePaths(() => query('INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)', [group, JSON.stringify(value)]));
  return value;
}
function cleanMenus(input) {
  const items = (list, depth = 0) => (Array.isArray(list) ? list : []).slice(0, 40).map((i) => ({
    label: plain(i.label, 80), url: address(i.url), newTab: i.newTab === true, ...(depth === 0 && { button: i.button === true, children: items(i.children, 1) }),
  })).filter((i) => i.label && (i.url || i.children?.length));
  return { header: items(input?.header), footer: items(input?.footer) };
}

/** Runs a change, reloads, then redirects old addresses of live pages to their new ones. */
export async function movePaths(change) {
  const before = new Map(state.entries.filter(isLive).map((e) => [e.id, e.rawPath]));
  const result = await change();
  await load();
  let moved = false;
  for (const [id, old] of before) {
    const e = state.byId.get(id);
    if (!e || !isLive(e) || e.rawPath === old || old === '/' || e.rawPath === '/') continue;
    await query('INSERT INTO redirects (from_path, to_url, code, automatic, created_at) VALUES (?, ?, 301, 1, ?) ON DUPLICATE KEY UPDATE to_url = VALUES(to_url), automatic = 1', [old.slice(0, 190), e.path, new Date()]);
    await query('UPDATE redirects SET to_url = ? WHERE to_url = ? AND from_path <> ?', [e.path, encodeURI(old), e.rawPath]);
    moved = true;
  }
  const live = state.entries.filter(isLive).map((e) => e.rawPath);
  if (live.some((p) => state.redirects.has(p)) || moved) {
    if (live.length) await query('DELETE FROM redirects WHERE from_path IN (?)', [live]);
    await load();
  }
  return result;
}

function freeSlug(type, wanted, parentId, id) {
  const base = wanted || type;
  const taken = (slug) => (type === 'page' && !parentId && reserved.has(slug)) || state.entries.some((e) => e.id !== id && e.type === type && e.status !== 'trash' && e.slug === slug && (type !== 'page' || (e.parent_id || null) === (parentId || null)));
  let slug = base;
  for (let n = 2; taken(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}

const when = (value) => { const d = value ? new Date(value) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
const snapshot = (e) => JSON.stringify({ title: e.title, excerpt: e.excerpt, image: e.image, blocks: e.blocks, seo: e.seo, meta: e.meta });

/** Turns what the editor sends into a complete, safe entry. Also used for previews. */
export function cleanEntry(input, old) {
  const type = old?.type || (Object.hasOwn(kinds, input.type) ? input.type : 'page');
  const id = old?.id || 0;
  let parent = type === 'page' ? Number(input.parent_id) || null : null;
  for (let up = state.byId.get(parent), n = 0; up; up = state.byId.get(up.parent_id), n += 1) if (up.id === id || up.type !== 'page' || n > 4) { parent = null; break; }
  if (parent && !state.byId.has(parent)) parent = null;
  const title = plain(input.title, 200);
  return {
    type, title: title || 'Untitled', excerpt: plain(input.excerpt, 2000), image: mediaName(input.image) || null, parent_id: parent,
    slug: freeSlug(type, slugify(input.slug || title), parent, id),
    status: input.status === 'published' ? 'published' : 'draft', published_at: when(input.published_at),
    sort_order: whole(input.sort_order ?? old?.sort_order ?? 0, -9999, 9999, 0),
    blocks: cleanBlocks(input.blocks), seo: cleanSeo(input.seo), meta: cleanMeta(type, input.meta),
  };
}

export async function saveEntry(id, input, user, { autosave = false } = {}) {
  const old = id ? await one('SELECT * FROM entries WHERE id = ?', [id]).then((r) => r && fromRow(r)) : null;
  if (id && !old) throw new Invalid('This no longer exists.', 404);
  if (old && Number(input.version) !== old.version) throw new Invalid('Someone else saved this while you were editing. Copy your changes, then reload to see theirs.', 409);
  const e = cleanEntry(input, old);
  if (e.status === 'published') {
    if (!plain(input.title)) throw new Invalid({ title: 'Add a title before publishing.' });
    e.published_at ||= old?.published_at || new Date();
  }
  const date = new Date();
  const row = { ...e, blocks: JSON.stringify(e.blocks), seo: JSON.stringify(e.seo), meta: JSON.stringify(e.meta), updated_at: date };
  const entryId = await movePaths(() => transaction(async (run) => {
    let entry = id;
    if (old) {
      const { affectedRows } = await run('UPDATE entries SET ?, version = version + 1 WHERE id = ? AND version = ?', [row, id, old.version]);
      if (!affectedRows) throw new Invalid('Someone else saved this at the same moment. Reload to see the latest.', 409);
    } else entry = (await run('INSERT INTO entries SET ?', [{ ...row, author_id: user?.id || null, created_at: date }])).insertId;
    if (e.type === 'post' && (input.categories || input.tags)) {
      const ids = new Set((Array.isArray(input.categories) ? input.categories : []).map(Number).filter((t) => state.terms.some((x) => x.id === t && x.kind === 'category')));
      for (const name of (Array.isArray(input.tags) ? input.tags : []).map((t) => plain(t, 120)).filter(Boolean).slice(0, 40)) {
        const slug = slugify(name);
        if (!slug) continue;
        await run("INSERT INTO terms (kind, name, slug) VALUES ('tag', ?, ?) ON DUPLICATE KEY UPDATE slug = VALUES(slug)", [name, slug]);
        ids.add((await run("SELECT id FROM terms WHERE kind = 'tag' AND slug = ?", [slug]))[0].id);
      }
      await run('DELETE FROM entry_terms WHERE entry_id = ?', [entry]);
      if (ids.size) await run('INSERT INTO entry_terms (entry_id, term_id) VALUES ?', [[...ids].map((t) => [entry, t])]);
    }
    // The first save also keeps what was there before it.
    if (old && snapshot(old) !== snapshot(e) && !(await run('SELECT id FROM revisions WHERE entry_id = ? LIMIT 1', [entry])).length) await run('INSERT INTO revisions (entry_id, user_id, data, created_at) VALUES (?, ?, ?, ?)', [entry, old.author_id || null, snapshot(old), old.updated_at || date]);
    if (!autosave && (!old || snapshot(old) !== snapshot(e))) {
      await run('INSERT INTO revisions (entry_id, user_id, data, created_at) VALUES (?, ?, ?, ?)', [entry, user?.id || null, snapshot(e), date]);
      const [limit] = await run('SELECT id FROM revisions WHERE entry_id = ? ORDER BY id DESC LIMIT 1 OFFSET 30', [entry]);
      if (limit) await run('DELETE FROM revisions WHERE entry_id = ? AND id <= ?', [entry, limit.id]);
    }
    return entry;
  }));
  return state.byId.get(entryId);
}

export async function duplicateEntry(id, user) {
  const e = state.byId.get(id);
  if (!e) throw new Invalid('This no longer exists.', 404);
  return saveEntry(0, { ...e, title: `${e.title} (copy)`, slug: '', status: 'draft', published_at: null, seo: { ...e.seo, canonical: '' }, categories: e.terms.filter((t) => t.kind === 'category').map((t) => t.id), tags: e.terms.filter((t) => t.kind === 'tag').map((t) => t.name) }, user);
}

export async function setStatus(ids, action) {
  if (!ids.length) return;
  if (action === 'trash' && ids.includes(state.homepage)) throw new Invalid('This is your homepage. Choose another homepage in Settings first.');
  await movePaths(async () => {
    if (action === 'trash') return query("UPDATE entries SET status = 'trash', version = version + 1 WHERE id IN (?)", [ids]);
    if (action === 'publish') return query("UPDATE entries SET status = 'published', published_at = COALESCE(published_at, ?), version = version + 1 WHERE id IN (?) AND status <> 'trash'", [new Date(), ids]);
    if (action === 'draft') return query("UPDATE entries SET status = 'draft', version = version + 1 WHERE id IN (?) AND status <> 'trash'", [ids]);
    if (action === 'restore') {
      for (const id of ids) {
        const e = state.byId.get(id);
        if (e?.status === 'trash') await query("UPDATE entries SET status = 'draft', slug = ?, version = version + 1 WHERE id = ?", [freeSlug(e.type, e.slug, e.parent_id, id), id]);
      }
      return null;
    }
    if (action === 'delete') return transaction(async (run) => {
      const gone = (await run("SELECT id FROM entries WHERE id IN (?) AND status = 'trash'", [ids])).map((r) => r.id);
      if (!gone.length) return;
      for (const table of ['revisions', 'entry_terms', 'comments']) await run(`DELETE FROM ${table} WHERE entry_id IN (?)`, [gone]);
      await run('UPDATE entries SET parent_id = NULL WHERE parent_id IN (?)', [gone]);
      await run('DELETE FROM entries WHERE id IN (?)', [gone]);
    });
    throw new Invalid('Unknown action.');
  });
}
