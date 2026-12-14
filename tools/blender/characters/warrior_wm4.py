"""CHARACTER-REBUILD-004-E prototype: the swordsman's costume from white_mesh_4's real surface (mesh reuse), on the
sheet body (DEC-058/059). Build: build_character.py warrior_wm4 --body sheet (work folder only; never shipped).

  costume   white_mesh_4 cleaned, retargeted onto the sheet skeleton and split by region
            (tools/blender/rebuild/wm4_reuse.py); its weights come from that retarget
  head      the procedural head, face parts and neck of warrior_main (variant F: a placeholder; the face stays on
            hold, DEC-057/059), carried onto the sheet body like every built part, then placed forward onto the
            sheet's side view (place_head); the hair is white_mesh_5's (rebuild/wm5_hair.py)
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

# sheet 3 side view (head-survey.json, sheet frame of sheet-body.json): the front of the nose band (2.31-2.34) is
# 0.251 m in front of the boot shafts' centre (the full-body overlay's side anchor, 0.20-0.30 m up). The head built
# on the game body sits 0.10-0.14 m behind that (the first 004-E prototype); the head, its face parts and the top of
# the neck move forward together. The head bone (its pivot) stays: the motions are unchanged.
SHEET_NOSE_FRONT = 0.251
HEAD_PARTS = ('Head', 'EyeL', 'EyeR', 'BrowL', 'BrowR', 'EarL', 'EarR', 'Mouth')
NECK_LEAN = (2.00, 2.20)       # the neck follows the head from 0 at its base to fully at the jaw


def place_head(kit, log):
    import wm5_hair
    boot = kit.parts['WM4_Boot']['obj']
    rows = {}
    for v in boot.data.vertices:
        p = boot.matrix_world @ v.co
        if 0.20 <= p.z <= 0.30:
            r = int(p.z * 100)
            lo, hi = rows.get(r, (9.0, -9.0))
            rows[r] = (min(lo, p.y), max(hi, p.y))
    shaft = sum(lo + hi for lo, hi in rows.values()) / (2 * len(rows))
    _cx, nose_y, _nz = wm5_hair.nose_tip(kit.parts['Head']['obj'])
    dy = (shaft - SHEET_NOSE_FRONT) - nose_y           # Blender -y = front
    def move(ob, f):
        mw = ob.matrix_world
        inv = mw.inverted()
        for v in ob.data.vertices:
            p = mw @ v.co
            p.y += dy * f(p)
            v.co = inv @ p
        ob.data.update()
    for name in HEAD_PARTS:
        move(kit.parts[name]['obj'], lambda p: 1.0)

    def lean(p):
        t = max(0.0, min(1.0, (p.z - NECK_LEAN[0]) / (NECK_LEAN[1] - NECK_LEAN[0])))
        return t * t * (3 - 2 * t)
    move(kit.parts['Neck']['obj'], lean)
    log(f'  head placed from sheet 3 side: nose {nose_y:+.3f} -> {shaft - SHEET_NOSE_FRONT:+.3f} '
        f'(boot shafts {shaft:+.3f}), moved {dy:+.3f} m')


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
    place_head(kit, log)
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
