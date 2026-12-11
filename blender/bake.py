# Unwrap a set of objects into one shared atlas, bake the procedural materials to PBR maps
# (base colour, occlusion/roughness/metal, tangent-space normal), swap in a plain glTF
# material that uses them, and export a GLB.
import os
import time
import bpy
import numpy as np


def _sel(objs, active=None):
    bpy.ops.object.mode_set(mode='OBJECT') if bpy.context.object and bpy.context.object.mode != 'OBJECT' else None
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


def baked_objects(root):
    out = []
    for o in [root] + list(root.children_recursive):
        if o.type == 'MESH' and any(not (s.material and s.material.get('unbaked')) for s in o.material_slots):
            out.append(o)
    return out


def unwrap(objs, margin=0.004, angle=60):
    _sel(objs)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=angle * 3.14159 / 180, island_margin=margin, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def _mats(objs):
    ms = []
    for o in objs:
        for s in o.material_slots:
            if s.material and not s.material.get('unbaked') and s.material not in ms:
                ms.append(s.material)
    return ms


def _route(mat, out_name):
    nt = mat.node_tree
    em = nt.nodes.get('BAKE_EMIT') or nt.nodes.new('ShaderNodeEmission')
    em.name = 'BAKE_EMIT'
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    for l in list(out.inputs[0].links):
        nt.links.remove(l)
    if out_name is None:
        nt.links.new(bsdf.outputs[0], out.inputs[0])
    else:
        src = nt.nodes[out_name].outputs[0]
        nt.links.new(src, em.inputs['Color'])
        nt.links.new(em.outputs[0], out.inputs[0])


def _target(mats, img):
    for m in mats:
        nt = m.node_tree
        n = nt.nodes.get('BAKE_TGT') or nt.nodes.new('ShaderNodeTexImage')
        n.name = 'BAKE_TGT'
        n.image = img
        for x in nt.nodes:
            x.select = False
        n.select = True
        nt.nodes.active = n


def _img(name, res, data=True):
    old = bpy.data.images.get(name)
    if old:
        bpy.data.images.remove(old)
    im = bpy.data.images.new(name, res, res, alpha=False, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color' if data else 'Linear Rec.709'
    return im


def _px(img):
    a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def _save(name, arr, path, srgb=False, quality=90):
    h, w = arr.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False)
    if srgb:
        lin = np.clip(arr[..., :3], 0, 1)
        arr = arr.copy()
        arr[..., :3] = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)
    im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(arr[..., :3], 0, 1)
    im.pixels.foreach_set(rgba.ravel())
    im.filepath_raw = path
    im.file_format = 'PNG'
    im.save()
    return im


def bake(objs, tag, res, out_dir, samples=8, margin=8):
    os.makedirs(out_dir, exist_ok=True)
    sc = bpy.context.scene
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.render.bake.margin = margin
    sc.render.bake.use_clear = True
    mats = _mats(objs)
    _sel(objs)
    maps = {}
    for key, out_name, data in (('color', 'OUT_COLOR', False), ('rough', 'OUT_ROUGH', True), ('metal', 'OUT_METAL', True), ('ao', 'OUT_AO', True)):
        img = _img(f'{tag}_{key}', res, data)
        _target(mats, img)
        for m in mats:
            _route(m, out_name)
        t = time.time()
        bpy.ops.object.bake(type='EMIT', margin=margin)
        print(f'  baked {tag} {key} in {time.time() - t:.0f}s', flush=True)
        maps[key] = _px(img)[..., 0 if key != 'color' else slice(0, 3)]
    for m in mats:
        _route(m, None)
    img = _img(f'{tag}_normal', res, True)
    _target(mats, img)
    t = time.time()
    bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', margin=margin)
    print(f'  baked {tag} normal in {time.time() - t:.0f}s', flush=True)
    maps['normal'] = _px(img)[..., :3]

    base = maps['color']
    orm = np.stack([maps['ao'], maps['rough'], maps['metal']], axis=-1)
    paths = {
        'base': os.path.join(out_dir, f'{tag}_base.png'),
        'orm': os.path.join(out_dir, f'{tag}_orm.png'),
        'normal': os.path.join(out_dir, f'{tag}_normal.png'),
    }
    ib = _save(f'{tag}_B', base, paths['base'], srgb=True)
    io = _save(f'{tag}_ORM', orm, paths['orm'])
    inn = _save(f'{tag}_N', maps['normal'], paths['normal'])
    return pbr_material(tag, ib, io, inn)


def pbr_material(tag, ib, io, inn):
    m = bpy.data.materials.new(f'{tag}_pbr')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tb = nt.nodes.new('ShaderNodeTexImage'); tb.image = ib
    to = nt.nodes.new('ShaderNodeTexImage'); to.image = io
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = inn
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(tb.outputs[0], b.inputs['Base Color'])
    nt.links.new(to.outputs[0], sep.inputs[0])
    nt.links.new(sep.outputs[1], b.inputs['Roughness'])
    nt.links.new(sep.outputs[2], b.inputs['Metallic'])
    nt.links.new(tn.outputs[0], nm.inputs['Color'])
    nt.links.new(nm.outputs[0], b.inputs['Normal'])
    return m


def swap_material(objs, pbr):
    """Every baked slot now uses the one baked material; unbaked ones (glass, lens) stay."""
    for o in objs:
        for s in o.material_slots:
            if s.material and not s.material.get('unbaked'):
                s.material = pbr
        # merge duplicate slots
        ms = [s.material for s in o.material_slots]
        first = {}
        for i, mm in enumerate(ms):
            first.setdefault(mm.name if mm else None, i)
        for p in o.data.polygons:
            mm = ms[p.material_index]
            p.material_index = first[mm.name if mm else None]
        _sel([o])
        bpy.ops.object.material_slot_remove_unused()


def export(root, path):
    _sel([root] + list(root.children_recursive), root)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_texcoords=True, export_normals=True,
                              export_tangents=False, export_materials='EXPORT', export_image_format='NONE',
                              export_extras=True, export_cameras=False, export_lights=False, export_animations=False)
    print('  exported', path, os.path.getsize(path) // 1024, 'KB', flush=True)
