"""CHARACTER-REBUILD-004-E prototype: the swordsman's costume from white_mesh_4's real surface (mesh reuse), on the
sheet body (DEC-058/059). Build: build_character.py warrior_wm4 --body sheet (work folder only; never shipped).

  costume   white_mesh_4 cleaned, retargeted onto the sheet skeleton and split by region
            (tools/blender/rebuild/wm4_reuse.py); its weights come from that retarget
  head      the neck (and, with SF_WM4_FACE=F, the variant F placeholder head) of warrior_main, carried onto the
            sheet body like every built part, then placed forward onto the sheet's side view (place_head). By
            default the head and face are then rebuilt from swordsman sheet 4 (rebuild/sheet_face.py, 004-F / F2:
            one surface for skull, face, nose, lips and chin; separate eyes, lids, brows, ears, mouth line).
            The hair is white_mesh_5's (rebuild/wm5_hair.py)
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
FACE = os.environ.get('SF_WM4_FACE', 'sheet')    # 'sheet': the sheet-4 face (rebuild/sheet_face.py); 'F': variant F

# LOD1: the reused surface keeps its folds and pockets; at the procedural build's 0.32 the folds turn into facets
# (G4: LOD1 dihedral median 18 deg, prototype wm4d). 0.45 keeps LOD1 within its 16,000 budget.
META = dict(WM.META, id='warrior_wm4', title='Swordsman (white_mesh_4 reuse prototype)', lod1_ratio=float(os.environ.get('SF_WM4_LOD1', '0.45')),
            face_rig=os.environ.get('SF_FACE_RIG', '1') == '1')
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
    _pending['mats'] = mats
    if FACE == 'sheet':
        import numpy as np
        import sheet_face
        w, h = eye_img.size
        eye_img.pixels.foreach_set(np.ascontiguousarray(sheet_face.eyeball_texture(w)[::-1]).ravel())
        eye_img.pack()
    k = WM.Kit(spec, col)
    head = WM.build_head(k, mats)
    WM.build_face_parts(k, mats, head)
    k.head_source = 'procedural:' + (os.environ.get('SF_HEAD_VARIANT') or WM.HEAD_VARIANT)
    WM.build_hair(k, mats)
    WM.build_neck(k)
    return k, mats, WM.build_greatsword(col)


# ---- neck: the sheet's dark inner stand collar and the hood rising behind the neck (CHARACTER-REBUILD-004-E2 / Stage 3)
#
# Sheet 3 (front / q30 / side / back, the neck crops): a charcoal stand collar wraps the neck from inside the coat's
# opening up to just under the jaw, a little higher at the back, where it meets the nape hair; the brown hood lies
# bunched around the shoulders and rises behind the neck to about mouth height, thick behind (side view: its back is
# 0.14 m behind the boot shafts at the chin band). After the head was placed forward, wm4's hood rim lay at 2.19 behind
# the neck and the skin of the neck showed between the hair and the hood (E2 report §5).
COLLAR = {'bottom': 2.02, 'front_top': 2.185, 'back_top': 2.255, 'gap': 0.020, 'flare': 0.012, 'thick': 0.010,
          'rows': 7, 'segs': 28}
HOOD_LIFT = {'z': (1.92, 2.19), 'x': (0.10, 0.27), 'up': 0.050, 'back': -0.015}


def _neck_section(neck, z, band=0.012):
    """centre (x, y) and half widths of the neck at height z (world)"""
    pts = [neck.matrix_world @ v.co for v in neck.data.vertices]
    ring = [p for p in pts if abs(p.z - z) < band]
    while len(ring) < 6:
        band *= 1.6
        ring = [p for p in pts if abs(p.z - z) < band]
    x0, x1 = min(p.x for p in ring), max(p.x for p in ring)
    y0, y1 = min(p.y for p in ring), max(p.y for p in ring)
    return (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2


def build_inner_collar(kit, log):
    import bmesh
    import math
    from sfchar import weights as W
    neck = kit.parts['Neck']['obj']
    c = COLLAR
    bm = bmesh.new()
    rows = []
    for r in range(c['rows']):
        t = r / (c['rows'] - 1)
        row = []
        for i in range(c['segs']):
            a = 2 * math.pi * i / c['segs']                  # 0 = front (-y)
            top = c['front_top'] + (c['back_top'] - c['front_top']) * (1 - math.cos(a)) / 2
            z = c['bottom'] + (top - c['bottom']) * t
            cx, cy, rx, ry = _neck_section(neck, min(z, 2.17))
            g = c['gap'] + c['flare'] * t * t
            row.append(bm.verts.new((cx + (rx + g) * math.sin(a), cy - (ry + g) * math.cos(a), z)))
        rows.append(row)
    for r in range(len(rows) - 1):
        for i in range(c['segs']):
            j = (i + 1) % c['segs']
            bm.faces.new((rows[r][i], rows[r][j], rows[r + 1][j], rows[r + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('InnerCollar')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('InnerCollar', me)
    kit.col.objects.link(ob)
    m = ob.modifiers.new('Solidify', 'SOLIDIFY')
    m.thickness, m.offset, m.use_rim = c['thick'], 1.0, True
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.shade_smooth()
    kit.parts['InnerCollar'] = {'obj': ob, 'mat': 'charcoal', 'rule': W.neck(), 'boost': 1.0}
    # the sheet's collar closes with a leather tab across the front and a small brass buckle on the wearer's left
    tab = _collar_band(kit, neck, 'CollarTab', (-0.95, 0.95), (2.105, 2.135), c['gap'] + c['thick'] + 0.002, 0.005)
    kit.parts['CollarTab'] = {'obj': tab, 'mat': 'brown', 'rule': W.neck(), 'boost': 1.0}
    buckle = _collar_band(kit, neck, 'CollarBuckle', (0.42, 0.72), (2.099, 2.141), c['gap'] + c['thick'] + 0.007, 0.006)
    kit.parts['CollarBuckle'] = {'obj': buckle, 'mat': 'brass', 'rule': W.neck(), 'boost': 1.0}
    log(f'  inner collar: {len(me.polygons)} faces, top {c["front_top"]} (front) .. {c["back_top"]} (back), '
        f'front tab + buckle')


def _collar_band(kit, neck, name, arc, zr, off, thick, segs=10):
    """a band lying on the collar: angles arc (radians, 0 = front), heights zr, off = distance out from the neck"""
    import bmesh
    import math
    bm = bmesh.new()
    rows = []
    for z in zr:
        cx, cy, rx, ry = _neck_section(neck, min(z, 2.17))
        rows.append([bm.verts.new((cx + (rx + off) * math.sin(a), cy - (ry + off) * math.cos(a), z))
                     for a in (arc[0] + (arc[1] - arc[0]) * i / segs for i in range(segs + 1))])
    for i in range(segs):
        bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    kit.col.objects.link(ob)
    m = ob.modifiers.new('Solidify', 'SOLIDIFY')
    m.thickness, m.offset, m.use_rim = thick, 1.0, True
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


def lift_hood(kit, log):
    """wm4's hood behind the neck raised to the sheet's height and thickness: behind the neck's centre, inside
    HOOD_LIFT x, rising from z0 to the rim; the lift is largest at the rim and fades to the sides"""
    m = kit.parts['WM4_Mantle']['obj']
    neck = kit.parts['Neck']['obj']
    _cx, cy, _rx, _ry = _neck_section(neck, 2.10)
    h = HOOD_LIFT
    (z0, z1), (x0, x1) = h['z'], h['x']
    mw, inv = m.matrix_world, m.matrix_world.inverted()
    n = 0
    for v in m.data.vertices:
        p = mw @ v.co
        if p.y <= cy or p.z <= z0:
            continue
        fx = max(0.0, min(1.0, (x1 - abs(p.x)) / (x1 - x0)))
        fz = max(0.0, min(1.0, (p.z - z0) / (z1 - z0)))
        fb = max(0.0, min(1.0, (p.y - cy) / 0.06))
        f = fx * fx * (3 - 2 * fx) * fz * fz * fb
        if f <= 0:
            continue
        p.z += h['up'] * f
        p.y += h['back'] * f
        v.co = inv @ p
        n += 1
    m.data.update()
    log(f'  hood: {n} vertices behind the neck raised (up to +{h["up"]} m, back +{h["back"]} m)')


def post_remap(kit, spec, log):
    for o in _pending.pop('parts'):
        for c in list(o.users_collection):
            c.objects.unlink(o)
        kit.col.objects.link(o)
        kit.parts[o.name] = {'obj': o, 'mat': o['sf_mat'], 'rule': None, 'boost': 1.0}
    log('  wm4 costume regions (faces):', _pending.pop('counts'))
    place_head(kit, log)
    fc = None
    if FACE == 'sheet':
        import sheet_face
        fc = sheet_face.replace(kit, log)
        n = sheet_face.set_blush(_pending['mats']['skin'], fc)
        sheet_face.set_lips(_pending['mats']['skin'])
        log(f'  blush moved onto the sheet face cheeks ({n} spots)')
    lift_hood(kit, log)
    build_inner_collar(kit, log)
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
        # the remeshed locks are a noisy surface: the default smart projection makes nearly every face its own UV
        # island and the GLB splits their vertices (hair alone 530 KB; one angle-based unwrap 206 KB, same mesh)
        # F3: a spherical projection (one island, seam at the back). The angle-based unwrap of the hair, one closed
        # seamless piece, came out at a 60-unit spread at some decimation targets and starved the whole atlas (GLB
        # 4.6 MB); a wide-angle smart projection split too many vertices (3.7 MB)
        kit.parts[hair.name] = {'obj': hair, 'mat': 'hair', 'rule': W.rigid('head'), 'boost': 1.0,
                                'uv_method': os.environ.get('SF_WM5_HAIR_UV', 'sphere'),
                                'uv_angle': float(os.environ.get('SF_WM5_HAIR_UV_ANGLE', '85'))}
    dump = os.environ.get('SF_WM4_HEAD_DUMP') or (fc is not None and os.path.join(
        WM.ROOT, 'art/characters/warrior/rebuild/warrior_wm4_sheet_head.blend'))
    if dump:
        import sheet_face
        sheet_face.dump_head(kit, dump, log)
