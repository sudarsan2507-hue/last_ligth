// Freeze fix: compile every shader before play instead of mid-wave.
// $n = renderer, jt = world scene, Ss = viewmodel scene, Me = camera, om = drone mesh builder.
function llWarmup() {
  try {
    const temp = [];
    for (const t of Object.keys(je.DRONE)) {
      const m = om(je.DRONE[t].eye);
      m.position.set(Me.position.x, Me.position.y, Me.position.z - 6);
      jt.add(m);
      temp.push(m);
    }
    const shown = [];
    for (const scene of [jt, Ss]) {
      scene.traverse((o) => {
        if (!o.visible && !o.isLight) { o.visible = true; shown.push(o); }
      });
      $n.compile(scene, Me);
    }
    shown.forEach((o) => (o.visible = false));
    temp.forEach((m) => jt.remove(m));
  } catch (e) {
    console.warn('warmup skipped', e);
  }
}
{
  let saved = 'outpost';
  try { saved = localStorage.getItem(LLMAP_KEY) || 'outpost'; } catch {}
  if (!LLMAPS[saved] || LLMAPS[saved].hidden) saved = 'outpost';
  llSetMap(saved);
}
llWarmup();
llReady = true;
