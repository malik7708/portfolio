// Everything visitors can open.
import express, { Router } from 'express';
import { Invalid, query } from '../db.js';
import { canEdit } from '../auth.js';
import { plain } from '../clean.js';
import { limit } from '../limits.js';
import { sendMail } from '../mail.js';
import { special } from '../media.js';
import { pageLocals } from '../render.js';
import { descriptionOf, feed, headFor, llms, origin, robots, sitemap, textOf } from '../seo.js';
import { isLive, liveEntries, livePosts, liveProjects, now, toProject } from '../store.js';
import { themeCss } from '../theme.js';
import { validateMessage } from '../validate.js';
import { countVisit, isPerson } from '../visits.js';

export const site = Router();

const later = (work) => work.catch((err) => console.error(err.message));
const decode = (value) => { try { return decodeURIComponent(value); } catch { return null; } };

site.get(/^\/img\/(.+)-(share\.jpg|icon\.png)$/, async (req, res, next) => {
  const file = await special(req.params[0], req.params[1] === 'share.jpg' ? 'share' : 'icon');
  return file ? res.sendFile(file, { maxAge: '7d' }) : next();
});
site.get('/theme.css', (req, res) => res.type('css').set('Cache-Control', 'public, max-age=31536000').send(themeCss(now().settings.appearance)));
// Hostinger answers /robots.txt itself on its free addresses and keeps Google out, so vercel.json asks for the second name.
site.get(['/robots.txt', '/robots-txt'], (req, res) => res.type('text').send(robots(req)));
site.get('/feed.xml', (req, res) => res.type('application/rss+xml').send(feed(req)));
site.get('/llms.txt', (req, res) => res.type('text').send(llms(req)));
site.get('/sitemap.xml', (req, res, next) => (now().settings.search.sitemap ? res.type('application/xml').send(sitemap(req)) : next()));

site.use((req, res, next) => {
  if (!now().settings.general.maintenance || req.user) return next();
  if (req.method !== 'GET') return next(new Invalid('The site is under maintenance. Try again shortly.', 503));
  return res.status(503).set('Retry-After', '3600').render('error', { status: 503, head: headFor(req, { title: 'Back shortly', noindex: true }), ...pageLocals() });
});

/* Forms */
const form = express.json({ limit: '20kb' });

site.post('/api/contact', limit(15, 5, { message: { error: 'Too many messages from this connection. Try again in 15 minutes.' } }), form, async (req, res) => {
  // Only robots fill in the hidden field. They get a normal answer so they don't try again.
  if (req.body?.website) return res.status(201).json({ ok: true });
  const { errors, value } = validateMessage(req.body);
  if (errors) return res.status(422).json({ errors });
  let page = '';
  try { page = plain(decode(new URL(req.headers.referer).pathname), 190); } catch { /* some browsers hide where a form was sent from */ }
  await query('INSERT INTO messages SET ?', [{ ...value, page, created_at: new Date() }]);
  later(sendMail({ to: now().settings.contact.notify, subject: `New message from ${value.name}`, replyTo: value.email, text: `${value.message}\n\n${value.name}\n${value.email}${value.phone ? `\n${value.phone}` : ''}\n\nRead it in the panel: ${origin(req)}/admin/messages` }));
  return res.status(201).json({ ok: true });
});

const commentsOpen = (e) => {
  const s = now().settings.comments;
  return s.on && e.meta.comments !== false && !(s.closeAfter && Date.now() - e.published_at > s.closeAfter * 86_400_000);
};
site.post('/api/comments', limit(15, 6, { message: { error: 'Too many comments from this connection. Try again in 15 minutes.' } }), form, async (req, res) => {
  if (req.body?.website) return res.status(201).json({ ok: true });
  const entry = now().byId.get(Number(req.body?.entry));
  if (!entry || entry.type !== 'post' || !isLive(entry) || !commentsOpen(entry)) throw new Invalid('Comments are closed here.', 403);
  const { errors, value } = validateMessage(req.body, { least: 2 });
  if (errors) return res.status(422).json({ errors });
  const s = now().settings.comments;
  const text = `${value.name} ${value.message}`.toLowerCase();
  const spam = s.blocked.split('\n').map((w) => w.trim().toLowerCase()).filter(Boolean).some((w) => text.includes(w)) || (value.message.match(/https?:/g) || []).length > 3;
  await query('INSERT INTO comments SET ?', [{ entry_id: entry.id, name: value.name, email: value.email, body: value.message, status: spam ? 'spam' : s.moderate ? 'pending' : 'approved', created_at: new Date() }]);
  return res.status(201).json({ ok: true });
});

/* Pages */
export async function showEntry(req, res, entry, { edit = false, notice = '' } = {}) {
  const live = entry.type === 'project' ? liveProjects() : livePosts();
  const at = live.findIndex((e) => e.id === entry.id);
  const extra = {};
  if (entry.type !== 'page' && live.length > 1) extra.following = live[(at + 1) % live.length];
  if (entry.type === 'project') extra.project = toProject(entry);
  if (entry.type === 'post' && !edit && (commentsOpen(entry) || entry.id)) {
    const list = entry.id ? await query("SELECT id, parent_id, name, body, created_at FROM comments WHERE entry_id = ? AND status = 'approved' ORDER BY created_at LIMIT 500", [entry.id]) : [];
    const open = commentsOpen(entry);
    if (open || list.length) extra.comments = { list, open, moderate: now().settings.comments.moderate };
  }
  res.render('entry', { entry, following: null, edit, notice, head: headFor(req, { entry }), editLink: entry.id && canEdit(req.user, entry) ? `/admin/edit/${entry.id}` : '', ...pageLocals(), ...extra });
}

function showList(req, res, { title, about = '', items, path, noindex = false, empty = 'Nothing here yet.', ...extra }) {
  const size = now().settings.general.perPage;
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = Math.max(1, Math.trunc(Number(req.query.page)) || 1);
  if (page > pages) return false;
  const address = page > 1 && extra.query === undefined ? `${path}?page=${page}` : path;
  res.render('archive', { title, about, empty, path, page, pages, total: items.length, list: items.slice((page - 1) * size, page * size), head: headFor(req, { title: page > 1 ? `${title}, page ${page}` : title, description: about, path: address, noindex }), ...pageLocals(), ...extra });
  return true;
}

site.get('/blog', (req, res, next) => {
  const { blogTitle, blogDescription } = now().settings.titles;
  const items = livePosts();
  if (!showList(req, res, { title: blogTitle, about: blogDescription, items, path: '/blog', noindex: !items.length, empty: 'No posts yet.' })) return next();
  return countVisit(req, '/blog');
});
site.get('/blog/:kind/:slug', (req, res, next) => {
  const term = now().terms.find((t) => t.kind === req.params.kind && t.slug === req.params.slug);
  if (!term) return next();
  const items = livePosts().filter((p) => p.terms.some((t) => t.id === term.id));
  if (!showList(req, res, { title: term.name, about: term.description || '', items, path: term.path, noindex: !items.length || (term.kind === 'tag' && !now().settings.search.indexTags), empty: 'No posts here yet.' })) return next();
  return countVisit(req, `/blog/${term.kind}/${term.slug}`);
});
site.get('/search', (req, res, next) => {
  const q = plain(req.query.q, 100);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const items = words.length ? ['page', 'project', 'post'].flatMap((type) => liveEntries(type)).filter((e) => !e.seo.noindex).map((e) => {
    const title = e.title.toLowerCase();
    const body = `${title} ${e.excerpt || ''} ${textOf(e)} ${(e.meta.tech || []).join(' ')} ${(e.meta.features || []).join(' ')} ${e.terms.map((t) => t.name).join(' ')}`.toLowerCase();
    return words.every((w) => body.includes(w)) ? { title: e.title, path: e.path, about: descriptionOf(e), rank: words.filter((w) => title.includes(w)).length } : null;
  }).filter(Boolean).sort((a, b) => b.rank - a.rank) : [];
  if (!showList(req, res, { title: 'Search', items, path: '/search', noindex: true, query: q, results: true, empty: q ? `Nothing matches “${q}”.` : 'Type what you are looking for.' })) next();
});

site.get('/{*path}', async (req, res, next) => {
  const raw = decode(req.path);
  if (raw === null) return next();
  const trimmed = raw.length > 1 ? raw.replace(/\/+$/, '') : raw;
  const entry = now().paths.get(trimmed || '/');
  if (!entry || !isLive(entry)) return next();
  if (trimmed !== raw) return res.redirect(301, entry.path);
  await showEntry(req, res, entry);
  return countVisit(req, trimmed);
});

/* Old addresses, then the 404 page */
site.use((req, res, next) => {
  if (!['GET', 'HEAD'].includes(req.method)) return next();
  const raw = (decode(req.path) ?? req.path).replace(/(.)\/+$/, '$1');
  const known = now().redirects.get(raw.slice(0, 190));
  if (known) {
    if (isPerson(req)) later(query('UPDATE redirects SET hits = hits + 1 WHERE id = ?', [known.id]));
    return known.code === 410 ? next() : res.redirect(known.code, known.to_url);
  }
  // Pages people looked for, but not the thousands of addresses that hacking scripts try.
  if (isPerson(req) && !/\.(php|asp|aspx|env|git|xml|sql|bak|ini|zip|js|css|map|json|ico|png|jpg|webp|avif)$|\/(wp-|\.|cgi-bin|vendor)/i.test(raw)) {
    const referrer = plain(req.headers.referer, 500) || null;
    later(query('INSERT INTO missing (path, hits, referrer, last_seen) VALUES (?, 1, ?, ?) ON DUPLICATE KEY UPDATE hits = hits + 1, referrer = COALESCE(VALUES(referrer), referrer), last_seen = VALUES(last_seen)', [raw.slice(0, 190), referrer, new Date()]));
  }
  return next();
});
site.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found.' });
  return res.status(404).render('error', { status: 404, head: headFor(req, { title: 'Page not found', noindex: true }), ...pageLocals() });
});
