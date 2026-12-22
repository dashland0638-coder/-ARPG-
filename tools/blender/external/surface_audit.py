"""CHARACTER-GLB-IMPORT-TEST-002: why do the trial GLBs look speckled in the game?

Audits every mesh of each GLB (shipping model as the baseline):
  normals      split-normal smoothness, normals that disagree with the face, inward-facing faces (odd-hit ray test:
               only meaningful on closed meshes; open cloth shells like the shipping model score high by design)
  topology     non-manifold, boundary, duplicate faces, internal faces, self-intersections, slivers
  surface      dihedral-angle noise (fraction of edges folded > 60 deg), fold density per m^2
  attributes   UV layers, zero-area UV faces, UV texel spread, vertex colours, materials
  transforms   object matrix (scale, determinant)
  area_by_z    surface area per 0.5 m height band, keyed by the band centre (0 = -0.25..0.25 m, 0.5 = 0.25..0.75 m, ...),
               by face centre: shows where a LOD lost its surface
  outline      the game draws a dark inverted-hull outline from a lighter LOD (skinnedOutline, width 0.015,
               pushed 0.06 m along the view ray). Offline estimate only: share of shell points outside the
               shown LOD, and of those, beyond 0.03 m (half the push). It does not model the view direction, so the
               in-game toggle test (trial-surface-diag.mjs) is the real check.

Usage: python surface_audit.py OUT.json <glb...>     (bpy as a module, read-only: writes OUT.json only)
"""
import json
import math
import os
import sys

import bpy  # noqa: I001  (bpy first: it registers bmesh/mathutils)
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import glb_import_test as G  # noqa: E402  (import_glb, guard)

OUTLINE_WIDTH = 0.015          # src/legacy/parts/05-rendering-rig.js PLAYER_OUTLINE_WIDTH.normal
OUTLINE_PUSH = 0.03 * 2        # PLAYER_OUTLINE_PUSH * 2 (20-character-costume.js)


def mesh_bm(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.transform(ob.matrix_world)
    bm.normal_update()
    bm.faces.ensure_lookup_table()
    bm.verts.ensure_lookup_table()
    return bm


def audit_mesh(ob):
    me = ob.data
    bm = mesh_bm(ob)
    faces = bm.faces
    n = len(faces)
    area = sum(f.calc_area() for f in faces)
    # ---- topology
    nonman = sum(1 for e in bm.edges if not e.is_manifold and not e.is_boundary)
    boundary = sum(1 for e in bm.edges if e.is_boundary)
    keyset = {}
    dup = 0
    for f in faces:
        k = tuple(sorted(v.index for v in f.verts))
        dup += k in keyset
        keyset[k] = 1
    # coincident vertices (same position, different index): seams split for UVs/normals are fine; count anyway
    pos = {}
    for v in bm.verts:
        pos.setdefault(tuple(round(c, 5) for c in v.co), 0)
        pos[tuple(round(c, 5) for c in v.co)] += 1
    coincident = sum(c - 1 for c in pos.values() if c > 1)
    bvh = BVHTree.FromBMesh(bm)
    selfx = len(bvh.overlap(bvh))
    # slivers: aspect = longest edge^2 / (2*area) ; > 10 is a needle
    slivers = 0
    for f in faces:
        a = f.calc_area()
        L = max(e.calc_length() for e in f.edges)
        if a < 1e-12 or L * L / (2 * a) > 10:
            slivers += 1
    # ---- surface noise: dihedral angle between neighbouring faces
    folds = 0
    angs = []
    for e in bm.edges:
        if len(e.link_faces) == 2:
            a = e.link_faces[0].normal.angle(e.link_faces[1].normal, 0.0)
            angs.append(a)
            folds += a > math.radians(60)
    angs.sort()
    med = math.degrees(angs[len(angs) // 2]) if angs else 0
    p90 = math.degrees(angs[int(len(angs) * 0.9)]) if angs else 0
    # ---- inward faces: ray from the face centre along its normal; an odd number of hits = facing inward
    inward = 0
    step = max(1, n // 4000)
    tested = 0
    for f in list(faces)[::step]:
        o = f.calc_center_median() + f.normal * 1e-4
        hits = 0
        p = o
        for _ in range(16):
            loc, nrm, idx, d = bvh.ray_cast(p, f.normal)
            if loc is None:
                break
            hits += 1
            p = loc + f.normal * 1e-4
        inward += hits % 2
        tested += 1
    # internal faces: a face whose both sides are covered (ray hits along +n and -n) and that is inward from both
    # (approximated by the inward test above; reported separately as "inward")
    # ---- normals (split normals as exported)
    me.calc_loop_triangles() if hasattr(me, 'calc_loop_triangles') else None
    try:
        lnorm = [l.normal.copy() for l in me.loops]
    except Exception:
        lnorm = []
    disagree = 0
    sharp_split = 0
    if lnorm:
        for poly in me.polygons:
            fn = poly.normal
            for li in poly.loop_indices:
                if lnorm[li].dot(fn) < 0:
                    disagree += 1
        # vertices whose loops carry different normals (hard edges)
        per_v = {}
        for l in me.loops:
            per_v.setdefault(l.vertex_index, []).append(lnorm[l.index])
        for vs in per_v.values():
            if any(vs[0].angle(x, 0) > math.radians(1) for x in vs[1:]):
                sharp_split += 1
    flat_polys = sum(1 for p in me.polygons if not p.use_smooth)
    # ---- attributes
    uv = me.uv_layers.active
    uv_zero = 0
    uv_spread = None
    if uv:
        us = [d.uv.copy() for d in uv.data]
        for poly in me.polygons:
            li = list(poly.loop_indices)
            if len(li) >= 3:
                a, b, c = us[li[0]], us[li[1]], us[li[2]]
                if abs((b - a).x * (c - a).y - (b - a).y * (c - a).x) < 1e-9:
                    uv_zero += 1
        xs = [u.x for u in us]
        ys = [u.y for u in us]
        uv_spread = [round(min(xs), 3), round(max(xs), 3), round(min(ys), 3), round(max(ys), 3)]
    mw = ob.matrix_world
    sc = mw.to_scale()
    abz = {}
    for f in faces:
        k = round(f.calc_center_median().z * 2) / 2
        abz[k] = abz.get(k, 0.0) + f.calc_area()
    res = {
        'tris': sum(len(p.vertices) - 2 for p in me.polygons),
        'verts': len(me.vertices),
        'area_m2': round(area, 3),
        'non_manifold_edges': nonman, 'boundary_edges': boundary, 'duplicate_faces': dup,
        'coincident_verts': coincident, 'self_intersect_pairs': selfx,
        'slivers': slivers, 'sliver_pct': round(100 * slivers / max(1, n), 2),
        'dihedral_median_deg': round(med, 1), 'dihedral_p90_deg': round(p90, 1),
        'folds_gt60': folds, 'folds_per_m2': round(folds / max(area, 1e-9), 1),
        'inward_pct': round(100 * inward / max(1, tested), 2),
        'flat_shaded_polys': flat_polys, 'loop_normals_against_face': disagree, 'hard_edge_verts': sharp_split,
        'uv_layers': [u.name for u in me.uv_layers], 'uv_zero_area_faces': uv_zero, 'uv_spread': uv_spread,
        'vertex_colors': [a.name for a in me.color_attributes] if hasattr(me, 'color_attributes') else [],
        'materials': [m.name if m else None for m in me.materials],
        'area_by_z_m2': {str(k): round(v, 3) for k, v in sorted(abz.items())},
        'scale': [round(s, 4) for s in sc], 'det': round(mw.to_3x3().determinant(), 4),
    }
    bm.free()
    return res


def outline_pokethrough(shell_ob, shown_ob):
    """Share of the outline shell (shell mesh pushed out by OUTLINE_WIDTH along its normals) that lies outside
    the mesh shown at game distance by more than the view push can hide (rough: push is along the view ray,
    so only the part of it along the normal hides the shell; use half of the push as the typical cover)."""
    sb = mesh_bm(shell_ob)
    tb = mesh_bm(shown_ob)
    tv = BVHTree.FromBMesh(tb)
    out_any = out_hidden_fail = 0
    dists = []
    for v in sb.verts:
        p = v.co + v.normal * OUTLINE_WIDTH
        loc, nrm, idx, d = tv.find_nearest(p)
        if loc is None:
            continue
        s = (p - loc).dot(nrm)        # > 0: shell point outside the shown surface
        if s > 0:
            out_any += 1
            dists.append(s)
            if s > OUTLINE_PUSH * 0.5:
                out_hidden_fail += 1
    nv = max(1, len(sb.verts))
    dists.sort()
    r = {'shell_verts': len(sb.verts),
         'shell_outside_pct': round(100 * out_any / nv, 2),
         'shell_outside_beyond_push_pct': round(100 * out_hidden_fail / nv, 2),
         'outside_p90_mm': round(1000 * dists[int(len(dists) * 0.9)], 1) if dists else 0}
    sb.free()
    tb.free()
    return r


def find(objs, suffix):
    for o in objs:
        if o.type == 'MESH' and o.name.endswith(suffix):
            return o
    return None


def audit(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _root, meshes = G.import_glb(path, os.path.basename(path))
    out = {'file': os.path.relpath(path, G.ROOT), 'bytes': os.path.getsize(path), 'meshes': {}}
    for o in meshes:
        out['meshes'][o.name] = audit_mesh(o)
    body = next((o for o in meshes if o.find_armature() and not o.name.endswith(('_LOD1', '_LOD2'))), None)
    lod1 = find(meshes, '_LOD1')
    lod2 = find(meshes, '_LOD2')
    if lod1 and lod2:
        out['outline_far_LOD2_over_LOD1'] = outline_pokethrough(lod2, lod1)
        out['outline_near_LOD1_over_LOD0'] = outline_pokethrough(lod1, body) if body else None
    return out


def main(argv):
    out_json = G.guard(os.path.abspath(argv[0]))
    res = {}
    for p in argv[1:]:
        res[os.path.basename(p)] = audit(os.path.abspath(p))
        print('[audit]', os.path.basename(p), flush=True)
    with open(out_json, 'w') as f:
        json.dump(res, f, indent=1, ensure_ascii=False)
    print('[audit] wrote', out_json)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
