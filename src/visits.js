// Counts page views without cookies or personal data: only a date, an address and a number.
import { query } from './db.js';

const bots = /bot|crawl|spider|slurp|preview|lighthouse|headless|curl|wget|python|monitor|facebookexternalhit/i;
const waiting = new Map();
let timer = null;

export const isPerson = (req) => !req.user && !bots.test(req.headers['user-agent'] || 'bot') && !/prefetch/.test(`${req.headers['sec-purpose'] || ''} ${req.headers.purpose || ''}`);

export function countVisit(req, path) {
  if (!isPerson(req)) return;
  const key = `${new Date().toISOString().slice(0, 10)} ${path.slice(0, 190)}`;
  waiting.set(key, (waiting.get(key) || 0) + 1);
  timer ||= setTimeout(saveVisits, 5000).unref();
}
export async function saveVisits() {
  timer = null;
  const rows = [...waiting].map(([key, hits]) => [key.slice(0, 10), key.slice(11), hits]);
  waiting.clear();
  if (rows.length) await query('INSERT INTO views (day, path, hits) VALUES ? ON DUPLICATE KEY UPDATE hits = hits + VALUES(hits)', [rows]).catch((err) => console.error(err.message));
}
