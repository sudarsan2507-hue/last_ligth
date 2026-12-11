// Copies only the files the game needs into _site/ for GitHub Pages.
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';

const out = '_site';
const files = ['index.html', 'game.js', '404.html', 'favicon.svg', 'robots.txt', '.nojekyll'];

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
cpSync('tex', `${out}/tex`, { recursive: true });
cpSync('models', `${out}/models`, { recursive: true, filter: (f) => !/\.(png|blend\d?)$/.test(f) });
for (const f of files) {
  if (!existsSync(f)) throw new Error(`Missing ${f}`);
  cpSync(f, `${out}/${f}`);
}
console.log(`Built ${files.length} files into ${out}/`);
