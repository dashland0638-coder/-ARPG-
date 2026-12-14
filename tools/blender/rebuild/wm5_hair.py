"""CHARACTER-REBUILD-004-E prototype: white_mesh_5's hair as the swordsman's hair (mesh reuse).

white_mesh_5 (wm5) is one connected surface: hair shells, skull, face, neck and a base (white_mesh_5-parts.json).
Its face is not used (realistic, long; GLB-SELECTION-001) and the face stays on hold (DEC-057/059). What is used is
the shaggy hair: the layered locks, the crown and the ahoge, which sheet 3 draws the same way.

  1 load + fit     as glb_parts.py: height 2.64, centred (landmarks: chin 0.30, nose 0.79, bangs 1.02, hair mass top
                   2.22 in this frame)
  2 cut            the neck and base (below the chin), and the face: the front-facing skin between the chin and the
                   bangs line, inside the face width. What stays is the hair and the skull it grows from.
  3 fit onto head  scaled so wm5's chin -> hair mass top spans the sheet head's (chin 2.212 -> 2.64, DEC-059), then
                   moved so wm5's own nose tip meets our head's nose tip (the hair keeps its place around wm5's own
                   face: at this size and alignment wm5's side outline matches sheet 3's within 2 cm from the crown to
                   the eyes, head-survey.json). The first prototype aligned the bangs on our forehead and then pressed
                   the back hair in (pull_back, x0.25 at the nape) because our head sat 0.10 m too far back; the head
                   is now placed from the sheet (warrior_wm4.place_head) and the back is no longer pressed.
  4 budget         the open locks thickened (SHELL) and voxel-remeshed into closed lock volumes, light smoothing,
                   decimated to HAIR_TRIS
  5 back locks     behind the ears wm5's locks are many small shells sticking out, which the remesh turns into a
                   scale pattern (the first prototype). There they are combed down: laid along the surface in layers
                   that flow down with free tips (back_locks). The bangs, the sides in front of the ears and the
                   crown keep wm5's own locks.
"""
import math
import os
import sys

import bpy
import bmesh  # noqa: E402
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
sys.path.insert(0, os.path.join(HERE, '..', 'external'))
import glb_import_test as G           # noqa: E402

SRC = os.path.join(G.ROOT, 'art', 'characters', 'warrior', 'external', 'originals', 'white_mesh_5.glb')
WM5 = {'chin': 0.30, 'nose': 0.79, 'bangs': 1.02, 'top': 2.22}
SHEET = {'chin': 2.2124, 'top': 2.64}
FACE_HALF_W = 0.42          # wm5 frame: the face is narrower than the hair (hair at the nose 0.52 of the head)
HAIR_TRIS = int(os.environ.get('SF_WM5_HAIR_TRIS', '8500'))
SHELL = float(os.environ.get('SF_WM5_SHELL', '0.016'))     # m, thickness given to the open locks
VOXEL = float(os.environ.get('SF_WM5_VOXEL', '0.008'))
# back locks (step 5), chosen from a sweep of 13 settings (report §11): smoothing alone leaves either the scales or a
# smooth helmet; cut ridges read as a melon; combing the existing locks down keeps wm5's locks and lays them in layers
COMB_BASE, COMB_OUT, COMB_DOWN = 30, 0.5, 1.3
BACK_BLEND = (-0.04, 0.16)     # m behind the hair's centre: the back weight rises from 0 to 1 over this range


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
    ob['wm5_nose'] = (0.0, nose_y, WM5['nose'])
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


def nose_tip(head):
    """our head's nose tip (world): the front-most point of the head's centre column between the eyes and the mouth"""
    hv = [head.matrix_world @ v.co for v in head.data.vertices]
    col = [p for p in hv if abs(p.x) < 0.02 and SHEET['chin'] + 0.06 < p.z < SHEET['chin'] + 0.16]
    tip = min(col, key=lambda p: p.y)
    cx = (min(p.x for p in hv) + max(p.x for p in hv)) / 2
    return cx, tip.y, tip.z


def fit_to_head(ob, head):
    """scale onto the sheet head (chin -> hair-mass top), then move so wm5's nose tip meets ours (y) and the hair is
    centred on our head (x). World coords, Blender z up, -y front."""
    k = (SHEET['top'] - SHEET['chin']) / (WM5['top'] - WM5['chin'])
    me = ob.data
    for v in me.vertices:
        v.co.x, v.co.y, v.co.z = v.co.x * k, v.co.y * k, SHEET['chin'] + (v.co.z - WM5['chin']) * k
    nose_y = ob['wm5_nose'][1] * k
    cx, ty, tz = nose_tip(head)
    dy = ty - nose_y
    for v in me.vertices:
        v.co.y += dy
        v.co.x += cx
    log(f'fit: scale {k:.4f}, wm5 nose tip onto ours (y {ty:+.3f}, z {tz:.3f}): moved {dy:+.3f} m')


# the nape: wm5's nape locks hang lower and further back than sheet 3's (side view, aligned on the nose: +0.07 m at
# the nose band, +0.12 m at the mouth band, head-survey wm5). Below NAPE_Z the source locks behind our skull are
# swung in towards it (their reach behind the skull x NAPE_K at the bottom), before they are thickened, so the
# locks keep their own thickness; the crown and the back above the ears are not touched.
NAPE_Z, NAPE_K = (2.42, 2.30), 0.45


def nape(ob, head):
    hb = max((head.matrix_world @ v.co).y for v in head.data.vertices)
    n = 0
    for v in ob.data.vertices:
        if v.co.y <= hb or v.co.z >= NAPE_Z[0]:
            continue
        t = max(0.0, min(1.0, (NAPE_Z[0] - v.co.z) / (NAPE_Z[0] - NAPE_Z[1])))
        v.co.y = hb + (v.co.y - hb) * (1.0 - (1.0 - NAPE_K) * t * t * (3 - 2 * t))
        n += 1
    ob.data.update()
    log(f'nape: {n} source vertices behind the skull below {NAPE_Z[0]} swung in (x{NAPE_K} at {NAPE_Z[1]})')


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
    _mod(ob, 'SMOOTH', factor=0.5, iterations=8)
    _mod(ob, 'DECIMATE', decimate_type='COLLAPSE', ratio=min(1.0, HAIR_TRIS / (2 * n_vox)))
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.ops.object.shade_smooth()
    log(f'budget: {n} source faces -> voxel {n_vox} quads -> {len(ob.data.polygons)} tris')


def back_locks(ob):
    """step 5, combing: behind the ears wm5's small locks stick straight out of the mass (after the remesh: a scale
    pattern). Each vertex is split into the smooth mass under it (a heavily smoothed copy, COMB_BASE iterations) and
    its lock relief; the relief that points out is laid down along the surface, downward (COMB_DOWN of its length)
    and kept partly standing (COMB_OUT), so the locks lie in layers that flow down with their tips free, as the sheet's
    back. Blended in behind the ears (BACK_BLEND); the bangs, the sides and the crown keep wm5's locks as they are."""
    me = ob.data
    dup = ob.copy()
    dup.data = me.copy()
    bpy.context.scene.collection.objects.link(dup)
    _mod(dup, 'SMOOTH', factor=1.0, iterations=COMB_BASE)
    dup.data.update()
    base = [v.co.copy() for v in dup.data.vertices]
    nrm = [v.normal.copy() for v in dup.data.vertices]
    mesh = dup.data
    bpy.data.objects.remove(dup, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    ys = [v.co.y for v in me.vertices]
    yc = (min(ys) + max(ys)) / 2
    down = Vector((0.0, 0.0, -1.0))
    n_moved = 0
    for v in me.vertices:
        t = max(0.0, min(1.0, (v.co.y - yc - BACK_BLEND[0]) / (BACK_BLEND[1] - BACK_BLEND[0])))
        w = t * t * (3 - 2 * t)
        if w <= 0:
            continue
        b, n = base[v.index], nrm[v.index]
        d = v.co - b
        dn = d.dot(n)
        td = down - n * down.dot(n)
        if td.length < 1e-6:
            continue
        td.normalize()
        out = max(0.0, dn)
        new = b + n * (min(dn, 0.0) + out * COMB_OUT) + td * (out * COMB_DOWN) + (d - n * dn) * 0.5
        v.co = v.co.lerp(new, w)
        n_moved += 1
    me.update()
    _mod(ob, 'CORRECTIVE_SMOOTH', factor=0.5, iterations=2, smooth_type='SIMPLE', use_only_smooth=True)
    log(f'back locks: {n_moved} vertices combed down behind the ears')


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


def prepare(head):
    ob = load()
    cut(ob)
    fit_to_head(ob, head)
    nape(ob, head)
    budget(ob)
    back_locks(ob)
    settle(ob)
    return ob
