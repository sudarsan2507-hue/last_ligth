# Game extensions

`game.js` is a minified three.js bundle. New gameplay lives here as readable files that
`node scripts/inject-ext.mjs` copies into `game.js` between `/*LL-EXT-START*/` and `/*LL-EXT-END*/`.
They run in the bundle's module scope, so they use its short names (A = game state, Z = player,
fn = held keys, je = config, Dr = world octree, Dn = world, jt = scene, Me = camera, yn = drones).

Hooks patched into the bundle: `GM` (input) calls `llMove`, `VM` (physics) calls `llPhys`.
Edit files here, run the inject script, then commit both.
