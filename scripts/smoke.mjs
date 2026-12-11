// Serves the built site, opens it in headless Chromium and checks the game boots.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { createRequire } from 'node:module';

// Works with a local install or a globally installed Playwright.
const { chromium } = createRequire(import.meta.url)('playwright');

const root = process.argv[2] || '_site';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.txt': 'text/plain' };

const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  const file = join(root, path === '/' ? 'index.html' : path);
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
}).listen(0);
const port = server.address().port;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(`http://localhost:${port}/`);
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 60000 });
const label = await page.textContent('#play');

// the Blender-made guns and hands stream in and replace the fallback models
await page.waitForFunction(() => { const r = window.__game.vm.rigs; return r.ar && r.ar.gun.glb && r.sniper && r.sniper.gun.glb; }, null, { timeout: 60000 })
  .catch(() => errors.push('Blender gun models did not load'));

// Lumen Rush: start a match, run a few seconds of play and check the bots are flying
await page.evaluate(() => { window.__freeze = true; });
await page.click('#lrPlay');
const rush = await page.evaluate(() => { const G = window.__game; G.step(90, 1 / 30); return { mode: G.S.mode, bots: G.rush.bots.filter((b) => b.alive).length }; });
if (rush.mode !== 'play' || rush.bots < 1) errors.push('Lumen Rush did not start: ' + JSON.stringify(rush));

await browser.close();
server.close();

if (errors.length) {
  console.error('Page errors:\n' + errors.join('\n'));
  process.exit(1);
}
console.log(`Game loaded with the Blender guns, play button says "${label.trim()}", Lumen Rush ran with ${rush.bots} bots`);
