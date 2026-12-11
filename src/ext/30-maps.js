// Original maps for Survival, built inside the forest clearing (trees stop at 30 m).
// Ruined Outpost is the bundle's own map. The others swap in new collision geometry,
// move the lamps and pickups, and change how waves play.
// Dn.colliders = collision group, Dr = octree rebuilt from it, Dl = pickups, It = terrain height.

const LLMAP_KEY = 'lastlight_map';
const LLMAPS = {
  outpost: { name: 'Ruined Outpost', desc: 'Storm-soaked forest clearing. Rain, lightning, crates and broken walls' },
  ridge: { name: 'Relay Yard', desc: 'Smoggy industrial yard round a three-level radio tower. Height wins, but the top is exposed' },
  sawmill: { name: 'Frozen Sawmill', desc: 'Snowbound log lanes, open sheds and a walkable roof. Kamikazes love it' },
  quarry: { name: 'Oasis Quarry', desc: 'Desert rock ring around a flooded pit. Water slows you; ledges are gold' },
};
const LLM_STATE = { id: 'outpost', stash: null, group: null, vis: null, lamps: [], pickupHome: null, spawn: [0, 22], water: null };
// builders by map id; other ext files can register more (hidden maps stay out of the picker)
const LLMAP_BUILD = {};

// collect the outpost's lamps (light + glow sprite) once
for (const o of jt.children) {
  if (o.isPointLight && o.distance === 22) {
    const glow = jt.children.find((s) => s.isSprite && s.position.distanceTo(o.position) < 0.01);
    LLM_STATE.lamps.push({ light: o, glow, home: o.position.clone() });
  }
}
LLM_STATE.pickupHome = Dl.map((p) => [p.g.position.x, p.g.position.z]);

const llMat = {
  metal: new ot({ color: 0x5b6068, metalness: 0.7, roughness: 0.45 }),
  rust: new ot({ color: 0x7a4a32, metalness: 0.5, roughness: 0.7 }),
  wood: new ot({ color: 0x8a6440, roughness: 0.9 }),
  plank: new ot({ color: 0x6e5034, roughness: 0.95 }),
  log: new ot({ color: 0x6b4a2e, roughness: 1 }),
  rock: new ot({ color: 0x6d6a66, roughness: 0.95, flatShading: true }),
  rockDark: new ot({ color: 0x4f4c49, roughness: 1, flatShading: true }),
  concrete: new ot({ color: 0x8c8a84, roughness: 0.9 }),
  containerA: new ot({ color: 0x8f3b2c, metalness: 0.4, roughness: 0.6 }),
  containerB: new ot({ color: 0x2f5d6e, metalness: 0.4, roughness: 0.6 }),
  sand: new ot({ color: 0x8b7d5c, roughness: 1 }),
  water: new ot({ color: 0x1d3a44, metalness: 0.2, roughness: 0.08, transparent: true, opacity: 0.78 }),
};

function llBox(g, w, h, d, x, y, z, mat, ry = 0, rx = 0, rz = 0, ground = true) {
  const m = new Ne(new Ke(w, h, d), mat);
  m.position.set(x, (ground ? It(x, z) : 0) + y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}
function llCyl(g, r, len, x, y, z, mat, ry = 0, lying = true) {
  const m = new Ne(new Xt(r, r, len, 12), mat);
  m.position.set(x, It(x, z) + y, z);
  if (lying) m.rotation.set(0, ry, Math.PI / 2);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}
// a ramp from (x0,z0) at height h0 to (x1,z1) at height h1 (heights above terrain at x0,z0)
function llRamp(g, x0, z0, h0, x1, z1, h1, w, mat) {
  const base = It(x0, z0);
  const dx = x1 - x0, dz = z1 - z0, run = Math.hypot(dx, dz), rise = h1 - h0;
  const len = Math.hypot(run, rise);
  const m = new Ne(new Ke(w, 0.25, len), mat);
  m.position.set((x0 + x1) / 2, base + (h0 + h1) / 2, (z0 + z1) / 2);
  m.rotation.order = 'YXZ';
  m.rotation.y = Math.atan2(dx, dz);
  m.rotation.x = -Math.atan2(rise, run);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}

function llRampAbs(g, x0, y0, z0, x1, y1, z1, w, mat) {
  const dx = x1 - x0, dz = z1 - z0, run = Math.hypot(dx, dz), rise = y1 - y0;
  const m = new Ne(new Ke(w, 0.25, Math.hypot(run, rise)), mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  m.rotation.order = 'YXZ';
  m.rotation.y = Math.atan2(dx, dz);
  m.rotation.x = -Math.atan2(rise, run);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}

function llBuildRidge(g) {
  const L = llMat;
  const b = It(0, 0);
  const slab = (w, d, x, y, z, mat) => { const m = new Ne(new Ke(w, 0.3, d), mat); m.position.set(x, b + y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const post = (x, z, h) => { const m = new Ne(new Ke(0.35, h, 0.35), L.metal); m.position.set(x, b + h / 2, z); m.castShadow = true; g.add(m); };
  // level 1 (3.2 m), level 2 (6.4 m) over the west half, level 3 (9.6 m) over the east half
  slab(10, 10, 0, 3.2, 0, L.rust);
  slab(5, 5, -2.5, 6.4, -2.5, L.rust);
  slab(3.6, 3.6, 1.8, 9.6, -3.2, L.metal);
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) post(x, z, 3.2);
  for (const [x, z] of [[-5, -5], [0, -5], [-5, 0], [0, 0]]) post(x, z, 6.4);
  for (const [x, z] of [[3.6, -5], [3.6, -1.4]]) post(x, z, 9.6);
  // low parapet on the top
  for (const [w, d, x, z] of [[3.6, 0.15, 1.8, -5], [0.15, 3.6, 3.6, -3.2]]) { const m = new Ne(new Ke(w, 0.7, d), L.metal); m.position.set(x, b + 10.1, z); g.add(m); }
  const mast = new Ne(new Xt(0.12, 0.2, 9, 8), L.metal); mast.position.set(2.6, b + 14.2, -4.2); g.add(mast);
  // ground -> level 1 ramp from the south
  llRampAbs(g, 0, It(0, 16), 16, 0, b + 3.35, 5, 2.6, L.plank);
  // mantle steps: level 1 -> level 2, level 2 -> level 3
  const step = (x, y, z) => { const m = new Ne(new Ke(1.4, 1.6, 1.4), L.metal); m.position.set(x, b + y + 0.8, z); m.castShadow = m.receiveShadow = true; g.add(m); };
  step(0.9, 3.35, -1.2);
  step(-0.9, 6.55, -3.4);
  // containers around the yard, with crate steps to climb them
  const cont = [[-16, -6, 0.2, L.containerA], [14, -12, 1.3, L.containerB], [-12, 14, -0.6, L.containerB], [17, 9, 0.9, L.containerA], [-22, -16, 1.8, L.containerA]];
  for (const [x, z, r, m] of cont) {
    llBox(g, 2.4, 2.6, 6, x, 1.3, z, m, r);
    llBox(g, 1.3, 1.3, 1.3, x + Math.cos(r) * 1.9, 0.65, z - Math.sin(r) * 1.9, L.wood, r);
  }
  llBox(g, 2.4, 2.6, 6, 14, 3.9, -12, L.containerA, 1.3); // stacked
  // sandbag rings
  for (const [cx, cz] of [[-8, 22], [22, -2], [-24, 4]]) {
    for (let a = 0; a < 5; a++) {
      const ang = a * 0.6 - 1.2;
      llBox(g, 1.6, 0.9, 0.7, cx + Math.cos(ang) * 2.2, 0.45, cz + Math.sin(ang) * 2.2, L.sand, -ang + Math.PI / 2);
    }
  }
  return { spawn: [0, 24], lamps: [[-9, 9], [9, -9], [0, 18]], pickups: [[-6, 8], [10, 16], [-18, -10], [6, -2], [-14, 6], [20, -14]], bounds: 120 };
}

function llBuildSawmill(g) {
  const L = llMat;
  // two open sheds with walkable roofs
  const shed = (cx, cz, ry) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    const P = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
    for (const [lx, lz] of [[-7, -3.5], [0, -3.5], [7, -3.5], [-7, 3.5], [0, 3.5], [7, 3.5]]) {
      const [x, z] = P(lx, lz); llBox(g, 0.35, 4.4, 0.35, x, 2.2, z, L.wood, ry);
    }
    const [rx, rz] = P(0, 0);
    const roof = llBox(g, 15, 0.3, 8, rx, 4.5, rz, L.plank, ry);
    const [wx, wz] = P(0, -3.6); llBox(g, 14, 2.2, 0.3, wx, 1.1, wz, L.plank, ry); // half wall
    return roof;
  };
  shed(-9, -8, 0.15);
  shed(10, 9, 0.15 + Math.PI / 2);
  // conveyor ramp up to the first roof
  llRamp(g, -9 + 9 * Math.cos(0.15), -8 + 12, 0.05, -9 + 3, -8 + 3.2, 4.6, 1.8, L.metal);
  // log stacks forming lanes
  const logs = [[-2, 6, 0.2], [4, -6, 0.2], [-16, 8, 1.4], [16, -8, 1.4], [0, -18, 0.1], [-4, 18, 0.1], [20, 18, 0.8]];
  for (const [x, z, r] of logs) {
    for (let i = 0; i < 3; i++) llCyl(g, 0.45, 7, x + Math.sin(r) * 0, 0.45, z + (i - 1) * 0.92, L.log, r);
    for (let i = 0; i < 2; i++) llCyl(g, 0.45, 7, x, 1.25, z + (i - 0.5) * 0.92, L.log, r);
    llCyl(g, 0.45, 7, x, 2.05, z, L.log, r);
  }
  // saw house: closed walls with two doorways
  const hx = 18, hz = -18;
  llBox(g, 8, 3.4, 0.4, hx, 1.7, hz - 4, L.plank);
  llBox(g, 3, 3.4, 0.4, hx - 2.5, 1.7, hz + 4, L.plank);
  llBox(g, 3, 3.4, 0.4, hx + 2.5, 1.7, hz + 4, L.plank);
  llBox(g, 0.4, 3.4, 8, hx - 4, 1.7, hz, L.plank);
  llBox(g, 0.4, 3.4, 3, hx + 4, 1.7, hz - 2.5, L.plank);
  llBox(g, 8.4, 0.3, 8.4, hx, 3.55, hz, L.plank);
  llBox(g, 3, 1.1, 1.2, hx, 0.55, hz, L.metal); // saw bench
  // crates as mantle steps
  for (const [x, z] of [[-3, -12], [7, 2], [-12, 2], [12, -2]]) llBox(g, 1.3, 1.3, 1.3, x, 0.65, z, L.wood, x * 0.3);
  return { spawn: [0, 24], lamps: [[-9, -2], [10, 3], [0, -12]], pickups: [[3, 2], [-14, 14], [14, -10], [-20, -8], [8, 20], [18, -18]], bounds: 115, extra: 'kamikaze' };
}

function llBuildQuarry(g) {
  const L = llMat;
  // ring of tall rock blocks with four gaps
  const R = 22;
  for (let a = 0; a < 28; a++) {
    const ang = (a / 28) * Math.PI * 2;
    if (a % 7 === 0) continue; // gap
    const x = Math.cos(ang) * R, z = Math.sin(ang) * R;
    const h = 4 + ((a * 37) % 5) * 0.8;
    llBox(g, 4.6, h, 3.2, x, h / 2 - 0.3, z, a % 2 ? L.rock : L.rockDark, -ang + 0.2 * Math.sin(a * 3), 0.05 * Math.sin(a), 0.06 * Math.cos(a));
  }
  // inner terraces: 1.2 m steps up to ledges at 2.4 m on two sides
  for (const side of [0, Math.PI]) {
    for (let k = 0; k < 2; k++) {
      const r = 17 - k * 2.4;
      for (let i = -2; i <= 2; i++) {
        const ang = side + i * 0.2;
        llBox(g, 3, 1.2 * (k + 1), 2.6, Math.cos(ang) * r, 0.6 * (k + 1), Math.sin(ang) * r, L.rock, -ang);
      }
    }
  }
  // boulders as cover in the pit
  for (const [x, z, s] of [[-6, 3, 1.6], [5, -5, 1.4], [2, 7, 1.2], [-4, -8, 1.8], [9, 4, 1.1]]) {
    llBox(g, s * 1.6, s * 1.2, s * 1.3, x, s * 0.5, z, L.rockDark, x + z, 0.2, 0.15);
  }
  // crane wreck as a high perch
  llBox(g, 1, 7, 1, 13, 3.5, 0, L.rust);
  llBox(g, 9, 0.6, 1.2, 9.5, 7.2, 0, L.rust, 0, 0, 0.12);
  llBox(g, 2.2, 0.3, 2.2, 13, 7.0, 0, L.metal);
  for (let i = 0; i < 4; i++) llBox(g, 1.4, 0.25, 1.4, 14.6, 1.5 + i * 1.5, i % 2 ? 1.2 : -1.2, L.metal); // climbable plates
  // water: a visual plane; movement inside is slowed in llMove via LLM_STATE.water
  const w = new Ne(new ia(9.5, 40), L.water);
  w.rotation.x = -Math.PI / 2;
  w.position.set(0, It(0, 0) + 0.35, 0);
  w.receiveShadow = true;
  w.userData.noCollide = true;
  g.add(w);
  return { spawn: [0, 30], lamps: [[-10, 12], [12, -10], [0, -16]], pickups: [[-4, 12], [-13, -4], [15, 6], [-7, -15], [5, -12], [-15, 8]], bounds: 110, extra: 'heavy', water: 9.5 };
}

Object.assign(LLMAP_BUILD, { ridge: llBuildRidge, sawmill: llBuildSawmill, quarry: llBuildQuarry });

function llSetMap(id) {
  if (!LLMAPS[id]) id = 'outpost';
  const S = LLM_STATE;
  const col = Dn.colliders;
  if (S.water) { jt.remove(S.water.mesh); }
  if (S.vis) { jt.remove(S.vis); S.vis = null; }
  // put the outpost back first
  if (S.group) { col.remove(S.group); S.group = null; }
  if (S.stash) { while (S.stash.children.length) col.add(S.stash.children[0]); S.stash = null; }
  S.water = null;
  let cfg = { spawn: [0, 22], lamps: S.lamps.map((l) => [l.home.x, l.home.z]), pickups: S.pickupHome, bounds: 150 };
  if (id !== 'outpost') {
    S.stash = new cn();
    while (col.children.length) S.stash.add(col.children[0]);
    const g = new cn();
    cfg = LLMAP_BUILD[id](g);
    // the water plane must not collide; keep it outside the collision group
    const water = cfg.water ? g.children.find((c) => c.userData.noCollide) : null;
    if (water) { g.remove(water); S.water = { mesh: water, r: cfg.water }; }
    // other visual-only pieces (glow strips, beacons) go in their own group
    const vis = g.children.filter((c) => c.userData.noCollide);
    if (vis.length) { S.vis = new cn(); vis.forEach((c) => S.vis.add(c)); jt.add(S.vis); }
    col.add(g);
    S.group = g;
  }
  llPlaceGenerator(id, col);
  // rebuild collision
  Dr = new Go();
  Dr.fromGraphNode(col);
  if (S.water) jt.add(S.water.mesh);
  // lamps and pickups
  S.lamps.forEach((l, i) => {
    const [x, z] = cfg.lamps[i % cfg.lamps.length];
    const y = It(x, z) + 4.9;
    l.light.position.set(x, y, z + 0.4);
    if (l.glow) l.glow.position.copy(l.light.position);
  });
  Dl.forEach((p, i) => {
    const [x, z, h] = cfg.pickups[i % cfg.pickups.length];
    p.g.position.set(x, (h != null ? It(0, 0) + h : It(x, z)) + 0.6, z);
    p.base = p.g.position.y;
  });
  if (id !== 'outpost') for (const [x, z] of cfg.lamps) {
    const pole = new Ne(new Xt(0.08, 0.1, 5, 8), llMat.metal);
    pole.position.set(x, It(x, z) + 2.5, z); pole.castShadow = true; S.group.add(pole);
  }
  S.spawn = cfg.spawn;
  S.extra = cfg.extra || null;
  S.id = id;
  window.llBounds = cfg.bounds;
  if (!LLMAPS[id].hidden) try { localStorage.setItem(LLMAP_KEY, id); } catch {}
  llBiomeApply(id);
  try { $n.compile(jt, Me); } catch {}
  llRenderMapPicker();
}

// put the player at the map's spawn after the bundle's reset
function llMapRunStart() {
  if (A.pvp && LLM_STATE.id !== 'outpost') llSetMap('outpost');
  if (A.pvp) return;
  const [x, z] = LLM_STATE.spawn, y = It(x, z);
  Z.collider.start.set(x, y + 0.35, z);
  Z.collider.end.set(x, y + 1.55, z);
  Z.yaw = Math.atan2(x, z);
}

// map flavor for waves
function llMapWave(w) {
  if (A.pvp) return;
  const ex = LLM_STATE.extra;
  if (ex && w >= 2) for (let i = 0; i < Math.ceil(w / 2); i++) A.toSpawn.push(ex);
  // Relay Ridge: drones fly higher
  for (const t of Object.keys(je.DRONE)) {
    const d = je.DRONE[t];
    if (!d._alt) d._alt = d.alt.slice();
    d.alt = LLM_STATE.id === 'ridge' ? [d._alt[0] + 5, d._alt[1] + 7] : d._alt.slice();
  }
}

// water slows movement (applied in llMove via this multiplier)
function llWaterMul() {
  const W = LLM_STATE.water;
  if (!W) return 1;
  const p = Z.collider.start;
  return Math.hypot(p.x, p.z) < W.r && p.y - 0.35 < It(p.x, p.z) + 0.4 ? 0.55 : 1;
}

function llRenderMapPicker() {
  let el = ge('llMaps');
  if (!el) {
    const play = ge('play');
    play.insertAdjacentHTML('beforebegin', '<div id="llMaps"></div>');
    el = ge('llMaps');
  }
  el.innerHTML = Object.entries(LLMAPS).filter(([, m]) => !m.hidden).map(([id, m]) =>
    `<button class="llChip${LLM_STATE.id === id ? ' on' : ''}" data-map="${id}" title="${m.desc}">${m.name}</button>`).join('') +
    `<div class="llMapDesc">${LLMAPS[LLM_STATE.id].hidden ? '' : LLMAPS[LLM_STATE.id].desc}</div>`;
  el.querySelectorAll('[data-map]').forEach((b) => b.addEventListener('click', () => llSetMap(b.dataset.map)));
}

(function () {
  const css = document.createElement('style');
  css.textContent = '#llMaps{margin:0 0 12px}#llMaps .llChip{font-size:14px}.llMapDesc{font-size:13px;opacity:.7;margin-top:4px}';
  document.head.appendChild(css);
})();

window.__game.setMap = llSetMap;
window.__game.mapState = LLM_STATE;
