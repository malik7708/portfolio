// What search engines and link previews see: titles, descriptions, structured data,
// the sitemap, robots.txt, the feed and llms.txt.
import { config } from './config.js';
import { extract, fillTitle, review, seoDescription, seoTitle } from './seo-check.js';
import { image, isLive, liveEntries, livePosts, now } from './store.js';

const escapeXml = (s) => String(s ?? '').replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);
export const origin = (req) => now().settings.general.url || config.siteUrl || `${req.protocol}://${req.host}`;
export const textOf = (e) => extract(e.blocks).paragraphs.join(' ');

const values = (extra = {}) => { const { general, titles } = now().settings; return { site: general.name, tagline: general.tagline, sep: titles.separator, category: '', ...extra }; };
export const titleOf = (e) => seoTitle(e, now().settings, now().homepage);
export const descriptionOf = seoDescription;
const pictureOf = (e) => e.seo.shareImage || e.image || (e.type === 'project' && e.meta.images?.[0]) || '';

function organisation(base) {
  const { general, contact, search } = now().settings;
  const logo = image(search.orgLogo);
  return {
    '@type': search.orgType, '@id': `${base}/#organization`, name: search.orgName || general.name, url: `${base}/`,
    ...(general.tagline && { description: general.tagline }),
    ...(logo && { [search.orgType === 'Person' ? 'image' : 'logo']: `${base}/img/${encodeURIComponent(logo.name)}-${logo.sizes.at(-1)}.webp` }),
    ...(contact.phone && { telephone: contact.phone }), ...(contact.email && { email: contact.email }),
    ...(contact.location && { address: contact.location }),
    ...(contact.social.length && { sameAs: contact.social.map((s) => s.url).filter(Boolean) }),
  };
}

function crumbs(e) {
  const { titles } = now().settings;
  const trail = [{ name: 'Home', path: '/' }];
  const work = e.type === 'project' && now().paths.get('/work');
  if (work && isLive(work)) trail.push({ name: work.title, path: work.path });
  if (e.type === 'post') trail.push({ name: titles.blogTitle, path: '/blog' });
  if (e.type === 'page') {
    const up = [];
    for (let p = now().byId.get(e.parent_id); p && up.length < 6; p = now().byId.get(p.parent_id)) if (isLive(p)) up.unshift({ name: p.title, path: p.path });
    trail.push(...up);
  }
  return [...trail, { name: e.title, path: e.path }];
}

/** Everything the <head> of a page needs. Pass an entry, or a title and path for lists. */
export function headFor(req, { entry = null, title = '', description = '', path = req.path, noindex = false } = {}) {
  const { general, titles, search } = now().settings;
  const base = origin(req);
  const home = entry && entry.id === now().homepage;
  const pageTitle = entry ? titleOf(entry) : fillTitle(titles.term, values({ title }));
  const about = entry ? descriptionOf(entry) : description;
  const seo = entry?.seo || {};
  const url = base + (entry ? entry.path : path);
  const canonical = seo.canonical ? new URL(seo.canonical, base).href : url;
  const picture = image(entry && pictureOf(entry)) || image(titles.shareImage);
  const hide = noindex || seo.noindex || search.discourage;
  const graph = [organisation(base), {
    '@type': 'WebSite', '@id': `${base}/#website`, url: `${base}/`, name: general.name, publisher: { '@id': `${base}/#organization` }, inLanguage: 'en-US',
    potentialAction: { '@type': 'SearchAction', target: `${base}/search?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
  }];
  const page = { '@type': 'WebPage', '@id': url, url, name: pageTitle, description: about, isPartOf: { '@id': `${base}/#website` }, inLanguage: 'en-US' };
  if (entry) {
    const type = seo.schema || (entry.type === 'post' ? 'BlogPosting' : entry.type === 'project' ? 'CreativeWork' : 'WebPage');
    if (/Page$/.test(type)) page['@type'] = type;
    if (entry.published_at) Object.assign(page, { datePublished: entry.published_at, dateModified: entry.updated_at });
    if (!home) {
      page.breadcrumb = { '@id': `${url}#breadcrumb` };
      graph.push({ '@type': 'BreadcrumbList', '@id': `${url}#breadcrumb`, itemListElement: crumbs(entry).map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: base + c.path })) });
    }
    if (!/Page$/.test(type)) graph.push({
      '@type': type, '@id': `${url}#main`, mainEntityOfPage: { '@id': url }, [type === 'Service' || type === 'CreativeWork' ? 'name' : 'headline']: entry.title, description: about,
      ...(picture && { image: `${base}/img/${encodeURIComponent(picture.name)}-share.jpg` }),
      ...(type === 'Service' ? { provider: { '@id': `${base}/#organization` } } : { datePublished: entry.published_at, dateModified: entry.updated_at, publisher: { '@id': `${base}/#organization` }, author: entry.author && entry.type === 'post' ? { '@type': 'Person', name: entry.author } : { '@id': `${base}/#organization` } }),
    });
    const questions = entry.blocks.filter((b) => b.type === 'faq' && !b.hidden).flatMap((b) => b.data.items).filter((i) => i.q && i.a);
    if (questions.length) graph.push({ '@type': 'FAQPage', '@id': `${url}#faq`, mainEntity: questions.map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })) });
  }
  graph.push(page);
  return {
    title: pageTitle, description: about, canonical,
    robots: [hide ? 'noindex' : 'index', seo.nofollow || search.discourage ? 'nofollow' : 'follow', ...(hide ? [] : ['max-image-preview:large'])].join(', '),
    og: {
      'og:type': entry?.type === 'post' ? 'article' : 'website', 'og:site_name': general.name, 'og:title': seo.shareTitle || pageTitle, 'og:description': seo.shareText || about, 'og:url': canonical,
      'og:image': picture ? `${base}/img/${encodeURIComponent(picture.name)}-share.jpg` : `${base}/share.jpg`, 'og:image:width': '1200', 'og:image:height': '630', 'og:locale': 'en_US',
      ...(entry?.type === 'post' && { 'article:published_time': entry.published_at?.toISOString(), 'article:modified_time': entry.updated_at?.toISOString() }),
    },
    names: {
      'twitter:card': 'summary_large_image', ...(titles.twitter && { 'twitter:site': titles.twitter }),
      ...(search.google && { 'google-site-verification': search.google }), ...(search.bing && { 'msvalidate.01': search.bing }),
      ...(search.yandex && { 'yandex-verification': search.yandex }), ...(search.pinterest && { 'p:domain_verify': search.pinterest }),
    },
    // "<" is escaped so that no text can close the script tag early.
    data: JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c'),
  };
}

const indexable = (e) => !e.seo.noindex && (!e.seo.canonical || e.seo.canonical === e.path);
export function sitemap(req) {
  const { search } = now().settings;
  const base = origin(req);
  const rows = ['page', 'project', 'post'].flatMap((type) => liveEntries(type)).filter(indexable).map((e) => {
    const names = [...new Set([e.image, ...(e.meta.images || [])].filter((n) => image(n)))].slice(0, 20);
    return { path: e.path, date: e.updated_at, images: names };
  });
  const posts = livePosts();
  if (posts.length) rows.push({ path: '/blog', date: posts[0].published_at, images: [] });
  if (search.sitemapTerms) for (const t of now().terms) {
    if (t.kind === 'tag' && !search.indexTags) continue;
    const inside = posts.filter((p) => p.terms.some((x) => x.id === t.id));
    if (inside.length) rows.push({ path: t.path, date: inside[0].published_at, images: [] });
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${rows.map((r) => `<url><loc>${escapeXml(base + r.path)}</loc><lastmod>${r.date.toISOString()}</lastmod>${r.images.map((n) => `<image:image><image:loc>${escapeXml(`${base}/img/${encodeURIComponent(n)}-${image(n).sizes.at(-1)}.webp`)}</image:loc></image:image>`).join('')}</url>`).join('\n')}\n</urlset>\n`;
}

const aiBots = ['GPTBot', 'ClaudeBot', 'Google-Extended', 'CCBot', 'Applebot-Extended', 'Bytespider', 'meta-externalagent', 'Amazonbot'];
export function robots(req) {
  const { search } = now().settings;
  // A hidden site stays open to crawlers: they have to read a page to see its noindex tag.
  return [
    'User-agent: *', 'Disallow: /admin', 'Disallow: /search', '',
    ...(search.blockAi ? [...aiBots.map((b) => `User-agent: ${b}`), 'Disallow: /', ''] : []),
    ...(search.robots ? [search.robots, ''] : []),
    ...(search.sitemap && !search.discourage ? [`Sitemap: ${origin(req)}/sitemap.xml`] : []), '',
  ].join('\n');
}

export function feed(req) {
  const { general, titles } = now().settings;
  const base = origin(req);
  const items = livePosts().slice(0, 20).map((p) => `<item><title>${escapeXml(p.title)}</title><link>${escapeXml(base + p.path)}</link><guid>${escapeXml(base + p.path)}</guid><pubDate>${p.published_at.toUTCString()}</pubDate><description>${escapeXml(descriptionOf(p))}</description></item>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${escapeXml(`${general.name} ${titles.blogTitle}`)}</title><link>${escapeXml(base)}/blog</link><atom:link href="${escapeXml(base)}/feed.xml" rel="self" type="application/rss+xml"/><description>${escapeXml(titles.blogDescription || general.tagline)}</description><language>${general.language}</language>\n${items.join('\n')}\n</channel></rss>\n`;
}

export function llms(req) {
  const { general } = now().settings;
  const base = origin(req);
  const part = (heading, list) => (list.length ? [`## ${heading}`, '', ...list.map((e) => `- [${e.title}](${base}${e.path}): ${descriptionOf(e)}`), ''] : []);
  const open = (type) => liveEntries(type).filter(indexable);
  return [`# ${general.name}`, '', ...(general.tagline ? [`> ${general.tagline}`, ''] : []), ...part('Pages', open('page')), ...part('Projects', open('project')), ...part('Posts', open('post').slice(0, 50))].join('\n');
}

const altOf = (name) => now().media.get(name)?.alt || '';
const words = (s) => (s || '').toLowerCase().trim();
export const sameKeyword = (keyword, id) => (words(keyword) ? now().entries.filter((e) => e.id !== id && e.status !== 'trash' && words(e.seo.keyword) === words(keyword)).map((e) => e.title) : []);
export function reviewOf(e) {
  let host = '';
  try { host = new URL(now().settings.general.url).host; } catch { /* no site address yet */ }
  return review(e, { settings: now().settings, homepage: now().homepage, altOf, host, usedBy: sameKeyword(e.seo.keyword, e.id) });
}

/** Links on live pages that lead nowhere. */
export function brokenLinks() {
  const { settings, paths, terms, redirects, media } = now();
  const live = ['page', 'project', 'post'].flatMap((type) => liveEntries(type));
  const anchors = new Map(live.map((e) => [e.rawPath, new Set(e.blocks.filter((b) => !b.hidden && b.anchor).map((b) => b.anchor))]));
  const files = new Set([...media.values()].map((m) => `/files/${m.file}`));
  const lists = new Set(['/blog', '/search', '/feed.xml', '/sitemap.xml', ...terms.map((t) => `/blog/${t.kind}/${t.slug}`)]);
  const problem = (url, from) => {
    let link = url;
    if (settings.general.url && link.startsWith(settings.general.url)) link = link.slice(settings.general.url.length) || '/';
    if (!/^[/#]/.test(link)) return '';
    const [address, anchor] = link.split('#');
    let path = address.split('?')[0] || from;
    try { path = decodeURIComponent(path); } catch { return 'The address is not valid.'; }
    path = path.replace(/(.)\/+$/, '$1');
    if (lists.has(path) || files.has(path) || redirects.has(path) || path.startsWith('/img/')) return '';
    const target = paths.get(path);
    if (!target) return 'No page has this address.';
    if (!isLive(target)) return `“${target.title}” is not published.`;
    return anchor && !anchors.get(path)?.has(anchor) ? `“${target.title}” has no section called ${anchor}.` : '';
  };
  const found = [];
  for (const e of live) for (const url of new Set(extract(e.blocks).links)) { const text = problem(url, e.rawPath); if (text) found.push({ id: e.id, title: e.title, url, text }); }
  for (const part of ['header', 'footer']) for (const i of settings.menus[part]) for (const x of [i, ...(i.children || [])]) { const text = x.url && problem(x.url, '/'); if (text) found.push({ id: 0, title: part === 'header' ? 'Main menu' : 'Footer menu', url: x.url, text }); }
  return found;
}
