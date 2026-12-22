"""Turnaround renders (front / 3-4 / side / back) of a character master with Cycles.

  python tools/blender/render_turnaround.py art/characters/warrior/warrior_main.blend OUT_DIR [--head]
  (also called from build_character.py --render OUT_DIR)
"""
import math
import os
import sys

import bpy


def _look_at(obj, target):
    from mathutils import Vector
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def render(out_dir, char_id=None, samples=24, res=(720, 960), head=False):
    """head=True: only the head, at front / 45 / 90 both sides / back (face review, CHARACTER-SCULPT-REFINEMENT-002)"""
    os.makedirs(out_dir, exist_ok=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'AgX' if 'AgX' in [v.identifier for v in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
    world = sc.world or bpy.data.worlds.new('World')
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (0.11, 0.12, 0.15, 1)
    bg.inputs['Strength'].default_value = 0.4
    for o in list(bpy.data.objects):
        if o.type in ('CAMERA', 'LIGHT') or o.name.startswith('SF_Floor'):
            bpy.data.objects.remove(o)
    # floor
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.name = 'SF_Floor'
    fm = bpy.data.materials.new('SF_FloorMat')
    fm.use_nodes = True
    fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.05, 0.055, 0.065, 1)
    fm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.8
    floor.data.materials.append(fm)

    def light(name, kind, loc, energy, size=1.0, color=(1, 1, 1)):
        ld = bpy.data.lights.new(name, kind)
        ld.energy = energy
        ld.color = color
        if kind == 'AREA':
            ld.size = size
        lo = bpy.data.objects.new(name, ld)
        sc.collection.objects.link(lo)
        lo.location = loc
        _look_at(lo, (0, 0, 1.3))
        return lo
    light('Key', 'AREA', (-2.2, -3.0, 3.6), 420, 2.5, (1.0, 0.96, 0.9))
    light('Fill', 'AREA', (3.0, -2.0, 2.0), 120, 3.0, (0.85, 0.9, 1.0))
    light('Rim', 'AREA', (0.5, 3.2, 3.0), 320, 2.0, (0.9, 0.95, 1.0))

    weapon = next((o for o in bpy.data.objects if o.name.startswith('weapon_')), None)
    if weapon:
        weapon.location = (0.62, 0.05, 0.32)
        weapon.rotation_euler = (0, math.radians(-8), 0)
    lod = [o for o in bpy.data.objects if '_LOD' in o.name]
    for o in lod:
        o.hide_render = True
    cam_d = bpy.data.cameras.new('Cam')
    cam_d.lens = 70
    cam = bpy.data.objects.new('Cam', cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam
    views = {'front': 0, 'q45': 40, 'side': 90, 'back': 180, 'side-left': -90}   # side = the character's right; side-left for asymmetric gear
    out = {}
    if head:
        views = {}
    for name, yaw in views.items():
        a = math.radians(yaw)
        dist = 7.4
        # character faces -Y in Blender: the front camera sits at -Y
        cam.location = (dist * math.sin(a), -dist * math.cos(a), 1.75)
        _look_at(cam, (0, 0, 1.25))
        path = os.path.join(out_dir, f'{char_id or "char"}-{name}.png')
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        out[name] = path
        print('[render]', path, flush=True)
    # face close-up
    cam_d.lens = 110
    face_views = (('face', 15), ('face-side', 75))
    if head:
        face_views = (('head-front', 0), ('head-r45', 45), ('head-r90', 90), ('head-back', 180), ('head-l90', -90), ('head-l45', -45))
    for name, yaw in face_views:
        a = math.radians(yaw)
        dd = 3.3 if head else 2.2
        cam.location = (dd * math.sin(a), -dd * math.cos(a), 2.32)
        _look_at(cam, (0, -0.02, 2.26))
        path = os.path.join(out_dir, f'{char_id or "char"}-{name}.png')
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        out[name] = path
        print('[render]', path, flush=True)
    return out


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    bpy.ops.wm.open_mainfile(filepath=argv[0])
    render(argv[1], os.path.splitext(os.path.basename(argv[0]))[0], head='--head' in argv)
