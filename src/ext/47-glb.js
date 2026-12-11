// Loader for the Blender-made guns and hands in models/ (see blender/README.md).
// A small GLB reader for exactly what blender/build.py exports: a node tree with translation /
// rotation / scale, meshes with POSITION, NORMAL, TEXCOORD_0 and indices, and material names.
// Each asset's baked maps sit beside it as <name>_base.webp, _normal.webp and _orm.webp
// (occlusion in R, roughness in G, metalness in B, which is how three.js reads them).
const VM_GLB = { assets: {}, pending: {}, mats: {}, base: 'models/' };
const VM_GLB_GEO = Object.getPrototypeOf(Ke);
// the box's attribute class is Float32BufferAttribute; its parent is the plain BufferAttribute
const VM_GLB_ATTR = Object.getPrototypeOf(new Ke(1, 1, 1).getAttribute('position').constructor);

function vmGlbImage(url) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('image ' + url));
    im.src = url;
  });
}

function vmGlbTex(img, srgb) {
  const t = new cr(img);
  t.flipY = false;
  t.wrapS = t.wrapT = jr;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = 'srgb';
  t.needsUpdate = true;
  return t;
}

function vmGlbParse(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
  let off = 12, json = null, bin = null;
  while (off < buf.byteLength) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, off + 8, len)));
    else if (type === 0x004e4942) bin = buf.slice(off + 8, off + 8 + len);
    off += 8 + len;
  }
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const types = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array, 5122: Int16Array, 5120: Int8Array };
  const acc = (i) => {
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView], T = types[a.componentType], n = comps[a.type];
    return { arr: new T(bin, (bv.byteOffset || 0) + (a.byteOffset || 0), a.count * n), n, norm: !!a.normalized };
  };
  return { json, acc };
}

function vmGlbMaterial(tag, name) {
  if (name === 'Glass') return VM_MAT.glass;
  if (name === 'Lens') return VM_MAT.lens;
  if (name === 'Dot') return VM_MAT.dot;
  return VM_GLB.mats[tag];
}

// Builds a fresh Object3D tree from a parsed asset (geometry and materials are shared).
function vmGlbInstance(asset) {
  const { json } = asset;
  const make = (ni) => {
    const nd = json.nodes[ni], o = new cn();
    o.name = nd.name || '';
    if (nd.translation) o.position.fromArray(nd.translation);
    if (nd.rotation) o.quaternion.fromArray(nd.rotation);
    if (nd.scale) o.scale.fromArray(nd.scale);
    if (nd.extras) Object.assign(o.userData, nd.extras);
    if (nd.mesh !== undefined) for (const g of asset.meshes[nd.mesh]) {
      const m = new Ne(g.geo, vmGlbMaterial(asset.tag, g.mat));
      m.name = g.mat;
      o.add(m);
    }
    for (const c of nd.children || []) o.add(make(c));
    return o;
  };
  const scene = json.scenes[json.scene || 0];
  const root = new cn();
  for (const ni of scene.nodes) root.add(make(ni));
  return root;
}

function vmGlbLoad(tag) {
  if (VM_GLB.assets[tag]) return Promise.resolve(VM_GLB.assets[tag]);
  if (VM_GLB.pending[tag]) return VM_GLB.pending[tag];
  const base = VM_GLB.base + tag;
  const p = Promise.all([
    fetch(base + '.glb').then((r) => { if (!r.ok) throw new Error(tag + '.glb ' + r.status); return r.arrayBuffer(); }),
    vmGlbImage(base + '_base.webp'), vmGlbImage(base + '_normal.webp'), vmGlbImage(base + '_orm.webp'),
  ]).then(([buf, ib, inm, io]) => {
    const { json, acc } = vmGlbParse(buf);
    const orm = vmGlbTex(io, false);
    const mat = new ot({ map: vmGlbTex(ib, true), normalMap: vmGlbTex(inm, false), roughnessMap: orm, metalnessMap: orm, aoMap: orm,
      roughness: 1, metalness: 1, aoMapIntensity: 0.85 });
    mat.name = tag + '_pbr';
    VM_GLB.mats[tag] = mat;
    const meshes = json.meshes.map((me) => me.primitives.map((pr) => {
      const geo = new VM_GLB_GEO();
      for (const [k, name] of [['POSITION', 'position'], ['NORMAL', 'normal'], ['TEXCOORD_0', 'uv']]) {
        if (pr.attributes[k] === undefined) continue;
        const a = acc(pr.attributes[k]);
        geo.setAttribute(name, new VM_GLB_ATTR(a.arr, a.n, a.norm));
      }
      if (pr.indices !== undefined) { const a = acc(pr.indices); geo.setIndex(new VM_GLB_ATTR(a.arr, 1)); }
      geo.computeBoundingSphere();
      const mi = pr.material;
      return { geo, mat: mi !== undefined ? json.materials[mi].name : '' };
    }));
    const asset = { tag, json, meshes };
    VM_GLB.assets[tag] = asset;
    return asset;
  });
  VM_GLB.pending[tag] = p;
  p.catch((e) => { console.warn('model load failed', tag, e); delete VM_GLB.pending[tag]; });
  return p;
}

// A gun in the same shape vmModel returns, or null while its model is still loading.
function vmGlbGun(tag) {
  const asset = VM_GLB.assets[tag];
  if (!asset) { vmGlbLoad(tag).then(() => window.__game && window.__game.onModels && window.__game.onModels(tag), () => {}); return null; }
  const tree = vmGlbInstance(asset);
  const gun = tree.children.find((c) => c.name === tag) || tree.children[0];
  const root = new cn(), P = {}, A = {};
  for (const c of gun.children.slice()) {
    if (c.name[0] === '@') A[c.name.slice(1)] = c.position.toArray();
    else { P[c.name] = c; root.add(c); }
  }
  return { root, parts: P, grip: A.grip, fore: A.fore, magPos: P.mag.position.toArray(), muzzle: A.muzzle, sightY: A.sight[1],
    kind: gun.userData.kind || 'auto', glb: true };
}

// Hands and sleeve: { R, L, sleeve, wristR, wristL } or null while loading.
function vmGlbHands() {
  const asset = VM_GLB.assets.hands;
  if (!asset) { vmGlbLoad('hands').then(() => window.__game && window.__game.onModels && window.__game.onModels('hands'), () => {}); return null; }
  const tree = vmGlbInstance(asset), h = tree.children[0], get = (n) => h.children.find((c) => c.name === n);
  return { R: get('handR'), L: get('handL'), sleeve: get('sleeve'), wristR: get('@wristR').position.clone(), wristL: get('@wristL').position.clone() };
}
