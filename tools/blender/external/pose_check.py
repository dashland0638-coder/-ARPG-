"""Deformation check of a trial fit on the shipping rig (CHARACTER-GLB-IMPORT-TEST-001).
Poses the SF_Humanoid_L1 bones like a stride + a raised sword arm and renders front / side, so shoulder, elbow, hip
and knee deformation (and tearing of the transferred weights) can be judged next to the shipping swordsman.

  PY tools/blender/external/pose_check.py OUT_DIR <glb> [<glb> ...]
"""
import math
import os
import sys

import bpy
from mathutils import Quaternion, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import glb_import_test as G   # noqa: E402

POSE = {   # bone: (local axis, degrees)
    'shoulderR': ('X', -70), 'elbowR': ('X', -55), 'shoulderL': ('X', 25), 'elbowL': ('X', -30),
    'hipL': ('X', -35), 'kneeL': ('X', 55), 'hipR': ('X', 20), 'kneeR': ('X', 15), 'waist': ('Y', 12),
}


def main(out, paths):
    from PIL import Image, ImageDraw
    os.makedirs(G.guard(out), exist_ok=True)
    cells = {'front': [], 'side': []}
    for path in paths:
        G.reset()
        label = 'game' if os.path.basename(path) == 'warrior_main.glb' else os.path.splitext(os.path.basename(path))[0]
        root, meshes = G.import_glb(path, label)
        for o in list(meshes):
            if '_LOD' in o.name or o.name.startswith('weapon_'):
                o.hide_render = True
        arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
        for name, (axis, deg) in POSE.items():
            pb = arm.pose.bones.get(name)
            if pb is None:
                continue
            pb.rotation_mode = 'QUATERNION'
            ax = {'X': (1, 0, 0), 'Y': (0, 1, 0), 'Z': (0, 0, 1)}[axis]
            pb.rotation_quaternion = Quaternion(ax, math.radians(deg))
        bpy.context.view_layer.update()
        # SF_POSE_SCALE: larger renders for judging tears up close (CHARACTER-REBUILD-004-E review: 420 px is too small)
        k = float(os.environ.get('SF_POSE_SCALE', '1'))
        sc, cam = G.setup_scene(20, (int(420 * k), int(560 * k)))
        sc.cycles.use_denoising = True
        for view, yaw in (('front', 0), ('side', 90)):
            G.aim(cam, yaw, (0, 0, G.GAME_HEIGHT / 2), 9, G.GAME_HEIGHT * 1.12 * 1.33)
            f = os.path.join(out, f'_pose-{label}-{view}.png')
            sc.render.filepath = G.guard(f)
            bpy.ops.render.render(write_still=True)
            cells[view].append((label, f))
    for view, cs in cells.items():
        w, h = Image.open(cs[0][1]).size
        s = Image.new('RGB', (w * len(cs), h + 24), (24, 24, 28))
        d = ImageDraw.Draw(s)
        for i, (label, f) in enumerate(cs):
            s.paste(Image.open(f).convert('RGB'), (i * w, 24))
            d.text((i * w + 8, 6), f'{label}  [posed, {view}]', fill=(235, 235, 235))
        s.save(G.guard(os.path.join(out, f'pose-{view}.png')))
        print('[pose]', os.path.join(out, f'pose-{view}.png'), flush=True)


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    main(a[0], a[1:])
