// Creates the database and tables, and fills an empty site with its starting content.
// Runs on every start, never overwrites anything, and upgrades older versions.
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { config } from './config.js';
import { one, query } from './db.js';
import { makeBlock } from './blocks.js';
import { hashPassword } from './auth.js';
import { load, now, ready, saveEntry, saveSettings } from './store.js';

const newColumns = {
  messages: { phone: "VARCHAR(60) NOT NULL DEFAULT ''", page: "VARCHAR(190) NOT NULL DEFAULT ''", status: "ENUM('new','read','spam','trash') NOT NULL DEFAULT 'new'" },
};

export async function install() {
  const { database, ...server } = config.db;
  const conn = await mysql.createConnection({ ...server, charset: 'utf8mb4', multipleStatements: true });
  try {
    const name = mysql.escapeId(database);
    await conn.query(`CREATE DATABASE IF NOT EXISTS ${name} CHARACTER SET utf8mb4`).catch(async (err) => {
      // Shared hosting often gives you a database but no right to create one.
      await conn.query(`USE ${name}`).catch(() => { throw err; });
    });
    await conn.query(`USE ${name}`);
    // Copies of the site that start together take turns, so the content is added once.
    await conn.query('SELECT GET_LOCK(?, 60)', [`pakka ${database}`.slice(0, 64)]);
    await conn.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
    for (const [table, columns] of Object.entries(newColumns)) {
      const [have] = await conn.query('SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [database, table]);
      for (const [column, type] of Object.entries(columns)) if (!have.some((c) => c.name === column)) await conn.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    }
    const fresh = !(await one('SELECT id FROM entries LIMIT 1')) && !(await one('SELECT name FROM settings LIMIT 1'));
    if (fresh) await fill();
    await ready();
    if (fresh) await setVersion();
    else await upgrade();
    return fresh;
  } finally { await conn.end(); }
}

const VERSION = 8;
const setVersion = () => query("INSERT INTO settings (name, value) VALUES ('version', ?) ON DUPLICATE KEY UPDATE value = VALUES(value)", [JSON.stringify({ number: VERSION })]);
const starter = async () => ({ start: await import('../data/starter.js'), media: JSON.parse(await readFile(new URL('../data/media.json', import.meta.url), 'utf8')) });

const mediaRows = (start, media, date) => {
  const titles = Object.fromEntries(start.projects.map((p) => [p.slug, p.title]));
  const where = { phone: 'on a phone', tablet: 'on a tablet' };
  return Object.entries(media).map(([name, m]) => {
    const [, slug, part] = name.match(/^(.*)-(\w+)$/);
    const title = titles[slug] || slug;
    return [name, 'image', `${name}.webp`, `${title}, ${where[part] || `screen ${part}`}`, `${title} ${where[part] || `website, screen ${part}`}`, 'image/webp', m.width, m.height, JSON.stringify(m.sizes), date];
  });
};
const projectRow = (p, media, order) => {
  const extra = (part) => (media[`${p.slug}-${part}`] ? `${p.slug}-${part}` : '');
  return { type: 'project', title: p.title, slug: p.slug, excerpt: p.summary, image: p.images[0] || null, sort_order: order, seo: { description: p.summary }, meta: { color: p.color || '', category: p.category, tech: p.tech, features: p.features, live_url: p.live_url || '', repo_url: p.repo_url || '', images: p.images, tablet: extra('tablet'), phone: extra('phone'), featured: Boolean(p.featured) } };
};
const insertEntry = async (e, date) => (await query('INSERT INTO entries SET ?', [{ status: 'published', published_at: date, created_at: date, updated_at: date, ...e, blocks: JSON.stringify(e.blocks || []), seo: JSON.stringify(e.seo || {}), meta: JSON.stringify(e.meta || {}) }])).insertId;

const pageRow = (p) => ({ type: 'page', title: p.title, slug: p.slug, seo: p.seo, meta: { bare: true }, blocks: p.blocks.map(([type, data]) => makeBlock(type, data)) });
const menuOf = (start) => start.menu.map(([label, url, button = false]) => ({ label, url, button }));

// What version 6 started with. Still exactly this means nobody changed it.
const menu6 = 'Work /work, Services /services, Crash test /crash-test, About /about, Start a project /contact';

const order6 = 'vt-telecom lr-fragrances digitaldine voipterminator-telecom mg-rawalpindi islamabad-pestcontrol speedup-net abbasia-welfare-trust eduit netscan-pro wifi-auditor passguard cyber-pro';

// The project colors versions 6 and 7 started with.
const colors7 = { 'vt-telecom': '#4a2533', 'lr-fragrances': '#e3b04b', digitaldine: '#6a4bd8', 'mg-rawalpindi': '#d3122b', 'voipterminator-telecom': '#16c2e8', 'abbasia-welfare-trust': '#bfe5cf', 'islamabad-pestcontrol': '#c5ee4f', 'speedup-net': '#1a7a4a', eduit: '#ff8a1e', 'netscan-pro': '#000000', 'wifi-auditor': '#2b2f77', passguard: '#ff9ec4', 'cyber-pro': '#1b7fe0' };

/**
 * Brings a site made with an older version up to date, once. Version 8 is a new design, so the
 * starting pages are written again. What was on them stays under History, and a page someone
 * has edited in the panel is left as it is.
 */
async function upgrade() {
  const saved = await one("SELECT value FROM settings WHERE name = 'version'");
  const from = saved ? JSON.parse(saved.value).number : 0;
  if (from >= VERSION) return;
  const { start, media } = await starter();
  const date = new Date();
  await query('INSERT INTO media (name, kind, file, title, alt, mime, width, height, sizes, created_at) VALUES ? ON DUPLICATE KEY UPDATE width = VALUES(width), height = VALUES(height), sizes = VALUES(sizes)', [mediaRows(start, media, date)]);
  const { entries, homepage, settings } = now();

  // Projects: pictures and colors for all of them, new words only where nobody changed the old ones.
  if (from < 6) for (const [i, p] of start.projects.entries()) {
    const e = entries.find((x) => x.type === 'project' && x.slug === p.slug);
    const row = projectRow(p, media, i);
    if (!e) { await insertEntry(row, date); continue; }
    const images = e.meta.images?.length ? e.meta.images : row.meta.images;
    const kept = { ...e.meta, images, color: e.meta.color || row.meta.color, tablet: e.meta.tablet || row.meta.tablet, phone: e.meta.phone || row.meta.phone };
    const untouched = e.version === 1;
    await query('UPDATE entries SET ? WHERE id = ?', [{ sort_order: i, image: e.image || images[0] || null, meta: JSON.stringify(untouched ? { ...kept, category: row.meta.category, features: row.meta.features } : kept), ...(untouched && { excerpt: row.excerpt, seo: JSON.stringify(row.seo) }) }, e.id]);
  }

  const listed = entries.filter((e) => e.type === 'project' && e.status !== 'trash').sort((a, b) => a.sort_order - b.sort_order).map((e) => e.slug).join(' ');
  if (from >= 6 && listed === order6) for (const [i, p] of start.projects.entries()) await query("UPDATE entries SET sort_order = ? WHERE type = 'project' AND slug = ?", [i, p.slug]);
  if (from >= 6) for (const p of start.projects) {
    const e = entries.find((x) => x.type === 'project' && x.slug === p.slug);
    if (e?.meta.color === colors7[p.slug]) await query('UPDATE entries SET meta = ? WHERE id = ?', [JSON.stringify({ ...e.meta, color: p.color }), e.id]);
  }

  // Pages. Before version 6 there was only a homepage, so a page at one of the other addresses is someone's own.
  await load();
  for (const p of start.pages) {
    const row = pageRow(p);
    const e = p.slug === 'home' ? now().byId.get(homepage) : now().entries.find((x) => x.type === 'page' && x.status !== 'trash' && !x.parent_id && x.slug === p.slug);
    if (!e) { if (from < 6 && p.slug !== 'home') await insertEntry(row, date); continue; }
    if (from < 6 && p.slug !== 'home') continue;
    if (await one('SELECT id FROM revisions WHERE entry_id = ? AND user_id IS NOT NULL LIMIT 1', [e.id]) && from >= 6) continue;
    await saveEntry(e.id, { ...e, title: row.title, blocks: row.blocks, seo: { ...e.seo, ...row.seo }, meta: { ...e.meta, ...row.meta } }, null);
  }

  // Settings: only what still has its old starting value.
  const { general, contact, appearance, menus } = settings;
  const old = (value, ...starts) => (starts.includes(value) ? undefined : value);
  await saveSettings('general', { ...general, name: old(general.name, 'Pakka', 'My site') ?? start.site.name, tagline: old(general.tagline, 'Websites and web apps that hold up', 'Websites, crash-tested', '') ?? start.site.tagline });
  await saveSettings('contact', { ...contact, location: old(contact.location, 'Rawalpindi, Pakistan') ?? '' });
  await saveSettings('appearance', { ...appearance, paper: old(appearance.paper, '#e9eaeb'), ink: old(appearance.ink, '#000000', '#12302a'), accent: old(appearance.accent, '#b9371f') });
  if (from < 6) await saveSettings('menus', { header: [...menus.header.filter((i) => !/^\/#(work|services|contact)$/.test(i.url)), ...menuOf(start)], footer: menus.footer.filter((i) => !/^\/#/.test(i.url)) });
  else if (menus.header.map((i) => `${i.label} ${i.url}`).join(', ') === menu6) await saveSettings('menus', { ...menus, header: menuOf(start) });
  await setVersion();
}

async function fill() {
  const { start, media } = await starter();
  const date = new Date();
  await query('INSERT INTO media (name, kind, file, title, alt, mime, width, height, sizes, created_at) VALUES ?', [mediaRows(start, media, date)]);
  for (const [i, p] of start.projects.entries()) await insertEntry(projectRow(p, media, i), date);
  // Projects that an older version of this site had imported from GitHub.
  const older = await query("SELECT * FROM projects WHERE source = 'github'").catch(() => []);
  const list = (v) => (typeof v === 'string' ? JSON.parse(v) : v) || [];
  for (const p of older) await insertEntry({ type: 'project', title: p.title, slug: p.slug, excerpt: p.summary, sort_order: 100, published_at: p.pushed_at || date, meta: { category: p.category || '', tech: list(p.tech), features: [], live_url: p.live_url || '', repo_url: p.repo_url || '', images: [], tablet: '', phone: '', featured: false, source: 'github' } }, date);
  let home = '';
  for (const p of start.pages) { const id = await insertEntry(pageRow(p), date); if (p.slug === 'home') home = String(id); }
  await load();
  const { site } = start;
  await saveSettings('general', { name: site.name, tagline: site.tagline, homepage: home, url: '', showCode: site.showCode });
  await saveSettings('contact', { phone: site.phone, email: site.email, location: site.location });
  await saveSettings('menus', { header: menuOf(start), footer: [] });
}

/** For `npm run admin:password`: sets a password, creating the administrator if there is none. */
export async function rescue(email, password) {
  const user = await one('SELECT id FROM users WHERE email = ?', [email]);
  const hash = await hashPassword(password);
  if (user) {
    await query('UPDATE users SET password = ? WHERE id = ?', [hash, user.id]);
    await query('DELETE FROM sessions WHERE user_id = ?', [user.id]);
    return 'changed';
  }
  if (await one('SELECT id FROM users LIMIT 1')) return 'unknown';
  await query('INSERT INTO users SET ?', [{ name: 'Administrator', email, password: hash, role: 'admin', created_at: new Date() }]);
  return 'created';
}
