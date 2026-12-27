import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
export const options = {
  absWorkingDir: root,
  // site: visitors. admin: the panel. editor and canvas: the page editor and the page inside it.
  entryPoints: { site: 'assets/js/main.js', style: 'assets/css/site.css', admin: 'assets/admin/admin.js', editor: 'assets/admin/editor.js', canvas: 'assets/admin/canvas.js', panel: 'assets/admin/admin.css', studio: 'assets/admin/editor.css', paper: 'assets/admin/canvas.css' },
  outdir: 'public/build',
  bundle: true,
  minify: true,
  format: 'esm',
  splitting: true,
  chunkNames: '[name]-[hash]',
  assetNames: '[name]',
  target: ['es2022', 'safari16'],
  loader: { '.woff2': 'file' },
  logLevel: 'warning',
};

/** Collects the icons named in the code into one small file. */
async function icons() {
  const names = new Set((await readFile(new URL('../assets/admin/icons.txt', import.meta.url), 'utf8')).split(/\s+/).filter(Boolean));
  const { blocks } = await import('../src/blocks.js');
  for (const b of Object.values(blocks)) names.add(b.icon);
  const symbols = await Promise.all([...names].map(async (name) => {
    const svg = await readFile(new URL(`../node_modules/lucide-static/icons/${name}.svg`, import.meta.url), 'utf8');
    return `<symbol id="${name}" viewBox="0 0 24 24">${svg.replace(/<!--[\s\S]*?-->|<\/?svg[^>]*>/g, '').trim()}</symbol>`;
  }));
  await mkdir(new URL('../public/build/', import.meta.url), { recursive: true });
  await writeFile(new URL('../public/build/icons.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg">${symbols.join('')}</svg>`);
}

/** Used by `npm run dev`: rebuilds whenever a file in assets/ changes. */
export async function watch() {
  await icons();
  const context = await esbuild.context({ ...options, minify: false });
  await context.rebuild();
  await context.watch();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await rm(new URL('../public/build', import.meta.url), { recursive: true, force: true });
  await icons();
  await esbuild.build(options);
  console.log('Styles and scripts built into public/build.');
}
