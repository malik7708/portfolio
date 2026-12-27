// Turns the colours chosen under Appearance into CSS. Shared with the live preview.
import { defaults } from './settings.js';

const keys = ['accent', 'paper', 'ink', 'accentDark', 'paperDark', 'inkDark'];
export function themeCss(a) {
  const mix = 'color-mix(in srgb, var(--ink)';
  const mode = (paper, ink, accent) => `--bg:${paper};--ink:${ink};--brick:${accent};--muted:${mix} 66%, var(--bg));--tile:${mix} 7%, var(--bg));--line:${mix} 22%, var(--bg));`;
  const changed = keys.some((key) => a[key] !== defaults.appearance[key]);
  return `${changed ? `:root{${mode(a.paper, a.ink, a.accent)}}:root[data-lights="off"]{${mode(a.paperDark, a.inkDark, a.accentDark)}}\n` : ''}${a.css}`;
}
const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
