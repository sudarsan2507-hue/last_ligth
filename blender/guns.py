# The four Last Ligth guns, modelled from scratch. Each gun is a root empty with one mesh per
# animated part (lower, upper, carrier, charging, barrel, handguard, stock, optic, mag) and empties
# marking the hand anchors (grip, fore), the muzzle, the sight line and the ejection port.
import math
import bpy
from mathutils import Matrix, Vector
from lib import (union, adopt, prism, box, lathe, tube, rounded_rect, arc, cut, join, bevel, finish, mat_assign, empty, set_origin, TAU)
from parts import rail, pistol_grip, curved_mag, straight_mag, handguard, birdcage, suppressor, scope
import mats

RAKE = 0.32  # every pistol grip leans the same way so one right-hand pose fits all guns


def part(root, name, objs, origin):
    ob = join(objs, name) if len(objs) > 1 else objs[0]
    ob.name = name
    ob.data.name = root.name + '_' + name
    set_origin(ob, origin)
    ob.parent = root
    return ob


def anchors(root, **pts):
    for k, v in pts.items():
        empty('@' + k, v, root)


def m(o, mat, w=0.0008, seg=2, ang=40, sm=34):
    if w:
        bevel(o, w, seg, ang)
    finish(o, sm)
    return mat_assign(o, mat)


# ---------------------------------------------------------------------------------- carbine
def ar_lower(M, furniture, rake=RAKE, grip_c=(-0.091, -0.0875)):
    P = []
    lw = prism('lower', [(-0.104, -0.016), (0.074, -0.016), (0.074, -0.03), (0.071, -0.074), (0.0, -0.074), (-0.004, -0.046),
                         (-0.058, -0.046), (-0.07, -0.05), (-0.098, -0.05), (-0.104, -0.036)], 0.03, 'YZ')
    well = prism('well', [(0.004, -0.018), (0.07, -0.018), (0.068, -0.076), (0.002, -0.076)], 0.0335, 'YZ')
    flare = prism('flare', [(0.0, -0.06), (0.074, -0.06), (0.072, -0.078), (-0.002, -0.078)], 0.036, 'YZ')
    lw = union([lw, well, flare], 'lower')
    hole = box('h', (0.0245, 0.064, 0.09), (0, 0.037, -0.06))
    tgslot = box('t', (0.007, 0.052, 0.012), (0, -0.03, -0.046))
    cut(lw, hole, tgslot)
    P.append(m(lw, M['anod'], 0.0012, 2, 40))
    # trigger guard
    tg = prism('tg', [(0.002, -0.05), (0.004, -0.064), (-0.002, -0.068), (-0.06, -0.068), (-0.062, -0.058), (-0.056, -0.058), (-0.054, -0.062),
                      (-0.004, -0.062), (-0.003, -0.05)], 0.012, 'YZ')
    P.append(m(tg, M['anod'], 0.0015, 2, 30))
    # trigger blade
    tr = prism('trigger', [(-0.024, -0.046), (-0.03, -0.047)] + [(y - 0.03, z) for y, z in arc(0.0, -0.062, 0.012, 170, 235, 6)] +
               [(-0.038, -0.072), (-0.035, -0.071)] + [(y - 0.03, z) for y, z in arc(0.0, -0.062, 0.009, 235, 170, 6)], 0.0055, 'YZ')
    P.append(m(tr, M['bolt'], 0.0006, 1, 30))
    P.append(pistol_grip('grip', grip_c, rake, M['grip']))
    # selector, bolt catch, mag release, pins
    sel = lathe('sel', [(0, 0), (0.007, 0), (0.007, 0.002), (0, 0.002)], 20, axis='X', loc=(-0.017, -0.06, -0.03))
    lev = box('lev', (0.003, 0.016, 0.005), (-0.0185, -0.066, -0.026))
    lev.data.transform(Matrix.Translation((0, 0.066, 0.026)) @ Matrix.Rotation(0.5, 4, 'X') @ Matrix.Translation((0, -0.066, -0.026)))
    P += [m(sel, M['steel'], 0.0004, 1), m(lev, M['steel'], 0.0008, 1)]
    P.append(m(box('catch', (0.004, 0.02, 0.012), (-0.0165, 0.0, -0.028)), M['park'], 0.0012, 2))
    P.append(m(lathe('rel', [(0, 0), (0.0045, 0), (0.0045, 0.003), (0.0035, 0.004), (0, 0.004)], 16, axis='X', loc=(0.015, -0.006, -0.03)), M['park'], 0, 1))
    for y in (0.066, -0.094):
        for s in (-1, 1):
            P.append(m(lathe('pin', [(0, 0), (0.0035, 0), (0.0035, 0.0015), (0, 0.0015)], 16, axis='X', loc=(s * 0.0152 - (0.0015 if s < 0 else 0), y, -0.022)), M['steel'], 0, 1))
    return P


def ar_upper(M, y0=-0.104, y1=0.074):
    P = []
    up = prism('upper', [(y0, -0.0165), (y1, -0.0165), (y1, 0.022), (y0, 0.022)], 0.032, 'YZ')
    nose = lathe('nose', [(0.0195, y1 - 0.012), (0.0195, y1 + 0.012), (0, y1 + 0.012)], 32)  # barrel nut collar
    fa = lathe('fa', [(0, -0.084), (0.0085, -0.08), (0.0085, -0.048), (0.006, -0.042), (0, -0.042)], 24, loc=(0.017, 0, 0.007))
    defl = box('defl', (0.008, 0.012, 0.022), (0.018, -0.046, 0.006))
    up = union([up, fa, defl], 'upper')
    bore = lathe('bore', [(0, -0.11), (0.0118, -0.11), (0.0118, 0.06), (0, 0.06)], 24, loc=(0, 0, 0.002))
    port = box('port', (0.03, 0.056, 0.019), (0.016, -0.016, 0.002))
    chan = box('chan', (0.012, 0.03, 0.012), (0, y0, 0.018))
    cut(up, bore, port, chan)
    P.append(m(up, M['anod'], 0.0012, 2, 40))
    P.append(m(nose, M['anod'], 0.0008, 1, 40))
    P.append(rail('rail', y0 + 0.004, y1 - 0.004, 0.022, M['anod']))
    # dust cover hanging open under the port
    dc = box('dc', (0.0015, 0.054, 0.014), (0.0172, -0.016, -0.012))
    dc.data.transform(Matrix.Translation((-0.0172, 0, 0.005)) @ Matrix.Rotation(-0.9, 4, 'Y') @ Matrix.Translation((0.0172, 0, -0.005)))
    P.append(m(dc, M['park'], 0.0005, 1))
    return P


def ar_stock(M, mat, y_tube=-0.104, length=0.165, stock_y=-0.215):
    P = []
    tb = lathe('tube', [(0, y_tube - length), (0.0145, y_tube - length), (0.0145, y_tube), (0, y_tube)], 32, loc=(0, 0, -0.006))
    P.append(m(tb, M['anod'], 0, 1))
    nut = lathe('nut', [(0, y_tube - 0.012), (0.019, y_tube - 0.012), (0.019, y_tube - 0.002), (0, y_tube - 0.002)], 8, loc=(0, 0, -0.006))
    P.append(m(nut, M['park'], 0.0008, 1))
    plate = box('ep', (0.032, 0.004, 0.034), (0, y_tube - 0.002, -0.01))
    P.append(m(plate, M['park'], 0.001, 1))
    sy = stock_y
    body = prism('stock', [(sy + 0.07, 0.006), (sy + 0.07, -0.022), (sy + 0.035, -0.034), (sy - 0.005, -0.062), (sy - 0.07, -0.074),
                           (sy - 0.072, 0.02), (sy - 0.05, 0.026), (sy - 0.005, 0.025), (sy + 0.035, 0.018)], 0.036, 'YZ')
    hole = lathe('h', [(0, sy - 0.08), (0.0147, sy - 0.08), (0.0147, sy + 0.08), (0, sy + 0.08)], 24, loc=(0, 0, -0.006))
    light = prism('lt', [(sy - 0.014, -0.034), (sy - 0.05, -0.034), (sy - 0.05, -0.058), (sy - 0.022, -0.051)], 0.06, 'YZ')
    cut(body, hole, light)
    P.append(m(body, mat, 0.006, 4, 35))
    pad = prism('pad', [(sy - 0.07, 0.018), (sy - 0.07, -0.072), (sy - 0.082, -0.074), (sy - 0.084, 0.02)], 0.04, 'YZ')
    P.append(m(pad, M['rubber'], 0.004, 3, 35))
    lat = box('latch', (0.01, 0.04, 0.007), (0, sy + 0.025, -0.033))
    P.append(m(lat, M['poly'], 0.002, 2))
    qd = lathe('qd', [(0, 0), (0.0065, 0), (0.0065, 0.004), (0, 0.004)], 20, axis='X', loc=(0.021, sy - 0.03, -0.02))
    P.append(m(qd, M['steel'], 0.0006, 1))
    return P


def ar_barrel(M, y0, y1, zc=0.0, r=0.0092, gas_y=None, muzzle=None):
    P = []
    b = lathe('barrel', [(0, y0), (0.0125, y0), (0.0125, y0 + 0.02), (r + 0.002, y0 + 0.024), (r + 0.002, y0 + 0.1), (r, y0 + 0.11), (r, y1 - 0.012), (0.0076, y1 - 0.01), (0.0076, y1), (0, y1)], 32, loc=(0, 0, zc))
    P.append(m(b, M['park'], 0, 1, 30))
    if gas_y:
        g = lathe('gas', [(0, gas_y), (0.015, gas_y), (0.015, gas_y + 0.022), (0, gas_y + 0.022)], 8, loc=(0, 0, zc))
        P.append(m(g, M['park'], 0.0008, 1))
    return P


def holo(M, y, z):
    """Boxy holographic sight on the rail top z, centred on y. Returns (pieces, sight height)."""
    P = []
    base = box('base', (0.03, 0.07, 0.008), (0, y, z + 0.004))
    P.append(m(base, M['anod'], 0.0015, 2))
    hood = prism('hood', [(y - 0.032, z + 0.006), (y + 0.036, z + 0.006), (y + 0.036, z + 0.046), (y + 0.028, z + 0.052), (y - 0.02, z + 0.052), (y - 0.032, z + 0.04)], 0.036, 'YZ')
    win = box('w', (0.027, 0.09, 0.029), (0, y + 0.002, z + 0.031))
    cut(hood, win)
    P.append(m(hood, M['anod'], 0.0018, 2, 35))
    for s in (-1, 1):
        btn = box('btn', (0.006, 0.012, 0.006), (s * 0.0, y - 0.026, z + 0.011))
    P.append(m(box('btn', (0.016, 0.006, 0.006), (0, y - 0.033, z + 0.014)), M['rubber'], 0.0012, 2))
    batt = lathe('batt', [(0, 0), (0.0075, 0), (0.0075, 0.012), (0.0065, 0.014), (0, 0.014)], 20, axis='X', loc=(0.017, y + 0.01, z + 0.016))
    P.append(m(batt, M['anod'], 0.0005, 1))
    knob = lathe('knob', [(0, 0), (0.006, 0), (0.006, 0.006), (0, 0.006)], 16, axis='X', loc=(-0.024, y - 0.004, z + 0.016))
    P.append(m(knob, M['anod'], 0.0005, 1))
    glass = box('glass', (0.027, 0.0015, 0.029), (0, y + 0.024, z + 0.031))
    mat_assign(glass, M['glass'])
    dot = lathe('dot', [(0, 0), (0.0011, 0), (0.0011, 0.0004), (0, 0.0004)], 12, loc=(0, y + 0.0228, z + 0.031))
    mat_assign(dot, M['dot'])
    return P, [glass, dot], z + 0.031


def build_carbine(M):
    root = empty('carbine')
    rail_top = 0.022 + 0.0057
    up = ar_upper(M)
    holo_p, holo_glass, sight = holo(M, -0.035, rail_top)
    hg = handguard('handguard', 0.074, 0.33, 0.002, M['anod'], 0.05, 0.052)
    # front sight post folded down at the end of the rail
    part(root, 'lower', ar_lower(M, M['grip']), (0, -0.02, -0.03))
    part(root, 'upper', up, (0, -0.02, 0.0))
    part(root, 'handguard', [hg], (0, 0.2, 0.002))
    part(root, 'barrel', ar_barrel(M, 0.06, 0.40, 0, gas_y=0.27) + [birdcage('fh', 0.398, M['park'])], (0, 0.3, 0))
    part(root, 'stock', ar_stock(M, M['poly']), (0, -0.2, -0.02))
    opt = part(root, 'optic', holo_p, (0, -0.035, rail_top))
    for g in holo_glass:
        adopt(g, opt)
    # bolt carrier inside the receiver, seen through the ejection port
    car = lathe('carrier', [(0, -0.09), (0.0104, -0.09), (0.0104, 0.012), (0.006, 0.016), (0.006, 0.028), (0, 0.028)], 24, loc=(0, 0, 0.002))
    gk = box('key', (0.006, 0.03, 0.008), (0, -0.055, 0.014))
    cr = join([m(car, M['bolt'], 0, 1), m(gk, M['bolt'], 0.0008, 1)], 'carrier')
    part(root, 'carrier', [cr], (0, -0.03, 0.002))
    ch = prism('ch', [(-0.012, 0.0), (0.012, 0.0), (0.012, 0.006), (-0.012, 0.006)], 0.016, 'XZ', -0.106)
    lat = box('lt', (0.012, 0.014, 0.007), (-0.014, -0.11, 0.003))
    shaft = box('sh', (0.008, 0.06, 0.005), (0, -0.075, 0.003))
    part(root, 'charging', [m(union([ch, lat, shaft]), M['anod'], 0.0012, 2)], (0, -0.106, 0.016))
    mag = curved_mag('mag', (0.037, -0.02), M['poly'], 0.17, 0.55, 0.06, 0.023)
    part(root, 'mag', [mag], (0, 0.037, -0.02))
    anchors(root, grip=(0, -0.091, -0.0875), fore=(0, 0.215, 0.002), muzzle=(0, 0.455, 0), sight=(0, 0, sight), port=(0.016, -0.016, 0.002))
    root['kind'] = 'auto'
    return root


def flash_hider(name, y0, mat, r=0.0105, length=0.045, prongs=3):
    h = lathe(name, [(0, y0), (0.009, y0), (r, y0 + 0.004), (r, y0 + length), (r - 0.0012, y0 + length), (0.0068, y0 + length - 0.002), (0.0068, y0 + 0.008), (0, y0 + 0.008)], 32)
    cs = []
    for k in range(prongs):
        c = box('s', (0.004, length * 0.7, 0.03), (0, 0, 0))
        c.data.transform(Matrix.Translation((0, y0 + length * 0.66, 0.015)))
        c.data.transform(Matrix.Rotation(TAU * k / prongs, 4, 'Y'))
        cs.append(c)
    cut(h, join(cs))
    return m(h, mat, 0.0005, 1, 40)


def compensator(name, y0, mat, r=0.012, length=0.06):
    c = lathe(name, [(0, y0), (0.0095, y0), (r, y0 + 0.004), (r, y0 + length - 0.004), (r - 0.002, y0 + length), (0.0065, y0 + length), (0.0065, y0 + 0.01), (0, y0 + 0.01)], 32)
    cs = []
    for i in range(3):
        for s in (-1, 1):
            cs.append(box('p', (0.03, 0.006, 0.012), (s * 0.012, y0 + 0.018 + i * 0.013, 0.002)))
        cs.append(box('t', (0.005, 0.005, 0.02), (0, y0 + 0.02 + i * 0.013, 0.012)))
    cut(c, join(cs))
    return m(c, mat, 0.0006, 1, 40)


def red_dot_tube(M, y, rail_z):
    P = []
    mount = prism('mount', [(-0.012, rail_z), (0.012, rail_z), (0.01, rail_z + 0.004), (0.006, rail_z + 0.012), (-0.006, rail_z + 0.012), (-0.01, rail_z + 0.004)], 0.03, 'XZ', y)
    P.append(m(mount, M['anod'], 0.0012, 2))
    zc = rail_z + 0.012 + 0.0165
    body = lathe('rd', [(0.0135, y - 0.03), (0.0165, y - 0.03), (0.0165, y - 0.026), (0.0175, y - 0.024), (0.0175, y + 0.024), (0.019, y + 0.028), (0.019, y + 0.033), (0.0165, y + 0.033)], 36, loc=(0, 0, zc), cap=False)
    P.append(m(body, M['anod'], 0, 1, 30))
    for ax, loc in (('Z', (0, y, zc + 0.0165)), ('X', (0.0165, y, zc))):
        t = lathe('t', [(0, 0), (0.0075, 0), (0.0075, 0.008), (0.0068, 0.009), (0, 0.009)], 20, axis=ax, loc=loc)
        P.append(m(t, M['anod'], 0.0004, 1))
    glass = lathe('glass', [(0, y + 0.02), (0.0136, y + 0.02), (0.0136, y + 0.021), (0, y + 0.021)], 32, loc=(0, 0, zc))
    mat_assign(glass, M['glass'])
    dot = lathe('dot', [(0, 0), (0.0011, 0), (0.0011, 0.0004), (0, 0.0004)], 12, loc=(0, y + 0.0195, zc))
    mat_assign(dot, M['dot'])
    return P, [glass, dot], zc


# ---------------------------------------------------------------------------------- Rook SMG
def build_smg(M):
    root = empty('smg')
    y0, y1 = -0.12, 0.12
    up = prism('upper', [(y0, -0.018), (y1, -0.018), (y1, 0.022), (y1 - 0.01, 0.026), (y0 + 0.008, 0.026), (y0, 0.02)], 0.036, 'YZ')
    tubeL = lathe('ctube', [(0, -0.02), (0.006, -0.02), (0.006, y1), (0, y1)], 16, loc=(-0.02, 0, 0.012))
    up = union([up, tubeL], 'upper')
    bore = lathe('bore', [(0, y0 - 0.01), (0.0115, y0 - 0.01), (0.0115, y1 - 0.03), (0, y1 - 0.03)], 24, loc=(0, 0, 0.002))
    port = box('port', (0.03, 0.044, 0.017), (0.017, -0.01, 0.003))
    slot = box('slot', (0.008, 0.11, 0.004), (-0.026, 0.05, 0.012))
    cut(up, bore, port, slot)
    upper = [m(up, M['anod'], 0.0015, 2), rail('rail', y0 + 0.006, y1 - 0.012, 0.026, M['anod'])]
    ep = box('endplate', (0.04, 0.006, 0.046), (0, y0 - 0.002, 0.002))
    upper.append(m(ep, M['park'], 0.0012, 2))
    # lower: polymer housing, magwell in front of the trigger
    lw = prism('lower', [(-0.118, -0.017), (0.078, -0.017), (0.078, -0.03), (0.074, -0.062), (0.026, -0.062), (0.022, -0.044), (-0.04, -0.044), (-0.05, -0.05),
                         (-0.1, -0.05), (-0.118, -0.034)], 0.032, 'YZ')
    well = prism('well', [(0.022, -0.02), (0.076, -0.02), (0.074, -0.07), (0.024, -0.07)], 0.034, 'YZ')
    lw = union([lw, well], 'lower')
    cut(lw, box('h', (0.026, 0.038, 0.09), (0, 0.049, -0.06)), box('t', (0.007, 0.05, 0.012), (0, -0.01, -0.046)))
    lower = [m(lw, M['poly'], 0.002, 2)]
    tg = prism('tg', [(0.022, -0.046), (0.022, -0.06), (0.016, -0.066), (-0.038, -0.066), (-0.04, -0.054), (-0.034, -0.054), (-0.032, -0.06), (0.016, -0.06), (0.016, -0.046)], 0.011, 'YZ')
    lower.append(m(tg, M['poly'], 0.0015, 2, 30))
    tr = prism('trigger', [(-0.004, -0.044), (-0.01, -0.045)] + [(y - 0.01, z) for y, z in arc(0.0, -0.06, 0.012, 170, 235, 6)] +
               [(-0.018, -0.07), (-0.015, -0.069)] + [(y - 0.01, z) for y, z in arc(0.0, -0.06, 0.009, 235, 170, 6)], 0.0055, 'YZ')
    lower.append(m(tr, M['bolt'], 0.0006, 1, 30))
    lower.append(pistol_grip('grip', (-0.0757, -0.0875), RAKE, M['grip']))
    for s in (-1, 1):
        sel = lathe('sel', [(0, 0), (0.008, 0), (0.008, 0.002), (0, 0.002)], 20, axis='X', loc=(s * 0.016 - (0.002 if s < 0 else 0), -0.05, -0.03))
        lower.append(m(sel, M['steel'], 0.0004, 1))
    lower.append(m(box('rel', (0.004, 0.012, 0.01), (0.017, 0.018, -0.04)), M['park'], 0.0012, 2))
    # shroud and barrel
    hg = handguard('handguard', y1 - 0.002, 0.27, 0.003, M['anod'], 0.044, 0.046)
    bl = ar_barrel(M, 0.09, 0.295, 0.0, r=0.0085) + [flash_hider('fh', 0.293, M['park'])]
    # collapsing wire stock
    st = []
    for x, z in ((0.016, 0.0), (-0.016, 0.0), (0.0, -0.034)):
        st.append(m(lathe('rod', [(0, -0.31), (0.0045, -0.31), (0.0045, y0), (0, y0)], 14, loc=(x, 0, z)), M['steel'], 0, 1))
    bp = prism('butt', [(-0.31, 0.024), (-0.30, 0.024), (-0.30, -0.075), (-0.31, -0.08), (-0.322, -0.08), (-0.324, 0.026)], 0.044, 'YZ')
    st.append(m(bp, M['poly'], 0.004, 3, 30))
    st.append(m(prism('pad', [(-0.322, 0.026), (-0.322, -0.08), (-0.33, -0.08), (-0.332, 0.026)], 0.046, 'YZ'), M['rubber'], 0.003, 2, 30))
    st.append(m(box('lock', (0.024, 0.014, 0.012), (0, y0 - 0.01, -0.044)), M['park'], 0.002, 2))
    rd_p, rd_glass, sight = red_dot_tube(M, -0.035, 0.0317)
    part(root, 'lower', lower, (0, -0.02, -0.03))
    part(root, 'upper', upper, (0, -0.02, 0.0))
    part(root, 'handguard', [hg], (0, 0.19, 0.003))
    part(root, 'barrel', bl, (0, 0.27, 0))
    part(root, 'stock', st, (0, -0.22, -0.02))
    opt = part(root, 'optic', rd_p, (0, -0.035, 0.0317))
    for g in rd_glass:
        adopt(g, opt)
    car = lathe('carrier', [(0, -0.1), (0.0105, -0.1), (0.0105, 0.04), (0.007, 0.046), (0, 0.046)], 24, loc=(0, 0, 0.002))
    part(root, 'carrier', [m(car, M['bolt'], 0, 1)], (0, -0.02, 0.002))
    knob = union([box('arm', (0.02, 0.008, 0.006), (-0.032, 0.105, 0.012)), lathe('k', [(0, 0), (0.006, 0), (0.006, 0.012), (0, 0.012)], 16, axis='X', loc=(-0.052, 0.105, 0.012))])
    part(root, 'charging', [m(knob, M['park'], 0.0012, 2)], (-0.03, 0.105, 0.012))
    mag = straight_mag('mag', (0.049, -0.02), M['steel'], length=0.19, depth=0.034, width=0.024, plate_mat=M['poly'], rake=0.08, ribs=0)
    part(root, 'mag', [mag], (0, 0.049, -0.02))
    anchors(root, grip=(0, -0.0757, -0.0875), fore=(0, 0.2, 0.003), muzzle=(0, 0.338, 0), sight=(0, 0, sight), port=(0.017, -0.01, 0.003))
    root['kind'] = 'auto'
    return root


# ---------------------------------------------------------------------------------- Longbow
def build_longbow(M):
    root = empty('longbow')
    R = 0.0175
    tan, tanP = M['anodTan'], M['polyTan']
    rc = lathe('receiver', [(0, -0.1), (R - 0.002, -0.1), (R, -0.098), (R, 0.118), (R - 0.002, 0.12), (0, 0.12)], 40)
    lug = box('lug', (0.026, 0.03, 0.012), (0, 0.1, -0.017))
    rc = union([rc, lug])
    bore = lathe('bore', [(0, -0.11), (0.0105, -0.11), (0.0105, 0.06), (0, 0.06)], 24)
    port = box('port', (0.03, 0.07, 0.016), (0.016, 0.0, 0.004))
    hslot = box('hs', (0.03, 0.02, 0.01), (0.016, -0.068, 0.0))
    cut(rc, bore, port, hslot)
    upper = [m(rc, M['cerakote'], 0.0008, 1, 30), rail('rail', -0.094, 0.115, R - 0.0015, M['cerakote'])]
    # chassis
    ch = prism('chassis', [(-0.115, -0.006), (0.135, -0.006), (0.135, -0.024), (0.096, -0.03), (0.094, -0.06), (0.03, -0.06), (0.026, -0.04),
                           (-0.05, -0.04), (-0.07, -0.046), (-0.11, -0.046), (-0.115, -0.03)], 0.044, 'YZ')
    cut(ch, lathe('rcv', [(0, -0.12), (R + 0.0005, -0.12), (R + 0.0005, 0.14), (0, 0.14)], 32), box('mw', (0.032, 0.074, 0.1), (0, 0.062, -0.05)),
        box('t', (0.007, 0.05, 0.012), (0, -0.018, -0.04)))
    lower = [m(ch, tan, 0.0018, 2, 35)]
    tg = prism('tg', [(0.026, -0.042), (0.026, -0.058), (0.02, -0.064), (-0.046, -0.064), (-0.048, -0.05), (-0.042, -0.05), (-0.04, -0.058), (0.02, -0.058), (0.02, -0.042)], 0.012, 'YZ')
    lower.append(m(tg, tan, 0.0015, 2, 30))
    tr = prism('trigger', [(0.002, -0.04), (-0.004, -0.041)] + [(y - 0.004, z) for y, z in arc(0.0, -0.056, 0.012, 170, 235, 6)] +
               [(-0.012, -0.066), (-0.009, -0.065)] + [(y - 0.004, z) for y, z in arc(0.0, -0.056, 0.009, 235, 170, 6)], 0.0055, 'YZ')
    lower.append(m(tr, M['bolt'], 0.0006, 1, 30))
    lower.append(pistol_grip('grip', (-0.085, -0.0835), RAKE, M['grip']))
    lower.append(m(box('rel', (0.036, 0.008, 0.008), (0, 0.1, -0.058)), M['park'], 0.0015, 2))
    hg = handguard('handguard', 0.134, 0.46, 0.0, tan, 0.054, 0.056, rail_mat=tan)
    bl = ar_barrel(M, 0.11, 0.62, 0.0, r=0.0118) + [suppressor('sup', 0.6, M['cerakote'], 0.021, 0.17)]
    # folding chassis stock with an adjustable cheek riser
    sy = -0.115
    stock = prism('stock', [(sy, 0.012), (sy, -0.046), (sy - 0.05, -0.05), (sy - 0.22, -0.07), (sy - 0.25, -0.082), (sy - 0.27, -0.082),
                            (sy - 0.27, 0.03), (sy - 0.2, 0.012), (sy - 0.06, 0.012)], 0.036, 'YZ')
    cut(stock, prism('c1', [(sy - 0.05, -0.006), (sy - 0.19, -0.006), (sy - 0.19, -0.05), (sy - 0.06, -0.034)], 0.06, 'YZ'),
        prism('c2', [(sy - 0.21, 0.0), (sy - 0.25, 0.0), (sy - 0.25, -0.064), (sy - 0.21, -0.058)], 0.06, 'YZ'))
    st = [m(stock, tan, 0.003, 3, 35)]
    cheek = prism('cheek', [(sy - 0.07, 0.016), (sy - 0.23, 0.016), (sy - 0.23, 0.04), (sy - 0.21, 0.046), (sy - 0.09, 0.046), (sy - 0.07, 0.036)], 0.03, 'YZ')
    st.append(m(cheek, tanP, 0.006, 4, 35))
    for yy in (sy - 0.11, sy - 0.18):
        st.append(m(lathe('post', [(0, 0.008), (0.004, 0.008), (0.004, 0.02), (0, 0.02)], 12, axis='Z', loc=(0, yy, 0)), M['steel'], 0, 1))
        st.append(m(lathe('knob', [(0, 0), (0.007, 0), (0.007, 0.008), (0, 0.008)], 14, axis='X', loc=(0.018, yy, 0.0)), M['poly'], 0.0006, 1))
    st.append(m(prism('pad', [(sy - 0.27, 0.03), (sy - 0.27, -0.082), (sy - 0.282, -0.084), (sy - 0.284, 0.032)], 0.04, 'YZ'), M['rubber'], 0.004, 3, 35))
    st.append(m(box('hinge', (0.046, 0.022, 0.05), (0, sy - 0.004, -0.018)), M['cerakote'], 0.003, 2))
    sc_z = R - 0.0015 + 0.0057 + 0.032
    sc = scope('scope', -0.15, 0.37, sc_z, M['anod'], tube_r=0.015, obj_r=0.026, eye_r=0.021, lens=M['lens'], rings_y=[-0.05, 0.07], ring_mat=M['anod'], rail_z=R - 0.0015 + 0.0057)
    # bolt: body inside the receiver, shroud at the back, handle out to the right
    body = lathe('bolt', [(0, -0.135), (0.012, -0.135), (0.014, -0.128), (0.014, -0.106), (0.0098, -0.104), (0.0098, 0.05), (0.007, 0.054), (0, 0.054)], 28)
    arm = lathe('arm', [(0.0045, 0), (0.0045, 0.05), (0.0035, 0.06)], 14, axis='X', loc=(0, -0.068, 0), cap=False)
    arm.data.transform(Matrix.Translation((0, 0.068, 0)) @ Matrix.Rotation(0.5, 4, 'Y') @ Matrix.Rotation(-0.25, 4, 'Z') @ Matrix.Translation((0, -0.068, 0)))
    knob = lathe('knob', [(0, -0.011), (0.007, -0.009), (0.0105, -0.002), (0.0095, 0.006), (0.006, 0.01), (0, 0.011)], 20, axis='X', loc=(0.06, -0.068, 0))
    knob.data.transform(Matrix.Translation((0, 0.068, 0)) @ Matrix.Rotation(0.5, 4, 'Y') @ Matrix.Rotation(-0.25, 4, 'Z') @ Matrix.Translation((0, -0.068, 0)))
    bolt = [m(body, M['bolt'], 0, 1, 30), m(arm, M['bolt'], 0, 1), m(knob, M['poly'], 0, 1, 30)]
    mag = straight_mag('mag', (0.062, -0.028), M['poly'], length=0.07, depth=0.072, width=0.03, ribs=2)
    part(root, 'lower', lower, (0, -0.02, -0.03))
    part(root, 'upper', upper, (0, 0.0, 0.0))
    part(root, 'handguard', [hg], (0, 0.3, 0.0))
    part(root, 'barrel', bl, (0, 0.5, 0))
    part(root, 'stock', st, (0, -0.25, -0.02))
    opt = part(root, 'optic', [sc], (0, 0.0, sc_z))
    part(root, 'carrier', bolt, (0, -0.068, 0))
    part(root, 'mag', [mag], (0, 0.062, -0.028))
    anchors(root, grip=(0, -0.085, -0.0835), fore=(0, 0.28, 0.0), muzzle=(0, 0.775, 0), sight=(0, 0, sc_z), port=(0.016, 0.0, 0.004))
    root['kind'] = 'bolt'
    return root


# ---------------------------------------------------------------------------------- Warden DMR
def build_warden(M):
    root = empty('warden')
    rail_top = 0.022 + 0.0057
    tan = M['anodTan']
    lower = ar_lower(M, M['grip'])
    for o in lower[:2]:
        mat_assign(o, tan)
    up = ar_upper(M)
    mat_assign(up[0], tan); mat_assign(up[1], tan); mat_assign(up[2], tan)
    hg = handguard('handguard', 0.074, 0.40, 0.002, tan, 0.052, 0.054, rail_mat=tan)
    bl = ar_barrel(M, 0.06, 0.52, 0, r=0.0105, gas_y=0.33) + [compensator('comp', 0.518, M['park'])]
    # fixed precision stock
    st = ar_stock(M, M['polyTan'], stock_y=-0.225)
    cheek = prism('cheek', [(-0.17, 0.02), (-0.29, 0.02), (-0.29, 0.034), (-0.275, 0.04), (-0.19, 0.04), (-0.17, 0.03)], 0.028, 'YZ')
    st.append(m(cheek, M['polyTan'], 0.006, 4, 35))
    sc_z = rail_top + 0.034
    sc = scope('scope', -0.135, 0.28, sc_z, M['anod'], tube_r=0.015, obj_r=0.0215, eye_r=0.02, lens=M['lens'], rings_y=[-0.06, 0.04], ring_mat=M['anod'], rail_z=rail_top)
    part(root, 'lower', lower, (0, -0.02, -0.03))
    part(root, 'upper', up, (0, -0.02, 0.0))
    part(root, 'handguard', [hg], (0, 0.24, 0.002))
    part(root, 'barrel', bl, (0, 0.45, 0))
    part(root, 'stock', st, (0, -0.2, -0.02))
    part(root, 'optic', [sc], (0, -0.01, sc_z))
    car = lathe('carrier', [(0, -0.09), (0.0104, -0.09), (0.0104, 0.012), (0.006, 0.016), (0.006, 0.028), (0, 0.028)], 24, loc=(0, 0, 0.002))
    part(root, 'carrier', [m(car, M['bolt'], 0, 1)], (0, -0.03, 0.002))
    ch = union([prism('ch', [(-0.012, 0.0), (0.012, 0.0), (0.012, 0.006), (-0.012, 0.006)], 0.016, 'XZ', -0.106),
                box('lt', (0.012, 0.014, 0.007), (-0.014, -0.11, 0.003)), box('sh', (0.008, 0.06, 0.005), (0, -0.075, 0.003))])
    part(root, 'charging', [m(ch, tan, 0.0012, 2)], (0, -0.106, 0.016))
    mag = curved_mag('mag', (0.037, -0.02), M['poly'], 0.12, 1.6, 0.06, 0.024)
    part(root, 'mag', [mag], (0, 0.037, -0.02))
    anchors(root, grip=(0, -0.091, -0.0875), fore=(0, 0.23, 0.002), muzzle=(0, 0.578, 0), sight=(0, 0, sc_z), port=(0.016, -0.016, 0.002))
    root['kind'] = 'semi'
    return root
