# Quick Cycles render of whatever is in the scene, for checking models.
import math
import bpy
from mathutils import Vector


def render(path, target=(0, 0.05, 0), dist=0.9, az=60, el=12, lens=50, res=(1280, 720), samples=48, ortho=None):
    sc = bpy.context.scene
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    sky = world.node_tree.nodes.new('ShaderNodeTexSky') if False else None
    bg.inputs[0].default_value = (0.32, 0.36, 0.42, 1)
    bg.inputs[1].default_value = 0.35
    sc.world = world
    for name, loc, energy, size, col in (('key', (0.8, -0.6, 1.2), 60, 0.6, (1, 0.93, 0.85)), ('rim', (-1.0, 0.9, 0.6), 50, 0.5, (0.75, 0.85, 1)),
                                           ('fill', (0.2, -1.4, -0.2), 12, 1.0, (1, 1, 1))):
        ld = bpy.data.lights.new(name, 'AREA')
        ld.energy = energy
        ld.size = size
        ld.color = col
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        sc.collection.objects.link(lo)
        d = Vector(target) - lo.location
        lo.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.cameras.new('cam')
    cam.lens = lens
    cam.clip_start = 0.01
    if ortho:
        cam.type = 'ORTHO'
        cam.ortho_scale = ortho
    co = bpy.data.objects.new('cam', cam)
    sc.collection.objects.link(co)
    a, e = math.radians(az), math.radians(el)
    t = Vector(target)
    co.location = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    sc.view_settings.view_transform = 'AgX'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for o in (co,):
        bpy.data.objects.remove(o)
