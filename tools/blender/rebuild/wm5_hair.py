"""CHARACTER-REBUILD-004-E prototype: white_mesh_5's hair as the swordsman's hair (mesh reuse).

white_mesh_5 (wm5) is one connected surface: hair shells, skull, face, neck and a base (white_mesh_5-parts.json).
Its face is not used (realistic, long; GLB-SELECTION-001) and the face stays on hold (DEC-057/059). What is used is
the shaggy hair: the layered locks, the crown and the ahoge, which sheet 3 draws the same way.

  1 load + fit     as glb_parts.py: height 2.64, centred (landmarks: chin 0.30, nose 0.79, bangs 1.02, hair mass top
                   2.22 in this frame)
  2 cut            the neck and base (below the chin), and the face: the front-facing skin between the chin and the
                   bangs line, inside the face width. What stays is the hair and the skull it grows from.
  3 fit onto head  scaled so wm5's chin -> hair mass top spans the sheet head's (chin 2.212 -> 2.64, DEC-059), then
                   moved so wm5's forehead front at the bangs line sits HAIR_STANDOFF in front of our head's forehead
  4 budget         the open locks thickened (SHELL) and voxel-remeshed into closed lock volumes, decimated to HAIR_TRIS
"""
import math
import os
import sys

import bpy
import bmesh  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
sys.path.insert(0, os.path.join(HERE, '..', 'external'))
import glb_import_test as G           # noqa: E402

SRC = os.path.join(G.ROOT, 'art', 'characters', 'warrior', 'external', 'originals', 'white_mesh_5.glb')
WM5 = {'chin': 0.30, 'nose': 0.79, 'bangs': 1.02, 'top': 2.22}
SHEET = {'chin': 2.2124, 'top': 2.64}
FACE_HALF_W = 0.42          # wm5 frame: the face is narrower than the hair (hair at the nose 0.52 of the head)
HAIR_STANDOFF = 0.012       # m, in front of our forehead
HAIR_TRIS = int(os.environ.get('SF_WM5_HAIR_TRIS', '4000'))
SHELL = float(os.environ.get('SF_WM5_SHELL', '0.008'))     # m, thickness given to the open locks
VOXEL = float(os.environ.get('SF_WM5_VOXEL', '0.006'))


def log(*a):
    print('[wm5_hair]', *a, flush=True)


def load():
    before = set(bpy.data.objects)
    root, meshes = G.import_glb(SRC, 'wm5')
    G.fit(root, meshes)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in list(bpy.data.objects):
        if o not in before and o is not ob:
            bpy.data.objects.remove(o, do_unlink=True)
    ob.name = ob.data.name = 'WM5_Hair'
    return ob


def cut(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    ys = [v.co.y for v in bm.verts if WM5['nose'] - 0.02 < v.co.z < WM5['nose'] + 0.02 and abs(v.co.x) < 0.05]
    nose_y = min(ys)
    drop = []
    for f in bm.faces:
        c, n = f.calc_center_median(), f.normal
        if c.z < WM5['chin'] + 0.03:
            drop.append(f)                       # neck, base
        elif c.z < WM5['bangs'] and abs(c.x) < FACE_HALF_W and n.y < -0.25 and c.y < nose_y + 0.45:
            drop.append(f)                       # the face (front-facing skin in front of the ears)
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()
    log(f'cut: {len(drop)} face / neck faces dropped, {len(ob.data.polygons)} left')


def fit_to_head(ob, head):
    """scale + place onto our head object (world coords, Blender z up, -y front)"""
    k = (SHEET['top'] - SHEET['chin']) / (WM5['top'] - WM5['chin'])
    me = ob.data
    for v in me.vertices:
        v.co.x, v.co.y, v.co.z = v.co.x * k, v.co.y * k, SHEET['chin'] + (v.co.z - WM5['chin']) * k
    bz = SHEET['chin'] + (WM5['bangs'] - WM5['chin']) * k
    hv = [head.matrix_world @ v.co for v in head.data.vertices]
    head_front = min(p.y for p in hv if abs(p.z - bz) < 0.01 and abs(p.x) < 0.03)
    hair_front = min(v.co.y for v in me.vertices if abs(v.co.z - bz) < 0.01 and abs(v.co.x) < 0.03)
    head_cx = (min(p.x for p in hv) + max(p.x for p in hv)) / 2
    dy = head_front - HAIR_STANDOFF - hair_front
    for v in me.vertices:
        v.co.y += dy
        v.co.x += head_cx
    log(f'fit: scale {k:.4f}, forehead line z {bz:.3f}, moved {dy:+.3f} m back')


def _mod(ob, kind, **kw):
    m = ob.modifiers.new(kind.title(), kind)
    for k, v in kw.items():
        setattr(m, k, v)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=m.name)


def budget(ob):
    """The source locks are crumpled open shells (shards when decimated: the first trial). They are thickened,
    remeshed into closed lock volumes (VOXEL), smoothed, and decimated to HAIR_TRIS."""
    n = len(ob.data.polygons)
    _mod(ob, 'SOLIDIFY', thickness=SHELL, offset=0.0, use_rim=True)
    _mod(ob, 'REMESH', mode='VOXEL', voxel_size=VOXEL, adaptivity=0.0)
    n_vox = len(ob.data.polygons)
    _mod(ob, 'CORRECTIVE_SMOOTH', factor=0.5, iterations=4, smooth_type='SIMPLE', use_only_smooth=True)
    _mod(ob, 'DECIMATE', decimate_type='COLLAPSE', ratio=min(1.0, HAIR_TRIS / (2 * n_vox)))
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.ops.object.shade_smooth()
    log(f'budget: {n} source faces -> voxel {n_vox} quads -> {len(ob.data.polygons)} tris')


AHOGE_TOP = 2.693      # sheet-body.json: the ahoge's top (the hair mass top is 2.64)


def mass_top(ob, row=0.005):
    """the hair-mass top as glb_parts.py reads it: the highest row whose width is over half the widest row"""
    rows = {}
    for v in ob.data.vertices:
        r = int(v.co.z / row)
        lo, hi = rows.get(r, (9.0, -9.0))
        rows[r] = (min(lo, v.co.x), max(hi, v.co.x))
    widths = {r: hi - lo for r, (lo, hi) in rows.items()}
    wmax = max(widths.values())
    return max(r for r, w in widths.items() if w > wmax / 2) * row + row / 2


def settle(ob):
    """after the remesh: the hair-mass top onto the sheet's 2.64 (scaled about the chin), the ahoge above it
    compressed to the sheet's ahoge top"""
    top = mass_top(ob)
    k = (SHEET['top'] - SHEET['chin']) / (top - SHEET['chin'])
    for v in ob.data.vertices:
        v.co.z = SHEET['chin'] + (v.co.z - SHEET['chin']) * k
    zmax = max(v.co.z for v in ob.data.vertices)
    ka = (AHOGE_TOP - SHEET['top']) / (zmax - SHEET['top']) if zmax > AHOGE_TOP else 1.0
    for v in ob.data.vertices:
        if v.co.z > SHEET['top']:
            v.co.z = SHEET['top'] + (v.co.z - SHEET['top']) * ka
    log(f'settle: mass top {top:.3f} -> {SHEET["top"]} (x{k:.3f} about the chin), ahoge {zmax:.3f} -> '
        f'{max(v.co.z for v in ob.data.vertices):.3f}')


# side view: the wm5 hair reaches 0.13 m (crown) to 0.19 m (nape) further back than sheet 3's (side overlay of the
# first 004-E prototype; the front matches). The hair behind our head's back is drawn in by BACK_CUT at the crown,
# eased to NAPE_CUT at the nape, never inside the head (BACK_MIN behind it).
BACK_CUT, NAPE_CUT, BACK_MIN = 0.13, 0.19, 0.015


def pull_back(ob, head):
    hv = [head.matrix_world @ v.co for v in head.data.vertices]
    hb = max(p.y for p in hv)                       # our head's back (Blender +y = back)
    me = ob.data
    thick = max(v.co.y for v in me.vertices) - hb
    for v in me.vertices:
        d = v.co.y - hb
        if d <= 0:
            continue
        t = min(1.0, max(0.0, (SHEET['top'] - v.co.z) / (SHEET['top'] - SHEET['chin'])))
        cut = BACK_CUT + (NAPE_CUT - BACK_CUT) * t
        k = max(BACK_MIN, thick - cut) / thick
        v.co.y = hb + d * k
    log(f'pull back: hair {thick:.3f} m behind the head -> x{max(BACK_MIN, thick - BACK_CUT) / thick:.2f} '
        f'(crown) .. x{max(BACK_MIN, thick - NAPE_CUT) / thick:.2f} (nape)')


def prepare(head):
    ob = load()
    cut(ob)
    fit_to_head(ob, head)
    budget(ob)
    pull_back(ob, head)
    settle(ob)
    return ob
