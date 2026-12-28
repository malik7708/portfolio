// Helpers the page templates use. In the editor the same templates also mark which
// element belongs to which field, so what you edit is the real page.
import { config } from './config.js';
import { blocks } from './blocks.js';
import { image, livePosts, liveProjects, now, siteInfo } from './store.js';
import { themeCss, tone } from './theme.js';
import { fit } from './type.js';

const escape = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pictureTag = (name, alt, sizes) => {
  const pic = image(name);
  if (!pic) return '';
  const set = (type) => pic.sizes.map((w) => `/img/${encodeURIComponent(name)}-${w}.${type} ${w}w`).join(', ');
  return `<picture>${pic.mime === 'image/gif' ? '' : `<source type="image/avif" srcset="${set('avif')}" sizes="${sizes}">`}<img src="/img/${encodeURIComponent(name)}-${pic.sizes.at(-1)}.webp" srcset="${set('webp')}" sizes="${sizes}" alt="${alt || escape(pic.alt)}" width="${pic.width}" height="${pic.height}" loading="lazy" decoding="async"></picture>`;
};
const withPictures = (html) => html.replace(/<img\b[^>]*>/g, (tag) => pictureTag(tag.match(/data-name="([^"]*)"/)?.[1], tag.match(/alt="([^"]*)"/)?.[1], '(min-width: 900px) 56vw, 92vw'))
  .replace(/<table\b[\s\S]*?<\/table>/g, (table) => `<div class="table">${table}</div>`);

/**
 * A headline whose lines run from edge to edge. `wide` and `tall` are how many em fit on a
 * line on a computer and on a phone: smaller numbers, larger letters.
 */
export function headline(text, { tag = 'h2', wide = 7, tall = 4, most, classes = '', mark = '' } = {}) {
  const inner = mark ? escape(text) : fit(text, wide, tall, most);
  const rows = (which) => inner.split(` ${which}`).length;
  // --lw and --lt: how many lines it takes, so a full-screen section can leave room for the rest.
  const style = ` style="--rw:${wide};--rt:${tall};--lw:${rows('data-w')};--lt:${rows('data-n')}"`;
  if (mark) return `<div class="fitbox"><${tag} class="fit plain lines ${classes}"${style}${mark}>${inner}</${tag}></div>`;
  return text ? `<div class="fitbox"><${tag} class="fit ${classes}"${style}>${inner}</${tag}></div>` : '';
}

function toolsFor(block, edit) {
  return {
    /** Opening attributes of a block's outer element. */
    at: (classes = '') => `class="block ${classes}${block.space === 'normal' ? '' : ` space-${block.space}`}"${block.anchor ? ` id="${escape(block.anchor)}"` : ''}${edit ? ` data-block="${block.id}"${block.hidden ? ' data-hidden' : ''}` : ''}`,
    /** Marks an element whose text can be typed over. */
    ed: (path, placeholder = 'Text') => (edit ? ` data-edit="${path}" data-placeholder="${escape(placeholder)}"` : ''),
    /** A headline set edge to edge. Editors get plain text in the same place. */
    big: (path, text, options = {}) => headline(text, { ...options, mark: edit ? ` data-edit="${path}" data-placeholder="${escape(options.placeholder || 'Title')}"` : '' }),
    rich: (path, html, classes = '') => (edit ? `<div class="prose ${classes}" data-rich="${path}">${html}</div>` : html ? `<div class="prose ${classes}">${withPictures(html)}</div>` : ''),
    edit,
  };
}

export function videoAddress(url) {
  const youtube = url.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}`;
  const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return vimeo ? `https://player.vimeo.com/video/${vimeo[1]}` : '';
}

const dates = new Map();
export function showDate(date, style = 'long') {
  if (!date) return '';
  const { timezone } = now().settings.general;
  const key = `${timezone} ${style}`;
  if (!dates.has(key)) dates.set(key, new Intl.DateTimeFormat('en-US', { dateStyle: style, timeZone: timezone }));
  return dates.get(key).format(date);
}

/** Everything a template needs that is not specific to one page. */
export function pageLocals() {
  const site = siteInfo();
  // A link in the menu shows the color of the page it opens.
  const colorOf = (url) => { const e = now().paths.get(url); return e?.meta.color || ''; };
  return {
    site, headline, colorOf, tone: (color) => tone(color, site.ink), image, toolsFor, videoAddress, showDate, withPictures,
    projects: liveProjects(), posts: livePosts(), fileOf: (name) => now().media.get(name),
    siteUrl: site.url || config.siteUrl,
    theme: themeCss(now().settings.appearance) ? `/theme.css?v=${now().stamp}` : '',
    minutes: (e) => Math.max(1, Math.round(JSON.stringify(e.blocks).split(/\s+/).length / 220)),
    known: (type) => Object.hasOwn(blocks, type),
  };
}
