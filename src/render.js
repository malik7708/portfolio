// Helpers the page templates use. In the editor the same templates also mark which
// element belongs to which field, so what you edit is the real page.
import { config } from './config.js';
import { blocks } from './blocks.js';
import { image, livePosts, liveProjects, now, siteInfo } from './store.js';
import { themeCss } from './theme.js';

const escape = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pictureTag = (name, alt, sizes) => {
  const pic = image(name);
  if (!pic) return '';
  const set = (type) => pic.sizes.map((w) => `/img/${encodeURIComponent(name)}-${w}.${type} ${w}w`).join(', ');
  return `<picture>${pic.mime === 'image/gif' ? '' : `<source type="image/avif" srcset="${set('avif')}" sizes="${sizes}">`}<img src="/img/${encodeURIComponent(name)}-${pic.sizes.at(-1)}.webp" srcset="${set('webp')}" sizes="${sizes}" alt="${alt || escape(pic.alt)}" width="${pic.width}" height="${pic.height}" loading="lazy" decoding="async"></picture>`;
};
/** Lets each paragraph start on the side its own language does. */
const sided = (html) => (/[\u0590-\u08ff]/.test(html) ? html.replace(/<(p|h[1-6]|li|blockquote|th|td)\b(?![^>]*\bdir=)/g, '<$1 dir="auto"') : html);
const withPictures = (html) => sided(html).replace(/<img\b[^>]*>/g, (tag) => pictureTag(tag.match(/data-name="([^"]*)"/)?.[1], tag.match(/alt="([^"]*)"/)?.[1], '(min-width: 900px) 56vw, 92vw'))
  .replace(/<table\b[\s\S]*?<\/table>/g, (table) => `<div class="table">${table}</div>`);

function toolsFor(block, edit) {
  return {
    /** Opening attributes of a block's outer element. */
    at: (classes = '') => `class="block ${classes}${block.space === 'normal' ? '' : ` space-${block.space}`}"${block.anchor ? ` id="${escape(block.anchor)}"` : ''}${edit ? ` data-block="${block.id}"${block.hidden ? ' data-hidden' : ''}` : ''}`,
    /** Marks an element whose text can be typed over. */
    ed: (path, placeholder = 'Text') => ` dir="auto"${edit ? ` data-edit="${path}" data-placeholder="${escape(placeholder)}"` : ''}`,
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
  const { timezone, language } = now().settings.general;
  const key = `${timezone} ${language} ${style}`;
  if (!dates.has(key)) dates.set(key, new Intl.DateTimeFormat(language === 'ur' ? 'ur-PK' : 'en-GB', { dateStyle: style, timeZone: timezone }));
  return dates.get(key).format(date);
}

/** Everything a template needs that is not specific to one page. */
export function pageLocals() {
  const site = siteInfo();
  return {
    site, image, toolsFor, videoAddress, showDate, withPictures,
    projects: liveProjects(), posts: livePosts(), fileOf: (name) => now().media.get(name),
    siteUrl: site.url || config.siteUrl,
    theme: themeCss(now().settings.appearance) ? `/theme.css?v=${now().stamp}` : '',
    minutes: (e) => Math.max(1, Math.round(JSON.stringify(e.blocks).split(/\s+/).length / 220)),
    known: (type) => Object.hasOwn(blocks, type),
  };
}
