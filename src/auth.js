// Logins, sessions and who may do what.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { config } from './config.js';
import { Invalid, one, query } from './db.js';
import { plain } from './clean.js';

const derive = promisify(scrypt);
const sha = (value) => createHash('sha256').update(value).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const COOKIE = 'pakka_session';
const DAY = 86_400_000;

export const roles = { admin: 'Administrator', editor: 'Editor', author: 'Author' };
export const roleHelp = { admin: 'Everything, including users and settings.', editor: 'All content, media, messages, comments, menus and SEO.', author: 'Writes and publishes their own posts.' };
/** Areas each role can open. */
const allowed = {
  editor: new Set(['content', 'posts', 'media', 'messages', 'comments', 'menus', 'seo']),
  author: new Set(['posts', 'media']),
};
export const can = (user, area) => Boolean(user && (user.role === 'admin' || allowed[user.role]?.has(area)));
export const canEdit = (user, entry) => can(user, 'content') || (can(user, 'posts') && entry.type === 'post' && (!entry.id || entry.author_id === user.id));

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}:${(await derive(password, salt, 64)).toString('base64')}`;
}
const decoy = hashPassword(token());
export async function passwordMatches(password, stored) {
  const [salt, hash] = (stored || await decoy).split(':').map((v) => Buffer.from(v, 'base64'));
  return timingSafeEqual(await derive(String(password).slice(0, 200), salt, 64), hash) && Boolean(stored);
}

const tooShort = 'Use at least 10 characters.';
export function checkUser({ name, email, password, role }, { needPassword = true } = {}) {
  const value = { name: plain(name, 120), email: plain(email, 190).toLowerCase(), role: Object.hasOwn(roles, role) ? role : 'editor' };
  const errors = {};
  if (!value.name) errors.name = 'Enter a name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)) errors.email = 'Enter an email address like name@example.com.';
  if ((needPassword || password) && (typeof password !== 'string' || password.length < 10)) errors.password = tooShort;
  if (Object.keys(errors).length) throw new Invalid(errors);
  return value;
}
export async function createUser(input) {
  const value = checkUser(input);
  if (await one('SELECT id FROM users WHERE email = ?', [value.email])) throw new Invalid({ email: 'Someone already uses this email.' });
  return (await query('INSERT INTO users SET ?', [{ ...value, password: await hashPassword(input.password), created_at: new Date() }])).insertId;
}
export async function setPassword(userId, password, keepSession = '') {
  if (typeof password !== 'string' || password.length < 10) throw new Invalid({ password: tooShort });
  await query('UPDATE users SET password = ?, reset_hash = NULL, reset_expires = NULL WHERE id = ?', [await hashPassword(password), userId]);
  await query('DELETE FROM sessions WHERE user_id = ? AND id <> ?', [userId, keepSession]);
}

const cookieOf = (req) => (req.headers.cookie || '').match(/(?:^|; )pakka_session=([\w-]{43})/)?.[1];
const cookieOptions = (req) => ({ httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' });

export async function logIn(req, res, user, remember) {
  const value = token();
  const life = remember ? 30 * DAY : DAY;
  await query('DELETE FROM sessions WHERE expires_at < ?', [new Date()]);
  await query('INSERT INTO sessions SET ?', [{ id: sha(value), user_id: user.id, csrf: token(), expires_at: new Date(Date.now() + life), created_at: new Date() }]);
  await query('UPDATE users SET last_login = ? WHERE id = ?', [new Date(), user.id]);
  res.cookie(COOKIE, value, { ...cookieOptions(req), ...(remember && { maxAge: life }) });
}
export async function logOut(req, res) {
  if (req.session) await query('DELETE FROM sessions WHERE id = ?', [req.session.id]);
  res.clearCookie(COOKIE, cookieOptions(req));
}

/** Finds who is logged in. Visitors without the cookie never touch the database. */
export async function whoIsThis(req, res, next) {
  const value = cookieOf(req);
  if (value) {
    const row = await one('SELECT s.id AS sid, s.csrf, u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?', [sha(value), new Date()]);
    if (row) {
      req.session = { id: row.sid, csrf: row.csrf };
      req.user = { id: row.id, name: row.name, email: row.email, role: row.role };
    }
  }
  res.locals.user = req.user || null;
  next();
}

/** Changes must come from this site's own pages. */
export function sameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const { origin } = req.headers;
  let host = '';
  try { host = origin ? new URL(origin).host : ''; } catch { /* "null" and broken values are refused below */ }
  // Behind another server the address visitors see can differ from the one this program is asked for.
  const own = [req.host, URL.canParse(config.siteUrl) && new URL(config.siteUrl).host];
  const foreign = origin ? !host || !own.includes(host) : !['same-origin', undefined].includes(req.headers['sec-fetch-site']);
  next(foreign ? new Invalid('This request came from another site.', 403) : undefined);
}
/** Changes in the panel also need the secret that only its pages know. */
export function checkToken(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !req.session) return next();
  const sent = Buffer.from(String(req.headers['x-csrf'] || req.body?.csrf || ''));
  const real = Buffer.from(req.session.csrf);
  next(sent.length === real.length && timingSafeEqual(sent, real) ? undefined : new Invalid('Your session changed. Reload the page and try again.', 403));
}

export async function startReset(email) {
  const user = await one('SELECT id, name, email FROM users WHERE email = ?', [plain(email, 190).toLowerCase()]);
  if (!user) return null;
  const value = token();
  await query('UPDATE users SET reset_hash = ?, reset_expires = ? WHERE id = ?', [sha(value), new Date(Date.now() + 3_600_000), user.id]);
  return { user, value };
}
export const findReset = (value) => (/^[\w-]{43}$/.test(value || '') ? one('SELECT id, name, email FROM users WHERE reset_hash = ? AND reset_expires > ?', [sha(value), new Date()]) : null);
export const sessionKey = (req) => req.session?.id || '';
