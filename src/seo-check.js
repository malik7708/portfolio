// The live SEO and readability checks. The editor runs them while you type and the
// server runs the same ones for the SEO overview, so both always agree.
import { eachField } from './blocks.js';

export const fillTitle = (template, values) => template.replace(/%(\w+)%/g, (_, key) => values[key] ?? '').replace(/\s+/g, ' ').trim().replace(/^[|–:,-]\s|\s[|–:,-]$/g, '').trim();

const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const strip = (html) => decode(html.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

/** Pulls the readable text, headings, links and pictures out of a list of blocks. */
export function extract(blocks, altOf = () => '') {
  const out = { paragraphs: [], headings: [], links: [], images: [], flow: [] };
  const paragraph = (text) => { if (text) { out.paragraphs.push(text); out.flow.push({ text }); } };
  const heading = (level, text) => { if (text) { out.headings.push({ level, text }); out.flow.push({ heading: text }); } };
  for (const block of blocks) {
    if (block.hidden) continue;
    eachField(block, (field, data) => {
      const value = data[field.name];
      if (!value || (Array.isArray(value) && field.type === 'list')) return;
      if (field.type === 'rich' || field.html) {
        for (const m of value.matchAll(/<(h[1-6]|p|li|blockquote|pre|td|th|figcaption|div)\b[^>]*>([\s\S]*?)<\/\1>|<img\b[^>]*>/g)) {
          if (!m[1]) out.images.push(m[0].match(/alt="([^"]*)"/)?.[1] || altOf(m[0].match(/data-name="([^"]*)"/)?.[1]));
          else if (/^h/.test(m[1])) heading(Number(m[1][1]), strip(m[2]));
          else if (!/<(p|li|div)\b/.test(m[2])) paragraph(strip(m[2]));
          else for (const inner of m[2].matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)) paragraph(strip(inner[1]));
        }
        for (const m of value.matchAll(/<a\b[^>]*href="([^"]*)"/g)) out.links.push(decode(m[1]));
      } else if (field.type === 'link') out.links.push(value);
      else if (field.type === 'image') out.images.push(altOf(value));
      else if (field.type === 'images') out.images.push(...value.map(altOf));
      else if (field.type === 'text' && field.inline) {
        if (field.name === 'title' && (block.type === 'hero' || block.type === 'banner')) heading(1, value);
        else if (['title', 'heading', 'q', 'label'].includes(field.name) && block.type !== 'buttons') heading(data === block.data ? 2 : 3, value);
        else if (field.long || field.name === 'caption') paragraph(value);
      }
    });
  }
  return out;
}

const wordsOf = (text) => text.toLowerCase().match(/[\p{L}\p{M}\p{N}’'-]+/gu) || [];
const sentencesOf = (text) => text.split(/(?<=[.!?۔؟])\s+/).filter((s) => wordsOf(s).length > 1);
const isLatin = (text) => (text.match(/[a-z]/gi) || []).length > text.length * 0.4;
const joins = /\b(also|although|and yet|another|as a result|because|before|besides|but|consequently|despite|even though|finally|first|for example|for instance|furthermore|however|if|in addition|in fact|in other words|in short|instead|later|likewise|meanwhile|moreover|most importantly|next|nevertheless|once|or else|otherwise|rather|second|similarly|since|so|so that|still|that is why|then|therefore|though|thus|to begin with|unless|until|when|whereas|while|yet)\b/i;
const syllables = (word) => Math.max(1, (word.replace(/e$/, '').match(/[aeiouy]+/g) || []).length);

const total = (checks) => (checks.length ? Math.round((checks.reduce((sum, c) => sum + { good: 9, ok: 6, bad: 2 }[c.level], 0) / (checks.length * 9)) * 100) : 0);
export const grade = (score) => (score >= 75 ? 'good' : score >= 50 ? 'ok' : 'bad');

/**
 * page: { type, title, slug, seoTitle, description, keyword, noindex, isHome, extraText, content (from extract) }
 * more: { host, usedBy (titles of other pages with the same keyword), titleWidth (pixels) }
 */
export function check(page, { host = '', usedBy = [], titleWidth } = {}) {
  const seo = [], read = [];
  const say = (list, id, level, text) => list.push({ id, level, text });
  const c = page.content;
  const texts = [...(page.extraText ? [page.extraText] : []), ...c.paragraphs];
  const all = [...texts, ...c.headings.map((h) => h.text)].join(' ');
  const words = wordsOf(all);
  const keyword = wordsOf(page.keyword || '');
  const has = (text) => { const list = new Set(wordsOf(text)); return keyword.every((w) => list.has(w)); };

  if (page.noindex) say(seo, 'noindex', 'ok', 'This page asks search engines to stay away. Change that under Advanced if you want it found.');
  if (!keyword.length) say(seo, 'keyword', 'bad', 'Add a focus keyword: the words people would type to find this page.');
  else {
    if (keyword.length > 5) say(seo, 'keyword-length', 'ok', 'The focus keyword is long. Two to four words work best.');
    const spot = page.seoTitle.toLowerCase().indexOf(page.keyword.toLowerCase());
    if (spot >= 0 && spot < page.seoTitle.length / 3) say(seo, 'title-keyword', 'good', 'The title starts with the keyword.');
    else if (has(page.seoTitle)) say(seo, 'title-keyword', 'ok', 'The title has the keyword. Moving it nearer the start helps.');
    else say(seo, 'title-keyword', 'bad', 'The title does not have the keyword.');
    if (page.description) say(seo, 'desc-keyword', has(page.description) ? 'good' : 'bad', has(page.description) ? 'The description has the keyword.' : 'The description does not have the keyword.');
    if (!page.isHome) { const ok = has(page.slug.replace(/-/g, ' ')); say(seo, 'slug-keyword', ok ? 'good' : 'ok', ok ? 'The address has the keyword.' : 'The address does not have the keyword.'); }
    const opening = has(texts.slice(0, 2).join(' '));
    say(seo, 'intro-keyword', opening ? 'good' : 'bad', opening ? 'The opening mentions the keyword.' : 'Mention the keyword in the first paragraph.');
    const phrase = keyword.join(' ');
    const count = words.length ? ` ${words.join(' ')} `.split(` ${phrase} `).length - 1 : 0;
    const share = words.length ? (count * keyword.length * 100) / words.length : 0;
    if (!count) say(seo, 'density', 'bad', 'The exact keyword is not in the text yet.');
    else if (share > 4 && count > 3) say(seo, 'density', 'bad', `The keyword appears ${count} times, which reads like spam. Use it less.`);
    else say(seo, 'density', 'good', `The keyword appears ${count} ${count === 1 ? 'time' : 'times'}.`);
    const subheads = c.headings.filter((h) => h.level > 1);
    if (subheads.length) { const ok = subheads.some((h) => has(h.text)); say(seo, 'heading-keyword', ok ? 'good' : 'ok', ok ? 'A subheading has the keyword.' : 'No subheading has the keyword.'); }
    if (usedBy.length) say(seo, 'keyword-used', 'bad', `“${usedBy[0]}” already uses this keyword. Two pages would compete with each other.`);
    else say(seo, 'keyword-used', 'good', 'No other page uses this keyword.');
  }
  const width = titleWidth ?? page.seoTitle.length * 9.2;
  if (width > 580) say(seo, 'title-width', 'ok', 'The title is too long, so Google will cut it off.');
  else if (width < 200) say(seo, 'title-width', 'ok', 'The title is short. There is room for more detail.');
  else say(seo, 'title-width', 'good', 'The title is a good length.');
  const d = page.description.length;
  if (!d) say(seo, 'desc-length', 'bad', 'Write a description. Until then Google gets the summary or the opening lines.');
  else if (d < 110) say(seo, 'desc-length', 'ok', `The description has ${d} characters. Aim for 110 to 160.`);
  else if (d > 160) say(seo, 'desc-length', 'ok', `The description has ${d} characters. Google cuts it off after about 160.`);
  else say(seo, 'desc-length', 'good', 'The description is a good length.');
  const enough = page.type === 'post' ? 300 : 120;
  say(seo, 'length', words.length >= enough ? 'good' : words.length >= enough / 2 ? 'ok' : 'bad', `The text has ${words.length} words.${words.length < enough ? ` Aim for at least ${enough}.` : ''}`);
  const outside = c.links.filter((l) => /^https?:/.test(l) && !(host && l.includes(`//${host}`)));
  const inside = c.links.filter((l) => /^\/(?!\/)/.test(l) || (host && l.includes(`//${host}`)));
  say(seo, 'inside-links', inside.length ? 'good' : 'ok', inside.length ? `Links to your own pages: ${inside.length}.` : 'Link to another page on your site.');
  if (page.type === 'post') say(seo, 'outside-links', outside.length ? 'good' : 'ok', outside.length ? `Links to other sites: ${outside.length}.` : 'Link to a useful source on another site.');
  if (c.images.length) {
    const without = c.images.filter((alt) => !alt).length;
    say(seo, 'alt', without ? 'bad' : 'good', without ? `${without} of ${c.images.length} pictures have no description. Add alt text in Media.` : 'Every picture has a description.');
  } else if (page.type === 'post') say(seo, 'images', 'ok', 'Add a picture.');
  if (c.headings.filter((h) => h.level === 1).length > (page.type === 'page' ? 1 : 0)) say(seo, 'h1', 'bad', 'There is more than one main title. Keep one Page heading or Brick wall section.');

  const sentences = texts.flatMap(sentencesOf);
  if (words.length >= 30 && sentences.length) {
    const long = sentences.filter((s) => wordsOf(s).length > 20).length / sentences.length;
    say(read, 'sentences', long <= 0.25 ? 'good' : long <= 0.35 ? 'ok' : 'bad', long <= 0.25 ? 'Most sentences are short enough.' : `${Math.round(long * 100)}% of sentences have more than 20 words. Split some of them.`);
    const longest = Math.max(...texts.map((t) => wordsOf(t).length));
    say(read, 'paragraphs', longest <= 120 ? 'good' : longest <= 180 ? 'ok' : 'bad', longest <= 120 ? 'Paragraphs are short.' : `One paragraph has ${longest} words. Break it up.`);
    let run = 0, longestRun = 0;
    for (const part of c.flow) { run = part.heading ? 0 : run + wordsOf(part.text).length; longestRun = Math.max(longestRun, run); }
    say(read, 'subheadings', longestRun <= 300 ? 'good' : 'bad', longestRun <= 300 ? 'Subheadings break up the text well.' : `${longestRun} words run on without a subheading.`);
    let same = 1, most = 1;
    for (let i = 1; i < sentences.length; i += 1) { same = wordsOf(sentences[i])[0] === wordsOf(sentences[i - 1])[0] ? same + 1 : 1; most = Math.max(most, same); }
    say(read, 'starts', most < 3 ? 'good' : 'bad', most < 3 ? 'Sentences start in different ways.' : `${most} sentences in a row start with the same word.`);
    if (isLatin(all)) {
      const joined = sentences.filter((s) => joins.test(s)).length / sentences.length;
      if (words.length >= 150) say(read, 'joins', joined >= 0.25 ? 'good' : joined >= 0.15 ? 'ok' : 'bad', joined >= 0.25 ? 'Linking words connect the sentences.' : 'Use more linking words, such as “because”, “however” and “then”.');
      const plainWords = sentences.flatMap(wordsOf);
      const ease = Math.round(206.835 - 1.015 * (plainWords.length / sentences.length) - 84.6 * (plainWords.reduce((n, w) => n + syllables(w), 0) / plainWords.length));
      say(read, 'ease', ease >= 55 ? 'good' : ease >= 40 ? 'ok' : 'bad', `Reading ease is ${Math.max(0, Math.min(100, ease))} out of 100.${ease < 55 ? ' Shorter words and sentences raise it.' : ''}`);
    }
  } else say(read, 'none', 'ok', 'Write a few sentences to see how easy they are to read.');
  const order = { bad: 0, ok: 1, good: 2 };
  for (const list of [seo, read]) list.sort((a, b) => order[a.level] - order[b.level]);
  return { seo, read, words: words.length, score: total(seo), readScore: total(read) };
}

const cut = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…`);

export function seoTitle(e, settings, homepage) {
  const { general, titles } = settings;
  const template = e.seo.title || (e.id && e.id === homepage ? '%site% %sep% %tagline%' : titles[e.type]);
  return fillTitle(template, { title: e.title, site: general.name, tagline: general.tagline, sep: titles.separator, category: (e.type === 'project' ? e.meta.category : e.terms?.find((t) => t.kind === 'category')?.name) || '' });
}
export const seoDescription = (e) => e.seo.description || cut((e.excerpt || extract(e.blocks).paragraphs.join(' ')).replace(/\s+/g, ' ').trim(), 158);

/** Runs every check on one page, post or project. */
export function review(e, { settings, homepage, altOf, host, usedBy, measure }) {
  const content = extract(e.blocks, altOf);
  if (e.type === 'project') content.images.push(...(e.meta.images || []).map(altOf));
  else if (e.image) content.images.push(altOf(e.image));
  const title = seoTitle(e, settings, homepage);
  return check({
    type: e.type, title: e.title, slug: e.slug, seoTitle: title, description: e.seo.description || '', keyword: e.seo.keyword || '', noindex: e.seo.noindex,
    isHome: Boolean(e.id) && e.id === homepage, extraText: [e.type === 'project' ? e.excerpt : '', ...(e.meta.features || [])].filter(Boolean).join('. '), content,
  }, { host, usedBy, titleWidth: measure?.(title) });
}
