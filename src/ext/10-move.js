// Movement 2.0: faster base speed, free sprint, dash, mantle, coyote jump,
// jump buffer, momentum slides that speed up downhill, multi-contact collision.
// Names from the bundle: Z = player body, A = game state, fn = held keys,
// je = config, Dr = world octree, Dn = world, It = terrain height, it = new Vector3,
// pn = scratch vector, Wi = Ray, Cl = screen trauma, pt = audio, In = event log.

const LLM = {
  dashCD: 0, dashT: 0, airDash: 1, coyote: 0, jumpBuf: 0, mantle: null,
  fwd: it(), right: it(), dir: it(), down: it(0, -1, 0), o: it(), ray: null,
  DASH_SPEED: 17, DASH_COST: 30, DASH_COOLDOWN: 0.65,
  AIR_CAP: 20,
};
Object.assign(je.PLAYER, { WALK: 38, SPRINT: 58, AIR: 18, JUMP: 7.9, GRAVITY: 23, STAMINA_REGEN: 26 });
je.SLIDE_TIME = 0.95;
je.SLIDE_BOOST = 1.3;
LLM.ray = new Wi(it(), it());

function llRay(origin, dir) {
  LLM.ray.origin.copy(origin);
  LLM.ray.direction.copy(dir);
  return Dr.rayIntersect(LLM.ray);
}

function llBasis() {
  LLM.fwd.set(-Math.sin(Z.yaw), 0, -Math.cos(Z.yaw));
  LLM.right.set(Math.cos(Z.yaw), 0, -Math.sin(Z.yaw));
}

addEventListener('keydown', (e) => {
  if (A.mode !== 'play' || e.repeat) return;
  if (e.code === 'Space') LLM.jumpBuf = 0.16;
  if (e.code === 'KeyE' || (e.code === 'KeyV' && !A.rush)) llDash();
});

function llDash() {
  if (LLM.dashCD > 0 || LLM.mantle || A.stamina < LLM.DASH_COST) return;
  if (!Z.onFloor && LLM.airDash <= 0) return;
  llBasis();
  const d = LLM.dir.set(0, 0, 0);
  if (fn.KeyW) d.add(LLM.fwd);
  if (fn.KeyS) d.sub(LLM.fwd);
  if (fn.KeyD) d.add(LLM.right);
  if (fn.KeyA) d.sub(LLM.right);
  if (d.lengthSq() === 0) d.copy(LLM.fwd);
  d.normalize();
  const along = Z.vel.x * d.x + Z.vel.z * d.z;
  const add = Math.max(0, LLM.DASH_SPEED - along);
  Z.vel.x += d.x * add;
  Z.vel.z += d.z * add;
  if (!Z.onFloor) { Z.vel.y = Math.max(Z.vel.y, 1.2); LLM.airDash--; }
  A.stamina -= LLM.DASH_COST * (window.llPerkMul ? llPerkMul('dash') : 1);
  LLM.dashCD = LLM.DASH_COOLDOWN;
  LLM.dashT = 0.2;
  Cl(0.12);
  pt.burst({ dur: 0.22, freq: 420, to: 1500, vol: 0.22 });
  In('dash');
  if (window.llOnMove) llOnMove('dash');
}

function llTryMantle() {
  if (LLM.mantle) return false;
  llBasis();
  const p = Z.collider.start, R = je.PLAYER.RADIUS, feet = p.y - R;
  const f = LLM.fwd;
  let hit = llRay(LLM.o.set(p.x, feet + 0.85, p.z), f);
  if (!hit || hit.distance > R + 0.55) hit = llRay(LLM.o.set(p.x, feet + 1.5, p.z), f);
  if (!hit || hit.distance > R + 0.55) return false;
  const reach = hit.distance + R + 0.15;
  const top = LLM.o.set(p.x + f.x * reach, feet + 2.35, p.z + f.z * reach);
  const down = llRay(top, LLM.down);
  if (!down) return false;
  const h = top.y - down.distance, rise = h - feet;
  if (rise < 0.4 || rise > 2.1) return false;
  // headroom check: nothing right above the landing spot
  const up = llRay(LLM.o.set(top.x, h + 0.05, top.z), it(0, 1, 0));
  if (up && up.distance < 1.6) return false;
  LLM.mantle = { t: 0, dur: 0.18 + rise * 0.08, from: p.clone(), to: it(top.x, h + R + 0.03, top.z) };
  Z.vel.set(0, 0, 0);
  LLM.jumpBuf = 0;
  pt.burst({ dur: 0.18, freq: 260, to: 520, vol: 0.18 });
  In('mantle');
  if (window.llOnMove) llOnMove('mantle');
  return true;
}

// Replaces the bundle's per-substep input function (GM).
function llMove(dt) {
  const P = je.PLAYER;
  llBasis();
  const s = LLM.dir.set(0, 0, 0);
  if (fn.KeyW) s.add(LLM.fwd);
  if (fn.KeyS) s.sub(LLM.fwd);
  if (fn.KeyD) s.add(LLM.right);
  if (fn.KeyA) s.sub(LLM.right);
  const moving = s.lengthSq() > 0;
  s.normalize();
  const sprint = (fn.ShiftLeft || fn.ShiftRight) && fn.KeyW && !fn.KeyS && A.ads < 0.5 && A.weapon !== 'reload';
  A.stamina = Math.min(100, A.stamina + P.STAMINA_REGEN * dt);
  const crouch = (fn.KeyC || fn.ControlLeft) && A.slideT <= 0;
  const acc = (Z.onFloor ? (sprint ? P.SPRINT : P.WALK) * (A.ads > 0.5 ? 0.6 : 1) * (crouch ? 0.5 : 1) : P.AIR) * (window.llWaterMul ? llWaterMul() : 1);

  if (A.slideT > 0) {
    A.slideT -= dt;
    Z.vel.addScaledVector(s, 5 * dt); // light steering
    // gravity along the slope: downhill slides keep going and speed up
    const p = Z.collider.start;
    const gx = It(p.x + 0.5, p.z) - It(p.x - 0.5, p.z);
    const gz = It(p.x, p.z + 0.5) - It(p.x, p.z - 0.5);
    Z.vel.x -= gx * 16 * dt;
    Z.vel.z -= gz * 16 * dt;
    const downhill = -(gx * Z.vel.x + gz * Z.vel.z);
    if (downhill > 0.6 && Z.onFloor) A.slideT = Math.max(A.slideT, 0.15);
  } else if (moving) {
    if (Z.onFloor) Z.vel.addScaledVector(s, acc * dt);
    else {
      // air strafe: accelerate toward wish direction, capped
      const cur = Z.vel.x * s.x + Z.vel.z * s.z;
      if (cur < LLM.AIR_CAP) Z.vel.addScaledVector(s, acc * dt);
    }
  }

  LLM.coyote = Z.onFloor ? 0.12 : Math.max(0, LLM.coyote - dt);
  LLM.jumpBuf = Math.max(0, LLM.jumpBuf - dt);
  LLM.dashCD = Math.max(0, LLM.dashCD - dt);
  LLM.dashT = Math.max(0, LLM.dashT - dt);
  if (Z.onFloor) LLM.airDash = 1;

  if (LLM.jumpBuf > 0 && !LLM.mantle) {
    if (LLM.coyote > 0) {
      Z.vel.y = P.JUMP;
      LLM.jumpBuf = 0;
      LLM.coyote = 0;
      Z.onFloor = false;
      if (A.slideT > 0) { Z.vel.x *= 1.15; Z.vel.z *= 1.15; A.slideT = 0; if (window.llOnMove) llOnMove('slidejump'); }
    } else if (fn.KeyW) llTryMantle();
  }
  // grab ledges automatically when pushing into them mid-air
  if (!Z.onFloor && fn.KeyW && Z.vel.y < 3 && !LLM.mantle) llTryMantle();
  Z.sprinting = sprint && moving;
  if (A.rush) lrJet(dt);
}

// Replaces the bundle's per-substep physics function (VM).
function llPhys(dt) {
  const P = je.PLAYER;
  if (LLM.mantle) {
    const m = LLM.mantle;
    m.t += dt;
    const k = Math.min(1, m.t / m.dur);
    const ky = Math.min(1, k / 0.6), kx = Math.max(0, (k - 0.35) / 0.65);
    pn.set(
      m.from.x + (m.to.x - m.from.x) * kx,
      m.from.y + (m.to.y - m.from.y) * ky * (2 - ky),
      m.from.z + (m.to.z - m.from.z) * kx,
    ).sub(Z.collider.start);
    Z.collider.translate(pn);
    if (k >= 1) {
      LLM.mantle = null;
      Z.onFloor = true;
      llBasis();
      Z.vel.set(LLM.fwd.x * 4, 0, LLM.fwd.z * 4);
    }
    return;
  }
  let damp = Math.exp(-6 * dt) - 1;
  if (A.slideT > 0) damp *= 0.15;
  if (LLM.dashT > 0) damp *= 0.08;
  if (!Z.onFloor) { Z.vel.y -= P.GRAVITY * dt; damp *= 0.1; }
  Z.vel.x += Z.vel.x * damp;
  Z.vel.z += Z.vel.z * damp;
  Z.collider.translate(pn.copy(Z.vel).multiplyScalar(dt));
  Z.onFloor = false;

  const s = Z.collider.start;
  // trees first, so the octree pass below has the final say
  for (const [x, z] of Dn.treePos) {
    const h = s.x - x, u = s.z - z, d = h * h + u * u, f = 0.45 + P.RADIUS;
    if (d < f * f && d > 1e-6) {
      const g = Math.sqrt(d), v = (f - g) / g;
      Z.collider.translate(pn.set(h * v, 0, u * v));
    }
  }
  // resolve several contacts so corners don't trap the player
  for (let k = 0; k < 3; k++) {
    const n = Dr.capsuleIntersect(Z.collider);
    if (!n) break;
    if (n.normal.y > 0.5) Z.onFloor = true;
    else {
      Z.vel.addScaledVector(n.normal, -n.normal.dot(Z.vel));
      if (A.slideT > 0 && n.normal.y < 0.3 && Math.hypot(Z.vel.x, Z.vel.z) < 3) A.slideT = 0;
    }
    Z.collider.translate(n.normal.multiplyScalar(n.depth));
  }
  const r = It(s.x, s.z), feet = s.y - P.RADIUS;
  if (feet <= r + 0.02) {
    Z.collider.translate(pn.set(0, r - feet, 0));
    Z.onFloor = true;
  }
  if (Z.onFloor && Z.vel.y < 0) Z.vel.y = 0;
  const o = Math.hypot(s.x, s.z), B = window.llBounds || 150;
  if (o > B) Z.collider.translate(pn.set(-s.x / o * (o - B), 0, -s.z / o * (o - B)));
}

// Freeze fix: keep the sniper's muzzle light in the always-visible weapon rig so
// swapping guns doesn't change the light count (which recompiles every shader).
try {
  const fl = Es.userData && Es.userData.flashLight;
  if (fl) { es.add(fl); fl.position.set(0.25, -0.1, -0.6); }
} catch {}

window.__game.move = LLM;
