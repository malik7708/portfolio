// The site's three colors, set under Settings, Appearance. Every other tone on the site is
// mixed from them. Shared with the preview in the panel.
import { defaults } from './settings.js';

const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** The text color, or white where that would be hard to read. */
export const inkOn = (color, ink = defaults.appearance.ink) => (contrast(color, ink) >= contrast(color, '#ffffff') ? ink : '#ffffff');

export function themeCss({ paper, ink, accent, css }) {
  const start = defaults.appearance;
  const own = paper !== start.paper || ink !== start.ink || accent !== start.accent;
  return `${own ? `:root{--page:${paper};--text:${inkOn(paper, ink)};--accent:${accent};--on-accent:${inkOn(accent, ink)}}\n` : ''}${css}`;
}

/** Offered next to every color field. */
export const swatches = ['#0b3527', '#0f6f93', '#3a2a94', '#4a1f33', '#8e1423', '#b8440a', '#4c6b17', '#ffc629', '#bfe5cf', '#b9c7e8', '#000000', '#ffffff'];
