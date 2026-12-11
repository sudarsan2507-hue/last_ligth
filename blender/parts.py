# Reusable gun components. All in metres, Blender axes (+Y muzzle, +Z up, +X right).
import math
from mathutils import Vector, Matrix
from lib import (prism, box, lathe, tube, rounded_rect, arc, cut, join, bevel, finish, mat_assign, TAU)


def rail(name, y0, y1, z0, mat, slots=True):
    """Picatinny rail on top of z0 running from y0 to y1."""
    w = 0.0105
    pts = [(-0.0075, 0), (0.0075, 0), (0.0075, 0.0012), (w, 0.0028), (w, 0.0037), (0.0084, 0.0057),
           (-0.0084, 0.0057), (-w, 0.0037), (-w, 0.0028), (-0.0075, 0.0012)]
    pts = [(x, z + z0) for x, z in pts]
    r = prism(name, pts, y1 - y0, 'XZ', (y0 + y1) / 2)
    if slots:
        n = int((y1 - y0 - 0.004) / 0.01)
        start = (y0 + y1) / 2 - (n - 1) * 0.005
        cs = [box('c', (0.03, 0.0052, 0.004), (0, start + i * 0.01, z0 + 0.0057)) for i in range(n)]
        cut(r, join(cs))
    bevel(r, 0.0004, 1, 50)
    finish(r)
    return mat_assign(r, mat)


def grip_points(rake, length=0.1, top_back=-0.032, front=0.021, back=-0.024, grooves=True):
    """Pistol grip outline in grip space (u forward, v up along the grip axis), centred on v=0."""
    h = length / 2
    pts = []
    # front edge, top to bottom, with finger grooves
    n = 18
    for i in range(n + 1):
        v = h - 0.012 - (length - 0.02) * i / n
        u = front + (0.0028 * math.sin((i / n) * math.pi * 3) if grooves else 0) - 0.002 * (i / n)
        pts.append((u, v))
    pts += [(front - 0.004, -h), (back + 0.003, -h)]
    # back edge, bottom to top, then the beavertail
    for i in range(8):
        v = -h + 0.004 + (length * 0.78) * i / 7
        pts.append((back - 0.002 * math.sin(i / 7 * math.pi), v))
    pts += [(top_back, h - 0.004), (top_back + 0.002, h + 0.004), (front - 0.006, h + 0.004), (front, h - 0.004)]
    return pts


def to_side(pts, center, rake):
    """grip-space (u, v) -> side profile (y, z), the grip axis leaning forward by rake radians."""
    cy, cz = center
    up = (math.sin(rake), math.cos(rake))
    fw = (math.cos(rake), -math.sin(rake))
    return [(cy + fw[0] * u + up[0] * v, cz + fw[1] * u + up[1] * v) for u, v in pts]


def pistol_grip(name, center, rake, mat, width=0.031, length=0.1):
    g = prism(name, to_side(grip_points(rake, length), center, rake), width, 'YZ')
    bevel(g, 0.0085, 5, 30)
    finish(g, 40)
    return mat_assign(g, mat)


def curved_mag(name, top, mat, length=0.19, radius=0.55, depth=0.062, width=0.024, lip=0.022, ribs=True, plate_mat=None):
    """AR-style curved magazine hanging from top (y, z) and curving toward the muzzle."""
    y0, z0 = top
    n = 16
    c = lambda s: (y0 + radius * (1 - math.cos(s / radius)), z0 - radius * math.sin(s / radius))
    nn = lambda s: (math.cos(s / radius), math.sin(s / radius))
    front, back = [], []
    for i in range(n + 1):
        s = length * i / n
        (cy, cz), (ny, nz) = c(s), nn(s)
        d = depth / 2 + 0.002 * (i / n)
        front.append((cy + ny * d, cz + nz * d))
        back.append((cy - ny * d, cz - nz * d))
    body = prism(name, [(y0 + depth / 2, z0 + 0.004)] + front + back[::-1] + [(y0 - depth / 2, z0 + 0.004)], width, 'YZ')
    bevel(body, 0.003, 3, 35)
    finish(body, 40)
    mat_assign(body, mat)
    pieces = [body]
    if ribs:
        for off in (-0.017, 0.0, 0.017):
            strip = []
            for i in range(2, n - 1):
                s = length * i / n
                (cy, cz), (ny, nz) = c(s), nn(s)
                strip.append((cy + ny * (off + 0.0025), cz + nz * (off + 0.0025)))
            back_strip = []
            for i in range(2, n - 1)[::-1]:
                s = length * i / n
                (cy, cz), (ny, nz) = c(s), nn(s)
                back_strip.append((cy + ny * (off - 0.0025), cz + nz * (off - 0.0025)))
            r = prism('rib', strip + back_strip, width + 0.003, 'YZ')
            bevel(r, 0.001, 2, 35)
            finish(r)
            pieces.append(mat_assign(r, mat))
    # floor plate
    (cy, cz) = c(length)
    ang = length / radius
    fp = box('plate', (width + 0.006, depth + 0.012, 0.012), (0, 0, 0))
    fp.data.transform(Matrix.Rotation(ang, 4, 'X'))
    fp.data.transform(Matrix.Translation((0, cy + 0.003, cz - 0.004)))
    bevel(fp, 0.003, 3, 35)
    finish(fp)
    pieces.append(mat_assign(fp, plate_mat or mat))
    # rounds showing at the feed lips
    rnd = lathe('round', [(0, -0.026), (0.0045, -0.022), (0.0045, 0.012), (0.0028, 0.022), (0.0028, 0.028), (0, 0.031)], 16, loc=(0.0035, y0 + 0.002, z0 + 0.0065))
    from mats import CACHE
    pieces.append(mat_assign(rnd, CACHE['Brass']))
    return join(pieces, name)


def straight_mag(name, top, mat, length=0.2, depth=0.036, width=0.026, plate_mat=None, rake=0.0, ribs=3, window=False):
    y0, z0 = top
    up = (math.sin(rake), math.cos(rake))
    fw = (math.cos(rake), -math.sin(rake))
    P = lambda u, v: (y0 + fw[0] * u + up[0] * v, z0 + fw[1] * u + up[1] * v)
    body = prism(name, [P(depth / 2, 0.004), P(depth / 2, -length), P(-depth / 2, -length), P(-depth / 2, 0.004)], width, 'YZ')
    bevel(body, 0.0025, 3, 35)
    finish(body)
    mat_assign(body, mat)
    pieces = [body]
    for i in range(ribs):
        v = -0.03 - i * (length - 0.06) / max(1, ribs - 1)
        rb = prism('rib', [P(depth / 2 + 0.001, v + 0.003), P(depth / 2 + 0.001, v - 0.003), P(-depth / 2 - 0.001, v - 0.003), P(-depth / 2 - 0.001, v + 0.003)], width + 0.003, 'YZ')
        bevel(rb, 0.001, 2, 35)
        finish(rb)
        pieces.append(mat_assign(rb, mat))
    fp = prism('plate', [P(depth / 2 + 0.005, -length + 0.004), P(depth / 2 + 0.005, -length - 0.012), P(-depth / 2 - 0.005, -length - 0.012), P(-depth / 2 - 0.005, -length + 0.004)], width + 0.006, 'YZ')
    bevel(fp, 0.003, 3, 35)
    finish(fp)
    pieces.append(mat_assign(fp, plate_mat or mat))
    from mats import CACHE
    rnd = lathe('round', [(0, -depth / 2 + 0.006), (0.0045, -depth / 2 + 0.008), (0.0045, depth / 2 - 0.012), (0.0028, depth / 2 - 0.006), (0, depth / 2 - 0.004)], 16, loc=(0.003, y0, z0 + 0.0065))
    pieces.append(mat_assign(rnd, CACHE['Brass']))
    return join(pieces, name)


def handguard(name, y0, y1, zc, mat, w=0.05, h=0.052, slots=True, rail_mat=None, chamfer=0.012):
    """Free-float handguard: rounded octagon tube with M-LOK style slots and a top rail."""
    sec = [(-w / 2 + chamfer, h / 2), (w / 2 - chamfer, h / 2), (w / 2, h / 2 - chamfer), (w / 2, -h / 2 + chamfer),
           (w / 2 - chamfer, -h / 2), (-w / 2 + chamfer, -h / 2), (-w / 2, -h / 2 + chamfer), (-w / 2, h / 2 - chamfer)]
    hg = prism(name, [(x, z + zc) for x, z in sec], y1 - y0, 'XZ', (y0 + y1) / 2)
    inner = prism('in', [(x * 0.84, z * 0.84 + zc) for x, z in sec], y1 - y0 + 0.02, 'XZ', (y0 + y1) / 2)
    cut(hg, inner)
    if slots:
        cs = []
        n = int((y1 - y0 - 0.03) / 0.042)
        for i in range(n):
            yc = y0 + 0.028 + i * 0.042 + 0.016
            for side in (-1, 1):
                s = prism('s', rounded_rect(0.032, 0.0072, 0.0035, 3, yc, zc - 0.002), 0.03, 'YZ', side * w / 2)
                cs.append(s)
            s = prism('s', rounded_rect(0.0072, 0.032, 0.0035, 3, 0, yc), 0.03, 'XY', zc - h / 2)
            cs.append(s)
        cut(hg, join(cs))
    bevel(hg, 0.0012, 2, 40)
    finish(hg)
    mat_assign(hg, mat)
    r = rail('rail', y0 + 0.002, y1 - 0.004, zc + h / 2 - 0.0005, rail_mat or mat)
    return join([hg, r], name)


def birdcage(name, y0, mat, r=0.0105, length=0.056):
    m = lathe(name, [(0, y0), (0.0085, y0), (0.0085, y0 + 0.006), (r, y0 + 0.008), (r, y0 + length - 0.003), (r - 0.0015, y0 + length), (0.0055, y0 + length), (0.0055, y0 + 0.01), (0, y0 + 0.01)], 32)
    cs = []
    for k in range(6):
        a = math.radians(-30 + k * 60 + 30)
        c = box('s', (0.0035, 0.032, 0.03), (0, 0, 0))
        c.data.transform(Matrix.Translation((0, y0 + 0.033, 0.015)))
        c.data.transform(Matrix.Rotation(a, 4, 'Y'))
        cs.append(c)
    cut(m, join(cs))
    bevel(m, 0.0005, 1, 40)
    finish(m)
    return mat_assign(m, mat)


def suppressor(name, y0, mat, r=0.021, length=0.17):
    prof = [(0, y0), (0.011, y0), (0.013, y0 + 0.006), (r, y0 + 0.016)]
    for i in range(5):  # grip grooves at the back
        yy = y0 + 0.02 + i * 0.007
        prof += [(r, yy), (r - 0.0012, yy + 0.0015), (r - 0.0012, yy + 0.0045), (r, yy + 0.006)]
    prof += [(r, y0 + length - 0.012), (r - 0.003, y0 + length - 0.002), (r - 0.01, y0 + length), (0.006, y0 + length),
             (0.006, y0 + length - 0.004), (0, y0 + length - 0.004)]
    m = lathe(name, prof, 40)
    finish(m, 30)
    return mat_assign(m, mat)


def scope(name, y_eye, length, z, mat, tube_r=0.015, obj_r=0.025, eye_r=0.021, turret=True, lens=None, rings_y=None, ring_mat=None, rail_z=None):
    y1 = y_eye + length
    prof = [(0, y_eye + 0.006), (eye_r - 0.004, y_eye + 0.004), (eye_r - 0.002, y_eye), (eye_r, y_eye + 0.002)]
    prof += [(eye_r, y_eye + 0.014), (eye_r - 0.0015, y_eye + 0.016), (eye_r - 0.0015, y_eye + 0.03), (eye_r, y_eye + 0.032), (eye_r, y_eye + 0.05)]
    prof += [(tube_r + 0.002, y_eye + 0.07), (tube_r, y_eye + 0.08), (tube_r, y1 - 0.075), (obj_r, y1 - 0.035), (obj_r, y1 - 0.004), (obj_r - 0.002, y1), (obj_r - 0.004, y1 - 0.002), (0, y1 - 0.004)]
    body = lathe(name, prof, 40, loc=(0, 0, z))
    # power ring knurling ridges
    finish(body, 30)
    mat_assign(body, mat)
    pieces = [body]
    ym = (y_eye + 0.08 + y1 - 0.075) / 2
    if turret:
        for (axis, sign) in (('Z', 1), ('X', 1)):
            t = lathe('turret', [(0, 0), (0.012, 0), (0.012, 0.004), (0.0115, 0.005), (0.0115, 0.017), (0.0105, 0.019), (0, 0.019)], 28)
            ridges = [box('k', (0.0016, 0.03, 0.011), (0, 0, 0.012)) for _ in range(1)]
            if axis == 'Z':
                t.data.transform(Matrix.Rotation(math.radians(-90), 4, 'X'))
                t.data.transform(Matrix.Translation((0, ym, z + tube_r - 0.002)))
            else:
                t.data.transform(Matrix.Rotation(math.radians(-90), 4, 'X'))
                t.data.transform(Matrix.Rotation(math.radians(-90), 4, 'Y'))
                t.data.transform(Matrix.Translation((tube_r - 0.002, ym, z)))
            for rr in ridges:
                import bpy
                bpy.data.objects.remove(rr, do_unlink=True)
            bevel(t, 0.0006, 1, 40)
            finish(t)
            pieces.append(mat_assign(t, mat))
        sad = box('saddle', (0.03, 0.04, 0.012), (0, ym, z + tube_r - 0.006))
        bevel(sad, 0.004, 3, 30)
        finish(sad)
        pieces.append(mat_assign(sad, mat))
    if lens:
        for yy, rr in ((y_eye + 0.0025, eye_r - 0.004), (y1 - 0.003, obj_r - 0.004)):
            ln = lathe('lens', [(0, yy - 0.0006), (rr, yy - 0.0006), (rr, yy + 0.0006), (0, yy + 0.0006)], 32, loc=(0, 0, z))
            pieces.append(mat_assign(ln, lens))
    if rings_y and rail_z is not None:
        for ry in rings_y:
            ring = lathe('ring', [(tube_r + 0.0001, ry - 0.008), (tube_r + 0.004, ry - 0.008), (tube_r + 0.004, ry + 0.008), (tube_r + 0.0001, ry + 0.008)], 32, loc=(0, 0, z), cap=False)
            pieces.append(mat_assign(finish(ring), ring_mat or mat))
            post_h = z - tube_r - rail_z
            post = prism('post', [(-0.011, rail_z), (0.011, rail_z), (0.009, rail_z + 0.004), (0.007, z - tube_r + 0.002), (-0.007, z - tube_r + 0.002), (-0.009, rail_z + 0.004)], 0.016, 'XZ', ry)
            bevel(post, 0.0012, 2, 35)
            pieces.append(mat_assign(finish(post), ring_mat or mat))
            nut = lathe('nut', [(0, 0), (0.005, 0), (0.005, 0.004), (0, 0.004)], 12, axis='X', loc=(0.011, ry, rail_z + 0.004))
            pieces.append(mat_assign(finish(nut), ring_mat or mat))
    return join(pieces, name)
