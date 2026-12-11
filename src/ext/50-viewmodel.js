// Detailed first-person weapons: four guns built from separate parts (receiver,
// bolt carrier, charging handle, magazine, barrel, optic...), gloved hands on the
// gun, and part-level animation for fire, reload, bolt cycling, draw and inspect.
// The same part builder drives the loadout preview's assembly animation.
//
// The bundle positions the weapon group (rn = current gun, Ui = primary, Es = secondary)
// for sway, recoil and ADS. Everything here lives in a child "rig" scaled to meters.

const VM_MAT = {
  steel: new ot({ color: 0x3a3f45, metalness: 0.8, roughness: 0.36 }),
  steelLight: new ot({ color: 0x575d64, metalness: 0.78, roughness: 0.3 }),
  polymer: new ot({ color: 0x2c2d30, metalness: 0.05, roughness: 0.7 }),
  polymerTan: new ot({ color: 0x6e604a, metalness: 0.05, roughness: 0.8 }),
  bolt: new ot({ color: 0x8f949a, metalness: 0.95, roughness: 0.22 }),
  brass: new ot({ color: 0xb08a3c, metalness: 0.95, roughness: 0.3 }),
  glass: new ot({ color: 0x223040, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.35 }),
  lens: new ot({ color: 0x0c1a24, metalness: 0.6, roughness: 0.1 }),
  glove: new ot({ color: 0x45403a, metalness: 0, roughness: 0.85 }),
  knuckle: new ot({ color: 0x2a2725, metalness: 0, roughness: 0.8 }),
  sleeve: new ot({ color: 0x59604a, metalness: 0, roughness: 1 }),
  cuff: new ot({ color: 0x363a2b, metalness: 0, roughness: 1 }),
  dot: new En({ color: new Be(4, 0.5, 0.3), toneMapped: false }),
};

// ---- part helpers: every part remembers its home pose for the assembly animation ----
function vmPart(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, name) {
  const m = new Ne(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  if (name) m.name = name;
  parent.add(m);
  return m;
}
const vB = (w, h, d) => new Ke(w, h, d);
const vC = (r, l, s = 12, r2 = r) => new Xt(r, r2, l, s);
// cylinder lying along z
function vmTube(parent, r, len, mat, x, y, z, name, r2 = r, seg = 14) {
  return vmPart(parent, vC(r, len, seg, r2), mat, x, y, z, Math.PI / 2, 0, 0, name);
}
function vmSub(parent, name, x = 0, y = 0, z = 0) {
  const g = new cn();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

// ---- gun builders (meters; origin sits right under the sight line) ----
// Each returns { root, parts: {name: Object3D}, grip, fore, mag, muzzle, sightY, boltAction }
function vmCarbine() {
  const root = new cn(), M = VM_MAT, P = {};
  const upper = P.upper = vmSub(root, 'upper');
  vmPart(upper, vB(0.052, 0.058, 0.3), M.steel, 0, -0.004, -0.05);
  for (let i = 0; i < 9; i++) vmPart(upper, vB(0.04, 0.008, 0.012), M.steelLight, 0, 0.029, -0.17 + i * 0.028); // top rail
  vmPart(upper, vB(0.004, 0.026, 0.07), M.polymer, 0.027, -0.004, -0.02); // ejection port opening
  vmPart(upper, vB(0.02, 0.02, 0.03), M.steelLight, 0.03, 0.005, 0.06); // forward assist
  const lower = P.lower = vmSub(root, 'lower');
  vmPart(lower, vB(0.046, 0.05, 0.2), M.steelLight, 0, -0.056, -0.03);
  vmPart(lower, vB(0.05, 0.06, 0.07), M.steel, 0, -0.085, -0.075); // magwell
  vmPart(lower, vB(0.006, 0.004, 0.06), M.steel, 0, -0.098, 0.018); // trigger guard
  vmPart(lower, vB(0.005, 0.03, 0.006), M.bolt, 0, -0.088, 0.01, 0.3); // trigger
  vmPart(lower, vB(0.034, 0.11, 0.046), M.polymer, 0, -0.12, 0.085, -0.32); // pistol grip
  vmPart(lower, vB(0.012, 0.01, 0.014), M.steelLight, -0.028, -0.06, 0.03); // selector
  const hand = P.handguard = vmSub(root, 'handguard');
  vmPart(hand, vB(0.058, 0.058, 0.27), M.polymer, 0, -0.006, -0.34);
  for (let i = 0; i < 7; i++) {
    vmPart(hand, vB(0.06, 0.012, 0.022), M.steel, 0, -0.03 + 0 * i, -0.24 - i * 0.034); // grip ribs
  }
  for (let i = 0; i < 4; i++) vmPart(hand, vB(0.062, 0.016, 0.03), M.steel, 0, 0.012, -0.25 - i * 0.055); // vents
  const barrel = P.barrel = vmSub(root, 'barrel');
  vmTube(barrel, 0.0105, 0.2, M.steel, 0, -0.008, -0.56);
  vmPart(barrel, vB(0.026, 0.024, 0.03), M.steel, 0, -0.006, -0.49); // gas block
  vmTube(barrel, 0.018, 0.06, M.steelLight, 0, -0.008, -0.68, null, 0.016, 8); // muzzle brake
  for (let i = 0; i < 3; i++) vmPart(barrel, vB(0.038, 0.004, 0.008), M.polymer, 0, -0.008, -0.665 - i * 0.012);
  const stock = P.stock = vmSub(root, 'stock');
  vmTube(stock, 0.016, 0.17, M.steel, 0, -0.012, 0.18);
  vmPart(stock, vB(0.042, 0.075, 0.14), M.polymer, 0, -0.028, 0.29);
  vmPart(stock, vB(0.044, 0.085, 0.018), M.knuckle, 0, -0.03, 0.365); // butt pad
  const optic = P.optic = vmSub(root, 'optic');
  vmPart(optic, vB(0.04, 0.014, 0.07), M.steel, 0, 0.04, -0.04);
  vmPart(optic, vB(0.006, 0.05, 0.05), M.steel, -0.025, 0.065, -0.045);
  vmPart(optic, vB(0.006, 0.05, 0.05), M.steel, 0.025, 0.065, -0.045);
  vmPart(optic, vB(0.056, 0.008, 0.05), M.steel, 0, 0.092, -0.045);
  vmPart(optic, vB(0.044, 0.042, 0.003), M.glass, 0, 0.066, -0.06);
  vmPart(optic, vB(0.014, 0.012, 0.03), M.steelLight, 0.03, 0.045, -0.03); // knob
  // moving parts
  P.carrier = vmPart(root, vB(0.018, 0.018, 0.07), M.bolt, 0.019, -0.004, -0.02, 0, 0, 0, 'carrier');
  P.charging = vmPart(root, vB(0.05, 0.01, 0.03), M.steelLight, 0, 0.03, 0.12, 0, 0, 0, 'charging');
  const mag = P.mag = vmSub(root, 'mag', 0, -0.1, -0.08);
  vmPart(mag, vB(0.03, 0.16, 0.062), M.steel, 0, -0.07, -0.012, 0.22);
  vmPart(mag, vB(0.034, 0.018, 0.07), M.polymer, 0, -0.15, -0.03, 0.22);
  vmPart(mag, vB(0.018, 0.006, 0.05), M.brass, 0, 0.012, 0.004);
  return { root, parts: P, grip: [0, -0.12, 0.085], fore: [0, -0.045, -0.33], magPos: [0, -0.1, -0.08], muzzle: [0, -0.008, -0.72], sightY: 0.066, kind: 'auto' };
}

function vmSmg() {
  const root = new cn(), M = VM_MAT, P = {};
  const upper = P.upper = vmSub(root, 'upper');
  vmPart(upper, vB(0.056, 0.07, 0.26), M.polymerTan, 0, -0.01, -0.06);
  vmPart(upper, vB(0.004, 0.024, 0.05), M.polymer, 0.03, 0.0, -0.02);
  for (let i = 0; i < 6; i++) vmPart(upper, vB(0.036, 0.007, 0.011), M.steel, 0, 0.028, -0.15 + i * 0.026);
  const lower = P.lower = vmSub(root, 'lower');
  vmPart(lower, vB(0.034, 0.1, 0.046), M.polymer, 0, -0.1, 0.06, -0.2);
  vmPart(lower, vB(0.006, 0.004, 0.05), M.steel, 0, -0.07, 0.0);
  vmPart(lower, vB(0.005, 0.026, 0.006), M.bolt, 0, -0.062, -0.005, 0.3);
  const hand = P.handguard = vmSub(root, 'handguard');
  vmPart(hand, vB(0.05, 0.05, 0.12), M.polymer, 0, -0.016, -0.25);
  vmPart(hand, vB(0.03, 0.09, 0.035), M.polymer, 0, -0.08, -0.26, 0.15); // vertical grip
  const barrel = P.barrel = vmSub(root, 'barrel');
  vmTube(barrel, 0.02, 0.12, M.steel, 0, -0.012, -0.37);
  for (let i = 0; i < 5; i++) vmTube(barrel, 0.022, 0.006, M.steelLight, 0, -0.012, -0.33 - i * 0.02);
  const stock = P.stock = vmSub(root, 'stock');
  vmPart(stock, vB(0.008, 0.008, 0.2), M.steel, 0.018, -0.02, 0.17);
  vmPart(stock, vB(0.008, 0.008, 0.2), M.steel, -0.018, -0.05, 0.17);
  vmPart(stock, vB(0.044, 0.07, 0.014), M.polymer, 0, -0.035, 0.27);
  const optic = P.optic = vmSub(root, 'optic');
  vmPart(optic, vB(0.032, 0.012, 0.05), M.steel, 0, 0.038, -0.05);
  vmTube(optic, 0.02, 0.05, M.steel, 0, 0.066, -0.05, null, 0.02, 16);
  vmPart(optic, vB(0.003, 0.003, 0.002), M.dot, 0, 0.066, -0.074);
  P.carrier = vmPart(root, vB(0.018, 0.016, 0.05), M.bolt, 0.02, 0.0, -0.02, 0, 0, 0, 'carrier');
  P.charging = vmPart(root, vB(0.012, 0.02, 0.025), M.steelLight, -0.034, 0.005, -0.12, 0, 0, 0, 'charging');
  const mag = P.mag = vmSub(root, 'mag', 0, -0.07, -0.12);
  vmPart(mag, vB(0.026, 0.2, 0.034), M.steel, 0, -0.1, 0);
  vmPart(mag, vB(0.03, 0.014, 0.04), M.polymer, 0, -0.205, 0);
  return { root, parts: P, grip: [0, -0.1, 0.06], fore: [0, -0.11, -0.26], magPos: [0, -0.07, -0.12], muzzle: [0, -0.012, -0.44], sightY: 0.066, kind: 'auto' };
}

function vmBoltRifle() {
  const root = new cn(), M = VM_MAT, P = {};
  const upper = P.upper = vmSub(root, 'upper');
  vmTube(upper, 0.022, 0.26, M.steel, 0, -0.03, -0.04);
  vmPart(upper, vB(0.004, 0.02, 0.06), M.polymer, 0.023, -0.025, 0.0);
  const lower = P.lower = vmSub(root, 'lower');
  vmPart(lower, vB(0.06, 0.06, 0.62), M.polymerTan, 0, -0.07, -0.12); // chassis
  vmPart(lower, vB(0.04, 0.11, 0.05), M.polymerTan, 0, -0.12, 0.11, -0.35); // grip
  vmPart(lower, vB(0.006, 0.004, 0.05), M.steel, 0, -0.108, 0.05);
  vmPart(lower, vB(0.005, 0.026, 0.006), M.bolt, 0, -0.098, 0.045, 0.3);
  P.handguard = vmSub(root, 'handguard');
  vmPart(P.handguard, vB(0.064, 0.03, 0.26), M.polymer, 0, -0.105, -0.34);
  const barrel = P.barrel = vmSub(root, 'barrel');
  vmTube(barrel, 0.013, 0.5, M.steel, 0, -0.03, -0.62, null, 0.011);
  vmTube(barrel, 0.024, 0.12, M.steelLight, 0, -0.03, -0.92, null, 0.022, 10); // suppressor
  const stock = P.stock = vmSub(root, 'stock');
  vmPart(stock, vB(0.05, 0.1, 0.24), M.polymerTan, 0, -0.08, 0.3);
  vmPart(stock, vB(0.04, 0.03, 0.12), M.polymerTan, 0, -0.02, 0.3); // cheek rest
  vmPart(stock, vB(0.052, 0.11, 0.02), M.knuckle, 0, -0.08, 0.425);
  const optic = P.optic = vmSub(root, 'optic');
  vmTube(optic, 0.022, 0.3, M.steel, 0, 0.0505, -0.06);
  vmTube(optic, 0.03, 0.07, M.steel, 0, 0.0505, -0.24, null, 0.023);
  vmTube(optic, 0.027, 0.06, M.steel, 0, 0.0505, 0.11, null, 0.022);
  vmPart(optic, vB(0.02, 0.02, 0.03), M.steelLight, 0, 0.078, -0.06);
  vmPart(optic, vB(0.02, 0.02, 0.03), M.steelLight, 0.028, 0.0505, -0.06);
  vmPart(optic, vB(0.03, 0.03, 0.002), M.lens, 0, 0.0505, -0.275);
  for (const z of [-0.12, 0.02]) vmPart(optic, vB(0.05, 0.03, 0.018), M.steel, 0, 0.022, z);
  // bolt: body slides inside the receiver, handle sticks out to the right
  const bolt = P.carrier = vmSub(root, 'carrier', 0, -0.03, 0.06);
  vmTube(bolt, 0.012, 0.09, M.bolt, 0, 0, 0);
  vmPart(bolt, vB(0.05, 0.008, 0.008), M.bolt, 0.03, 0, 0.03, 0, 0, -0.2);
  vmPart(bolt, new Ei(0.011, 10, 8), M.polymer, 0.056, -0.006, 0.03);
  const mag = P.mag = vmSub(root, 'mag', 0, -0.11, -0.02);
  vmPart(mag, vB(0.034, 0.06, 0.08), M.steel, 0, -0.025, 0);
  return { root, parts: P, grip: [0, -0.125, 0.11], fore: [0, -0.12, -0.36], magPos: [0, -0.11, -0.02], muzzle: [0, -0.03, -0.99], sightY: 0.0505, kind: 'bolt' };
}

function vmDmr() {
  const g = vmCarbine();
  const M = VM_MAT, P = g.parts;
  // longer barrel, scope instead of holo, tan furniture, short straight mag
  P.handguard.children[0].material = M.polymerTan;
  P.handguard.children[0].scale.z = 1.25;
  P.handguard.children[0].position.z = -0.37;
  P.barrel.position.z = -0.12;
  P.stock.children[1].material = M.polymerTan;
  P.optic.clear();
  vmTube(P.optic, 0.019, 0.24, M.steel, 0, 0.066, -0.05);
  vmTube(P.optic, 0.026, 0.05, M.steel, 0, 0.066, -0.19, null, 0.02);
  vmTube(P.optic, 0.024, 0.05, M.steel, 0, 0.066, 0.08, null, 0.019);
  vmPart(P.optic, vB(0.045, 0.03, 0.016), M.steel, 0, 0.042, -0.1);
  vmPart(P.optic, vB(0.045, 0.03, 0.016), M.steel, 0, 0.042, 0.01);
  vmPart(P.optic, vB(0.026, 0.026, 0.002), M.lens, 0, 0.066, -0.216);
  P.mag.clear();
  vmPart(P.mag, vB(0.03, 0.09, 0.06), M.steel, 0, -0.04, -0.01);
  vmPart(P.mag, vB(0.034, 0.014, 0.066), M.polymer, 0, -0.09, -0.01);
  g.muzzle = [0, -0.008, -0.84];
  g.kind = 'semi';
  return g;
}

// ---- CC0 models (Quaternius gun pack, packed by scripts/pack-guns.mjs into VM_MODELS) ----
// Each model arrives already split into parts, so the same animations and assembly preview work.
const VM_BufferGeometry = Object.getPrototypeOf(Ke);
const VM_Attr = new Ke(1, 1, 1).getAttribute('position').constructor;
// Detail textures made on a canvas: a height field turned into a normal map plus a roughness map.
// Metal gets fine brushed streaks and scratches; polymer gets a stippled grip texture.
function vmDetailMaps(kind) {
  const N = 256, rnd = Ms(kind === 'metal' ? 3 : 9), h = new Float32Array(N * N), r = new Float32Array(N * N);
  const add = (x, y, v) => { x = ((x % N) + N) % N; y = ((y % N) + N) % N; h[y * N + x] += v; };
  if (kind === 'metal') {
    for (let y = 0; y < N; y++) { const s = rnd() * 0.25; for (let x = 0; x < N; x++) { h[y * N + x] = s + rnd() * 0.05; r[y * N + x] = 0.5 + s; } }
    for (let i = 0; i < 35; i++) { // scratches
      let x = rnd() * N, y = rnd() * N; const a = rnd() * 6.28, len = 10 + rnd() * 60;
      for (let t = 0; t < len; t++) { add(x | 0, y | 0, -0.3); r[(((y | 0) % N + N) % N) * N + (((x | 0) % N + N) % N)] = 0.3; x += Math.cos(a); y += Math.sin(a); }
    }
  } else {
    for (let i = 0; i < N * N; i++) { h[i] = rnd() * 0.15; r[i] = 0.75 + rnd() * 0.2; }
    for (let i = 0; i < 2600; i++) { // stipple bumps
      const cx = rnd() * N, cy = rnd() * N, rad = 1.5 + rnd() * 2;
      for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const d = Math.hypot(x, y) / rad; if (d < 1) add((cx + x) | 0, (cy + y) | 0, (1 - d * d) * 0.7); }
    }
  }
  const mk = (fill) => { const c = document.createElement('canvas'); c.width = c.height = N; const ctx = c.getContext('2d'), img = ctx.createImageData(N, N); fill(img.data); ctx.putImageData(img, 0, 0); const t = new cr(c); t.wrapS = t.wrapT = jr; t.anisotropy = 4; return t; };
  const nrm = mk((d) => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const H = (xx, yy) => h[((yy + N) % N) * N + ((xx + N) % N)];
      const dx = (H(x + 1, y) - H(x - 1, y)) * 2, dy = (H(x, y + 1) - H(x, y - 1)) * 2, l = Math.hypot(dx, dy, 1), o = (y * N + x) * 4;
      d[o] = (-dx / l * 0.5 + 0.5) * 255; d[o + 1] = (dy / l * 0.5 + 0.5) * 255; d[o + 2] = (1 / l * 0.5 + 0.5) * 255; d[o + 3] = 255;
    }
  });
  const rough = mk((d) => { for (let i = 0; i < N * N; i++) { const v = Math.max(0, Math.min(1, r[i])) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } });
  return { nrm, rough };
}
const VM_DETAIL = { metal: vmDetailMaps('metal'), polymer: vmDetailMaps('polymer') };
function vmGunMat(color, kind, metalness, roughness, wear) {
  const D = VM_DETAIL[kind];
  const m = new ot({ color, metalness, roughness, normalMap: D.nrm, roughnessMap: D.rough, vertexColors: true });
  m.normalScale.set(kind === 'metal' ? 0.18 : 0.22, kind === 'metal' ? 0.18 : 0.22);
  m.userData.wear = wear;
  return m;
}
const VM_OLIVE = vmGunMat(0x56603f, 'polymer', 0, 1, 0.35);
const VM_MODEL_MAT = {
  Main: vmGunMat(0x2e3338, 'metal', 0.55, 0.95, 1),        // anodised receiver
  MainDark: vmGunMat(0x1c1e21, 'polymer', 0.05, 1, 0.35),  // polymer furniture
  MainLight: vmGunMat(0x464c52, 'metal', 0.7, 0.85, 1),
  Black: vmGunMat(0x1f2023, 'polymer', 0.05, 1, 0.35),
  DarkMetal: vmGunMat(0x2f3338, 'metal', 0.7, 0.9, 1),
  Metal: vmGunMat(0x4d535a, 'metal', 0.8, 0.75, 1),
  Grey: vmGunMat(0x5a6067, 'metal', 0.8, 0.7, 1),
  Green: VM_OLIVE,
  Glass: VM_MAT.lens,
};
const VM_TAN = vmGunMat(0x7a6a50, 'polymer', 0, 1, 0.35);
const VM_GEO_CACHE = {};
const vmB64 = (b64) => { const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return u8.buffer; };
function vmModelGeo(key, g, q, wear) {
  if (VM_GEO_CACHE[key]) return VM_GEO_CACHE[key];
  const P = new Int16Array(vmB64(g.p)), Nn8 = new Int8Array(vmB64(g.n)), U = new Int16Array(vmB64(g.u)), W = new Uint8Array(vmB64(g.w));
  const pos = new Float32Array(P.length), nor = new Float32Array(P.length), uv = new Float32Array(U.length), col = new Float32Array(P.length);
  for (let i = 0; i < P.length; i++) { pos[i] = P[i] * q; nor[i] = Nn8[i] / 127; }
  for (let i = 0; i < U.length; i++) uv[i] = U[i] / 1000;
  for (let i = 0; i < W.length; i++) { const c = 0.88 + (W[i] / 255) * 0.6 * wear; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c; } // lighter worn edges
  const geo = new VM_BufferGeometry();
  geo.setAttribute('position', new VM_Attr(pos, 3));
  geo.setAttribute('normal', new VM_Attr(nor, 3));
  geo.setAttribute('uv', new VM_Attr(uv, 2));
  geo.setAttribute('color', new VM_Attr(col, 3));
  geo.computeBoundingSphere();
  return (VM_GEO_CACHE[key] = geo);
}
function vmModel(id, kind, opts = {}) {
  const D = VM_MODELS[id], root = new cn(), P = {}, M = VM_MAT;
  for (const [name, part] of Object.entries(D.parts)) {
    const grp = P[name] = vmSub(root, name, ...part.at);
    for (const [mat, g] of Object.entries(part.geo)) {
      const m = (opts.tint && opts.tint[name] && opts.tint[name][mat]) || VM_MODEL_MAT[mat] || M.steel;
      const wear = m.userData.wear ?? 0.5;
      grp.add(new Ne(vmModelGeo(id + '/' + name + '/' + mat + '/' + wear, g, part.q, wear), m));
    }
  }
  if (!P.mag && D.magBox) { // model has no detachable magazine: add a box mag
    P.mag = vmSub(root, 'mag', ...D.magBox.at);
    const [w, h, d] = D.magBox.size;
    vmPart(P.mag, vB(w, h, d), M.steel, 0, -h / 2, 0);
    vmPart(P.mag, vB(w * 1.15, h * 0.16, d * 1.08), M.polymer, 0, -h, 0);
  }
  if (!P.carrier) { // bolt carrier showing through the ejection port
    P.carrier = vmSub(root, 'carrier', D.port[0] + 0.002, D.port[1], D.port[2]);
    vmPart(P.carrier, vB(0.006, 0.018, 0.05), M.bolt, 0, 0, 0);
  }
  return { root, parts: P, grip: D.grip, fore: D.fore, magPos: P.mag.position.toArray(), muzzle: D.muzzle, sightY: D.sightY, kind };
}
function vmWardenModel() {
  const tan = { Main: VM_TAN, MainDark: VM_TAN };
  const g = vmModel('warden', 'semi', { tint: { stock: tan } });
  const M = VM_MAT, O = g.parts.optic; // scope on the rail, its axis on the sight line
  const o = O.position, y = 0.066 - o.y, z = (v) => v - o.z;
  vmTube(O, 0.019, 0.24, M.steel, 0, y, z(-0.05));
  vmTube(O, 0.026, 0.05, M.steel, 0, y, z(-0.19), null, 0.02);
  vmTube(O, 0.024, 0.05, M.steel, 0, y, z(0.08), null, 0.019);
  vmPart(O, vB(0.03, 0.05, 0.016), M.steel, 0, y - 0.03, z(-0.1));
  vmPart(O, vB(0.03, 0.05, 0.016), M.steel, 0, y - 0.03, z(0.01));
  vmPart(O, vB(0.026, 0.026, 0.002), M.lens, 0, y, z(-0.216));
  return g;
}
// models first; the code-built guns stay as a fallback
const vmTry = (fn, fallback) => () => { try { return fn(); } catch (e) { console.warn('gun model failed', e); return fallback(); } };

const VM_GUNS = {
  carbine: { slot: 'ar', name: 'VK-12 Carbine', role: 'Full auto · balanced', build: vmTry(() => vmGlbGun('carbine') || vmModel('carbine', 'auto'), vmCarbine),
    stats: { NAME: 'VK-12 CARBINE' } },
  smg: { slot: 'ar', name: 'Rook SMG', role: 'Full auto · fast, short range', build: vmTry(() => vmGlbGun('smg') || vmModel('smg', 'auto'), vmSmg),
    stats: { NAME: 'ROOK SMG', RATE: 15, DAMAGE: 15, CLIP: 36, AMMO: 180, RELOAD_TIME: 1.45, FALLOFF: [16, 40, 0.5], SPREAD_BASE: 0.004, SPREAD_PER_SHOT: 0.0022, SPREAD_MAX: 0.028, ADS_SPREAD_MULT: 0.45, RANGE: 120 } },
  longbow: { slot: 'sniper', name: 'Longbow Bolt Rifle', role: 'Bolt action · one shot, one kill', build: vmTry(() => vmGlbGun('longbow') || vmModel('longbow', 'bolt'), vmBoltRifle),
    stats: { NAME: 'LONGBOW' } },
  warden: { slot: 'sniper', name: 'Warden DMR', role: 'Semi auto · quick follow-up shots', build: vmTry(() => vmGlbGun('warden') || vmWardenModel(), vmDmr),
    stats: { NAME: 'WARDEN DMR', ADS_FOV: 30, RATE: 4, SHOT_TIME: 0.24, DAMAGE: 68, WEAK_MULT: 2.2, CLIP: 10, AMMO: 50, RELOAD_TIME: 2.0, SWAY: 0.002, SPREAD_BASE: 0.03, SPREAD_MAX: 0.04 } },
};
// keep the stock values so switching back restores them
const VM_BASE = { ar: Object.assign({}, je.WEAPONS.ar), sniper: Object.assign({}, je.WEAPONS.sniper) };
const VM_LOAD_KEY = 'lastlight_loadout';
const VM_LOAD = (() => {
  let l = null;
  try { l = JSON.parse(localStorage.getItem(VM_LOAD_KEY)); } catch {}
  return Object.assign({ ar: 'carbine', sniper: 'longbow' }, l || {});
})();

// ---- hands ----
// Right hand: built around the pistol grip axis. Left hand: under the handguard.
// Each hand is a group posed in gun space; a forearm runs from its wrist to an elbow
// point off-screen and is re-aimed every frame.
// Hands are built from rounded capsules and ellipsoids merged into one mesh per material,
// so they read as gloved hands (not boxes) and still cost two draw calls each.
const VM_Ro = Ro; // CapsuleGeometry(radius, length, capSegments, radialSegments)
function vmMerge(pieces) {
  const pos = [], nor = [];
  for (const { geo, m } of pieces) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
  }
  const out = new VM_BufferGeometry();
  out.setAttribute('position', new VM_Attr(new Float32Array(pos), 3));
  out.setAttribute('normal', new VM_Attr(new Float32Array(nor), 3));
  out.computeBoundingSphere();
  return out;
}
const VM_CAP = new VM_Ro(1, 1, 4, 10), VM_BALL = new Ei(1, 14, 10);
// capsule of radius r and straight length len, centred at p, axis 'x' | 'y' | 'z', extra rotation e
function vmCap(list, r, len, p, axis, e = [0, 0, 0]) {
  const m = new xt(), q = new ai().setFromEuler(new hn(e[0] + (axis === 'z' ? Math.PI / 2 : 0), e[1], e[2] + (axis === 'x' ? Math.PI / 2 : 0)));
  // capsule geometry has radius 1 and length 1: scale radius on x/z, length+caps on y
  m.compose(it(...p), q, it(r, (len + 2 * r) / 3, r));
  list.push({ geo: VM_CAP, m });
}
function vmBlob(list, s, p, e = [0, 0, 0]) {
  const m = new xt(); m.compose(it(...p), new ai().setFromEuler(new hn(...e)), it(...s));
  list.push({ geo: VM_BALL, m });
}
function vmHandMesh(h, glove, pad) {
  h.add(new Ne(vmMerge(glove), VM_MAT.glove));
  if (pad.length) h.add(new Ne(vmMerge(pad), VM_MAT.knuckle));
}
function vmRightHand() {
  const gh = vmGlbHands();
  if (gh) { const h = new cn(); h.add(gh.R); h.userData.wrist = gh.wristR; h.userData.s = 1; return h; }
  const h = new cn(), G = [], K = [];
  vmBlob(G, [0.018, 0.05, 0.03], [0.028, -0.004, 0.008]);            // palm / back of the hand
  vmCap(G, 0.015, 0.03, [0.012, 0.043, 0.022], 'x');                 // web over the top of the grip
  for (let i = 0; i < 3; i++) {                                      // fingers wrapped round the front
    const y = -0.012 - i * 0.021, r = 0.0098 - i * 0.0006;
    vmCap(G, r, 0.04, [0.006, y, -0.034], 'x', [0, 0.18, 0]);
    vmCap(G, r * 0.92, 0.016, [-0.026, y, -0.018], 'z', [0, 0.5, 0]);
  }
  vmCap(G, 0.0088, 0.04, [0.024, 0.032, -0.05], 'z', [0.22, 0, 0]); // index finger along the frame
  vmCap(G, 0.0105, 0.036, [-0.027, 0.036, -0.002], 'z', [0.32, 0.12, 0]); // thumb on the far side
  vmCap(K, 0.012, 0.045, [0.043, -0.008, -0.012], 'y');              // knuckle pad
  vmCap(K, 0.013, 0.012, [0.03, 0.008, 0.04], 'x');                   // wrist strap
  vmHandMesh(h, G, K);
  h.userData.wrist = it(0.035, -0.02, 0.06);
  h.scale.setScalar(1.45);
  return h;
}
function vmLeftHand() {
  const gh = vmGlbHands();
  if (gh) { const h = new cn(); h.add(gh.L); h.userData.wrist = gh.wristL; h.userData.s = 1; return h; }
  const h = new cn(), G = [], K = [];
  vmBlob(G, [0.032, 0.013, 0.05], [-0.004, -0.017, 0.006]);          // palm under the handguard
  for (let i = 0; i < 4; i++) {                                      // fingers curling up the left side
    const z = -0.036 + i * 0.022, r = 0.0088 - Math.abs(i - 1.2) * 0.0005;
    vmCap(G, r, 0.03, [-0.039, 0.004, z], 'y', [0, 0, -0.15]);
    vmCap(G, r * 0.9, 0.012, [-0.029, 0.031, z], 'x', [0, 0, 0.2]);
  }
  vmCap(G, 0.0098, 0.042, [0.035, 0.004, 0.012], 'z', [0, 0, -0.2]); // thumb along the right side
  vmBlob(K, [0.026, 0.018, 0.022], [-0.012, -0.029, 0.046]);          // heel of the hand
  vmCap(K, 0.012, 0.02, [-0.006, -0.03, 0.07], 'x');                  // wrist strap
  vmHandMesh(h, G, K);
  h.userData.wrist = it(-0.01, -0.035, 0.07);
  h.scale.setScalar(1.45);
  return h;
}
function vmForearm() {
  const M = VM_MAT, g = new cn();
  const gh = vmGlbHands();
  if (gh) { // Blender sleeve, 1 m long along +z; stretched to reach the elbow
    g.add(new cn());
    const s = new cn(); s.add(gh.sleeve); gh.sleeve.position.set(0, 0, 0); g.add(s);
    g.userData.glb = true;
    return g;
  }
  vmPart(g, vC(0.034, 0.04, 16, 0.036), M.cuff, 0, 0, 0.02, Math.PI / 2);
  vmPart(g, vC(0.038, 1, 16, 0.05), M.sleeve, 0, 0, 0.5, Math.PI / 2, 0, 0, 'sleeve');
  return g;
}
const vmTmp = { a: null, b: null };
function vmAimForearm(arm, wristLocal, elbowLocal) {
  // positions are in gun-root space; arm is a child of the gun root
  arm.position.copy(wristLocal);
  const len = wristLocal.distanceTo(elbowLocal);
  if (arm.userData.glb) arm.children[1].scale.set(1, 1, len);
  else { arm.children[1].scale.y = len; arm.children[1].position.z = len / 2; }
  arm.parent.updateWorldMatrix(true, false);
  arm.lookAt(elbowLocal.clone().applyMatrix4(arm.parent.matrixWorld));
}

// ---- install into the bundle's weapon groups ----
const VM_SCALE = 0.62;
const VMS = { rigs: {}, shells: [], inspectT: 0, lastShotSeen: -9, preview: null, ejectedBolt: false };

function vmInstall(slot, gunId) {
  const group = slot === 'ar' ? Ui : Es;
  const def = VM_GUNS[gunId];
  // stats
  Object.assign(je.WEAPONS[slot], VM_BASE[slot], def.stats);
  // remove old visuals except the muzzle flash sprite and light
  const keep = [group.userData.flash, group.userData.flashLight].filter(Boolean);
  for (const c of group.children.slice()) if (!keep.includes(c)) group.remove(c);
  group.userData.bolt = undefined; // the bundle's own bolt tween is replaced by ours
  const rig = new cn();
  const gs = group.scale.x, sightTarget = slot === 'ar' ? 0.057 : 0.0505;
  const gun = def.build();
  rig.scale.setScalar(VM_SCALE / gs);
  // keep the sight line where the bundle's ADS pose expects it
  rig.position.y = (sightTarget - gun.sightY * VM_SCALE) / gs;
  group.add(rig);
  rig.add(gun.root);
  for (const o of Object.values(gun.parts)) o.userData.home = { p: o.position.clone(), r: o.rotation.clone() };
  // hands
  const R = vmRightHand(), L = vmLeftHand(), RF = vmForearm(), LF = vmForearm();
  gun.root.add(R, L, RF, LF); // hands ride on the gun root so tilts and swings carry them
  // muzzle flash at the new muzzle
  const k = VM_SCALE / gs, oy = rig.position.y;
  if (group.userData.flash) group.userData.flash.position.set(gun.muzzle[0] * k, gun.muzzle[1] * k + oy, (gun.muzzle[2] - 0.03) * k);
  if (group.userData.flashLight) group.userData.flashLight.position.set(0, oy, gun.muzzle[2] * k);
  rig.traverse((o) => { if (o.isMesh) { o.renderOrder = 10; o.castShadow = false; } });
  VMS.rigs[slot] = { rig, gun, R, L, RF, LF, id: gunId, def };
  vmPoseHands(VMS.rigs[slot], 0, 0);
  if (A.gun === slot) { A.clip = Math.min(A.clip, je.WEAPONS[slot].CLIP); }
  ge('wname') && A.gun === slot && (ge('wname').textContent = je.WEAPONS[slot].NAME);
}

const vmV = (a) => it(a[0], a[1], a[2]);
function vmPoseHands(r, reloadK, boltK) {
  const g = r.gun;
  // right hand: on the grip, tilted with it; moves to the bolt handle when cycling
  const grip = vmV(g.grip);
  r.R.position.copy(grip);
  r.R.rotation.set(-0.32, 0, 0);
  r.R.scale.setScalar(r.R.userData.s || 1.45);
  if (boltK > 0 && g.parts.carrier) {
    const c = g.parts.carrier.position;
    r.R.position.lerp(it(c.x + 0.075, c.y - 0.03, c.z + 0.045), boltK);
    r.R.rotation.set(-0.32 * (1 - boltK), 0, -0.6 * boltK);
  }
  // left hand: under the handguard; travels to the magazine during reload
  const fore = vmV(g.fore);
  r.L.position.copy(fore);
  r.L.rotation.set(0, 0, 0);
  if (reloadK > 0) {
    const mp = g.parts.mag.position.clone().add(it(-0.005, -0.12, 0.0));
    r.L.position.lerp(mp, reloadK);
    r.L.rotation.set(0.4 * reloadK, 0, 0.5 * reloadK);
  }
  r.R.updateMatrix(); r.L.updateMatrix();
  const rw = r.R.userData.wrist.clone().applyMatrix4(r.R.matrix);
  const lw = r.L.userData.wrist.clone().applyMatrix4(r.L.matrix);
  vmAimForearm(r.RF, rw, rw.clone().add(it(0.17, -0.26, 0.5)));
  vmAimForearm(r.LF, lw, lw.clone().add(it(-0.36, -0.24, 0.4)));
}

// shell casings, shared by all guns
for (let i = 0; i < 8; i++) {
  const s = new Ne(vC(0.005, 0.024, 8), VM_MAT.brass);
  s.visible = false; s.renderOrder = 11;
  es.add(s);
  VMS.shells.push({ m: s, v: it(), t: 0 });
}
function vmEject(r) {
  const s = VMS.shells.find((x) => x.t <= 0) || VMS.shells[0];
  const c = r.gun.parts.carrier.getWorldPosition(it());
  es.worldToLocal(c);
  s.m.position.copy(c);
  s.v.set(0.9 + Math.random() * 0.4, 0.9 + Math.random() * 0.4, 0.15).applyQuaternion(rn.quaternion);
  s.t = 0.6; s.m.visible = true;
}

addEventListener('keydown', (e) => {
  if (A.mode === 'play' && e.code === 'KeyT' && !e.repeat && A.weapon === 'ready') VMS.inspectT = 2.4;
});

const vmEase = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const vmSeg = (t, a, b) => vmEase((t - a) / (b - a));

// per-frame animation, after the bundle has placed rn for this frame
function vmFrame(dt) {
  const r = VMS.rigs[A.gun];
  if (!r) return;
  const P = r.gun.parts, H = (o) => o.userData.home;
  // reset to home
  for (const o of Object.values(P)) { o.position.copy(H(o).p); o.rotation.copy(H(o).r); }
  r.gun.root.rotation.set(0, 0, 0);
  r.gun.root.position.set(0, 0, 0);
  let reloadK = 0, boltK = 0;
  const cfg = je.WEAPONS[A.gun];

  // fire: carrier/charging kick, casing ejection
  const since = A.time - A.lastShot;
  if (A.lastShot !== VMS.lastShotSeen) {
    VMS.lastShotSeen = A.lastShot;
    if (r.gun.kind !== 'bolt') vmEject(r);
    VMS.inspectT = 0;
  }
  if (r.gun.kind !== 'bolt' && since < 0.07) P.carrier.position.z += 0.055 * Math.sin((since / 0.07) * Math.PI);

  // bolt action cycle after each shot
  if (r.gun.kind === 'bolt' && A.weapon === 'bolt') {
    const T = cfg.SHOT_TIME, t = 1 - (A.endShot - A.time) / T; // 0..1
    boltK = vmSeg(t, 0.1, 0.25) * (1 - vmSeg(t, 0.82, 0.97));
    const lift = vmSeg(t, 0.22, 0.35) * (1 - vmSeg(t, 0.7, 0.82));
    const back = vmSeg(t, 0.35, 0.5) * (1 - vmSeg(t, 0.55, 0.7));
    P.carrier.rotation.z = lift * 1.2;
    P.carrier.position.z += back * 0.09;
    if (t > 0.48 && t < 0.5 && !VMS.ejectedBolt) { vmEject(r); VMS.ejectedBolt = true; }
    if (t > 0.6) VMS.ejectedBolt = false;
  }

  // reload: tilt, mag out, new mag in, slap, charge
  if (A.weapon === 'reload') {
    const t = 1 - (A.endReload - A.time) / cfg.RELOAD_TIME;
    reloadK = vmSeg(t, 0.08, 0.25) * (1 - vmSeg(t, 0.8, 0.95));
    const out = vmSeg(t, 0.22, 0.38), away = vmSeg(t, 0.38, 0.48), back = vmSeg(t, 0.5, 0.62), seat = vmSeg(t, 0.62, 0.7);
    const m = P.mag;
    m.position.y = H(m).p.y - (out * 0.06 + away * 0.25) * (1 - back) - (back * (1 - seat)) * 0.06;
    m.rotation.x = H(m).r.x + (away * (1 - back)) * 0.6;
    m.visible = !(away > 0.95 && back < 0.05);
    if (r.gun.kind !== 'bolt') {
      const ch = vmSeg(t, 0.78, 0.84) * (1 - vmSeg(t, 0.86, 0.9));
      if (P.charging) P.charging.position.z += ch * 0.06;
      P.carrier.position.z += ch * 0.06;
    } else {
      const c = vmSeg(t, 0.75, 0.8) * (1 - vmSeg(t, 0.88, 0.93));
      P.carrier.rotation.z = c * 1.2;
      boltK = Math.max(boltK, c);
    }
    r.gun.root.rotation.z = 0.25 * reloadK;
  }

  // draw: gun swings up from below with a twist
  if (A.weapon === 'swap') {
    const t = 1 - Math.max(0, (A.endSwap - A.time) / 0.45);
    r.gun.root.rotation.x = -0.9 * (1 - vmEase(t));
    r.gun.root.rotation.z = 0.5 * (1 - vmEase(t));
  }

  // inspect (T): show the left side, then the right
  if (VMS.inspectT > 0) {
    if (A.weapon !== 'ready' || A.ads > 0.1 || Ts) VMS.inspectT = 0;
    VMS.inspectT -= dt;
    const t = 1 - VMS.inspectT / 2.4;
    const a = vmSeg(t, 0, 0.25) * (1 - vmSeg(t, 0.45, 0.65));
    const b = vmSeg(t, 0.5, 0.7) * (1 - vmSeg(t, 0.85, 1));
    r.gun.root.rotation.y = a * 0.9 - b * 0.6;
    r.gun.root.rotation.z = -a * 0.5 + b * 0.35;
    r.gun.root.position.x = -a * 0.06 + b * 0.02;
    r.gun.root.position.y = a * 0.03;
  }

  vmPoseHands(r, reloadK, boltK);

  // casings
  for (const s of VMS.shells) {
    if (s.t <= 0) continue;
    s.t -= dt;
    s.v.y -= 6 * dt;
    s.m.position.addScaledVector(s.v, dt);
    s.m.rotation.x += dt * 20; s.m.rotation.z += dt * 13;
    if (s.t <= 0) s.m.visible = false;
  }
}

function vmApplyLoadout() {
  vmInstall('ar', VM_LOAD.ar);
  vmInstall('sniper', VM_LOAD.sniper);
  try { localStorage.setItem(VM_LOAD_KEY, JSON.stringify(VM_LOAD)); } catch {}
}
vmApplyLoadout();

window.__game.vm = VMS;
window.__game.loadout = VM_LOAD;
window.__game.setGun = (slot, id) => { VM_LOAD[slot] = id; vmApplyLoadout(); };
// Blender models stream in after start-up; swap them in as each one arrives
window.__game.onModels = (tag) => {
  if (tag === 'hands' || VM_LOAD.ar === tag || VM_LOAD.sniper === tag) vmApplyLoadout();
  if (VMP.id && (tag === VMP.id || tag === 'hands') && !ge('menu').classList.contains('hide')) vmPreviewShow(VMP.id);
};
for (const t of ['hands', VM_LOAD.ar, VM_LOAD.sniper, ...Object.keys(VM_GUNS)]) vmGlbLoad(t).then(() => window.__game.onModels(t), () => {});

// ---- loadout picker with an assembly preview ----
const VM_ORDER = ['lower', 'upper', 'carrier', 'charging', 'barrel', 'handguard', 'stock', 'optic', 'mag'];
const VM_FROM = {
  lower: [0, -0.05, 0], upper: [0, 0.28, 0], carrier: [0.32, 0.05, 0], charging: [0, 0.1, 0.35],
  barrel: [0, 0.04, -0.45], handguard: [0, -0.2, -0.3], stock: [0, 0.05, 0.45], optic: [0, 0.35, 0], mag: [0, -0.38, 0.05],
};
const VMP = { r: null, scene: null, cam: null, gun: null, t0: 0, id: null, running: false };

function vmPreviewInit(canvas) {
  VMP.r = new Ao({ canvas, antialias: true, alpha: true });
  VMP.r.setPixelRatio(Math.min(2, devicePixelRatio));
  VMP.r.toneMapping = 4; // ACES filmic
  VMP.scene = new oi();
  VMP.scene.add(new dr(0xdfe8ff, 0x3a3026, 2.6));
  const key = new fr(0xffe2c4, 4.5); key.position.set(1.5, 2, 2); VMP.scene.add(key);
  const rim = new fr(0x9fc4ff, 2); rim.position.set(-2, 1, -1.5); VMP.scene.add(rim);
  VMP.cam = new zt(28, 2, 0.01, 20);
  VMP.cam.position.set(0.12, 0.14, 1.3);
  VMP.cam.lookAt(0, -0.05, -0.2);
}

function vmPreviewShow(id) {
  if (!VMP.r) return;
  if (VMP.gun) VMP.scene.remove(VMP.gun.root);
  const gun = VM_GUNS[id].build();
  gun.root.position.set(0, 0, 0.12);
  if (gun.glb) gun.root.scale.setScalar(1.25); // the Blender guns are true to size, a bit smaller than the old ones
  for (const [name, o] of Object.entries(gun.parts)) o.userData.home = { p: o.position.clone(), r: o.rotation.clone() };
  VMP.scene.add(gun.root);
  VMP.gun = gun; VMP.id = id; VMP.t0 = performance.now(); VMP.snapped = new Set();
  if (!VMP.running) { VMP.running = true; requestAnimationFrame(vmPreviewLoop); }
}

function vmBackOut(x) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }

function vmPreviewLoop() {
  const menuOpen = !ge('menu').classList.contains('hide');
  if (!menuOpen || !VMP.gun) { VMP.running = false; return; }
  requestAnimationFrame(vmPreviewLoop);
  const c = VMP.r.domElement;
  const w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.floor(w * VMP.r.getPixelRatio())) { VMP.r.setSize(w, h, false); VMP.cam.aspect = w / h; VMP.cam.updateProjectionMatrix(); }
  const t = (performance.now() - VMP.t0) / 1000;
  const P = VMP.gun.parts;
  const order = VM_ORDER.filter((n) => P[n]);
  order.forEach((name, i) => {
    const o = P[name], H = o.userData.home, f = VM_FROM[name] || [0, 0.3, 0];
    const k = Math.max(0, Math.min(1, (t - 0.25 - i * 0.24) / 0.38));
    const e = vmBackOut(k);
    o.visible = k > 0 || name === 'lower';
    o.position.set(H.p.x + f[0] * (1 - e), H.p.y + f[1] * (1 - e), H.p.z + f[2] * (1 - e));
    o.rotation.set(H.r.x + (1 - e) * 0.8 * Math.sign(f[1] || 1), H.r.y + (1 - e) * 0.6, H.r.z);
    if (k >= 1 && !VMP.snapped.has(name)) { VMP.snapped.add(name); try { pt.click(0); } catch {} }
  });
  const done = t - 0.25 - order.length * 0.24;
  VMP.gun.root.rotation.y = -0.55 + (done > 0 ? Math.sin(done * 0.5) * 0.5 : 0);
  VMP.gun.root.rotation.x = 0.08;
  VMP.r.render(VMP.scene, VMP.cam);
}

function vmStatBars(slot) {
  const w = Object.assign({}, VM_BASE[slot], VM_GUNS[VM_LOAD[slot]].stats);
  const dmg = Math.min(1, w.DAMAGE / 140), rate = Math.min(1, w.RATE / 15), range = Math.min(1, w.FALLOFF[1] / 120);
  const bar = (label, v) => `<div class="vmStat"><span>${label}</span><div class="llBar"><i style="width:${Math.round(v * 100)}%"></i></div></div>`;
  return bar('Damage', dmg) + bar('Fire rate', rate) + bar('Range', range) + bar('Magazine', Math.min(1, w.CLIP / 40));
}

function vmRenderLoadout(focus) {
  let el = ge('vmLoadout');
  if (!el) {
    ge('llProfile').insertAdjacentHTML('beforebegin', '<div id="vmLoadout"><canvas id="vmPreview"></canvas><div id="vmPick"></div></div>');
    el = ge('vmLoadout');
    vmPreviewInit(ge('vmPreview'));
  }
  const slots = [['ar', 'PRIMARY'], ['sniper', 'SECONDARY']];
  ge('vmPick').innerHTML = slots.map(([slot, label]) => {
    const chips = Object.entries(VM_GUNS).filter(([, g]) => g.slot === slot).map(([id, g]) =>
      `<button class="llChip${VM_LOAD[slot] === id ? ' on' : ''}" data-gun="${id}">${g.name}</button>`).join('');
    const g = VM_GUNS[VM_LOAD[slot]];
    return `<div class="vmSlot"><h4>${label}</h4>${chips}<div class="vmRole">${g.role}</div>${vmStatBars(slot)}</div>`;
  }).join('');
  ge('vmPick').querySelectorAll('[data-gun]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.gun;
    VM_LOAD[VM_GUNS[id].slot] = id;
    try { pt.init(); } catch {}
    vmApplyLoadout();
    vmRenderLoadout(id);
  }));
  vmPreviewShow(focus || VM_LOAD.ar);
}

(function () {
  const css = document.createElement('style');
  css.textContent = `#vmLoadout{pointer-events:auto;margin:18px auto 0;max-width:860px;display:grid;grid-template-columns:1.3fr 1fr;gap:14px;text-align:left;background:var(--glass);border:1px solid rgba(255,255,255,.12)}
#vmPreview{width:100%;height:230px;display:block}
#vmPick{padding:12px 14px 12px 0;display:grid;gap:12px}
.vmSlot h4{margin:0 0 6px;font-size:12px;letter-spacing:.25em;opacity:.7}
.vmRole{font-size:13px;opacity:.75;margin:4px 0 6px}
.vmStat{display:grid;grid-template-columns:78px 1fr;align-items:center;gap:8px;font-size:12px;opacity:.85}.vmStat .llBar{margin:0}
@media (max-width:760px){#vmLoadout{grid-template-columns:1fr}#vmPick{padding:0 14px 12px}}`;
  document.head.appendChild(css);
  vmRenderLoadout();
  new MutationObserver(() => { if (!ge('menu').classList.contains('hide') && VMP.id) vmPreviewShow(VMP.id); })
    .observe(ge('menu'), { attributes: true, attributeFilter: ['class'] });
})();
window.__game.preview = VMP; window.__game.previewFrame = vmPreviewLoop;
