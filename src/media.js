// Uploads: pictures become small AVIF and WebP files in several widths. The original
// stays in uploads/, which visitors cannot open.
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, open, readdir, rename, rm, stat, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { config } from './config.js';
import { Invalid, query } from './db.js';
import { eachField } from './blocks.js';
import { plain, slugify } from './clean.js';
import { load, now } from './store.js';

const at = (dir) => fileURLToPath(new URL(`../${dir}/`, import.meta.url));
const bundled = { originals: at('uploads'), pictures: at('public/img') };
const [originals, pictures, files] = config.uploads ? ['originals', 'img', 'files'].map((dir) => path.join(config.uploads, dir, '/')) : [bundled.originals, bundled.pictures, at('public/files')];
const WIDTHS = [320, 640, 1080, 1600, 2400];
const MAX = 80 * 1024 * 1024;
const imageTypes = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heif: 'image/avif', tiff: 'image/tiff' };

async function otherType(file) {
  const handle = await open(file);
  try {
    const { buffer } = await handle.read(Buffer.alloc(16), 0, 16, 0);
    if (buffer.toString('latin1', 0, 5) === '%PDF-') return ['file', 'pdf', 'application/pdf'];
    if (buffer.toString('latin1', 4, 8) === 'ftyp') return ['video', 'mp4', 'video/mp4'];
    if (buffer.readUInt32BE(0) === 0x1a45dfa3) return ['video', 'webm', 'video/webm'];
    return null;
  } finally { await handle.close(); }
}

export async function makeSizes(source, name) {
  const moving = (await sharp(source).metadata()).pages > 1;
  const { width, height } = (await sharp(source).metadata()).autoOrient;
  const sizes = [...new Set([...WIDTHS.filter((w) => w < width), Math.min(width, WIDTHS.at(-1))])];
  for (const w of sizes) {
    const small = sharp(source, { animated: moving, limitInputPixels: 120_000_000 }).autoOrient().resize(w);
    await Promise.all([
      small.clone().webp({ quality: 78 }).toFile(`${pictures}${name}-${w}.webp`),
      // Animations stay WebP only; browsers fall back to it.
      ...(moving ? [] : [small.clone().avif({ quality: 50, effort: 3 }).toFile(`${pictures}${name}-${w}.avif`)]),
    ]);
  }
  return { width, height, sizes, moving };
}

function freeName(filename) {
  const base = slugify(path.parse(filename).name).slice(0, 120) || 'file';
  let name = base;
  for (let n = 2; now().media.has(name); n += 1) name = `${base}-${n}`;
  return name;
}

export async function receive(stream, filename, user) {
  await Promise.all([originals, pictures, files].map((dir) => mkdir(dir, { recursive: true })));
  const temp = path.join(originals, `.incoming-${randomUUID()}`);
  let bytes = 0;
  const count = new Transform({ transform(chunk, _, done) { bytes += chunk.length; done(bytes > MAX ? new Invalid('That file is larger than 80 MB.', 413) : null, chunk); } });
  try {
    await pipeline(stream, count, createWriteStream(temp));
    if (!bytes) throw new Invalid('The file is empty.');
    const name = freeName(filename);
    const title = plain(path.parse(filename).name.replace(/[-_]+/g, ' '), 200);
    const row = { name, title, bytes, user_id: user.id, created_at: new Date() };
    const meta = await sharp(temp).metadata().catch(() => null);
    if (meta && imageTypes[meta.format]) {
      const made = await makeSizes(temp, name).catch(() => { throw new Invalid('This picture could not be read. Try saving it again as JPG or PNG.'); });
      const file = `${name}.${meta.format === 'heif' ? 'avif' : meta.format}`;
      await rename(temp, path.join(originals, file));
      Object.assign(row, { kind: 'image', file, mime: made.moving ? 'image/gif' : imageTypes[meta.format], width: made.width, height: made.height, sizes: JSON.stringify(made.sizes) });
    } else {
      const other = await otherType(temp);
      if (!other) throw new Invalid('Use a picture (JPG, PNG, WebP, AVIF, GIF), a PDF, or an MP4 or WebM video.');
      const [kind, ext, mime] = other;
      await rename(temp, path.join(files, `${name}.${ext}`));
      Object.assign(row, { kind, file: `${name}.${ext}`, mime });
    }
    await query('INSERT INTO media SET ?', [row]);
    await load();
    return now().media.get(name);
  } catch (err) {
    await rm(temp, { force: true });
    throw err;
  }
}

/** Where a file is used, as titles of pages. */
export function usedIn(name) {
  const { entries, settings } = now();
  const uses = [];
  for (const e of entries) {
    if (e.status === 'trash') continue;
    let found = [e.image, e.seo.shareImage, e.meta.tablet, e.meta.phone, ...(e.meta.images || [])].includes(name);
    for (const b of e.blocks) if (!found) eachField(b, (f, data) => { const v = data[f.name]; if (v === name || (f.type === 'images' && v?.includes(name)) || (f.type === 'rich' && v?.includes(`data-name="${name}"`))) found = true; });
    if (found) uses.push({ id: e.id, title: e.title });
  }
  if ([settings.appearance.logo, settings.appearance.favicon, settings.titles.shareImage, settings.search.orgLogo].includes(name)) uses.push({ id: 0, title: 'Site settings' });
  return uses;
}

export async function removeMedia(ids) {
  const rows = [...now().media.values()].filter((m) => ids.includes(m.id));
  for (const m of rows) {
    await query('DELETE FROM media WHERE id = ?', [m.id]);
    if (m.kind === 'image') {
      const own = new RegExp(`^${m.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+\\.(avif|webp)|share\\.jpg|icon\\.png)$`);
      for (const f of await readdir(pictures)) if (own.test(f)) await unlink(pictures + f).catch(() => {});
      await rm(originals + m.file, { force: true });
    } else await rm(files + m.file, { force: true });
  }
  await load();
}

/** Some apps cannot show WebP in link previews, and tab icons need PNG. Made once, when first asked for. */
export async function special(name, kind) {
  const m = now().media.get(name);
  if (!m || m.kind !== 'image') return null;
  const out = `${pictures}${name}-${kind === 'share' ? 'share.jpg' : 'icon.png'}`;
  if (await stat(out).catch(() => null)) return out;
  const small = `${name}-${m.sizes.at(-1)}.webp`;
  const source = [originals + m.file, bundled.originals + m.file, pictures + small, bundled.pictures + small].find((file) => existsSync(file));
  if (!source) return null;
  if (kind === 'share') await sharp(source).autoOrient().resize(1200, 630, { fit: 'cover', position: 'top' }).flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toFile(out);
  else await sharp(source).autoOrient().resize(192, 192, { fit: 'contain', background: '#00000000' }).png().toFile(out);
  return out;
}
