// Gunfeel: what makes a shot feel real, layered on top of the bundle's fire code (YM).
//  - Audio: every shot is a mechanical click + a sharp report + a low thump + a body, through a
//    compressor and a per-map outdoor reverb with slapback echoes; casings tinkle, low ammo ticks,
//    reload and bolt foley follow the animation, and hits / headshots / kills each sound different.
//  - Hit feedback: animated hitmarker (white body, red-orange head, big red X for kills) and
//    damage numbers that rise from the hit point.
//  - Kick: a spring-driven viewmodel kick (back + muzzle rise), a quick FOV punch, and the
//    bundle's recoil pattern and recovery underneath.
//  - Impacts: bullet holes (one instanced mesh), dust puffs coloured by the ground, sparks
//    (bundle), and a knockback shove on drones.
// Hooks patched into YM: llShotSound() replaces pt.shot/pt.snipe, llShot(...) runs after each shot.

const GF = {
  ctx: null, bus: null, verb: null, verbKind: null, crunch: null,
  kick: { z: 0, vz: 0, r: 0, vr: 0 }, fovPunch: 0,
  reloadMarks: new Set(), boltMarks: new Set(), lastWeapon: 'ready',
  hits: [], decal: null, decalN: 0, puffs: [],
};

// ---------------------------------------------------------------- audio graph
function gfAudio() {
  if (!pt.ctx) return null;
  if (GF.ctx === pt.ctx) return GF;
  const c = (GF.ctx = pt.ctx);
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 6; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.12;
  GF.bus = c.createGain(); GF.bus.gain.value = 0.95;
  GF.bus.connect(comp).connect(pt.master);
  GF.verb = c.createConvolver();
  GF.verbOut = c.createGain(); GF.verbOut.gain.value = 0.5;
  GF.verb.connect(GF.verbOut).connect(pt.master);
  GF.send = c.createGain(); GF.send.gain.value = 0.4; GF.send.connect(GF.verb);
  // soft clipper for a little crunch on the report
  GF.crunch = c.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 2.6); }
  GF.crunch.curve = curve;
  GF.crunch.connect(GF.bus); GF.crunch.connect(GF.send);
  gfSetVerb();
  return GF;
}

// outdoor impulse responses: decaying noise plus discrete slapback reflections per biome
const GF_VERB = {
  storm: { len: 1.4, decay: 3.2, slaps: [[0.09, 0.25], [0.21, 0.15]], damp: 0.6 },
  yard: { len: 2.0, decay: 2.2, slaps: [[0.06, 0.4], [0.14, 0.3], [0.33, 0.22], [0.55, 0.12]], damp: 0.25 },
  snow: { len: 1.0, decay: 4.5, slaps: [[0.12, 0.12]], damp: 0.85 },
  desert: { len: 2.6, decay: 1.8, slaps: [[0.4, 0.3], [0.95, 0.18]], damp: 0.35 },
};
function gfSetVerb() {
  const kind = (typeof LLB_STATE !== 'undefined' && LLB_STATE.id) || 'storm';
  if (!GF.ctx || GF.verbKind === kind) return;
  GF.verbKind = kind;
  const v = GF_VERB[kind] || GF_VERB.storm, c = GF.ctx, n = Math.floor(c.sampleRate * v.len);
  const ir = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / c.sampleRate, raw = Math.random() * 2 - 1;
      lp += (raw - lp) * (1 - v.damp * Math.min(1, t * 2)); // gets darker as it decays
      d[i] = lp * Math.exp(-t * v.decay) * 0.35;
    }
    for (const [t, g] of v.slaps) { // echoes off walls, ridges, buildings
      const at = Math.floor((t + ch * 0.007) * c.sampleRate);
      for (let i = 0; i < 300 && at + i < n; i++) d[at + i] += (Math.random() * 2 - 1) * g * Math.exp(-i / 60);
    }
  }
  GF.verb.buffer = ir;
}

function gfNoise(dest, { t0, dur, f0, f1 = f0, type = 'bandpass', q = 0.8, vol, attack = 0.001, rate = 1 }) {
  const c = GF.ctx, src = c.createBufferSource();
  src.buffer = pt.noise; src.playbackRate.value = rate;
  const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.05);
}
function gfTone(dest, { t0, dur, f0, f1 = f0, vol, type = 'sine', attack = 0.002 }) {
  const c = GF.ctx, o = c.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
}

// per-gun voice: report brightness, thump pitch, body length, tail amount
const GF_GUN = {
  carbine: { rep: [5200, 900], repDur: 0.075, thump: [150, 42], thumpDur: 0.16, body: 0.22, vol: 1, send: 0.45, mech: 3400 },
  smg: { rep: [6200, 1400], repDur: 0.055, thump: [190, 60], thumpDur: 0.11, body: 0.14, vol: 0.78, send: 0.32, mech: 4200 },
  longbow: { rep: [4200, 500], repDur: 0.12, thump: [105, 30], thumpDur: 0.34, body: 0.5, vol: 1.35, send: 0.8, mech: 2600 },
  warden: { rep: [4800, 650], repDur: 0.1, thump: [125, 36], thumpDur: 0.24, body: 0.34, vol: 1.15, send: 0.62, mech: 3000 },
};
function gfGunId() { const r = typeof VMS !== 'undefined' && VMS.rigs[A.gun]; return (r && r.id) || (A.gun === 'sniper' ? 'longbow' : 'carbine'); }

function llShotSound() {
  if (!gfAudio()) return;
  gfSetVerb();
  const v = GF_GUN[gfGunId()] || GF_GUN.carbine, c = GF.ctx, t0 = c.currentTime + 0.001, j = 0.96 + Math.random() * 0.08;
  GF.send.gain.setValueAtTime(v.send, t0);
  const k = v.vol;
  gfNoise(GF.bus, { t0, dur: 0.018, f0: v.mech * j, q: 3, vol: 0.35 * k });                                   // hammer / bolt click
  gfNoise(GF.crunch, { t0, dur: v.repDur, f0: v.rep[0] * j, f1: v.rep[1], type: 'lowpass', q: 0.9, vol: 1.1 * k, rate: 1.3 }); // the crack
  gfTone(GF.crunch, { t0, dur: v.thumpDur, f0: v.thump[0] * j, f1: v.thump[1], vol: 0.95 * k });            // chest thump
  gfNoise(GF.bus, { t0: t0 + 0.004, dur: v.body, f0: 1400 * j, f1: 160, type: 'lowpass', q: 0.6, vol: 0.45 * k, attack: 0.006 }); // body
  gfNoise(GF.send, { t0: t0 + 0.01, dur: v.body * 2.2, f0: 900, f1: 120, type: 'lowpass', vol: 0.35 * k, attack: 0.02 });       // into the tail
  const cfg = je.WEAPONS[A.gun];
  if (A.clip <= Math.ceil(cfg.CLIP * 0.3) && A.clip > 0) gfTone(GF.bus, { t0: t0 + 0.05, dur: 0.05, f0: 3600, f1: 3300, vol: 0.06, type: 'triangle' }); // low-ammo tick
  if (v !== GF_GUN.longbow && Math.random() < 0.55) gfCasing(t0 + 0.32 + Math.random() * 0.2);
}
function gfCasing(t0) {
  for (let b = 0; b < 3; b++) { // bounce, bounce, roll
    const t = t0 + b * (0.07 - b * 0.015), f = 5200 + Math.random() * 1500 - b * 500;
    gfTone(GF.bus, { t0: t, dur: 0.06, f0: f, f1: f * 0.98, vol: 0.05 / (b + 1), type: 'sine' });
    gfTone(GF.bus, { t0: t, dur: 0.04, f0: f * 1.47, vol: 0.025 / (b + 1), type: 'sine' });
  }
}
function gfFoley(kind) {
  if (!gfAudio()) return;
  const t0 = GF.ctx.currentTime + 0.001;
  const F = {
    magOut: () => { gfNoise(GF.bus, { t0, dur: 0.05, f0: 2400, q: 2, vol: 0.25 }); gfNoise(GF.bus, { t0: t0 + 0.05, dur: 0.12, f0: 700, f1: 300, q: 1, vol: 0.18 }); },
    magIn: () => { gfNoise(GF.bus, { t0, dur: 0.03, f0: 3000, q: 3, vol: 0.32 }); gfTone(GF.bus, { t0, dur: 0.06, f0: 260, f1: 140, vol: 0.25 }); },
    charge: () => { gfNoise(GF.bus, { t0, dur: 0.08, f0: 2000, f1: 3500, q: 2, vol: 0.22 }); gfNoise(GF.bus, { t0: t0 + 0.1, dur: 0.05, f0: 3800, q: 3, vol: 0.35 }); },
    boltUp: () => gfNoise(GF.bus, { t0, dur: 0.04, f0: 2800, q: 3, vol: 0.22 }),
    boltBack: () => gfNoise(GF.bus, { t0, dur: 0.1, f0: 1600, f1: 2600, q: 2, vol: 0.25 }),
    boltFwd: () => { gfNoise(GF.bus, { t0, dur: 0.08, f0: 2600, f1: 1500, q: 2, vol: 0.25 }); gfNoise(GF.bus, { t0: t0 + 0.08, dur: 0.03, f0: 3600, q: 3, vol: 0.3 }); },
    draw: () => { gfNoise(GF.bus, { t0, dur: 0.18, f0: 900, f1: 2200, q: 0.8, vol: 0.12 }); gfNoise(GF.bus, { t0: t0 + 0.2, dur: 0.03, f0: 3200, q: 3, vol: 0.2 }); },
  };
  F[kind] && F[kind]();
}
function gfHitSound(kind) {
  if (!gfAudio()) return;
  const t0 = GF.ctx.currentTime + 0.004;
  if (kind === 'body') { gfNoise(GF.bus, { t0, dur: 0.05, f0: 1800, q: 1.5, vol: 0.22 }); gfTone(GF.bus, { t0, dur: 0.05, f0: 900, f1: 600, vol: 0.12, type: 'triangle' }); }
  if (kind === 'head') { gfTone(GF.bus, { t0, dur: 0.22, f0: 2400, vol: 0.16, type: 'sine' }); gfTone(GF.bus, { t0, dur: 0.18, f0: 3610, vol: 0.07, type: 'sine' }); gfNoise(GF.bus, { t0, dur: 0.03, f0: 4000, q: 2, vol: 0.2 }); }
  if (kind === 'kill') { gfTone(GF.bus, { t0: t0 + 0.02, dur: 0.18, f0: 140, f1: 50, vol: 0.4 }); gfNoise(GF.bus, { t0: t0 + 0.02, dur: 0.12, f0: 1200, f1: 300, type: 'lowpass', vol: 0.3 }); gfTone(GF.bus, { t0, dur: 0.09, f0: 1500, f1: 1500, vol: 0.1, type: 'square' }); }
}
pt.hit = () => gfHitSound('body'); // every hit the bundle reports goes through the new sound

// ---------------------------------------------------------------- hitmarker + damage numbers
(function () {
  const css = document.createElement('style');
  css.textContent = `#hit{display:none!important}
#gfHit{position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:6;opacity:0}
#gfHit i{position:absolute;width:3px;height:11px;background:#fff;left:-1.5px;top:-5.5px;border-radius:1px;box-shadow:0 0 2px rgba(0,0,0,.8)}
#gfHit i:nth-child(1){transform:rotate(45deg) translateY(-12px)}#gfHit i:nth-child(2){transform:rotate(135deg) translateY(-12px)}
#gfHit i:nth-child(3){transform:rotate(225deg) translateY(-12px)}#gfHit i:nth-child(4){transform:rotate(315deg) translateY(-12px)}
#gfHit.head i{background:#ff8a3c}#gfHit.kill i{background:#ff3b3b;width:4px;height:15px;top:-7.5px;left:-2px}
#gfHit.go{animation:gfPop .26s ease-out}#gfHit.kill.go{animation:gfPop .42s ease-out}
@keyframes gfPop{0%{opacity:1;transform:scale(1.6)}35%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.05)}}
.gfDmg{position:fixed;left:0;top:0;font:700 15px Rajdhani,sans-serif;color:#fff;text-shadow:0 1px 3px #000;pointer-events:none;z-index:6;white-space:nowrap}
.gfDmg.head{color:#ffa04a;font-size:19px}.gfDmg.kill{color:#ff4b4b;font-size:21px}`;
  document.head.appendChild(css);
  document.body.insertAdjacentHTML('beforeend', '<div id="gfHit"><i></i><i></i><i></i><i></i></div>');
  for (let i = 0; i < 10; i++) {
    const el = document.createElement('div'); el.className = 'gfDmg'; el.style.display = 'none'; document.body.appendChild(el);
    GF.hits.push({ el, t: 0, pos: it(), drift: 0 });
  }
})();
function gfMarker(kind) {
  const el = ge('gfHit');
  el.className = kind; void el.offsetWidth; el.className = kind + ' go';
}
function gfNumber(pos, dmg, kind) {
  const h = GF.hits.reduce((a, b) => (a.t < b.t ? a : b));
  h.t = 0.75; h.pos.copy(pos); h.drift = (Math.random() - 0.5) * 30;
  h.el.textContent = Math.round(dmg); h.el.className = 'gfDmg ' + kind; h.el.style.display = '';
}
function gfNumbersFrame(dt) {
  for (const h of GF.hits) {
    if (h.t <= 0) continue;
    h.t -= dt;
    const p = pn.copy(h.pos).project(Me);
    if (h.t <= 0 || p.z > 1) { h.el.style.display = 'none'; h.t = 0; continue; }
    const k = 1 - h.t / 0.75;
    const x = (p.x * 0.5 + 0.5) * innerWidth + h.drift * k, y = (-p.y * 0.5 + 0.5) * innerHeight - 30 - k * 40;
    h.el.style.transform = `translate(${x | 0}px,${y | 0}px) scale(${1 + Math.max(0, 0.3 - k) * 1.5})`;
    h.el.style.opacity = Math.min(1, h.t * 3);
  }
}

// ---------------------------------------------------------------- impacts
(function () {
  const holeTex = jn('rgba(10,9,8,0.95)', 'rgba(25,22,18,0.55)');
  const mat = new En({ map: holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: true });
  const N = 96, m = new wi(new ia(0.055, 10), mat, N), z = new xt().makeScale(0, 0, 0);
  for (let i = 0; i < N; i++) m.setMatrixAt(i, z);
  m.frustumCulled = false; m.renderOrder = 2;
  jt.add(m);
  GF.decal = m;
  const puffTex = jn('rgba(255,255,255,0.8)', 'rgba(255,255,255,0.25)');
  for (let i = 0; i < 16; i++) {
    const s = new Tn(new un({ map: puffTex, transparent: true, depthWrite: false, opacity: 0, color: 0xffffff }));
    s.visible = false; jt.add(s);
    GF.puffs.push({ s, t: 0, v: it() });
  }
})();
const GF_DUST = { storm: 0x5a4a38, yard: 0x8a847a, snow: 0xf0f4f8, desert: 0xd2b48a };
const gfQ = new ai(), gfM = new xt(), gfN = it(), gfUp = it(0, 0, 1);
function gfImpact(point, normal) {
  const D = GF.decal, i = GF.decalN++ % D.count;
  gfQ.setFromUnitVectors(gfUp, normal);
  const sc = 0.7 + Math.random() * 0.6;
  gfM.compose(pn.copy(point).addScaledVector(normal, 0.012), gfQ, it(sc, sc, sc));
  D.setMatrixAt(i, gfM); D.instanceMatrix.needsUpdate = true;
  const p = GF.puffs.reduce((a, b) => (a.t < b.t ? a : b));
  p.t = 0.55; p.s.visible = true; p.s.position.copy(point).addScaledVector(normal, 0.08);
  p.v.copy(normal).multiplyScalar(0.9).add(it(0, 0.4, 0));
  const kind = (typeof LLB_STATE !== 'undefined' && LLB_STATE.id) || 'storm';
  p.s.material.color.setHex(GF_DUST[kind] || 0x777777);
}
function gfPuffsFrame(dt) {
  for (const p of GF.puffs) {
    if (p.t <= 0) continue;
    p.t -= dt;
    const k = 1 - p.t / 0.55;
    p.s.position.addScaledVector(p.v, dt); p.v.multiplyScalar(Math.exp(-dt * 3));
    p.s.scale.setScalar(0.15 + k * 0.6);
    p.s.material.opacity = 0.55 * (1 - k);
    if (p.t <= 0) p.s.visible = false;
  }
}

// ---------------------------------------------------------------- after every player shot
function gfDamage(dist, weak, headMult) {
  const w = je.WEAPONS[A.gun], [a, b, f] = w.FALLOFF;
  const fall = dist <= a ? 1 : dist >= b ? f : 1 - (1 - f) * (dist - a) / (b - a);
  return w.DAMAGE * fall * (weak ? headMult : 1);
}
function llShot(ray, dist, drone, other, groundPt, weak, worldHit, endPt) {
  // kick: spring impulse on the viewmodel, FOV punch
  const heavy = A.gun === 'sniper';
  GF.kick.vz += heavy ? 3.2 : 1.3;
  GF.kick.vr += heavy ? 9 : 3.2;
  GF.fovPunch = Math.min(4, GF.fovPunch + (heavy ? 2.6 : 0.7));
  if (drone) {
    const killed = !!drone.dead, kind = killed ? 'kill' : weak ? 'head' : 'body';
    gfMarker(kind);
    gfNumber(endPt, gfDamage(dist, weak, je.WEAPONS[A.gun].WEAK_MULT) * llDmgMul(), kind);
    if (weak) gfHitSound('head');
    if (killed) { gfHitSound('kill'); Cl(0.12); }
    if (drone.velocity) { const k = (heavy ? 7 : 1.6) * (weak ? 1.4 : 1), v = drone.velocity; v.x += ray.direction.x * k; v.y += ray.direction.y * k; v.z += ray.direction.z * k; } // shove (yuka vector)
  } else if (other) {
    const killed = !!other.killed, kind = killed ? 'kill' : other.head ? 'head' : 'body';
    gfMarker(kind);
    gfNumber(endPt, gfDamage(dist, other.head, 2) * (other.bot ? llDmgMul() : 1), kind);
    if (other.head) gfHitSound('head');
    if (killed) gfHitSound('kill');
  } else if (groundPt) {
    let n = it(0, 1, 0);
    if (worldHit && worldHit.triangle && worldHit.position.distanceTo(groundPt) < 0.01) {
      worldHit.triangle.getNormal(n);
      if (n.dot(ray.direction) > 0) n.negate();
    }
    gfImpact(groundPt, n);
  }
}

// ---------------------------------------------------------------- per frame
function gfFrame(dt) {
  // viewmodel spring: kick back and muzzle rise, then settle
  const K = GF.kick;
  K.vz += (-K.z * 520 - K.vz * 34) * dt; K.z += K.vz * dt;
  K.vr += (-K.r * 420 - K.vr * 28) * dt; K.r += K.vr * dt;
  const r = typeof VMS !== 'undefined' && VMS.rigs[A.gun];
  if (r) {
    const ads = 1 - A.ads * 0.6;
    r.gun.root.position.z += K.z * 0.035 * ads;
    r.gun.root.position.y += K.r * 0.004 * ads;
    r.gun.root.rotation.x += K.r * 0.03 * ads;
  }
  if (GF.fovPunch > 0.001 && A.mode === 'play') {
    Me.fov += GF.fovPunch; Me.updateProjectionMatrix();
    GF.fovPunch *= Math.exp(-dt * 16);
  }
  // reload and bolt foley follow the animation timeline in vmFrame
  const cfg = je.WEAPONS[A.gun];
  if (A.weapon === 'reload') {
    const t = 1 - (A.endReload - A.time) / cfg.RELOAD_TIME;
    for (const [at, k] of [[0.24, 'magOut'], [0.62, 'magIn'], [0.8, 'charge']]) if (t >= at && !GF.reloadMarks.has(k)) { GF.reloadMarks.add(k); gfFoley(k); }
  } else GF.reloadMarks.clear();
  if (A.weapon === 'bolt') {
    const t = 1 - (A.endShot - A.time) / cfg.SHOT_TIME;
    for (const [at, k] of [[0.24, 'boltUp'], [0.38, 'boltBack'], [0.6, 'boltFwd']]) if (t >= at && !GF.boltMarks.has(k)) { GF.boltMarks.add(k); gfFoley(k); }
  } else GF.boltMarks.clear();
  if (A.weapon === 'swap' && GF.lastWeapon !== 'swap') gfFoley('draw');
  GF.lastWeapon = A.weapon;
  gfNumbersFrame(dt);
  gfPuffsFrame(dt);
}

window.__game.gunfeel = GF;
