// LUMEN RUSH: an original jetpack arena mode for Last Ligth.
// Free-for-all against bot pilots in a vertical arena, the Lantern Spire. Every pilot wears a
// lumen pack, a jetpack that burns stored light: hold SPACE in the air to fly, and it refills
// when you stop. Guns spawn in glowing crates, TWIN crates let you dual-wield your rifle, and
// V (or middle click) is a melee strike. First to 15 kills, or the most kills after 5 minutes.
//
// Hooks patched into the bundle: xd calls lrTick instead of the drone waves while A.rush,
// YM asks lrRay for bot hits and lrShotBot for damage, md calls lrDie when the player falls,
// and the radar calls lrRadar. llMove (10-move.js) calls lrJet each physics substep.
// Bundle names: QM = pilot avatar builder (keyed by an[] colour), NM = enemy bolt, BM = tracer,
// Cr = spark, UM = burst, bl = line of sight, md = hurt player, ud = hit marker, gm = kill medals,
// mr = Capsule, Dr = world octree, ie.dead = player is down (freezes input).

const LR = {
  on: false, over: false, bots: [], botCount: 5, KILLS: 15, TIME: 300, t: 0,
  fuel: 100, fuelIdle: 0, thrust: false, burnT: 0,
  kills: 0, deaths: 0, dead: false, respawnT: 0, protectT: 0,
  lastShooter: null, lastShooterT: -9, killer: null,
  meleeCD: 0, meleeT: 0, twinT: 0, twin: null, twinBase: null,
  crates: [], spawns: [], base: 0, ceil: 40, prevMap: 'outpost', xp0: 0, audio: null, board: false,
};
const LR_JET = { THRUST: 46, MAX_UP: 9, DRAIN: 30, REGEN_AIR: 16, REGEN_GROUND: 42, DELAY: 0.35 };
const LR_PILOTS = [
  ['Vesper', 0xb46cff, '#b46cff'], ['Kestrel', 0x4fd1ff, '#4fd1ff'], ['Cinder', 0xff7a3d, '#ff7a3d'],
  ['Moth', 0xe8e07a, '#e8e07a'], ['Halo', 0x7dff9a, '#7dff9a'], ['Rook', 0xff4f86, '#ff4f86'],
  ['Wisp', 0x9ab8ff, '#9ab8ff'],
];
// pilot colours become extra entries in the bundle's team table so QM can paint them
LR_PILOTS.forEach(([name, color, css], i) => { an['lr' + i] = { name, color, css, spawnZ: 0 }; });
const LR_GUNS = {
  rifle: { id: 'rifle', dmg: 7, burst: 4, rate: 0.11, pause: 0.75, range: 55, pref: 14, acc: 0.5, err: 0.9 },
  smg: { id: 'smg', dmg: 4.5, burst: 7, rate: 0.07, pause: 0.6, range: 34, pref: 8, acc: 0.42, err: 1.3 },
  marksman: { id: 'marksman', dmg: 22, burst: 1, rate: 0.1, pause: 1.5, range: 85, pref: 24, acc: 0.6, err: 0.45 },
};
const LR_CRATES = {
  smg: { name: 'ROOK SMG', color: [0.4, 2.2, 2.6], css: '#4fd1ff', slot: 'ar' },
  carbine: { name: 'VK-12 CARBINE', color: [2.8, 1.6, 0.4], css: '#ffb050', slot: 'ar' },
  longbow: { name: 'LONGBOW', color: [1.8, 0.6, 2.8], css: '#b46cff', slot: 'sniper' },
  warden: { name: 'WARDEN DMR', color: [1.2, 2.8, 0.6], css: '#9cff6a', slot: 'sniper' },
  twin: { name: 'TWIN · DUAL-WIELD', color: [3, 0.5, 1.6], css: '#ff5aa8' },
  burn: { name: 'OVERBURN · ENDLESS FUEL', color: [0.6, 2.6, 3], css: '#7af0ff' },
};
const lrV = it(), lrW = it(), lrQ = it();

// ---------------------------------------------------------------- arena
LLMAPS.spire = { name: 'Lantern Spire', desc: 'Lumen Rush arena', hidden: true };
LLL_GEN_SPOT.spire = [0, 80]; // the generator sits far outside the arena
LLMAP_BUILD.spire = function lrBuildSpire(g) {
  const b = It(0, 0);
  LR.base = b;
  LR.ceil = b + 40;
  const dark = new ot({ color: 0x2a2833, metalness: 0.6, roughness: 0.5 });
  const slate = new ot({ color: 0x45424f, metalness: 0.3, roughness: 0.75 });
  const stone = new ot({ color: 0x5c5868, roughness: 0.9, flatShading: true });
  const glowA = new En({ color: new Be(0.5, 2.2, 2.8), toneMapped: false });
  const glowB = new En({ color: new Be(2.8, 1.5, 0.45), toneMapped: false });
  const glowC = new En({ color: new Be(1.9, 0.7, 2.8), toneMapped: false });
  const vis = (m) => { m.userData.noCollide = true; g.add(m); return m; };
  const box = (w, h, d, x, y, z, mat, ry = 0) => {
    const m = new Ne(new Ke(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.y = ry;
    m.castShadow = m.receiveShadow = true; g.add(m); return m;
  };
  // a floating slab whose top is at height y above the arena base, with glowing edges
  const plat = (w, d, x, y, z, glow, ry = 0) => {
    const top = b + y;
    box(w, 0.5, d, x, top - 0.25, z, slate, ry);
    const c = Math.cos(ry), s = Math.sin(ry);
    for (const [lx, lz, sw, sd] of [[0, d / 2, w, 0.08], [0, -d / 2, w, 0.08], [w / 2, 0, 0.08, d], [-w / 2, 0, 0.08, d]]) {
      const e = vis(new Ne(new Ke(sw + 0.02, 0.08, sd + 0.02), glow));
      e.position.set(x + lx * c + lz * s, top - 0.12, z - lx * s + lz * c); e.rotation.y = ry;
    }
    // a thin underglow keeps the slab readable from below
    const u = vis(new Ne(new Ke(w * 0.6, 0.04, d * 0.6), glow));
    u.position.set(x, top - 0.52, z); u.rotation.y = ry;
    LR.spawns.push(it(x, top + 0.05, z));
  };
  LR.spawns.length = 0;

  // the spire: a dark column with a beacon of light on top
  const col = new Ne(new Xt(1.9, 2.4, 30, 12), dark);
  col.position.set(0, b + 15, 0); col.castShadow = col.receiveShadow = true; g.add(col);
  for (let k = 0; k < 5; k++) {
    const ring = vis(new Ne(new Xt(2.05 + k * 0.08, 2.05 + k * 0.08, 0.14, 24, 1, true), k % 2 ? glowB : glowA));
    ring.position.set(0, b + 3 + k * 6, 0);
  }
  const beacon = vis(new Ne(new Ei(1.3, 20, 14), new En({ color: new Be(3.2, 2.6, 1.6), toneMapped: false })));
  beacon.position.set(0, b + 31.5, 0);
  const halo = vis(new Tn(new un({ map: jn('rgba(255,230,170,1)', 'rgba(255,150,60,0.25)'), blending: Nn, depthWrite: false })));
  halo.scale.setScalar(11); halo.position.copy(beacon.position);
  LR.beacon = { beacon, halo };
  // spiral ledges around the spire and a crown deck
  [[0, 5], [Math.PI / 2, 10], [Math.PI, 15], [Math.PI * 1.5, 20]].forEach(([a, y], i) =>
    plat(5, 3.6, Math.cos(a) * 4.6, y, Math.sin(a) * 4.6, i % 2 ? glowB : glowA, -a));
  plat(10, 10, 0, 25, 0, glowC);
  LR.spawns.pop(); // the crown is a prize spot, not a spawn

  // four outer towers with a mid ledge and a roof
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, x = Math.cos(a) * 30, z = Math.sin(a) * 30;
    const h = 14 + (k % 2) * 3;
    const tw = box(3.2, h + (b - It(x, z)), 3.2, x, (b + h + It(x, z)) / 2, z, dark, a);
    tw.castShadow = true;
    plat(6.5, 6.5, x, h, z, k % 2 ? glowA : glowB, a);
    const ix = Math.cos(a) * 26.6, iz = Math.sin(a) * 26.6;
    plat(4.2, 3.2, ix, h / 2, iz, glowC, -a);
    // a glowing stripe running up each tower
    const st = vis(new Ne(new Ke(0.12, h, 0.12), k % 2 ? glowA : glowB));
    st.position.set(Math.cos(a) * 28.35, b + h / 2, Math.sin(a) * 28.35);
  }
  // floating shards between the spire and the towers
  for (let k = 0; k < 8; k++) {
    const a = Math.PI / 8 + k * Math.PI / 4, r = k % 2 ? 19 : 15;
    plat(5, 3.4, Math.cos(a) * r, [4, 9, 13, 7, 11, 5, 15, 8][k], Math.sin(a) * r, [glowA, glowB, glowC][k % 3], -a);
  }
  // ground cover: low walls, blocks and two arches
  for (let k = 0; k < 10; k++) {
    const a = k * 0.63 + 0.3, r = 9 + (k * 7) % 26;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, y = It(x, z);
    if (k % 3 === 0) box(2.2, 2.2, 2.2, x, y + 1.1, z, stone, a);
    else box(3.6, 1.3, 0.7, x, y + 0.65, z, stone, a);
  }
  for (const a of [0.2, Math.PI + 0.2]) {
    const x = Math.cos(a) * 22, z = Math.sin(a) * 22, y = It(x, z), t = a + Math.PI / 2;
    const ox = Math.cos(t) * 2.4, oz = -Math.sin(t) * 2.4;
    box(1, 6, 1, x + ox, y + 3, z - oz, stone, -t);
    box(1, 6, 1, x - ox, y + 3, z + oz, stone, -t);
    box(6, 0.9, 1.2, x, y + 6.4, z, stone, -t + Math.PI / 2);
  }
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + 0.5, r = 34 + (k % 2) * 6, x = Math.cos(a) * r, z = Math.sin(a) * r;
    LR.spawns.push(it(x, It(x, z), z));
  }
  // boundary pylons mark the edge of the arena
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2, x = Math.cos(a) * 47.5, z = Math.sin(a) * 47.5;
    const p = vis(new Ne(new Ke(0.35, 20, 0.35), k % 2 ? glowA : glowC));
    p.position.set(x, It(x, z) + 10, z);
  }
  // weapon crate spots: [x, height above base, z, kind]
  LR.crateSpots = [
    [0, 25, 0, 'twin'], [Math.cos(Math.PI / 4) * 30, 14, Math.sin(Math.PI / 4) * 30, 'longbow'],
    [Math.cos(Math.PI * 0.75) * 30, 17, Math.sin(Math.PI * 0.75) * 30, 'smg'],
    [Math.cos(Math.PI * 1.25) * 30, 14, Math.sin(Math.PI * 1.25) * 30, 'warden'],
    [Math.cos(Math.PI * 1.75) * 30, 17, Math.sin(Math.PI * 1.75) * 30, 'carbine'],
    [Math.cos(Math.PI / 8 + Math.PI / 4 * 6) * 15, 15, Math.sin(Math.PI / 8 + Math.PI / 4 * 6) * 15, 'burn'],
    [12, null, -4, 'smg'], [-10, null, 12, 'twin'],
  ];
  const sh = (a, r, y) => [Math.cos(a) * r, Math.sin(a) * r, y];
  const [p1x, p1z, p1y] = sh(Math.PI / 8 + Math.PI / 4, 19, 9), [p2x, p2z, p2y] = sh(Math.PI / 8 + Math.PI / 4 * 3, 19, 7);
  return {
    spawn: [0, 30], bounds: 46, lamps: [[-16, -6], [16, 6], [0, -20]],
    pickups: [[p1x, p1z, p1y], [p2x, p2z, p2y], [-18, -14], [20, 14], [Math.cos(Math.PI) * 4.6, 0, 15], [6, 20]],
  };
};

// ---------------------------------------------------------------- crates
function lrLabel(text, css) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 48;
  const x = c.getContext('2d');
  x.font = '700 26px Rajdhani, sans-serif'; x.textAlign = 'center';
  x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(8, 6, 240, 36);
  x.fillStyle = css; x.fillRect(8, 39, 240, 3);
  x.fillStyle = '#f2ebe0'; x.fillText(text, 128, 33);
  const s = new Tn(new un({ map: new cr(c), transparent: true }));
  s.scale.set(1.7, 0.32, 1);
  return s;
}
function lrBuildCrates() {
  for (const c of LR.crates) jt.remove(c.g);
  LR.crates = [];
  for (const [x, h, z, kind] of LR.crateSpots) {
    const def = LR_CRATES[kind], g = new cn();
    const glow = new En({ color: new Be(...def.color), toneMapped: false });
    const body = new Ne(new Ke(0.9, 0.42, 0.55), new ot({ color: 0x24222c, metalness: 0.6, roughness: 0.4 }));
    const band = new Ne(new Ke(0.94, 0.08, 0.59), glow);
    const core = new Ne(new Ke(0.5, 0.12, 0.2), glow); core.position.y = 0.3;
    const aura = new Tn(new un({ map: jn('rgba(255,255,255,0.9)', 'rgba(255,255,255,0.1)'), color: new Be(...def.color.map((v) => v / 3)), blending: Nn, depthWrite: false }));
    aura.scale.setScalar(1.9);
    const label = lrLabel(def.name.split(' · ')[0], def.css); label.position.y = 0.95;
    g.add(body, band, core, aura, label);
    const y = (h == null ? It(x, z) : LR.base + h) + 0.65;
    g.position.set(x, y, z);
    jt.add(g);
    LR.crates.push({ g, kind, def, base: y, respawn: 0 });
  }
}
function lrCrates(dt) {
  const p = Z.collider.start;
  for (const c of LR.crates) {
    if (c.respawn > 0) { c.respawn -= dt; c.g.visible = c.respawn <= 0; continue; }
    c.g.children[0].rotation.y += dt * 1.4; c.g.children[1].rotation.y = c.g.children[0].rotation.y;
    c.g.children[2].rotation.y = c.g.children[0].rotation.y;
    c.g.position.y = c.base + Math.sin(A.time * 2 + c.base) * 0.12;
    if (LR.dead) continue;
    if (Math.hypot(c.g.position.x - p.x, c.g.position.z - p.z) < 1.5 && Math.abs(c.g.position.y - (p.y + 0.3)) < 1.6) {
      lrTakeCrate(c);
      c.respawn = 14;
      c.g.visible = false;
    }
  }
}
function lrTakeCrate(c) {
  pt.pickup();
  ws('+ ' + c.def.name, c.def.css);
  if (c.kind === 'twin') { lrTwinOn(20); return; }
  if (c.kind === 'burn') { LR.burnT = 10; LR.fuel = 100; bs('OVERBURN', 'Endless fuel for 10 seconds'); return; }
  lrGiveGun(c.def.slot, c.kind);
}
function lrGiveGun(slot, id) {
  const twin = LR.twinT > 0 && slot === 'ar';
  if (twin) lrTwinOff(true);
  if (VMS.rigs[slot] && VMS.rigs[slot].id !== id) vmInstall(slot, id);
  const W = je.WEAPONS[slot];
  A.bag[slot].clip = W.CLIP;
  A.bag[slot].ammo = W.CLIP * 5;
  if (A.gun === slot) { A.clip = W.CLIP; A.ammo = W.CLIP * 5; A.weapon = 'swap'; A.endSwap = A.time + 0.45; }
  else Ea(slot);
  if (twin) lrTwinOn(LR.twinT);
}

// ---------------------------------------------------------------- dual-wield
// A mirrored copy of the rifle-slot gun and hands sits on the left. While it is out the
// gun fires 75% faster with a little more spread, and you can't aim down sights.
const LR_TWIN = new cn();
LR_TWIN.visible = false;
function lrTwinOn(time) {
  const r = VMS.rigs.ar;
  if (!r) return;
  if (!LR_TWIN.parent) Ui.parent.add(LR_TWIN);
  if (LR.twin) LR_TWIN.remove(LR.twin);
  r.L.visible = r.LF.visible = false; // each gun is held one-handed
  LR.twin = r.rig.clone();
  LR_TWIN.add(LR.twin);
  if (!LR.twinBase) {
    const W = je.WEAPONS.ar;
    LR.twinBase = { RATE: W.RATE, SPREAD_BASE: W.SPREAD_BASE, SPREAD_MAX: W.SPREAD_MAX };
    W.RATE *= 1.75; W.SPREAD_BASE *= 1.6; W.SPREAD_MAX *= 1.3;
  }
  LR.twinT = time;
  if (A.gun !== 'ar') Ea('ar');
  bs('TWIN', 'Dual-wield for ' + Math.round(time) + ' seconds');
}
function lrTwinOff(quiet) {
  if (LR.twinBase) Object.assign(je.WEAPONS.ar, LR.twinBase);
  LR.twinBase = null;
  if (LR.twin) LR_TWIN.remove(LR.twin);
  LR.twin = null;
  LR_TWIN.visible = false;
  const r = VMS.rigs.ar;
  if (r) r.L.visible = r.LF.visible = true;
  if (!quiet) LR.twinT = 0;
}
function lrTwinFrame(dt) {
  if (LR.twinT <= 0) return;
  LR.twinT -= dt;
  if (LR.twinT <= 0) { lrTwinOff(); ws('TWIN OVER', '#ff5aa8'); return; }
  // mirror the right-hand gun across the centre of the view
  LR_TWIN.visible = Ui.visible && A.ads < 0.3;
  LR_TWIN.position.set(-Ui.position.x, Ui.position.y, Ui.position.z);
  LR_TWIN.rotation.set(Ui.rotation.x, -Ui.rotation.y, -Ui.rotation.z);
  LR_TWIN.scale.set(-Ui.scale.x, Ui.scale.y, Ui.scale.z);
  if (A.ads > 0.3) Ta = false; // no sights with two guns
}

// ---------------------------------------------------------------- jetpack (player)
function lrJet(dt) {
  const feet = Z.collider.start.y - je.PLAYER.RADIUS;
  const can = fn.Space && !Z.onFloor && !LLM.mantle && !LR.dead && LR.fuel > 0.5 && feet < LR.ceil;
  if (can) {
    Z.vel.y = Math.min(Z.vel.y + LR_JET.THRUST * dt, LR_JET.MAX_UP);
    if (LR.burnT <= 0) LR.fuel = Math.max(0, LR.fuel - LR_JET.DRAIN * dt);
    LR.fuelIdle = 0;
    LR.thrust = true;
  } else {
    LR.thrust = false;
    LR.fuelIdle += dt;
    if (LR.fuelIdle > LR_JET.DELAY) LR.fuel = Math.min(100, LR.fuel + (Z.onFloor ? LR_JET.REGEN_GROUND : LR_JET.REGEN_AIR) * dt);
  }
  if (feet > LR.ceil && Z.vel.y > 0) Z.vel.y = 0;
}
function lrAudio() {
  if (LR.audio || !pt.ctx) return;
  try {
    const ctx = pt.ctx, len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(ctx.destination); src.start();
    LR.audio = { g, f };
  } catch { LR.audio = null; }
}

// ---------------------------------------------------------------- bots
function lrMakeBot(i) {
  const key = 'lr' + (i % LR_PILOTS.length), name = LR_PILOTS[i % LR_PILOTS.length][0];
  const g = QM(key, name);
  g.userData.tag.material.depthTest = true;
  const col = an[key].color;
  // lumen pack on the back, two nozzles, two flames
  const packMat = new ot({ color: 0x23222a, metalness: 0.7, roughness: 0.35 });
  const pack = new Ne(new Ke(0.4, 0.5, 0.2), packMat); pack.position.set(0, 1.18, 0.26); g.add(pack);
  const cell = new Ne(new Ke(0.2, 0.3, 0.04), new En({ color: new Be(col).multiplyScalar(2.4), toneMapped: false }));
  cell.position.set(0, 1.2, 0.37); g.add(cell);
  const flames = [];
  for (const sx of [-0.12, 0.12]) {
    const n = new Ne(new Xt(0.06, 0.08, 0.16, 8), packMat); n.position.set(sx, 0.86, 0.28); g.add(n);
    const fl = new Tn(new un({ map: jn('rgba(255,255,255,1)', 'rgba(255,255,255,0)'), color: new Be(col).lerp(new Be(0xffffff), 0.35), blending: Nn, depthWrite: false }));
    fl.position.set(sx, 0.62, 0.3); fl.scale.set(0.22, 0.5, 1); g.add(fl);
    flames.push(fl);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  jt.add(g);
  const gunIds = Object.keys(LR_GUNS);
  return {
    bot: true, name, key, css: an[key].css, g, flames, cell,
    pos: it(), vel: it(), cap: new mr(it(), it(), je.PLAYER.RADIUS), onFloor: false,
    fuel: 100, jetLock: 0, thrust: 0, hp: 100, alive: false, respawnT: 0, yaw: 0, walk: 0, deadT: 0,
    tgt: null, tgtVis: false, seen: 0, thinkT: 0, strafe: 1, alt: 0, blockedT: 0, stuckT: 0, lastPos: it(),
    gun: LR_GUNS[gunIds[i % gunIds.length]], fireCD: 0, burst: 0, meleeCD: 0, kills: 0, deaths: 0,
    skill: 0.85 + Math.random() * 0.3, lastHead: false,
  };
}
function lrSpawnPoint(avoidPlayer) {
  let best = null, bestD = -1;
  for (let k = 0; k < 6; k++) {
    const s = LR.spawns[Math.floor(Math.random() * LR.spawns.length)];
    let d = 1e9;
    if (avoidPlayer !== false && !LR.dead) d = Math.min(d, s.distanceTo(Z.collider.start));
    for (const b of LR.bots) if (b.alive) d = Math.min(d, s.distanceTo(b.pos));
    if (d > bestD) { bestD = d; best = s; }
  }
  return best;
}
function lrBotSpawn(b) {
  const s = lrSpawnPoint();
  b.pos.copy(s);
  b.vel.set(0, 0, 0);
  b.hp = 100; b.fuel = 100; b.jetLock = 0; b.alive = true; b.deadT = 0;
  b.tgt = null; b.tgtVis = false; b.seen = 0; b.burst = 0; b.fireCD = 0.5;
  b.yaw = Math.atan2(b.pos.x, b.pos.z);
  b.g.visible = true;
  b.g.rotation.set(0, b.yaw, 0);
  b.lastPos.copy(b.pos);
}
function lrPlayerFeet(v) { const s = Z.collider.start; return v.set(s.x, s.y - je.PLAYER.RADIUS, s.z); }
function lrChest(who, v) {
  if (who === 'player') return v.copy(Me.position).setY(Me.position.y - 0.45);
  return v.set(who.pos.x, who.pos.y + 1.2, who.pos.z);
}
function lrEye(b, v) { return v.set(b.pos.x, b.pos.y + 1.55, b.pos.z); }

function lrBotThink(b) {
  b.thinkT = 0.22 + Math.random() * 0.2;
  const eye = lrEye(b, it());
  const cands = [];
  if (!LR.dead) cands.push({ who: 'player', p: lrChest('player', it()) });
  for (const o of LR.bots) if (o !== b && o.alive) cands.push({ who: o, p: lrChest(o, it()) });
  for (const c of cands) c.d = c.p.distanceTo(eye) * (c.who === 'player' ? 0.9 : 1) * (c.who === b.tgt ? 0.85 : 1);
  cands.sort((x, y) => x.d - y.d);
  let pick = null;
  for (const c of cands.slice(0, 3)) if (bl(eye, c.p)) { pick = c; break; }
  const was = b.tgt;
  b.tgtVis = !!pick;
  b.tgt = pick ? pick.who : cands.length ? cands[0].who : null;
  if (b.tgt !== was) b.seen = 0;
  if (Math.random() < 0.3) b.strafe = -b.strafe;
  // how high to fly: around the target's height, with a bias upward for the chaos
  const ty = b.tgt === 'player' ? lrPlayerFeet(lrQ).y : b.tgt ? b.tgt.pos.y : LR.base + 8;
  b.alt = ty + (b.tgtVis ? -1 + Math.random() * 4 : 1.5);
  if (Math.random() < 0.12) b.alt += 6; // occasional hop
}

function lrBotMove(b, dt) {
  const tp = b.tgt === 'player' ? lrPlayerFeet(lrW) : b.tgt ? lrW.copy(b.tgt.pos) : lrW.set(0, LR.base, 0);
  const dx = tp.x - b.pos.x, dz = tp.z - b.pos.z, dist = Math.hypot(dx, dz) || 1;
  const fx = dx / dist, fz = dz / dist;
  let mx, mz;
  if (b.tgtVis) {
    const R = b.gun.pref, radial = dist > R + 3 ? 1 : dist < R - 3 ? -0.8 : 0;
    mx = fx * radial + -fz * b.strafe * 0.9;
    mz = fz * radial + fx * b.strafe * 0.9;
  } else { mx = fx; mz = fz; }
  if (b.blockedT > 0) { mx += -fz * b.strafe; mz += fx * b.strafe; }
  const ml = Math.hypot(mx, mz) || 1, speed = b.onFloor ? 7.5 : 8.5, k = Math.min(1, (b.onFloor ? 9 : 2.6) * dt);
  b.vel.x += ((mx / ml) * speed - b.vel.x) * k;
  b.vel.z += ((mz / ml) * speed - b.vel.z) * k;
  // jetpack: climb toward the wanted height or over whatever blocks the way
  b.jetLock = Math.max(0, b.jetLock - dt);
  const want = (b.alt - b.pos.y > 0.6 || b.blockedT > 0) && b.pos.y < LR.ceil;
  if (want && b.fuel > 2 && b.jetLock <= 0) {
    b.vel.y = Math.min(b.vel.y + LR_JET.THRUST * dt, 8);
    b.fuel -= LR_JET.DRAIN * 0.9 * dt;
    b.thrust = Math.min(1, b.thrust + dt * 8);
    if (b.fuel <= 2) b.jetLock = 1.4;
  } else {
    b.thrust = Math.max(0, b.thrust - dt * 6);
    b.fuel = Math.min(100, b.fuel + (b.onFloor ? LR_JET.REGEN_GROUND : LR_JET.REGEN_AIR) * dt);
  }
  if (!b.onFloor) b.vel.y -= je.PLAYER.GRAVITY * dt;
  // move and collide like the player does
  const R = je.PLAYER.RADIUS;
  b.cap.start.set(b.pos.x, b.pos.y + R, b.pos.z);
  b.cap.end.set(b.pos.x, b.pos.y + 1.55, b.pos.z);
  b.cap.translate(lrV.copy(b.vel).multiplyScalar(dt));
  b.onFloor = false;
  let blocked = false;
  for (let k2 = 0; k2 < 3; k2++) {
    const n = Dr.capsuleIntersect(b.cap);
    if (!n) break;
    if (n.normal.y > 0.5) b.onFloor = true;
    else {
      b.vel.addScaledVector(n.normal, -n.normal.dot(b.vel));
      if (n.normal.y > -0.5) blocked = true;
    }
    b.cap.translate(n.normal.multiplyScalar(n.depth));
  }
  const s = b.cap.start, ground = It(s.x, s.z);
  if (s.y - R <= ground + 0.02) { b.cap.translate(lrV.set(0, ground - (s.y - R), 0)); b.onFloor = true; }
  if (b.onFloor && b.vel.y < 0) b.vel.y = 0;
  const o = Math.hypot(s.x, s.z), B = 45;
  if (o > B) b.cap.translate(lrV.set(-s.x / o * (o - B), 0, -s.z / o * (o - B)));
  b.pos.set(s.x, s.y - R, s.z);
  if (blocked) b.blockedT = 0.5;
}

function lrBotFire(b, dt) {
  b.fireCD -= dt;
  b.meleeCD -= dt;
  if (!b.tgt || !b.tgtVis) return;
  const muzzle = it(b.pos.x - Math.sin(b.yaw) * 0.7 + Math.cos(b.yaw) * 0.22, b.pos.y + 1.3, b.pos.z - Math.cos(b.yaw) * 0.7 - Math.sin(b.yaw) * 0.22);
  const aim = lrChest(b.tgt, it());
  const dist = aim.distanceTo(muzzle);
  // melee anything that gets close
  if (dist < 1.9 && b.meleeCD <= 0) {
    b.meleeCD = 0.9;
    pt.burst({ dur: 0.12, freq: 600, to: 200, vol: 0.2 });
    if (b.tgt === 'player') { LR.lastShooter = b; LR.lastShooterT = A.time; md(40, muzzle); }
    else lrHurtBot(b.tgt, 40, b, 'melee');
    return;
  }
  b.seen += dt;
  if (b.seen < 0.45 / b.skill || b.fireCD > 0 || dist > b.gun.range) return;
  if (b.burst <= 0) b.burst = b.gun.burst;
  b.burst--;
  b.fireCD = b.burst > 0 ? b.gun.rate : b.gun.pause * (0.7 + Math.random() * 0.6);
  pt.remoteShot(muzzle, b.gun.id === 'marksman');
  Cr(muzzle, true);
  if (b.tgt === 'player') {
    const moving = Math.hypot(Z.vel.x, Z.vel.z) > 5 || !Z.onFloor ? 1.5 : 1;
    const e = b.gun.err * (0.4 + dist * 0.025) * moving / b.skill;
    aim.x += (Math.random() - 0.5) * e; aim.y += (Math.random() - 0.5) * e; aim.z += (Math.random() - 0.5) * e;
    NM(muzzle, aim, b.gun.dmg);
    LR.lastShooter = b; LR.lastShooterT = A.time;
  } else {
    const p = Math.max(0.08, Math.min(0.85, b.gun.acc * b.skill - dist * 0.006 - (b.tgt.onFloor ? 0 : 0.08)));
    if (Math.random() < p) { BM(muzzle, aim); lrHurtBot(b.tgt, b.gun.dmg * 1.25, b, 'shot'); }
    else BM(muzzle, aim.add(lrV.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(3)));
  }
}

function lrBotAnimate(b, dt) {
  const g = b.g;
  if (!b.alive) {
    b.deadT += dt;
    g.rotation.set(-Math.PI / 2 * Math.min(1, b.deadT * 3), b.yaw, 0);
    g.visible = b.deadT < 0.6;
    return;
  }
  const tp = b.tgt ? lrChest(b.tgt, lrW) : null;
  const ty = tp && b.tgtVis ? Math.atan2(-(tp.x - b.pos.x), -(tp.z - b.pos.z)) : Math.hypot(b.vel.x, b.vel.z) > 0.5 ? Math.atan2(-b.vel.x, -b.vel.z) : b.yaw;
  b.yaw += Math.atan2(Math.sin(ty - b.yaw), Math.cos(ty - b.yaw)) * Math.min(1, dt * 10);
  g.position.copy(b.pos);
  g.rotation.set(0, b.yaw, 0);
  const sp = Math.hypot(b.vel.x, b.vel.z);
  b.walk += dt * Math.min(sp, 8) * 1.6;
  const L = g.userData;
  if (b.onFloor) { const a = Math.sin(b.walk) * Math.min(1, sp / 3) * 0.6; L.legL.rotation.x = a; L.legR.rotation.x = -a; }
  else { L.legL.rotation.x = 0.35; L.legR.rotation.x = 0.15; }
  const f = b.thrust * (0.85 + Math.random() * 0.3);
  for (const fl of b.flames) { fl.visible = f > 0.05; fl.scale.set(0.22 + f * 0.1, 0.25 + f * 0.75, 1); fl.position.y = 0.72 - f * 0.22; }
}

function lrHurtBot(b, dmg, by, how, head) {
  if (!b.alive) return false;
  b.hp -= dmg;
  b.lastHead = !!head;
  // a bot that gets shot turns on whoever shot it
  if (by && Math.random() < 0.6) { b.tgt = by; b.seen = Math.max(b.seen, 0.3); }
  if (b.hp <= 0) { lrKill(b, by, how, head); return true; }
  return false;
}

// called by the bundle's hitscan: closest bot hit sphere along the ray
function lrRay(ray, maxDist) {
  let t = null;
  for (const b of LR.bots) {
    if (!b.alive) continue;
    for (const [h, r, head] of [[1.64, 0.2, true], [1.18, 0.38, false], [0.6, 0.32, false]]) {
      const c = ray.intersectSphere(new Sn(it(b.pos.x, b.pos.y + h, b.pos.z), r), it());
      if (!c) continue;
      const d = c.distanceTo(ray.origin);
      if (d < maxDist && (!t || d < t.dist)) t = { peer: b, r: b, dist: d, head, point: c, bot: true };
    }
  }
  return t;
}
function lrShotBot(b, _r, dmg, head) {
  b.g.userData.tag.material.color.setRGB(1.6, 1.6, 1.6);
  setTimeout(() => b.g.userData.tag.material.color.setRGB(1, 1, 1), 80);
  return lrHurtBot(b, dmg * llDmgMul(), 'player', 'shot', head);
}

function lrKill(victim, by, how, head) {
  victim.alive = false;
  victim.deaths++;
  victim.respawnT = 3;
  victim.deadT = 0;
  UM(lrChest(victim, it()));
  const byName = by === 'player' ? 'YOU' : by ? by.name : 'THE VOID';
  const verb = how === 'melee' ? 'smashed' : head ? 'lit up' : 'burned';
  ws(`${byName} ${verb} ${victim.name}`, by === 'player' ? '#ffd27a' : by ? by.css : '#ccc');
  if (by === 'player') {
    LR.kills++;
    gm({ weak: head, dist: victim.pos.distanceTo(Me.position) });
    llGainXp(100 + (head ? 40 : 0) + (how === 'melee' ? 60 : 0), how === 'melee' ? 'melee kill' : 'pilot down');
  } else if (by) by.kills++;
  lrCheckWin();
}

// the player was dropped (called from the bundle's md when health reaches 0)
function lrDie() {
  if (LR.dead || LR.over) return;
  LR.dead = true;
  ie.dead = true;
  LR.deaths++;
  LR.respawnT = 3;
  llClearInput();
  const k = A.time - LR.lastShooterT < 3 ? LR.lastShooter : null;
  LR.killer = k;
  if (k) k.kills++;
  UM(Me.position.clone());
  ws(`${k ? k.name : 'THE VOID'} burned YOU`, k ? k.css : '#ccc');
  if (LR.twinT > 0) lrTwinOff();
  ge('lrDead').innerHTML = `<b>DOWN</b><span>${k ? 'Burned by <i style="color:' + k.css + '">' + k.name + '</i>' : 'Burned out'}</span><small>Back in <em id="lrDeadT">3</em></small>`;
  ge('lrDead').style.opacity = 1;
  lrCheckWin();
}
function lrHurt(dmg) {
  if (LR.dead || LR.protectT > 0 || LR.over) return 0;
  if (typeof llPerk === 'function' && llPerk('plate')) dmg *= 0.8;
  return dmg;
}
function lrRespawnPlayer() {
  const s = lrSpawnPoint(false);
  const R = je.PLAYER.RADIUS;
  Z.collider.start.set(s.x, s.y + R + 0.02, s.z);
  Z.collider.end.set(s.x, s.y + 1.55 + 0.02, s.z);
  Z.vel.set(0, 0, 0);
  Z.yaw = Math.atan2(s.x, s.z);
  Z.pitch = 0;
  A.health = 100;
  A.stamina = 100;
  LR.fuel = 100;
  LR.dead = false;
  ie.dead = false;
  LR.protectT = 1.5;
  // back to your own loadout with full ammo
  for (const slot of ['ar', 'sniper']) if (!VMS.rigs[slot] || VMS.rigs[slot].id !== VM_LOAD[slot]) vmInstall(slot, VM_LOAD[slot]);
  for (const slot of ['ar', 'sniper']) { const W = je.WEAPONS[slot]; A.bag[slot].clip = W.CLIP; A.bag[slot].ammo = W.CLIP * 5; }
  A.gun = 'ar'; A.clip = je.WEAPONS.ar.CLIP; A.ammo = je.WEAPONS.ar.CLIP * 5;
  A.weapon = 'ready'; Ui.visible = true; Es.visible = false; rn = Ui;
  ge('lrDead').style.opacity = 0;
}

// ---------------------------------------------------------------- melee
function lrMelee() {
  if (!A.rush || A.mode !== 'play' || LR.dead || LR.meleeCD > 0) return;
  LR.meleeCD = 0.55;
  LR.meleeT = 0.28;
  const f = it(0, 0, -1).applyQuaternion(Me.quaternion);
  let best = null, bd = 3;
  for (const b of LR.bots) {
    if (!b.alive) continue;
    const c = lrChest(b, it()), d = c.distanceTo(Me.position);
    if (d < bd && c.sub(Me.position).normalize().dot(f) > 0.5) { bd = d; best = b; }
  }
  pt.burst({ dur: 0.16, freq: 900, to: 220, vol: 0.28 });
  Z.vel.x += f.x * 5; Z.vel.z += f.z * 5;
  if (!best) return;
  const killed = lrHurtBot(best, 70 * llDmgMul(), 'player', 'melee');
  best.vel.addScaledVector(f, 9).y += 3;
  Cr(lrChest(best, it()), true);
  Cl(0.25);
  pt.hit();
  ud(killed, false);
}
addEventListener('keydown', (e) => { if (e.code === 'KeyV' && !e.repeat) lrMelee(); });
addEventListener('mousedown', (e) => { if (e.button === 1) { e.preventDefault(); lrMelee(); } });
function lrMeleeFrame() {
  const r = VMS.rigs[A.gun];
  if (!r || LR.meleeT <= 0) return;
  const k = Math.sin((1 - LR.meleeT / 0.28) * Math.PI);
  const root = r.gun.root;
  root.rotation.x += -0.35 * k;
  root.rotation.z += 0.9 * k;
  root.position.x += -0.12 * k;
  root.position.z += -0.22 * k;
}

// ---------------------------------------------------------------- match flow
function lrStanding() {
  const rows = [{ name: 'YOU', k: LR.kills, d: LR.deaths, you: true, css: '#ffd27a' }]
    .concat(LR.bots.map((b) => ({ name: b.name, k: b.kills, d: b.deaths, css: b.css })));
  return rows.sort((a, b) => b.k - a.k || a.d - b.d || (b.you ? 1 : 0) - (a.you ? 1 : 0));
}
function lrCheckWin() {
  if (LR.over) return;
  const top = lrStanding()[0];
  if (top.k >= LR.KILLS || LR.t <= 0) lrEnd();
}
function lrEnd() {
  LR.over = true;
  const rows = lrStanding(), place = rows.findIndex((r) => r.you) + 1, won = place === 1;
  const xp = [0, 500, 250, 120][place] || 40;
  llGainXp(xp, won ? 'match won' : 'match placing');
  LLP.rushPlayed = (LLP.rushPlayed || 0) + 1;
  if (won) LLP.rushWins = (LLP.rushWins || 0) + 1;
  llSave();
  A.mode = 'rushover';
  llClearInput();
  if (LR.audio) LR.audio.g.gain.value = 0;
  document.exitPointerLock && document.exitPointerLock();
  ge('lrDead').style.opacity = 0;
  ge('lrOverTitle').textContent = won ? 'BRIGHTEST PILOT' : rows[0].name + ' WINS';
  ge('lrOverSub').textContent = won ? 'You won the Lumen Rush' : 'You placed #' + place + ' of ' + rows.length;
  ge('lrOverRows').innerHTML = rows.map((r, i) => `<tr class="${r.you ? 'you' : ''}"><td>${i + 1}</td><td style="color:${r.css}">${r.name}</td><td>${r.k}</td><td>${r.d}</td></tr>`).join('');
  ge('lrOverXp').textContent = '+' + (LLR.xp - LR.xp0) + ' XP this match · Level ' + LLP.level + ' · Rush wins: ' + (LLP.rushWins || 0);
  ge('lrOver').classList.remove('hide');
  ge('hud').classList.add('hide');
}

function lrClearBots() {
  for (const b of LR.bots) jt.remove(b.g);
  LR.bots = [];
}
function lrStart() {
  if (!A.rush) LR.prevMap = LLM_STATE.id;
  A.rush = true;
  A.pvp = false;
  LR.on = true;
  if (LLM_STATE.id !== 'spire') llSetMap('spire');
  ge('lrOver').classList.add('hide');
  if (LR.twinT > 0) lrTwinOff();
  A.mode = 'over'; // so ba() runs its full reset
  ba();
  lrAudio();
  document.body.classList.add('rush');
  Object.assign(LR, { over: false, t: LR.TIME, kills: 0, deaths: 0, dead: false, respawnT: 0, protectT: 1.5, fuel: 100, fuelIdle: 0, burnT: 0, meleeCD: 0, meleeT: 0, twinT: 0, lastShooter: null, lastShooterT: -9, xp0: LLR.xp });
  ie.dead = false;
  lrClearBots();
  const n = +((ge('lrBots') || {}).value || LR.botCount);
  LR.botCount = n;
  for (let i = 0; i < n; i++) { const b = lrMakeBot(i); LR.bots.push(b); }
  lrBuildCrates();
  lrRespawnPlayer();
  LR.bots.forEach(lrBotSpawn);
  A.dayK = 0.6;
  bs('LUMEN RUSH', `First to ${LR.KILLS} kills · hold SPACE in the air to fly`);
}
function lrExit() {
  lrClearBots();
  for (const c of LR.crates) jt.remove(c.g);
  LR.crates = [];
  if (LR.twinT > 0) lrTwinOff();
  if (LR.audio) LR.audio.g.gain.value = 0;
  A.rush = false;
  LR.on = false;
  LR.dead = false;
  ie.dead = false;
  document.body.classList.remove('rush');
  ge('lrOver').classList.add('hide');
  ge('lrDead').style.opacity = 0;
  ge('lrBoard').style.display = 'none';
  for (const slot of ['ar', 'sniper']) if (VMS.rigs[slot] && VMS.rigs[slot].id !== VM_LOAD[slot]) vmInstall(slot, VM_LOAD[slot]);
  llSetMap(LR.prevMap || 'outpost');
}

// replaces the drone waves while A.rush (called from the bundle's game loop)
function lrTick(dt) {
  Dn.setTimeOfDay(A.dayK);
  if (LR.over) return;
  LR.t -= dt;
  if (LR.t <= 0) { LR.t = 0; lrCheckWin(); if (LR.over) return; }
  LR.protectT = Math.max(0, LR.protectT - dt);
  LR.meleeCD = Math.max(0, LR.meleeCD - dt);
  LR.meleeT = Math.max(0, LR.meleeT - dt);
  LR.burnT = Math.max(0, LR.burnT - dt);
  if (LR.dead) {
    LR.respawnT -= dt;
    const el = ge('lrDeadT'); if (el) el.textContent = Math.max(1, Math.ceil(LR.respawnT));
    if (LR.respawnT <= 0) lrRespawnPlayer();
  }
  for (const b of LR.bots) {
    if (!b.alive) {
      b.respawnT -= dt;
      if (b.respawnT <= 0) lrBotSpawn(b);
      lrBotAnimate(b, dt);
      continue;
    }
    b.thinkT -= dt;
    if (b.thinkT <= 0) lrBotThink(b);
    if (b.tgt && b.tgt !== 'player' && !b.tgt.alive) { b.tgt = null; b.tgtVis = false; b.thinkT = 0; }
    if (b.tgt === 'player' && LR.dead) { b.tgt = null; b.tgtVis = false; b.thinkT = 0; }
    b.blockedT = Math.max(0, b.blockedT - dt);
    // unstick: if a bot barely moves for a while, send it up and sideways
    b.stuckT += dt;
    if (b.stuckT > 1.5) {
      if (b.pos.distanceTo(b.lastPos) < 0.8 && !b.tgtVis) { b.blockedT = 0.8; b.strafe = -b.strafe; b.alt = b.pos.y + 5; }
      b.lastPos.copy(b.pos); b.stuckT = 0;
    }
    lrBotMove(b, dt / 2);
    lrBotMove(b, dt / 2);
    if (b.pos.y < It(b.pos.x, b.pos.z) - 3) lrKill(b, null, 'void');
    lrBotFire(b, dt);
    lrBotAnimate(b, dt);
  }
  lrCrates(dt);
}

// per-frame visuals and HUD (called from llFrame after the viewmodel)
function lrFrame(dt) {
  if (!A.rush) return;
  if (LR.beacon) { const s = 10 + Math.sin(A.time * 1.7) * 1.2; LR.beacon.halo.scale.setScalar(s); }
  if (A.mode === 'play') { lrTwinFrame(dt); lrMeleeFrame(); }
  if (LR.audio) {
    const on = A.mode === 'play' && LR.thrust;
    LR.audio.g.gain.setTargetAtTime(on ? 0.16 : 0, pt.ctx.currentTime, on ? 0.04 : 0.12);
  }
  if (A.mode !== 'play') return;
  const m = Math.floor(LR.t / 60), s = Math.floor(LR.t % 60);
  const rows = lrStanding(), lead = rows[0];
  ge('wave').textContent = `LUMEN RUSH · ${m}:${String(s).padStart(2, '0')}`;
  ge('left').textContent = `FIRST TO ${LR.KILLS} · LEAD ${lead.name} ${lead.k}`;
  ge('score').textContent = LR.kills + ' KILLS';
  ge('lrFuel').style.width = LR.fuel + '%';
  ge('lrFuel').style.background = LR.burnT > 0 ? '#7af0ff' : LR.fuel < 20 ? '#e85a4f' : '';
  ge('lrFuelLbl').textContent = LR.burnT > 0 ? 'LUMEN PACK · OVERBURN' : 'LUMEN PACK';
  ge('lrJetGlow').style.opacity = LR.thrust ? 0.55 + Math.random() * 0.2 : 0;
  ge('lrMini').innerHTML = rows.slice(0, 3).map((r, i) => `<div class="${r.you ? 'you' : ''}"><span>${i + 1}</span><b style="color:${r.css}">${r.name}</b><em>${r.k}</em></div>`).join('');
  const bd = ge('lrBoard');
  bd.style.display = LR.board ? 'block' : 'none';
  if (LR.board) bd.innerHTML = '<h3>LUMEN RUSH</h3><table><tr><th></th><th>PILOT</th><th>K</th><th>D</th></tr>' +
    rows.map((r, i) => `<tr class="${r.you ? 'you' : ''}"><td>${i + 1}</td><td style="color:${r.css}">${r.name}</td><td>${r.k}</td><td>${r.d}</td></tr>`).join('') + '</table>';
}
addEventListener('keydown', (e) => { if (e.code === 'Tab' && A.rush) LR.board = true; });
addEventListener('keyup', (e) => { if (e.code === 'Tab') LR.board = false; });

// radar: every live pilot shows in their colour
function lrRadar(dot) {
  for (const b of LR.bots) if (b.alive) dot(b.pos.x, b.pos.z, b.css, 3.4);
  for (const c of LR.crates) if (c.g.visible) dot(c.g.position.x, c.g.position.z, c.def.css, 2);
}

// ---------------------------------------------------------------- UI
(function lrUi() {
  const css = document.createElement('style');
  css.textContent = `
#menu .modes{grid-template-columns:repeat(3,minmax(0,1fr));max-width:1080px}#menu>.card{max-width:1120px}
@media(max-width:900px){#menu .modes{grid-template-columns:minmax(0,1fr)}}
.mode.lr{border-color:rgba(180,108,255,.55);background:linear-gradient(180deg,rgba(120,70,200,.22),rgba(20,16,32,.5))}
.mode.lr .mt{color:#d6b4ff}
#lrBots{margin:0 0 10px;font:600 14px Rajdhani,sans-serif;background:rgba(0,0,0,.35);color:var(--ink);border:1px solid rgba(255,255,255,.25);padding:6px 8px}
#lrFuelBox{margin-top:8px}#lrFuel{background:linear-gradient(90deg,#7a5cff,#7af0ff)}
body:not(.rush) #lrFuelBox, body:not(.rush) #lrMini{display:none}
body.rush #llGen, body.rush #llFlares, body.rush #llPrompt, body.rush #flashhint{display:none}
#lrJetGlow{position:fixed;left:0;right:0;bottom:0;height:22vh;pointer-events:none;opacity:0;transition:opacity .12s;
  background:radial-gradient(ellipse at 50% 120%,rgba(150,120,255,.55),rgba(80,200,255,.18) 45%,transparent 70%)}
#lrDead{position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);text-align:center;opacity:0;transition:opacity .2s;pointer-events:none;text-shadow:0 2px 12px rgba(0,0,0,.8)}
#lrDead b{display:block;font-size:54px;letter-spacing:.3em;color:#ff7a5a}#lrDead span{display:block;font-size:20px;letter-spacing:.12em}
#lrDead i{font-style:normal;font-weight:700}#lrDead small{display:block;margin-top:8px;font-size:14px;letter-spacing:.25em;opacity:.8}#lrDead em{font-style:normal}
#lrMini{position:fixed;right:clamp(16px,3vw,44px);top:150px;font-size:14px;letter-spacing:.08em;min-width:150px}
#lrMini div{display:flex;gap:8px;padding:2px 8px;background:rgba(0,0,0,.35);margin-top:3px}#lrMini div.you{outline:1px solid rgba(255,210,122,.6)}
#lrMini span{opacity:.6;width:12px}#lrMini b{flex:1}#lrMini em{font-style:normal;font-weight:700}
#lrBoard{display:none;position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);background:rgba(10,10,18,.82);border:1px solid rgba(180,108,255,.4);padding:16px 22px;min-width:320px;z-index:5}
#lrBoard h3,#lrOver h3{margin:0 0 10px;letter-spacing:.3em;font-size:14px;opacity:.8;text-align:center}
#lrBoard table,#lrOver table{width:100%;border-collapse:collapse;font-size:17px}#lrBoard td,#lrBoard th,#lrOver td,#lrOver th{padding:4px 10px;text-align:left}
#lrBoard tr.you,#lrOver tr.you{background:rgba(255,210,122,.14)}th{opacity:.6;font-size:12px;letter-spacing:.2em}
#lrOver{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(8,6,16,.72);z-index:6}
#lrOver.hide{display:none}#lrOver .card{min-width:360px;max-width:520px}
#lrOverTitle{font-size:40px;font-weight:700;letter-spacing:.18em;color:#d6b4ff;text-align:center}
#lrOverSub{text-align:center;letter-spacing:.15em;opacity:.85;margin-bottom:14px}#lrOverXp{margin:14px 0;text-align:center;letter-spacing:.1em;color:#9fd4ff}
#lrOver .row{display:flex;gap:10px;justify-content:center}`;
  document.head.appendChild(css);
  const modes = document.querySelector('#menu .modes');
  modes.insertAdjacentHTML('beforeend', `<div class="mode lr"><div class="mt">LUMEN RUSH</div>
    <div class="md">Jetpack free-for-all against bot pilots in the Lantern Spire. Fly, grab guns, dual-wield, first to ${LR.KILLS}.</div>
    <select id="lrBots" aria-label="Number of bots"><option value="3">3 bots</option><option value="5" selected>5 bots</option><option value="7">7 bots</option></select><br>
    <button class="btn" id="lrPlay">Fly</button></div>`);
  ge('lrPlay').addEventListener('click', lrStart);
  const ctl = document.querySelector('#menu .ctl ul');
  if (ctl) ctl.insertAdjacentHTML('beforeend', '<li><kbd>HOLD SPACE IN AIR</kbd>Lumen pack jetpack (Rush)</li><li><kbd>V / MIDDLE CLICK</kbd>Melee strike (Rush)</li>');
  ge('stf').parentElement.insertAdjacentHTML('afterend', '<div id="lrFuelBox"><div class="lbl" id="lrFuelLbl">LUMEN PACK</div><div class="bar"><i id="lrFuel"></i></div></div>');
  ge('hud').insertAdjacentHTML('beforeend', '<div id="lrJetGlow"></div><div id="lrDead"></div><div id="lrMini"></div><div id="lrBoard"></div>');
  document.body.insertAdjacentHTML('beforeend', `<div id="lrOver" class="hide"><div class="card"><div id="lrOverTitle"></div><div id="lrOverSub"></div>
    <table><thead><tr><th>#</th><th>PILOT</th><th>KILLS</th><th>DEATHS</th></tr></thead><tbody id="lrOverRows"></tbody></table>
    <div id="lrOverXp"></div><div class="row"><button class="btn" id="lrAgain">Fly again</button><button class="ghost" id="lrMenuBtn">Menu</button></div></div></div>`);
  ge('lrAgain').addEventListener('click', lrStart);
  ge('lrMenuBtn').addEventListener('click', () => { lrExit(); A.mode = 'menu'; llMenu(); });
})();

window.__game.rush = LR;
window.__game.rushStart = lrStart;
window.__game.rushExit = lrExit;
window.__game.rushHit = (b, dmg, head) => lrShotBot(b, b, dmg, head);
