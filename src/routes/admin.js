// The panel's screens. Buttons and forms on them talk to api.js.
import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { Invalid, one, query } from '../db.js';
import { can, canEdit, checkToken, createUser, findReset, logIn, logOut, passwordMatches, roleHelp, roles, setPassword, startReset } from '../auth.js';
import { plain } from '../clean.js';
import { config } from '../config.js';
import { mailReady, sendMail } from '../mail.js';
import { pageLocals, showDate } from '../render.js';
import { brokenLinks, descriptionOf, headFor, origin, reviewOf, titleOf } from '../seo.js';
import { grade } from '../seo-check.js';
import { groups } from '../settings.js';
import { isLive, kinds, liveEntries, load, now, statusOf } from '../store.js';
import { api, forEditor, forMedia } from './api.js';
import { showEntry } from './site.js';

export const admin = Router();
const form = express.urlencoded({ extended: false, limit: '20kb' });
const slowDown = rateLimit({ windowMs: 15 * 60_000, limit: 12, standardHeaders: true, legacyHeaders: false, skipSuccessfulRequests: true, handler: (req, res) => door(res.status(429), 'login', { error: 'Too many tries. Wait 15 minutes, then try again.' }) });
const door = (res, screen, data = {}) => res.render('admin/door', { screen, error: '', errors: {}, values: {}, note: '', site: now().settings.general, mailReady, needCode: false, next: '', token: '', ...data });

admin.use((req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  res.locals.user = req.user || null;
  next();
});

/* First account, login and forgotten passwords */
const noUsers = async () => !(await one('SELECT id FROM users LIMIT 1'));
// A chosen SETUP_CODE means the site is on a host, where every visitor can look local behind the proxy.
const atHome = (req) => !config.setupCode && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) && !req.headers['x-forwarded-for'] && !req.headers.forwarded;
admin.get('/setup', async (req, res) => (await noUsers() ? door(res, 'setup', { needCode: !atHome(req) }) : res.redirect('/admin/login')));
admin.post('/setup', slowDown, form, async (req, res) => {
  if (!(await noUsers())) return res.redirect('/admin/login');
  const needCode = !atHome(req);
  try {
    if (needCode && req.body.code !== req.app.locals.setupCode) throw new Invalid({ code: 'This is not the code shown where the site was started.' });
    const id = await createUser({ ...req.body, role: 'admin' });
    await query('UPDATE entries SET author_id = ? WHERE author_id IS NULL', [id]);
    await load();
    await logIn(req, res, { id }, true);
    return res.redirect('/admin');
  } catch (err) {
    if (!err.errors) throw err;
    return door(res.status(422), 'setup', { errors: err.errors, values: req.body, needCode });
  }
});
const inside = (value) => (/^\/admin(\/[\w/?=&%-]*)?$/.test(value || '') ? value : '/admin');
admin.get('/login', async (req, res) => {
  if (req.user) return res.redirect('/admin');
  if (await noUsers()) return res.redirect('/admin/setup');
  return door(res, 'login', { next: inside(req.query.next), note: req.query.done ? 'Your password is changed. Log in with the new one.' : '' });
});
admin.post('/login', slowDown, form, async (req, res) => {
  const email = plain(req.body.email, 190).toLowerCase();
  const user = await one('SELECT id, password FROM users WHERE email = ?', [email]);
  if (!(await passwordMatches(req.body.password || '', user?.password))) return door(res.status(401), 'login', { error: 'The email or password is not right.', values: { email }, next: inside(req.body.next) });
  await logIn(req, res, user, req.body.remember === 'on');
  return res.redirect(inside(req.body.next));
});
admin.get('/forgot', (req, res) => door(res, 'forgot'));
admin.post('/forgot', slowDown, form, async (req, res) => {
  const reset = mailReady && await startReset(req.body.email);
  // The link uses the saved site address, so a forged request cannot point it elsewhere.
  if (reset) sendMail({ to: reset.user.email, subject: 'Choose a new password', text: `Hello ${reset.user.name},\n\nOpen this link within an hour to choose a new password:\n${now().settings.general.url || config.siteUrl || `http://localhost:${config.port}`}/admin/reset/${reset.value}\n\nIf you did not ask for this, ignore this email.` });
  door(res, 'forgot', { note: 'If that email has an account, a link is on its way.' });
});
admin.get('/reset/:token', async (req, res) => (await findReset(req.params.token) ? door(res, 'reset', { token: req.params.token }) : door(res.status(410), 'forgot', { error: 'This link has expired. Ask for a new one.' })));
admin.post('/reset/:token', slowDown, form, async (req, res) => {
  const user = await findReset(req.params.token);
  if (!user) return door(res.status(410), 'forgot', { error: 'This link has expired. Ask for a new one.' });
  try { await setPassword(user.id, req.body.password); } catch (err) { if (!err.errors) throw err; return door(res.status(422), 'reset', { errors: err.errors, token: req.params.token }); }
  return res.redirect('/admin/login?done=1');
});

/* Everything below needs a login */
admin.use((req, res, next) => {
  if (req.user) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'You were logged out. Log in again in another tab, then retry.', login: true });
  return res.redirect(req.path === '/' ? '/admin/login' : `/admin/login?next=${encodeURIComponent(inside(req.originalUrl))}`);
});
admin.use('/api', api);
admin.post('/logout', form, checkToken, async (req, res) => { await logOut(req, res); res.redirect('/admin/login'); });

const need = (area) => (req, res, next) => next(can(req.user, area) ? undefined : new Invalid('Your role does not allow this.', 403));
admin.use(async (req, res, next) => {
  const counts = await one("SELECT (SELECT COUNT(*) FROM messages WHERE status = 'new') AS messages, (SELECT COUNT(*) FROM comments WHERE status = 'pending') AS comments");
  Object.assign(res.locals, { counts, can: (area) => can(req.user, area), csrf: req.session.csrf, roles, siteName: now().settings.general.name, showDate, here: req.path, data: null });
  next();
});
const screen = (res, view, title, data = {}) => res.render(`admin/${view}`, { title, ...data });
const sources = () => ({
  pages: now().entries.filter((e) => e.type === 'page' && e.status !== 'trash').map((e) => [String(e.id), e.title]),
  projects: [['', 'The first one with every size'], ...now().entries.filter((e) => e.type === 'project' && e.status !== 'trash').map((e) => [e.slug, e.title])],
  categories: [['', 'All categories'], ...now().terms.filter((t) => t.kind === 'category').map((t) => [String(t.id), t.name])],
  media: Object.fromEntries([...now().media.values()].map((m) => [m.name, { small: m.kind === 'image' ? `/img/${encodeURIComponent(m.name)}-${m.sizes[0]}.webp` : '', alt: m.alt, title: m.title, kind: m.kind, sizes: m.sizes, id: m.id }])),
});

admin.get('/', async (req, res) => {
  const { entries, settings, media } = now();
  const dayMs = 86_400_000, today = new Date(new Date().toISOString().slice(0, 10));
  const start = new Date(today - 29 * dayMs);
  const own = (e) => can(req.user, 'content') || e.author_id === req.user.id;
  const [visits, before, top, messages, comments] = await Promise.all([
    query("SELECT DATE_FORMAT(day, '%Y-%m-%d') AS day, SUM(hits) AS hits FROM views WHERE day >= ? GROUP BY day", [start]),
    one('SELECT SUM(hits) AS hits FROM views WHERE day >= ? AND day < ?', [new Date(start - 30 * dayMs), start]),
    query('SELECT path, SUM(hits) AS hits FROM views WHERE day >= ? GROUP BY path ORDER BY hits DESC LIMIT 6', [start]),
    can(req.user, 'messages') ? query("SELECT id, name, message, status, created_at FROM messages WHERE status IN ('new', 'read') ORDER BY id DESC LIMIT 5") : [],
    can(req.user, 'comments') ? query("SELECT id, name, body, created_at, entry_id FROM comments WHERE status = 'pending' ORDER BY id DESC LIMIT 5") : [],
  ]);
  const hits = new Map(visits.map((v) => [v.day, Number(v.hits)]));
  const days = Array.from({ length: 30 }, (_, i) => { const date = new Date(start.getTime() + i * dayMs); return { date, hits: hits.get(date.toISOString().slice(0, 10)) || 0 }; });
  const live = entries.filter(isLive);
  const weak = can(req.user, 'seo') ? live.map((e) => ({ e, r: reviewOf(e) })).filter(({ r }) => grade(r.score) !== 'good').sort((a, b) => a.r.score - b.r.score) : [];
  const todo = req.user.role !== 'admin' ? [] : [
    !settings.general.url && !config.siteUrl && ['Add your site address', 'Links, the sitemap and previews need it once you are online.', '/admin/settings'],
    !settings.contact.email && !settings.contact.notify && ['Add an email', 'Visitors only see a phone number now.', '/admin/settings/contact'],
    settings.search.discourage && ['Search engines are blocked', 'Turn this off when the site is ready.', '/admin/seo/search'],
    settings.general.maintenance && ['Maintenance mode is on', 'Visitors only see a notice.', '/admin/settings'],
    !live.some((e) => e.type === 'post') && ['Write your first post', 'The blog stays out of search results until then.', '/admin/new/post'],
    !settings.search.google && ['Connect Google Search Console', 'It shows which searches bring people here.', '/admin/seo/search'],
  ].filter(Boolean);
  screen(res, 'dashboard', 'Dashboard', {
    days, total: days.reduce((n, d) => n + d.hits, 0), before: Number(before?.hits || 0), top: top.map((t) => ({ ...t, title: now().paths.get(t.path)?.title || t.path })), messages, comments, todo, weak: weak.slice(0, 5), weakTotal: weak.length, grade,
    drafts: entries.filter((e) => e.status === 'draft' && own(e)).sort((a, b) => b.updated_at - a.updated_at).slice(0, 5), byId: now().byId, kinds,
    glance: [['page', 'Pages', '/admin/pages'], ['project', 'Projects', '/admin/projects'], ['post', 'Posts', '/admin/posts']].map(([type, label, url]) => [label, live.filter((e) => e.type === type).length, url]).concat([['Media files', media.size, '/admin/media']]),
  });
});

/* Lists of pages, posts and projects */
const lists = { pages: ['page', 'Pages', 'content'], posts: ['post', 'Posts', 'posts'], projects: ['project', 'Projects', 'content'] };
for (const [name, [type, title, area]] of Object.entries(lists)) {
  admin.get(`/${name}`, need(area), (req, res) => {
    const all = now().entries.filter((e) => e.type === type && canEdit(req.user, e));
    const status = ['published', 'draft', 'scheduled', 'trash'].includes(req.query.status) ? req.query.status : '';
    const q = plain(req.query.q, 100), category = Number(req.query.category) || 0;
    const tabs = [['', 'All', all.filter((e) => e.status !== 'trash').length], ...[['published', 'Published'], ['scheduled', 'Scheduled'], ['draft', 'Drafts'], ['trash', 'Trash']].map(([key, label]) => [key, label, all.filter((e) => statusOf(e) === key).length])];
    let found = all.filter((e) => (status ? statusOf(e) === status : e.status !== 'trash') && (!q || `${e.title} ${e.slug}`.toLowerCase().includes(q.toLowerCase())) && (!category || e.terms.some((t) => t.id === category)));
    const orderable = type === 'project' && !status && !q;
    if (type === 'post') found.sort((a, b) => (b.published_at || b.updated_at) - (a.published_at || a.updated_at));
    if (type === 'page') found.sort((a, b) => (b.id === now().homepage) - (a.id === now().homepage) || a.rawPath.localeCompare(b.rawPath));
    const size = orderable ? 1000 : 25, pages = Math.max(1, Math.ceil(found.length / size)), page = Math.min(pages, Math.max(1, Math.trunc(Number(req.query.page)) || 1)), total = found.length;
    found = found.slice((page - 1) * size, page * size);
    const depth = (e) => { let n = 0; for (let p = now().byId.get(e.parent_id); p && n < 6 && !q && !status; p = now().byId.get(p.parent_id)) n += 1; return n; };
    screen(res, 'entries', title, {
      type, kind: kinds[type], name, tabs, status, q, category, orderable, page, pages, total, homepage: now().homepage, statusOf, grade,
      categories: now().terms.filter((t) => t.kind === 'category'),
      rows: found.map((e) => ({ ...e, depth: type === 'page' ? depth(e) : 0, review: e.status === 'trash' ? null : reviewOf(e) })),
    });
  });
}

/* The editor */
const editor = (req, res, entry) => {
  const { settings, terms, homepage, entries } = now();
  const nested = (id) => { for (let p = now().byId.get(id), n = 0; p && n < 8; p = now().byId.get(p.parent_id), n += 1) if (p.id === entry.id) return true; return false; };
  res.render('admin/editor', {
    title: entry.id ? `Edit ${entry.title}` : `New ${kinds[entry.type].toLowerCase()}`,
    data: {
      entry, homepage, settings: { general: settings.general, titles: settings.titles, appearance: settings.appearance }, origin: origin(req), canContent: can(req.user, 'content'),
      categories: terms.filter((t) => t.kind === 'category').map((t) => ({ id: t.id, name: t.name })), tags: terms.filter((t) => t.kind === 'tag').map((t) => t.name),
      parents: entry.type === 'page' ? entries.filter((e) => e.type === 'page' && e.status !== 'trash' && e.id !== homepage && !nested(e.id)).map((e) => [String(e.id), e.title, e.rawPath.slice(1)]) : [], sources: sources(),
    },
  });
};
admin.get('/new/:type', (req, res, next) => {
  const { type } = req.params;
  if (!Object.hasOwn(kinds, type)) return next();
  if (!canEdit(req.user, { type, id: 0 })) throw new Invalid('Your role does not allow this.', 403);
  const meta = type === 'project' ? { category: '', tech: [], features: [], live_url: '', repo_url: '', images: [], tablet: '', phone: '', featured: false } : type === 'post' ? { comments: true, showImage: true } : { bare: false };
  return editor(req, res, { id: 0, type, title: plain(req.query.title, 200), slug: '', status: 'draft', state: 'draft', excerpt: '', image: '', parent_id: null, published_at: null, blocks: [], seo: {}, meta, version: 0, path: '', live: false, categories: [], tags: [] });
});
admin.get('/edit/:id', (req, res, next) => {
  const e = now().byId.get(Number(req.params.id));
  if (!e) return next();
  if (!canEdit(req.user, e)) throw new Invalid('Your role does not allow this.', 403);
  if (e.status === 'trash') return res.redirect(`/admin/${{ page: 'pages', post: 'posts', project: 'projects' }[e.type]}?status=trash`);
  return editor(req, res, forEditor(e));
});
/** The empty page the editor fills. */
admin.get('/canvas/:type', (req, res, next) => {
  if (!Object.hasOwn(kinds, req.params.type)) return next();
  const entry = { id: 0, type: req.params.type, title: '', blocks: [], seo: {}, meta: { images: [], tech: [], features: [] }, terms: [], path: '', excerpt: '' };
  return res.render('entry', { ...pageLocals(), entry, project: { ...entry, images: [], features: [], tech: [], summary: '' }, following: null, edit: true, head: headFor(req, { title: 'Editor', noindex: true }) });
});
admin.get('/preview/:key', async (req, res, next) => {
  const found = await one('SELECT data FROM previews WHERE id = ? AND user_id = ?', [req.params.key, req.user.id]);
  if (!found) return next();
  const entry = JSON.parse(found.data);
  for (const date of ['published_at', 'updated_at']) entry[date] = new Date(entry[date]);
  return showEntry(req, res, entry, { notice: 'Preview' });
});

/* Other screens */
admin.get('/media', need('media'), (req, res) => screen(res, 'media', 'Media'));
admin.get('/messages', need('messages'), async (req, res) => {
  const box = ['spam', 'trash'].includes(req.query.box) ? req.query.box : 'inbox';
  const q = plain(req.query.q, 100), like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const rows = await query(`SELECT * FROM messages WHERE status IN (?) ${q ? 'AND (name LIKE ? OR email LIKE ? OR message LIKE ?)' : ''} ORDER BY id DESC LIMIT 300`, [box === 'inbox' ? ['new', 'read'] : [box], ...(q ? [like, like, like] : [])]);
  screen(res, 'messages', 'Messages', { rows, box, q, open: rows.find((m) => m.id === Number(req.query.id)) || null });
});
admin.get('/messages.csv', need('messages'), async (req, res) => {
  const rows = await query("SELECT created_at, name, email, phone, message, page, status FROM messages WHERE status IN ('new', 'read') ORDER BY id DESC");
  // A leading = + - or @ would run as a formula in Excel.
  const cell = (v) => `"${String(v instanceof Date ? v.toISOString() : v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;
  res.type('text/csv; charset=utf-8').attachment('messages.csv').send(`\ufeff${['Date', 'Name', 'Email', 'Phone', 'Message', 'Page', 'Status'].map(cell).join(',')}\r\n${rows.map((r) => Object.values(r).map(cell).join(',')).join('\r\n')}`);
});
admin.get('/comments', need('comments'), async (req, res) => {
  const status = ['approved', 'spam', 'trash'].includes(req.query.status) ? req.query.status : 'pending';
  const [rows, totals] = await Promise.all([query('SELECT * FROM comments WHERE status = ? ORDER BY id DESC LIMIT 300', [status]), query('SELECT status, COUNT(*) AS n FROM comments GROUP BY status')]);
  screen(res, 'comments', 'Comments', { rows, status, byId: now().byId, tabs: [['pending', 'Waiting'], ['approved', 'Approved'], ['spam', 'Spam'], ['trash', 'Trash']].map(([key, label]) => [key, label, Number(totals.find((t) => t.status === key)?.n || 0)]) });
});
for (const [path, kind, title] of [['categories', 'category', 'Categories'], ['tags', 'tag', 'Tags']]) {
  admin.get(`/${path}`, need('content'), (req, res) => screen(res, 'terms', title, { kind, rows: now().terms.filter((t) => t.kind === kind).map((t) => ({ ...t, posts: now().entries.filter((e) => e.status !== 'trash' && e.terms.some((x) => x.id === t.id)).length })) }));
}
admin.get('/menus', need('menus'), (req, res) => screen(res, 'form', 'Menus', { view: 'menus', about: '', data: { group: 'menus', value: now().settings.menus, sources: sources() } }));

const settingsScreen = (area, group, view = 'settings') => [need(area), (req, res) => screen(res, 'form', groups[group].title, { view, about: '', data: { group, value: now().settings[group], sources: sources() } })];
admin.get('/appearance', ...settingsScreen('settings', 'appearance', 'appearance'));
admin.get('/settings', ...settingsScreen('settings', 'general'));
admin.get('/settings/contact', ...settingsScreen('settings', 'contact'));
admin.get('/settings/comments', ...settingsScreen('settings', 'comments'));
admin.get('/seo/titles', ...settingsScreen('seo', 'titles', 'seo'));
admin.get('/seo/search', ...settingsScreen('seo', 'search', 'seo'));

admin.get('/seo', need('seo'), (req, res) => {
  const { settings } = now();
  const rows = ['page', 'post', 'project'].flatMap((type) => liveEntries(type)).filter((e) => canEdit(req.user, e)).map((e) => ({ id: e.id, title: e.title, path: e.path, kind: kinds[e.type], seo: e.seo, shown: titleOf(e), fallback: descriptionOf(e) || 'Nothing to show yet', review: reviewOf(e) }));
  const site = [
    [!settings.search.discourage, 'Search engines may index the site', 'Search engines are asked to stay away', '/admin/seo/search'],
    [Boolean(settings.general.url || config.siteUrl), 'The site address is set', 'Set your site address, so links and the sitemap use it', '/admin/settings'],
    [settings.search.sitemap, 'The sitemap is published', 'The sitemap is off', '/admin/seo/search'],
    [Boolean(settings.titles.shareImage), 'There is a default sharing picture', 'Add a default picture for WhatsApp and Facebook', '/admin/seo/titles'],
    [Boolean(settings.search.google), 'Google Search Console is connected', 'Add your Google verification code', '/admin/seo/search'],
    [!rows.some((r) => !r.seo.description), 'Every page has its own description', `${rows.filter((r) => !r.seo.description).length} pages have no description of their own`, '#pages'],
  ];
  screen(res, 'seo', 'SEO', { rows, site, broken: brokenLinks(), grade });
});
admin.get('/seo/redirects', need('seo'), (req, res) => screen(res, 'redirects', 'Redirects', { rows: [...now().redirects.values()].sort((a, b) => b.id - a.id), from: plain(req.query.from, 190) }));
admin.get('/seo/missing', need('seo'), async (req, res) => screen(res, 'missing', 'Pages not found', { rows: await query('SELECT * FROM missing ORDER BY hits DESC, last_seen DESC LIMIT 300') }));

admin.get('/users', need('users'), async (req, res) => screen(res, 'users', 'Users', { rows: await query('SELECT id, name, email, role, last_login FROM users ORDER BY name'), roleHelp }));
admin.get('/profile', (req, res) => screen(res, 'profile', 'Your profile'));
admin.get('/tools', need('tools'), (req, res) => screen(res, 'tools', 'Tools', { github: config.github.username, uploadsDir: config.uploads, mailReady, node: process.version }));
admin.get('/export.json', need('tools'), (req, res) => {
  const { entries, terms, media, settings, redirects } = now();
  res.attachment(`backup-${new Date().toISOString().slice(0, 10)}.json`).json({
    format: 'pakka', version: 2, made: new Date(),
    entries: entries.filter((e) => e.status !== 'trash').map((e) => ({ ...forEditor(e), sort_order: e.sort_order, categories: e.terms.filter((t) => t.kind === 'category').map((t) => t.slug) })),
    terms: terms.map(({ kind, name, slug, description }) => ({ kind, name, slug, description })), media: [...media.values()].map((m) => ({ ...forMedia(m), file: m.file })), settings, redirects: [...redirects.values()],
  });
});
admin.use((req, res) => { res.status(404); screen(res, 'missing-screen', 'Not found', { text: 'This screen does not exist.' }); });
admin.use((err, req, res, next) => {
  if (!req.user || !err.expose || req.path.startsWith('/api/') || res.headersSent || !res.locals.csrf) return next(err);
  res.status(err.status);
  return screen(res, 'missing-screen', 'Not allowed', { text: err.message });
});
