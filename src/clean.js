// Everything typed in the panel passes through here before it is stored.
import sanitizeHtml from 'sanitize-html';
import { blocks, newId, spacing } from './blocks.js';

export const plain = (value, max = 2000) => (typeof value === 'string' || typeof value === 'number' ? String(value) : '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
export const mediaName = (value) => (/^[\p{L}\p{M}\p{N}_-]{1,160}$/u.test(value || '') ? value : '');
export const whole = (value, min, max, fallback = min) => { const n = Math.round(Number(value)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; };
export const color = (value, fallback) => (/^#[0-9a-f]{6}$/i.test(value || '') ? value.toLowerCase() : fallback);

/** Lets through web, mail and phone links and addresses on this site. */
export function address(value) {
  const url = plain(value, 500);
  if (!url || /^(https?:\/\/|mailto:|tel:|#|\/(?!\/))/i.test(url)) return url;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^[^/:]+\.[a-z]{2,}(:\d+)?(\/|$)/i.test(url)) return '';
  return /^[^\s/]+\.[a-z]{2,}([/:?#]|$)/i.test(url) ? `https://${url}` : `/${url.replace(/^\/+/, '')}`;
}
export const webAddress = (value) => { const url = address(value); return /^https?:/i.test(url) ? url : ''; };

export const slugify = (value) => plain(value, 300).normalize('NFKC').toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 140);

const align = { 'text-align': [/^(left|right|center|justify)$/] };
const links = (tag, attribs) => {
  const href = address(attribs.href);
  const out = { ...attribs, href };
  if (attribs.target === '_blank') out.rel = [...new Set(['noopener', ...(attribs.rel || '').split(/\s+/).filter((r) => ['nofollow', 'sponsored', 'ugc'].includes(r))])].join(' ');
  return { tagName: 'a', attribs: out };
};
const richRules = {
  allowedTags: ['p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'em', 'u', 's', 'a', 'blockquote', 'code', 'pre', 'br', 'hr', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
  allowedAttributes: { a: ['href', 'target', 'rel', 'title'], img: ['src', 'alt', 'data-name'], '*': ['style', 'dir'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'], ol: ['start'] },
  allowedStyles: { '*': align },
  transformTags: { a: links, b: 'strong', i: 'em', h1: 'h2' },
  exclusiveFilter: (frame) => frame.tag === 'img' && !mediaName(frame.attribs['data-name']),
};
export const rich = (html) => sanitizeHtml(String(html ?? '').slice(0, 400_000), richRules);

const htmlRules = {
  allowedTags: [...richRules.allowedTags, 'h1', 'h5', 'h6', 'div', 'span', 'section', 'article', 'figure', 'figcaption', 'dl', 'dt', 'dd', 'small', 'sub', 'sup', 'mark', 'details', 'summary', 'iframe', 'picture', 'source', 'video', 'audio', 'time', 'abbr'],
  allowedAttributes: { ...richRules.allowedAttributes, img: ['src', 'alt', 'width', 'height', 'loading', 'data-name'], '*': ['class', 'id', 'style', 'dir', 'lang', 'title', 'aria-label', 'role'], iframe: ['src', 'width', 'height', 'title', 'allow', 'allowfullscreen', 'loading'], source: ['src', 'srcset', 'type', 'media', 'sizes'], video: ['src', 'controls', 'poster', 'muted', 'loop', 'playsinline'], audio: ['src', 'controls'], time: ['datetime'], details: ['open'] },
  allowedIframeHostnames: ['www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com', 'www.google.com'],
  allowedSchemesByTag: { img: ['https', 'http', 'data'] },
  transformTags: { a: links },
};
export const markup = (html) => sanitizeHtml(String(html ?? '').slice(0, 100_000), htmlRules);

/** Checks values against a list of fields; anything not in the list is dropped. */
export function cleanFields(fields, data = {}, start = {}) {
  const out = {};
  for (const f of fields) {
    const v = data?.[f.name] ?? start[f.name];
    if (f.type === 'rich') out[f.name] = rich(v);
    else if (f.type === 'textarea') out[f.name] = f.html ? markup(v) : plain(v, 20_000);
    else if (f.type === 'link') out[f.name] = address(v);
    else if (f.type === 'image' || f.type === 'file') out[f.name] = mediaName(v);
    else if (f.type === 'images') out[f.name] = (Array.isArray(v) ? v : []).map(mediaName).filter(Boolean).slice(0, 100);
    else if (f.type === 'toggle') out[f.name] = v === true || v === 'true';
    else if (f.type === 'number') out[f.name] = whole(v, f.min, f.max, start[f.name] ?? f.min);
    else if (f.type === 'color') out[f.name] = color(v, start[f.name]);
    else if (f.type === 'select') out[f.name] = !Array.isArray(f.options) ? plain(v, 160) : f.options.some(([key]) => key === v) ? v : start[f.name] ?? f.options[0][0];
    else if (f.type === 'list') out[f.name] = (Array.isArray(v) ? v : []).slice(0, f.max || 100).map((row) => cleanFields(f.fields, row));
    else out[f.name] = f.format === 'web' ? webAddress(v) : plain(v, 5000);
  }
  return out;
}

export function cleanBlocks(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).slice(0, 200).filter((b) => Object.hasOwn(blocks, b?.type)).map((b) => {
    let id = /^[a-z0-9]{4,16}$/.test(b.id) && !seen.has(b.id) ? b.id : newId();
    seen.add(id);
    return {
      id, type: b.type,
      data: cleanFields(blocks[b.type].fields, b.data, blocks[b.type].start),
      anchor: slugify(b.anchor),
      space: spacing.some(([key]) => key === b.space) ? b.space : 'normal',
      hidden: b.hidden === true,
    };
  });
}

export function cleanSeo(seo = {}) {
  return {
    title: plain(seo.title, 200), description: plain(seo.description, 500), keyword: plain(seo.keyword, 100),
    shareTitle: plain(seo.shareTitle, 200), shareText: plain(seo.shareText, 500), shareImage: mediaName(seo.shareImage),
    canonical: address(seo.canonical), noindex: seo.noindex === true, nofollow: seo.nofollow === true,
    schema: ['', 'WebPage', 'AboutPage', 'ContactPage', 'Article', 'BlogPosting', 'NewsArticle', 'Service'].includes(seo.schema) ? seo.schema : '',
    cornerstone: seo.cornerstone === true,
  };
}

const lines = (list, max) => (Array.isArray(list) ? list : []).map((v) => plain(v, 300)).filter(Boolean).slice(0, max);
export function cleanMeta(type, meta = {}) {
  if (type === 'project') {
    return {
      category: plain(meta.category, 80), tech: lines(meta.tech, 30), features: lines(meta.features, 30),
      color: color(meta.color, ''), live_url: webAddress(meta.live_url), repo_url: webAddress(meta.repo_url),
      images: (Array.isArray(meta.images) ? meta.images : []).map(mediaName).filter(Boolean).slice(0, 40),
      tablet: mediaName(meta.tablet), phone: mediaName(meta.phone), featured: meta.featured === true, source: meta.source === 'github' ? 'github' : '',
    };
  }
  if (type === 'post') return { comments: meta.comments !== false, showImage: meta.showImage !== false, color: color(meta.color, '') };
  return { bare: meta.bare === true, color: color(meta.color, '') };
}
