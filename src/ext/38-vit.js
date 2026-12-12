// VIT CHENNAI: the real VIT Chennai campus as a Survival map.
// Built in Blender (blender/vit_campus.py) from OpenStreetMap data (© OpenStreetMap contributors, ODbL),
// plus 12 buildings OpenStreetMap is missing, traced from Esri World Imagery. The model is
// models/vit_campus.glb, read with the GLB reader in 47-glb.js; names, trees, spawns and the campus
// boundary are in models/vit_campus.json.
//
// While the campus is loaded: It() (terrain height) returns 0 because the campus is flat, the 'campus'
// biome hides the forest terrain, trees, rocks and grass, the campus boundary replaces the round bounds,
// drones fly above the academic blocks, and windows light up after dusk.
// Campus coordinates are metres east (x) and south (z); VIT.off moves the Gazebo lawns to the origin.

const VIT = { on: false, meta: null, asset: null, ready: null, vis: null, winMats: [], trees: [], lastIn: null, loc: null, off: [170, -110] };
LLMAPS.vit = { name: 'VIT Chennai', desc: 'The real VIT Chennai campus: AB1 to AB4, library, Gazebo, hostels and grounds, from OpenStreetMap and satellite imagery' };
LLB.campus = {
  pal: {
    fog: LLB_HEX([0xa88a7c, 0x5b4a5a, 0x10141f]), top: LLB_HEX([0x22304d, 0x151d36, 0x03050b]), hor: LLB_HEX([0xdb8f66, 0x8a4a48, 0x10131d]),
    low: LLB_HEX([0x8c7368, 0x3c3038, 0x0a0c12]), hemiS: LLB_HEX([0xa8b4d0, 0x6a6a90, 0x2a3550]), hemiG: LLB_HEX([0x5a4a34, 0x3a2e28, 0x0c0c10]),
    sunC: LLB_HEX([0xffb98a, 0xff7a4a, 0x5070b0]),
  },
  k: [0.1, 1], fog: 0.4, sun: 1, hemi: 1.05, grass: false, trees: false, rocks: 0x6a6660,
  ground: 'gravel', groundRough: 0.95, weather: 'none', props: 'none',
};
LLB_FOR_MAP.vit = 'campus';

// ---- data ----
const vitP = ([x, z]) => [x + VIT.off[0], z + VIT.off[1]]; // campus metres -> world
function vitInPoly(x, z, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi + 1e-9) + xi) c = !c;
  }
  return c;
}
VIT.ready = Promise.all([
  fetch('models/vit_campus.glb').then((r) => { if (!r.ok) throw new Error('vit_campus.glb ' + r.status); return r.arrayBuffer(); }),
  fetch('models/vit_campus.json').then((r) => { if (!r.ok) throw new Error('vit_campus.json ' + r.status); return r.json(); }),
]).then(([buf, meta]) => {
  // move every coordinate in the layout into world space once
  meta.boundary = meta.boundary.map(vitP);
  for (const b of meta.buildings) { b.poly = b.poly.map(vitP); b.c = vitP(b.c); }
  for (const L of meta.labels) { L.c = vitP(L.c); if (L.poly) L.poly = L.poly.map(vitP); }
  meta.trees = meta.trees.map(vitP);
  meta.survivalStart = vitP(meta.survivalStart);
  meta.pickups = meta.pickups.map(([, x, z]) => vitP([x, z]));
  VIT.meta = meta;
  VIT.asset = vmGlbParse(buf);
  if (VIT.on) llSetMap('vit'); // the map was picked before the model arrived
}).catch((e) => console.warn('VIT Chennai map failed to load', e));

// ---- materials: windows that tile one floor at a time, asphalt with markings, grass, water ----
function vitCanvas(n, draw) {
  const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n);
  const t = new cr(c); t.wrapS = t.wrapT = jr; t.colorSpace = 'srgb'; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function vitWindows(kind, lit) { // 4x4 tiles; each tile is 3 m wide and one 3.6 m floor tall
  const rnd = Ms(kind.length * 7 + (lit ? 1 : 0));
  return vitCanvas(512, (g, s) => {
    const t = s / 4;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * t, y = j * t, w = kind === 'hostel' ? [x + 30, y + 26, t - 60, t - 52] : [x + 8, y + 30, t - 16, t - 58];
      if (lit) { g.fillStyle = '#000'; g.fillRect(x, y, t, t); if (rnd() < 0.42) { g.fillStyle = rnd() < 0.5 ? '#ffcf8a' : '#fff1d6'; g.fillRect(...w); } continue; }
      g.fillStyle = kind === 'hostel' ? '#bd9f86' : kind === 'other' ? '#a8a39a' : '#d6cdb9'; g.fillRect(x, y, t, t);
      const gr = g.createLinearGradient(w[0], w[1], w[0] + w[2], w[1] + w[3]);
      gr.addColorStop(0, '#2d3a48'); gr.addColorStop(0.55, '#5d6f80'); gr.addColorStop(1, '#25303b');
      g.fillStyle = gr; g.fillRect(...w); g.strokeStyle = '#e8e2d6'; g.lineWidth = 4; g.strokeRect(...w);
      if (kind !== 'hostel') { g.fillStyle = '#e8e2d6'; for (let k = 1; k < 3; k++) g.fillRect(w[0] + w[2] * k / 3 - 2, w[1], 4, w[3]); }
      else { g.fillStyle = '#6b5a4c'; g.fillRect(x + 22, y + t - 30, t - 44, 6); }
    }
  });
}
function vitMaterial(name) {
  const M = VIT.mats || (VIT.mats = {});
  if (M[name]) return M[name];
  let m;
  if (name.startsWith('Wall_')) {
    const kind = name === 'Wall_Hostel' ? 'hostel' : name === 'Wall_Other' ? 'other' : 'academic';
    const map = vitWindows(kind, false), em = vitWindows(kind, true);
    for (const t of [map, em]) { t.repeat.set(0.25, 0.25); t.flipY = false; }
    m = new ot({ map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.82 });
    VIT.winMats.push(m);
  } else if (name === 'Road') {
    const rnd = Ms(4);
    const t = vitCanvas(256, (g, s) => {
      g.fillStyle = '#2a2a2c'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 5000; i++) { const v = 30 + rnd() * 40 | 0; g.fillStyle = `rgb(${v},${v},${v + 2})`; g.fillRect(rnd() * s, rnd() * s, 2, 2); }
      g.fillStyle = 'rgba(230,225,210,.75)'; g.fillRect(6, 0, 6, s); g.fillRect(s - 12, 0, 6, s);
      g.fillStyle = 'rgba(240,200,80,.8)'; g.fillRect(s / 2 - 3, 0, 6, s * 0.55);
    });
    t.flipY = false;
    m = new ot({ map: t, roughness: 0.92 });
  } else if (name === 'Water' || name === 'Pool') {
    m = new ot({ color: name === 'Pool' ? 0x3aa6bd : 0x1d3d48, metalness: 0.25, roughness: 0.22 });
  } else {
    const C = { Ground_Grass: 0x3b4d22, Ground_Scrub: 0x5c5538, Pitch: 0x3f6a2a, Farm: 0x4f5726, Track: 0x8a3524, Court: 0x2f6a72, Parking: 0x4a4a4a,
      Path: 0x7a7066, Roof: 0x6c6a66, Plinth: 0x4d4844, Pillar: 0xcfc9be, Canopy: 0x9a4a30 }[name];
    m = new ot({ color: C ?? 0x888888, roughness: 0.95 });
    if (name.startsWith('Ground') || name === 'Pitch' || name === 'Farm') {
      const rnd = Ms(name.length);
      m.map = vitCanvas(256, (g, s) => {
        g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, s, s);
        for (let i = 0; i < 9000; i++) { const v = 150 + rnd() * 105 | 0; g.fillStyle = `rgba(${v},${v},${v},.7)`; g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 2, 2 + rnd() * 3); }
      });
      m.map.repeat.set(2, 2);
    }
  }
  m.name = 'vit_' + name;
  return (M[name] = m);
}

// ---- the map builder (registered with 30-maps.js) ----
LLMAP_BUILD.vit = function vitBuild(g) {
  const meta = VIT.meta, asset = VIT.asset;
  if (!meta || !asset) return { spawn: [0, 15], lamps: [[0, 0]], pickups: [[0, 5]], bounds: 60 }; // still loading
  const { json, acc } = asset;
  const nodeGroup = (nd) => {
    const o = new cn(); o.name = nd.name || '';
    if (nd.translation) o.position.fromArray(nd.translation);
    if (nd.rotation) o.quaternion.fromArray(nd.rotation);
    if (nd.scale) o.scale.fromArray(nd.scale);
    o.position.x += VIT.off[0]; o.position.z += VIT.off[1];
    for (const pr of json.meshes[nd.mesh].primitives) {
      const geo = new VM_GLB_GEO();
      for (const [k, name] of [['POSITION', 'position'], ['NORMAL', 'normal'], ['TEXCOORD_0', 'uv']]) {
        if (pr.attributes[k] === undefined) continue;
        const a = acc(pr.attributes[k]); geo.setAttribute(name, new VM_GLB_ATTR(a.arr, a.n, a.norm));
      }
      if (pr.indices !== undefined) { const a = acc(pr.indices); geo.setIndex(new VM_GLB_ATTR(a.arr, 1)); }
      geo.computeBoundingSphere();
      const m = new Ne(geo, vitMaterial(pr.material !== undefined ? json.materials[pr.material].name : ''));
      const solid = o.name.startsWith('Bld_');
      m.castShadow = solid; m.receiveShadow = true;
      o.add(m);
    }
    return o;
  };
  for (const ni of json.scenes[json.scene || 0].nodes) {
    const nd = json.nodes[ni];
    if (nd.mesh === undefined) continue;
    const o = nodeGroup(nd);
    if (!o.name.startsWith('Bld_')) o.userData.noCollide = true; // ground, roads and grounds are visual only
    g.add(o);
  }
  // campus trees (instanced) and the section names: visual only
  const Inst = Dn.trees[0].constructor, n = meta.trees.length, rnd = Ms(11), tmp = new cn();
  const trunks = new Inst(new Xt(0.22, 0.38, 1, 7), new ot({ color: 0x4a3626, roughness: 1 }), n);
  const crowns = new Inst(Dn.rocks.geometry, new ot({ color: 0x2c4a22, roughness: 1, flatShading: true }), n * 2);
  meta.trees.forEach(([x, z], i) => {
    const h = 4 + rnd() * 3, w = 2.6 + rnd() * 1.8, ry = rnd() * 6.28;
    tmp.rotation.set(0, ry, 0);
    tmp.position.set(x, h / 2, z); tmp.scale.set(1, h, 1); tmp.updateMatrix(); trunks.setMatrixAt(i, tmp.matrix);
    tmp.position.set(x, h + w * 0.45, z); tmp.scale.set(w, w * 0.75, w); tmp.updateMatrix(); crowns.setMatrixAt(i * 2, tmp.matrix);
    tmp.position.set(x + (rnd() - 0.5) * 2, h + w * 0.85, z + (rnd() - 0.5) * 2); tmp.scale.set(w * 0.7, w * 0.6, w * 0.7); tmp.updateMatrix(); crowns.setMatrixAt(i * 2 + 1, tmp.matrix);
    const c = new Be().setHSL(0.24 + rnd() * 0.07, 0.38, 0.16 + rnd() * 0.1); crowns.setColorAt(i * 2, c); crowns.setColorAt(i * 2 + 1, c);
  });
  for (const im of [trunks, crowns]) { im.castShadow = im.receiveShadow = true; im.userData.noCollide = true; g.add(im); }
  for (const L of meta.labels) {
    const k = L.k || 'bld', sc = k === 'zone' ? 3 : k === 'area' ? 0.62 : 1;
    const tex = vitCanvas(512, (c) => {
      c.clearRect(0, 0, 512, 512); c.font = '700 64px Rajdhani, Arial, sans-serif'; c.textAlign = 'center';
      const tw = c.measureText(L.t).width + 50;
      c.fillStyle = 'rgba(10,12,16,.55)'; c.fillRect(256 - tw / 2, 210, tw, 92);
      c.fillStyle = k === 'zone' ? '#3fb6c8' : k === 'area' ? '#7fe08a' : '#e87b4f'; c.fillRect(256 - tw / 2, 296, tw, 6);
      c.fillStyle = '#f2ebe0'; c.fillText(L.t, 256, 280);
    });
    tex.wrapS = tex.wrapT = 1001; // clamp
    const sp = new Tn(new un({ map: tex, transparent: true, depthWrite: false, opacity: k === 'zone' ? 0.6 : 1 }));
    sp.scale.set(24 * sc, 24 * sc, 1); sp.position.set(L.c[0], L.y + (k === 'bld' ? 3 : 0), L.c[1]);
    sp.userData.noCollide = true; g.add(sp);
  }
  VIT.trees = meta.trees;
  const lamps = [[-170, 172], [-262, 140], [-205, 20], [-60, 120]].map(vitP);
  return { spawn: meta.survivalStart, lamps, pickups: meta.pickups, bounds: 5000 };
};

// ---- entering and leaving: flat terrain, hide the forest ground, campus trees for collisions ----
const vitIt0 = It;
It = function (x, z) { return VIT.on ? 0 : vitIt0(x, z); };
const vitSetMap0 = llSetMap;
llSetMap = function (id) {
  VIT.on = id === 'vit' && LLMAPS.vit != null;
  vitSetMap0(id);
  Dn.ground.visible = !VIT.on; Dn.rocks.visible = !VIT.on;
  if (VIT.on) { Dn.treePos = VIT.trees; const s = Z.collider.start; VIT.lastIn = [s.x, s.z]; }
  if (VIT.loc) VIT.loc.style.display = VIT.on ? 'block' : 'none';
};
window.__game.setMap = llSetMap;
// stay inside the campus wall: step back to the last spot that was inside it
const vitPhys0 = llPhys;
llPhys = function (dt) {
  vitPhys0(dt);
  if (!VIT.on || !VIT.meta) return;
  const s = Z.collider.start;
  if (vitInPoly(s.x, s.z, VIT.meta.boundary)) VIT.lastIn = [s.x, s.z];
  else if (VIT.lastIn) { Z.collider.translate(pn.set(VIT.lastIn[0] - s.x, 0, VIT.lastIn[1] - s.z)); Z.vel.x = Z.vel.z = 0; }
};
// drones cruise above the academic blocks (26-30 m) on campus
const vitWave0 = llMapWave;
llMapWave = function (w) {
  vitWave0(w);
  if (!VIT.on) return;
  for (const t of Object.keys(je.DRONE)) { const d = je.DRONE[t]; if (!d._alt) d._alt = d.alt.slice(); d.alt = [d._alt[0] + 24, d._alt[1] + 28]; }
};
// windows light up after dusk
const vitTOD0 = Dn.setTimeOfDay;
Dn.setTimeOfDay = function (K) {
  vitTOD0(K);
  const e = Math.max(0, (Math.max(0, Math.min(1, K)) - 0.35) / 0.65) * 1.8;
  for (const m of VIT.winMats) m.emissiveIntensity = e;
};
// where am I: inside a named ground, else next to a named block, plus the campus zone
const vitFrame0 = llBiomeFrame;
llBiomeFrame = function (dt) {
  vitFrame0(dt);
  if (!VIT.on || !VIT.meta) return;
  if (!VIT.loc) {
    document.body.insertAdjacentHTML('beforeend', '<div id="vitLoc" style="position:fixed;left:50%;top:96px;transform:translateX(-50%);margin-top:28px;font:600 13px Rajdhani,sans-serif;letter-spacing:.22em;color:#f2ebe0;opacity:.75;text-shadow:0 1px 6px rgba(0,0,0,.85);pointer-events:none;z-index:3"></div>');
    VIT.loc = ge('vitLoc');
  }
  const p = Me.getWorldPosition(pn), Ls = VIT.meta.labels;
  let here = Ls.find((L) => L.k === 'area' && L.poly && vitInPoly(p.x, p.z, L.poly));
  if (!here) { let nd = 45; for (const L of Ls) if (L.k === 'bld') { const d = Math.hypot(L.c[0] - p.x, L.c[1] - p.z); if (d < nd) { nd = d; here = L; } } }
  let zone = null, zd = 220; for (const L of Ls) if (L.k === 'zone') { const d = Math.hypot(L.c[0] - p.x, L.c[1] - p.z); if (d < zd) { zd = d; zone = L; } }
  VIT.loc.textContent = ['VIT CHENNAI', zone && zone.t, here && here.t].filter(Boolean).join(' · ');
  VIT.loc.style.display = A.mode === 'play' ? 'block' : 'none';
};
window.__game.vit = VIT;
