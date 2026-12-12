# VIT Chennai campus map for Last Light, built in Blender from OpenStreetMap data (ODbL)
# plus buildings traced from Esri World Imagery. Writes models/vit_campus.glb and models/vit_campus.json.
# Run from the repo: python3 blender/vit_campus.py  (needs the bpy module: pip install bpy)
# Data coords: x = metres east, z = metres south. Blender: (x, -z, up). Exported Y-up for three.js, which gives back (x, up, z).
import bpy, bmesh, json, math, random, os
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
from mathutils import Vector

D = json.load(open(os.path.join(HERE, 'vit_campus_osm.json')))
SAT = [  # (height, polygon) traced from satellite imagery; OpenStreetMap has no record of these
    (6, [(-295, 30), (-272, 30), (-272, 74), (-295, 74)]),                    # pavilion in the running-track infield
    (20, [(-199, -15), (-160, -15), (-160, 40), (-199, 40)]),                  # wing west of AB4
    (4, [(-166.5, 58.7), (-108.5, 74.7), (-111.4, 82.7), (-168.8, 66.1)]),     # long shed by the road
    (7, [(-175, 87), (-134, 87), (-134, 117), (-175, 117)]),                   # red-roofed hall
    (6, [(-187, 118), (-143, 118), (-143, 140), (-187, 140)]),                 # white hall
    (8, [(-132, 96), (-108, 96), (-108, 138), (-132, 138)]),                   # white hall, east
    (12, [(-125, -170), (-85, -170), (-85, -135), (-125, -135)]),              # block north of the STP
    (5, [(-75, -160), (-31, -160), (-31, -141), (-75, -141)]),                 # plant building by the STP
    (10, [(-82, -95), (-50, -95), (-50, -72), (-82, -72)]),                    # block north-east of AB4
    (8, [(123.1, -74.8), (164.4, -63.6), (159.4, -48.1), (121.9, -58.6)]),    # long building north of C Block
    (15, [(190, -140), (230, -140), (230, -100), (190, -100)]),                # block by the east road
    (15, [(183, -95), (222, -95), (222, -62), (183, -62)]),                    # block by the east road, south
]
for h, p in SAT: D['B'].append(['', 'yes', h, 0, [list(v) for v in p] + [list(p[0])]])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def mat(name, color, rough=0.85, metal=0.0):
    m = bpy.data.materials.new(name); b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    return m
M = {k: mat(k, *v) for k, v in {
    'Wall_Academic': ((0.78, 0.74, 0.66), 0.85), 'Wall_Hostel': ((0.74, 0.62, 0.52), 0.9), 'Wall_Other': ((0.66, 0.64, 0.6), 0.9),
    'Roof': ((0.42, 0.41, 0.39), 0.95), 'Plinth': ((0.3, 0.28, 0.26), 0.9),
    'Ground_Grass': ((0.16, 0.22, 0.09), 1.0), 'Ground_Scrub': ((0.26, 0.24, 0.16), 1.0),
    'Road': ((0.07, 0.07, 0.075), 0.9), 'Path': ((0.36, 0.33, 0.29), 0.95),
    'Pitch': ((0.12, 0.3, 0.1), 0.9), 'Track': ((0.42, 0.14, 0.09), 0.9), 'Court': ((0.12, 0.3, 0.33), 0.8),
    'Water': ((0.05, 0.12, 0.14), 0.08), 'Pool': ((0.1, 0.45, 0.55), 0.05), 'Parking': ((0.22, 0.22, 0.22), 0.9),
    'Farm': ((0.22, 0.25, 0.1), 1.0), 'Pillar': ((0.8, 0.78, 0.74), 0.8), 'Canopy': ((0.55, 0.22, 0.14), 0.7),
}.items()}

def obj(name, bm, mats):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(M[m])
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); return o

def clean(poly):
    p = [tuple(v) for v in poly]
    if p[0] == p[-1]: p = p[:-1]
    out = []
    for v in p:
        if not out or (abs(v[0] - out[-1][0]) + abs(v[1] - out[-1][1])) > 0.5: out.append(v)
    a = sum(out[i][0] * out[(i + 1) % len(out)][1] - out[(i + 1) % len(out)][0] * out[i][1] for i in range(len(out)))
    return out, a

def flat_poly(bm, poly, y, mi, uvl, scale=8.0):
    pts, a = clean(poly)
    if len(pts) < 3: return
    vs = [bm.verts.new((x, -z, y)) for x, z in pts]
    try: f = bm.faces.new(vs if a < 0 else vs[::-1])  # face up (+Z in Blender)
    except ValueError: return
    f.material_index = mi
    f.normal_update()
    if f.normal.z < 0: f.normal_flip()
    for l in f.loops: l[uvl].uv = (l.vert.co.x / scale, l.vert.co.y / scale)

# ---------------- ground + areas ----------------
bm = bmesh.new(); uvl = bm.loops.layers.uv.new()
s = 1600; v = [bm.verts.new(c) for c in ((-s, -s, -0.05), (s, -s, -0.05), (s, s, -0.05), (-s, s, -0.05))]
f = bm.faces.new(v); f.material_index = 1
for l in f.loops: l[uvl].uv = (l.vert.co.x / 10, l.vert.co.y / 10)
flat_poly(bm, D['b'], 0.0, 0, uvl, 10)
AREA_MAT = {'pitch': 'Pitch', 'track': 'Track', 'water': 'Water', 'swimming_pool': 'Pool', 'parking': 'Parking', 'farmland': 'Farm', 'aquaculture': 'Water', 'library': 'Path', 'residential': 'Ground_Grass'}
amats = ['Ground_Grass', 'Ground_Scrub', 'Pitch', 'Track', 'Court', 'Water', 'Pool', 'Parking', 'Farm', 'Path']
for k, sport, name, poly in D['a']:
    m = AREA_MAT.get(k, 'Ground_Grass')
    if k == 'pitch' and sport in ('basketball', 'tennis', 'handball', 'volleyball'): m = 'Court'
    lift = 0.03 if m not in ('Water', 'Pool') else 0.01
    flat_poly(bm, poly, lift, amats.index(m), uvl, 6)
obj('Ground', bm, amats)

# ---------------- roads (ribbons) ----------------
bm = bmesh.new(); uvl = bm.loops.layers.uv.new()
for k, line in D['r']:
    w = 2.4 if k == 'path' else 7.0 if k in ('service', 'residential') else 6.0
    pts = [Vector((x, -z, 0)) for x, z in line]
    if len(pts) < 2: continue
    left, right, dist = [], [], [0.0]
    for i, p in enumerate(pts):
        d0 = (pts[i] - pts[i - 1]).normalized() if i > 0 else None
        d1 = (pts[i + 1] - pts[i]).normalized() if i < len(pts) - 1 else None
        d = (d0 + d1).normalized() if d0 and d1 and (d0 + d1).length > 1e-3 else (d0 or d1)
        n = Vector((-d.y, d.x, 0)); miter = 1.0
        if d0 and d1: miter = min(2.0, 1 / max(0.3, n.dot(Vector((-d0.y, d0.x, 0)))))
        left.append(p + n * w / 2 * miter + Vector((0, 0, 0.06))); right.append(p - n * w / 2 * miter + Vector((0, 0, 0.06)))
        if i: dist.append(dist[-1] + (pts[i] - pts[i - 1]).length)
    L = [bm.verts.new(c) for c in left]; Rr = [bm.verts.new(c) for c in right]
    for i in range(len(pts) - 1):
        f = bm.faces.new((L[i], Rr[i], Rr[i + 1], L[i + 1])); f.material_index = 1 if k == 'path' else 0
        f.normal_update()
        if f.normal.z < 0: f.normal_flip()
        for l in f.loops:
            j = (L + Rr).index(l.vert); idx = j % len(pts); side = 0 if j < len(pts) else 1
            l[uvl].uv = (side, dist[idx] / w)
obj('Roads', bm, ['Road', 'Path'])

# ---------------- buildings ----------------
def default_h(name, kind):
    n = name.lower()
    if 'gazebo' in n: return 5
    if 'auditorium' in n: return 15
    if 'academic block 4' in n: return 26
    if 'delta' in n: return 18
    if kind == 'dormitory': return 55
    if kind == 'hospital': return 9
    if kind in ('retail', 'kiosk') or 'tea' in n or 'bank' in n or 'salon' in n: return 4.5
    if 'stp' in n: return 5
    return 7
SHORT_EXTRA = {'Transport Office': 'TRANSPORT OFFICE', "Domino's": "DOMINO'S", 'Salon': 'SALON', 'Indian Bank': 'INDIAN BANK', 'STP plants': 'STP', 'Jarvinia Tea Kadai': 'TEA KADAI'}
SHORT = {'VIT Academic Block 1': 'AB1', 'VIT Academic Block 2': 'AB2', 'VIT Academic Block 3': 'AB3', 'VIT Academic Block 4': 'AB4',
         'VIT Chennai library Block': 'LIBRARY', 'VIT Chennai Administrative Block': 'ADMIN BLOCK', 'MG Auditorium': 'MG AUDITORIUM',
         'Gazebo': 'GAZEBO', 'Mens Hostel A Block': 'A BLOCK', 'boys hostel block D1': 'D1 BLOCK', 'VIT Chennai Hostel Block D2': 'D2 BLOCK',
         'Ladies Hostel C Block': 'C BLOCK', 'Ladies Hostel B Block': 'B BLOCK', 'Delta block': 'DELTA', 'Sigma Block': 'SIGMA',
         'North Square': 'NORTH SQUARE', 'health center': 'HEALTH CENTRE', 'Guest house': 'GUEST HOUSE', 'VMART (supermarket)': 'VMART'}
meta = {'src': D['src'], 'boundary': D['b'], 'buildings': [], 'labels': []}
FLOOR = 3.6
for idx, (name, kind, h, lv, poly) in enumerate(D['B']):
    H = h or default_h(name, kind)
    pts, a = clean(poly)
    if len(pts) < 3: continue
    if a > 0: pts = pts[::-1]  # make every footprint wind the same way
    wallm = 'Wall_Academic' if kind == 'university' or 'block' in name.lower() and kind != 'dormitory' else 'Wall_Hostel' if kind == 'dormitory' else 'Wall_Other'
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new()
    gazebo = 'gazebo' in name.lower()
    if gazebo:
        # open canopy: slab on pillars
        base = [bm.verts.new((x, -z, 4.2)) for x, z in pts]; top = [bm.verts.new((x, -z, 4.8)) for x, z in pts]
        fb = bm.faces.new(base[::-1]); ft = bm.faces.new(top)
        for f in (fb, ft): f.material_index = 1
        for i in range(len(pts)):
            j = (i + 1) % len(pts); f = bm.faces.new((base[i], base[j], top[j], top[i])); f.material_index = 1
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for i in range(len(pts)):
            p0, p1 = Vector((pts[i][0], -pts[i][1])), Vector((pts[(i + 1) % len(pts)][0], -pts[(i + 1) % len(pts)][1]))
            n = max(1, int((p1 - p0).length / 8))
            for k in range(n):
                c = p0.lerp(p1, k / n); r = bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.25, radius2=0.25, depth=4.2)
                bmesh.ops.translate(bm, verts=r['verts'], vec=(c.x, c.y, 2.1))
                for f in {f for v in r['verts'] for f in v.link_faces}: f.material_index = 0
        o = obj(f'Bld_{idx}_Gazebo', bm, ['Pillar', 'Canopy'])
    else:
        # walls: plinth band (0-1 m) + main wall, UVs in metres (u: along wall / 3 m, v: height / floor)
        ring = lambda y: [bm.verts.new((x, -z, y)) for x, z in pts]
        r0, r1, r2 = ring(0), ring(1.0), ring(H)
        per = [0.0]
        for i in range(len(pts)):
            j = (i + 1) % len(pts); per.append(per[-1] + math.dist(pts[i], pts[j]))
        for (ra, rb, mi, y0, y1) in ((r0, r1, 2, 0, 1.0), (r1, r2, 0, 1.0, H)):
            for i in range(len(pts)):
                j = (i + 1) % len(pts)
                f = bm.faces.new((ra[i], ra[j], rb[j], rb[i])); f.material_index = mi
                u0, u1 = per[i] / 3.0, per[i + 1] / 3.0
                for l, uv in zip(f.loops, ((u0, y0 / FLOOR), (u1, y0 / FLOOR), (u1, y1 / FLOOR), (u0, y1 / FLOOR))): l[uvl].uv = uv
        roof = bm.faces.new(r2); roof.material_index = 1
        for l in roof.loops: l[uvl].uv = (l.vert.co.x / 6, l.vert.co.y / 6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        # roof parapet: a thin inset rim
        g = bmesh.ops.inset_region(bm, faces=[roof], thickness=0.35, depth=0)
        rf = [f for f in g['faces']]
        for f in rf: f.material_index = 1
        ex = bmesh.ops.extrude_face_region(bm, geom=rf)
        bmesh.ops.translate(bm, verts=[v for v in ex['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, 1.1))
        for f in bm.faces:
            if f.normal.z > 0.9 and f.calc_center_median().z > H + 0.5: f.material_index = 1
        o = obj(f'Bld_{idx}', bm, [wallm, 'Roof', 'Plinth'])
    cx = sum(p[0] for p in pts) / len(pts); cz = sum(p[1] for p in pts) / len(pts)
    meta['buildings'].append({'name': name, 'h': H, 'poly': [list(p) for p in pts], 'c': [round(cx, 1), round(cz, 1)], 'open': gazebo})
    lab = SHORT.get(name) or SHORT_EXTRA.get(name)
    if lab and not (lab == 'STP' and any(l['t'] == 'STP' for l in meta['labels'])):
        meta['labels'].append({'t': lab, 'k': 'bld', 'c': [round(cx, 1), round(cz, 1)], 'y': (5.5 if gazebo else H) + 4, 'poly': [list(p) for p in pts]})

# ---------------- section names: grounds, water, parking (OSM names) and campus zones ----------------
AREA_NAMES = {'VIT cricket Ground': 'CRICKET GROUND', 'VIT Running Ground': 'RUNNING TRACK', 'FootBall Court': 'FOOTBALL GROUND', 'Tennis Court': 'TENNIS COURT',
              'Basketball court': 'BASKETBALL COURT', 'Handball Court': 'HANDBALL COURT', 'volleyball court': 'VOLLEYBALL COURT', 'Volleyball Court': 'VOLLEYBALL COURT',
              'VIT Swimming Pool': 'SWIMMING POOL', 'VIT pond': 'VIT POND', 'Mambakkam Lake': 'MAMBAKKAM LAKE', 'Student Parking lot': 'STUDENT PARKING',
              'smart farming': 'SMART FARMING', 'Vibrance Arena': 'VIBRANCE ARENA', "E Block Men's Hostel": 'E BLOCK', 'VIT Chennai Library': 'LIBRARY'}
for k, sport, name, poly in D['a']:
    t = AREA_NAMES.get(name) or ('PARKING' if k == 'parking' else None)
    if not t or t == 'LIBRARY': continue
    pts, _ = clean(poly); cx = sum(p[0] for p in pts) / len(pts); cz = sum(p[1] for p in pts) / len(pts)
    if t == 'MAMBAKKAM LAKE': cx, cz = 420, -380  # the lake's near shore, inside view of campus
    meta['labels'].append({'t': t, 'k': 'area', 'c': [round(cx, 1), round(cz, 1)], 'y': 3.5, 'poly': [list(p) for p in pts]})
# campus zones (groupings of the mapped blocks above)
for t, c in [('ACADEMIC ZONE', (-200, -60)), ('SPORTS COMPLEX', (-320, 60)), ("MEN'S HOSTELS", (-470, -120)), ("LADIES' HOSTELS", (115, 60)),
             ('ADMIN AND LIBRARY', (-262, 245)), ('SHOPS AND FOOD', (-300, -165)), ('MAIN LAWNS', (-160, 120))]:
    meta['labels'].append({'t': t, 'k': 'zone', 'c': list(c), 'y': 70})

# ---------------- trees: avenues along roads + scattered on lawns (positions only; drawn instanced in the game) ----------------
def inside(p, poly):
    x, z = p; c = False
    for i in range(len(poly)):
        x1, z1 = poly[i]; x2, z2 = poly[i - 1]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1 + 1e-9) + x1: c = not c
    return c
blocked = [b['poly'] for b in meta['buildings']] + [clean(a[3])[0] for a in D['a'] if a[0] not in ('residential', 'farmland')]
def free(p, pad=0):
    if not inside(p, D['b']): return False
    for poly in blocked:
        if inside(p, poly): return False
        if pad:
            for q in poly:
                if math.dist(p, q) < pad: return False
    return True
rnd = random.Random(7); trees = []
for k, line in D['r']:
    if k == 'path': continue
    for i in range(len(line) - 1):
        a, b = Vector(line[i]), Vector(line[i + 1]); L = (b - a).length
        if L < 1: continue
        d = (b - a) / L; n = Vector((-d.y, d.x))
        t = rnd.random() * 6
        while t < L:
            for side in (-1, 1):
                p = a + d * t + n * side * (7.5 + rnd.random() * 1.5)
                if free((p.x, p.y), 4) and all(math.dist((p.x, p.y), q) > 6 for q in trees[-40:]): trees.append((round(p.x, 1), round(p.y, 1)))
            t += 11 + rnd.random() * 4
bx = [p[0] for p in D['b']]; bz = [p[1] for p in D['b']]
for _ in range(9000):
    p = (rnd.uniform(min(bx), max(bx)), rnd.uniform(min(bz), max(bz)))
    if len(trees) > 1400: break
    if free(p, 8) and all(math.dist(p, q) > 9 for q in trees[-200:]): trees.append((round(p[0], 1), round(p[1], 1)))
meta['trees'] = trees
# team spawns and pickups (open ground near the cricket ground / academic blocks)
meta['spawns'] = {'a': [-300, 60], 'b': [-60, 150]}
meta['survivalStart'] = [-170, 125]
meta['pickups'] = [['health', -245, 135], ['health', -110, 40], ['health', -300, -10], ['ammo', -200, 30], ['ammo', -60, 120], ['ammo', -250, 190]]
json.dump(meta, open(os.path.join(ROOT, 'models', 'vit_campus.json'), 'w'))
print('buildings', len(meta['buildings']), 'labels', len(meta['labels']), 'trees', len(trees))
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'models', 'vit_campus.glb'), export_format='GLB', export_yup=True, export_materials='EXPORT', export_apply=True)
print('ok')
