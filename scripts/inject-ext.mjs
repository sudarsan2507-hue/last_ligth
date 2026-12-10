// Injects the readable extension modules in src/ext/*.js into game.js.
// They run inside the bundle's module scope, so they can use its (minified) names.
// Run: node scripts/inject-ext.mjs   (idempotent)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const dir = new URL('../src/ext/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.js')).sort();
const body = files.map((f) => `// ---- src/ext/${f} ----\n` + readFileSync(new URL(f, dir), 'utf8')).join('\n');
const path = new URL('../game.js', import.meta.url);
const js = readFileSync(path, 'utf8');
const A = '/*LL-EXT-START*/', B = '/*LL-EXT-END*/';
const i = js.indexOf(A), j = js.indexOf(B);
if (i < 0 || j < 0) throw new Error('markers missing in game.js');
writeFileSync(path, js.slice(0, i + A.length) + '\n' + body + '\n' + js.slice(j));
console.log(`Injected ${files.length} ext files`);
