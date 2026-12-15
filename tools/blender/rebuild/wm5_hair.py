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
HAIR_TRIS = int(os.environ.get('SF_WM5_HAIR_TRIS', '6400'))   # Phase A round 2: 6900 -> 6400 (file budget after the sideburn strands)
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


# CHARACTER-REBUILD-005 Phase A: the side hair. wm5's side locks fall as one continuous sheet in front of the ears
# down to the jaw, wider than the face (on the iPhone: "a hood"; at the cheek band the hair stood 0.06-0.07 m
# outside the face outline and 0.10 m in front of the ear). Below the eyes and in front of the ears the source
# faces are dropped, except a sideburn strand just in front of each ear (SB_DEPTH deep, down to SB_BOTTOM), which
# is pulled in onto the face outline (at most SB_OUT outside it). The bangs, the temples above the eyes, the hair
# behind the ears and the face are not touched. Sheet 4's side view shows the ear: the hair over the ear (below its
# top less ear_cover, from the ear's front to ear_back behind it) is dropped the same way.
SB = {'top': 2.355,            # m, below this (the bottom of the eyes) the cheek band starts
      'blend': 0.025,          # m, above top: the side locks are eased in towards the outline over this band
      'bottom': 2.285,         # m, the sideburn's tip (about the ear lobe; the sheet's sideburn ends there)
      'depth': 0.042,          # m, the sideburn strand's depth in front of the ear
      'out': 0.014,            # m, the sideburn's reach outside the face outline
      'bang_x': 0.55,          # of the face half width: hair nearer the centre (bang tips) is left alone
      'ear_cover': 0.012,      # m, the hair may cover the ear's top this much (sheet side view: the ear shows)
      'ear_back': 0.012,       # m, behind the ear's back edge the hair (nape mass) is kept
      'edge': 0.008,           # m, the cut band is divided to this edge length (carries the saw-tooth)
      'saw_period': 0.026,     # m, lock-tip spacing along the cut
      'saw_amp': 0.022,        # m, lock-tip length below the cut
      'cut_rise': 0.25}        # the cut rises this much per m towards the face (temple hair longer near the ear)


def _face_half_width(head):
    pts = [head.matrix_world @ v.co for v in head.data.vertices]
    rows = {}
    for p in pts:
        k = round(p.z / 0.005)
        rows[k] = max(rows.get(k, 0.0), abs(p.x))

    def hw(z):
        k = round(z / 0.005)
        for d in (0, 1, -1, 2, -2):
            if k + d in rows:
                return rows[k + d]
        return max(rows.values())
    return hw


def _saw(u, period, amp):
    """a triangle wave 0..amp (pointed lock tips along the cut)"""
    f = (u / period) % 1.0
    return amp * (1.0 - abs(2.0 * f - 1.0))


def sideburns(ob, head):
    """The side hair in front of the ear is cut away below the eyes (the sheet shows the cheek and ear), and the
    sideburn is rebuilt as real strands (sideburn_strands, after the remesh). Phase A round 2: the cut is made on a
    finely divided band and follows a saw-tooth edge, so the side hair ends in pointed lock tips instead of a level
    cut and stair-stepped chips (review round 1)."""
    import bmesh
    ears = [o for o in bpy.data.objects if o.name in ('EarL', 'EarR')]
    ev = [o.matrix_world @ v.co for o in ears for v in o.data.vertices]
    ear_front = min(p.y for p in ev) if ev else -0.037
    ear_back = (max(p.y for p in ev) if ev else 0.017) + SB['ear_back']
    ear_top = (max(p.z for p in ev) if ev else 2.397) - SB['ear_cover']
    hw = _face_half_width(head)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    from mathutils import Vector
    for co, no in (((0, ear_front, 0), (0, 1, 0)), ((0, 0, ear_top), (0, 0, 1)), ((0, ear_back, 0), (0, 1, 0))):
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=Vector(co), plane_no=Vector(no), dist=1e-6)

    def in_band(f):
        c = f.calc_center_median()
        return (abs(c.x) >= SB['bang_x'] * hw(c.z) and c.y < ear_back
                and c.z < SB['top'] + SB['saw_amp'] + 0.02)
    # divide the band's faces until their edges are short enough to carry the saw-tooth edge
    for _ in range(6):
        edges = {e for f in bm.faces if in_band(f) for e in f.edges if e.calc_length() > SB['edge']}
        if not edges:
            break
        bmesh.ops.subdivide_edges(bm, edges=list(edges), cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    drop = []
    for f in bm.faces:
        c = f.calc_center_median()
        if abs(c.x) < SB['bang_x'] * hw(c.z):
            continue
        if ear_front <= c.y < ear_back and c.z < ear_top:
            drop.append(f)                      # over the ear
            continue
        if c.y >= ear_front:
            continue
        # the cut rises towards the face (the temple hair stays longer near the ear) and is saw-toothed
        edge_z = SB['top'] + (ear_front - c.y) * SB['cut_rise'] + _saw(c.y - ear_front, SB['saw_period'], SB['saw_amp'])
        if c.z < edge_z - SB['saw_amp']:
            drop.append(f)
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()
    ob['sb_zone'] = (ear_front, SB['top'] - SB['saw_amp'])
    ob['sb_ear'] = (ear_front, ear_top)
    log(f'sideburns: {len(drop)} cheek / ear faces dropped (ear y {ear_front:.3f}..{ear_back:.3f}, top {ear_top:.3f})')


def _strand(name, path, width, thick, side_x):
    """one lock: a lens-shaped section swept along path (points in Blender world), tapering to a point.
    width(s) is across the lock in the side plane, thick(s) towards the outside (x)."""
    import bmesh
    from mathutils import Vector
    bm = bmesh.new()
    rings, n = [], len(path)
    for i, p in enumerate(path):
        s = i / (n - 1)
        a = Vector(path[min(i + 1, n - 1)]) - Vector(path[max(i - 1, 0)])
        a.x = 0.0
        a.normalize()
        across = Vector((0.0, -a.z, a.y))           # perpendicular to the lock in the side (y, z) plane
        w, t = width(s), thick(s)
        if i == n - 1:
            rings.append([bm.verts.new(Vector(p))])
            continue
        ring = []
        for k in range(6):                          # lens: two arcs meeting at the lock's edges
            ang = k / 6 * 6.283185307
            import math
            q = Vector(p) + across * (0.5 * w * math.cos(ang)) + Vector((side_x * 0.5 * t * math.sin(ang), 0, 0))
            ring.append(bm.verts.new(q))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(6):
            if len(b) == 1:
                bm.faces.new((a[k], a[(k + 1) % 6], b[0]))
            else:
                bm.faces.new((a[k], a[(k + 1) % 6], b[(k + 1) % 6], b[k]))
    bm.faces.new(list(reversed(rings[0])))
    me = bpy.data.meshes.new(name)
    for f in bm.faces:
        f.smooth = True                             # smooth shaded like the hair (flat faces split every GLB vertex)
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def sideburn_strands(ob, head):
    """after the remesh and settle: the sideburn as real locks in front of each ear (sheet 4 side view: pointed
    locks falling in front of the ear to about the lobe, following the cheek outline). One main lock and one
    smaller lock behind it per side, joined into the hair."""
    import math
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    ear_front, ear_top = ob.get('sb_ear', (-0.037, 2.385))
    hw = _face_half_width(head)
    tree = BVHTree.FromPolygons([v.co.copy() for v in head.data.vertices], [list(f.vertices) for f in head.data.polygons])
    mw = head.matrix_world

    def surf_x(side, y, z):
        # the head's outer surface at (y, z) on this side (ray from outside towards the centre)
        o = mw.inverted() @ Vector((side * 0.5, y, z))
        d = (mw.inverted().to_3x3() @ Vector((-side, 0.0, 0.0))).normalized()
        hit = tree.ray_cast(o, d)
        return abs((mw @ hit[0]).x) if hit[0] is not None else hw(z)
    parts = []
    for side in (-1.0, 1.0):
        for key, (z0, z1, y0, y1, w0, t0, dx) in (
                ('main', (SB['top'] + 0.045, SB['bottom'], ear_front - 0.006, ear_front - 0.030, 0.036, 0.011, 0.012)),
                ('back', (SB['top'] + 0.020, SB['bottom'] + 0.030, ear_front + 0.004, ear_front - 0.010, 0.022, 0.009, 0.010))):
            path = []
            for i in range(11):
                s = i / 10
                z = z0 + (z1 - z0) * s
                y = y0 + (y1 - y0) * (s ** 1.6)                 # falls straight, then curls forward at the tip
                # follows the cheek outline (the surface under the lock, sampled across its width), closing in at the tip
                sx = max(surf_x(side, y + dy, z) for dy in (-0.018, -0.009, 0.0, 0.009, 0.018))
                x = side * (sx + dx * (1.0 - 0.45 * s))
                path.append((x, y, z))
            o = _strand(f'Sideburn_{key}_{"L" if side < 0 else "R"}', path,
                        lambda s, w0=w0: w0 * (1.0 - s) ** 0.85 + 0.002,
                        lambda s, t0=t0: t0 * (1.0 - 0.6 * s), side)
            parts.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.join()
    log(f'sideburn strands: {len(parts)} locks joined ({sum(1 for _ in ob.data.polygons)} hair faces)')


def cheek_islands(ob):
    """after the remesh: pieces of hair lying wholly in the cheek band in front of the ears, cut off from the hair
    mass (left by the cut, a few cm each), are dropped; the sideburn strand stays joined to the mass above"""
    import bmesh
    ear_front, top = ob.get('sb_zone', (-0.037, SB['top']))
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    seen, drop, n = set(), [], 0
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
        if max(p.co.z for p in comp) < top + 0.01 and min(p.co.y for p in comp) < ear_front:
            drop += comp
            n += 1
    bmesh.ops.delete(bm, geom=drop, context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()
    log(f'cheek islands: {n} pieces ({len(drop)} vertices) dropped')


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
    sideburns(ob, head)
    budget(ob)
    cheek_islands(ob)
    settle(ob)
    sideburn_strands(ob, head)
    return ob
