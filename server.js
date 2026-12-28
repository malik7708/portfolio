import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import express from 'express';
import helmet from 'helmet';
import { config } from './src/config.js';
import { one } from './src/db.js';
import { sameOrigin, whoIsThis } from './src/auth.js';
import { install } from './src/install.js';
import { pageLocals } from './src/render.js';
import { headFor } from './src/seo.js';
import { now, ready } from './src/store.js';
import { admin } from './src/routes/admin.js';
import { site } from './src/routes/site.js';
import { saveVisits } from './src/visits.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const dev = process.argv.includes('--dev');
const buildDir = path.join(root, 'public/build');
if (dev) await (await import('./scripts/build.js')).watch();
else if (!existsSync(path.join(buildDir, 'site.js'))) {
  console.error('The styles and scripts are not built yet. Run: npm run build');
  process.exit(1);
}

let fresh = false;
try {
  fresh = await install();
} catch (err) {
  console.error(`Cannot use the database: ${err.message || err.code}`);
  console.error('Start MySQL and check the DB_ lines in .env, then try again.');
  process.exit(1);
}

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(root, 'views'));
// Trusts a web server such as nginx on the same machine to say who the visitor is.
app.set('trust proxy', config.proxies);
if (!dev) app.enable('view cache');

// In production a file's address changes with its contents, so browsers can keep it for a year.
const stamp = (file) => createHash('sha1').update(readFileSync(path.join(buildDir, file))).digest('hex').slice(0, 8);
const versions = dev ? {} : Object.fromEntries(readdirSync(buildDir).filter((f) => /\.(js|css|svg)$/.test(f)).map((f) => [f, stamp(f)]));
app.locals.asset = (file) => `/build/${file}${versions[file] ? `?v=${versions[file]}` : ''}`;
// Until the first account exists, only this computer or someone who can read this log may create it.
app.locals.setupCode = config.setupCode || randomBytes(9).toString('base64url');

const google = ['https://www.googletagmanager.com', 'https://*.google-analytics.com', 'https://*.analytics.google.com'];
const security = (analytics) => helmet({
  // YouTube refuses to play when it cannot see which site a video is on.
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  contentSecurityPolicy: { directives: {
    // The site may run on plain http://localhost, so don't force HTTPS on assets.
    upgradeInsecureRequests: null,
    scriptSrc: ["'self'", ...(analytics ? [google[0]] : [])],
    connectSrc: ["'self'", ...(analytics ? google : [])],
    imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
    mediaSrc: ["'self'", 'https:'],
    frameSrc: ["'self'", 'https://www.youtube-nocookie.com', 'https://www.youtube.com', 'https://player.vimeo.com', 'https://www.google.com'],
  } },
});
const plainSecurity = security(false), withAnalytics = security(true);

app.use(compression());
// To find the right PROXIES number on a new host: how many addresses arrive, without saying whose.
if (process.env.SHOW_PROXIES) app.use((req, res, next) => {
  const list = (name) => String(req.headers[name] || '').split(',').map((a) => a.trim()).filter(Boolean);
  const all = list('x-forwarded-for'), vercel = list('x-vercel-forwarded-for');
  console.log(`proxies: ${req.method} ${req.path}, ${all.length} forwarded, picked no. ${all.indexOf(req.ip) + 1}, vercel names ${vercel.length} at no. ${all.indexOf(vercel[0]) + 1}, own ${req.host}, secure ${req.secure}, headers ${Object.keys(req.headers).filter((h) => h.startsWith('x-')).join(' ')}`);
  next();
});
app.use('/build', express.static(buildDir, dev ? { maxAge: 0 } : { maxAge: '1y', immutable: true }));
app.use(async (req, res, next) => { await ready(/pakka_session=/.test(req.headers.cookie)); next(); });
app.use((req, res, next) => (now().settings.search.analytics && !req.path.startsWith('/admin') ? withAnalytics : plainSecurity)(req, res, next));
if (config.uploads) for (const dir of ['img', 'files']) app.use(`/${dir}`, express.static(path.join(config.uploads, dir), { index: false, dotfiles: 'ignore', maxAge: '7d' }));
app.use(express.static(path.join(root, 'public'), { index: false, dotfiles: 'ignore', ...(dev ? {} : { maxAge: '7d' }) }));
app.use((req, res, next) => {
  // The light switch is stored in a cookie, so the page arrives in the right colours.
  const { lights, showLights } = now().settings.appearance;
  const chosen = showLights && (req.headers.cookie || '').match(/(?:^|; )lights=(on|off)/)?.[1];
  res.locals.lights = chosen || lights;
  res.locals.analytics = now().settings.search.analytics;
  if (req.method === 'GET') res.set({ 'Cache-Control': 'private, no-cache', Vary: 'Cookie' });
  next();
});
app.use(whoIsThis, sameOrigin);
app.use('/admin', admin);
app.use(site);

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500 && !err.expose) console.error(err);
  if (res.headersSent) return next(err);
  res.status(status).set('Cache-Control', 'no-store');
  const message = err.expose && status !== 500 ? err.message : 'Something went wrong. Try again shortly.';
  if (/^\/(admin\/)?api\//.test(req.path)) return res.json({ error: message, errors: err.errors });
  return res.render('error', { status, head: headFor(req, { title: 'Error', noindex: true }), ...pageLocals() });
});

const server = app.listen(config.port, async (err) => {
  if (err) {
    console.error(err.code === 'EADDRINUSE' ? `Port ${config.port} is busy. Close the other program or change PORT in .env.` : err.message);
    process.exit(1);
  }
  console.log(`${now().settings.general.name} is running at http://localhost:${config.port}`);
  console.log(`Panel: http://localhost:${config.port}/admin`);
  if (fresh) console.log('The database was empty, so the starting content was added.');
  if (!(await one('SELECT id FROM users LIMIT 1'))) console.log(`Setup code, needed only if you open the panel from another computer: ${app.locals.setupCode}`);
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await saveVisits(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); });
