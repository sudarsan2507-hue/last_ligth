# Shared helpers for the Blender build scripts (run headless with the `bpy` module).
# Blender axes here: +Y toward the muzzle, +Z up, +X to the right of the shooter.
# The glTF exporter turns that into the game's gun space (+Y up, -Z toward the muzzle).
import math
import bpy
import bmesh
from mathutils import Vector, Matrix

TAU = math.pi * 2


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system = 'METRIC'
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'


def _obj(name, bm, parent=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if parent:
        ob.parent = parent
    return ob


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    bpy.context.scene.collection.objects.link(e)
    if parent:
        e.parent = parent
    return e


def prism(name, pts, depth, plane='YZ', offset=0.0):
    """Extrude a closed 2D outline. plane 'YZ': side profile (y fwd, z up) extruded along X,
    'XZ': front section extruded along Y, 'XY': top outline extruded along Z. Centred on offset."""
    bm = bmesh.new()
    vs = []
    for a, b in pts:
        if plane == 'YZ':
            co = (offset - depth / 2, a, b)
        elif plane == 'XZ':
            co = (a, offset - depth / 2, b)
        else:
            co = (a, b, offset - depth / 2)
        vs.append(bm.verts.new(co))
    f = bm.faces.new(vs)
    ax = {'YZ': (depth, 0, 0), 'XZ': (0, depth, 0), 'XY': (0, 0, depth)}[plane]
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    moved = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=Vector(ax), verts=moved)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _obj(name, bm)


def box(name, size, loc=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    return _obj(name, bm)


def lathe(name, prof, seg=32, axis='Y', loc=(0, 0, 0), cap=True):
    """Revolve [(radius, along)] around an axis (Y = barrel axis). Radii of 0 close the ends."""
    bm = bmesh.new()
    rings = []
    for r, t in prof:
        ring = []
        n = 1 if r <= 1e-6 else seg
        for i in range(n):
            a = TAU * i / seg
            c, s = math.cos(a) * r, math.sin(a) * r
            if axis == 'Y':
                co = (c, t, s)
            elif axis == 'X':
                co = (t, c, s)
            else:
                co = (c, s, t)
            ring.append(bm.verts.new(Vector(co) + Vector(loc)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        if len(a) == 1:
            for i in range(seg):
                bm.faces.new((a[0], b[i], b[(i + 1) % seg]))
        elif len(b) == 1:
            for i in range(seg):
                bm.faces.new((a[i], b[0], a[(i + 1) % seg]))
        else:
            for i in range(seg):
                bm.faces.new((a[i], b[i], b[(i + 1) % seg], a[(i + 1) % seg]))
    if cap:
        for ring in (rings[0], rings[-1]):
            if len(ring) > 2:
                bm.faces.new(ring)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _obj(name, bm)


def tube(name, r, length, y0, z=0.0, x=0.0, seg=24, r2=None):
    r2 = r if r2 is None else r2
    return lathe(name, [(0, y0), (r, y0), (r2, y0 + length), (0, y0 + length)], seg, loc=(x, 0, z), cap=False)


def rounded_rect(w, h, r, n=4, cx=0.0, cy=0.0):
    """Outline of a rounded rectangle (for prism)."""
    pts = []
    for qx, qy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        ccx, ccy = cx + qx * (w / 2 - r), cy + qy * (h / 2 - r)
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((ccx + math.cos(a) * r, ccy + math.sin(a) * r))
    return pts


def arc(cx, cy, r, a0, a1, n=6):
    return [(cx + math.cos(math.radians(a0 + (a1 - a0) * i / n)) * r, cy + math.sin(math.radians(a0 + (a1 - a0) * i / n)) * r) for i in range(n + 1)]


def apply_mods(ob):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def cut(ob, *cutters, op='DIFFERENCE', keep=False):
    for c in cutters:
        m = ob.modifiers.new('bool', 'BOOLEAN')
        m.operation = op
        m.object = c
        m.solver = 'EXACT'
        m.use_self = True
        m.use_hole_tolerant = True
        apply_mods(ob)
        if not keep:
            bpy.data.objects.remove(c, do_unlink=True)
    return ob


def join(objs, name=None):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = objs[0]
    if name:
        ob.name = name
        ob.data.name = name
    return ob


def bevel(ob, w=0.0015, seg=2, angle=40, clamp=True):
    m = ob.modifiers.new('bev', 'BEVEL')
    m.width = w
    m.segments = seg
    m.limit_method = 'ANGLE'
    m.angle_limit = math.radians(angle)
    m.use_clamp_overlap = clamp
    m.harden_normals = False
    m.miter_outer = 'MITER_ARC'
    apply_mods(ob)
    return ob


def finish(ob, angle=34, weighted=True):
    """Smooth shading split at hard edges plus weighted normals: crisp hard-surface shading."""
    me = ob.data
    for p in me.polygons:
        p.use_smooth = True
    bm = bmesh.new()
    bm.from_mesh(me)
    lim = math.radians(angle)
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > lim)
    bm.to_mesh(me)
    bm.free()
    if weighted:
        m = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
        m.keep_sharp = True
        m.weight = 50
        apply_mods(ob)
    return ob


def mat_assign(ob, mat):
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    return ob


def place(ob, parent=None, loc=None):
    if loc is not None:
        ob.location = loc
    if parent:
        ob.parent = parent
    return ob


def set_origin(ob, point):
    """Move an object's origin to a world point without moving its geometry."""
    p = Vector(point)
    ob.data.transform(Matrix.Translation(ob.location - p))
    ob.location = p
    return ob


def array_cut(cutter_fn, count, step):
    """Create count cutters by calling cutter_fn(i), stepping along a vector; returns them joined."""
    cs = [cutter_fn(i) for i in range(count)]
    return join(cs) if len(cs) > 1 else cs[0]


def union(objs, name=None):
    ob = cut(objs[0], *objs[1:], op='UNION')
    if name:
        ob.name = name
    return ob


def adopt(child, parent):
    """Parent keeping the world position (mesh data shifted into the parent's space)."""
    child.data.transform(Matrix.Translation(child.location - parent.location))
    child.location = (0, 0, 0)
    child.parent = parent
    return child
