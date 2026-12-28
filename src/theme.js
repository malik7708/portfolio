// Page colors. Each page, project and panel can have its own; the text on it turns black or
// white, whichever reads better. Shared with the live preview in the panel.
import { defaults } from './settings.js';

const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const inkOn = (color, ink = '#000000') => (contrast(color, ink) >= contrast(color, '#ffffff') ? ink : '#ffffff');
/** The two CSS values everything on a colored surface is made from. */
export const tone = (color, ink) => (color ? `--bg:${color};--ink:${inkOn(color, ink)}` : '');

export function themeCss(a) {
  const { paper, ink } = defaults.appearance;
  return `${a.paper !== paper || a.ink !== ink ? `:root{--bg:${a.paper};--ink:${inkOn(a.paper, a.ink)}}\n` : ''}${a.css}`;
}

/** Offered next to every color field. */
export const swatches = ['#ffc21a', '#1b46f5', '#ff4a22', '#1fc16b', '#ffb1cf', '#16c2e8', '#6a4bd8', '#000000', '#ffffff'];
