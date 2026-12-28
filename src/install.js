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

const VERSION = 6;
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

const pageRow = (p) => ({ type: 'page', title: p.title, slug: p.slug, seo: p.seo, meta: { bare: true, color: p.color }, blocks: p.blocks.map(([type, data]) => makeBlock(type, data)) });
const menuOf = (start) => start.menu.map(([label, url]) => ({ label, url }));

/**
 * Brings a site made with an older version up to date, once. Version 6 is a new design with
 * its own pages, so the homepage is replaced; what was there stays under History.
 */
async function upgrade() {
  const saved = await one("SELECT value FROM settings WHERE name = 'version'");
  if (saved && JSON.parse(saved.value).number >= VERSION) return;
  const { start, media } = await starter();
  const date = new Date();
  await query('INSERT INTO media (name, kind, file, title, alt, mime, width, height, sizes, created_at) VALUES ? ON DUPLICATE KEY UPDATE width = VALUES(width), height = VALUES(height), sizes = VALUES(sizes)', [mediaRows(start, media, date)]);
  const { entries, homepage, settings } = now();

  // Projects: pictures and colors for all of them, new words only where nobody changed the old ones.
  for (const [i, p] of start.projects.entries()) {
    const e = entries.find((x) => x.type === 'project' && x.slug === p.slug);
    const row = projectRow(p, media, i);
    if (!e) { await insertEntry(row, date); continue; }
    const images = e.meta.images?.length ? e.meta.images : row.meta.images;
    const kept = { ...e.meta, images, color: e.meta.color || row.meta.color, tablet: e.meta.tablet || row.meta.tablet, phone: e.meta.phone || row.meta.phone };
    const untouched = e.version === 1;
    await query('UPDATE entries SET ? WHERE id = ?', [{ sort_order: i, image: e.image || images[0] || null, meta: JSON.stringify(untouched ? { ...kept, category: row.meta.category, features: row.meta.features } : kept), ...(untouched && { excerpt: row.excerpt, seo: JSON.stringify(row.seo) }) }, e.id]);
  }

  // Pages. A page someone already made at the same address is left alone.
  for (const p of start.pages) {
    const { blocks, seo, meta, ...row } = pageRow(p);
    if (p.slug === 'home') continue;
    if (!entries.some((e) => e.type === 'page' && e.status !== 'trash' && !e.parent_id && e.slug === p.slug)) await insertEntry({ ...row, blocks, seo, meta }, date);
  }
  await load();
  const home = now().byId.get(homepage), first = start.pages.find((p) => p.slug === 'home');
  if (home) { const { blocks, seo, meta } = pageRow(first); await saveEntry(home.id, { ...home, blocks, seo: { ...home.seo, ...seo }, meta: { ...home.meta, ...meta } }, null); }

  // Settings: only what still has its old starting value.
  const { general, contact, appearance, menus } = settings;
  const old = (value, ...starts) => starts.includes(value);
  await saveSettings('general', { ...general, name: old(general.name, 'Pakka', 'My site') ? start.site.name : general.name, tagline: old(general.tagline, 'Websites and web apps that hold up', '') ? start.site.tagline : general.tagline });
  await saveSettings('contact', { ...contact, location: old(contact.location, 'Rawalpindi, Pakistan') ? '' : contact.location });
  await saveSettings('appearance', { ...appearance, paper: old(appearance.paper, '#e9eaeb') ? undefined : appearance.paper });
  await saveSettings('menus', { header: [...menuOf(start), ...menus.header.filter((i) => !/^\/#(work|services|contact)$/.test(i.url))], footer: menus.footer.filter((i) => !/^\/#/.test(i.url)) });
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
