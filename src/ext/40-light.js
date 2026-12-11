// Light vs dark (Survival):
// - The flashlight is a trade: drones lock on faster while it is on, and see less far
//   at night while it is off.
// - Flares (G, 2 per wave) pull drones toward them; kamikazes blow up on them.
// - A generator powers the lamps and radar. Some drones go for it. If it falls, the
//   lamps and radar go dark until you crouch next to it (hold C) to repair it.

const LLL = {
  gen: null, genHp: 600, GEN_MAX: 600, genDown: false, genPos: it(),
  flares: [], flareCharges: 2, beams: [], prompt: null, repaired: 0,
  baseRange: {}, baseReaction: je.REACTION_TIME,
};
for (const t of Object.keys(je.DRONE)) LLL.baseRange[t] = je.DRONE[t].range;

// ---- generator mesh (part of collision, placed per map) ----
(function () {
  const g = new cn();
  const body = new Ne(new Ke(1.8, 1.3, 1.1), new ot({ color: 0x4a4f45, metalness: 0.6, roughness: 0.5 }));
  body.position.y = 0.65; g.add(body);
  const cap = new Ne(new Ke(1.9, 0.12, 1.2), new ot({ color: 0x2b2e2a, metalness: 0.7, roughness: 0.4 }));
  cap.position.y = 1.36; g.add(cap);
  const panelMat = new En({ color: new Be(0.6, 2.4, 0.9), toneMapped: false });
  const panel = new Ne(new Ke(0.9, 0.35, 0.02), panelMat);
  panel.position.set(0, 0.85, 0.56); g.add(panel);
  const exhaust = new Ne(new Xt(0.09, 0.09, 0.6, 8), new ot({ color: 0x222222, metalness: 0.8 }));
  exhaust.position.set(0.6, 1.6, -0.3); g.add(exhaust);
  g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  LLL.gen = g;
  LLL.panelMat = panelMat;
})();

const LLL_GEN_SPOT = { outpost: [0, 2], ridge: [0, 0], sawmill: [-2, -1], quarry: [0, 15] };

function llPlaceGenerator(mapId, col) {
  const [x, z] = LLL_GEN_SPOT[mapId] || [0, 2];
  LLL.gen.position.set(x, It(x, z), z);
  LLL.genPos.set(x, It(x, z) + 1.75, z);
  if (LLL.gen.parent) LLL.gen.parent.remove(LLL.gen);
  col.add(LLL.gen);
}

// ---- flare pool (lights are created now so the light count never changes) ----
for (let i = 0; i < 2; i++) {
  const light = new li(0xff4a2a, 0, 28, 2);
  jt.add(light);
  const stick = new Ne(new Xt(0.04, 0.04, 0.32, 8), new En({ color: new Be(3, 0.5, 0.3), toneMapped: false }));
  const glow = new Tn(new un({ map: jn('rgba(255,120,90,1)', 'rgba(255,40,20,0.5)'), blending: Nn, depthWrite: false }));
  glow.scale.setScalar(1.6);
  stick.visible = glow.visible = false;
  jt.add(stick, glow);
  LLL.flares.push({ light, stick, glow, pos: it(), vel: it(), t: 0, rest: false });
}
// beam pool for drones attacking the generator
for (let i = 0; i < 4; i++) {
  const b = new Ne(new Ke(0.05, 0.05, 1), new En({ color: new Be(3, 0.6, 0.4), toneMapped: false }));
  b.visible = false; jt.add(b);
  LLL.beams.push({ m: b, t: 0 });
}

addEventListener('keydown', (e) => {
  if (A.mode !== 'play' || A.pvp || A.rush || e.repeat) return;
  if (e.code === 'KeyG') llThrowFlare();
});

function llThrowFlare() {
  if (LLL.flareCharges <= 0) { ws('NO FLARES · REFILL NEXT WAVE', '#ff9a7a'); return; }
  const f = LLL.flares.find((x) => x.t <= 0) || LLL.flares.reduce((a, b) => (a.t < b.t ? a : b));
  LLL.flareCharges--;
  const dir = it(0, 0, -1).applyQuaternion(Me.quaternion);
  f.pos.copy(Me.position).addScaledVector(dir, 0.6);
  f.vel.copy(dir).multiplyScalar(17).add(it(0, 4, 0)).add(it(Z.vel.x * 0.5, 0, Z.vel.z * 0.5));
  f.t = 9; f.rest = false;
  f.stick.visible = f.glow.visible = true;
  pt.burst({ dur: 0.35, freq: 900, to: 300, vol: 0.2 });
  In('flare');
  llFlareHud();
}

function llFlareHud() {
  const el = ge('llFlares');
  if (el) el.textContent = `FLARES ${LLL.flareCharges} · G`;
}

const llRayF = new Wi(it(), it());
function llTickFlares(dt) {
  for (const f of LLL.flares) {
    if (f.t <= 0) continue;
    f.t -= dt;
    if (!f.rest) {
      f.vel.y -= 18 * dt;
      const stepLen = f.vel.length() * dt;
      llRayF.origin.copy(f.pos); llRayF.direction.copy(f.vel).normalize();
      const hit = Dr.rayIntersect(llRayF);
      if (hit && hit.distance < stepLen) { f.pos.copy(hit.position).addScaledVector(llRayF.direction, -0.1); f.rest = true; }
      else f.pos.addScaledVector(f.vel, dt);
      const g = It(f.pos.x, f.pos.z) + 0.08;
      if (f.pos.y < g) { f.pos.y = g; f.rest = true; }
    }
    const fade = Math.min(1, f.t);
    f.light.intensity = (32 + Math.sin(A.time * 37) * 6 + Math.sin(A.time * 13) * 5) * fade;
    f.light.position.copy(f.pos).add(it(0, 0.4, 0));
    f.stick.position.copy(f.pos);
    f.glow.position.copy(f.pos).add(it(0, 0.15, 0));
    f.glow.material.opacity = fade;
    if (f.t <= 0) { f.light.intensity = 0; f.stick.visible = f.glow.visible = false; }
  }
}

function llActiveFlare(near) {
  let best = null, bd = 42;
  for (const f of LLL.flares) {
    if (f.t <= 0.3) continue;
    const d = f.pos.distanceTo(near);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

function llBeam(from, to) {
  const b = LLL.beams.find((x) => x.t <= 0) || LLL.beams[0];
  const m = b.m;
  m.position.copy(from).add(to).multiplyScalar(0.5);
  m.scale.set(1, 1, from.distanceTo(to));
  m.lookAt(to);
  m.visible = true;
  b.t = 0.08;
}

function llHurtGenerator(n) {
  if (LLL.genDown) return;
  LLL.genHp = Math.max(0, LLL.genHp - n);
  if (LLL.genHp <= 0) {
    LLL.genDown = true;
    bs('GENERATOR DOWN', 'Lamps and radar are dark. Crouch next to it (hold C) to repair');
    pt.boom(LLL.genPos);
    Cl(0.4);
  }
}

function llDroneGenAttack(dt) {
  const P = Me.position;
  for (const d of yn) {
    if (d.llGen === undefined) d.llGen = d.type === 'kamikaze' ? Math.random() < 0.3 : Math.random() < 0.35;
    const flare = llActiveFlare(d.position);
    const pd = d.position.distanceTo(P);
    if (flare && pd > 9) {
      d.lastKnown.set(flare.pos.x, flare.pos.y, flare.pos.z);
      if (d.type === 'kamikaze' && d.position.distanceTo(flare.pos) < 2.6 && !d.detonate) {
        d.detonate = true;
        if (typeof llProgress === 'function') llProgress('flare');
      }
      continue;
    }
    if (!d.llGen || LLL.genDown || pd < 14) continue;
    d.lastKnown.set(LLL.genPos.x, LLL.genPos.y, LLL.genPos.z);
    const gd = d.position.distanceTo(LLL.genPos);
    if (d.type === 'kamikaze') {
      if (gd < 2.6 && !d.detonate) { d.detonate = true; llHurtGenerator(110); }
      continue;
    }
    d.llGenCD = (d.llGenCD || 1) - dt;
    if (gd < 24 && d.llGenCD <= 0) {
      d.llGenCD = 1.5 + Math.random();
      const from = it(d.position.x, d.position.y, d.position.z);
      if (bl(from, LLL.genPos)) {
        llBeam(from, LLL.genPos);
        pt.zap(from);
        llHurtGenerator(d.type === 'heavy' ? 30 : 12);
      }
    }
  }
}

// called every frame from llFrame
function llLightFrame(dt) {
  for (const b of LLL.beams) if (b.t > 0 && (b.t -= dt) <= 0) b.m.visible = false;
  if (A.pvp || A.rush) return;
  llTickFlares(dt);
  if (A.mode !== 'play') return;

  // flashlight trade-off
  const night = A.dayK || 0;
  je.REACTION_TIME = A.flash ? LLL.baseReaction * 0.45 : LLL.baseReaction * (1 + night * 0.6);
  for (const t of Object.keys(je.DRONE)) je.DRONE[t].range = LLL.baseRange[t] * (A.flash ? 1.15 : 1 - 0.35 * night);

  llDroneGenAttack(dt);

  // repair: crouch next to the generator
  const near = Z.collider.start.distanceTo(LLL.genPos) < 3.4;
  const crouching = fn.KeyC || fn.ControlLeft;
  if (near && crouching && LLL.genHp < LLL.GEN_MAX) {
    const add = 90 * dt;
    LLL.genHp = Math.min(LLL.GEN_MAX, LLL.genHp + add);
    LLL.repaired += add;
    if (typeof llProgress === 'function' && LLL.repaired >= 100) { llProgress('repair', Math.floor(LLL.repaired / 100)); LLL.repaired %= 100; }
    if (LLL.genDown && LLL.genHp >= LLL.GEN_MAX * 0.5) { LLL.genDown = false; bs('POWER RESTORED', 'Lamps and radar are back'); pt.pickup(); }
  }

  // darkness when the generator is down
  const k = LLL.genHp / LLL.GEN_MAX;
  LLL.panelMat.color.setRGB(LLL.genDown ? 2.4 : 0.6 + (1 - k) * 2, LLL.genDown ? 0.2 : 2.4 * k, 0.4 * k);
  if (LLL.genDown) {
    for (const l of LLM_STATE.lamps) { l.light.intensity = 0; if (l.glow) l.glow.visible = false; }
    Dn.hemi.intensity *= 0.3;
    Dn.sun.intensity *= 0.4;
  } else for (const l of LLM_STATE.lamps) if (l.glow) l.glow.visible = true;
  ge('radar').style.visibility = LLL.genDown ? 'hidden' : 'visible';

  llLightHud(near);
}

function llLightHud(near) {
  const bar = ge('llGenFill');
  if (!bar) return;
  bar.style.width = (LLL.genHp / LLL.GEN_MAX) * 100 + '%';
  bar.style.background = LLL.genDown ? '#c43b2a' : LLL.genHp < LLL.GEN_MAX * 0.35 ? '#e8a54f' : '#7fe08a';
  ge('llGenTxt').textContent = LLL.genDown ? 'GENERATOR DOWN' : 'GENERATOR';
  const prompt = near && LLL.genHp < LLL.GEN_MAX ? 'HOLD C TO REPAIR' : A.flash ? 'LIGHT ON · DRONES LOCK FASTER' : '';
  ge('llPrompt').textContent = prompt;
}

// run and wave hooks
function llLightRunStart() {
  LLL.genHp = LLL.GEN_MAX; LLL.genDown = false; LLL.flareCharges = 2; LLL.repaired = 0;
  for (const f of LLL.flares) { f.t = 0; f.light.intensity = 0; f.stick.visible = f.glow.visible = false; }
  ge('radar').style.visibility = 'visible';
  llFlareHud();
}
function llLightWave(w) {
  if (w > 1 && LLL.genHp >= LLL.GEN_MAX * 0.5 && typeof llGainXp === 'function') llGainXp(80, 'generator held');
  LLL.flareCharges = Math.max(LLL.flareCharges, 2);
  llFlareHud();
}

(function () {
  const css = document.createElement('style');
  css.textContent = `#llGen{position:fixed;left:50%;top:78px;transform:translateX(-50%);width:200px;text-align:center;font-size:11px;letter-spacing:.25em;opacity:.9}
#llGen .llBar{height:5px}#llPrompt{position:fixed;left:50%;top:60%;transform:translateX(-50%);font-size:14px;letter-spacing:.25em;color:#ffd27a;text-shadow:0 2px 8px rgba(0,0,0,.7)}
#llFlares{position:fixed;right:24px;bottom:118px;font-size:13px;letter-spacing:.2em;opacity:.85}`;
  document.head.appendChild(css);
  ge('hud').insertAdjacentHTML('beforeend', '<div id="llGen"><span id="llGenTxt">GENERATOR</span><div class="llBar"><i id="llGenFill"></i></div></div><div id="llPrompt"></div><div id="llFlares"></div>');
  llFlareHud();
})();

window.__game.light = LLL;
window.__game.throwFlare = llThrowFlare;
