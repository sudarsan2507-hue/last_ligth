# Procedural Cycles materials that get baked to PBR textures.
# Every material exposes its channels on reroute nodes named OUT_COLOR, OUT_ROUGH, OUT_METAL,
# OUT_AO and OUT_NORMAL so bake.py can route one channel at a time to an emission shader.
import bpy

CACHE = {}


def _n(nt, kind, x=0, y=0, **props):
    n = nt.nodes.new(kind)
    n.location = (x, y)
    for k, v in props.items():
        setattr(n, k, v)
    return n


def _math(nt, op, a, b=None, clamp=False):
    m = _n(nt, 'ShaderNodeMath', operation=op, use_clamp=clamp)
    L = nt.links
    if isinstance(a, (int, float)):
        m.inputs[0].default_value = a
    else:
        L.new(a, m.inputs[0])
    if b is not None:
        if isinstance(b, (int, float)):
            m.inputs[1].default_value = b
        else:
            L.new(b, m.inputs[1])
    return m.outputs[0]


def _mix(nt, fac, a, b):
    m = _n(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MIX')
    L = nt.links
    if isinstance(fac, (int, float)):
        m.inputs[0].default_value = fac
    else:
        L.new(fac, m.inputs[0])
    for sock, v in ((m.inputs[6], a), (m.inputs[7], b)):
        if isinstance(v, tuple):
            sock.default_value = (*v, 1) if len(v) == 3 else v
        else:
            L.new(v, sock)
    return m.outputs[2]


def _mul_rgb(nt, a, b, fac=1.0):
    m = _n(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
    m.inputs[0].default_value = fac
    nt.links.new(a, m.inputs[6])
    nt.links.new(b, m.inputs[7])
    return m.outputs[2]


def _out(nt, name, sock):
    r = _n(nt, 'NodeReroute')
    r.name = name
    nt.links.new(sock, r.inputs[0])
    return r


def srgb(h):
    """Hex colour to linear RGB."""
    def c(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (c((h >> 16) & 255), c((h >> 8) & 255), c(h & 255))


def make(name, base, edge=None, metal=0.0, edge_metal=None, rough=0.5, rough_var=0.15, edge_rough=None,
         wear=0.0, grime=0.25, micro='noise', micro_scale=600.0, micro_bump=0.15, bevel_r=0.0012,
         streak=False, ao_dist=0.025, variation=0.08):
    """base/edge: hex colours. micro: 'noise' (cast/anodised), 'stipple' (polymer grip texture),
    'brushed' (machined steel), 'weave' (glove fabric), 'leather', 'rubber'."""
    if name in CACHE:
        return CACHE[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    L = nt.links
    tc = _n(nt, 'ShaderNodeTexCoord')
    co = tc.outputs['Object']
    geo = _n(nt, 'ShaderNodeNewGeometry')

    # rounded edges and an edge mask from the bevel normal
    bev = _n(nt, 'ShaderNodeBevel', samples=8)
    bev.inputs['Radius'].default_value = bevel_r
    dot = _n(nt, 'ShaderNodeVectorMath', operation='DOT_PRODUCT')
    L.new(bev.outputs[0], dot.inputs[0])
    L.new(geo.outputs['Normal'], dot.inputs[1])
    edge_raw = _math(nt, 'MULTIPLY', _math(nt, 'SUBTRACT', 1.0, dot.outputs['Value']), 7.0, clamp=True)

    # break-up noise for wear, grime and roughness
    nz = _n(nt, 'ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 55.0
    nz.inputs['Detail'].default_value = 10.0
    nz.inputs['Roughness'].default_value = 0.62
    L.new(co, nz.inputs['Vector'])
    nz2 = _n(nt, 'ShaderNodeTexNoise')
    nz2.inputs['Scale'].default_value = 9.0
    nz2.inputs['Detail'].default_value = 4.0
    L.new(co, nz2.inputs['Vector'])
    breakup = _math(nt, 'MULTIPLY', _math(nt, 'SUBTRACT', nz.outputs['Fac'], 0.35), 2.2, clamp=True)
    edge = _math(nt, 'MULTIPLY', _math(nt, 'MULTIPLY', edge_raw, breakup), wear, clamp=True)

    # cavity occlusion
    ao = _n(nt, 'ShaderNodeAmbientOcclusion', samples=16, only_local=False)
    ao.inputs['Distance'].default_value = ao_dist
    ao_v = _math(nt, 'POWER', ao.outputs['AO'], 1.4)

    # colour: base with large-scale variation, worn edges, grime in cavities
    var = _math(nt, 'ADD', _math(nt, 'MULTIPLY', _math(nt, 'SUBTRACT', nz2.outputs['Fac'], 0.5), variation * 2), 1.0)
    bc = _n(nt, 'ShaderNodeRGB')
    bc.outputs[0].default_value = (*srgb(base), 1)
    cv = _n(nt, 'ShaderNodeCombineColor')
    for i in range(3):
        L.new(var, cv.inputs[i])
    col = _mul_rgb(nt, bc.outputs[0], cv.outputs[0])
    if wear > 0:
        ec = _n(nt, 'ShaderNodeRGB')
        ec.outputs[0].default_value = (*srgb(EDGE_HEX.get(name, 0x8a8c8e)), 1)
        col = _mix(nt, edge, col, ec.outputs[0])
    grime_mask = _math(nt, 'MULTIPLY', _math(nt, 'SUBTRACT', 1.0, ao_v), grime, clamp=True)
    gc = _n(nt, 'ShaderNodeRGB')
    gc.outputs[0].default_value = (*srgb(0x0d0b09), 1)
    col = _mix(nt, grime_mask, col, gc.outputs[0])

    # roughness
    rv = _math(nt, 'ADD', _math(nt, 'MULTIPLY', _math(nt, 'SUBTRACT', nz.outputs['Fac'], 0.5), rough_var * 2), rough)
    if wear > 0 and edge_rough is not None:
        mr = _n(nt, 'ShaderNodeMix', data_type='FLOAT')
        L.new(edge, mr.inputs[0])
        L.new(rv, mr.inputs[2])
        mr.inputs[3].default_value = edge_rough
        rv = mr.outputs[0]
    rv = _math(nt, 'ADD', rv, _math(nt, 'MULTIPLY', grime_mask, 0.25))
    rv = _math(nt, 'MAXIMUM', _math(nt, 'MINIMUM', rv, 1.0), 0.04)

    # metallic
    if wear > 0 and edge_metal is not None:
        mm = _n(nt, 'ShaderNodeMix', data_type='FLOAT')
        L.new(edge, mm.inputs[0])
        mm.inputs[2].default_value = metal
        mm.inputs[3].default_value = edge_metal
        mv = mm.outputs[0]
    else:
        v = _n(nt, 'ShaderNodeValue')
        v.outputs[0].default_value = metal
        mv = v.outputs[0]

    # micro surface
    bump = _n(nt, 'ShaderNodeBump')
    bump.inputs['Strength'].default_value = micro_bump
    bump.inputs['Distance'].default_value = 0.0004
    L.new(bev.outputs[0], bump.inputs['Normal'])
    if micro == 'stipple':
        t = _n(nt, 'ShaderNodeTexVoronoi', feature='SMOOTH_F1')
        t.inputs['Scale'].default_value = micro_scale
        L.new(co, t.inputs['Vector'])
        h = t.outputs['Distance']
    elif micro == 'brushed':
        sc = _n(nt, 'ShaderNodeMapping')
        sc.inputs['Scale'].default_value = (micro_scale * 0.02, micro_scale, micro_scale * 0.02)
        L.new(co, sc.inputs['Vector'])
        t = _n(nt, 'ShaderNodeTexNoise')
        t.inputs['Detail'].default_value = 6
        L.new(sc.outputs[0], t.inputs['Vector'])
        h = t.outputs['Fac']
    elif micro == 'weave':
        w1 = _n(nt, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction='X')
        w1.inputs['Scale'].default_value = micro_scale
        w1.inputs['Distortion'].default_value = 1.5
        w2 = _n(nt, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction='Z')
        w2.inputs['Scale'].default_value = micro_scale
        w2.inputs['Distortion'].default_value = 1.5
        L.new(co, w1.inputs['Vector'])
        L.new(co, w2.inputs['Vector'])
        h = _math(nt, 'MAXIMUM', w1.outputs['Fac'], w2.outputs['Fac'])
    elif micro == 'leather':
        t = _n(nt, 'ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
        t.inputs['Scale'].default_value = micro_scale
        t.inputs['Randomness'].default_value = 0.9
        L.new(co, t.inputs['Vector'])
        h = _math(nt, 'POWER', t.outputs['Distance'], 0.5)
    else:
        t = _n(nt, 'ShaderNodeTexNoise')
        t.inputs['Scale'].default_value = micro_scale
        t.inputs['Detail'].default_value = 3
        L.new(co, t.inputs['Vector'])
        h = t.outputs['Fac']
    L.new(h, bump.inputs['Height'])

    bsdf = _n(nt, 'ShaderNodeBsdfPrincipled')
    out = _n(nt, 'ShaderNodeOutputMaterial')
    L.new(bsdf.outputs[0], out.inputs[0])
    oc = _out(nt, 'OUT_COLOR', col)
    orr = _out(nt, 'OUT_ROUGH', rv)
    om = _out(nt, 'OUT_METAL', mv)
    oa = _out(nt, 'OUT_AO', ao_v)
    on = _out(nt, 'OUT_NORMAL', bump.outputs[0])
    L.new(oc.outputs[0], bsdf.inputs['Base Color'])
    L.new(orr.outputs[0], bsdf.inputs['Roughness'])
    L.new(om.outputs[0], bsdf.inputs['Metallic'])
    L.new(on.outputs[0], bsdf.inputs['Normal'])
    CACHE[name] = m
    return m


EDGE_HEX = {}


def plain(name, color, metal=0.0, rough=0.1, alpha=1.0, emit=None):
    """Unbaked material (glass, lenses, the red dot); the game keeps these as they are."""
    if name in CACHE:
        return CACHE[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    b.inputs['Alpha'].default_value = alpha
    if emit:
        b.inputs['Emission Color'].default_value = (*srgb(emit), 1)
        b.inputs['Emission Strength'].default_value = 8
    m['unbaked'] = 1
    CACHE[name] = m
    return m


def library():
    """The shared gun and glove materials."""
    EDGE_HEX.update({'Anodized': 0xa7a9ab, 'AnodizedTan': 0xb5ab98, 'Parkerized': 0x9a9a96, 'Polymer': 0x4a4a48,
                     'PolymerTan': 0x9c8a6c, 'PolymerOD': 0x77805e, 'Steel': 0xb4b6b8, 'Cerakote': 0x8c8c86,
                     'Rubber': 0x2c2c2c, 'GloveFabric': 0x6a6458, 'GloveLeather': 0x5a4c3e, 'GlovePad': 0x55524c})
    return {
        'anod': make('Anodized', 0x2a2c2f, metal=0.55, edge_metal=1.0, rough=0.42, rough_var=0.12, edge_rough=0.28, wear=0.65, micro='noise', micro_scale=900, micro_bump=0.05),
        'anodTan': make('AnodizedTan', 0x8a7a5c, metal=0.35, edge_metal=1.0, rough=0.5, rough_var=0.1, edge_rough=0.3, wear=0.65, micro='noise', micro_scale=900, micro_bump=0.05),
        'park': make('Parkerized', 0x2b2b2a, metal=0.7, edge_metal=1.0, rough=0.6, rough_var=0.12, edge_rough=0.3, wear=0.6, micro='noise', micro_scale=1400, micro_bump=0.12),
        'steel': make('Steel', 0x6f7276, metal=1.0, edge_metal=1.0, rough=0.28, rough_var=0.08, edge_rough=0.18, wear=0.4, micro='brushed', micro_scale=300, micro_bump=0.04),
        'poly': make('Polymer', 0x1d1d1e, metal=0.0, rough=0.62, rough_var=0.1, edge_rough=0.45, wear=0.5, micro='stipple', micro_scale=700, micro_bump=0.12),
        'polyTan': make('PolymerTan', 0x7a6a4e, metal=0.0, rough=0.66, rough_var=0.1, edge_rough=0.5, wear=0.5, micro='stipple', micro_scale=700, micro_bump=0.12),
        'polyOD': make('PolymerOD', 0x3f4632, metal=0.0, rough=0.66, rough_var=0.1, edge_rough=0.5, wear=0.5, micro='stipple', micro_scale=700, micro_bump=0.12),
        'grip': make('PolymerGrip', 0x1e1e1f, metal=0.0, rough=0.75, rough_var=0.08, wear=0.3, micro='stipple', micro_scale=1500, micro_bump=0.5),
        'cerakote': make('Cerakote', 0x3a3d3a, metal=0.15, edge_metal=0.9, rough=0.55, rough_var=0.1, edge_rough=0.35, wear=0.6, micro='noise', micro_scale=1200, micro_bump=0.06),
        'rubber': make('Rubber', 0x151515, metal=0.0, rough=0.85, rough_var=0.05, wear=0.0, micro='stipple', micro_scale=400, micro_bump=0.25),
        'brass': make('Brass', 0xb08a3c, metal=1.0, rough=0.3, rough_var=0.1, wear=0.0, micro='noise', micro_scale=500, micro_bump=0.02),
        'bolt': make('Bolt', 0x75787b, metal=1.0, edge_metal=1.0, rough=0.24, rough_var=0.08, edge_rough=0.14, wear=0.6, micro='brushed', micro_scale=400, micro_bump=0.04, grime=0.5),
        'fabric': make('GloveFabric', 0x3d3a33, metal=0.0, rough=0.88, rough_var=0.06, wear=0.0, micro='weave', micro_scale=420, micro_bump=0.35, grime=0.35, variation=0.12),
        'leather': make('GloveLeather', 0x2a2521, metal=0.0, rough=0.62, rough_var=0.15, edge_rough=0.45, wear=0.6, micro='leather', micro_scale=900, micro_bump=0.25, grime=0.3),
        'pad': make('GlovePad', 0x24231f, metal=0.0, rough=0.7, rough_var=0.1, edge_rough=0.5, wear=0.5, micro='stipple', micro_scale=900, micro_bump=0.2),
        'sleeve': make('SleeveFabric', 0x4a5038, metal=0.0, rough=0.95, rough_var=0.04, wear=0.0, micro='weave', micro_scale=260, micro_bump=0.3, grime=0.3, variation=0.14),
        'cuff': make('Elastic', 0x2c2f24, metal=0.0, rough=0.9, rough_var=0.04, wear=0.0, micro='weave', micro_scale=600, micro_bump=0.3),
        'glass': plain('Glass', 0x24343f, metal=0.2, rough=0.05, alpha=0.35),
        'lens': plain('Lens', 0x0b1822, metal=0.6, rough=0.08),
        'dot': plain('Dot', 0xff3018, emit=0xff3018),
    }
