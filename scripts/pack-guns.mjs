// Packs the CC0 gun models in assets/models/quaternius-guns/*.obj into src/ext/45-gundata.js.
// Each model is split into its separate pieces (connected meshes), and each piece is sorted into
// a gun part (stock, lower, upper, handguard, barrel, optic, mag, carrier) so the viewmodel can
// animate the magazine and bolt and the loadout preview can assemble the gun part by part.
// Positions are converted to meters in gun space (x right, y up, -z toward the muzzle) and stored
// as base64 Int16 triangles per part and material.
// Run: node scripts/pack-guns.mjs && node scripts/inject-ext.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const DIR = new URL('../assets/models/quaternius-guns/', import.meta.url);

// Points are in the model's own units (x toward the muzzle, y up, z to the right).
const GUNS = {
  carbine: {
    file: 'AssaultRifle2_1', length: 0.92,
    mag: [0.92, -0.2], bolt: null,
    stockMaxX: -0.05, foreMinX: 1.1, opticMinY: 0.75, lowerMaxY: 0.5, barrelMaxH: 0.15,
    grip: [-0.02, 0.12], fore: [2.0, 0.46], sight: 0.93, muzzle: [3.61, 0.64], port: [0.55, 0.62],
  },
  smg: {
    file: 'SubmachineGun_2', length: 0.66,
    mag: [0.85, -0.35], bolt: null,
    stockMaxX: -0.2, foreMinX: 1.9, opticMinY: 0.78, lowerMaxY: 0.3, barrelMaxH: 0.15,
    grip: [0.15, -0.15], fore: [1.45, 0.1], sight: 0.95, muzzle: [2.25, 0.565], port: [0.7, 0.45],
  },
  longbow: {
    file: 'SniperRifle_1', length: 1.24,
    mag: null, bolt: [0.27, 0.24], magBox: [0.78, 1.08, -0.02, -0.3, 0.12], // no detachable mag in the model: add one
    stockMaxX: -9, foreMinX: 9, opticMinY: 0.3, lowerMaxY: 0.26, barrelMaxH: 0.2,
    grip: [-0.35, -0.3], fore: [1.9, -0.1], sight: 0.52, muzzle: [5.25, 0.265], port: [0.3, 0.27],
  },
  warden: {
    file: 'AssaultRifle2_2', length: 1.0,
    mag: [0.9, -0.2], bolt: null, drop: [[0.16, 0.86], [2.17, 0.85]], // iron sights go; the builder mounts a scope
    stockMaxX: -0.05, foreMinX: 1.95, opticMinY: 0.75, lowerMaxY: 0.5, barrelMaxH: 0.2,
    grip: [-0.02, 0.12], fore: [1.5, 0.44], sight: 1.08, muzzle: [3.26, 0.65], port: [0.55, 0.62],
  },
};

function loadObj(name) {
  const V = [], F = [];
  let mat = 'default';
  for (const line of readFileSync(new URL(name + '.obj', DIR), 'utf8').split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') V.push(p.slice(1, 4).map(Number));
    else if (p[0] === 'usemtl') mat = p[1];
    else if (p[0] === 'f') F.push({ idx: p.slice(1).map((s) => parseInt(s, 10) - 1), mat });
  }
  const mats = {};
  let cur;
  for (const line of readFileSync(new URL(name + '.mtl', DIR), 'utf8').split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'newmtl') cur = p[1];
    else if (p[0] === 'Kd') mats[cur] = p.slice(1, 4).map(Number);
  }
  return { V, F, mats };
}

// connected pieces: faces sharing a vertex index or a vertex position
function pieces(V, F) {
  const par = V.map((_, i) => i);
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (const { idx } of F) for (const j of idx.slice(1)) par[find(j)] = find(idx[0]);
  const seen = new Map();
  V.forEach((v, i) => {
    const k = v.map((c) => c.toFixed(5)).join();
    if (seen.has(k)) par[find(i)] = find(seen.get(k)); else seen.set(k, i);
  });
  const groups = new Map();
  F.forEach((f, fi) => { const r = find(f.idx[0]); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(fi); });
  return [...groups.values()].map((faces) => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const fi of faces) for (const i of F[fi].idx) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], V[i][k]); hi[k] = Math.max(hi[k], V[i][k]); }
    return { faces, lo, hi };
  });
}

function classify(c, g, magPiece, boltPiece) {
  if (c === magPiece) return 'mag';
  if (c === boltPiece) return 'carrier';
  if (c.hi[0] <= g.stockMaxX) return 'stock';
  if (c.lo[1] >= g.opticMinY) return 'optic';
  if (c.lo[0] >= g.foreMinX) return c.hi[1] - c.lo[1] < g.barrelMaxH ? 'barrel' : 'handguard';
  if (c.hi[1] <= g.lowerMaxY) return 'lower';
  return 'upper';
}

const nearest = (list, p) => list.reduce((best, c) => {
  const d = Math.hypot((c.lo[0] + c.hi[0]) / 2 - p[0], (c.lo[1] + c.hi[1]) / 2 - p[1]);
  return !best || d < best.d ? { c, d } : best;
}, null).c;


// Smooth normals with a crease angle (round surfaces stay smooth, hard edges stay crisp),
// box-projected UVs in meters for the detail textures, and an edge-wear factor per vertex
// (how far a vertex's neighbouring faces turn away from each other).
function llShade(trisByMat) {
  const CREASE = Math.cos((38 * Math.PI) / 180), key = (p) => p.map((v) => Math.round(v * 2e4)).join();
  const faces = [];
  for (const [mat, pts] of Object.entries(trisByMat)) for (let i = 0; i < pts.length; i += 3) {
    const [A, B, C] = [pts[i], pts[i + 1], pts[i + 2]];
    const e1 = [0, 1, 2].map((k) => B[k] - A[k]), e2 = [0, 1, 2].map((k) => C[k] - A[k]);
    const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const len = Math.hypot(...c) || 1e-12;
    faces.push({ mat, i, v: [A, B, C], n: c.map((x) => x / len), area: len / 2 });
  }
  const byPos = new Map();
  for (const f of faces) for (const v of f.v) { const k = key(v); if (!byPos.has(k)) byPos.set(k, []); byPos.get(k).push(f); }
  const out = {};
  for (const [mat, pts] of Object.entries(trisByMat)) out[mat] = { n: new Array(pts.length), uv: new Array(pts.length), w: new Array(pts.length) };
  for (const f of faces) {
    const ax = f.n.map(Math.abs), dom = ax[0] > ax[1] && ax[0] > ax[2] ? 0 : ax[1] > ax[2] ? 1 : 2;
    const [ua, va] = dom === 0 ? [2, 1] : dom === 1 ? [0, 2] : [0, 1];
    f.v.forEach((v, j) => {
      const adj = byPos.get(key(v));
      const sm = [0, 0, 0], all = [0, 0, 0];
      for (const g of adj) {
        const d = g.n[0] * f.n[0] + g.n[1] * f.n[1] + g.n[2] * f.n[2];
        for (let k = 0; k < 3; k++) { all[k] += g.n[k] * g.area; if (d > CREASE) sm[k] += g.n[k] * g.area; }
      }
      const sl = Math.hypot(...sm) || 1, al = Math.hypot(...all) || 1;
      const o = out[f.mat], idx = f.i + j;
      o.n[idx] = sm.map((x) => x / sl);
      const turn = 1 - (all[0] * f.n[0] + all[1] * f.n[1] + all[2] * f.n[2]) / al;
      o.w[idx] = Math.min(1, turn * 4);
      o.uv[idx] = [v[ua] * 8, v[va] * 8]; // one texture tile per 12.5 cm
    });
  }
  return out;
}

const out = {}, debug = {};
for (const [id, g] of Object.entries(GUNS)) {
  const { V, F, mats } = loadObj(g.file);
  const list = pieces(V, F);
  let minX = 1e9, maxX = -1e9;
  for (const v of V) { minX = Math.min(minX, v[0]); maxX = Math.max(maxX, v[0]); }
  const s = g.length / (maxX - minX);
  const x0 = g.grip[0] + 0.09 / s, y0 = g.sight - 0.066 / s; // grip ~9 cm behind the origin, sight line at y = 0.066
  const toGun = (p) => [p[2] * s, (p[1] - y0) * s, -(p[0] - x0) * s];
  const magPiece = g.mag ? nearest(list, g.mag) : null, boltPiece = g.bolt ? nearest(list, g.bolt) : null;
  const dropped = new Set((g.drop || []).map((p) => nearest(list, p)));
  const parts = {};
  for (const c of list) {
    if (dropped.has(c)) continue;
    const name = classify(c, g, magPiece, boltPiece);
    const P = parts[name] || (parts[name] = { tris: {}, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
    for (const fi of c.faces) {
      const { idx, mat } = F[fi];
      const t = P.tris[mat] || (P.tris[mat] = []);
      for (let k = 1; k + 1 < idx.length; k++) for (const i of [idx[0], idx[k], idx[k + 1]]) {
        const q = toGun(V[i]);
        t.push(q);
        for (let a = 0; a < 3; a++) { P.lo[a] = Math.min(P.lo[a], q[a]); P.hi[a] = Math.max(P.hi[a], q[a]); }
      }
    }
  }
  const gun = { parts: {}, mats: {} };
  for (const [name, P] of Object.entries(parts)) {
    // pivot: magazine at its top centre (the hand grabs below it), others at their centre
    const pv = [0, 1, 2].map((a) => (P.lo[a] + P.hi[a]) / 2);
    if (name === 'mag') pv[1] = P.hi[1];
    const ext = Math.max(...[0, 1, 2].map((a) => Math.max(Math.abs(P.lo[a] - pv[a]), Math.abs(P.hi[a] - pv[a])))) * 1.001;
    const geo = {}, shade = llShade(P.tris);
    for (const [mat, pts] of Object.entries(P.tris)) {
      const a = new Int16Array(pts.length * 3), n = new Int8Array(pts.length * 3), u = new Int16Array(pts.length * 2), w = new Uint8Array(pts.length);
      const S = shade[mat];
      pts.forEach((p, i) => {
        for (let k = 0; k < 3; k++) { a[i * 3 + k] = Math.round(((p[k] - pv[k]) / ext) * 32767); n[i * 3 + k] = Math.round(S.n[i][k] * 127); }
        u[i * 2] = Math.round(S.uv[i][0] * 1000); u[i * 2 + 1] = Math.round(S.uv[i][1] * 1000);
        w[i] = Math.round(S.w[i] * 255);
      });
      const b64 = (x) => Buffer.from(x.buffer).toString('base64');
      geo[mat] = { p: b64(a), n: b64(n), u: b64(u), w: b64(w) };
      gun.mats[mat] = mats[mat];
    }
    gun.parts[name] = { at: pv.map((v) => +v.toFixed(5)), q: +(ext / 32767).toExponential(6), geo };
  }
  const pt = (p) => toGun([p[0], p[1], 0]).map((v) => +v.toFixed(4));
  gun.grip = pt(g.grip); gun.fore = pt(g.fore); gun.muzzle = pt(g.muzzle);
  gun.port = toGun([g.port[0], g.port[1], 0.1]).map((v) => +v.toFixed(4));
  gun.port[0] = +(parts.upper ? parts.upper.hi[0] : 0.02).toFixed(4);
  if (g.magBox) { // [x front.., x back.., y top, y bottom, depth] in model units -> gun-space box
    const [xa, xb, yt, yb, dz] = g.magBox, a = toGun([xa, yt, 0]), b = toGun([xb, yb, 0]);
    gun.magBox = { at: [0, a[1], (a[2] + b[2]) / 2].map((v) => +v.toFixed(4)), size: [dz * s, a[1] - b[1], Math.abs(a[2] - b[2])].map((v) => +v.toFixed(4)) };
  }
  gun.sightY = 0.066;
  gun.src = g.file;
  out[id] = gun;
  debug[id] = Object.fromEntries(Object.entries(parts).map(([n, P]) => [n, Object.values(P.tris).flat()]));
  debug[id].__pts = { grip: gun.grip, fore: gun.fore, muzzle: gun.muzzle, port: gun.port };
  console.log(id, g.file, Object.fromEntries(Object.entries(parts).map(([n, P]) => [n, Object.values(P.tris).flat().length / 3])));
}

const header = '// GENERATED by scripts/pack-guns.mjs from assets/models/quaternius-guns (CC0, Quaternius). Do not edit.\n';
writeFileSync(new URL('../src/ext/45-gundata.js', import.meta.url), header + 'const VM_MODELS = ' + JSON.stringify(out) + ';\n');
if (process.env.GUN_DEBUG) writeFileSync(process.env.GUN_DEBUG, JSON.stringify(debug));
console.log('Wrote src/ext/45-gundata.js');
