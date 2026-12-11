# Build, bake and export the guns and hands.
# Usage: python blender/build.py [carbine smg longbow warden hands] [--preview] [--res 2048] [--nobake]
import os
import sys
import time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import lib
import mats
import guns
import bake as B

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'models')
TMP = os.environ.get('LL_TMP', '/tmp/llbake')

args = sys.argv[1:]
flags = {a for a in args if a.startswith('--')}
res = 2048
if '--res' in args:
    res = int(args[args.index('--res') + 1])
names = [a for a in args if not a.startswith('--') and not a.isdigit()] or ['carbine', 'smg', 'longbow', 'warden', 'hands']

BUILD = {
    'carbine': lambda M: guns.build_carbine(M),
    'smg': lambda M: guns.build_smg(M),
    'longbow': lambda M: guns.build_longbow(M),
    'warden': lambda M: guns.build_warden(M),
}

for name in names:
    t0 = time.time()
    lib.reset()
    mats.CACHE.clear()
    M = mats.library()
    if name == 'hands':
        import hands
        root = hands.build_hands(M)
    else:
        root = BUILD[name](M)
    objs = B.baked_objects(root)
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in root.children_recursive if o.type == 'MESH')
    print(f'{name}: {len(objs)} meshes, {tris} tris, built in {time.time() - t0:.0f}s', flush=True)
    if '--preview' in flags:
        import preview
        tgt = (0, 0.06, -0.02) if name != 'hands' else (0, 0.0, 0.0)
        preview.render(os.path.join(TMP, f'{name}_proc.png'), target=tgt, dist=1.25 if name != 'hands' else 0.5, az=62, el=14, samples=32)
        preview.render(os.path.join(TMP, f'{name}_proc2.png'), target=tgt, dist=1.25 if name != 'hands' else 0.5, az=-120, el=20, samples=32)
    if '--nobake' in flags:
        continue
    B.unwrap(objs, margin=0.0025)
    pbr = B.bake(objs, name, res, TMP)
    B.swap_material(objs, pbr)
    os.makedirs(OUT, exist_ok=True)
    B.export(root, os.path.join(OUT, f'{name}.glb'))
    print(f'{name} done in {time.time() - t0:.0f}s', flush=True)
