# Gloved first-person hands, posed for the guns: the right hand round a pistol grip (index finger
# resting along the frame), the left hand cupping the handguard with the thumb along its left side.
# Each hand is a skin-modifier skeleton (wrist, palm, finger joints) smoothed by subdivision, with
# leather palms and fingertips, fabric backs, a padded knuckle guard and a wrist cuff. A sleeve
# (1 m long, scaled by the game to reach the elbow) shares the atlas.
import math
import bpy
import bmesh
from mathutils import Vector, Matrix
from lib import lathe, join, finish, mat_assign, apply_mods, empty, TAU

V = Vector


def _sphere(name, at, r):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=1)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    rr = r if isinstance(r, (tuple, list)) else (r, r, r)
    ob.data.transform(Matrix.Diagonal((*rr, 1)))
    ob.data.transform(Matrix.Translation(at))
    return ob


def _capsule(a, b, ra, rb):
    a, b = V(a), V(b)
    d = b - a
    ob = lathe('cap', [(0, -ra), (ra * 0.7, -ra * 0.7), (ra, 0), (rb, d.length), (rb * 0.7, d.length + rb * 0.7), (0, d.length + rb)], 20, axis='Z')
    q = d.normalized().to_track_quat('Z', 'Y')
    ob.data.transform(Matrix.Translation(a) @ q.to_matrix().to_4x4())
    return ob


def _hull(name, pts):
    """Convex hull round a set of spheres [(centre, radius)]."""
    bm = bmesh.new()
    for c, r in pts:
        for i in range(14):
            for j in range(1, 8):
                th, ph = TAU * i / 14, math.pi * j / 8
                bm.verts.new(V(c) + V((math.sin(ph) * math.cos(th), math.sin(ph) * math.sin(th), math.cos(ph))) * r)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _arc_chain(center, axis, start_pt, lens, radial):
    """Joint points of a finger wrapping round an axis: each segment keeps its distance from the
    axis given by radial[i] and turns by the angle its length subtends."""
    c, ax = V(center), V(axis).normalized()
    p = V(start_pt)
    pts = [p]
    for L, rad in zip(lens, radial):
        rel = p - c
        along = rel.dot(ax)
        rv = rel - ax * along
        r0 = rv.length
        ang = L / max(rad, 1e-4)
        q = Matrix.Rotation(ang, 3, ax)
        nv = (q @ rv).normalized() * rad
        p = c + ax * along + nv
        pts.append(p)
    return pts


def organic(name, prims, voxel=0.0011, smooth=6, tris=9000):
    ob = join(prims, name)
    rm = ob.modifiers.new('rm', 'REMESH')
    rm.mode = 'VOXEL'
    rm.voxel_size = voxel
    rm.adaptivity = 0
    sm = ob.modifiers.new('sm', 'SMOOTH')
    sm.factor = 0.6
    sm.iterations = smooth
    apply_mods(ob)
    n = len(ob.data.polygons)
    if n > tris:
        dc = ob.modifiers.new('dc', 'DECIMATE')
        dc.ratio = tris / n
        apply_mods(ob)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def finger(prims, pts, r0, taper=0.82):
    rs = [r0 * (1 - (1 - taper) * i / (len(pts) - 1)) for i in range(len(pts))]
    for i in range(len(pts) - 1):
        prims.append(_capsule(pts[i], pts[i + 1], rs[i], rs[i + 1]))
    for p, r in zip(pts[1:-1], rs[1:-1]):
        prims.append(_sphere('j', p, r * 1.08))  # knuckle bulge
    return pts[-1]


def right_hand(M):
    """Grip axis = +Z through the origin, muzzle = +Y. Grip section about 31 x 45 mm."""
    P, tips = [], []
    wrist = V((0.04, -0.082, -0.032))
    axis_c = V((0, -0.0015, 0))
    mcps = [V((0.027, 0.004, 0.046)), V((0.03, 0.008, 0.024)), V((0.029, 0.006, 0.002)), V((0.025, 0.0, -0.019))]
    palm = [(wrist + V((0.0, 0.0, 0.02)), 0.02), (wrist + V((0.0, 0.0, -0.016)), 0.018), (wrist + V((-0.014, 0.012, 0.0)), 0.014)]
    palm += [(m + V((0.002, -0.006, 0)), 0.0118 if i < 3 else 0.0105) for i, m in enumerate(mcps)]
    palm += [(V((0.026, -0.03, 0.0)), 0.016), (V((0.024, -0.05, 0.02)), 0.015)]
    P.append(_hull('palm', palm))
    # index on the trigger
    tips.append(finger(P, [mcps[0], V((0.022, 0.038, 0.049)), V((0.01, 0.057, 0.045)), V((0.001, 0.06, 0.035))], 0.0098))
    # middle, ring, little finger round the front of the grip
    for m, lens, r in ((mcps[1], (0.046, 0.03, 0.024), 0.0102), (mcps[2], (0.044, 0.028, 0.023), 0.0099), (mcps[3], (0.036, 0.023, 0.02), 0.0089)):
        pts = _arc_chain(axis_c, (0, 0, 1), m, lens, (0.03, 0.027, 0.0255))
        tips.append(finger(P, pts, r))
    # thumb over the top of the grip to the left side
    tips.append(finger(P, [V((0.026, -0.052, 0.02)), V((0.012, -0.046, 0.047)), V((-0.011, -0.036, 0.055)), V((-0.025, -0.014, 0.055))], 0.0118))
    P.append(_capsule(wrist, wrist + V((0.17, -0.5, -0.26)).normalized() * 0.03, 0.022, 0.023))
    hand = organic('handR', P)
    materials_by_side(hand, M, tips, inward=lambda p: -V((p.x, p.y + 0.0015, 0)).normalized())
    pad = pad_strip('padR', [m + V((0.006, -0.004, 0)) for m in mcps], (1, -0.1, 0), M)
    cuff = cuff_ring('cuffR', wrist + V((0.17, -0.5, -0.26)).normalized() * 0.012, V((0.17, -0.5, -0.26)).normalized(), 0.024, M)
    return join([hand, pad, cuff], 'handR'), wrist


def left_hand(M):
    """Handguard axis = +Y through the origin. Palm under the left of the handguard, fingers
    wrapping under and up its right side, thumb along the left side."""
    P, tips = [], []
    pol = lambda th, r, y: V((math.cos(math.radians(th)) * r, y, math.sin(math.radians(th)) * r))
    wrist = pol(222, 0.05, -0.07)
    mcps = [pol(292, 0.04, y) for y in (0.04, 0.021, 0.003, -0.014)]
    palm = [(wrist + V((0, 0, 0.012)), 0.019), (wrist + V((0.01, 0.0, -0.012)), 0.018), (pol(235, 0.042, -0.03), 0.016)]
    palm += [(m + V((-0.004, 0, -0.004)), 0.0118 if i < 3 else 0.0105) for i, m in enumerate(mcps)]
    palm += [(pol(208, 0.043, -0.038), 0.015)]
    P.append(_hull('palm', palm))
    for m, lens, r in zip(mcps, ((0.044, 0.026, 0.021), (0.047, 0.029, 0.022), (0.043, 0.027, 0.021), (0.035, 0.022, 0.019)), (0.0098, 0.0102, 0.0097, 0.0088)):
        pts = _arc_chain((0, 0, 0), (0, 1, 0), m, lens, (0.038, 0.0365, 0.0355))
        tips.append(finger(P, pts, r))
    tips.append(finger(P, [pol(208, 0.045, -0.04), pol(185, 0.04, -0.008), pol(168, 0.037, 0.018), pol(160, 0.0355, 0.04)], 0.0118))
    d = V((-0.36, -0.4, -0.24)).normalized()
    P.append(_capsule(wrist, wrist + d * 0.03, 0.021, 0.022))
    hand = organic('handL', P)
    materials_by_side(hand, M, tips, inward=lambda p: -V((p.x, 0, p.z)).normalized())
    pad = pad_strip('padL', [m + V((0.004, 0, -0.006)) for m in mcps], (0.3, 0, -1), M)
    cuff = cuff_ring('cuffL', wrist + d * 0.012, d, 0.023, M)
    return join([hand, pad, cuff], 'handL'), wrist


def materials_by_side(ob, M, tips, inward):
    """Leather where the hand touches the gun (palm side) and on the fingertips, fabric elsewhere."""
    me = ob.data
    me.materials.clear()
    me.materials.append(M['fabric'])
    me.materials.append(M['leather'])
    for p in me.polygons:
        c = p.center
        palm = p.normal.dot(inward(c)) > 0.25
        tip = any((c - t).length < 0.013 for t in tips)
        p.material_index = 1 if (palm or tip) else 0


def pad_strip(name, pts, out, M):
    """Segmented knuckle guard sitting on the back of the hand."""
    o = V(out).normalized()
    pieces = []
    for p in pts:
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1)
        ob_me = bpy.data.meshes.new(name)
        bm.to_mesh(ob_me)
        bm.free()
        ob = bpy.data.objects.new(name, ob_me)
        bpy.context.scene.collection.objects.link(ob)
        q = o.to_track_quat('Z', 'Y')
        ob.matrix_world = Matrix.Translation(p + o * 0.009) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((0.0105, 0.0095, 0.0042, 1))
        apply_transform(ob)
        for f in ob.data.polygons:
            f.use_smooth = True
        pieces.append(mat_assign(ob, M['pad']))
    return join(pieces, name)


def apply_transform(ob):
    ob.data.transform(ob.matrix_world)
    ob.matrix_world = Matrix.Identity(4)


def cuff_ring(name, at, direction, r, M):
    """Glove cuff with a strap round the wrist, its axis along the forearm."""
    prof = [(r * 0.92, -0.012), (r * 1.08, -0.01), (r * 1.12, 0.0), (r * 1.12, 0.022), (r * 1.18, 0.024), (r * 1.18, 0.038), (r * 1.1, 0.042), (r * 0.98, 0.044)]
    ob = lathe(name, prof, 28, axis='Z', cap=False)
    q = direction.to_track_quat('Z', 'Y')
    ob.matrix_world = Matrix.Translation(at) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((1, 0.82, 1, 1))
    apply_transform(ob)
    finish(ob, 50, weighted=False)
    return mat_assign(ob, M['leather'])


def sleeve(M):
    """Unit-length sleeve along -Y (the game's +Z), folds near the cuff; the game scales its length."""
    prof = []
    n = 40
    for i in range(n + 1):
        t = i / n
        r = 0.04 + 0.012 * t + 0.0025 * math.sin(t * 38) * (1 - t) + (0.004 if t < 0.03 else 0)
        prof.append((r, -t))
    ob = lathe('sleeve', prof, 28, axis='Y', cap=False)
    # irregular folds
    for v in ob.data.vertices:
        a = math.atan2(v.co.z, v.co.x)
        k = 1 + 0.06 * math.sin(a * 3 + v.co.y * 23) * min(1, -v.co.y * 6) + 0.03 * math.sin(a * 5 - v.co.y * 41)
        v.co.x *= k
        v.co.z *= k
    for p in ob.data.polygons:
        p.use_smooth = True
    mat_assign(ob, M['sleeve'])
    band = lathe('band', [(0.041, 0.004), (0.045, 0.002), (0.045, -0.026), (0.041, -0.03)], 28, axis='Y', cap=False)
    for p in band.data.polygons:
        p.use_smooth = True
    mat_assign(band, M['cuff'])
    return join([ob, band], 'sleeve')


def build_hands(M):
    root = empty('hands')
    r, rw = right_hand(M)
    l, lw = left_hand(M)
    s = sleeve(M)
    for o in (r, l, s):
        o.parent = root
    empty('@wristR', rw, root)
    empty('@wristL', lw, root)
    # place the sleeve beside the hands in the file; the game positions it every frame
    return root
