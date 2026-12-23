"""CHARACTER-REBUILD-006: the hybrid face (model C).

Base: the production swordsman's head (the code-built legacy head on main, dumped by tools/pipeline/dump-legacy-head.mjs
to art/characters/warrior/hybrid/legacy_head_*.json). Its loft (28 rings x 34 points, ring 0 point 0 = the front) keeps
its size, skull, contour and the plate eyes / mouth line that make the character.
Taken from model B (the rebuilt face, tools/blender/rebuild/sheet_face.py): only the facial relief, i.e. how far B's
face stands out of its own face plane -- the centre-line profile (glabella, nose root, bridge, tip, columella, philtrum,
lips, mentolabial fold, chin pad), the nose wings / alar crease / nostrils, the cheek and lower-cheek fullness, the lip
corners and the lip parting. B's skull, contour, eyes, skin and hair are not used.

Steps
  1. resample the legacy loft with interpolating Catmull-Rom splines (the surface still passes through every legacy
     vertex): more points only over the face (nose, mouth, cheeks, chin), the rest of the head unchanged
  2. map each face vertex to B's sheet coordinates by landmarks (eye top / centre / bottom, mouth, chin -> B's rows;
     x by the mouth width) and push it forward by B's relief, scaled by DEPTH (the legacy head is a chibi head: the
     relief is kept smaller than B's in proportion)
  3. keep the plate eyes' area as it is (the relief fades to 0 under the eye plates, so the eyes sit as before)
  4. write a three-frame mesh (head-local, same origin as the legacy head) and the landmarks (eye plate z, mouth line)
     to art/characters/warrior/hybrid/warrior_hybrid_head.glb (+ .blend master, + .json report)

Run: blender-python tools/blender/rebuild/hybrid_face.py [--depth 0.8] [--out DIR]
"""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..'))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))

import bpy  # noqa: E402,F401  (bmesh, used by sheet_face, loads with bpy)
import sheet_face as SF   # noqa: E402  (B's tables: the relief is read from there, not copied)

SRC = os.path.join(ROOT, 'art/characters/warrior/hybrid/legacy_head_main-449e967.json')
OUT = os.path.join(ROOT, 'art/characters/warrior/hybrid')


def arg(name, default):
    if name in sys.argv:
        return type(default)(sys.argv[sys.argv.index(name) + 1])
    return default


DEPTH = arg('--depth', 1.0)      # relief depth relative to B (in B's px mapped by the x scale)
OUT = arg('--out', OUT)
# CHARACTER-REBUILD-007: '--variant texture' = model D. The eyes, brows and mouth are a UV texture on the face
# (src/render/face-texture.js), not plates: the mouth area stays smooth (no lip parting / lip-corner dents, which
# would not follow the texture mouth's changing shapes), the cheeks are lower and flatter (they must not stand in
# front of the eyes and mouth), and the head gets a front planar UV over FACE_UV_REGION.
VARIANT = arg('--variant', 'plates')
# head-local box (m) mapped to UV 0..1 (u = x, v = y); also in src/core/face-texture-spec.js (a unit test compares)
FACE_UV_REGION = {'x0': -0.17, 'x1': 0.17, 'y0': -0.155, 'y1': 0.135}
# CHARACTER-REBUILD-008: which polygons read the face texture (the rest read SKIN_UV, a skin-only corner of the texture)
FRONT_NZ = 0.25
FRONT_Z = 0.0
SKIN_UV = (0.01, 0.01)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- the legacy head
def load_legacy():
    d = json.load(open(SRC))
    P = np.array(d['head']['pos'], float).reshape(28, 34, 3)
    eyes = [np.array(e['centre']) for e in d['eyes']]
    return d, P, eyes


def catmull(p0, p1, p2, p3, t):
    t2, t3 = t * t, t * t * t
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)


def resample(R, zones=((35.0, 2), (62.0, 2)), rows_k=(((-0.135, 0.005), 2), ((-0.215, 0.085), 1))):
    """R: rings x points x 3 (ring y constant). Returns the dense grid (rings' x points' x 3), periodic in points.
    The new points are only where the face needs them: around, 2 per segment within 62 deg of the front; up, 2 per
    ring gap over the nose and mouth. (3 / 3 gave 7,840 tris with no visible gain over 4,256.)"""
    nr, npnt = R.shape[:2]
    ang = np.degrees(np.arctan2(R[nr // 2, :, 0], R[nr // 2, :, 2]))
    cols = []
    for i in range(npnt):
        j = (i + 1) % npnt
        a = max(abs(ang[i]), abs(ang[j]))
        k = next((k for lim, k in zones if a <= lim), 1)
        cols += [(i, t / k) for t in range(k)]
    rows = []
    for r in range(nr - 1):
        y0, y1 = R[r, 0, 1], R[r + 1, 0, 1]
        k = next((k for (lo, hi), k in rows_k if lo <= min(y0, y1) and max(y0, y1) <= hi), 1)
        rows += [(r, t / k) for t in range(k)]
    rows.append((nr - 1, 0.0))
    A = np.zeros((nr, len(cols), 3))
    for r in range(nr):
        for c, (i, t) in enumerate(cols):
            p = [R[r, (i + o) % npnt] for o in (-1, 0, 1, 2)]
            A[r, c] = catmull(*p, t)
    G = np.zeros((len(rows), len(cols), 3))
    for g, (r, t) in enumerate(rows):
        idx = [min(max(r + o, 0), nr - 1) for o in (-1, 0, 1, 2)]
        G[g] = catmull(*(A[i] for i in idx), t)
    return G


def flatten_nose(R, x_in=0.045, x_fit=(0.045, 0.10), y_band=(-0.15, 0.04)):
    """The legacy loft's wedge nose (nosePush on the cheek / jaw sections) is replaced by the face plane under it:
    per ring, z(x) = a + b x^2 fitted to the front points beside the nose, used inside |x| < x_in (blended out to
    1.4 x_in). The nose then comes from B's forms only (no double nose)."""
    R = R.copy()
    for r in range(R.shape[0]):
        y = R[r, 0, 1]
        if not (y_band[0] <= y <= y_band[1]):
            continue
        x, z = R[r, :, 0], R[r, :, 2]
        m = (np.abs(x) >= x_fit[0]) & (np.abs(x) <= x_fit[1]) & (z > 0)
        if m.sum() < 3:
            continue
        A = np.stack([np.ones(m.sum()), x[m] ** 2], axis=1)
        coef, *_ = np.linalg.lstsq(A, z[m], rcond=None)
        fz = coef[0] + coef[1] * x ** 2
        # fade the band's ends (no step between flattened and kept rings)
        k = smooth(y_band[0], y_band[0] + 0.02, y) * (1 - smooth(y_band[1] - 0.02, y_band[1], y))
        wgt = (1 - smooth(x_in, 1.4 * x_in, np.abs(x))) * (z > 0) * k
        R[r, :, 2] = np.where(z > fz, z + (fz - z) * wgt, z)
    return R


# ---------------------------------------------------------------- landmarks: legacy (head-local m) -> B (px)
def landmark_map(eye_y, eye_h, nose_y, mouth_y):
    """The legacy face keeps its own feature heights (its nose tip is high, near the eyes' lower edge; its mouth
    well below): B's rows are mapped onto them, so B's forms land where the legacy character has its features."""
    e = SF.EYE
    ys = [eye_y + 0.5 * eye_h, eye_y, nose_y, mouth_y]
    rows = [e['row'] - 0.63 * e['h'], e['row'], SF.NOSE['tip_row'], SF.PARTING['row']]
    s_top = (ys[0] - ys[1]) / (rows[1] - rows[0])
    s_low = BELOW_MOUTH_MM / 1000.0

    def row_of(y):
        yy, rr = np.array(ys[::-1]), np.array(rows[::-1])
        out = np.interp(y, yy, rr)
        out = np.where(y > ys[0], rows[0] - (y - ys[0]) / s_top, out)
        out = np.where(y < ys[3], rows[3] + (ys[3] - y) / s_low, out)
        return out
    return row_of


# per-feature depth (1 = B's relief at the legacy x scale). The legacy head is a chibi head: the lips and the
# nostrils are kept quieter than B's (no muzzle, no dark nostril dots), the nose and cheeks are kept
K_FEATURE = {'brow': 0.15, 'bridge': 0.35, 'nose': 0.85, 'lips': 0.35, 'chin': 0.5,
             'wing': 0.6, 'alar_crease': 0.3, 'nostril': 0.2, 'cheek': 1.0, 'lower_cheek': 0.0, 'lipcorner': 0.3,
             'parting': 0.5}
# B's cheek is a 2 cm bump just under its eye; on the larger legacy face that reads as an eye bag. The legacy cheek:
# the same height, wider and set lower and further out (under the plate eye's outer half)
RELIEF_OVERRIDE = {'cheek': ((36.0, 236.0), (17.0, 12.0), 3.4)}
BELOW_MOUTH_MM = 2.6   # m per B px below the mouth (the chin)
if VARIANT == 'texture':
    K_FEATURE = dict(K_FEATURE, cheek=0.45, lips=0.12, lipcorner=0.0, parting=0.0, chin=0.45)
    RELIEF_OVERRIDE = {'cheek': ((38.0, 240.0), (18.0, 12.0), 3.4)}
NAME = 'warrior_texface_head' if VARIANT == 'texture' else 'warrior_hybrid_head'
MESH = 'HeadTexFace' if VARIANT == 'texture' else 'HeadHybrid'


def b_relief(ax, rows, rows_cheek=None):
    """B's relief (px toward the viewer) over its face plane, split into its forms and weighted per form
    (sheet_face.Face.front_col, the same formulas and tables)"""
    base = SF._interp(SF.FACE_F, rows)
    mid = SF._interp(SF.MID_F, rows)
    hw = np.maximum(SF._interp(SF.MID_HW, rows), 1e-6)
    inside = (rows > SF.MID_F[0][0] - 6) & (rows < SF.MID_HW[-1][0])
    t = np.clip(ax / hw, 0.0, 1.0)
    g = (1.0 - t * t) ** 2
    centre = np.where(inside, (base - np.minimum(mid, base + 4.0)) * g, 0.0)
    # centre-line bands: brow / glabella, nose (root, bridge, tip, columella), lips (philtrum .. lower lip), chin
    kb = K_FEATURE
    tip, part = SF.NOSE['tip_row'], SF.PARTING['row']
    k = kb['brow'] + (kb['bridge'] - kb['brow']) * smooth(214.0, 220.0, rows)
    k = k + (kb['nose'] - k) * smooth(tip - 8.0, tip - 3.0, rows)
    k = k + (kb['lips'] - k) * smooth(tip + 5.0, tip + 9.0, rows)
    k = k + (kb['chin'] - k) * smooth(part + 5.0, part + 8.0, rows)
    rel = centre * k
    for name, ((cx, cr), (sx, sr), h) in dict(SF.RELIEF, **RELIEF_OVERRIDE).items():
        rr = rows_cheek if (rows_cheek is not None and name in ('cheek', 'lower_cheek')) else rows
        rel = rel + kb[name] * h * np.exp(-((ax - cx) / sx) ** 2 - ((rr - cr) / sr) ** 2)
    u = np.clip(ax / SF.PARTING['half_w'], 0.0, 1.0)
    prow = SF.PARTING['row'] + (SF.PARTING['corner_row'] - SF.PARTING['row']) * u * u
    rel = rel - kb['parting'] * SF.PARTING['depth'] * np.exp(-((rows - prow) / SF.PARTING['sigma']) ** 2) * (1.0 - u ** 4)
    return rel


def build():
    d, R0, eyes = load_legacy()
    R = flatten_nose(R0)
    # the legacy nose tip: the most forward point of the centre line between the eyes and the mouth
    band = (R0[:, 0, 1] < eyes[0][1]) & (R0[:, 0, 1] > d['mouth']['centre'][1])
    nose_y = float(R0[band, 0, 1][np.argmax(R0[band, 0, 2])])
    G = resample(R)
    nr, nc = G.shape[:2]
    P = G.reshape(-1, 3).copy()
    eye_w, eye_h = d['eyes'][0]['size'][0], d['eyes'][0]['size'][1]
    mouth = np.array(d['mouth']['centre'])
    row_of = landmark_map(eyes[0][1], eye_h, nose_y, mouth[1])
    sx = d['mouth']['size'][0] / 2 / SF.PARTING['half_w']          # m per B px (x)
    # forward-facing weight (angle from the front), face rows only
    ang = np.degrees(np.arctan2(P[:, 0], P[:, 2]))
    rows = row_of(P[:, 1])
    ax = np.abs(P[:, 0]) / sx
    w = (1 - smooth(48.0, 75.0, np.abs(ang))) * smooth(SF.MID_F[0][0] - 8, SF.MID_F[0][0] + 2, rows) \
        * (1 - smooth(276.0, 282.0, rows))
    # the plate eyes: no relief under them (ellipse 1.08 x the sclera) so the eyes keep their seat
    for e in eyes:
        q = ((P[:, 0] - e[0]) / (0.54 * eye_w)) ** 2 + ((P[:, 1] - e[1]) / (0.54 * eye_h)) ** 2
        w = w * smooth(1.0, 1.45, q)
    # the cheeks hang from the eyes' lower edge (B: 10 px under the eye), at the x scale: the legacy eyes are large
    # and low, and the cheeks must sit under them, not behind the eye plates
    eb = eyes[0][1] - 0.5 * eye_h
    rows_cheek = SF.EYE['row'] + 0.37 * SF.EYE['h'] + (eb - P[:, 1]) / sx
    rel = b_relief(ax, rows, rows_cheek) * sx * DEPTH
    # push along the surface normal of the base (estimated from the grid)
    Gp = P.reshape(nr, nc, 3)
    du = np.roll(Gp, -1, axis=1) - np.roll(Gp, 1, axis=1)
    dv = np.zeros_like(Gp)
    dv[1:-1] = Gp[2:] - Gp[:-2]
    dv[0], dv[-1] = Gp[1] - Gp[0], Gp[-1] - Gp[-2]
    n = np.cross(dv, du).reshape(-1, 3)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    n *= np.sign(np.sum(n * (P - P.mean(0)), axis=1, keepdims=True))
    P = P + n * (rel * w)[:, None]
    P[np.abs(G.reshape(-1, 3)[:, 0]) < 1e-9, 0] = 0.0
    # faces: quads between rows, poles at the ends
    faces = []
    for r in range(nr - 1):
        for c in range(nc):
            a, b = r * nc + c, r * nc + (c + 1) % nc
            faces.append((a, a + nc, b + nc, b))          # the legacy loft's winding (outward)
    bot = len(P)
    top = bot + 1
    P = np.vstack([P, [0.0, R[0, 0, 1] - 0.002, R[0, :, 2].mean()], [0.0, R[-1, 0, 1] + 0.002, R[-1, :, 2].mean()]])
    for c in range(nc):
        faces.append((bot, c, (c + 1) % nc))
        base = (nr - 1) * nc
        faces.append((top, base + (c + 1) % nc, base + c))
    info = {'grid': [nr, nc], 'sx_mm_per_px': sx * 1000, 'depth': DEPTH, 'nose_y': nose_y, 'k_feature': K_FEATURE,
            'max_relief_mm': float((rel * w).max() * 1000), 'min_relief_mm': float((rel * w).min() * 1000)}
    return P, faces, d, eyes, mouth, info


def surface_z(P, faces, x, y):
    """front z of the mesh at (x, y) (ray along -z from the front)"""
    best = None
    o = np.array([x, y, 1.0])
    for f in faces:
        tri = [P[i] for i in f]
        for t in ((tri[0], tri[1], tri[2]), (tri[0], tri[2], tri[3]) if len(tri) == 4 else None):
            if t is None:
                continue
            a, b, c = (np.array(v) for v in t)
            e1, e2 = b - a, c - a
            h = np.cross([0, 0, -1.0], e2)
            det = e1 @ h
            if abs(det) < 1e-12:
                continue
            s = o - a
            u = (s @ h) / det
            q = np.cross(s, e1)
            v = (np.array([0, 0, -1.0]) @ q) / det
            if u < 0 or v < 0 or u + v > 1:
                continue
            tt = (e2 @ q) / det
            z = 1.0 - tt
            if best is None or z > best:
                best = z
    return best


def main():
    import bpy
    P, faces, d, eyes, mouth, info = build()
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    me = bpy.data.meshes.new(MESH)
    # three (x, y up, z forward) -> Blender (x, -z, y)
    me.from_pydata([(p[0], -p[2], p[1]) for p in P], [], faces)
    me.update()
    for poly in me.polygons:
        poly.use_smooth = True
    if VARIANT == 'texture':
        # front planar UV over FACE_UV_REGION (clamped: everything outside the box reads the texture's skin border)
        # CHARACTER-REBUILD-008: only the front of the face reads the face: a face (polygon) is 'front' when it faces
        # forward (normal z > FRONT_NZ, three frame) and sits in front of the head centre (centroid z > FRONT_Z).
        # Every other polygon's corners all get one skin texel (SKIN_UV), so the back / top / sides of the head never
        # show the eyes or the mouth, also with the hair off; per-corner UVs, so nothing is interpolated across the
        # boundary (the exporter splits the vertices there, with the same normals)
        R = FACE_UV_REGION
        uv = me.uv_layers.new(name='UVMap')
        n_front = 0
        for poly in me.polygons:
            c = np.mean([P[v] for v in poly.vertices], axis=0)
            nz = -poly.normal[1]   # Blender (x, -z, y): three's z = -Blender y
            front = nz > FRONT_NZ and c[2] > FRONT_Z
            n_front += int(front)
            for li in poly.loop_indices:
                p = P[me.loops[li].vertex_index]
                uv.data[li].uv = ((float(np.clip((p[0] - R['x0']) / (R['x1'] - R['x0']), 0, 1)),
                                   float(np.clip((p[1] - R['y0']) / (R['y1'] - R['y0']), 0, 1))) if front else SKIN_UV)
        info_front = int(n_front)
    ob = bpy.data.objects.new(MESH, me)
    bpy.context.scene.collection.objects.link(ob)
    mat = bpy.data.materials.new('skin')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    c = d['head']['mat']['color']
    bsdf.inputs['Base Color'].default_value = (((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, 1)
    bsdf.inputs['Roughness'].default_value = d['head']['mat']['roughness']
    me.materials.append(mat)
    # landmarks (empties): the new surface z at the eye centres and along the mouth line
    marks = {}
    for i, e in enumerate(eyes):
        marks['eye' + 'LR'[i]] = [float(e[0]), float(e[1]), float(surface_z(P, faces, e[0], e[1]) or e[2])]
    marks['mouth'] = [float(mouth[0]), float(mouth[1]), float(surface_z(P, faces, 0.0, mouth[1]))]
    for k, v in marks.items():
        em = bpy.data.objects.new('mark_' + k, None)
        em.location = (v[0], -v[2], v[1])
        bpy.context.scene.collection.objects.link(em)
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, NAME + '.blend'))
    glb = os.path.join(OUT, NAME + '.glb')
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_yup=True, export_normals=True,
                              export_materials='EXPORT', export_extras=False)
    info.update({'verts': len(P), 'tris': sum(2 if len(f) == 4 else 1 for f in faces), 'marks': marks,
                 'legacy': {'verts': int(28 * 34), 'tris': len(d['head']['index']) // 3},
                 'bytes': os.path.getsize(glb), 'source': os.path.relpath(SRC, ROOT)})
    if VARIANT == 'texture':
        info['uv_region'] = FACE_UV_REGION
        info['uv_front'] = {'normal_z_min': FRONT_NZ, 'centroid_z_min': FRONT_Z, 'skin_uv': list(SKIN_UV), 'front_polys': info_front}
    info['variant'] = VARIANT
    json.dump(info, open(os.path.join(OUT, NAME + '.report.json'), 'w'), indent=1)
    print(json.dumps(info))


if __name__ == '__main__':
    main()
