"""Head hand-off file for the human 3D artist (Human Decision 3 = B).

  python tools/blender/export_head_handoff.py warrior_main

Writes art/characters/<class>/head/<id>_head_handoff.blend:
  HEAD_EDIT        the face parts the artist rebuilds (Head, EyeL/R, BrowL/R, Mouth, EarL/R), currently
                   the procedural blockout (variant F, NOT the approved face) -- shown only for position,
                   scale and the eye UV layout
  REFERENCE_FROZEN hair, neck and the collar zone as they ship (locked: approved, do not edit)
  GUIDES           head pivot (the 'head' bone), head centre, the 5-head top / chin lines,
                   the facial reference image (art/characters/_concept/face-quality-reference-6.png)
The artist saves the finished parts into art/characters/<class>/head/<id>_head.blend with the same
object names (docs/CHARACTER_HEAD_HANDOFF.md); build_character.py then uses them instead of the
procedural head.
"""
import importlib
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, 'characters'))

from sfchar import materials as MT      # noqa: E402
from sfchar import model as M           # noqa: E402
from sfchar import rig as RG            # noqa: E402
from sfchar import textures as TX       # noqa: E402
from sfchar.coords import tb            # noqa: E402


def main():
    cid = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else sys.argv[-1]
    os.environ['SF_HEAD_SOURCE'] = 'procedural'          # always export the blockout, never a previous delivery
    char = importlib.import_module(cid)
    meta = char.META
    bpy.ops.wm.read_factory_settings(use_empty=True)
    spec = RG.load_spec(meta['classKey'])
    edit = M.collection('HEAD_EDIT')
    ref = M.collection('REFERENCE_FROZEN')
    guides = M.collection('GUIDES')
    eye = TX.to_blender_image('T_Eye_' + meta['id'], TX.eye_image(**meta.get('eye', {})))
    mats = char.materials(MT.make, eye)

    k = char.Kit(spec, edit)
    head = char.build_head(k, mats)
    char.build_face_parts(k, mats, head)
    face = dict(k.parts)
    k.col = ref
    char.build_hair(k, mats)
    char.build_neck(k)
    for name, d in k.parts.items():
        ob = d['obj']
        ob.data.materials.clear()
        ob.data.materials.append(mats[d['mat']])
        if name not in face:
            ob.hide_select = True
    ref.hide_select = True

    # guides (three coordinates -> Blender)
    P, R = spec['pos'], k.R
    def empty(name, p, kind='PLAIN_AXES', size=0.03):
        e = bpy.data.objects.new(name, None)
        e.empty_display_type, e.empty_display_size = kind, size
        e.location = tb(p)
        guides.objects.link(e)
        return e
    empty('GUIDE_head_bone_pivot', P['head'], 'SPHERE', 0.02)
    empty('GUIDE_head_centre', k.hc, 'PLAIN_AXES', 0.05)
    empty('GUIDE_top_of_head', (0.0, k.hc[1] + R, k.hc[2]), 'SINGLE_ARROW', 0.04)
    empty('GUIDE_chin_bottom', (0.0, k.hc[1] - R, k.hc[2]), 'SINGLE_ARROW', 0.04)
    ref_img = os.path.join(ROOT, 'art', 'characters', '_concept', 'face-quality-reference-6.png')
    if os.path.exists(ref_img):
        e = empty('GUIDE_reference_face', (0.62, k.hc[1], k.hc[2]), 'IMAGE', 0.55)
        e.data = bpy.data.images.load(ref_img)
        e.rotation_euler = (1.5708, 0.0, 0.0)            # faces the Blender front view (-Y)
        e.empty_image_depth = 'BACK'
    guides.hide_select = True

    out = os.path.join(ROOT, os.path.dirname(meta['out_blend']), 'head', meta['id'] + '_head_handoff.blend')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
    tris = {n: M.triangles(d['obj']) for n, d in face.items()}
    print('[handoff] saved', os.path.relpath(out, ROOT))
    print('[handoff] face parts (blockout) tris', tris, 'total', sum(tris.values()))


if __name__ == '__main__':
    main()
