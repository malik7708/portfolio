// Headlines are set in Anybody, a typeface whose letters can be crushed to half their
// width or stretched to one and a half times. This works out how wide each word has to be
// for every line to run from edge to edge, so the page arrives finished and nothing jumps.
import { readFile } from 'node:fs/promises';

const { steps, widths } = JSON.parse(await readFile(new URL('./type-widths.json', import.meta.url), 'utf8'));
const LEAST = steps[0], MOST = steps.at(-1), TRACKING = -0.012;

/** Length of a text in em at a given stretch (50 to 150). */
function length(text, stretch) {
  const at = (Math.min(MOST, Math.max(LEAST, stretch)) - LEAST) / (steps[1] - steps[0]), i = Math.min(Math.floor(at), steps.length - 2);
  let sum = 0;
  for (const c of text) { const w = widths[c] || widths.n; sum += (w[i] + (w[i + 1] - w[i]) * (at - i)) / 1000 + TRACKING; }
  return sum;
}
/** The stretch that makes a line `room` em long, and how much smaller it must be when even that is too long. */
function fitLine(text, room, most) {
  if (length(text, LEAST) >= room) return { stretch: LEAST, scale: room / length(text, LEAST) };
  if (length(text, most) <= room) return { stretch: most, scale: 1 };
  let low = LEAST, high = most;
  for (let n = 0; n < 14; n += 1) { const mid = (low + high) / 2; if (length(text, mid) < room) low = mid; else high = mid; }
  return { stretch: Math.round(low * 10) / 10, scale: 1 };
}
/** Breaks words into the lines that need the least crushing and stretching. */
function breakLines(words, room, most) {
  const best = [{ cost: 0, from: 0 }];
  for (let end = 1; end <= words.length; end += 1) {
    best[end] = { cost: Infinity, from: 0 };
    for (let from = Math.max(0, end - 9); from < end; from += 1) {
      const line = words.slice(from, end).join(' '), { stretch, scale } = fitLine(line, room, most);
      const short = 1 - length(line, stretch) / room;
      const cost = best[from].cost + 0.35 + ((stretch - 96) / 46) ** 2 + (scale < 1 ? 40 * (1 - scale) + 1 : 0) + (stretch === most ? short * 3 : 0);
      if (cost < best[end].cost) best[end] = { cost, from };
    }
  }
  const lines = [];
  for (let end = words.length; end > 0; end = best[end].from) lines.unshift(words.slice(best[end].from, end));
  return lines;
}

const escape = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cache = new Map();
/**
 * Markup for a headline. `wide` and `tall` say how many em fit on a line on a computer and on
 * a phone. Line breaks someone typed count on a computer; a phone always gets its own.
 */
export function fit(text, wide = 7, tall = 4, most = MOST) {
  const key = `${wide} ${tall} ${most} ${text}`;
  if (cache.has(key)) return cache.get(key);
  const typed = String(text ?? '').split('\n').map((l) => l.split(/\s+/).filter(Boolean)).filter((l) => l.length);
  const words = typed.flat();
  const places = (lines, room) => lines.flatMap((line) => { const f = fitLine(line.join(' '), room, most); return line.map((_, i) => ({ ...f, last: i === line.length - 1 })); });
  const a = places(typed.length > 1 ? typed : breakLines(words, wide, most), wide), b = places(breakLines(words, tall, most), tall);
  const html = words.map((word, i) => {
    const end = i === words.length - 1, style = [`--w:${a[i].stretch}%`, `--n:${b[i].stretch}%`];
    if (a[i].scale < 1) style.push(`--ws:${a[i].scale.toFixed(3)}`);
    if (b[i].scale < 1) style.push(`--ns:${b[i].scale.toFixed(3)}`);
    // The space belongs to the word, so it is crushed with it. A line's last space takes no room.
    return `<span style="${style.join(';')}">${escape(word)}</span>${end ? '' : `<i${a[i].last ? ' data-w' : ''}${b[i].last ? ' data-n' : ''} style="${style.join(';')}"> </i>`}`;
  }).join('');
  if (cache.size > 500) cache.clear();
  cache.set(key, html);
  return html;
}
