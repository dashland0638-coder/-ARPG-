"""CHARACTER-REBUILD-004-F: the swordsman's head and face rebuilt from swordsman-sheet-4 (sheet face, not variant F).

Sources (art/characters/_concept/swordsman-sheet-4.png, pixel coordinates of the 1536 x 1024 sheet):
  wire   "頭部の基本形状 (ワイヤー参考)": the bald head, front (centre column 1164.5) and side (facing left).
         Skull top row 123, chin row 278 (155 px). Read for the cranium, the head outline, the side profile and the
         ears. The cranium above the brow is an ellipsoid to within 1-2 px in both views (centre row 186 / side col
         1323, half axes 59.5 wide, 63 high, 67 deep).
  colour "顔の造形・構造" 正面 / 斜め / 側面 and the portrait: the character's own face. Its eyes are larger and set
         wider than the wire's (eye width 0.54 / spacing 0.90 of the eye-to-chin distance, wire 0.42 / 0.76), the
         mouth is lower (0.69 of eye-to-chin, wire 0.64) and the chin narrower. The features follow the colour views;
         they are scaled into the wire by the eye-to-chin distance (66 wire px = 48 colour px).
The printed ratios on the sheet (頭幅 0.92, 顔幅 0.78, 顎幅 0.36) are not what is drawn (0.77 / 0.58 / 0.33 measured):
the drawing is used, as for the body (DEC-059).

Scale: the skull top (2.602, DEC-059) and the chin (2.2124, sheet-body.json) are 155 wire px apart.
Depth: the nose tip is placed where place_head puts it (sheet 3 side, SHEET_NOSE_FRONT), so the head keeps the
position of CHARACTER-REBUILD-004-E2 and the white_mesh_5 hair fits as before.

Built (three.js world frame: x side, y up, z forward; then Blender through sfchar.model):
  Head     one signed-distance sculpt meshed as a clean quad cube-sphere (sfchar.headsdf retopology):
           cranium ellipsoid + a face loft (front outline, side profile of the face plane, superellipse sections
           centred on the ear plane: the cheek is widest at the side and turns to the front) + eye sockets, nose,
           lips; the eye openings are cut exactly (Boolean, almond outline from the sheet's
           lid lines); the cut's walls are the lids' thickness
  EyeL/R   the eyes' visible surface: it follows the face's curve just under the skin, domed at the cornea, and is
           uncovered by the almond cut; eyeball_texture (iris disc, pupil, catch-lights) through 'eyeuv'
  LashL/R  upper lash line along the upper lid (thicker to the outer corner, with the sheet's short wing) + lower lash
  BrowL/R  brows seated on the forehead, inner end lower (the sheet's set, determined look)
  EarL/R   cupped ears at the wire's ear (rows 205-243, side col 1328-1352)
  Mouth    the lip parting line
"""
import math
import os

import numpy as np

from sfchar import headsdf as HS
from sfchar import model as M
from sfchar import weights as W

SKULL_TOP, CHIN = 2.602, 2.2124
ROW_TOP, ROW_CHIN = 123.0, 278.0
S = (SKULL_TOP - CHIN) / (ROW_CHIN - ROW_TOP)          # m per wire px (0.002514)
COL_NOSE = 1251.0                                       # side view: nose tip column

# ---- wire measurements (px). Front outline half-width below the cranium (inside the ears), side profile of the
# face plane (the front without nose and lips), the colour views' narrower jaw blended in (lower rows).
FACE_W = [(150, 47.3), (160, 52.7), (170, 56.0), (180, 57.7), (192, 58.0), (204, 57.0), (214, 56.5), (224, 55.0),
          (234, 51.0), (240, 47.5), (244, 45.0), (250, 41.5), (256, 38.2), (260, 35.2), (264, 31.2), (268, 26.5),
          (271, 23.5), (274, 20.5), (276, 17.5), (277.5, 14.0), (279, 9.5), (280.3, 4.5), (280.8, 0.5)]
# F3 round 2: rows 256-280 follow the wire front's half widths (fuller lower cheek, a broad U chin: the wire is still
# 23 px wide at row 272), where the first table had tapered straight to a V
FACE_F = [(150, 1269.5), (160, 1263.5), (170, 1259.7), (180, 1257.8), (192, 1257.0), (200, 1257.5), (206, 1260.0), (212, 1264.0),
          (220, 1265.5), (228, 1266.0), (242, 1265.5), (250, 1265.0), (258, 1267.0), (264, 1270.0), (268, 1272.0),
          (272, 1273.5), (275, 1278.0), (278, 1287.0), (280.3, 1300.0)]
# section exponent by row: fuller (squarer) through the cheeks, rounder at the brow and the chin
FACE_P = [(192, 2.3), (214, 2.45), (228, 2.8), (246, 2.8), (258, 2.6), (268, 2.35), (281, 2.2)]
EAR_PLANE = 1336.0                     # side col of the sections' centre (the ear plane: widest)
LOFT_BACK = 34.0                       # px behind the ear plane (inside the cranium)
CRANIUM = ((0.0, 186.0, 1323.0), (59.5, 63.0, 67.0))     # (x, row, col), half axes (x, up, depth) px

# features (px): x from the centre line, row, side col. F3: the eye cut runs from 13 to 46.3 px off the centre line
# (the visible eye, measured on the render, from 15 to 44: the sheet's colour front has inner corners at 15 and
# outer at 44.5; F2's eye reached 8 px, too close together)
EYE = {'x': 29.75, 'row': 212.5, 'w': 33.5, 'h': 18.5, 'tilt': 5.5, 'r': 24.0, 'sink': 1.2}
# the centre-line side profile (row -> col): brow, glabella, nose root, bridge, tip, columella / subnasale, philtrum,
# upper lip, parting, lower lip, mentolabial fold, chin pad. F2 traced it off the wire side view; F3 takes the nose
# bridge and everything below the nose from the colour side view (scaled into wire px about the eye row and nose
# tip): there the lips sit about 1 px behind the nose-tip / chin line and the fold under the lip 4 px, where the
# wire trace had put the mouth 3-9 px further forward
MID_F = [(196, 1258.6), (201, 1259.4), (207, 1260.4), (213, 1260.4), (218, 1258.9), (224, 1257.0), (230, 1254.6),
         (234, 1252.2), (236.5, 1251.0), (239, 1251.6), (241, 1253.8), (242.5, 1257.6), (244.5, 1260.4),
         (246.5, 1261.4), (249, 1261.9), (251.5, 1261.1), (253.2, 1261.3), (254.8, 1263.0), (255.8, 1266.6),
         (257.0, 1266.2), (259.0, 1265.6), (260.6, 1265.9), (262.2, 1267.4), (263.4, 1270.2), (265, 1271.6),
         (267, 1272.4), (270, 1272.7), (274, 1273.0), (276, 1274.6), (277.5, 1278.0)]
# F3 round 2, rows 244-278 per the colour side view row by row: philtrum a little behind the upper lip (front at
# row 252), the parting at 256, the lower lip (front at 260) ~4-5 px behind the upper lip, then one receding curve
# to the chin (no chin pad standing forward of it)
# half width (px) of the centre-line relief: the glabella, the narrow bridge, the tip and wings, the philtrum, the
# lips (the corners recede), the chin pad
MID_HW = [(194, 0.0), (201, 10.0), (212, 7.0), (225, 6.0), (233, 7.5), (238, 8.0), (242, 9.0), (246, 8.0),
          (252, 15.0), (256, 16.0), (260, 14.0), (265, 16.5), (270, 16.0), (274, 13.0), (277.5, 0.0)]
# local relief (px toward the viewer): centre (x, row), sigma (x, row), height. Wings: the alae beside the tip.
# Cheeks: the forward fullness under the eye (zygomatic -> cheek), kept above the mouth (no low jowl).
RELIEF = {'wing': ((7.2, 241.0), (2.2, 2.2), 2.8),
          'alar_crease': ((10.2, 240.5), (1.1, 2.8), -1.3),       # the crease round the wing
          'nostril': ((4.2, 243.0), (1.6, 1.2), -2.6),            # the nostrils under the tip
          'cheek': ((29.0, 229.0), (10.5, 8.0), 3.0),
          'lower_cheek': ((25.0, 252.0), (9.0, 7.0), 1.4),        # the round lower cheek beside the mouth
          'lipcorner': ((15.0, 256.6), (2.0, 2.0), -1.5)}
# the lip parting: a shallow groove across the mouth (px deep), its row at the centre / the corners, half width
PARTING = {'row': 256.2, 'corner_row': 256.8, 'depth': 1.1, 'sigma': 0.8, 'half_w': 14.5}
# the mouth line: a band of the face mesh itself between two cuts along the parting (rows about SEAM['row'],
# +-half), ending at SEAM['end'] px and narrowing from SEAM['taper'] px out
SEAM = {'row': 256.4, 'half': 0.25, 'end': 13.0, 'taper': 9.0, 'lift': 0.00012}
# the lips' tint region (rows) for the skin material's lip colour
LIP_ROWS = (251.2, 262.4)
# the mouth parting (row) and half width, and the nose tip (for the nose-tip lookup and blush)
LIPS = {'parting': 255.6, 'half_w': 14.0}
NOSE = {'tip_row': 236.5}
# the eye socket (a soft hollow the eye sits in, under the brow ridge and over the cheekbone) and the brow ridge
SOCKET = ((30.0, 213.0, 1262.0), (22.0, 15.0, 6.5))
EAR = {'row': 225.0, 'col': 1340.0, 'h': 40.0, 'w': 23.0}
BROW = {'inner': (11.5, 202.5), 'outer': (48.0, 198.0), 'arch': 1.8, 'thick': (2.6, 1.0)}


def to_m(x, row, col, zn):
    """wire px -> three world (x, y up, z forward)"""
    return np.array([x * S, CHIN + (ROW_CHIN - row) * S, zn + (COL_NOSE - col) * S])


def _interp(table, rows):
    r = np.array([t[0] for t in table], float)
    v = np.array([t[1] for t in table], float)
    return np.interp(rows, r, v)


class Face:
    def __init__(self, nose_z):
        self.zn = nose_z                                  # three z of the nose tip (forward)

    # ---------------------------------------------------------------- frames
    def row(self, y):
        return ROW_CHIN - (y - CHIN) / S

    def col(self, z):
        return COL_NOSE - (z - self.zn) / S

    def p(self, x, row, col):
        return to_m(x, row, col, self.zn)

    def ell(self, c, r):
        x, row, col = c
        return self.p(x, row, col), (r[0] * S, r[1] * S, r[2] * S)

    # ---------------------------------------------------------------- eye opening (almond, in the x-row plane)
    def eye_axes(self):
        """inner corner -> outer corner direction (tilted up to the outside), up direction"""
        t = math.radians(EYE['tilt'])
        return np.array([math.cos(t), math.sin(t)]), np.array([-math.sin(t), math.cos(t)])

    def lid(self, u, upper=True):
        """lid line height above the eye axis (px) at u in [0, 1] inner -> outer. The upper lid is the sheet's: high
        arch peaking past the middle, a heavy outer third; the lower lid is flatter, lowest a little outside centre."""
        h = EYE['h']
        if upper:
            return h * 0.63 * math.sin(math.pi * u ** 0.82) ** 0.62
        return -h * 0.37 * math.sin(math.pi * u ** 1.12) ** 1.05

    def almond(self, P):
        """signed distance (px) of the points' (x, row) to the eye opening, both eyes (mirrored)"""
        ax, up = self.eye_axes()
        x = np.abs(P[:, 0]) / S
        rw = self.row(P[:, 1])
        dx, dr = x - (EYE['x'] - EYE['w'] / 2), -(rw - EYE['row'])          # from the inner corner, up = +
        a = dx * ax[0] + dr * ax[1]
        b = dx * up[0] + dr * up[1]
        u = np.clip(a / EYE['w'], 0, 1)
        top = np.array([self.lid(t, True) for t in u])
        bot = np.array([self.lid(t, False) for t in u])
        return np.maximum.reduce([b - top, bot - b, -a, a - EYE['w']])

    # ---------------------------------------------------------------- the sculpt
    @staticmethod
    def front_col(ax, rows):
        """The face's front (side-view col) at |x| px and row: the face plane (FACE_F) carrying the centre-line
        relief (MID_F, falling off over MID_HW with a smooth (1 - t^2)^2 ridge) and the local reliefs. One surface:
        nose, lips and chin are shapes of the face itself, not parts set on it."""
        base = _interp(FACE_F, rows)
        mid = _interp(MID_F, rows)
        hw = np.maximum(_interp(MID_HW, rows), 1e-6)
        inside = (rows > MID_F[0][0] - 6) & (rows < MID_HW[-1][0])
        t = np.clip(ax / hw, 0.0, 1.0)
        g = (1.0 - t * t) ** 2
        col = base + np.where(inside, (np.minimum(mid, base + 4.0) - base) * g, 0.0)
        for (cx, cr), (sx, sr), h in RELIEF.values():
            col = col - h * np.exp(-((ax - cx) / sx) ** 2 - ((rows - cr) / sr) ** 2)
        u = np.clip(ax / PARTING['half_w'], 0.0, 1.0)
        prow = PARTING['row'] + (PARTING['corner_row'] - PARTING['row']) * u * u
        col = col + PARTING['depth'] * np.exp(-((rows - prow) / PARTING['sigma']) ** 2) * (1.0 - u ** 4)
        return col

    def sdf(self):
        zn = self.zn
        cc, cr = self.ell(*CRANIUM)

        def face_loft(P):
            rows = self.row(P[:, 1])
            w = _interp(FACE_W, rows) * S
            fz = zn + (COL_NOSE - self.front_col(np.abs(P[:, 0]) / S, rows)) * S
            zc = zn + (COL_NOSE - EAR_PLANE) * S
            rz = np.maximum(fz - zc, 1e-3)
            pexp = _interp(FACE_P, rows)
            dz = P[:, 2] - zc
            rr = np.where(dz > 0, rz, LOFT_BACK * S)                # behind the ear plane: closed inside the cranium
            q = (np.abs(P[:, 0]) / w) ** pexp + (np.abs(dz) / rr) ** pexp
            rho = q ** (1.0 / pexp)
            d = (rho - 1.0) * 0.5 * np.minimum(w, rr)
            # behind the ear plane the section stays the ear-plane width (the cranium / neck close it)
            top_r, bot_r = FACE_W[0][0], FACE_W[-1][0]       # the loft starts inside the cranium (no ledge)
            dv = np.maximum(rows - bot_r, top_r - rows) * S
            return np.maximum(d, dv)

        def f(P):
            d = HS.ellipsoid(P, cc, cr)
            d = HS.smin(d, face_loft(P), 0.018)
            m = HS.mirror(P)
            c, r = self.ell(*SOCKET)
            d = HS.smax(d, -HS.ellipsoid(m, c, r), 0.022)
            return d
        return f

    # ---------------------------------------------------------------- parts
    def contour(self, side, n=16):
        """the eye opening outline (x px signed, row): upper lid inner -> outer, then lower lid outer -> inner"""
        sx = 1 if side == 'R' else -1
        ax, up = self.eye_axes()
        x0 = EYE['x'] - EYE['w'] / 2
        pts = []
        for upper, us in ((True, [i / n for i in range(n + 1)]), (False, [1 - i / n for i in range(1, n)])):
            for u in us:
                hgt = self.lid(u, upper)
                a = u * EYE['w']
                pts.append((sx * (x0 + a * ax[0] + hgt * up[0]), EYE['row'] - (a * ax[1] + hgt * up[1])))
        return pts

    def cutter(self, side, col):
        """the almond prism, from in front of the face back to the eyeball's centre (tapered there: the lids wrap
        the eyeball); the Boolean difference leaves the lid walls and a hidden floor"""
        c = self.eye_c[0 if side == 'L' else 1]
        ring = self.contour(side)
        cx = sum(x for x, _ in ring) / len(ring)
        cr = sum(r for _, r in ring) / len(ring)
        zs = [self.surface_z(x * S, CHIN + (ROW_CHIN - r) * S) for x, r in ring]
        z_front, z_back = self.zn + 0.03, min(zs) - 8.0 * S
        verts = []
        for z, k in ((z_front, 1.0), (z_back, 0.80)):
            for x, r in ring:
                verts.append(((cx + (x - cx) * k) * S, CHIN + (ROW_CHIN - (cr + (r - cr) * k)) * S, z))
        m = len(ring)
        faces = [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)]
        faces += [tuple(range(m)), tuple(range(2 * m - 1, m - 1, -1))]
        return M.mesh_object('EyeCut' + side, verts, faces, col)

    def head(self, col, n=12, warp=0.82):          # n even: a vertex column on the centre line (the nose ridge)
        import bpy
        self.f0 = self.f = self.sdf()
        self.eye_c = []
        for side in ('L', 'R'):
            sx, cx, crow = self.eye_centre(side)
            y = CHIN + (ROW_CHIN - crow) * S
            zs = self.surface_z(sx * cx * S, y)
            self.eye_c.append(np.array([sx * cx * S, y, zs - (EYE['sink'] + EYE['r']) * S]))
        f = self.f0
        c0 = self.p(0, 215, 1305)
        dirs, faces = HS.cube_sphere(n)
        mid = np.abs(dirs[:, 0]) < 1e-9
        dirs = HS.warp_toward(dirs, (0.0, -0.20, 1.0), warp)
        dirs[mid, 0] = 0.0
        pts = HS.project_rays(f, c0, dirs, t_max=0.6, step=0.003)
        pts = HS.relax_on_surface(f, pts, faces, iters=6, lam=0.30, newton=3)
        pts[mid, 0] = 0.0
        head = M.mesh_object('Head', [tuple(p) for p in pts], faces, col)
        if not os.environ.get('SF_FACE_NOREFINE'):
            self.refine(head)
            # a second level over the nose and mouth (wings, nostrils, lips and the parting need ~1.5 px edges)
            self.refine(head, region=(236.0, 263.0, 15.5))
        self.seam(head)
        self.lip_tint(head)
        # the eye openings: exact almond cuts (Boolean), the rims rounded (the lid edges)
        if os.environ.get('SF_FACE_NOCUT'):
            return head
        for side in ('L', 'R'):
            cut = self.cutter(side, col)
            mod = head.modifiers.new('cut' + side, 'BOOLEAN')
            mod.operation, mod.solver, mod.object = 'DIFFERENCE', 'EXACT', cut
            M.apply_modifiers(head)
            bpy.data.objects.remove(cut, do_unlink=True)
        # the cut leaves n-gons: triangulated (the rim keeps its edge: smooth shading rounds it)
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(head.data)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4], quad_method='BEAUTY',
                              ngon_method='BEAUTY')
        bm.to_mesh(head.data)
        bm.free()
        for poly in head.data.polygons:
            poly.use_smooth = True
        return head

    def seam(self, head):
        """two cuts through the face mesh along the lip parting (horizontal planes at SEAM rows +-half): the mouth
        line is then the band of the face's own faces between them (mouth()), so it follows the lips' surface
        exactly and cannot pass behind it"""
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(head.data)
        mw = head.matrix_world
        for k in (-1, 1):
            z = CHIN + (ROW_CHIN - (SEAM['row'] + k * SEAM['half'])) * S
            geom_f = [f for f in bm.faces
                      if any(abs(v.co.x) / S < SEAM['end'] + 3.0 and -v.co.y > self.zn - 0.06 and
                             SEAM['row'] - 6 < self.row(v.co.z) < SEAM['row'] + 6 for v in f.verts)]
            geom = list({e for f in geom_f for e in f.edges}) + list({v for f in geom_f for v in f.verts}) + geom_f
            bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-7, plane_co=(0.0, 0.0, z), plane_no=(0.0, 0.0, 1.0))
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        bm.to_mesh(head.data)
        bm.free()

    def refine(self, head, region=(205.0, 281.0, 34.0), newton=4):
        """One subdivision of the quads over the nose, mouth and chin (the base grid is ~1.5 cm there: too coarse
        for a 4 cm nose), the new vertices projected onto the surface. Quads stay quads inside; the border is
        bridged by subdivide's corner fill."""
        import bmesh
        r0, r1, xw = region
        bm = bmesh.new()
        bm.from_mesh(head.data)
        zc = self.zn + (COL_NOSE - EAR_PLANE) * S
        sel = []
        for fa in bm.faces:
            c = fa.calc_center_median()                      # Blender (x, y = -forward, z = up)
            if r0 <= self.row(c.z) <= r1 and abs(c.x) / S <= xw and -c.y > zc:
                sel.append(fa)
        edges = list({e for fa in sel for e in fa.edges})
        bmesh.ops.subdivide_edges(bm, edges=edges, cuts=1, use_grid_fill=True, use_single_edge=False,
                                  quad_corner_type='INNER_VERT')
        bm.verts.index_update()
        P = np.array([(v.co.x, v.co.z, -v.co.y) for v in bm.verts])       # -> three
        f = self.f

        def project(P):
            for _ in range(newton):
                d = f(P)
                g = HS.gradient(f, P)
                P = P - g * (d / np.maximum(np.sum(g * g, axis=1), 1e-9))[:, None]
            return P
        P = project(P)
        # tangential smoothing over the refined patch and a ring around it (evens the border fill and the steep
        # nose underside, whose long thin triangles shaded as streaks); the centre line stays on x = 0
        rows = self.row(P[:, 1])
        zone = (rows > r0 - 6) & (rows < r1 + 6) & (np.abs(P[:, 0]) / S < xw + 6) & (P[:, 2] > zc)
        nb = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]
        mid = np.abs(P[:, 0]) < 1e-7
        for _ in range(8):
            avg = np.array([P[n].mean(axis=0) if n else P[i] for i, n in enumerate(nb)])
            g = HS.gradient(f, P)
            g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
            mv = avg - P
            mv -= g * np.sum(mv * g, axis=1, keepdims=True)
            P = np.where(zone[:, None], P + 0.4 * mv, P)
            P[mid, 0] = 0.0
            P = np.where(zone[:, None], project(P), P)
            P[mid, 0] = 0.0
        for v, q in zip(bm.verts, P):
            v.co = (q[0], -q[2], q[1])
        # the border fill can leave slivers once projected (dark specks in shading): merged away
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=0.0012)
        bmesh.ops.triangulate(bm, faces=[fa for fa in bm.faces if len(fa.verts) > 4])
        bm.to_mesh(head.data)
        bm.free()
        self.refined = len(sel)

    def lip_tint(self, head):
        """vertex colour 'sf_lip' (red channel 0..1): the lips' area for the skin material's lip colour, soft at
        the edges (fading at the corners and into the chin)"""
        me = head.data
        attr = me.color_attributes.get('sf_lip') or me.color_attributes.new('sf_lip', 'FLOAT_COLOR', 'POINT')
        r0, r1 = LIP_ROWS
        hw, prow = PARTING['half_w'], PARTING['corner_row']
        for i, v in enumerate(me.vertices):
            x, row = abs(v.co.x) / S, self.row(v.co.z)
            u = min(1.0, x / hw)
            # the outline narrows into the corners: the upper lip's edge comes down, the lower lip's up (and the
            # lower lip is the narrower), both meeting at the corner on the parting row
            top = r0 + (prow - r0) * u ** 2.2
            bot = r1 - (r1 - prow) * min(1.0, x / (hw * 0.86)) ** 1.8
            w = min(1.0, max(0.0, (row - top) / 0.9)) * min(1.0, max(0.0, (bot - row) / 1.4))
            w *= min(1.0, max(0.0, (hw + 0.3 - x) / 2.0))
            # green: the nostrils' dark (the sheet's nose shows two soft nostril shadows from the front)
            g = math.exp(-((x - 4.4) / 1.7) ** 2 - ((row - 243.4) / 1.0) ** 2)
            # blue: the soft shade along the lip parting (the sheet's parting is a soft crease, not a hard line)
            prow_x = PARTING['row'] + (PARTING['corner_row'] - PARTING['row']) * u * u
            b = math.exp(-((row - prow_x) / 1.3) ** 2) * min(1.0, max(0.0, (hw + 1.0 - x) / 3.0))
            if -v.co.y < self.zn - 0.06:
                w = g = b = 0.0
            attr.data[i].color = (w, g, b, 1.0)

    def eye_centre(self, side):
        sx = 1 if side == 'R' else -1
        ax, up = self.eye_axes()
        cx = EYE['x'] - EYE['w'] / 2 + ax[0] * EYE['w'] / 2
        crow = EYE['row'] - ax[1] * EYE['w'] / 2 - (self.lid(0.5) + self.lid(0.5, False)) / 2
        return sx, cx, crow

    def eyeball(self, side, col, nu=12, nv=7, margin=2.5):
        """The eye's visible surface: it follows the face's own curve a little under the skin (so it never comes
        through it outside the lids, where the face turns to the side), domed at the cornea, and is carved free by
        the almond cut (the lid rims). UV: front projection about the eye centre, ball radius EYE['r'] = 0.5
        (eyeball_texture): the iris looks straight forward."""
        sx, cx, crow = self.eye_centre(side)
        ax, up = self.eye_axes()
        top = max(self.lid(i / 20) for i in range(21)) + margin
        bot = min(self.lid(i / 20, False) for i in range(21)) - margin
        mid_h = (self.lid(0.5) + self.lid(0.5, False)) / 2
        verts, uv = [], []
        for j in range(nv + 1):
            hb = bot + (top - bot) * j / nv
            for i in range(nu + 1):
                a = -margin + (EYE['w'] + 2 * margin) * i / nu
                x = EYE['x'] - EYE['w'] / 2 + a * ax[0] + hb * up[0]
                row = EYE['row'] - (a * ax[1] + hb * up[1])
                y = CHIN + (ROW_CHIN - row) * S
                # elliptical distance from the opening's centre: 0 at the cornea, 1 at the lid line
                ea, eb = (a - EYE['w'] / 2) / (EYE['w'] / 2), (hb - mid_h) / ((top - bot - 2 * margin) / 2)
                rr = min(1.6, math.hypot(ea, eb))
                sink = EYE['sink'] + 0.9 * min(1.0, rr) ** 2 + 1.5 * max(0.0, rr - 1.0)
                verts.append((sx * x * S, y, self.surface_z(sx * x * S, y) - sink * S))
                uv.append((0.5 + (a - EYE['w'] / 2) / (2 * EYE['r']), 0.5 + (hb - mid_h) / (2 * EYE['r'])))
        faces = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i)
                 for j in range(nv) for i in range(nu)]
        ob = M.mesh_object('Eye' + side, verts, faces, col)
        me = ob.data
        lay = me.uv_layers.new(name='eyeuv')
        for poly in me.polygons:
            for li in poly.loop_indices:
                lay.data[li].uv = uv[me.loops[li].vertex_index]
        return ob

    def lid_path(self, side, upper, n=11, out=0.0):
        sx = 1 if side == 'R' else -1
        ax, up = self.eye_axes()
        pts = []
        for i in range(n):
            u = i / (n - 1)
            hgt = self.lid(u, upper) + (out if upper else -out)
            a = u * EYE['w']
            x = EYE['x'] - EYE['w'] / 2 + a * ax[0] + hgt * up[0]
            row = EYE['row'] - (a * ax[1] + hgt * up[1])
            y = CHIN + (ROW_CHIN - row) * S
            pts.append((sx * x * S, y, self.surface_z(sx * x * S, y)))
        return pts

    def surface_z(self, x, y, z_max=None, step=0.0015, carved=False):
        z = (self.zn + 0.01) if z_max is None else z_max
        f = self.f if carved else self.f0
        while z > self.zn - 0.3 and f(np.array([[x, y, z]]))[0] > 0:
            z -= step
        lo, hi = z, z + step
        for _ in range(28):
            m_ = 0.5 * (lo + hi)
            if f(np.array([[x, y, m_]]))[0] < 0:
                lo = m_
            else:
                hi = m_
        return 0.5 * (lo + hi)

    def lashes(self, side, col):
        up_path = self.lid_path(side, True, n=12, out=-0.3)
        sx = 1 if side == 'R' else -1
        # the sheet's short outer wing: the line runs on past the outer corner, slightly up and back
        ex, ey, ez = up_path[-1]
        up_path.append((ex + sx * 1.0 * S, ey + 0.4 * S, ez - 0.5 * S))
        up_path = [(x, y, z + 0.0012) for x, y, z in up_path]
        # tube profile: (depth, width on the face)
        upper = M.tube('Lash' + side, up_path, lambda t: (S * 0.9, S * (1.5 + 1.7 * min(1.0, t * 1.15) ** 1.2) *
                                                          (1 - 0.85 * max(0.0, t - 0.9) / 0.1)), n=6, up=(0, 0, 1))
        lo_path = [(x, y, z + 0.0008) for x, y, z in self.lid_path(side, False, n=9)[4:]]
        lower = M.tube('LashLo' + side, lo_path, lambda t: (S * 0.4, S * (0.45 * math.sin(math.pi * t) + 0.1)),
                       n=4, up=(0, 0, 1))
        return upper, lower

    def brow(self, side, col):
        sx = 1 if side == 'R' else -1
        (x0, r0), (x1, r1) = BROW['inner'], BROW['outer']
        path = []
        for i in range(8):
            t = i / 7
            x = x0 + (x1 - x0) * t
            row = r0 + (r1 - r0) * t - BROW['arch'] * math.sin(math.pi * min(1, t * 1.25))
            y = CHIN + (ROW_CHIN - row) * S
            path.append((sx * x * S, y, self.surface_z(sx * x * S, y) + 0.0015))
        t0, t1 = BROW['thick']
        return M.tube('Brow' + side, path, lambda t: (S * 0.9, S * (t0 + (t1 - t0) * t ** 1.2)), n=6, up=(0, 0, 1))

    def ear(self, side, col):
        sx = 1 if side == 'R' else -1
        ey = CHIN + (ROW_CHIN - EAR['row']) * S
        ez = self.zn + (COL_NOSE - EAR['col']) * S
        ex = sx * (HS.surface_x(self.f, ey, ez) - 0.004)
        rows = []
        for sc, outw in ((1.0, 0.016), (0.62, 0.008), (0.25, 0.003)):
            row = []
            for i in range(14):
                th = 2 * math.pi * i / 14
                w = EAR['w'] / 2 * S * (0.75 + 0.25 * math.sin(th))
                lz = w * math.cos(th) * sc
                ly = EAR['h'] / 2 * S * math.sin(th) * sc - 0.003 * (1 - sc)
                row.append((ex + sx * outw, ey + ly, ez + lz - 0.15 * ly))
            rows.append(row + row[:1])
        ob = M.panel('Ear' + side, rows, col)
        M.solidify(ob, 0.005, -1.0 if sx > 0 else 1.0)
        M.apply_modifiers(ob)
        return ob

    def mouth(self, col, head=None):
        """The mouth line: the face's own faces between the two parting cuts (seam()), out to SEAM['end'] px,
        narrowed toward the corners and lifted SEAM['lift'] m along the face normal (one strip on the lips' own
        surface: it cannot break up or stand proud at the corners)"""
        import bmesh
        lo = SEAM['row'] - SEAM['half'] - 0.02
        hi = SEAM['row'] + SEAM['half'] + 0.02
        bm = bmesh.new()
        bm.from_mesh(head.data)
        bm.transform(head.matrix_world)
        bm.normal_update()
        keep = [f for f in bm.faces
                if all(lo <= self.row(v.co.z) <= hi and abs(v.co.x) / S <= SEAM['end'] + 1e-6 for v in f.verts)
                and f.normal.y < 0.2]
        vmap, verts, faces = {}, [], []
        for f in keep:
            idx = []
            for v in f.verts:
                if v not in vmap:
                    vmap[v] = len(verts)
                    x = abs(v.co.x) / S
                    co = v.co + v.normal * SEAM['lift']
                    # toward the corners the band closes onto its centre row
                    t = min(1.0, max(0.0, (x - SEAM['taper']) / (SEAM['end'] - SEAM['taper'])))
                    zc = CHIN + (ROW_CHIN - SEAM['row']) * S
                    co.z = zc + (co.z - zc) * (1.0 - 0.8 * t * t)
                    verts.append((co.x, co.z, -co.y))                 # three coordinates (mesh_object)
                idx.append(vmap[v])
            faces.append(idx)
        bm.free()
        return M.mesh_object('Mouth', verts, faces, col)


def eyeball_texture(size=256, iris=(0x1f120c, 0x4f2f1b, 0xa5763f), rim=0x140b07, sclera=0xf7f1ec,
                    iris_r=(0.20, 0.225), look=(0.0, 0.0)):
    """The eyeball's colour (front projection, u outward / v up, ball radius = 0.5): the sheet's warm brown iris
    (dark top, amber low), dark limbal ring, large pupil, two catch-lights, the upper lid's soft shade on the white.
    The iris is a disc on the ball: the lids crop it (top), as in the sheet."""
    def c(h):
        return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32) / 255.0

    def sstep(a, b, x):
        t = np.clip((x - a) / (b - a), 0, 1)
        return t * t * (3 - 2 * t)
    v, u = np.mgrid[0:size, 0:size].astype(np.float32)
    u = (u + 0.5) / size
    v = 1.0 - (v + 0.5) / size
    img = np.ones((size, size, 4), np.float32)
    img[..., :3] = c(sclera)
    shade = sstep(0.60, 0.78, v)                                  # under the upper lid
    img[..., :3] = img[..., :3] * (1 - 0.30 * shade[..., None]) + c(0xc7b2aa) * 0.30 * shade[..., None]
    cx, cy = 0.5 + look[0], 0.5 + look[1]
    d = np.sqrt(((u - cx) / iris_r[0]) ** 2 + ((v - cy) / iris_r[1]) ** 2)
    g = np.clip((cy + iris_r[1] - v) / (2 * iris_r[1]), 0, 1)[..., None]      # 0 top -> 1 bottom
    col = np.where(g < 0.5, c(iris[0]) * (1 - g / 0.5) + c(iris[1]) * (g / 0.5),
                   c(iris[1]) * (1 - (g - 0.5) / 0.5) + c(iris[2]) * ((g - 0.5) / 0.5))
    fib = 0.5 + 0.5 * np.sin(np.arctan2(v - cy, u - cx) * 27.0)
    col = col * (0.86 + 0.14 * fib[..., None])
    m = sstep(1.02, 0.96, d)[..., None]
    img[..., :3] = img[..., :3] * (1 - m) + col * m
    ring = (sstep(0.78, 0.97, d) * sstep(1.02, 0.96, d))[..., None]
    img[..., :3] = img[..., :3] * (1 - ring) + c(rim) * ring
    dp = np.sqrt(((u - cx) / (iris_r[0] * 0.46)) ** 2 + ((v - cy + 0.005) / (iris_r[1] * 0.48)) ** 2)
    m = sstep(1.05, 0.95, dp)[..., None]
    img[..., :3] = img[..., :3] * (1 - m) + c(0x0c0705) * m
    for (hx, hy, rx, ry, a) in ((-0.075, 0.095, 0.050, 0.060, 1.0), (0.085, -0.10, 0.022, 0.024, 0.85)):
        dh = np.sqrt(((u - cx - hx) / rx) ** 2 + ((v - cy - hy) / ry) ** 2)
        m = (sstep(1.05, 0.85, dh) * a)[..., None]
        img[..., :3] = img[..., :3] * (1 - m) + m
    return np.clip(img, 0, 1)


FACE_PARTS = ('Head', 'EyeL', 'EyeR', 'BrowL', 'BrowR', 'EarL', 'EarR', 'Mouth')


def replace(kit, log):
    """Remove the placeholder head (variant F) and build the sheet face at its place (same nose tip)."""
    import wm5_hair
    _x, nose_y, _z = wm5_hair.nose_tip(kit.parts['Head']['obj'])        # Blender y of the placed nose tip
    import bpy
    for name in FACE_PARTS:
        d = kit.parts.pop(name, None)
        if d:
            bpy.data.objects.remove(d['obj'], do_unlink=True)
    fc = Face(-nose_y)
    col = kit.col
    head = fc.head(col)
    head['sf_nose_z'] = fc.zn
    kit.add(head, 'skin', W.rigid('head'), 1.8)
    for side in ('L', 'R'):
        kit.add(fc.eyeball(side, col), 'eye', W.rigid('eyes'), 4.5)
        up, lo = fc.lashes(side, col)
        kit.add(up, 'brow', W.rigid('eyes'), 1.5)
        kit.add(lo, 'brow', W.rigid('eyes'), 1.0)
        kit.add(fc.brow(side, col), 'brow', W.rigid('head'), 1.5)
        kit.add(fc.ear(side, col), 'skin', W.rigid('head'), 1.2)
    kit.add(fc.mouth(col, head), 'mouth', W.rigid('head'), 2.5)
    kit.head_source = 'sheet4'
    log(f'  sheet face: Head {len(head.data.polygons)} quads, nose tip z(three) {fc.zn:+.3f}, '
        f'{S * 1000:.3f} mm/px')
    return fc


HEAD_DUMP = ('Head', 'EyeL', 'EyeR', 'LashL', 'LashR', 'LashLoL', 'LashLoR', 'BrowL', 'BrowR', 'EarL', 'EarR', 'Mouth',
             'Neck', 'InnerCollar', 'CollarTab', 'CollarBuckle')


def dump_head(kit, path, log):
    """the head parts (and the hair) as built, before they are merged: for the face review renders"""
    import bpy
    names = [n for n in kit.parts if n in HEAD_DUMP or kit.parts[n]['mat'] == 'hair']
    objs = {kit.parts[n]['obj'] for n in names}
    for n in names:
        kit.parts[n]['obj']['sf_mat'] = kit.parts[n]['mat']
    bpy.data.libraries.write(path, objs, fake_user=True, compress=True)
    log(f'  head parts saved for review: {path} ({len(objs)} objects)')


def set_lips(mat, colour=0xd27a76, amount=0.70, dark=0x7a4a3e, nostril=0.75, parting=0.55):
    """mix the lip colour into the skin material's base colour by the Head's 'sf_lip' vertex colour (other skin
    parts have no such attribute: they read 0)"""
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled')
    sock = bsdf.inputs['Base Color']
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'sf_lip'
    # the mask's channels separately (a colour linked into a float input is read as its luminance)
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(attr.outputs['Color'], sep.inputs[0])
    fac = nt.nodes.new('ShaderNodeMath')
    fac.operation = 'MULTIPLY'
    nt.links.new(sep.outputs[0], fac.inputs[0])
    fac.inputs[1].default_value = amount
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    nt.links.new(fac.outputs[0], mix.inputs['Factor'])
    if sock.links:
        nt.links.new(sock.links[0].from_socket, mix.inputs[6])
    else:
        mix.inputs[6].default_value = tuple(sock.default_value)
    c = [((colour >> s_) & 255) / 255.0 for s_ in (16, 8, 0)]
    mix.inputs[7].default_value = tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c) + (1.0,)
    # the nostrils' dark (green channel)
    fac2 = nt.nodes.new('ShaderNodeMath')
    fac2.operation = 'MULTIPLY'
    mx = nt.nodes.new('ShaderNodeMath')
    mx.operation = 'MAXIMUM'
    nt.links.new(sep.outputs[1], mx.inputs[0])
    sc = nt.nodes.new('ShaderNodeMath')
    sc.operation = 'MULTIPLY'
    nt.links.new(sep.outputs[2], sc.inputs[0])
    sc.inputs[1].default_value = parting / nostril
    nt.links.new(sc.outputs[0], mx.inputs[1])
    nt.links.new(mx.outputs[0], fac2.inputs[0])
    fac2.inputs[1].default_value = nostril
    mix2 = nt.nodes.new('ShaderNodeMix')
    mix2.data_type = 'RGBA'
    nt.links.new(fac2.outputs[0], mix2.inputs['Factor'])
    nt.links.new(mix.outputs[2], mix2.inputs[6])
    d = [((dark >> s_) & 255) / 255.0 for s_ in (16, 8, 0)]
    mix2.inputs[7].default_value = tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in d) + (1.0,)
    nt.links.new(mix2.outputs[2], sock)
    return True


def set_blush(mat, fc):
    """move the skin material's two blush spots (sfchar.materials 'skin') onto this face's cheeks"""
    from sfchar.coords import tb
    nodes = [n for n in mat.node_tree.nodes if n.bl_idname == 'ShaderNodeVectorMath' and n.operation == 'DISTANCE']
    for n, sx in zip(nodes, (-1, 1)):
        n.inputs[1].default_value = tb(tuple(fc.p(sx * 31.0, 233.0, 1268.0)))
    return len(nodes)
