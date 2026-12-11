// Progression: XP and levels, perks and weapon finishes unlocked by level,
// rotating challenges, kill combos with score multiplier, and kill-streak rewards
// (Overcharge, EMP Burst, Sentry). Saved in localStorage.

const LLP_KEY = 'lastlight_profile';
const LLP_PERKS = {
  quick: { name: 'Quick Hands', desc: 'Reload 35% faster', level: 2 },
  fleet: { name: 'Fleet Foot', desc: 'Dash costs 40% less stamina', level: 3 },
  scav: { name: 'Scavenger', desc: 'Ammo crates give 60% more', level: 5 },
  plate: { name: 'Plating', desc: 'Take 20% less damage', level: 7 },
  fuse: { name: 'Short Fuse', desc: 'Streak rewards need 1 fewer kill', level: 10 },
};
const LLP_TINTS = [
  { id: 'stock', name: 'Stock', level: 1, color: null },
  { id: 'ember', name: 'Ember', level: 4, color: 0xe87b4f },
  { id: 'tide', name: 'Tide Steel', level: 6, color: 0x4f9be8 },
  { id: 'gold', name: 'Gold', level: 9, color: 0xe8c14f },
  { id: 'void', name: 'Void', level: 12, color: 0x8a5cf0 },
];
const LLP_CHALLENGES = [
  { id: 'slide', text: 'Get 5 kills while sliding or airborne', goal: 5, xp: 400 },
  { id: 'weak', text: 'Land 10 weak-spot kills', goal: 10, xp: 350 },
  { id: 'combo', text: 'Reach a x5 combo', goal: 5, xp: 450, max: true },
  { id: 'wave', text: 'Reach wave 6 in one run', goal: 6, xp: 500, max: true },
  { id: 'kami', text: 'Down 8 kamikaze drones', goal: 8, xp: 300 },
  { id: 'dashk', text: 'Get 4 kills within 2 s of a dash', goal: 4, xp: 400 },
  { id: 'mantle', text: 'Climb 15 ledges', goal: 15, xp: 250 },
  { id: 'emp', text: 'Trigger 2 EMP Bursts', goal: 2, xp: 450 },
  { id: 'long', text: 'Get 5 longshot kills', goal: 5, xp: 350 },
  { id: 'clean', text: 'Clear a wave without taking damage', goal: 1, xp: 400 },
  { id: 'heavy', text: 'Down 5 heavy drones', goal: 5, xp: 400 },
  { id: 'flare', text: 'Blow up 3 kamikazes with flares', goal: 3, xp: 450 },
  { id: 'repair', text: 'Repair 500 generator power', goal: 5, xp: 350 },
];
const LLP_STREAKS = [
  { at: 4, id: 'over', name: 'OVERCHARGE', desc: '+60% damage for 8 s' },
  { at: 7, id: 'emp', name: 'EMP BURST', desc: 'Shocks every drone within 32 m' },
  { at: 10, id: 'sentry', name: 'SENTRY', desc: 'An auto-turret covers you for 20 s' },
];

function llLoad() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(LLP_KEY)); } catch {}
  p = Object.assign({ xp: 0, level: 1, perks: [], tint: 'stock', ch: [], best: 0, runs: 0 }, p || {});
  while (p.ch.length < 3) llNewChallenge(p);
  return p;
}
function llSave() { try { localStorage.setItem(LLP_KEY, JSON.stringify(LLP)); } catch {} }
function llNewChallenge(p) {
  const pool = LLP_CHALLENGES.filter((c) => !p.ch.some((x) => x.id === c.id));
  const c = pool[Math.floor(Math.random() * pool.length)];
  p.ch.push({ id: c.id, n: 0 });
}
function llXpNeed(level) { return 500 + level * 300; }
const LLP = llLoad();
const LLR = { xp: 0, kills: 0, done: [], combo: 0, comboT: 0, streak: 0, waveHurt: false, overT: 0, lastDash: -9, sentry: null, levelUps: 0 };

function llPerk(id) { return LLP.perks.includes(id); }
function llPerkSlots() { return LLP.level >= 8 ? 2 : LLP.level >= 2 ? 1 : 0; }
function llPerkMul(what) { return what === 'dash' && llPerk('fleet') ? 0.6 : 1; }
function llDmgMul() { return LLR.overT > 0 ? 1.6 : 1; }

function llGainXp(n, why) {
  n = Math.round(n);
  if (n <= 0) return;
  LLR.xp += n;
  LLP.xp += n;
  while (LLP.xp >= llXpNeed(LLP.level)) {
    LLP.xp -= llXpNeed(LLP.level);
    LLP.level++;
    LLR.levelUps++;
    const un = [...Object.values(LLP_PERKS).filter((p) => p.level === LLP.level).map((p) => 'perk ' + p.name),
      ...LLP_TINTS.filter((t) => t.level === LLP.level).map((t) => t.name + ' finish'),
      ...(LLP.level === 8 ? ['second perk slot'] : [])];
    bs('LEVEL ' + LLP.level, un.length ? 'Unlocked: ' + un.join(', ') : 'Keep going');
    pt.pickup();
  }
  if (why) ws('+' + n + ' XP  ' + why, '#9fd4ff');
  llSave();
  llHudXp();
}

function llProgress(id, amount = 1, absolute = false) {
  for (const c of LLP.ch) {
    if (c.id !== id) continue;
    const def = LLP_CHALLENGES.find((d) => d.id === id);
    c.n = absolute ? Math.max(c.n, amount) : c.n + amount;
    if (c.n >= def.goal) {
      LLR.done.push(def.text);
      LLP.ch = LLP.ch.filter((x) => x !== c);
      llNewChallenge(LLP);
      bs('CHALLENGE DONE', def.text);
      llGainXp(def.xp, 'challenge');
    }
  }
  llSave();
}

function llApplyPerks() {
  const W = je.WEAPONS;
  W.ar.RELOAD_TIME = llPerk('quick') ? 1.1 : 1.7;
  W.sniper.RELOAD_TIME = llPerk('quick') ? 1.55 : 2.4;
  je.AMMO_PACK = llPerk('scav') ? 96 : 60;
}

// ---- hooks called from the bundle ----
function llOnRunStart() {
  Object.assign(LLR, { xp: 0, kills: 0, done: [], combo: 0, comboT: 0, streak: 0, waveHurt: false, overT: 0, levelUps: 0 });
  if (LLR.sentry) { jt.remove(LLR.sentry.g); LLR.sentry = null; }
  llApplyPerks();
  llHudCombo();
}

function llOnKill(d, info) {
  if (A.pvp) return;
  LLR.kills++;
  // combo: kills inside a 3.5 s window raise the multiplier
  LLR.combo = A.time - LLR.comboT < 3.5 ? Math.min(8, LLR.combo + 1) : 1;
  LLR.comboT = A.time;
  const mult = 1 + (LLR.combo - 1) * 0.25;
  const base = d.cfg.score * A.wave;
  const bonus = Math.round(base * (mult - 1));
  if (bonus > 0) A.score += bonus;
  llGainXp((base + bonus) / 4);
  llHudCombo();
  llProgress('combo', LLR.combo, true);
  if (d.type === 'kamikaze') llProgress('kami');
  if (d.type === 'heavy') llProgress('heavy');
  if (info) {
    if (info.weak) llProgress('weak');
    if (info.dist > 55) llProgress('long');
    if (!Z.onFloor || A.slideT > 0) llProgress('slide');
    if (A.time - LLR.lastDash < 2) llProgress('dashk');
  }
  // streak rewards
  LLR.streak++;
  const cut = llPerk('fuse') ? 1 : 0;
  for (const s of LLP_STREAKS) if (LLR.streak === s.at - cut) llStreakReward(s);
}

function llOnHurt(dmg) {
  if (A.rush) return lrHurt(dmg);
  if (llPerk('plate')) dmg *= 0.8;
  LLR.waveHurt = true;
  if (dmg >= 8 && LLR.streak > 0) {
    LLR.streak = 0;
  }
  return dmg;
}

function llOnWave(w) {
  if (w > 1 && !LLR.waveHurt) llProgress('clean');
  LLR.waveHurt = false;
  llProgress('wave', w, true);
  if (w > 1) llGainXp(60 * (w - 1), 'wave ' + (w - 1) + ' cleared');
}

function llOnRunEnd() {
  LLP.runs++;
  LLP.best = Math.max(LLP.best, A.wave);
  llSave();
  llOverScreen();
}

function llOnMove(kind) {
  if (kind === 'dash') LLR.lastDash = A.time;
  if (kind === 'mantle') llProgress('mantle');
}

// ---- streak rewards ----
function llStreakReward(s) {
  bs(s.name, s.desc);
  pt.pickup();
  if (s.id === 'over') LLR.overT = 8;
  if (s.id === 'emp') {
    llProgress('emp');
    Cl(0.5);
    for (const d of yn.slice()) if (d.position.distanceTo(Me.position) < 32) vm(d, 120);
    llFlashScreen('rgba(120,200,255,.35)');
  }
  if (s.id === 'sentry') llDeploySentry();
}

function llFlashScreen(color) {
  const el = ge('llFlash');
  el.style.background = color;
  el.style.opacity = 1;
  setTimeout(() => (el.style.opacity = 0), 120);
}

function llDeploySentry() {
  if (LLR.sentry) jt.remove(LLR.sentry.g);
  const g = new cn();
  const mat = new ot({ color: 0x3a3f46, metalness: 0.7, roughness: 0.4 });
  const glow = new En({ color: new Be(3, 1.6, 0.5), toneMapped: false });
  const base = new Ne(new Xt(0.35, 0.5, 0.9, 10), mat); base.position.y = 0.45; g.add(base);
  const head = new cn(); head.position.y = 1.0; g.add(head);
  const box = new Ne(new Ke(0.5, 0.35, 0.6), mat); head.add(box);
  const barrel = new Ne(new Ke(0.08, 0.08, 0.7), mat); barrel.position.z = -0.5; head.add(barrel);
  const eye = new Ne(new Ke(0.12, 0.06, 0.02), glow); eye.position.set(0, 0.06, -0.31); head.add(eye);
  const tracer = new Ne(new Ke(0.03, 0.03, 1), glow); tracer.visible = false; g.add(tracer);
  const p = Z.collider.start;
  g.position.set(p.x, It(p.x, p.z), p.z);
  jt.add(g);
  LLR.sentry = { g, head, tracer, t: 20, cd: 0, tr: 0 };
}

function llTickSentry(dt) {
  const s = LLR.sentry;
  if (!s) return;
  s.t -= dt; s.cd -= dt; s.tr -= dt;
  if (s.tr <= 0) s.tracer.visible = false;
  if (s.t <= 0) { jt.remove(s.g); LLR.sentry = null; return; }
  const from = it(s.g.position.x, s.g.position.y + 1.0, s.g.position.z);
  let best = null, bd = 45;
  for (const d of yn) {
    const dd = d.position.distanceTo(from);
    if (dd < bd && bl(from, it(d.position.x, d.position.y, d.position.z))) { bd = dd; best = d; }
  }
  if (!best) return;
  s.head.lookAt(best.position.x, best.position.y, best.position.z);
  s.head.rotateY(Math.PI);
  if (s.cd > 0) return;
  s.cd = 0.3;
  const to = it(best.position.x, best.position.y, best.position.z);
  const mid = from.clone().add(to).multiplyScalar(0.5).sub(s.g.position);
  s.tracer.position.copy(mid);
  s.tracer.scale.set(1, 1, from.distanceTo(to));
  s.tracer.lookAt(to);
  s.tracer.visible = true;
  s.tr = 0.05;
  pt.zap(from);
  vm(best, 16);
}

// per-frame tick, called from the bundle's frame update (llFrame)
function llTick(dt) {
  if (A.mode !== 'play' || A.pvp) return;
  if (LLR.overT > 0) LLR.overT -= dt;
  llTickSentry(dt);
  if (A.time - LLR.comboT > 3.5 && LLR.combo) LLR.combo = 0;
  llHudCombo();
}

// ---- weapon finish ----
const llGunMats = [];
for (const gun of [Ui, Es]) gun.traverse((o) => {
  if (o.isMesh && o.material && o.material.color && o.material.metalness > 0.3 && !llGunMats.some((m) => m.m === o.material))
    llGunMats.push({ m: o.material, c: o.material.color.clone() });
});
function llApplyTint() {
  const t = LLP_TINTS.find((x) => x.id === LLP.tint) || LLP_TINTS[0];
  for (const { m, c } of llGunMats) {
    m.color.copy(c);
    if (t.color) m.color.lerp(new Be(t.color), 0.55);
  }
}
llApplyTint();

// ---- UI ----
(function llUi() {
  const css = document.createElement('style');
  css.textContent = `
#menu{overflow-y:auto;align-items:flex-start}#menu>.card{margin:auto}
#llProfile{pointer-events:auto;margin:18px auto 0;max-width:860px;display:grid;grid-template-columns:1.1fr 1fr 1fr;gap:14px;text-align:left}
#llProfile .box{background:var(--glass);border:1px solid rgba(255,255,255,.12);padding:12px 14px}
#llProfile h4{margin:0 0 8px;font-size:13px;letter-spacing:.25em;opacity:.75}
.llLvl{font-size:30px;font-weight:700;color:var(--ember)}
.llBar{height:6px;background:rgba(255,255,255,.12);margin:6px 0 2px}.llBar i{display:block;height:100%;background:var(--ember)}
.llCh{font-size:14px;margin:5px 0;opacity:.92}.llCh small{opacity:.6;margin-left:6px}
.llChip{pointer-events:auto;display:inline-block;font:600 13px Rajdhani,sans-serif;color:var(--ink);background:transparent;border:1px solid rgba(255,255,255,.25);padding:5px 9px;margin:3px 4px 3px 0;cursor:pointer;min-height:30px}
.llChip.on{background:var(--ember);color:#160c07;border-color:var(--ember)}.llChip:disabled{opacity:.35;cursor:default}
#llCombo{position:fixed;left:50%;top:22%;transform:translateX(-50%);font-size:26px;font-weight:700;letter-spacing:.12em;color:#ffd27a;text-shadow:0 2px 12px rgba(0,0,0,.6);opacity:0;transition:opacity .2s}
#llCombo small{display:block;font-size:12px;letter-spacing:.3em;color:var(--ink);opacity:.8;text-align:center}
#llXpHud{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);width:260px;font-size:11px;letter-spacing:.25em;text-align:center;opacity:.8}
#llFlash{position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity .4s;z-index:4}
#llOverXp{margin:6px 0 18px;font-size:16px;letter-spacing:.12em}
@media (max-width:760px){#llProfile{grid-template-columns:1fr}}`;
  document.head.appendChild(css);
  const prof = document.createElement('div');
  prof.id = 'llProfile';
  const keys = document.querySelector('#menu .ctl');
  keys.parentNode.insertBefore(prof, keys);
  const hud = ge('hud');
  hud.insertAdjacentHTML('beforeend', '<div id="llCombo"></div><div id="llXpHud"><span id="llXpTxt"></span><div class="llBar"><i id="llXpFill"></i></div></div>');
  document.body.insertAdjacentHTML('beforeend', '<div id="llFlash"></div>');
  ge('again').insertAdjacentHTML('beforebegin', '');
  ge('oBest').insertAdjacentHTML('afterend', '<div id="llOverXp"></div>');
  llRenderProfile();
  llHudXp();
})();

function llRenderProfile() {
  const need = llXpNeed(LLP.level);
  const slots = llPerkSlots();
  const perks = Object.entries(LLP_PERKS).map(([id, p]) => {
    const locked = LLP.level < p.level;
    return `<button class="llChip${llPerk(id) ? ' on' : ''}" data-perk="${id}" ${locked ? 'disabled' : ''} title="${p.desc}">${p.name}${locked ? ' · Lv ' + p.level : ''}</button>`;
  }).join('');
  const tints = LLP_TINTS.map((t) => {
    const locked = LLP.level < t.level;
    return `<button class="llChip${LLP.tint === t.id ? ' on' : ''}" data-tint="${t.id}" ${locked ? 'disabled' : ''}>${t.name}${locked ? ' · Lv ' + t.level : ''}</button>`;
  }).join('');
  const ch = LLP.ch.map((c) => {
    const d = LLP_CHALLENGES.find((x) => x.id === c.id);
    return `<div class="llCh">${d.text}<small>${Math.min(c.n, d.goal)}/${d.goal} · ${d.xp} XP</small></div>`;
  }).join('');
  ge('llProfile').innerHTML = `
<div class="box"><h4>PROFILE</h4><div class="llLvl">LEVEL ${LLP.level}</div><div class="llBar"><i style="width:${(LLP.xp / need) * 100}%"></i></div>
<div style="font-size:13px;opacity:.7">${LLP.xp} / ${need} XP · best wave ${LLP.best}</div>
<h4 style="margin-top:10px">FINISH</h4>${tints}</div>
<div class="box"><h4>PERKS · ${LLP.perks.length}/${slots} SLOTS</h4>${perks}</div>
<div class="box"><h4>CHALLENGES</h4>${ch}</div>`;
  ge('llProfile').querySelectorAll('[data-perk]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.perk;
    if (llPerk(id)) LLP.perks = LLP.perks.filter((x) => x !== id);
    else {
      LLP.perks.push(id);
      while (LLP.perks.length > llPerkSlots()) LLP.perks.shift();
    }
    llSave(); llApplyPerks(); llRenderProfile();
  }));
  ge('llProfile').querySelectorAll('[data-tint]').forEach((b) => b.addEventListener('click', () => {
    LLP.tint = b.dataset.tint; llSave(); llApplyTint(); llRenderProfile();
  }));
}

function llHudCombo() {
  const el = ge('llCombo');
  if (!el) return;
  const on = LLR.combo >= 2 && A.mode === 'play';
  el.style.opacity = on ? 1 : 0;
  if (on) {
    const left = Math.max(0, 3.5 - (A.time - LLR.comboT));
    el.innerHTML = `COMBO x${(1 + (LLR.combo - 1) * 0.25).toFixed(2)}<small>${LLR.overT > 0 ? 'OVERCHARGED · ' : ''}${left.toFixed(1)}s</small>`;
  } else if (LLR.overT > 0 && A.mode === 'play') {
    el.style.opacity = 1;
    el.innerHTML = `OVERCHARGED<small>${LLR.overT.toFixed(1)}s</small>`;
  }
}

function llHudXp() {
  const need = llXpNeed(LLP.level);
  if (!ge('llXpTxt')) return;
  ge('llXpTxt').textContent = `LEVEL ${LLP.level} · ${LLP.xp}/${need} XP`;
  ge('llXpFill').style.width = (LLP.xp / need) * 100 + '%';
}

function llOverScreen() {
  const parts = [`+${LLR.xp} XP this run`];
  if (LLR.levelUps) parts.push(`reached level ${LLP.level}`);
  if (LLR.done.length) parts.push(`${LLR.done.length} challenge${LLR.done.length > 1 ? 's' : ''} done`);
  ge('llOverXp').textContent = parts.join(' · ');
  llRenderProfile();
}

// refresh the menu whenever it opens
new MutationObserver(() => { if (!ge('menu').classList.contains('hide')) llRenderProfile(); })
  .observe(ge('menu'), { attributes: true, attributeFilter: ['class'] });

window.__game.profile = () => LLP;
window.__game.run = () => LLR;
window.__game.damage = (d, n, info) => vm(d, n, info);

// called by the bundle at the end of its run reset and after it queues a wave
function llAfterReset() { llMapRunStart(); llLightRunStart(); }
function llAfterWave(w) { llMapWave(w); llLightWave(w); }

// llReady is a var so it reads as undefined (not a TDZ error) when the bundle's
// first frame runs before these files have loaded.
var llReady;
function llFrame(dt) {
  if (!llReady) return;
  llTick(dt);
  vmFrame(dt);
  gfFrame(dt);
  if (typeof lrFrame === 'function') lrFrame(dt);
  llBiomeFrame(dt);
  if (typeof llLightFrame === 'function') llLightFrame(dt);
}
