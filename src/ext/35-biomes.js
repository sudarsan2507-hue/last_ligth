// Each map gets its own environment instead of one forest reskinned:
//   Ruined Outpost  -> storm forest: rain, wet ground, lightning
//   Relay Ridge     -> industrial yard: smog, gravel, smokestacks and tanks on the skyline
//   Sawmill         -> frozen sawmill: snow ground, frosted trees, snowfall
//   Flooded Quarry  -> desert: sand, cacti, mesas, dust in the air
// The bundle's world (Dn) exposes its sky/fog/light palette (pal: 3 stops for day, dusk, night),
// trees, rocks and ground; setTimeOfDay is wrapped so each biome remaps time and scales fog/sun.
// Nothing here adds or removes lights, so no shader recompiles on map change.

const LLB_HEX = (a) => a.map((h) => new Be(h));
const LLB = {
  storm: {
    pal: {
      fog: [0x6f7a80, 0x3f474e, 0x0d1116], top: [0x4a555e, 0x262d35, 0x05070a], hor: [0x7d878d, 0x4a5258, 0x101418],
      low: [0x4a5055, 0x2a2e33, 0x080a0c], hemiS: [0x9aa8b4, 0x5e6a78, 0x1e2836], hemiG: [0x3a4030, 0x262a22, 0x0a0c0a],
      sunC: [0xc8d0d8, 0x9aa0b0, 0x40506a],
    },
    k: [0.25, 1], fog: 1.35, sun: 0.45, hemi: 1.1, grass: true, trees: true, rocks: 0x55595a,
    ground: 'forest', groundRough: 0.55, weather: 'rain', lightning: true,
  },
  yard: {
    pal: {
      fog: [0xa59683, 0x6e5a48, 0x1a1512], top: [0x7c8590, 0x4a4040, 0x07080b], hor: [0xc8ad8a, 0x8c6648, 0x1c1612],
      low: [0x6b6258, 0x3c342c, 0x0b0a09], hemiS: [0xc0b8a8, 0x8a7868, 0x2a2826], hemiG: [0x4a4238, 0x2e2822, 0x0c0b0a],
      sunC: [0xffd8a0, 0xff9a50, 0x506080],
    },
    k: [0.12, 1], fog: 1.45, sun: 0.85, hemi: 1, grass: false, trees: false, rocks: 0x6a6660,
    ground: 'gravel', groundRough: 0.95, weather: 'dust', props: 'industry',
  },
  snow: {
    pal: {
      fog: [0xd6dde6, 0x9aa6b8, 0x1a2230], top: [0x8fa6c0, 0x56688a, 0x05080f], hor: [0xdfe6ee, 0xa8b0c4, 0x1c2434],
      low: [0xc8d0d8, 0x7a8494, 0x0c1018], hemiS: [0xdce6f2, 0x9aa8c0, 0x2a3650], hemiG: [0xb8c0c8, 0x6a7280, 0x141820],
      sunC: [0xfff2e0, 0xffc8a0, 0x6a80b0],
    },
    k: [0.05, 1], fog: 1.55, sun: 0.75, hemi: 1.05, grass: false, trees: true, frost: 0.55, rocks: 0x9aa2aa,
    ground: 'snow', groundRough: 0.7, weather: 'snow',
  },
  desert: {
    pal: {
      fog: [0xd8c09a, 0xc08a5a, 0x1e1820], top: [0x4f86c4, 0x3a4a7a, 0x06070f], hor: [0xe8d2a8, 0xe09a60, 0x241c22],
      low: [0xc0a47a, 0x7a5a3c, 0x0e0b0a], hemiS: [0xfff0d8, 0xd0a080, 0x2a2840], hemiG: [0xa08050, 0x5a4030, 0x100c0a],
      sunC: [0xfff0d0, 0xff9848, 0x5a6aa0],
    },
    k: [0, 0.9], fog: 0.55, sun: 1.25, hemi: 1, grass: false, trees: false, rocks: 0xb08a62,
    ground: 'sand', groundRough: 1, weather: 'dust', props: 'desert',
  },
  // Lumen Rush arena: violet dusk over bare gravel, no trees in the way of jetpacks
  rift: {
    pal: {
      fog: [0x3c3254, 0x2c2444, 0x120e1c], top: [0x1e1a3c, 0x161234, 0x06050f], hor: [0x8a5278, 0x6a3a64, 0x1a1020],
      low: [0x2c2436, 0x1e1828, 0x0a080e], hemiS: [0xa89cd8, 0x8a80b8, 0x2a2848], hemiG: [0x403446, 0x2e2436, 0x0e0c12],
      sunC: [0xffb8a0, 0xff9480, 0x6070c0],
    },
    k: [0.35, 0.35], fog: 0.7, sun: 0.85, hemi: 1.35, grass: false, trees: false, rocks: 0x5a5068,
    ground: 'gravel', groundRough: 0.9, weather: 'none',
  },
};
const LLB_FOR_MAP = { outpost: 'storm', ridge: 'yard', sawmill: 'snow', quarry: 'desert', spire: 'rift' };
for (const b of Object.values(LLB)) for (const k in b.pal) b.pal[k] = LLB_HEX(b.pal[k]);

const LLB_STATE = {
  id: null, cur: LLB.storm, treePos: Dn.treePos, groundMap: Dn.ground.material.map, tex: {},
  grass: jt.children.find((o) => o.isInstancedMesh && o.frustumCulled === false),
  flash: 0, nextFlash: 6, thunderAt: -1, props: {}, weather: {},
};

// ---- ground textures: CC0 photo textures from Poly Haven (tex/*.jpg), canvas fallback while loading ----
const LLB_PHOTO = { forest: 140, gravel: 120, snow: 120, sand: 60 }; // repeat across the 420 m ground
function llbPhoto(kind) {
  const S = LLB_STATE;
  if (S.tex['p_' + kind]) return S.tex['p_' + kind];
  const rec = { col: null, nrm: null, ready: 0 };
  for (const part of ['col', 'nrm']) {
    const img = new Image();
    const t = new cr(img);
    t.wrapS = t.wrapT = jr; t.repeat.set(LLB_PHOTO[kind], LLB_PHOTO[kind]); t.anisotropy = 8;
    if (part === 'col') t.colorSpace = $e;
    img.onload = () => { t.needsUpdate = true; if (++rec.ready === 2 && LLB_STATE.cur.ground === kind) llbGround(); };
    img.src = `tex/${kind}_${part}.jpg`;
    rec[part] = t;
  }
  return (S.tex['p_' + kind] = rec);
}
function llbGround() {
  const b = LLB_STATE.cur, gm = Dn.ground.material, P = llbPhoto(b.ground);
  const map = P.ready === 2 ? P.col : b.ground === 'forest' ? LLB_STATE.groundMap : llbGroundTex(b.ground);
  const nrm = P.ready === 2 ? P.nrm : null;
  if (!!gm.normalMap !== !!nrm) gm.needsUpdate = true;
  gm.map = map; gm.normalMap = nrm;
  if (gm.normalScale) gm.normalScale.set(1.2, 1.2);
}
function llbGroundTex(kind) {
  if (LLB_STATE.tex[kind]) return LLB_STATE.tex[kind];
  const rnd = Ms(kind.length * 31 + 5);
  const draw = {
    gravel: (c, n) => {
      c.fillStyle = '#5d5953'; c.fillRect(0, 0, n, n);
      for (let i = 0; i < 22000; i++) { const v = 60 + rnd() * 70 | 0; c.fillStyle = `rgba(${v},${v - 4},${v - 9},0.55)`; c.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 3, 1 + rnd() * 3); }
    },
    snow: (c, n) => {
      c.fillStyle = '#e6ecf2'; c.fillRect(0, 0, n, n);
      for (let i = 0; i < 9000; i++) { const v = 205 + rnd() * 50 | 0; c.fillStyle = `rgba(${v - 8},${v - 3},${v},0.5)`; c.fillRect(rnd() * n, rnd() * n, 2 + rnd() * 3, 1 + rnd() * 2); }
    },
    sand: (c, n) => {
      c.fillStyle = '#c9a877'; c.fillRect(0, 0, n, n);
      for (let i = 0; i < 16000; i++) { const v = rnd(); c.fillStyle = `rgba(${170 + v * 60 | 0},${135 + v * 50 | 0},${90 + v * 40 | 0},0.45)`; c.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 2, 1 + rnd() * 2); }
    },
  }[kind];
  return (LLB_STATE.tex[kind] = Sl(256, draw, 70));
}
for (const k of Object.keys(LLB_PHOTO)) llbPhoto(k); // start loading all four now

// ---- weather: one Points cloud per kind, wrapped in a box that follows the camera ----
function llbStreakTex(snow) {
  return Sl(64, (c, n) => {
    if (snow) {
      const g = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, n, n);
    } else {
      const g = c.createLinearGradient(0, 0, 0, n);
      g.addColorStop(0, 'rgba(200,215,230,0)'); g.addColorStop(0.5, 'rgba(200,215,230,0.9)'); g.addColorStop(1, 'rgba(200,215,230,0)');
      c.fillStyle = g; c.fillRect(n / 2 - 1.5, 0, 3, n);
    }
  });
}
const LLB_WX = {
  rain: { count: 5000, box: [36, 22, 36], vel: [0.8, -24, 0.3], size: 0.5, color: 0xb8c8d8, opacity: 0.55, snow: false },
  snow: { count: 3500, box: [40, 20, 40], vel: [0.4, -1.4, 0.2], size: 0.13, color: 0xffffff, opacity: 0.9, snow: true, wobble: 0.6 },
  dust: { count: 900, box: [44, 12, 44], vel: [1.2, -0.05, 0.5], size: 0.07, color: 0xd8c0a0, opacity: 0.5, snow: true, wobble: 0.3 },
};
for (const [kind, w] of Object.entries(LLB_WX)) {
  const pos = new Float32Array(w.count * 3), rnd = Ms(kind.length * 7);
  for (let i = 0; i < w.count; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = (rnd() - 0.5) * w.box[k];
  const geo = new Nt();
  geo.setAttribute('position', new tt(pos, 3));
  const pts = new ta(geo, new lr({ color: w.color, size: w.size, map: llbStreakTex(w.snow), transparent: true, opacity: w.opacity, depthWrite: false, fog: true }));
  pts.frustumCulled = false; pts.visible = false;
  jt.add(pts);
  LLB_STATE.weather[kind] = { pts, w, last: it(), t: 0 };
}

function llbWeatherFrame(dt) {
  const kind = LLB_STATE.cur.weather, W = LLB_STATE.weather[kind];
  if (!W) return;
  const cam = Me.getWorldPosition(pn), w = W.w, p = W.pts.geometry.attributes.position, a = p.array;
  const dx = cam.x - W.last.x, dy = cam.y - W.last.y, dz = cam.z - W.last.z;
  W.last.copy(cam); W.t += dt;
  const moved = Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 20; // teleport: don't smear
  const hx = w.box[0] / 2, hy = w.box[1] / 2, hz = w.box[2] / 2;
  for (let i = 0; i < a.length; i += 3) {
    const wob = w.wobble ? Math.sin(W.t * 1.3 + i) * w.wobble : 0;
    let x = a[i] + (w.vel[0] + wob) * dt - (moved ? 0 : dx);
    let y = a[i + 1] + w.vel[1] * dt - (moved ? 0 : dy);
    let z = a[i + 2] + (w.vel[2] + wob * 0.5) * dt - (moved ? 0 : dz);
    if (x < -hx) x += w.box[0]; else if (x > hx) x -= w.box[0];
    if (y < -hy) y += w.box[1]; else if (y > hy) y -= w.box[1];
    if (z < -hz) z += w.box[2]; else if (z > hz) z -= w.box[2];
    a[i] = x; a[i + 1] = y; a[i + 2] = z;
  }
  p.needsUpdate = true;
  W.pts.position.copy(cam);
}

// ---- skyline props (no collision, outside the play area) ----
function llbBuildIndustry() {
  const g = new cn(), dark = new ot({ color: 0x3a3936, roughness: 0.9 }), rust = new ot({ color: 0x5e3f2e, roughness: 0.8, metalness: 0.3 });
  const glow = new un({ map: jn('rgba(255,80,60,1)', 'rgba(255,40,30,0.4)'), blending: Nn, depthWrite: false, fog: false, color: 0xffffff });
  const rnd = Ms(91);
  for (let i = 0; i < 9; i++) { // smokestacks
    const a = rnd() * 6.28, r = 70 + rnd() * 60, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 28 + rnd() * 30;
    const m = new Ne(new Xt(1.6, 2.6, h, 12), dark); m.position.set(x, It(x, z) + h / 2, z); g.add(m);
    const s = new Tn(glow); s.position.set(x, It(x, z) + h + 0.5, z); s.scale.setScalar(3); s.userData.blink = rnd() * 6; g.add(s);
  }
  for (let i = 0; i < 12; i++) { // tanks and halls
    const a = rnd() * 6.28, r = 55 + rnd() * 80, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (i % 2) { const m = new Ne(new Xt(6, 6, 9, 20), rust); m.position.set(x, It(x, z) + 4.5, z); g.add(m); }
    else { const w = 14 + rnd() * 16, h = 8 + rnd() * 8; const m = new Ne(new Ke(w, h, 10 + rnd() * 10), dark); m.position.set(x, It(x, z) + h / 2, z); m.rotation.y = rnd() * 3; g.add(m); }
  }
  return g;
}
function llbBuildDesert() {
  const g = new cn(), cactus = new ot({ color: 0x4e6b3a, roughness: 0.85 }), stone = new ot({ color: 0xa8714a, roughness: 1, flatShading: true });
  const rnd = Ms(57), D = new xt(), q = new ai(), sc = it(), N = 70;
  const trunk = new wi(new Xt(0.32, 0.38, 1, 8), cactus, N), arm = new wi(new Xt(0.22, 0.24, 1, 8), cactus, N * 2);
  let n = 0, na = 0;
  while (n < N) {
    const a = rnd() * 6.28, r = 32 + rnd() * 120, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 2.5 + rnd() * 3, y = It(x, z);
    q.setFromAxisAngle(it(0, 1, 0), rnd() * 6.28);
    D.compose(it(x, y + h / 2, z), q, sc.set(1, h, 1)); trunk.setMatrixAt(n, D);
    for (const side of [-1, 1]) {
      const ah = 0.8 + rnd() * 1.2, off = it(side * 0.48, 0, 0).applyQuaternion(q);
      D.compose(it(x + off.x, y + h * (0.45 + rnd() * 0.3) + ah / 2, z + off.z), q, sc.set(1, ah, 1)); arm.setMatrixAt(na++, D);
    }
    n++;
  }
  g.add(trunk, arm);
  for (let i = 0; i < 9; i++) { // mesas on the horizon
    const a = (i / 9) * 6.28 + rnd(), r = 170 + rnd() * 60, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 18 + rnd() * 26, w = 20 + rnd() * 30;
    const m = new Ne(new Xt(w * 0.8, w, h, 7), stone); m.position.set(x, It(x, z) + h / 2 - 2, z); m.rotation.y = rnd() * 3; g.add(m);
  }
  return g;
}
for (const [kind, build] of [['industry', llbBuildIndustry], ['desert', llbBuildDesert]]) {
  const g = build(); g.visible = false; jt.add(g); LLB_STATE.props[kind] = g;
}

// ---- apply a map's biome ----
function llBiomeApply(mapId) {
  const id = LLB_FOR_MAP[mapId] || 'storm', b = LLB[id], S = LLB_STATE;
  S.id = id; S.cur = b;
  for (const k in b.pal) for (let i = 0; i < 3; i++) Dn.pal[k][i].copy(b.pal[k][i]);
  for (const t of Dn.trees) t.visible = b.trees;
  // foliage: snow frosts the per-tree colours toward white; other biomes restore them
  for (const t of Dn.trees.slice(1)) {
    const ic = t.instanceColor; if (!ic) continue;
    if (!ic.userData) ic.userData = {};
    if (!ic.userData.home) ic.userData.home = ic.array.slice();
    const h = ic.userData.home, f = b.frost || 0;
    for (let i = 0; i < h.length; i += 3) { ic.array[i] = h[i] + (0.78 - h[i]) * f; ic.array[i + 1] = h[i + 1] + (0.84 - h[i + 1]) * f; ic.array[i + 2] = h[i + 2] + (0.88 - h[i + 2]) * f; }
    ic.needsUpdate = true;
    t.material.color.setHex(f ? 0xffffff : 0x2f4a28); // bundle's foliage colour, or white so the frost shows
  }
  Dn.treePos = b.trees ? S.treePos : [];
  Dn.rocks.material.color.setHex(b.rocks);
  if (S.grass) S.grass.visible = b.grass;
  const gm = Dn.ground.material;
  llbGround();
  gm.roughness = b.groundRough;
  gm.metalness = b.ground === 'forest' ? 0.05 : 0; // wet sheen in the storm
  for (const [k, W] of Object.entries(S.weather)) W.pts.visible = k === b.weather;
  for (const [k, g] of Object.entries(S.props)) g.visible = k === b.props;
  const W = S.weather[b.weather]; if (W) W.last.copy(Me.getWorldPosition(pn));
  Dn.setTimeOfDay(A.mode === 'play' ? A.dayK : 0.15);
}

// time remap and fog/sun scale per biome; lightning in the storm
const llbBaseTOD = Dn.setTimeOfDay;
Dn.setTimeOfDay = function (K) {
  const b = LLB_STATE.cur;
  llbBaseTOD(b.k[0] + Math.max(0, Math.min(1, K)) * (b.k[1] - b.k[0]));
  jt.fog.density *= b.fog;
  Dn.sun.intensity *= b.sun;
  Dn.hemi.intensity *= b.hemi * (1 + LLB_STATE.flash * 3);
};

function llBiomeFrame(dt) {
  const S = LLB_STATE, b = S.cur;
  llbWeatherFrame(dt);
  if (b.lightning && A.mode === 'play') {
    S.nextFlash -= dt;
    if (S.nextFlash <= 0) { S.flash = 1; S.nextFlash = 9 + Math.random() * 14; S.thunderAt = 0.6 + Math.random() * 1.4; }
    if (S.thunderAt > 0 && (S.thunderAt -= dt) <= 0) { try { pt.boom(Me.getWorldPosition(it()).add(it(45, 25, -30))); } catch {} }
  }
  // double flicker, then fade
  S.flash = Math.max(0, S.flash - dt * 3.2);
  if (b.props === 'industry') for (const s of S.props.industry.children) if (s.isSprite) s.visible = Math.sin(A.time * 2 + s.userData.blink) > 0;
}

window.__game.biome = LLB_STATE;
