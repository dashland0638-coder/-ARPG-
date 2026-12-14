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
  4 nape           only the nape locks, longer than the sheet's, are swung in towards the skull (nape())
  5 budget         the open locks thickened (SHELL) and voxel-remeshed (VOXEL) into closed lock volumes, one light
                   smoothing pass, decimated to HAIR_TRIS. The locks stay apart; the back is still many small locks
                   (the sheet draws fewer, larger ones: Stage 4)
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
# chosen from a sweep of 16 settings (E2 report §7): a finer voxel and almost no smoothing keep wm5's locks apart;
# coarser voxels, smoothing or combing the back locks down (E2 Round 1) merge them into a smooth helmet
HAIR_TRIS = int(os.environ.get('SF_WM5_HAIR_TRIS', '7000'))
SHELL = float(os.environ.get('SF_WM5_SHELL', '0.012'))     # m, thickness given to the open locks
VOXEL = float(os.environ.get('SF_WM5_VOXEL', '0.005'))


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
    _mod(ob, 'SMOOTH', factor=0.3, iterations=1)          # takes the voxel stair-steps off, not the locks
    _mod(ob, 'DECIMATE', decimate_type='COLLAPSE', ratio=min(1.0, HAIR_TRIS / (2 * n_vox)))
    # the collapse can leave a few edges shared by more than two faces (G4 non-manifold): they are removed
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='VERT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.mesh.select_non_manifold(extend=False, use_wire=True, use_boundary=False, use_multi_face=True,
                                     use_non_contiguous=True, use_verts=True)
    bpy.ops.mesh.delete(type='VERT')
    bpy.ops.object.mode_set(mode='OBJECT')
    # that deletion leaves stray single triangles (one floated in front of the nose): detached pieces of fewer
    # than FRAG_VERTS vertices are dropped (no lock is that small; the locks themselves are unchanged)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    seen, drop = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        comp, stack = [], [v]
        seen.add(v)
        while stack:
            x = stack.pop()
            comp.append(x)
            for e in x.link_edges:
                w = e.other_vert(x)
                if w not in seen:
                    seen.add(w)
                    stack.append(w)
        if len(comp) < FRAG_VERTS:
            drop += comp
    bmesh.ops.delete(bm, geom=drop, context='VERTS')
    # the decimation can leave an edge shared by more than two faces (a fold pinched onto itself): keep the two
    # largest faces on such an edge, drop the rest (a non-manifold edge fails the mesh gate)
    # coincident vertices (the glTF exporter would merge them into such an edge) are welded first
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    # and the decimation's leftover quads are triangulated here (a quad whose diagonal is also another face's
    # edge became a 4-face edge when the exporter triangulated it)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    extra = set()
    for e in bm.edges:
        if len(e.link_faces) > 2:
            extra.update(sorted(e.link_faces, key=lambda f: f.calc_area())[:-2])
    bmesh.ops.delete(bm, geom=list(extra), context='FACES')
    log(f'budget: {len(extra)} faces off non-manifold edges dropped')
    bm.to_mesh(ob.data)
    bm.free()
    bpy.ops.object.shade_smooth()
    log(f'budget: {len(drop)} stray fragment vertices dropped')
    log(f'budget: {n} source faces -> voxel {n_vox} quads -> {len(ob.data.polygons)} tris')


FRAG_VERTS = 12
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
    settle(ob)
    return ob
