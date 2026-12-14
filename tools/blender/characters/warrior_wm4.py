"""CHARACTER-REBUILD-004-E prototype: the swordsman's costume from white_mesh_4's real surface (mesh reuse), on the
sheet body (DEC-058/059). Build: build_character.py warrior_wm4 --body sheet (work folder only; never shipped).

  costume   white_mesh_4 cleaned, retargeted onto the sheet skeleton and split by region
            (tools/blender/rebuild/wm4_reuse.py); its weights come from that retarget
  head      the procedural head, face parts, hair and neck of warrior_main (variant F: a placeholder; the face
            stays on hold, DEC-057/059), carried onto the sheet body like every built part
  weapon    the greatsword (DEC-057)
"""
import os
import sys

import bpy

import warrior_main as WM

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'rebuild'))

SHEET_BODY_ONLY = True
VOXEL = float(os.environ.get('SF_WM4_VOXEL', '0.007'))
COSTUME_TRIS = int(os.environ.get('SF_WM4_TRIS', '13000'))
HAIR = os.environ.get('SF_WM4_HAIR', 'wm5')      # 'wm5': the white_mesh_5 hair trial

# LOD1: the reused surface keeps its folds and pockets; at the procedural build's 0.32 the folds turn into facets
# (G4: LOD1 dihedral median 18 deg, prototype wm4d). 0.45 keeps LOD1 within its 16,000 budget.
META = dict(WM.META, id='warrior_wm4', title='Swordsman (white_mesh_4 reuse prototype)', lod1_ratio=float(os.environ.get('SF_WM4_LOD1', '0.45')))
META.pop('frozen', None)

_pending = {}


def build(spec, make, eye_img, col):
    import wm4_reuse
    from sfchar import rig as RG
    # wm4 first: it is fitted and retargeted straight onto the sheet skeleton, so it stays out of the body remap
    parts, counts = wm4_reuse.prepare(RG.load_spec(META['classKey'] + '_sheet'), VOXEL, COSTUME_TRIS, reset=False)
    _pending['parts'], _pending['counts'] = parts, counts
    mats = WM.materials(make, eye_img)
    k = WM.Kit(spec, col)
    head = WM.build_head(k, mats)
    WM.build_face_parts(k, mats, head)
    k.head_source = 'procedural:' + (os.environ.get('SF_HEAD_VARIANT') or WM.HEAD_VARIANT)
    WM.build_hair(k, mats)
    WM.build_neck(k)
    return k, mats, WM.build_greatsword(col)


def post_remap(kit, spec, log):
    for o in _pending.pop('parts'):
        for c in list(o.users_collection):
            c.objects.unlink(o)
        kit.col.objects.link(o)
        kit.parts[o.name] = {'obj': o, 'mat': o['sf_mat'], 'rule': None, 'boost': 1.0}
    log('  wm4 costume regions (faces):', _pending.pop('counts'))
    if HAIR == 'wm5':
        # trial: white_mesh_5's hair replaces the procedural locks (rebuild/wm5_hair.py)
        import wm5_hair
        from sfchar import weights as W
        for name in [n for n, d in kit.parts.items() if d['mat'] == 'hair']:
            bpy.data.objects.remove(kit.parts.pop(name)['obj'], do_unlink=True)
        hair = wm5_hair.prepare(kit.parts['Head']['obj'])
        for c in list(hair.users_collection):
            c.objects.unlink(hair)
        kit.col.objects.link(hair)
        kit.parts[hair.name] = {'obj': hair, 'mat': 'hair', 'rule': W.rigid('head'), 'boost': 1.0}
